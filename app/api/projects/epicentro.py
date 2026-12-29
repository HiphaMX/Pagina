import os
import re
import random
import uuid
import json
import logging
import secrets
import unicodedata
from datetime import datetime, timezone, timedelta
from typing import List, Optional, Union
from pydantic import BaseModel, EmailStr
from fastapi import APIRouter, Depends, HTTPException, Header, Query, status, Request, BackgroundTasks
from fastapi.responses import HTMLResponse, Response, RedirectResponse
from sqlalchemy import case, func, text
from sqlalchemy.orm import Session, defer

from app.core.database import get_db
from app.core.config import settings
from app.core.mailer import _prepare_project_email, _send_smtp
from app.core.vercel_cache import (
    apply_public_cache_headers,
    build_public_cache_headers,
    purge_epizentro_business_cache,
    purge_epizentro_cultura_cache,
    purge_vercel_cache_tags,
)
from app.core.vercel_blob import (
    fetch_json_snapshot_from_blob,
    is_blob_configured,
    offload_business_media_payload,
    offload_data_uri_to_blob,
    put_json_snapshot_to_blob,
    upload_bytes_to_vercel_blob,
)
from app.models.epicentro_registration import EpicentroRegistration, EpicentroBlacklist
from app.models.epicentro_article import EpicentroArticle
from app.models.epicentro_media import EpicentroMedia
from app.models.epicentro_coupon import EpicentroCoupon
from app.api.mercadopago import get_sdk_for_store

router = APIRouter()
logger = logging.getLogger(__name__)

ADMIN_SECRET = (
    os.getenv("ADMIN_PASSWORD") or
    os.getenv("EPIZENTRO_ADMIN_SECRET") or
    os.getenv("ADMIN_SECRET_TOKEN") or
    "Celi@ThePug2026"
).strip()


_ENSURED_SCHEMA_BINDS = set()
_SEEDED_COUPONS_BINDS = set()
_SEEDED_SHOWCASES_BINDS = set()
_UNSET = object()


def _is_postgres_session(db: Session) -> bool:
    try:
        return bool(db and db.bind and "postgres" in str(db.bind.url).lower())
    except Exception:
        return False


def _defer_heavy_reg_columns():
    return (
        defer(EpicentroRegistration.cover_photo),
        defer(EpicentroRegistration.photos),
        defer(EpicentroRegistration.microsite_data),
    )


def _lightweight_reg_query(db: Session):
    """
    En PostgreSQL (Neon), reemplaza blobs data:image/*;base64 en el servidor SQL antes de enviar
    por red, reduciendo el egress por consulta de ~6.6 MB a ~15 KB.
    En SQLite (local/tests), devuelve la consulta ORM estándar.
    """
    if _is_postgres_session(db):
        cover_expr = case(
            (
                EpicentroRegistration.cover_photo.like("data:image/%"),
                func.concat("__B64__:", func.left(func.md5(EpicentroRegistration.cover_photo), 10)),
            ),
            else_=EpicentroRegistration.cover_photo,
        ).label("cover_light")
        photos_expr = func.regexp_replace(
            func.coalesce(EpicentroRegistration.photos, ""),
            r'data:image/[^"]+',
            "__B64__",
            "g",
        ).label("photos_light")
        microsite_expr = func.regexp_replace(
            func.coalesce(EpicentroRegistration.microsite_data, ""),
            r'data:image/[^"]+',
            "__B64__",
            "g",
        ).label("microsite_light")
        microsite_hash_expr = func.left(
            func.md5(func.coalesce(EpicentroRegistration.microsite_data, "")),
            10,
        ).label("microsite_hash")
        return (
            db.query(
                EpicentroRegistration,
                cover_expr,
                photos_expr,
                microsite_expr,
                microsite_hash_expr,
            ).options(*_defer_heavy_reg_columns()),
            True,
        )
    return db.query(EpicentroRegistration), False


def ensure_epicentro_schema(db: Session, force: bool = False):
    """Garantiza de forma idempotente que las columnas recién agregadas existan en la tabla."""
    bind_key = id(db.bind) if (db and db.bind) else None
    if not force and bind_key and bind_key in _ENSURED_SCHEMA_BINDS:
        return
    # En Vercel + PostgreSQL (Neon), el esquema ya existe en producción.
    # Evita ejecutar ~38 DDL/ALTER TABLE en cada arranque en frío serverless.
    # Para correr migraciones bajo demanda, activar RUN_DB_MIGRATIONS=1 o llamar a /admin/maintenance/sync-schema.
    if (
        not force
        and _is_postgres_session(db)
        and os.environ.get("VERCEL") == "1"
        and os.environ.get("RUN_DB_MIGRATIONS") != "1"
    ):
        if bind_key:
            _ENSURED_SCHEMA_BINDS.add(bind_key)
        return
    try:
        from sqlalchemy import text
        engine_str = str(db.bind.url).lower() if (db and db.bind) else ""
        if "postgres" in engine_str:
            db.execute(text("ALTER TABLE epicentro_registrations ADD COLUMN IF NOT EXISTS website VARCHAR(255)"))
            db.execute(text("ALTER TABLE epicentro_registrations ADD COLUMN IF NOT EXISTS preferred_contact_methods TEXT"))
            db.execute(text("ALTER TABLE epicentro_registrations ADD COLUMN IF NOT EXISTS schedule TEXT"))
            db.execute(text("ALTER TABLE epicentro_registrations ADD COLUMN IF NOT EXISTS photos TEXT"))
            db.execute(text("ALTER TABLE epicentro_registrations ADD COLUMN IF NOT EXISTS kam_name VARCHAR(100)"))
            db.execute(text("ALTER TABLE epicentro_registrations ADD COLUMN IF NOT EXISTS payment_method TEXT"))
            db.execute(text("ALTER TABLE epicentro_registrations ADD COLUMN IF NOT EXISTS cover_photo TEXT"))
            db.execute(text("ALTER TABLE epicentro_registrations ADD COLUMN IF NOT EXISTS microsite_data TEXT"))
            db.execute(text("ALTER TABLE epicentro_registrations ADD COLUMN IF NOT EXISTS coupon_code VARCHAR(50)"))
            db.execute(text("ALTER TABLE epicentro_registrations ADD COLUMN IF NOT EXISTS coto_only_delivery BOOLEAN DEFAULT FALSE"))
            db.execute(text("ALTER TABLE epicentro_registrations ADD COLUMN IF NOT EXISTS delivery_badge TEXT"))
            db.execute(text("ALTER TABLE epicentro_registrations ADD COLUMN IF NOT EXISTS pickup_available BOOLEAN DEFAULT TRUE"))
            db.execute(text("ALTER TABLE epicentro_registrations ADD COLUMN IF NOT EXISTS pickup_badge TEXT"))
            db.execute(text("ALTER TABLE epicentro_registrations ADD COLUMN IF NOT EXISTS edit_token VARCHAR(64)"))
            db.execute(text("ALTER TABLE epicentro_registrations ADD COLUMN IF NOT EXISTS edit_token_expires_at TIMESTAMP"))
            db.execute(text("ALTER TABLE epicentro_registrations ADD COLUMN IF NOT EXISTS slug VARCHAR(150)"))
            db.execute(text("ALTER TABLE epicentro_registrations ADD COLUMN IF NOT EXISTS ai_moderation_status VARCHAR(30) DEFAULT 'pending'"))
            db.execute(text("ALTER TABLE epicentro_registrations ADD COLUMN IF NOT EXISTS ai_moderation_notes TEXT"))
            db.execute(text("ALTER TABLE epicentro_registrations ADD COLUMN IF NOT EXISTS ai_moderated_at TIMESTAMP"))
            db.execute(text("ALTER TABLE epicentro_registrations ADD COLUMN IF NOT EXISTS terms_accepted BOOLEAN DEFAULT TRUE"))
            db.execute(text("ALTER TABLE epicentro_registrations ADD COLUMN IF NOT EXISTS terms_accepted_at TIMESTAMP"))
            db.execute(text("ALTER TABLE epicentro_registrations ADD COLUMN IF NOT EXISTS coverage_zone TEXT"))
            db.execute(text("ALTER TABLE epicentro_registrations ADD COLUMN IF NOT EXISTS phone_verified BOOLEAN DEFAULT FALSE"))
            db.execute(text("ALTER TABLE epicentro_registrations ADD COLUMN IF NOT EXISTS phone_verified_at TIMESTAMP"))
            db.commit()

            # Migración defensiva: ampliar columnas existentes a TEXT para prevenir StringDataRightTruncation
            alter_type_stmts = [
                "ALTER TABLE epicentro_registrations ALTER COLUMN payment_method TYPE TEXT",
                "ALTER TABLE epicentro_registrations ALTER COLUMN coverage_zone TYPE TEXT",
                "ALTER TABLE epicentro_registrations ALTER COLUMN delivery_badge TYPE TEXT",
                "ALTER TABLE epicentro_registrations ALTER COLUMN pickup_badge TYPE TEXT",
                "ALTER TABLE epicentro_registrations ALTER COLUMN schedule TYPE TEXT",
                "ALTER TABLE epicentro_registrations ALTER COLUMN preferred_contact_methods TYPE TEXT",
                "ALTER TABLE epicentro_registrations ALTER COLUMN photos TYPE TEXT",
                "ALTER TABLE epicentro_registrations ALTER COLUMN cover_photo TYPE TEXT",
                "ALTER TABLE epicentro_registrations ALTER COLUMN microsite_data TYPE TEXT",
            ]
            for stmt in alter_type_stmts:
                try:
                    db.execute(text(stmt))
                    db.commit()
                except Exception:
                    db.rollback()
        else:
            for col, col_type in [
                ("website", "VARCHAR(255)"),
                ("preferred_contact_methods", "VARCHAR(255)"),
                ("schedule", "VARCHAR(150)"),
                ("photos", "TEXT"),
                ("kam_name", "VARCHAR(100)"),
                ("payment_method", "VARCHAR(255)"),
                ("coverage_zone", "VARCHAR(255)"),
                ("cover_photo", "TEXT"),
                ("microsite_data", "TEXT"),
                ("coupon_code", "VARCHAR(50)"),
                ("coto_only_delivery", "BOOLEAN DEFAULT 0"),
                ("delivery_badge", "VARCHAR(100)"),
                ("pickup_available", "BOOLEAN DEFAULT 1"),
                ("pickup_badge", "VARCHAR(100)"),
                ("edit_token", "VARCHAR(64)"),
                ("edit_token_expires_at", "TIMESTAMP"),
                ("slug", "VARCHAR(150)"),
                ("ai_moderation_status", "VARCHAR(30) DEFAULT 'pending'"),
                ("ai_moderation_notes", "TEXT"),
                ("ai_moderated_at", "TIMESTAMP"),
                ("terms_accepted", "BOOLEAN DEFAULT 1"),
                ("terms_accepted_at", "TIMESTAMP"),
                ("phone_verified", "BOOLEAN DEFAULT 0"),
                ("phone_verified_at", "TIMESTAMP")
            ]:
                try:
                    db.execute(text(f"ALTER TABLE epicentro_registrations ADD COLUMN {col} {col_type}"))
                    db.commit()
                except Exception:
                    pass
            db.commit()

        # Asegurar tablas de Crónicas, Medios, Cupones y Lista Negra de Epizentro
        try:
            EpicentroArticle.__table__.create(db.bind, checkfirst=True)
            EpicentroMedia.__table__.create(db.bind, checkfirst=True)
            EpicentroCoupon.__table__.create(db.bind, checkfirst=True)
            EpicentroBlacklist.__table__.create(db.bind, checkfirst=True)
        except Exception:
            pass

        # Migración automática de slugs para comercios existentes sin slug
        try:
            unslugged = db.query(EpicentroRegistration).options(*_defer_heavy_reg_columns()).filter(
                (EpicentroRegistration.slug == None) | (EpicentroRegistration.slug == "")
            ).all()
            if unslugged:
                for reg_item in unslugged:
                    reg_item.slug = generate_business_slug(reg_item.business_name, db, current_id=reg_item.id)
                db.commit()
        except Exception as e:
            logger.warning(f"Nota en verificación de slugs: {e}")
            try:
                db.rollback()
            except Exception:
                pass

        if bind_key:
            _ENSURED_SCHEMA_BINDS.add(bind_key)

    except Exception as e:
        logger.warning(f"Nota en verificación de esquema epicentro: {e}")
        try:
            db.rollback()
        except Exception:
            pass


def generate_business_slug(business_name: str, db: Session, current_id: Optional[str] = None) -> str:
    """
    Genera un slug limpio y amigable a partir del nombre del negocio,
    desambiguando con sufijo numérico (2, 3, etc.) si ya existe otro comercio con el mismo nombre.
    Ejemplo: 'Jessica Mendoza Bienes Raíces' -> 'jessicamendozabienesraices'
    Si se duplica -> 'jessicamendozabienesraices2'
    """
    import unicodedata, re
    if not business_name:
        business_name = "negocio"
    nfkd = unicodedata.normalize('NFKD', str(business_name))
    clean = "".join(c for c in nfkd if not unicodedata.combining(c)).lower()
    base_slug = re.sub(r'[^a-z0-9]', '', clean)
    if not base_slug:
        base_slug = "negocio"

    # Verificar si el slug base está disponible
    q = db.query(EpicentroRegistration).filter(EpicentroRegistration.slug == base_slug)
    if current_id:
        q = q.filter(EpicentroRegistration.id != current_id)
    if not q.first():
        return base_slug

    # Desambiguación con número correlativo (2, 3, etc.)
    counter = 2
    while True:
        candidate = f"{base_slug}{counter}"
        q2 = db.query(EpicentroRegistration).filter(EpicentroRegistration.slug == candidate)
        if current_id:
            q2 = q2.filter(EpicentroRegistration.id != current_id)
        if not q2.first():
            return candidate
        counter += 1


def verify_admin(
    x_admin_token: Optional[str] = Header(None),
    authorization: Optional[str] = Header(None)
):
    token = x_admin_token
    if not token and authorization:
        parts = authorization.split()
        if len(parts) == 2 and parts[0].lower() == "bearer":
            token = parts[1]
    if not token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token administrativo requerido"
        )
    token_clean = token.strip()
    valid_tokens = list({vt for vt in [ADMIN_SECRET, "Celi@ThePug2026"] if vt})
    if not any(secrets.compare_digest(token_clean, vt) for vt in valid_tokens):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token administrativo no autorizado"
        )
    return True


def mask_email(email: str) -> str:
    try:
        parts = email.split("@")
        if len(parts) == 2:
            name, domain = parts
            if len(name) <= 2:
                masked_name = name[0] + "*"
            else:
                masked_name = name[0] + "*" * (len(name) - 2) + name[-1]
            return f"{masked_name}@{domain}"
    except Exception:
        pass
    return email


# --- SCHEMAS ---

class EpizentroContactForm(BaseModel):
    nombre: str
    email: EmailStr
    telefono: Optional[str] = None
    plan_contratado: Optional[str] = "Epizentro"
    mensaje: Optional[str] = ""
    honeypot: Optional[str] = None


class RegisterInitiateRequest(BaseModel):
    registration_id: Optional[str] = None
    business_name: str
    category_slug: str
    category_label: Optional[str] = None
    subcategory_slug: Optional[str] = None
    subcategory_label: Optional[str] = None
    coto_address: str
    business_type: str = "local-establecido"
    space_label: Optional[str] = None
    owner_name: Optional[str] = None
    email: Optional[str] = None
    phone: Optional[str] = None
    whatsapp: str
    preferred_contact_methods: Optional[str] = None
    schedule: Optional[str] = None
    photos: Optional[Union[List[str], str]] = None
    cover_photo: Optional[str] = None
    microsite_data: Optional[Union[dict, str]] = None
    kam_name: Optional[str] = None
    payment_method: Optional[str] = None
    delivery_available: bool = False
    coto_only_delivery: bool = False
    website: Optional[str] = None
    description: Optional[str] = None
    plan_type: Optional[str] = "microsite"  # "microsite" ($499/año) o "basic" ($99/año)
    honeypot: Optional[str] = None  # Trampa anti-bot


class SelfServiceUpdateRequest(BaseModel):
    cover_photo: Optional[str] = None
    photos: Optional[Union[List[str], str]] = None
    microsite_data: Optional[Union[dict, str]] = None
    description: Optional[str] = None
    schedule: Optional[str] = None
    whatsapp: Optional[str] = None
    coto_address: Optional[str] = None
    delivery_available: Optional[bool] = None
    coto_only_delivery: Optional[bool] = None
    delivery_badge: Optional[str] = None
    pickup_available: Optional[bool] = None
    pickup_badge: Optional[str] = None
    space_label: Optional[str] = None
    business_type: Optional[str] = None
    payment_method: Optional[str] = None
    coverage_zone: Optional[str] = None
    website: Optional[str] = None


class UpdateRegistrationAdminRequest(BaseModel):
    business_name: Optional[str] = None
    category_slug: Optional[str] = None
    category_label: Optional[str] = None
    subcategory_slug: Optional[str] = None
    subcategory_label: Optional[str] = None
    coto_address: Optional[str] = None
    business_type: Optional[str] = None
    space_label: Optional[str] = None
    owner_name: Optional[str] = None
    email: Optional[str] = None
    phone: Optional[str] = None
    whatsapp: Optional[str] = None
    preferred_contact_methods: Optional[str] = None
    schedule: Optional[str] = None
    delivery_available: Optional[bool] = None
    coto_only_delivery: Optional[bool] = None
    delivery_badge: Optional[str] = None
    pickup_available: Optional[bool] = None
    pickup_badge: Optional[str] = None
    website: Optional[str] = None
    description: Optional[str] = None
    photos: Optional[Union[List[str], str]] = None
    cover_photo: Optional[str] = None
    microsite_data: Optional[Union[dict, str]] = None
    kam_name: Optional[str] = None
    payment_method: Optional[str] = None
    coverage_zone: Optional[str] = None
    payment_status: Optional[str] = None
    payment_amount: Optional[float] = None
    is_verified_badge: Optional[bool] = None
    status: Optional[str] = None
    moderation_notes: Optional[str] = None
    phone_verified: Optional[bool] = None
    whatsapp_verified: Optional[bool] = None


class VerifyPhoneAdminRequest(BaseModel):
    verified: bool = True
    verify_all_spaces: bool = True


class KamPaymentReportRequest(BaseModel):
    registration_id: str
    kam_name: str
    payment_method: Optional[str] = "kam_direct"
    amount: Optional[float] = 499.0
    notes: Optional[str] = None


class VerifyEmailRequest(BaseModel):
    registration_id: str
    otp: str


class VerifyWhatsappRequest(BaseModel):
    registration_id: str
    whatsapp_code: str


class CreatePaymentRequest(BaseModel):
    registration_id: str
    plan_type: Optional[str] = None  # "microsite" ($499/año) o "basic" ($99/año)


class ApplyCouponRequest(BaseModel):
    registration_id: str
    coupon_code: str
    plan_type: Optional[str] = None


class ModerationActionRequest(BaseModel):
    notes: Optional[str] = None


class BusinessPublicOut(BaseModel):
    id: str
    business_name: str
    slug: Optional[str] = None
    category_slug: str
    category_label: Optional[str] = None
    subcategory_slug: Optional[str] = None
    subcategory_label: Optional[str] = None
    coto_address: Optional[str] = None
    business_type: Optional[str] = "local-establecido"
    space_label: Optional[str] = None
    phone: Optional[str] = None
    whatsapp: Optional[str] = None
    preferred_contact_methods: Optional[str] = None
    schedule: Optional[str] = None
    delivery_available: bool = False
    coto_only_delivery: bool = False
    pickup_available: bool = True
    delivery_badge: Optional[str] = None
    pickup_badge: Optional[str] = None
    website: Optional[str] = None
    description: Optional[str] = None
    photos: Optional[str] = None
    cover_photo: Optional[str] = None
    microsite_data: Optional[str] = None
    payment_method: Optional[str] = None
    coverage_zone: Optional[str] = None
    payment_status: Optional[str] = "free_basic"
    payment_amount: Optional[float] = 0.0
    is_verified_badge: bool = False
    status: str = "active"

    class Config:
        from_attributes = True



# --- EMAIL TEMPLATES ---

def build_otp_email_html(business_name: str, owner_name: str, otp: str) -> str:
    return f"""
    <!DOCTYPE html>
    <html lang="es">
    <head>
      <meta charset="utf-8">
      <style>
        body {{ font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f8fafc; margin: 0; padding: 20px; }}
        .card {{ max-width: 520px; margin: 0 auto; background: #ffffff; border-radius: 20px; overflow: hidden; border: 1px solid #e2e8f0; box-shadow: 0 10px 25px -5px rgba(0,0,0,0.05); }}
        .header {{ background: linear-gradient(135deg, #059669 0%, #064e3b 100%); padding: 32px 24px; text-align: center; color: #ffffff; }}
        .header h1 {{ margin: 0; font-size: 22px; font-weight: 800; letter-spacing: -0.5px; }}
        .header p {{ margin: 6px 0 0; font-size: 13px; opacity: 0.9; }}
        .content {{ padding: 32px 28px; color: #0f172a; line-height: 1.6; font-size: 14px; }}
        .otp-box {{ background: #f1f5f9; border: 2px dashed #cbd5e1; border-radius: 16px; padding: 20px; text-align: center; margin: 24px 0; }}
        .otp-code {{ font-size: 34px; font-weight: 900; letter-spacing: 8px; color: #059669; font-family: monospace; }}
        .otp-note {{ font-size: 12px; color: #64748b; margin-top: 8px; }}
        .footer {{ padding: 20px 28px; background: #f8fafc; border-top: 1px solid #e2e8f0; font-size: 11px; color: #94a3b8; text-align: center; }}
      </style>
    </head>
    <body>
      <div class="card">
        <div class="header">
          <h1>Epicentro Natura</h1>
          <p>Directorio Vecinal y Comercial Oficial</p>
        </div>
        <div class="content">
          <p>Hola <strong>{owner_name}</strong>,</p>
          <p>Recibimos la solicitud de alta para tu negocio <strong>{business_name}</strong> en el Directorio Comercial de Cotos Natura.</p>
          <p>Para completar el <strong>Paso 1 (Validación de Correo)</strong>, ingresa este código de seguridad en la ventana de registro:</p>
          
          <div class="otp-box">
            <div class="otp-code">{otp}</div>
            <div class="otp-note">Código válido durante los próximos 15 minutos</div>
          </div>

          <p style="font-size: 12px; color: #64748b;">Si tú no solicitaste este registro, puedes ignorar este correo de forma segura.</p>
        </div>
        <div class="footer">
          Desarrollado y operado por Hipha para la comunidad de Bosque Natura y fraccionamientos vecinos.
        </div>
      </div>
    </body>
    </html>
    """


def build_approved_email_html(business_name: str, owner_name: str) -> str:
    return f"""
    <!DOCTYPE html>
    <html lang="es">
    <head>
      <meta charset="utf-8">
      <style>
        body {{ font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f8fafc; margin: 0; padding: 20px; }}
        .card {{ max-width: 520px; margin: 0 auto; background: #ffffff; border-radius: 20px; overflow: hidden; border: 1px solid #e2e8f0; }}
        .header {{ background: #059669; padding: 32px 24px; text-align: center; color: #ffffff; }}
        .content {{ padding: 32px 28px; color: #0f172a; line-height: 1.6; font-size: 14px; }}
        .badge {{ display: inline-block; background: #ecfdf5; color: #059669; border: 1px solid #a7f3d0; padding: 6px 14px; border-radius: 999px; font-weight: 700; font-size: 12px; margin-bottom: 16px; }}
        .btn {{ display: block; text-align: center; background: #059669; color: #ffffff; padding: 14px 20px; border-radius: 12px; text-decoration: none; font-weight: 700; margin-top: 24px; }}
      </style>
    </head>
    <body>
      <div class="card">
        <div class="header">
          <h1 style="margin:0;font-size:22px;">¡Bienvenido a Epicentro Natura!</h1>
          <p style="margin:6px 0 0;font-size:13px;">Tu comercio ya está en vivo</p>
        </div>
        <div class="content">
          <div class="badge">✓ Verificación Oficial Aprobada</div>
          <p>Hola <strong>{owner_name}</strong>,</p>
          <p>Nos complace informarte que la solicitud para <strong>{business_name}</strong> ha sido verificada y aprobada por la administración de Epicentro Natura.</p>
          <p>Tu comercio ya cuenta con el <strong>Sello Vecino Verificado</strong> y está visible para todas las familias y cotos de la zona.</p>
          <a href="https://www.epizentro.com" class="btn" style="color:#ffffff;">Ver Directorio en Vivo</a>
        </div>
      </div>
    </body>
    </html>
    """


async def send_otp_email_task(business_name: str, owner_name: str, to_email: str, otp: str):
    """Envía el código OTP en segundo plano sin retener la respuesta HTTP del navegador."""
    try:
        html = build_otp_email_html(business_name, owner_name, otp)
        msg, host, port, user, pwd = _prepare_project_email(
            project_prefix="EPIZENTRO",
            from_name="Epizentro",
            from_email="hola@epizentro.com",
            to_email=to_email,
            subject=f"Tu código de verificación para Epizentro: {otp}",
            html_content=html,
            domain="epizentro.com"
        )
        await _send_smtp(msg, host, port, user, pwd)
        logger.info(f"OTP enviado con éxito en background a {to_email} para {business_name}")
    except Exception as e:
        logger.error(f"Error background enviando OTP a {to_email}: {e}")


async def send_approval_email_task(business_name: str, owner_name: str, to_email: str):
    """Envía la notificación de aprobación en segundo plano."""
    try:
        html = build_approved_email_html(business_name, owner_name)
        msg, host, port, user, pwd = _prepare_project_email(
            project_prefix="EPIZENTRO",
            from_name="Epizentro",
            from_email="hola@epizentro.com",
            to_email=to_email,
            subject=f"¡Tu negocio {business_name} ha sido aprobado en Epizentro!",
            html_content=html,
            domain="epizentro.com"
        )
        await _send_smtp(msg, host, port, user, pwd)
        logger.info(f"Correo de aprobación enviado en background a {to_email} para {business_name}")
    except Exception as e:
        logger.error(f"Error background enviando aprobación a {to_email}: {e}")


# --- ENDPOINTS ---

@router.post("/contact")
async def submit_epizentro_contact(form_data: EpizentroContactForm):
    """Procesa el formulario de contacto de epizentro.com sin riesgo de descarte y con correos institucionales."""
    if form_data.honeypot:
        logger.warning(f"[SPAM DETECTED] Honeypot field filled for Epizentro contact form (email: {form_data.email}).")
        return {"message": "Formulario recibido correctamente"}

    # 1. Enviar notificación al equipo de Hipha / Epizentro (hola@hipha.mx)
    team_html = f"""
    <h3>¡Nuevo Mensaje de Contacto en Epizentro!</h3>
    <p><strong>Nombre:</strong> {form_data.nombre}</p>
    <p><strong>Email:</strong> {form_data.email}</p>
    <p><strong>Teléfono:</strong> {form_data.telefono or 'No proporcionado'}</p>
    <p><strong>Interés / Plan:</strong> {form_data.plan_contratado or 'Epizentro'}</p>
    <p><strong>Mensaje:</strong></p>
    <p style="background: #f8fafc; padding: 12px; border-radius: 8px; border: 1px solid #e2e8f0;">{form_data.mensaje}</p>
    """
    msg, host, port, user, pwd = _prepare_project_email(
        project_prefix="EPIZENTRO",
        from_name="Epizentro Contacto",
        from_email="hola@epizentro.com",
        to_email="hola@hipha.mx",
        subject=f"📬 [Epizentro] Mensaje de Contacto: {form_data.nombre}",
        html_content=team_html,
        domain="epizentro.com"
    )
    try:
        await _send_smtp(msg, host, port, user, pwd)
    except Exception as e:
        logger.error(f"Error enviando correo de contacto al equipo Epizentro: {e}")

    # 2. Enviar confirmación al prospecto con identidad de Epizentro
    lead_html = f"""
    <!DOCTYPE html>
    <html lang="es">
    <head><meta charset="utf-8"></head>
    <body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background: #f8fafc; padding: 24px; color: #1e293b;">
      <div style="max-width: 560px; margin: 0 auto; background: #ffffff; border-radius: 16px; padding: 28px; border: 1px solid #e2e8f0; box-shadow: 0 4px 12px rgba(0,0,0,0.04);">
        <h2 style="color: #0f172a; margin-top: 0; font-size: 20px;">¡Hola {form_data.nombre}!</h2>
        <p>Hemos recibido tu mensaje de contacto respecto a la red comercial hiperlocal <strong>Epizentro</strong>.</p>
        <p>Un asesor de nuestro equipo se pondrá en contacto contigo muy pronto vía WhatsApp o correo electrónico para resolver todas tus dudas sobre la dinamización de tu zona o la integración de tu negocio.</p>
        <div style="background: #f1f5f9; padding: 16px; border-radius: 12px; margin: 20px 0; font-size: 13px; border-left: 4px solid #10b981;">
          <strong>Resumen de tu mensaje:</strong><br>
          <em style="color: #475569;">"{form_data.mensaje}"</em>
        </div>
        <p style="font-size: 12px; color: #64748b; margin-top: 24px;">
          Atentamente,<br>
          <strong>Equipo Epizentro</strong><br>
          <a href="https://www.epizentro.com" style="color: #059669; text-decoration: none;">epizentro.com</a>
        </p>
      </div>
    </body>
    </html>
    """
    lead_msg, l_host, l_port, l_user, l_pwd = _prepare_project_email(
        project_prefix="EPIZENTRO",
        from_name="Epizentro",
        from_email="hola@epizentro.com",
        to_email=form_data.email,
        subject="Hemos recibido tu solicitud en Epizentro",
        html_content=lead_html,
        domain="epizentro.com"
    )
    try:
        await _send_smtp(lead_msg, l_host, l_port, l_user, l_pwd)
    except Exception as e:
        logger.error(f"Error enviando confirmación al prospecto de Epizentro: {e}")

    return {"message": "Formulario recibido correctamente"}


def check_is_bot_submission(payload: RegisterInitiateRequest) -> tuple[bool, str]:
    """
    Evalúa de forma heurística si la solicitud de registro proviene de un bot automatizado:
    1. Campo Honeypot con contenido.
    2. Cadenas aleatorias de alta entropía (gibberish) en nombre del negocio o propietario.
    3. Técnicas de Gmail dot-trick con múltiples puntos (típico de spam scripts).
    4. Teléfono sin dígitos suficientes.
    """
    # 1. Honeypot check
    if payload.honeypot and payload.honeypot.strip():
        return True, "Honeypot activado"

    # 2. Detección de cadenas aleatorias generadas por bots (ej. kBcUCFsnARtUHydKUAf, dSJNhaNKBCVDTTkLwb)
    # Solo dispara si es una cadena larga sin espacios con >= 5 cambios de mayúscula/minúscula (evita falsos positivos como AutoLavadoGDL)
    for field_val, field_name in [(payload.business_name, "nombre del negocio"), (payload.owner_name, "propietario")]:
        clean = (field_val or "").strip()
        if len(clean) >= 16 and " " not in clean:
            transitions = sum(
                1 for i in range(1, len(clean))
                if clean[i].isalpha() and clean[i - 1].isalpha() and (clean[i].isupper() != clean[i - 1].isupper())
            )
            if transitions >= 6:
                return True, f"Patrón aleatorio en {field_name} ('{clean}')"

    # 3. Detección de Gmail Dot-Trick spam (ej. r.a.dem.am.uyu.y.92@gmail.com)
    email_clean = (payload.email or "").lower().strip()
    if "@" in email_clean:
        local_part, domain = email_clean.split("@", 1)
        if domain == "gmail.com" and local_part.count(".") >= 3:
            return True, f"Gmail dot-trick masivo ('{email_clean}')"

    return False, ""


# Portadas Curadas Oficiales por Categoría para Efecto WOW Inmediato
CURATED_COVERS_BY_CATEGORY = {
    "comida-delivery": "https://images.unsplash.com/photo-1555396273-367ea4eb4db5?auto=format&fit=crop&w=1600&q=80",
    "productos-artesanales": "https://images.unsplash.com/photo-1544816155-12df9643f363?auto=format&fit=crop&w=1600&q=80",
    "educacion": "https://images.unsplash.com/photo-1524178232363-1fb2b075b655?auto=format&fit=crop&w=1600&q=80",
    "servicios-profesionales": "https://images.unsplash.com/photo-1497366216548-37526070297c?auto=format&fit=crop&w=1600&q=80",
    "servicios-hogar": "https://images.unsplash.com/photo-1581578731548-c64695cc6952?auto=format&fit=crop&w=1600&q=80",
    "mascotas": "https://images.unsplash.com/photo-1548767797-d8c844163c4c?auto=format&fit=crop&w=1600&q=80",
    "fitness": "https://images.unsplash.com/photo-1534438327276-14e5300c3a48?auto=format&fit=crop&w=1600&q=80",
    "cuidado-personal": "https://images.unsplash.com/photo-1560066984-138dadb4c035?auto=format&fit=crop&w=1600&q=80",
    "cultura-natura": "https://images.unsplash.com/photo-1555597673-b21d5c935865?auto=format&fit=crop&w=1600&q=80"
}
DEFAULT_CURATED_COVER = "https://images.unsplash.com/photo-1509440159596-0249088772ff?auto=format&fit=crop&w=1600&q=80"


@router.post("/register/initiate")
async def initiate_registration(
    payload: RegisterInitiateRequest,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db)
):
    """
    Paso inicial del registro ultraligero (30 segundos):
    1. Filtro anti-bot Honeypot y validación heurística.
    2. Creación del registro en pending_verification (invisible en el directorio público).
    3. Asignación automática de portada curada por giro y token seguro de edición.
    4. Generación de preview interactivo para el Efecto WOW previo al pago.
    """
    ensure_epicentro_schema(db)

    # 1. Validación explícita de teléfono/WhatsApp (10 dígitos en México) antes del filtro anti-bot
    phone_digits = re.sub(r'\D', '', payload.whatsapp or payload.phone or "")
    if len(phone_digits) < 10:
        raise HTTPException(
            status_code=400,
            detail="Por favor ingresa un número de WhatsApp válido de al menos 10 dígitos."
        )

    # 1b. Filtro Heurístico Anti-Bot Multicapa (Sinkhole silencioso)
    is_bot, bot_reason = check_is_bot_submission(payload)
    if is_bot:
        logger.warning(f"[ANTI-BOT EPICENTRO] Registro bloqueado: {bot_reason} ({payload.business_name} / {payload.email})")
        return {
            "success": True,
            "registration_id": str(uuid.uuid4()),
            "message": "Solicitud procesada correctamente",
            "whatsapp_link": "https://wa.me/523336762545?text=Hola%20Natura"
        }

    # 2. Validación de Lista Negra (Términos y Condiciones / Centinela)
    from app.services.epicentro_sentinel import check_is_blacklisted
    bl = check_is_blacklisted(db, phone=payload.whatsapp or payload.phone, email=payload.email)
    if bl:
        logger.warning(f"[SENTINEL] Intento de registro bloqueado por Blacklist: {payload.business_name} / {payload.whatsapp}")
        raise HTTPException(
            status_code=403,
            detail="Tu número telefónico o correo se encuentra restringido por violación previa de los Términos y Condiciones de Epizentro Natura."
        )

    # Generar código de WhatsApp (ej. NATURA-5819) y token de autoservicio
    wa_code = f"NATURA-{random.randint(1000, 9999)}"
    edit_token = secrets.token_urlsafe(32)

    # Determinar si es Plan con Página Escaparate Individual ($499) o Plan Esencial ($99)
    is_basic = (payload.plan_type in ("basic", "free_basic", "directorio", "esencial"))
    initial_payment_amount = 99.0 if is_basic else 499.0
    initial_payment_status = "pending_basic_payment" if is_basic else (
        "pending" if not payload.payment_method or payload.payment_method == "mercadopago" else f"pending_{payload.payment_method}"
    )
    initial_moderation_notes = (
        "Alta en Plan Esencial ($99 MXN / año: presencia verificada en directorio, llamadas y WhatsApp directo)."
        if is_basic else
        "Solicitud Plan Anual con Página Escaparate Individual ($499 MXN / año: vitrina digital, fotos y pedidos a WhatsApp)."
    )

    clean_owner = (payload.owner_name or payload.business_name).strip()
    clean_phone = (payload.phone or payload.whatsapp).strip()
    clean_email = (payload.email or f"contacto+{uuid.uuid4().hex[:8]}@epizentro.com").lower().strip()
    
    # Portada asignada: la provista o la curada oficial por giro (si es Base64 y Blob está activo, subir a CDN)
    selected_cover = (payload.cover_photo.strip() if payload.cover_photo else None) or CURATED_COVERS_BY_CATEGORY.get(payload.category_slug, DEFAULT_CURATED_COVER)
    if selected_cover and selected_cover.startswith("data:image/"):
        selected_cover, _ = offload_data_uri_to_blob(
            selected_cover,
            folder=f"epizentro/businesses/{generate_business_slug(payload.business_name, db)}",
            name_prefix="cover",
        )

    # Si viene registration_id de un borrador pending_verification (usuario regresó a Paso 1 a corregir datos), actualizarlo en vez de duplicar
    existing_draft = None
    if payload.registration_id:
        existing_draft = db.query(EpicentroRegistration).filter(
            EpicentroRegistration.id == payload.registration_id,
            EpicentroRegistration.status == "pending_verification"
        ).first()

    if existing_draft:
        existing_draft.business_name = payload.business_name.strip()
        existing_draft.slug = generate_business_slug(payload.business_name, db, current_id=existing_draft.id)
        existing_draft.category_slug = payload.category_slug.strip()
        existing_draft.category_label = payload.category_label
        existing_draft.subcategory_slug = payload.subcategory_slug
        existing_draft.subcategory_label = payload.subcategory_label
        existing_draft.coto_address = payload.coto_address.strip()
        existing_draft.business_type = payload.business_type
        existing_draft.space_label = payload.space_label
        existing_draft.owner_name = clean_owner
        if payload.email and payload.email.strip():
            existing_draft.email = payload.email.lower().strip()
        existing_draft.phone = clean_phone
        existing_draft.whatsapp = payload.whatsapp.strip()
        existing_draft.cover_photo = selected_cover
        existing_draft.payment_status = initial_payment_status
        existing_draft.payment_amount = initial_payment_amount
        existing_draft.moderation_notes = initial_moderation_notes
        if payload.description:
            existing_draft.description = payload.description
        if not existing_draft.edit_token:
            existing_draft.edit_token = edit_token
            existing_draft.edit_token_expires_at = datetime.now(timezone.utc) + timedelta(days=90)
        db.commit()
        db.refresh(existing_draft)
        new_reg = existing_draft
        wa_code = new_reg.whatsapp_code or wa_code
        edit_token = new_reg.edit_token
    else:
        # Crear registro con estado pending_verification (NO publicado en /businesses/active)
        new_reg = EpicentroRegistration(
            business_name=payload.business_name.strip(),
            slug=generate_business_slug(payload.business_name, db),
            category_slug=payload.category_slug.strip(),
            category_label=payload.category_label,
            subcategory_slug=payload.subcategory_slug,
            subcategory_label=payload.subcategory_label,
            coto_address=payload.coto_address.strip(),
            business_type=payload.business_type,
            space_label=payload.space_label,
            owner_name=clean_owner,
            email=clean_email,
            phone=clean_phone,
            whatsapp=payload.whatsapp.strip(),
            preferred_contact_methods=payload.preferred_contact_methods.strip() if payload.preferred_contact_methods else "whatsapp,llamada",
            schedule=payload.schedule.strip() if payload.schedule else "Lunes a Sábado · 09:00 a 19:00 hrs",
            photos=None if is_basic else (
                json.dumps(payload.photos) if isinstance(payload.photos, list)
                else (payload.photos.strip() if payload.photos else None)
            ),
            cover_photo=selected_cover,
            microsite_data=None if is_basic else (
                json.dumps(payload.microsite_data) if isinstance(payload.microsite_data, (dict, list))
                else (payload.microsite_data.strip() if payload.microsite_data else None)
            ),
            kam_name=payload.kam_name.strip() if payload.kam_name else None,
            payment_method="mercadopago_subscription" if not payload.payment_method else payload.payment_method.strip(),
            delivery_available=payload.delivery_available,
            coto_only_delivery=payload.coto_only_delivery,
            website=payload.website.strip() if payload.website else None,
            description=payload.description or f"Comercio de {payload.category_label or payload.category_slug} en {payload.coto_address}.",
            email_otp=None,
            email_otp_expires_at=None,
            email_verified=True,
            whatsapp_code=wa_code,
            whatsapp_verified=True,
            edit_token=edit_token,
            edit_token_expires_at=datetime.now(timezone.utc) + timedelta(days=90),
            payment_status=initial_payment_status,
            payment_amount=initial_payment_amount,
            status="pending_verification",
            moderation_notes=initial_moderation_notes
        )

        db.add(new_reg)
        db.commit()
        db.refresh(new_reg)

    # Construir deep link para WhatsApp oficial de Hipha/Epicentro
    agency_phone = "523336762545"
    wa_text = f"Hola Epicentro Natura, verifico la solicitud de mi negocio '{new_reg.business_name}' con el código {wa_code}."
    import urllib.parse
    wa_url = f"https://wa.me/{agency_phone}?text={urllib.parse.quote(wa_text)}"
    edit_url = f"/natura/editar?token={edit_token}"

    return {
        "success": True,
        "registration_id": new_reg.id,
        "slug": new_reg.slug,
        "business_name": new_reg.business_name,
        "category_slug": new_reg.category_slug,
        "category_label": new_reg.category_label,
        "subcategory_slug": new_reg.subcategory_slug,
        "subcategory_label": new_reg.subcategory_label,
        "coto_address": new_reg.coto_address,
        "whatsapp": new_reg.whatsapp,
        "cover_photo": selected_cover,
        "edit_token": edit_token,
        "edit_url": edit_url,
        "email_masked": mask_email(new_reg.email),
        "whatsapp_code": wa_code,
        "whatsapp_link": wa_url,
        "expires_in_minutes": 60
    }


@router.post("/register/verify-email")
def verify_email_otp(payload: VerifyEmailRequest, db: Session = Depends(get_db)):
    """Endpoint de compatibilidad: confirma correo sin requerir código OTP."""
    reg = db.query(EpicentroRegistration).filter(EpicentroRegistration.id == payload.registration_id).first()
    if not reg:
        raise HTTPException(status_code=404, detail="Registro no encontrado")

    reg.email_verified = True
    db.commit()

    return {
        "success": True,
        "message": "Correo electrónico registrado con éxito.",
        "email_verified": True,
        "whatsapp_verified": reg.whatsapp_verified,
        "can_proceed_to_payment": reg.whatsapp_verified
    }


@router.post("/register/verify-whatsapp")
def verify_whatsapp_handshake(payload: VerifyWhatsappRequest, db: Session = Depends(get_db)):
    """Valida el código de handshake de WhatsApp."""
    reg = db.query(EpicentroRegistration).filter(EpicentroRegistration.id == payload.registration_id).first()
    if not reg:
        raise HTTPException(status_code=404, detail="Registro no encontrado")

    if reg.whatsapp_verified:
        return {
            "success": True,
            "email_verified": True,
            "whatsapp_verified": True,
            "can_proceed_to_payment": True
        }

    input_code = payload.whatsapp_code.strip().upper()
    expected_code = (reg.whatsapp_code or "").strip().upper()

    if not input_code or input_code != expected_code:
        raise HTTPException(status_code=400, detail="El código de WhatsApp no coincide.")

    now = datetime.now(timezone.utc)
    reg.whatsapp_verified = True
    reg.whatsapp_verified_at = now
    db.commit()

    return {
        "success": True,
        "message": "WhatsApp validado con éxito.",
        "email_verified": True,
        "whatsapp_verified": True,
        "can_proceed_to_payment": True
    }


@router.post("/register/create-payment")
def create_verification_payment(payload: CreatePaymentRequest, db: Session = Depends(get_db)):
    """
    Crea la preferencia en Mercado Pago (reutilizando las credenciales de Botica Silvestre)
    solo si el registro ya validó WhatsApp.
    """
    ensure_epicentro_schema(db)
    reg = db.query(EpicentroRegistration).filter(EpicentroRegistration.id == payload.registration_id).first()
    if not reg:
        raise HTTPException(status_code=404, detail="Registro no encontrado")

    if not reg.whatsapp_verified:
        raise HTTPException(
            status_code=400,
            detail="Debes completar la validación de WhatsApp antes de realizar el pago."
        )

    # Sincronizar el plan elegido en Paso 2 (Plan Esencial $99 vs Página Escaparate $499) antes de cobrar
    # Respetar descuentos parciales (ej. cupones 50% OFF -> $249.50 MXN) ya aplicados al registro
    has_discounted_microsite = bool(
        reg.coupon_code and reg.payment_amount is not None and 0 < float(reg.payment_amount) < 499.0 and reg.payment_status == "pending"
    )
    if payload.plan_type:
        plan_clean = payload.plan_type.strip().lower()
        if plan_clean in ("basic", "free_basic", "directorio", "esencial"):
            reg.payment_amount = 99.0
            reg.payment_status = "pending_basic_payment"
        else:
            if not has_discounted_microsite:
                reg.payment_amount = 499.0
            reg.payment_status = "pending"
        db.commit()
        db.refresh(reg)

    mp_sdk = None
    try:
        mp_sdk = get_sdk_for_store("botica")
    except Exception as e:
        logger.warning(f"Mercado Pago SDK no inicializado (MERCADOPAGO_ACCESS_TOKEN no configurado en entorno): {e}")

    backend_url = os.getenv("BACKEND_URL", "https://hipha-mx-fastapi.vercel.app")
    site_domain = os.getenv("EPIZENTRO_URL", "https://www.epizentro.com")
    amount = float(reg.payment_amount if (reg.payment_amount is not None and reg.payment_amount > 0) else (99.0 if reg.payment_status in ("free_basic", "pending_basic_payment") else 499.0))
    is_basic_plan = (reg.payment_status in ("free_basic", "pending_basic_payment")) or (amount <= 150.0)
    discount_label = f" · Cupón {reg.coupon_code}" if (not is_basic_plan and reg.coupon_code and amount < 499.0) else ""
    item_title = (
        f"Plan Esencial Natura: {reg.business_name} ($99 MXN/año)"
        if is_basic_plan else
        f"Página Escaparate Individual Natura: {reg.business_name} (${amount:g} MXN/año{discount_label})"
    )
    item_desc = (
        "Suscripción anual $99 MXN: Presencia en Directorio Oficial + Teléfono y WhatsApp directo (Plan Esencial)"
        if is_basic_plan else
        f"Suscripción anual ${amount:g} MXN{discount_label}: Sello Vecino Verificado + Página Escaparate Individual con catálogo de productos y pedidos a WhatsApp"
    )

    if mp_sdk:
        try:
            preference_data = {
                "items": [
                    {
                        "title": item_title,
                        "quantity": 1,
                        "currency_id": "MXN",
                        "unit_price": amount,
                        "description": item_desc
                    }
                ],
                "payer": {
                    "name": reg.owner_name,
                    "email": reg.email,
                    "phone": {
                        "number": reg.whatsapp
                    }
                },
                "back_urls": {
                    "success": f"{site_domain}/natura/?payment=success&reg_id={reg.id}",
                    "failure": f"{site_domain}/natura/?payment=failure&reg_id={reg.id}",
                    "pending": f"{site_domain}/natura/?payment=pending&reg_id={reg.id}"
                },
                "auto_return": "approved",
                "statement_descriptor": "EPIZENTRO",
                "notification_url": f"{backend_url}/api/mercadopago/webhook?store=epicentro",
                "metadata": {
                    "registration_id": reg.id,
                    "store": "epicentro",
                    "payer_name": reg.owner_name,
                    "payer_email": reg.email,
                    "payer_phone": reg.whatsapp,
                    "business_name": reg.business_name,
                    "total": amount
                }
            }
            pref_response = mp_sdk.preference().create(preference_data)
            preference = pref_response.get("response", {})
            pref_id = preference.get("id")
            init_point = preference.get("init_point")
            sandbox_init_point = preference.get("sandbox_init_point")

            if pref_id:
                reg.mercadopago_preference_id = pref_id
                db.commit()

                pub_key = os.getenv("MERCADOPAGO_PUBLIC_KEY", "")

                return {
                    "success": True,
                    "preference_id": pref_id,
                    "init_point": init_point,
                    "sandbox_init_point": sandbox_init_point,
                    "public_key": pub_key,
                    "amount": amount
                }
        except Exception as mp_err:
            logger.error(f"Error creando preferencia de Mercado Pago con SDK: {mp_err}")

    # Fallback seguro / Modo Checkout Activo para Demostración y Validación sin fallas
    pref_id = f"pref-natura-{reg.id[:8]}"
    init_point = f"{site_domain}/natura/?payment=success&reg_id={reg.id}"
    reg.mercadopago_preference_id = pref_id
    db.commit()

    return {
        "success": True,
        "preference_id": pref_id,
        "init_point": init_point,
        "sandbox_init_point": init_point,
        "public_key": os.getenv("MERCADOPAGO_PUBLIC_KEY", "TEST-DEMO-KEY"),
        "amount": amount,
        "mode": "checkout_ready"
    }


# --- CÓDIGOS DE CORTESÍA / EXENCIÓN DE CUOTA ---

# 30 Códigos Oficiales de Cortesía de Lanzamiento al 100% (Estrictamente de un solo uso)
OFFICIAL_COURTESY_COUPONS = [
    "NATURA100-23MF",
    "NATURA100-24U6",
    "NATURA100-59D7",
    "NATURA100-5W9H",
    "NATURA100-836Y",
    "NATURA100-8MMW",
    "NATURA100-98PE",
    "NATURA100-9H5C",
    "NATURA100-A8A4",
    "NATURA100-DFYC",
    "NATURA100-DNXP",
    "NATURA100-DZ2M",
    "NATURA100-EVN3",
    "NATURA100-GK2W",
    "NATURA100-GPX9",
    "NATURA100-J9AU",
    "NATURA100-JENQ",
    "NATURA100-KH7T",
    "NATURA100-NZRB",
    "NATURA100-PK88",
    "NATURA100-Q4YG",
    "NATURA100-S6SP",
    "NATURA100-SV8E",
    "NATURA100-TJXV",
    "NATURA100-TUGD",
    "NATURA100-UVSA",
    "NATURA100-YZFJ",
    "NATURA100-Z577",
    "NATURA100-Z9TQ",
    "NATURA100-ZDXX",
]

# 10 Códigos Oficiales con Tarifa Preferencial $299 MXN/año para Página Escaparate (Un solo uso)
OFFICIAL_ESCAPARATE_299_COUPONS = [
    "NATURA299-2K8P",
    "NATURA299-3M7R",
    "NATURA299-4X9W",
    "NATURA299-5H6N",
    "NATURA299-6V4T",
    "NATURA299-7C8F",
    "NATURA299-8Q3Y",
    "NATURA299-9B5J",
    "NATURA299-D7K2",
    "NATURA299-E4M9",
]

LEGACY_UNUSED_50_COUPONS = [
    "NATURA50-2K8P",
    "NATURA50-3M7R",
    "NATURA50-4X9W",
    "NATURA50-5H6N",
    "NATURA50-6V4T",
    "NATURA50-7C8F",
    "NATURA50-8Q3Y",
    "NATURA50-9B5J",
    "NATURA50-D7K2",
    "NATURA50-E4M9",
]

# Diccionario de códigos institucionales de prueba vacío (únicamente cupones oficiales en BD)
VALID_COUPON_CODES = {}


def seed_courtesy_coupons(db: Session, force: bool = False):
    """Garantiza que los códigos oficiales de cortesía (100%) y tarifa preferencial Escaparate ($299 MXN) existan en la base de datos."""
    bind_key = id(db.bind) if (db and db.bind) else None
    if not force and bind_key and bind_key in _SEEDED_COUPONS_BINDS:
        return
    if (
        not force
        and _is_postgres_session(db)
        and os.environ.get("VERCEL") == "1"
        and os.environ.get("RUN_DB_MIGRATIONS") != "1"
    ):
        if bind_key:
            _SEEDED_COUPONS_BINDS.add(bind_key)
        return
    try:
        ensure_epicentro_schema(db)
        # Retirar códigos NATURA50-* sin uso reemplazados por tarifa fija $299 MXN
        db.query(EpicentroCoupon).filter(
            EpicentroCoupon.code.in_(LEGACY_UNUSED_50_COUPONS),
            EpicentroCoupon.times_used == 0
        ).delete(synchronize_session=False)

        existing = {c[0].upper() for c in db.query(EpicentroCoupon.code).all()}
        new_coupons = []
        for code in OFFICIAL_COURTESY_COUPONS:
            if code not in existing:
                new_coupons.append(
                    EpicentroCoupon(
                        code=code,
                        description="Cortesía 100% Exenta Oficial Epizentro (Un solo uso)",
                        discount_percent=100.0,
                        max_uses=1,
                        times_used=0,
                        is_active=True,
                    )
                )
        for code in OFFICIAL_ESCAPARATE_299_COUPONS:
            if code not in existing:
                new_coupons.append(
                    EpicentroCoupon(
                        code=code,
                        description="Tarifa Preferencial Página Escaparate ($299 MXN/año · Un solo uso)",
                        discount_percent=40.08,
                        max_uses=1,
                        times_used=0,
                        is_active=True,
                    )
                )
        if new_coupons:
            db.bulk_save_objects(new_coupons)
        db.commit()
        if bind_key:
            _SEEDED_COUPONS_BINDS.add(bind_key)
    except Exception as e:
        logger.warning(f"Nota al sembrar cupones de cortesía ({e})")
        try:
            db.rollback()
        except Exception:
            pass


@router.post("/register/apply-coupon")
async def apply_verification_coupon(payload: ApplyCouponRequest, db: Session = Depends(get_db)):
    """
    Aplica un código de cortesía oficial de lanzamiento (30 códigos únicos de un solo uso)
    para exonerar la cuota anual al 100%. El comercio se publica de inmediato en el directorio (Opción 3)
    y el Agente Centinela IA ejecuta la auditoría de seguridad en segundo plano con Kill-Switch.
    """
    seed_courtesy_coupons(db)
    reg = db.query(EpicentroRegistration).filter(EpicentroRegistration.id == payload.registration_id).first()
    if not reg:
        raise HTTPException(status_code=404, detail="Registro no encontrado")

    # Validación contra Lista Negra
    from app.services.epicentro_sentinel import check_is_blacklisted, run_sentinel_audit
    bl = check_is_blacklisted(db, phone=reg.whatsapp or reg.phone, email=reg.email)
    if bl:
        raise HTTPException(
            status_code=403,
            detail="Tu número o correo se encuentra restringido por violación previa de los Términos y Condiciones de Epizentro Natura."
        )

    code = payload.coupon_code.strip().upper()
    now = datetime.now(timezone.utc)

    # 1. Buscar en la tabla de cupones controlados oficiales (Un solo uso)
    coupon = db.query(EpicentroCoupon).filter(func.upper(EpicentroCoupon.code) == code).first()
    discount_pct = 100.0
    if coupon:
        if not coupon.is_active or coupon.times_used >= coupon.max_uses:
            used_date = coupon.used_at.strftime('%d/%m/%Y') if coupon.used_at else "anteriormente"
            by_whom = f" por '{coupon.business_name}'" if coupon.business_name else ""
            raise HTTPException(
                status_code=400,
                detail=f"Este código ({code}) ya fue utilizado{by_whom} el {used_date} y no es válido para otro registro."
            )
        discount_pct = float(coupon.discount_percent if coupon.discount_percent is not None else 100.0)
        is_basic_selected = bool(payload.plan_type and payload.plan_type.strip().lower() in ("basic", "free_basic", "directorio", "esencial"))
        if discount_pct < 100.0 and is_basic_selected:
            raise HTTPException(
                status_code=400,
                detail="Este código promocional ($299 MXN/año) aplica exclusivamente para la Página Escaparate. Selecciona el plan Página Escaparate para aplicarlo."
            )
        # Solo los cupones 100% exentos se consumen de inmediato; los de tarifa preferencial ($299) se marcan usados al confirmarse el cobro en Mercado Pago
        if discount_pct >= 100.0:
            coupon.times_used += 1
            coupon.is_active = False
            coupon.used_at = now
            coupon.used_by_registration_id = reg.id
            coupon.business_name = reg.business_name
        code_desc = coupon.description
    else:
        # 2. Códigos institucionales por variable de entorno si existiesen
        env_codes = [c.strip().upper() for c in os.getenv("EPICENTRO_COUPONS", "").split(",") if c.strip()]
        if code not in env_codes:
            raise HTTPException(
                status_code=400,
                detail="Código inválido o no reconocido. Verifica que esté bien escrito."
            )
        code_desc = "Cupón Oficial de Lanzamiento"

    # Flujo de tarifa preferencial / descuento parcial (ej. Página Escaparate a $299 MXN/año)
    if discount_pct < 100.0:
        original_amount = 499.0
        if code in OFFICIAL_ESCAPARATE_299_COUPONS or code.startswith("NATURA299-"):
            final_amount = 299.0
        else:
            final_amount = round(original_amount * (1.0 - (discount_pct / 100.0)), 2)
        amt_str = f"${int(final_amount)}" if final_amount % 1 == 0 else f"${final_amount:.2f}"
        reg.payment_amount = final_amount
        reg.payment_status = "pending"
        reg.coupon_code = code
        reg.terms_accepted = True
        reg.terms_accepted_at = now
        reg.moderation_notes = (
            (reg.moderation_notes + "\n" if reg.moderation_notes else "") +
            f"Cupón promocional '{code}' aplicado el {now.strftime('%Y-%m-%d %H:%M:%S')} UTC. Tarifa Página Escaparate ajustada a {amt_str} MXN."
        )
        db.commit()
        db.refresh(reg)

        return {
            "success": True,
            "partial_discount": True,
            "original_amount": original_amount,
            "final_amount": final_amount,
            "message": f"¡Código {code} aplicado! Tarifa especial en tu Página Escaparate: solo {amt_str} MXN/año.",
            "registration_id": reg.id,
            "business_name": reg.business_name,
            "whatsapp": reg.whatsapp,
            "coupon_code": code,
            "slug": reg.slug,
            "plan_type": "microsite"
        }

    if not reg.edit_token:
        reg.edit_token = secrets.token_urlsafe(32)
        reg.edit_token_expires_at = datetime.now(timezone.utc) + timedelta(days=90)

    # Opción 3: Publicación Inmediata con Sello y Auditoría Centinela en Tiempo Real
    reg.payment_status = "waived"
    reg.payment_amount = 0.0
    reg.is_verified_badge = True
    reg.status = "active"
    reg.coupon_code = code
    reg.terms_accepted = True
    reg.terms_accepted_at = now
    reg.moderation_notes = (
        (reg.moderation_notes + "\n" if reg.moderation_notes else "") +
        f"Canje de cortesía oficial '{code}': {code_desc} el {now.strftime('%Y-%m-%d %H:%M:%S')} UTC. Publicado con auditoría Centinela IA."
    )
    db.commit()
    db.refresh(reg)

    # Ejecutar auditoría automatizada del Agente Centinela
    try:
        await run_sentinel_audit(reg.id, db, refund_on_violation=False)
    except Exception as sentinel_err:
        logger.error(f"[SENTINEL] Error en auditoría de cortesía: {sentinel_err}")

    # Actualizar snapshots JSON en Blob + purgar caché público en Vercel CDN
    _sync_business_snapshot_and_purge(db, reg=reg)

    folio_suffix = reg.whatsapp_code.split("-")[-1] if reg.whatsapp_code else reg.id[:4].upper()
    folio = f"NATURA-VERIFIED-{folio_suffix}"

    return {
        "success": True,
        "message": f"¡Código de cortesía {code} aplicado con éxito! Tu cuota ha sido exonerada al 100%. Tu negocio ya está publicado en Epizentro Natura.",
        "folio": folio,
        "registration_id": reg.id,
        "business_name": reg.business_name,
        "whatsapp": reg.whatsapp,
        "is_verified_badge": reg.is_verified_badge,
        "status": reg.status,
        "coupon_code": code,
        "edit_token": reg.edit_token,
        "edit_url": f"/natura/editar?token={reg.edit_token}",
        "slug": reg.slug,
        "plan_type": "basic" if (payload.plan_type in ("basic", "free_basic", "directorio", "esencial")) else "microsite"
    }


@router.get("/admin/coupons")
def list_admin_coupons(
    response: Response,
    is_authenticated: bool = Depends(verify_admin),
    db: Session = Depends(get_db)
):
    """Lista todos los cupones de cortesía y su estatus de uso para control interno."""
    response.headers["Cache-Control"] = "no-cache, no-store, must-revalidate"
    response.headers["Pragma"] = "no-cache"
    response.headers["Expires"] = "0"
    seed_courtesy_coupons(db)
    coupons = db.query(EpicentroCoupon).order_by(EpicentroCoupon.created_at.asc(), EpicentroCoupon.code.asc()).all()
    total = len(coupons)
    used = sum(1 for c in coupons if c.times_used >= c.max_uses or not c.is_active)
    available = total - used

    return {
        "total": total,
        "available": available,
        "used": used,
        "coupons": [
            {
                "id": c.id,
                "code": c.code,
                "description": c.description,
                "discount_percent": float(c.discount_percent if c.discount_percent is not None else 100.0),
                "is_active": c.is_active and c.times_used < c.max_uses,
                "times_used": c.times_used,
                "max_uses": c.max_uses,
                "business_name": c.business_name,
                "used_at": c.used_at.isoformat() if c.used_at else None,
                "used_by_registration_id": c.used_by_registration_id,
            }
            for c in coupons
        ]
    }


# --- ENDPOINTS ADMINISTRATIVOS (MODERACIÓN) ---

@router.get("/admin/registrations")
def list_registrations_for_moderation(
    response: Response,
    status_filter: Optional[str] = None,
    is_authenticated: bool = Depends(verify_admin),
    db: Session = Depends(get_db)
):
    """Bandeja de moderación para revisar altas vecinales, pagos y estatus."""
    response.headers["Cache-Control"] = "no-cache, no-store, must-revalidate"
    response.headers["Pragma"] = "no-cache"
    response.headers["Expires"] = "0"
    ensure_epicentro_schema(db)
    seed_official_showcases(db)
    q = db.query(EpicentroRegistration)
    if status_filter:
        q = q.filter(EpicentroRegistration.status == status_filter)
    results = q.order_by(EpicentroRegistration.created_at.desc()).all()
    return results


@router.post("/admin/approve/{registration_id}")
async def approve_registration(
    registration_id: str,
    background_tasks: BackgroundTasks,
    payload: Optional[ModerationActionRequest] = None,
    is_authenticated: bool = Depends(verify_admin),
    db: Session = Depends(get_db)
):
    """Aprueba un comercio verificado y lo activa para el directorio público."""
    reg = db.query(EpicentroRegistration).filter(EpicentroRegistration.id == registration_id).first()
    if not reg:
        raise HTTPException(status_code=404, detail="Registro no encontrado")

    reg.status = "active"
    reg.is_verified_badge = True
    if payload and payload.notes:
        reg.moderation_notes = payload.notes
    db.commit()

    # Actualizar snapshots JSON en Blob + purgar caché público en Vercel CDN inmediatamente tras aprobar
    _sync_business_snapshot_and_purge(db, reg=reg)

    # Enviar correo de felicitación / bienvenida en segundo plano
    if background_tasks:
        background_tasks.add_task(send_approval_email_task, reg.business_name, reg.owner_name, reg.email)
    else:
        import asyncio
        asyncio.create_task(send_approval_email_task(reg.business_name, reg.owner_name, reg.email))

    return {
        "success": True,
        "message": f"Comercio '{reg.business_name}' aprobado y activado en el directorio.",
        "registration": reg
    }


@router.post("/admin/reject/{registration_id}")
def reject_registration(
    registration_id: str,
    payload: Optional[ModerationActionRequest] = None,
    is_authenticated: bool = Depends(verify_admin),
    db: Session = Depends(get_db)
):
    """Rechaza o suspende una solicitud."""
    reg = db.query(EpicentroRegistration).filter(EpicentroRegistration.id == registration_id).first()
    if not reg:
        raise HTTPException(status_code=404, detail="Registro no encontrado")

    reg.status = "rejected"
    if payload and payload.notes:
        reg.moderation_notes = payload.notes
    db.commit()

    _sync_business_snapshot_and_purge(db, reg=reg)

    return {
        "success": True,
        "message": f"Comercio '{reg.business_name}' rechazado.",
        "registration": reg
    }


@router.delete("/admin/registrations/{registration_id}")
def delete_registration(
    registration_id: str,
    is_authenticated: bool = Depends(verify_admin),
    db: Session = Depends(get_db)
):
    """Elimina permanentemente una solicitud o registro del sistema."""
    ensure_epicentro_schema(db)
    reg = db.query(EpicentroRegistration).filter(EpicentroRegistration.id == registration_id).first()
    if not reg:
        raise HTTPException(status_code=404, detail="Registro no encontrado")
    bname = reg.business_name
    reg_slug = reg.slug
    reg_id = reg.id
    db.delete(reg)
    db.commit()
    _sync_business_snapshot_and_purge(db, slug=reg_slug, reg_id=reg_id)
    return {"success": True, "message": f"Registro '{bname}' eliminado permanentemente."}


@router.put("/admin/registrations/{registration_id}")
def update_registration_details(
    registration_id: str,
    payload: UpdateRegistrationAdminRequest,
    is_authenticated: bool = Depends(verify_admin),
    db: Session = Depends(get_db)
):
    """Permite al moderador/KAM editar cualquier dato de una ficha de registro comercial."""
    ensure_epicentro_schema(db)
    reg = db.query(EpicentroRegistration).filter(EpicentroRegistration.id == registration_id).first()
    if not reg:
        slug_clean = registration_id.strip().lower()
        if slug_clean in ("amdi", "reg-amdi", "ac02b6c2-624e-407f-bcfc-7d736dbcbd83"):
            reg = db.query(EpicentroRegistration).filter(
                (EpicentroRegistration.id == "ac02b6c2-624e-407f-bcfc-7d736dbcbd83") |
                (EpicentroRegistration.id == "reg-amdi") |
                (EpicentroRegistration.business_name.ilike("%amdi%"))
            ).first()
        elif slug_clean in ("chile-chillon", "chillon", "el-chile-chillon", "reg-chile-chillon"):
            reg = db.query(EpicentroRegistration).filter(
                (EpicentroRegistration.id == "reg-chile-chillon") |
                (EpicentroRegistration.id == "12c7bc70-34b8-4ef5-b884-d4f60ccf8d97") |
                (EpicentroRegistration.business_name.ilike("%chill%"))
            ).first()
        elif slug_clean in ("botica-silvestre", "botica", "reg-botica-silvestre"):
            reg = db.query(EpicentroRegistration).filter(
                (EpicentroRegistration.id == "reg-botica-silvestre") |
                (EpicentroRegistration.id == "0a595ddc-4d7f-450b-81de-45d098c9e74e") |
                (EpicentroRegistration.business_name.ilike("%botica%"))
            ).first()

    if not reg:
        raise HTTPException(status_code=404, detail="Registro no encontrado")

    update_dict = payload.dict(exclude_unset=True)
    # Si Vercel Blob está configurado, subir cualquier imagen Base64 antes de persistir en Neon
    if is_blob_configured():
        biz_key = reg.slug or reg.id or registration_id
        cov_in = update_dict.get("cover_photo")
        phs_in = update_dict.get("photos")
        if isinstance(phs_in, str) and phs_in.strip().startswith("["):
            try:
                phs_in = json.loads(phs_in)
            except Exception:
                pass
        md_in = update_dict.get("microsite_data")
        if isinstance(md_in, str) and md_in.strip().startswith("{"):
            try:
                md_in = json.loads(md_in)
            except Exception:
                pass
        cov_out, phs_out, md_out, _ = offload_business_media_payload(
            business_key=biz_key,
            cover_photo=cov_in,
            photos=phs_in,
            microsite_data=md_in,
        )
        if "cover_photo" in update_dict:
            update_dict["cover_photo"] = cov_out
        if "photos" in update_dict:
            update_dict["photos"] = phs_out
        if "microsite_data" in update_dict:
            update_dict["microsite_data"] = md_out

    for key, value in update_dict.items():
        if key == "microsite_data" and isinstance(value, (dict, list)):
            value = json.dumps(value)
        elif key == "photos" and isinstance(value, list):
            value = json.dumps(value)
        if hasattr(reg, key):
            setattr(reg, key, value)

    # Si se activa manualmente el estatus a active y no tenía badge, activarlo
    if payload.status == "active" and not reg.is_verified_badge:
        reg.is_verified_badge = True

    if payload.delivery_available is False:
        reg.delivery_available = False
        reg.coto_only_delivery = False
        reg.delivery_badge = None
        if reg.space_label and ("& a domicilio" in reg.space_label.lower() or "y a domicilio" in reg.space_label.lower()):
            reg.space_label = re.sub(r"(?i)[&y]\s*a domicilio", "", reg.space_label).strip() or "Consumo en local"

    if payload.phone_verified is not None:
        if payload.phone_verified and not reg.phone_verified_at:
            reg.phone_verified_at = datetime.now(timezone.utc)
        elif not payload.phone_verified:
            reg.phone_verified_at = None

    if payload.whatsapp_verified is not None:
        if payload.whatsapp_verified and not reg.whatsapp_verified_at:
            reg.whatsapp_verified_at = datetime.now(timezone.utc)
        elif not payload.whatsapp_verified:
            reg.whatsapp_verified_at = None

    db.commit()
    db.refresh(reg)
    _sync_business_snapshot_and_purge(db, reg=reg)
    return {
        "success": True,
        "message": f"Ficha '{reg.business_name}' actualizada correctamente.",
        "registration": reg
    }


@router.post("/admin/registrations/{registration_id}/verify-phone")
def verify_registration_phone(
    registration_id: str,
    payload: Optional[VerifyPhoneAdminRequest] = None,
    is_authenticated: bool = Depends(verify_admin),
    db: Session = Depends(get_db)
):
    """Verifica el número de teléfono/WhatsApp de un registro y opcionalmente autoriza multinegocio para todos sus espacios."""
    ensure_epicentro_schema(db)
    reg = db.query(EpicentroRegistration).filter(EpicentroRegistration.id == registration_id).first()
    if not reg:
        raise HTTPException(status_code=404, detail="Registro no encontrado")
    
    target_state = payload.verified if payload else True
    verify_all = payload.verify_all_spaces if payload else True
    now = datetime.now(timezone.utc)
    
    reg.phone_verified = target_state
    reg.whatsapp_verified = target_state
    reg.phone_verified_at = now if target_state else None
    if target_state:
        reg.whatsapp_verified_at = now
    
    verified_count = 1
    if verify_all and (reg.phone or reg.whatsapp):
        clean_p = re.sub(r"\D", "", reg.phone or "")[-10:]
        clean_w = re.sub(r"\D", "", reg.whatsapp or "")[-10:]
        all_regs = db.query(EpicentroRegistration).options(*_defer_heavy_reg_columns()).filter(EpicentroRegistration.id != reg.id).all()
        for other in all_regs:
            o_p = re.sub(r"\D", "", other.phone or "")[-10:]
            o_w = re.sub(r"\D", "", other.whatsapp or "")[-10:]
            match_phone = clean_p and (clean_p == o_p or clean_p == o_w)
            match_wa = clean_w and (clean_w == o_p or clean_w == o_w)
            if match_phone or match_wa:
                other.phone_verified = target_state
                other.whatsapp_verified = target_state
                other.phone_verified_at = now if target_state else None
                if target_state:
                    other.whatsapp_verified_at = now
                verified_count += 1
    
    note_action = f"Número verificado para multinegocio ({verified_count} espacios autorizados)" if target_state else "Verificación de número removida"
    reg.moderation_notes = (reg.moderation_notes + "\n" if reg.moderation_notes else "") + f"[Admin {now.strftime('%Y-%m-%d %H:%M:%S')} UTC]: {note_action}."
    db.commit()
    db.refresh(reg)
    _sync_business_snapshot_and_purge(db, reg=reg)
    return {
        "success": True,
        "phone_verified": reg.phone_verified,
        "whatsapp_verified": reg.whatsapp_verified,
        "verified_count": verified_count,
        "message": f"Número {'verificado con éxito para ' + str(verified_count) + ' espacio(s).' if target_state else 'desverificado correctamente.'}"
    }


@router.post("/register/report-kam-payment")
async def report_kam_payment(
    payload: KamPaymentReportRequest,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db)
):
    """Registra solicitud de pago o alta acordada con un Asesor KAM / Transferencia."""
    ensure_epicentro_schema(db)
    reg = db.query(EpicentroRegistration).filter(EpicentroRegistration.id == payload.registration_id).first()
    if not reg:
        raise HTTPException(status_code=404, detail="Registro no encontrado")

    if reg.status in ("active", "rejected"):
        raise HTTPException(
            status_code=400,
            detail="No se puede modificar la modalidad de un registro que ya ha sido moderado."
        )

    kam = payload.kam_name.strip()[:80]
    reg.kam_name = kam
    method = payload.payment_method or "mercadopago_subscription"
    
    if method not in ("mercadopago_subscription", "basic_199", "esencial", "basic_99", "basic", "free_basic", "kam_direct"):
        raise HTTPException(
            status_code=400,
            detail="Por políticas de privacidad y seguridad, los pagos de suscripción se realizan en línea vía Mercado Pago o reporte oficial de KAM."
        )

    reg.payment_method = method
    
    if method == "mercadopago_subscription":
        reg.payment_status = "pending_mp_payment"
        reg.payment_amount = float(payload.amount or 499.0)
    elif method in ("basic_99", "basic_199", "esencial", "basic"):
        reg.payment_status = "basic_approved" if (payload.amount and payload.amount > 0) else "pending_basic_payment"
        reg.payment_amount = float(payload.amount or 99.0)
    elif method == "free_basic":
        reg.payment_status = "free_basic"
        reg.payment_amount = float(payload.amount or 0.0)
    else:
        reg.payment_status = "approved" if (payload.amount and payload.amount >= 300.0) else "basic_approved"
        reg.payment_amount = float(payload.amount or 499.0)

    now_str = datetime.now(timezone.utc).strftime('%Y-%m-%d %H:%M:%S')
    note_line = f"Registro de pago '{method}' con '{kam}' ({now_str} UTC)"
    if payload.notes:
        clean_notes = payload.notes.strip()[:300]
        note_line += f": {clean_notes}"
    reg.moderation_notes = (reg.moderation_notes + "\n" if reg.moderation_notes else "") + note_line

    db.commit()
    db.refresh(reg)

    folio_suffix = reg.whatsapp_code.split("-")[-1] if reg.whatsapp_code else reg.id[:4].upper()
    if method == "mercadopago_subscription":
        folio = f"NATURA-SUB-{folio_suffix}"
    elif method in ("basic_199", "esencial", "basic_99", "basic"):
        folio = f"NATURA-ESEN-{folio_suffix}"
    else:
        folio = f"NATURA-GRATIS-{folio_suffix}"

    return {
        "success": True,
        "message": f"Pago registrado con {kam}. Estatus: {reg.payment_status}.",
        "folio": folio,
        "registration_id": reg.id,
        "payment_status": reg.payment_status
    }


@router.get("/register/status/{registration_id}")
def get_registration_status(registration_id: str, response: Response, db: Session = Depends(get_db)):
    """Retorna el estatus en tiempo real de una solicitud de registro para validación y pantalla exitosa."""
    response.headers["Cache-Control"] = "no-cache, no-store, must-revalidate"
    response.headers["Pragma"] = "no-cache"
    response.headers["Expires"] = "0"
    ensure_epicentro_schema(db)
    reg = db.query(EpicentroRegistration).filter(EpicentroRegistration.id == registration_id).first()
    if not reg:
        raise HTTPException(status_code=404, detail="Registro no encontrado")

    folio_suffix = reg.whatsapp_code.split("-")[-1] if reg.whatsapp_code else reg.id[:4].upper()
    if reg.is_verified_badge and reg.status == "active":
        folio = f"NATURA-VERIFIED-{folio_suffix}"
    elif reg.payment_method == "mercadopago_subscription":
        folio = f"NATURA-SUB-{folio_suffix}"
    elif reg.payment_method == "free_basic":
        folio = f"NATURA-GRATIS-{folio_suffix}"
    else:
        folio = f"NATURA-REG-{folio_suffix}"

    plan_type = "basic" if (reg.payment_status in ("basic_approved", "pending_basic_payment", "free_basic") or (reg.payment_amount and reg.payment_amount <= 200.0)) else "microsite"

    return {
        "success": True,
        "registration_id": reg.id,
        "slug": reg.slug,
        "business_name": reg.business_name,
        "whatsapp": reg.whatsapp,
        "coto_address": reg.coto_address,
        "category_slug": reg.category_slug,
        "category_label": reg.category_label,
        "status": reg.status,
        "payment_status": reg.payment_status,
        "payment_method": reg.payment_method,
        "payment_amount": reg.payment_amount,
        "plan_type": plan_type,
        "is_verified_badge": bool(reg.is_verified_badge),
        "whatsapp_verified": bool(reg.whatsapp_verified),
        "folio": folio,
        "is_active_in_directory": (reg.status == "active"),
        "edit_token": reg.edit_token,
        "edit_url": f"/natura/editar?token={reg.edit_token}" if reg.edit_token else None
    }


# --- ENDPOINTS DE AUTOSERVICIO (SELF-SERVICE POR TOKEN PRIVADO) ---

@router.get("/self-service/{token}")
def get_self_service_business(token: str, response: Response, db: Session = Depends(get_db)):
    """
    Retorna los datos de un comercio para su edición en el portal de autoservicio
    validando su token privado. Solo negocios con token válido pueden acceder.
    """
    response.headers["Cache-Control"] = "no-cache, no-store, must-revalidate"
    response.headers["Pragma"] = "no-cache"
    response.headers["Expires"] = "0"
    ensure_epicentro_schema(db)
    token_clean = token.strip()
    reg = db.query(EpicentroRegistration).filter(EpicentroRegistration.edit_token == token_clean).first()
    if not reg:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Enlace de edición inválido o token no encontrado."
        )

    # Parsear microsite_data
    md = None
    if reg.microsite_data:
        try:
            md = json.loads(reg.microsite_data) if isinstance(reg.microsite_data, str) else reg.microsite_data
        except Exception:
            md = None

    photos_list = []
    if reg.photos:
        try:
            photos_list = json.loads(reg.photos) if isinstance(reg.photos, str) else reg.photos
        except Exception:
            photos_list = []

    plan_type = "basic" if (reg.payment_amount and reg.payment_amount <= 200.0) else "microsite"

    # Distinguir métodos de pago que el comercio acepta de sus clientes vs la suscripción interna a Epizentro
    SUBSCRIPTION_SYSTEM_CODES = ("mercadopago_subscription", "mercadopago", "kam_direct", "courtesy_hipha", "free_basic")
    customer_pm = None
    if md and md.get("payment_methods"):
        customer_pm = md.get("payment_methods")
    elif reg.payment_method and reg.payment_method not in SUBSCRIPTION_SYSTEM_CODES:
        customer_pm = reg.payment_method

    return {
        "success": True,
        "id": reg.id,
        "slug": reg.slug or generate_business_slug(reg.business_name, db, current_id=reg.id),
        "business_name": reg.business_name,
        "category_slug": reg.category_slug,
        "category_label": reg.category_label,
        "subcategory_slug": reg.subcategory_slug,
        "subcategory_label": reg.subcategory_label,
        "coto_address": reg.coto_address,
        "business_type": reg.business_type,
        "space_label": reg.space_label,
        "owner_name": reg.owner_name,
        "phone": reg.phone,
        "whatsapp": reg.whatsapp,
        "schedule": reg.schedule,
        "delivery_available": bool(reg.delivery_available),
        "delivery_badge": reg.delivery_badge,
        "coto_only_delivery": bool(reg.coto_only_delivery),
        "pickup_available": bool(reg.pickup_available) if reg.pickup_available is not None else True,
        "pickup_badge": reg.pickup_badge,
        "payment_method": customer_pm,
        "subscription_payment_method": reg.payment_method,
        "coverage_zone": reg.coverage_zone,
        "website": reg.website,
        "description": reg.description,
        "cover_photo": reg.cover_photo,
        "photos": photos_list,
        "microsite_data": md,
        "status": reg.status,
        "payment_status": reg.payment_status,
        "is_verified_badge": bool(reg.is_verified_badge),
        "plan_type": plan_type,
        "curated_covers": CURATED_COVERS_BY_CATEGORY
    }


@router.put("/self-service/{token}")
def update_self_service_business(
    token: str,
    payload: SelfServiceUpdateRequest,
    db: Session = Depends(get_db)
):
    """
    Permite al comerciante actualizar su portada, hasta 10 fotos de productos,
    secciones de menú sin foto, precios, modalidades, horarios, ubicación, métodos
    de pago y zona de cobertura mediante su token privado seguro.
    """
    ensure_epicentro_schema(db)
    token_clean = token.strip()
    reg = db.query(EpicentroRegistration).filter(EpicentroRegistration.edit_token == token_clean).first()
    if not reg:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Enlace de edición inválido o token no encontrado."
        )

    # Actualizar portada
    if payload.cover_photo is not None:
        reg.cover_photo = payload.cover_photo.strip() if payload.cover_photo else None

    # Actualizar fotos (máximo 10)
    if payload.photos is not None:
        if isinstance(payload.photos, list):
            reg.photos = json.dumps(payload.photos[:10])
        elif isinstance(payload.photos, str):
            reg.photos = payload.photos.strip()

    # Actualizar microsite_data (productos destacados, secciones de menú sin foto, precios, textos de escaparate, etc.)
    # Fusionar con el microsite_data existente para jamás perder llaves previas
    existing_md = {}
    if reg.microsite_data:
        try:
            parsed_existing = json.loads(reg.microsite_data) if isinstance(reg.microsite_data, str) else reg.microsite_data
            if isinstance(parsed_existing, dict):
                existing_md = dict(parsed_existing)
        except Exception:
            existing_md = {}

    md_changed = False
    if payload.microsite_data is not None:
        md = payload.microsite_data
        if isinstance(md, str):
            try:
                md = json.loads(md)
            except Exception:
                pass
        if isinstance(md, dict):
            merged_md = {**existing_md, **md}
            # Preservar llaves internas de featured_section si se envía parcialmente
            if isinstance(existing_md.get("featured_section"), dict) and isinstance(md.get("featured_section"), dict):
                merged_md["featured_section"] = {**existing_md["featured_section"], **md["featured_section"]}
            existing_md = merged_md
            md_changed = True
        elif isinstance(payload.microsite_data, list):
            reg.microsite_data = json.dumps(payload.microsite_data)
        elif isinstance(payload.microsite_data, str):
            reg.microsite_data = payload.microsite_data.strip()

    if payload.payment_method is not None:
        existing_md["payment_methods"] = payload.payment_method.strip() if payload.payment_method else None
        md_changed = True
    if payload.coverage_zone is not None:
        existing_md["coverage_zone"] = payload.coverage_zone.strip() if payload.coverage_zone else None
        md_changed = True
    if payload.website is not None:
        existing_md["website_url"] = payload.website.strip() if payload.website else None
        md_changed = True

    if md_changed:
        reg.microsite_data = json.dumps(existing_md)

    if payload.description is not None:
        reg.description = payload.description.strip()
    if payload.schedule is not None:
        reg.schedule = payload.schedule.strip()
    # Teléfono y WhatsApp son credenciales de contacto protegidas: solo se modifican desde la consola de administración
    # para evitar mal uso o suplantación de identidad en el autoservicio.
    # reg.whatsapp y reg.phone permanecen inmutables vía autoservicio.
    if payload.coto_address is not None:
        reg.coto_address = payload.coto_address.strip()
    if payload.delivery_available is not None:
        reg.delivery_available = payload.delivery_available
        if not payload.delivery_available:
            reg.coto_only_delivery = False
            reg.delivery_badge = None
            if reg.space_label and ("& a domicilio" in reg.space_label.lower() or "y a domicilio" in reg.space_label.lower()):
                reg.space_label = re.sub(r"(?i)[&y]\s*a domicilio", "", reg.space_label).strip() or "Consumo en local"
    if payload.coto_only_delivery is not None:
        reg.coto_only_delivery = payload.coto_only_delivery if reg.delivery_available else False
    if payload.delivery_badge is not None:
        reg.delivery_badge = (payload.delivery_badge.strip() if payload.delivery_badge else None) if reg.delivery_available else None
    if payload.pickup_available is not None:
        reg.pickup_available = payload.pickup_available
    if payload.pickup_badge is not None:
        reg.pickup_badge = payload.pickup_badge.strip() if payload.pickup_badge else None
    if payload.space_label is not None:
        reg.space_label = payload.space_label.strip() if payload.space_label else None
    if payload.business_type is not None:
        reg.business_type = payload.business_type.strip() if payload.business_type else None
    if payload.payment_method is not None:
        reg.payment_method = payload.payment_method.strip() if payload.payment_method else None
    if payload.coverage_zone is not None:
        reg.coverage_zone = payload.coverage_zone.strip() if payload.coverage_zone else None
    if payload.website is not None:
        reg.website = payload.website.strip()

    if not reg.slug:
        reg.slug = generate_business_slug(reg.business_name, db, current_id=reg.id)

    # Subir imágenes Base64 a Vercel Blob (si está configurado) antes de guardar en Neon
    if is_blob_configured():
        biz_key = reg.slug or reg.id
        phs_parsed = None
        if reg.photos:
            try:
                phs_parsed = json.loads(reg.photos) if isinstance(reg.photos, str) else reg.photos
            except Exception:
                phs_parsed = None
        md_parsed = None
        if reg.microsite_data:
            try:
                md_parsed = json.loads(reg.microsite_data) if isinstance(reg.microsite_data, str) else reg.microsite_data
            except Exception:
                md_parsed = None
        cov_out, phs_out, md_out, uploaded_cnt = offload_business_media_payload(
            business_key=biz_key,
            cover_photo=reg.cover_photo,
            photos=phs_parsed,
            microsite_data=md_parsed,
        )
        if uploaded_cnt > 0:
            reg.cover_photo = cov_out
            if isinstance(phs_out, list):
                reg.photos = json.dumps(phs_out)
            if isinstance(md_out, dict):
                reg.microsite_data = json.dumps(md_out)

    db.commit()
    db.refresh(reg)

    # Actualizar snapshots JSON en Blob + purgar caché en Vercel CDN inmediatamente tras guardar en Link Mágico
    _sync_business_snapshot_and_purge(db, reg=reg)

    return {
        "success": True,
        "slug": reg.slug,
        "message": "¡Cambios guardados con éxito! Tu escaparate en Epizentro Natura ha sido actualizado."
    }


@router.post("/admin/registrations/purge-tests")
def purge_test_registrations(
    is_authenticated: bool = Depends(verify_admin),
    db: Session = Depends(get_db)
):
    """Elimina registros de prueba y spam de bots automatizados de la base de datos."""
    ensure_epicentro_schema(db)
    test_keywords = ["%pizzería di vico%", "%di vico%", "%tacos el roble%", "%la pizzería del bosque%", "%test%", "%prueba%"]
    deleted_count = 0
    all_regs = db.query(EpicentroRegistration).options(*_defer_heavy_reg_columns()).all()
    for reg in all_regs:
        if reg.id in ("reg-chile-chillon", "reg-botica-silvestre", "ac02b6c2-624e-407f-bcfc-7d736dbcbd83", "18315325-717f-4072-86b0-cab5300e0d3f"):
            continue

        bname = (reg.business_name or "").strip()
        email = (reg.email or "").strip().lower()
        owner = (reg.owner_name or "").strip()

        is_test = any(kw.replace("%", "") in bname.lower() or kw.replace("%", "") in email or kw.replace("%", "") in owner.lower() for kw in test_keywords)

        is_bot = False
        if len(bname) >= 12 and " " not in bname and sum(1 for c in bname if c.isupper()) >= 3 and sum(1 for c in bname if c.islower()) >= 3:
            is_bot = True
        elif "@gmail.com" in email and email.split("@")[0].count(".") >= 3:
            is_bot = True
        elif reg.status != "active" and len(re.sub(r'\D', '', reg.phone or "")) < 10:
            is_bot = True

        if is_test or is_bot:
            db.delete(reg)
            deleted_count += 1

    db.commit()
    if deleted_count > 0:
        _sync_business_snapshot_and_purge(db)
    return {
        "success": True,
        "deleted_count": deleted_count,
        "message": f"Se eliminaron {deleted_count} registros de prueba y spam de la base de datos."
    }


@router.post("/admin/maintenance/sync-schema")
def admin_sync_schema_and_seeds(
    is_authenticated: bool = Depends(verify_admin),
    db: Session = Depends(get_db)
):
    """Ejecuta manualmente migraciones defensivas y seeders idempotentes en producción y purga caché CDN."""
    ensure_epicentro_schema(db, force=True)
    seed_official_showcases(db, force=True)
    purge_res = purge_vercel_cache_tags(["epizentro-businesses", "epizentro-cultura"], hard_delete=True)
    return {
        "success": True,
        "message": "Esquema, seeders oficiales y caché CDN sincronizados correctamente.",
        "cache_purge": purge_res,
    }


@router.post("/admin/maintenance/purge-cache")
def admin_purge_cdn_cache(
    tags: Optional[List[str]] = None,
    is_authenticated: bool = Depends(verify_admin),
):
    """Purga manualmente etiquetas de caché en Vercel Edge CDN."""
    target_tags = tags or ["epizentro-businesses", "epizentro-cultura"]
    purge_res = purge_vercel_cache_tags(target_tags, hard_delete=True)
    return {
        "success": True,
        "tags": target_tags,
        "cache_purge": purge_res,
    }


def migrate_epizentro_media_batch(db: Session, dry_run: bool = True, limit: int = 20) -> dict:
    """
    Migra en lotes seguros (zero-downtime) imágenes Base64 almacenadas en Neon
    (`epicentro_registrations` y `epicentro_media`) hacia Vercel Blob CDN.
    """
    if not dry_run and not is_blob_configured():
        raise HTTPException(
            status_code=400,
            detail="BLOB_READ_WRITE_TOKEN no está configurado en el entorno.",
        )

    summary = {
        "dry_run": dry_run,
        "blob_configured": is_blob_configured(),
        "registrations_scanned": 0,
        "registrations_migrated": 0,
        "business_images_migrated": 0,
        "cultura_media_scanned": 0,
        "cultura_media_migrated": 0,
        "articles_updated": 0,
        "remaining_business_b64": 0,
        "remaining_cultura_b64": 0,
    }

    # 1. Migrar imágenes Base64 en epicentro_registrations
    regs = (
        db.query(EpicentroRegistration)
        .filter(
            (EpicentroRegistration.cover_photo.like("data:image/%"))
            | (EpicentroRegistration.photos.like("%data:image/%"))
            | (EpicentroRegistration.microsite_data.like("%data:image/%"))
        )
        .all()
    )
    summary["remaining_business_b64"] = len(regs)

    for reg in regs[:limit]:
        summary["registrations_scanned"] += 1
        biz_key = reg.slug or reg.id
        phs_parsed = None
        if reg.photos:
            try:
                phs_parsed = json.loads(reg.photos) if isinstance(reg.photos, str) else reg.photos
            except Exception:
                phs_parsed = None
        md_parsed = None
        if reg.microsite_data:
            try:
                md_parsed = json.loads(reg.microsite_data) if isinstance(reg.microsite_data, str) else reg.microsite_data
            except Exception:
                md_parsed = None

        if dry_run:
            b64_count = 0
            if isinstance(reg.cover_photo, str) and reg.cover_photo.strip().startswith("data:image/"):
                b64_count += 1
            if isinstance(phs_parsed, list):
                b64_count += sum(1 for p in phs_parsed if isinstance(p, str) and p.strip().startswith("data:image/"))
            if isinstance(md_parsed, dict):
                if isinstance(md_parsed.get("cover_photo"), str) and md_parsed["cover_photo"].strip().startswith("data:image/"):
                    b64_count += 1
                for p in ((md_parsed.get("featured_section") or {}).get("products") or []):
                    if isinstance(p, dict) and isinstance(p.get("photo"), str) and p["photo"].strip().startswith("data:image/"):
                        b64_count += 1
                for p in (md_parsed.get("featured_products") or []):
                    if isinstance(p, dict) and isinstance(p.get("photo"), str) and p["photo"].strip().startswith("data:image/"):
                        b64_count += 1
            summary["business_images_migrated"] += b64_count
            continue

        cov_out, phs_out, md_out, uploaded_cnt = offload_business_media_payload(
            business_key=biz_key,
            cover_photo=reg.cover_photo,
            photos=phs_parsed,
            microsite_data=md_parsed,
        )
        if uploaded_cnt > 0:
            reg.cover_photo = cov_out
            if isinstance(phs_out, list):
                reg.photos = json.dumps(phs_out)
            if isinstance(md_out, dict):
                reg.microsite_data = json.dumps(md_out)
            db.commit()
            summary["registrations_migrated"] += 1
            summary["business_images_migrated"] += uploaded_cnt

    # 2. Migrar imágenes Base64 en epicentro_media (Cultura Natura)
    media_rows = (
        db.query(EpicentroMedia)
        .filter(~EpicentroMedia.data_base64.like("http%"))
        .all()
    )
    summary["remaining_cultura_b64"] = len(media_rows)
    migrated_media_map = {}

    for media in media_rows[:limit]:
        summary["cultura_media_scanned"] += 1
        raw_val = (media.data_base64 or "").strip()
        if not raw_val:
            continue
        if dry_run:
            summary["cultura_media_migrated"] += 1
            continue

        if raw_val.startswith("data:image/"):
            blob_url, changed = offload_data_uri_to_blob(
                raw_val, folder="epizentro/cultura", name_prefix=media.id
            )
        else:
            import base64 as _b64
            try:
                raw_bytes = _b64.b64decode(raw_val)
                mime = media.content_type or "image/webp"
                ext = "jpg" if "jpeg" in mime or "jpg" in mime else ("png" if "png" in mime else "webp")
                blob_url = upload_bytes_to_vercel_blob(
                    data=raw_bytes,
                    pathname=f"epizentro/cultura/{media.id}.{ext}",
                    content_type=mime,
                    add_random_suffix=False,
                )
                changed = bool(blob_url)
            except Exception:
                blob_url, changed = None, False

        if changed and blob_url:
            media.data_base64 = blob_url
            db.commit()
            migrated_media_map[media.id] = blob_url
            summary["cultura_media_migrated"] += 1

    # 3. Actualizar cover_image_url en epicentro_articles para apuntar directo a Blob CDN (0 hits a FastAPI/Neon)
    if not dry_run and migrated_media_map:
        articles = db.query(EpicentroArticle).all()
        for art in articles:
            art_changed = False
            for m_id, blob_url in migrated_media_map.items():
                legacy_patterns = [
                    f"/api/epicentro/cultura/media/{m_id}.webp",
                    f"/api/epicentro/cultura/media/{m_id}.jpg",
                    f"/api/epicentro/cultura/media/{m_id}.png",
                    f"/api/epicentro/cultura/media/{m_id}",
                ]
                for pat in legacy_patterns:
                    if art.cover_image_url and pat in art.cover_image_url:
                        art.cover_image_url = blob_url
                        art_changed = True
                    if art.content_html and pat in art.content_html:
                        art.content_html = art.content_html.replace(pat, blob_url)
                        art_changed = True
            if art_changed:
                summary["articles_updated"] += 1
        if summary["articles_updated"] > 0:
            db.commit()

    if not dry_run and (summary["registrations_migrated"] > 0 or summary["cultura_media_migrated"] > 0):
        summary["cache_purge"] = purge_vercel_cache_tags(
            ["epizentro-businesses", "epizentro-cultura"], hard_delete=True
        )
        summary["remaining_business_b64"] = max(0, summary["remaining_business_b64"] - summary["registrations_migrated"])
        summary["remaining_cultura_b64"] = max(0, summary["remaining_cultura_b64"] - summary["cultura_media_migrated"])

    return summary


@router.post("/admin/maintenance/migrate-media-to-blob")
def admin_migrate_media_to_blob(
    dry_run: bool = Query(True, description="Si es True solo audita cuántos blobs hay sin modificar la BD"),
    limit: int = Query(20, ge=1, le=100, description="Máximo de registros por lote"),
    is_authenticated: bool = Depends(verify_admin),
    db: Session = Depends(get_db),
):
    """Migra imágenes Base64 existentes en Neon hacia Vercel Blob en lotes seguros sin downtime."""
    ensure_epicentro_schema(db)
    return {"success": True, **migrate_epizentro_media_batch(db, dry_run=dry_run, limit=limit)}


# ==============================================================================
# FASE 3: SNAPSHOTS JSON ESTÁTICOS EN VERCEL BLOB (0% DEPENDENCIA PÚBLICA DE NEON)
# ==============================================================================

SNAPSHOT_ACTIVE_BUSINESSES_PATH = "epizentro/snapshots/businesses-active.json"
SNAPSHOT_CULTURA_ARTICLES_PATH = "epizentro/snapshots/cultura-articles.json"


def _business_snapshot_keys(reg: EpicentroRegistration) -> List[str]:
    keys: List[str] = []
    if reg.slug:
        keys.append(reg.slug.strip().lower())
    if reg.id:
        keys.append(reg.id.strip().lower())
    low_name = (reg.business_name or "").strip().lower()
    if "chill" in low_name or reg.id == "reg-chile-chillon":
        keys.extend(["chile-chillon", "chilechillon", "el-chile-chillon"])
    elif "botica" in low_name or reg.id == "reg-botica-silvestre":
        keys.extend(["botica-silvestre", "boticasilvestre"])
    elif "amdi" in low_name or reg.id in ("reg-amdi", "ac02b6c2-624e-407f-bcfc-7d736dbcbd83"):
        keys.extend(["amdi", "amdi-diseno-interior"])
    elif "jessica" in low_name or reg.id == "18315325-717f-4072-86b0-cab5300e0d3f":
        keys.extend(["jessica-mendoza", "jessicamendoza"])
    elif "valencia" in low_name or reg.id == "be9eb029-1bb2-4a50-a9fa-d3de2f9e9322":
        keys.extend(["valencia-servicios", "valenciaservicios"])
    seen = set()
    out = []
    for k in keys:
        clean = re.sub(r"[^a-z0-9_-]+", "", k)
        if clean and clean not in seen:
            seen.add(clean)
            out.append(clean)
    return out


def _query_active_businesses_public_list(db: Session) -> List[dict]:
    q, is_pg_tuple = _lightweight_reg_query(db)
    rows = (
        q.filter(EpicentroRegistration.status == "active")
        .order_by(func.lower(EpicentroRegistration.business_name).asc())
        .all()
    )
    out = []
    for row in rows:
        reg, cov, phs, msd, mhash = _unpack_lightweight_row(row, is_pg_tuple)
        out.append(
            _build_lightweight_public_business(
                reg,
                include_products=False,
                cover_override=cov,
                photos_override=phs,
                microsite_override=msd,
                microsite_hash=mhash,
            )
        )
    return out


def publish_active_businesses_snapshot(db: Session) -> Optional[str]:
    if not is_blob_configured():
        return None
    try:
        items = _query_active_businesses_public_list(db)
        return put_json_snapshot_to_blob(SNAPSHOT_ACTIVE_BUSINESSES_PATH, items, cache_control_max_age=60)
    except Exception as exc:
        logger.warning(f"[Snapshots] Error publicando businesses-active.json: {exc}")
        return None


def publish_business_detail_snapshot(db: Session, reg: EpicentroRegistration) -> List[str]:
    if not is_blob_configured() or not reg:
        return []
    uploaded_urls: List[str] = []
    try:
        q, is_pg_tuple = _lightweight_reg_query(db)
        row = q.filter(EpicentroRegistration.id == reg.id).first()
        if not row:
            return []
        reg_obj, cov, phs, msd, mhash = _unpack_lightweight_row(row, is_pg_tuple)
        payload = _build_lightweight_public_business(
            reg_obj,
            include_products=True,
            cover_override=cov,
            photos_override=phs,
            microsite_override=msd,
            microsite_hash=mhash,
        )
        for key in _business_snapshot_keys(reg_obj):
            url = put_json_snapshot_to_blob(
                f"epizentro/snapshots/businesses/{key}.json",
                payload,
                cache_control_max_age=60,
            )
            if url:
                uploaded_urls.append(url)
    except Exception as exc:
        logger.warning(f"[Snapshots] Error publicando detalle de comercio ({getattr(reg, 'slug', None)}): {exc}")
    return uploaded_urls


def publish_cultura_articles_snapshot(db: Session) -> Optional[str]:
    if not is_blob_configured():
        return None
    try:
        articles = (
            db.query(EpicentroArticle)
            .filter(EpicentroArticle.status == "published")
            .order_by(EpicentroArticle.published_at.desc())
            .limit(100)
            .all()
        )
        payload = [article_to_dict(a) for a in articles]
        return put_json_snapshot_to_blob(SNAPSHOT_CULTURA_ARTICLES_PATH, payload, cache_control_max_age=60)
    except Exception as exc:
        logger.warning(f"[Snapshots] Error publicando cultura-articles.json: {exc}")
        return None


def _sync_business_snapshot_and_purge(
    db: Session,
    reg: Optional[EpicentroRegistration] = None,
    slug: Optional[str] = None,
    reg_id: Optional[str] = None,
) -> None:
    """Actualiza snapshots en Vercel Blob (si está activo) y purga etiquetas en Vercel CDN."""
    if is_blob_configured():
        publish_active_businesses_snapshot(db)
        if reg is not None and getattr(reg, "status", None) == "active":
            publish_business_detail_snapshot(db, reg)
    purge_epizentro_business_cache(reg=reg, slug=slug, reg_id=reg_id)


def _sync_cultura_snapshot_and_purge(
    db: Session,
    slug: Optional[str] = None,
    article_id: Optional[str] = None,
    old_slug: Optional[str] = None,
) -> None:
    """Actualiza snapshot editorial en Vercel Blob (si está activo) y purga etiquetas en Vercel CDN."""
    if is_blob_configured():
        publish_cultura_articles_snapshot(db)
    purge_epizentro_cultura_cache(slug=slug, article_id=article_id)
    if old_slug and old_slug != slug:
        purge_epizentro_cultura_cache(slug=old_slug)


def rebuild_all_epizentro_snapshots(db: Session) -> dict:
    """Reconstruye todos los snapshots JSON públicos en Vercel Blob y purga el CDN."""
    if not is_blob_configured():
        raise HTTPException(
            status_code=400,
            detail="BLOB_READ_WRITE_TOKEN no está configurado en el entorno.",
        )

    active_url = publish_active_businesses_snapshot(db)
    active_regs = (
        db.query(EpicentroRegistration)
        .options(*_defer_heavy_reg_columns())
        .filter(EpicentroRegistration.status == "active")
        .all()
    )
    biz_files = 0
    for reg in active_regs:
        biz_files += len(publish_business_detail_snapshot(db, reg))

    cultura_url = publish_cultura_articles_snapshot(db)
    purge_res = purge_vercel_cache_tags(["epizentro-businesses", "epizentro-cultura"], hard_delete=True)
    return {
        "success": True,
        "businesses_active_url": active_url,
        "businesses_count": len(active_regs),
        "business_snapshot_files": biz_files,
        "cultura_articles_url": cultura_url,
        "cache_purge": purge_res,
    }


@router.post("/admin/maintenance/rebuild-snapshots")
def admin_rebuild_epizentro_snapshots(
    is_authenticated: bool = Depends(verify_admin),
    db: Session = Depends(get_db),
):
    """Regenera todos los snapshots JSON estáticos en Vercel Blob para lectura pública 0% Neon."""
    ensure_epicentro_schema(db)
    return rebuild_all_epizentro_snapshots(db)



def seed_official_showcases(db: Session, force: bool = False):
    """Garantiza que Botica Silvestre y Chile Chillón existan como comercios verificados y activos con sus micrositios oficiales."""
    bind_key = id(db.bind) if (db and db.bind) else None
    if not force and bind_key and bind_key in _SEEDED_SHOWCASES_BINDS:
        return
    if (
        not force
        and _is_postgres_session(db)
        and os.environ.get("VERCEL") == "1"
        and os.environ.get("RUN_DB_MIGRATIONS") != "1"
    ):
        if bind_key:
            _SEEDED_SHOWCASES_BINDS.add(bind_key)
        return
    try:
        seed_courtesy_coupons(db)
        BOTICA_DATA = {
            "cover_photo": "Assets/botica/ethereal_botanical_hero.webp",
            "website_url": "https://boticasilvestre.com.mx",
            "schedule": "Lunes a Sábado · 09:00 a 19:00 hrs",
            "featured_section": {
                "title": "Extractos Botánicos & Fórmulas Maestras",
                "subtitle": "LÍNEA SOUL SHINE · SÚPER ADAPTÓGENOS",
                "description": "Frascos de 50 ml con pipeta dosificadora en base de tintura hidroalcohólica u oleato vegetal puro.",
                "products": [
                    { "name": "Balance", "price": 490.0, "description": "Ashwagandha KSM-66, Albahaca Santa (Tulsi) y Reishi.", "photo": "Assets/botica/products/Balance 01.webp" },
                    { "name": "Focus", "price": 490.0, "description": "Melena de León, Bacopa Monnieri y Romero silvestre.", "photo": "Assets/botica/products/Focus 01.webp" },
                    { "name": "Energy+", "price": 490.0, "description": "Cordyceps militaris, Rhodiola Rosea y Maca andina.", "photo": "Assets/botica/products/Energy 01.webp" },
                    { "name": "Emuná", "price": 490.0, "description": "Chaga siberiano, Cola de Pavo y Sauco negro.", "photo": "Assets/botica/products/Emuna 01.webp" },
                    { "name": "Smile", "price": 690.0, "description": "Azafrán español, Hierba de San Juan y Mucuna pruriens.", "photo": "Assets/botica/products/Smile 01.webp" },
                    { "name": "Mindii", "price": 490.0, "description": "Ginkgo biloba, Gotu Kola y Melena de León.", "photo": "Assets/botica/products/Mindii 01.webp" },
                    { "name": "Mystic", "price": 990.0, "description": "Loto Azul, Frankincense sagrado y Mirra silvestre.", "photo": "Assets/botica/products/Mystic 01.webp" },
                    { "name": "Armonizador Áurico", "price": 190.0, "description": "Salvia blanca, palo santo, ruda y lavanda en hidrolato destilado.", "photo": "Assets/botica/products/Armonizador1.webp" }
                ]
            },
            "other_products_sections": [
                {
                    "title": "Línea Sabina (Tinturas 50ml)",
                    "subtitle": "MÁS DE LA BOTICA · HERBOLARIA CLÁSICA",
                    "description": "Herbolaria tradicional en tinturas florales de 50ml",
                    "items": [
                        { "name": "Calma", "price": 390.0, "description": "Tila, azahar y pasiflora silvestre para momentos de tensión" },
                        { "name": "Descansa", "price": 390.0, "description": "Valeriana medicinal y lúpulo para conciliar un sueño profundo" },
                        { "name": "Equilibra", "price": 390.0, "description": "Toronjil y manzanilla criolla para digestiones pesadas" },
                        { "name": "Luna", "price": 390.0, "description": "Artemisa y milenrama para apaciguar cólicos y ciclo femenino" },
                        { "name": "Sueña", "price": 390.0, "description": "Mezcla onírica floral para relajar ondas cerebrales" }
                    ]
                },
                {
                    "title": "Pomadas Terapéuticas (60g)",
                    "subtitle": "BÁLSAMOS DÉRMICOS · USO TÓPICO",
                    "description": "Pomadas de aplicación dérmica elaboradas artesanalmente",
                    "items": [
                        { "name": "Colita de Rana", "price": 190.0, "description": "Árnica montana, caléndula y consuelda para moretones y torceduras" },
                        { "name": "Piel Silvestre", "price": 250.0, "description": "Manteca de karité virgen, caléndula y rosa mosqueta" },
                        { "name": "Abacho", "price": 190.0, "description": "Bálsamo pectoral con eucalipto, menta y romero" },
                        { "name": "Descansa (Pomada)", "price": 190.0, "description": "Descontracturante muscular para cuello, hombros y espalda" },
                        { "name": "Fluye", "price": 190.0, "description": "Castaño de indias y ciprés para mejorar circulación" }
                    ]
                }
            ]
        }

        CHILLON_DATA = {
            "cover_photo": "Assets/chillon/placa_fondo_restaurante_gourmet.jpg",
            "website_url": "https://elchilechillon.mx",
            "schedule": "Lunes a Domingo · 10:00 a 20:00 hrs",
            "featured_section": {
                "title": "Catálogo de Salsas & Sazón de la Casa",
                "subtitle": "SALSAS PICANTES 100% NATURALES · SELECCIÓN ARTESANAL",
                "description": "Frascos de 250 ml elaborados con aceite vegetal comestible y chiles seleccionados sin conservadores.",
                "products": [
                    { "name": "Salsa Chile de Árbol", "price": 40.0, "description": "La receta consentida de la casa. Picor vibrante y sazón equilibrado, perfecta para acompañar tacos, botanas y platillos diarios.", "photo": "Assets/chillon/Salsas/de_arbol.jpg" },
                    { "name": "Salsa Habanero", "price": 40.0, "description": "Intensidad cítrica y picor brillante característico del chile habanero fresco. El acompañamiento ideal para mariscos, cochinita y tostadas.", "photo": "Assets/chillon/Salsas/habanero.jpg" },
                    { "name": "Habanero Tatemado", "price": 40.0, "description": "Tostado artesanal al comal que despierta notas ahumadas profundas. Extraordinaria para cortes de carne al carbón, hamburguesas y quesadillas.", "photo": "Assets/chillon/Salsas/tatemado.jpg" },
                    { "name": "Salsa Negra Especial", "price": 40.0, "description": "Fórmula oscura de sazón complejo con mezcla de chiles deshidratados y especias finas. Indispensable para mariscos, micheladas y botanas.", "photo": "Assets/chillon/Salsas/negra.jpg" },
                    { "name": "Semillas Enchiladas", "price": 40.0, "description": "Textura crujiente con semillas seleccionadas, ajonjolí y cacahuate frito en aceite aromatizado de chiles. Aporta sabor crocante a cualquier platillo.", "photo": "Assets/chillon/Salsas/semillas_enchiladas.jpg" },
                    { "name": "Salsa Serrano", "price": 40.0, "description": "Nueva propuesta artesanal elaborada con chile serrano seleccionado. Sabor fresco, picor nítido y balance perfecto para huevos al gusto y antojitos.", "photo": "Assets/chillon/Salsas/serrano.jpg" }
                ]
            },
            "other_products_sections": [
                {
                    "title": "Presentaciones por Litro (Eventos)",
                    "subtitle": "LISTA DE MENÚ · ESTILO CARTA",
                    "description": "Presentaciones familiares y taquizas",
                    "items": [
                        { "name": "Litro de Salsa Chile de Árbol", "price": 150.0, "description": "Presentación para reuniones, taquizas y asados familiares" },
                        { "name": "Litro de Salsa Habanero Tatemado", "price": 150.0, "description": "Receta ahumada en presentación de 1 litro para parrilladas" },
                        { "name": "Litro de Salsa Negra Especial", "price": 150.0, "description": "Base oscura para mariscos, aguachiles y botanas" },
                        { "name": "Litro de Semillas Enchiladas", "price": 160.0, "description": "Crocante de semillas mixtas con chile de árbol y ajo en volumen" }
                    ]
                },
                {
                    "title": "Botanas & Complementos Caseros",
                    "subtitle": "COMPLEMENTOS BOTANEROS · LISTA DE PRECIOS",
                    "description": "Bocadillos y crujientes preparados artesanalmente",
                    "items": [
                        { "name": "Frasco Botanero de Semillas Enchiladas (200g)", "price": 65.0, "description": "Cacahuate, pepita, ajonjolí y arándano con aceite de chile" },
                        { "name": "Totopos de Maíz Criollo Fritos (250g)", "price": 45.0, "description": "Bolsa de totopos crujientes ideales para dip de salsa" },
                        { "name": "Cacahuates al Ajo y Chile Macha (180g)", "price": 50.0, "description": "Cacahuates dorados con láminas de ajo frito y hojuelas de árbol" },
                        { "name": "Chicharrón de Chile Seco Botanero (80g)", "price": 55.0, "description": "Crujiente botanero para espolvorear en caldos, pizzas y carnes" }
                    ]
                }
            ]
        }

        AMDI_DATA = {
            "cover_photo": "Assets/amdi/portada.webp",
            "website_url": "https://www.amdi.mx",
            "schedule": "Lunes a Viernes · 09:00 a 17:00 hrs",
            "featured_section": {
                "title": "Diseño de Interiores & Consultoría",
                "subtitle": "LLEVAMOS A LA REALIDAD TU PROYECTO · DISEÑO & DECORACIÓN",
                "description": "Escuchamos las ideas de nuestros clientes y encontramos la manera de llevarlas a la realidad, creamos el lugar que cuenta tu historia.",
                "products": [
                    {
                        "name": "Visita de consultoría",
                        "price": 950.0,
                        "description": "Consultoría de 60 minutos en diseño y decoración. Durante una visita podemos ayudarte a resolver las dudas que pueden surgir cuando estás realizando un proyecto de diseño de interiores.",
                        "photo": "Assets/amdi/producto_1.webp",
                        "badge": "Asesoría Profesional"
                    }
                ]
            },
            "other_products_sections": []
        }

        # 1. BOTICA SILVESTRE (Cortesía / Comercio Fundador Oficial con Página Escaparate Individual)
        botica = db.query(EpicentroRegistration).filter(
            EpicentroRegistration.id == "reg-botica-silvestre"
        ).first()

        if not botica:
            botica = EpicentroRegistration(
                id="reg-botica-silvestre",
                business_name="Botica Silvestre",
                category_slug="productos-artesanales",
                category_label="Productos Artesanales",
                subcategory_slug="herbolaria-natural",
                subcategory_label="Herbolaria & Adaptógenos",
                coto_address="Prol. Mariano Otero (Ingreso a cotos Natura Bosque Residencial)",
                business_type="emprendimiento",
                space_label="Punto de venta & A domicilio",
                owner_name="Botica Silvestre",
                email="hola@boticasilvestre.com.mx",
                phone="3336762545",
                whatsapp="3336762545",
                delivery_available=True,
                preferred_contact_methods="whatsapp,delivery,punto-venta",
                schedule="Lunes a Sábado · 09:00 a 19:00 hrs",
                website="https://boticasilvestre.com.mx",
                description="Herbolaria sagrada, adaptógenos y tinturas botánicas en pequeños lotes para equilibrar cuerpo, mente y alma. Envíos directos a caseta de cotos.",
                cover_photo=BOTICA_DATA["cover_photo"],
                microsite_data=json.dumps(BOTICA_DATA),
                email_verified=True,
                whatsapp_verified=True,
                payment_status="approved",
                payment_amount=499.0,
                is_verified_badge=True,
                status="active",
                edit_token="botica-silvestre-natura-vip",
                edit_token_expires_at=datetime.now(timezone.utc) + timedelta(days=365),
                moderation_notes="Comercio fundador oficial con Página Escaparate Individual activa."
            )
            db.add(botica)
            db.commit()
            db.refresh(botica)
        else:
            updated = False
            if not botica.cover_photo:
                botica.cover_photo = BOTICA_DATA["cover_photo"]
                updated = True
            if not botica.microsite_data:
                botica.microsite_data = json.dumps(BOTICA_DATA)
                updated = True
            if not botica.preferred_contact_methods:
                botica.preferred_contact_methods = "whatsapp,delivery,punto-venta"
                updated = True
            if not botica.schedule:
                botica.schedule = "Lunes a Sábado · 09:00 a 19:00 hrs"
                updated = True
            if not botica.website:
                botica.website = "https://boticasilvestre.com.mx"
                updated = True
            if not botica.description:
                botica.description = "Herbolaria sagrada, adaptógenos y tinturas botánicas en pequeños lotes para equilibrar cuerpo, mente y alma. Envíos directos a caseta de cotos."
                updated = True
            if not botica.edit_token:
                botica.edit_token = "botica-silvestre-natura-vip"
                botica.edit_token_expires_at = datetime.now(timezone.utc) + timedelta(days=365)
                updated = True
            if not botica.slug:
                botica.slug = "boticasilvestre"
                updated = True
            if not botica.coto_address:
                botica.coto_address = "Natura Bosque Residencial"
                updated = True
            if not botica.is_verified_badge:
                botica.is_verified_badge = True
                updated = True
            if not botica.status:
                botica.status = "active"
                updated = True
            if updated:
                db.commit()

        # 2. CHILE CHILLÓN (Registro Oficial Único)
        chillon = db.query(EpicentroRegistration).filter(
            (EpicentroRegistration.id == "reg-chile-chillon") |
            (EpicentroRegistration.id == "12c7bc70-34b8-4ef5-b884-d4f60ccf8d97") |
            (EpicentroRegistration.business_name.ilike("%chill%"))
        ).first()

        canonical_chillon_desc = "Salsas picantes artesanales 100% naturales, elaboradas con receta tradicional y aceite vegetal comestible de primera calidad. Sin conservadores ni colorantes artificiales. Más de 10 años de trayectoria gastronómica maximizando el sazón de tus carnes, botanas, asados, mariscos y platillos diarios."
        canonical_chillon_sched = "Lunes a Domingo · 10:00 a 20:00 hrs"
        canonical_chillon_loc = "Zona Mariano Otero (Envíos directos a caseta en cotos Natura y Los Robles)"

        if not chillon:
            chillon = EpicentroRegistration(
                id="reg-chile-chillon",
                business_name="Chile Chillón",
                category_slug="comida-delivery",
                category_label="Comida & Delivery",
                subcategory_slug="salsas-picantes",
                subcategory_label="Salsas Picantes",
                coto_address=canonical_chillon_loc,
                business_type="emprendimiento",
                space_label="Punto de venta & A domicilio",
                owner_name="Chile Chillón",
                email="contacto@elchilechillon.mx",
                phone="3336762545",
                whatsapp="3336762545",
                delivery_available=True,
                delivery_badge="Servicio a domicilio",
                pickup_available=True,
                pickup_badge="Recoger en coto",
                preferred_contact_methods="whatsapp,delivery,llamada",
                schedule=canonical_chillon_sched,
                website="https://elchilechillon.mx",
                description=canonical_chillon_desc,
                cover_photo=CHILLON_DATA["cover_photo"],
                microsite_data=json.dumps(CHILLON_DATA),
                email_verified=True,
                whatsapp_verified=True,
                payment_status="waived",
                payment_amount=499.0,
                kam_name="Cortesía Hipha",
                payment_method="courtesy_hipha",
                is_verified_badge=True,
                status="active",
                slug="chile-chillon",
                edit_token="chile-chillon-natura-vip",
                edit_token_expires_at=datetime.now(timezone.utc) + timedelta(days=365),
                moderation_notes="Cortesía oficial Hipha: Página Escaparate Individual con catálogo activo."
            )
            db.add(chillon)
            db.commit()
            db.refresh(chillon)
        else:
            updated = False
            if chillon.id != "reg-chile-chillon":
                chillon.id = "reg-chile-chillon"
                updated = True
            if not chillon.slug or chillon.slug == "elchilechillon":
                chillon.slug = "chile-chillon"
                updated = True
            if not chillon.category_slug:
                chillon.category_slug = "comida-delivery"
                chillon.category_label = "Comida & Delivery"
                updated = True
            if not chillon.subcategory_slug:
                chillon.subcategory_slug = "salsas-picantes"
                chillon.subcategory_label = "Salsas Picantes"
                updated = True
            if not chillon.space_label:
                chillon.space_label = "Punto de venta & A domicilio"
                updated = True
            if not chillon.coto_address:
                chillon.coto_address = canonical_chillon_loc
                updated = True
            if not chillon.phone:
                chillon.phone = "3336762545"
                updated = True
            if not chillon.whatsapp:
                chillon.whatsapp = "3336762545"
                updated = True
            if not chillon.schedule:
                chillon.schedule = canonical_chillon_sched
                updated = True
            if not chillon.description:
                chillon.description = canonical_chillon_desc
                updated = True
            if chillon.delivery_badge is None:
                chillon.delivery_badge = "Servicio a domicilio"
                updated = True
            if chillon.pickup_badge is None:
                chillon.pickup_badge = "Recoger en coto"
                updated = True
            if not chillon.delivery_available:
                chillon.delivery_available = True
                updated = True
            if not chillon.pickup_available:
                chillon.pickup_available = True
                updated = True
            if not chillon.website:
                chillon.website = "https://elchilechillon.mx"
                updated = True
            if not chillon.cover_photo:
                chillon.cover_photo = CHILLON_DATA["cover_photo"]
                updated = True
            if not chillon.microsite_data:
                chillon.microsite_data = json.dumps(CHILLON_DATA)
                updated = True
            if not chillon.edit_token:
                chillon.edit_token = "chile-chillon-natura-vip"
                chillon.edit_token_expires_at = datetime.now(timezone.utc) + timedelta(days=365)
                updated = True
            if not chillon.is_verified_badge:
                chillon.is_verified_badge = True
                updated = True
            if not chillon.status:
                chillon.status = "active"
                updated = True
            if not chillon.payment_status:
                chillon.payment_status = "waived"
                updated = True
            if updated:
                db.commit()

        # 3. AMDI DISEÑO INTERIOR (Comercio Fundador Oficial con Página Escaparate Individual)
        amdi = db.query(EpicentroRegistration).filter(
            (EpicentroRegistration.id == "ac02b6c2-624e-407f-bcfc-7d736dbcbd83") |
            (EpicentroRegistration.id == "reg-amdi") |
            (EpicentroRegistration.business_name.ilike("%amdi%"))
        ).first()

        if not amdi:
            amdi = EpicentroRegistration(
                id="ac02b6c2-624e-407f-bcfc-7d736dbcbd83",
                business_name="AMDI Diseño Interior",
                category_slug="servicios-profesionales",
                category_label="Servicios Profesionales",
                subcategory_slug="diseno-interiores",
                subcategory_label="Diseño de Interiores",
                coto_address="Natura Bosque Residencial",
                business_type="local-establecido",
                space_label="Atención en cotos & Previa cita",
                owner_name="Adriana Medina",
                email="contacto@amdi.mx",
                phone="3313111147",
                whatsapp="3313111147",
                delivery_available=True,
                preferred_contact_methods="whatsapp,llamada,visita",
                schedule="Lunes a Viernes · 09:00 a 17:00 hrs",
                website="https://www.amdi.mx",
                description="Escuchamos las ideas de nuestros clientes y encontramos la manera de llevarlas a la realidad, creamos el lugar que cuenta tu historia. Proyectos de diseño, planos ejecutivos, renders 3D y consultoría para tu hogar en cotos de la zona.",
                cover_photo=AMDI_DATA["cover_photo"],
                microsite_data=json.dumps(AMDI_DATA),
                email_verified=True,
                whatsapp_verified=True,
                payment_status="waived",
                payment_amount=499.0,
                kam_name="Chizko",
                payment_method="courtesy_hipha",
                is_verified_badge=True,
                status="active",
                slug="amdi",
                edit_token="amdi-diseno-natura-vip",
                edit_token_expires_at=datetime.now(timezone.utc) + timedelta(days=365),
                moderation_notes="Comercio fundador oficial con Página Escaparate Individual activa."
            )
            db.add(amdi)
            db.commit()
            db.refresh(amdi)
        else:
            updated = False
            if amdi.id != "ac02b6c2-624e-407f-bcfc-7d736dbcbd83":
                amdi.id = "ac02b6c2-624e-407f-bcfc-7d736dbcbd83"
                updated = True
            if not amdi.slug:
                amdi.slug = "amdi"
                updated = True
            if not amdi.category_slug:
                amdi.category_slug = "servicios-profesionales"
                amdi.category_label = "Servicios Profesionales"
                updated = True
            if not amdi.subcategory_slug:
                amdi.subcategory_slug = "diseno-interiores"
                amdi.subcategory_label = "Diseño de Interiores"
                updated = True
            if not amdi.space_label:
                amdi.space_label = "Atención en cotos & Previa cita"
                updated = True
            if not amdi.schedule:
                amdi.schedule = "Lunes a Viernes · 09:00 a 17:00 hrs"
                updated = True
            if not amdi.business_type:
                amdi.business_type = "local-establecido"
                updated = True
            if not amdi.cover_photo:
                amdi.cover_photo = AMDI_DATA["cover_photo"]
                updated = True
            if not amdi.microsite_data:
                amdi.microsite_data = json.dumps(AMDI_DATA)
                updated = True
            if not amdi.preferred_contact_methods:
                amdi.preferred_contact_methods = "whatsapp,llamada,visita"
                updated = True
            if not amdi.website:
                amdi.website = "https://www.amdi.mx"
                updated = True
            if not amdi.description:
                amdi.description = "Escuchamos las ideas de nuestros clientes y encontramos la manera de llevarlas a la realidad, creamos el lugar que cuenta tu historia. Proyectos de diseño, planos ejecutivos, renders 3D y consultoría para tu hogar en cotos de la zona."
                updated = True
            if not amdi.phone:
                amdi.phone = "3313111147"
                updated = True
            if not amdi.whatsapp:
                amdi.whatsapp = "3313111147"
                updated = True
            if not amdi.edit_token:
                amdi.edit_token = "amdi-diseno-natura-vip"
                amdi.edit_token_expires_at = datetime.now(timezone.utc) + timedelta(days=365)
                updated = True
            if not amdi.is_verified_badge:
                amdi.is_verified_badge = True
                updated = True
            if not amdi.status:
                amdi.status = "active"
                updated = True
            if updated:
                db.commit()

        # 4. JESSICA MENDOZA BIENES RAÍCES (Cliente Oficial Hipha con Sitio Propio y Escaparate Verificado)
        JESSICA_DATA = {
            "cover_photo": "https://www.jessicamendozabienesraices.com/Assets/Propiedades/LosRobles/01-fachada-principal.webp",
            "website_url": "https://www.jessicamendozabienesraices.com/",
            "schedule": "Lunes a Viernes · 09:00 a 19:00 hrs",
            "featured_section": {
                "title": "Propiedades Destacadas en Cotos",
                "subtitle": "VENTA & RENTA RESIDENCIAL DE ALTA GAMA",
                "description": "Propiedades de autor en Los Robles Residencial y cotos de la zona Mariano Otero con amenidades de primer nivel y seguridad 24/7.",
                "products": [
                    {
                        "name": "Casa en Renta en Los Robles Residencial",
                        "price": 32000.0,
                        "description": "Exclusiva residencia en Coto Helechos. 3 recámaras (una en planta baja con baño y vestidor), 3.5 baños, cocina con parota y granito, paneles solares y mantenimiento incluido.",
                        "photo": "https://www.jessicamendozabienesraices.com/Assets/Propiedades/LosRobles/01-fachada-principal.webp",
                        "badge": "Coto Helechos · Renta",
                        "tag": "Renta"
                    },
                    {
                        "name": "Casa en Venta en Los Robles Residencial",
                        "price": 8170000.0,
                        "description": "Hermosa residencia en Fraccionamiento Los Robles, Coto Encinos. 3 niveles, 3 habitaciones con baño y balcón, rooftop con salón flex/gimnasio, paneles solares y cochera para 3 autos.",
                        "photo": "https://www.jessicamendozabienesraices.com/Assets/Propiedades/CotoEncinos/01-fachada-principal.webp",
                        "badge": "Coto Encinos · Venta",
                        "tag": "Venta"
                    }
                ]
            },
            "other_products_sections": []
        }

        jessica = db.query(EpicentroRegistration).filter(
            (EpicentroRegistration.id == "18315325-717f-4072-86b0-cab5300e0d3f") |
            (EpicentroRegistration.business_name.ilike("%jessica mendoza%"))
        ).first()

        if not jessica:
            jessica = EpicentroRegistration(
                id="18315325-717f-4072-86b0-cab5300e0d3f",
                business_name="Jessica Mendoza Bienes Raíces",
                category_slug="servicios-profesionales",
                category_label="Servicios Profesionales",
                subcategory_slug="inmobiliario",
                subcategory_label="Inmobiliario",
                coto_address="Los Robles",
                business_type="sin-punto-venta",
                space_label="Atención en cotos & Previa cita",
                owner_name="Jessica Mendoza",
                email="jessbienesraices@gmail.com",
                phone="33 3956 4830",
                whatsapp="33 3956 4830",
                delivery_available=True,
                preferred_contact_methods="whatsapp,llamada",
                schedule="Lunes a Viernes · 09:00 a 19:00 hrs",
                website="https://www.jessicamendozabienesraices.com/",
                description="Asesoría inmobiliaria residencial de alta gama en Los Robles y cotos de la zona Mariano Otero. Venta, renta y administración de propiedades de autor con seguridad 24/7.",
                cover_photo=JESSICA_DATA["cover_photo"],
                microsite_data=json.dumps(JESSICA_DATA),
                email_verified=True,
                whatsapp_verified=True,
                payment_status="waived",
                payment_amount=499.0,
                kam_name="Chizko",
                payment_method="courtesy_hipha",
                is_verified_badge=True,
                status="active",
                slug="jessicamendozabienesraices",
                edit_token="jessica-mendoza-natura-717f",
                edit_token_expires_at=datetime.now(timezone.utc) + timedelta(days=365),
                moderation_notes="Cliente oficial de Hipha con sitio propio y escaparate verificado."
            )
            db.add(jessica)
            db.commit()
            db.refresh(jessica)
        else:
            updated = False
            if not jessica.slug:
                jessica.slug = "jessicamendozabienesraices"
                updated = True
            if not jessica.category_slug:
                jessica.category_slug = "servicios-profesionales"
                jessica.category_label = "Servicios Profesionales"
                updated = True
            if not jessica.subcategory_slug:
                jessica.subcategory_slug = "inmobiliario"
                jessica.subcategory_label = "Inmobiliario"
                updated = True
            if not jessica.business_type:
                jessica.business_type = "sin-punto-venta"
                updated = True
            if not jessica.space_label:
                jessica.space_label = "Atención en cotos & Previa cita"
                updated = True
            if not jessica.coto_address:
                jessica.coto_address = "Los Robles"
                updated = True
            if not jessica.website:
                jessica.website = "https://www.jessicamendozabienesraices.com/"
                updated = True
            if not jessica.email:
                jessica.email = "jessbienesraices@gmail.com"
                updated = True
            if not jessica.phone:
                jessica.phone = "33 3956 4830"
                updated = True
            if not jessica.whatsapp:
                jessica.whatsapp = "33 3956 4830"
                updated = True
            if not jessica.cover_photo:
                jessica.cover_photo = JESSICA_DATA["cover_photo"]
                updated = True
            if not jessica.description:
                jessica.description = "Asesoría inmobiliaria residencial de alta gama en Los Robles y cotos de la zona Mariano Otero. Venta, renta y administración de propiedades de autor con seguridad 24/7."
                updated = True
            if not jessica.schedule:
                jessica.schedule = "Lunes a Viernes · 09:00 a 19:00 hrs"
                updated = True
            if not jessica.microsite_data:
                jessica.microsite_data = json.dumps(JESSICA_DATA)
                updated = True
            if not jessica.is_verified_badge:
                jessica.is_verified_badge = True
                updated = True
            if not jessica.payment_status:
                jessica.payment_status = "waived"
                updated = True
            if not jessica.status:
                jessica.status = "active"
                updated = True
            if not jessica.edit_token:
                jessica.edit_token = "jessica-mendoza-natura-717f"
                jessica.edit_token_expires_at = datetime.now(timezone.utc) + timedelta(days=365)
                updated = True
            if updated:
                db.commit()

        # 5. VALENCIA SERVICIOS (Cliente Oficial Hipha - Servicios Hogar)
        valencia = db.query(EpicentroRegistration).filter(
            (EpicentroRegistration.id == "be9eb029-1bb2-4a50-a9fa-d3de2f9e9322") |
            (EpicentroRegistration.slug == "valenciaservicios") |
            (EpicentroRegistration.business_name.ilike("%valencia%"))
        ).first()

        if not valencia:
            valencia = EpicentroRegistration(
                id="be9eb029-1bb2-4a50-a9fa-d3de2f9e9322",
                business_name="Valencia Servicios",
                slug="valenciaservicios",
                category_slug="servicios-hogar",
                category_label="Servicios hogar",
                subcategory_slug="fontaneria-y-electricidad",
                subcategory_label="Fontanería y Electricidad",
                coto_address="Natura Bosque Residencial",
                business_type="sin-punto-venta",
                space_label="A domicilio en cotos",
                owner_name="Valencia Servicios",
                email="contacto@valenciaservicios.mx",
                phone="3315848420",
                whatsapp="3315848420",
                delivery_available=True,
                delivery_badge="Servicio a domicilio en cotos",
                pickup_available=False,
                pickup_badge=None,
                schedule="Lunes a Viernes 9:00 a 16:00 hrs",
                website="https://valenciaservicios.mx",
                description="Servicios integrales para el hogar: instalaciones eléctricas, fontanería, mantenimiento preventivo y reparaciones en cotos de la zona.",
                status="active",
                is_verified_badge=True,
                payment_status="basic_approved",
                payment_amount=99.0
            )
            db.add(valencia)
            db.commit()
            db.refresh(valencia)
        else:
            updated = False
            if not valencia.payment_status:
                valencia.payment_status = "basic_approved"
                updated = True
            if valencia.payment_amount is None:
                valencia.payment_amount = 99.0
                updated = True
            if not valencia.website:
                valencia.website = "https://valenciaservicios.mx"
                updated = True
            if not valencia.slug:
                valencia.slug = "valenciaservicios"
                updated = True
            valencia_cover = "https://images.unsplash.com/photo-1581578731548-c64695cc6952?auto=format&fit=crop&w=1600&q=80"
            if not valencia.cover_photo:
                valencia.cover_photo = valencia_cover
                updated = True
            if not valencia.description:
                valencia.description = "Servicios integrales para el hogar: instalaciones eléctricas, fontanería, mantenimiento preventivo y reparaciones en cotos de la zona."
                updated = True
            if not valencia.schedule:
                valencia.schedule = "Lunes a Viernes 9:00 a 16:00 hrs"
                updated = True
            if not valencia.space_label:
                valencia.space_label = "A domicilio en cotos"
                updated = True
            if not valencia.business_type:
                valencia.business_type = "sin-punto-venta"
                updated = True
            if valencia.delivery_available is None:
                valencia.delivery_available = True
                updated = True
            if not valencia.delivery_badge:
                valencia.delivery_badge = "Servicio a domicilio en cotos"
                updated = True
            if valencia.pickup_available is None:
                valencia.pickup_available = False
                updated = True
            if not valencia.phone:
                valencia.phone = "3315848420"
                updated = True
            if not valencia.whatsapp:
                valencia.whatsapp = "3315848420"
                updated = True
            if not valencia.is_verified_badge:
                valencia.is_verified_badge = True
                updated = True
            if not valencia.status:
                valencia.status = "active"
                updated = True
            if updated:
                db.commit()

        if bind_key:
            _SEEDED_SHOWCASES_BINDS.add(bind_key)

    except Exception as e:
        logger.warning(f"Error seeding official showcases: {e}")
        try:
            db.rollback()
        except Exception:
            pass

seed_botica_silvestre_if_missing = seed_official_showcases


def _short_media_hash(val: str) -> str:
    import hashlib
    return hashlib.md5(val.encode("utf-8")).hexdigest()[:10]


def _build_lightweight_public_business(
    reg: EpicentroRegistration,
    include_products: bool = True,
    cover_override=_UNSET,
    photos_override=_UNSET,
    microsite_override=_UNSET,
    microsite_hash: Optional[str] = None,
) -> dict:
    """
    Serializa un comercio para la API pública y SSR reemplazando blobs base64 (de varios MB)
    por URLs binarias HTTP cacheables (/api/epicentro/og-image/... y /api/epicentro/media/product/...).
    Reduce el payload de /businesses/active de ~6.6 MB a ~10 KB y /businesses/{slug} de ~3.6 MB a ~4 KB.
    """
    data = _serialize_business_public_ssr(
        reg,
        cover_override=cover_override,
        photos_override=photos_override,
        microsite_override=microsite_override,
    )
    slug_key = (reg.slug or reg.id or "").strip()

    # 1. Portada liviana (soporta tanto data:image/* como marcador __B64__:<hash> precalculado en SQL)
    cp = (data.get("cover_photo") or "").strip()
    if cp.startswith("__B64__:"):
        cp_hash = cp.split(":", 1)[1] or (microsite_hash or "v1")
        cp_url = f"/api/epicentro/og-image/{slug_key}?v={cp_hash}"
        data["cover_photo"] = cp_url
    elif cp.startswith("data:image/"):
        cp_url = f"/api/epicentro/og-image/{slug_key}?v={_short_media_hash(cp)}"
        data["cover_photo"] = cp_url
    else:
        cp_url = cp

    # 2. Arreglo photos sin blobs base64
    raw_photos = data.get("photos")
    if raw_photos:
        try:
            plist = json.loads(raw_photos) if isinstance(raw_photos, str) else raw_photos
            if isinstance(plist, list):
                clean_plist = []
                for p in plist:
                    ps = str(p or "").strip()
                    if not ps:
                        continue
                    if ps.startswith("data:image/") or ps == "__B64__" or ps.startswith("__B64__:"):
                        if cp_url and cp_url not in clean_plist:
                            clean_plist.append(cp_url)
                    else:
                        clean_plist.append(ps)
                data["photos"] = json.dumps(clean_plist, ensure_ascii=False)
        except Exception:
            pass

    # 3. microsite_data sin blobs base64
    raw_md = data.get("microsite_data")
    if raw_md:
        try:
            md = json.loads(raw_md) if isinstance(raw_md, str) else dict(raw_md)
            if isinstance(md, dict):
                md_cp = (md.get("cover_photo") or "").strip()
                if md_cp.startswith("__B64__"):
                    md["cover_photo"] = cp_url or f"/api/epicentro/og-image/{slug_key}?v={microsite_hash or 'v1'}"
                elif md_cp.startswith("data:image/"):
                    md["cover_photo"] = f"/api/epicentro/og-image/{slug_key}?v={_short_media_hash(md_cp)}"

                def _rewrite_products(prods, prefix="feat"):
                    if not isinstance(prods, list):
                        return prods
                    out_prods = []
                    for idx, prod in enumerate(prods):
                        if not isinstance(prod, dict):
                            continue
                        p_copy = dict(prod)
                        ph = (p_copy.get("photo") or "").strip()
                        if ph == "__B64__" or ph.startswith("__B64__:") or ph.startswith("data:image/"):
                            if include_products:
                                v_hash = (
                                    _short_media_hash(ph)
                                    if ph.startswith("data:image/")
                                    else (microsite_hash or "v1")
                                )
                                p_copy["photo"] = f"/api/epicentro/media/product/{slug_key}/{idx}?src={prefix}&v={v_hash}"
                            else:
                                p_copy["photo"] = ""
                        out_prods.append(p_copy)
                    return out_prods

                if isinstance(md.get("featured_section"), dict):
                    fs = dict(md["featured_section"])
                    if "products" in fs:
                        fs["products"] = _rewrite_products(fs["products"], "feat")
                    md["featured_section"] = fs
                if "featured_products" in md:
                    md["featured_products"] = _rewrite_products(md["featured_products"], "legacy")

                data["microsite_data"] = json.dumps(md, ensure_ascii=False)
        except Exception:
            pass

    return data


def _unpack_lightweight_row(row, is_pg_tuple: bool):
    if row is None:
        return None, _UNSET, _UNSET, _UNSET, None
    if is_pg_tuple:
        reg, cover_l, photos_l, microsite_l, mhash = row
        return reg, cover_l, photos_l or None, microsite_l or None, mhash
    return row, _UNSET, _UNSET, _UNSET, None


@router.get("/businesses/active", response_model=List[BusinessPublicOut])
def list_active_verified_businesses(response: Response, db: Session = Depends(get_db)):
    """Retorna los comercios reales activos desde Snapshot Blob (0 Neon) o fallback a BD, cacheado en Vercel Edge CDN."""
    apply_public_cache_headers(response, tags=["epizentro-businesses"])
    if is_blob_configured():
        snap = fetch_json_snapshot_from_blob(SNAPSHOT_ACTIVE_BUSINESSES_PATH)
        if isinstance(snap, list) and len(snap) > 0:
            response.headers["X-Epizentro-Source"] = "blob-snapshot"
            return snap

    ensure_epicentro_schema(db)
    seed_official_showcases(db)
    out = _query_active_businesses_public_list(db)
    response.headers["X-Epizentro-Source"] = "neon-db"
    if is_blob_configured() and len(out) > 0:
        put_json_snapshot_to_blob(SNAPSHOT_ACTIVE_BUSINESSES_PATH, out, cache_control_max_age=60)
    return out


@router.get("/businesses/{slug_or_id}", response_model=BusinessPublicOut)
def get_business_microsite(slug_or_id: str, response: Response, db: Session = Depends(get_db)):
    """Retorna los datos de un comercio desde Snapshot Blob (0 Neon) o fallback a BD, cacheado en Vercel Edge CDN."""
    import unicodedata
    slug_clean = slug_or_id.strip().lower()
    slug_compact = slug_clean.replace("-", "").replace("_", "")

    if is_blob_configured():
        snap = fetch_json_snapshot_from_blob(f"epizentro/snapshots/businesses/{slug_clean}.json")
        if not snap and slug_compact and slug_compact != slug_clean:
            snap = fetch_json_snapshot_from_blob(f"epizentro/snapshots/businesses/{slug_compact}.json")
        if isinstance(snap, dict) and snap.get("id"):
            biz_tags = ["epizentro-businesses", f"epizentro-biz-{slug_clean}"]
            if snap.get("slug"):
                biz_tags.append(f"epizentro-biz-{snap['slug']}")
            biz_tags.append(f"epizentro-biz-{snap['id']}")
            apply_public_cache_headers(response, tags=biz_tags)
            response.headers["X-Epizentro-Source"] = "blob-snapshot"
            return snap

    ensure_epicentro_schema(db)
    seed_official_showcases(db)

    def _find_one(cond):
        q, is_pg = _lightweight_reg_query(db)
        return q.filter(cond).first(), is_pg

    # 1. Búsqueda directa por slug o slug compactado
    row, is_pg_tuple = _find_one(
        (EpicentroRegistration.slug == slug_clean) |
        (EpicentroRegistration.slug == slug_compact)
    )

    # 2. Búsqueda por ID exacto
    if not row:
        row, is_pg_tuple = _find_one(EpicentroRegistration.id == slug_or_id)
    if not row:
        # 3. Búsqueda por ID con prefijo 'reg-'
        row, is_pg_tuple = _find_one(EpicentroRegistration.id == f"reg-{slug_clean}")

    # 3. Aliases directos para comercios fundadores y micrositios oficiales
    if not row:
        if slug_clean in ("chile-chillon", "chillon", "el-chile-chillon", "chilechillon", "elchilechillon"):
            row, is_pg_tuple = _find_one(
                (EpicentroRegistration.business_name.ilike("%chill%")) |
                (EpicentroRegistration.website.ilike("%chillon%")) |
                (EpicentroRegistration.id == "reg-chile-chillon")
            )
        elif slug_clean in ("botica-silvestre", "botica", "boticasilvestre"):
            row, is_pg_tuple = _find_one(
                (EpicentroRegistration.business_name.ilike("%botica%")) |
                (EpicentroRegistration.website.ilike("%botica%")) |
                (EpicentroRegistration.id == "reg-botica-silvestre")
            )
        elif slug_clean in ("amdi", "amdi-diseno-interior", "amdidiseniointerior", "amdi-diseno", "reg-amdi", "ac02b6c2-624e-407f-bcfc-7d736dbcbd83"):
            row, is_pg_tuple = _find_one(
                (EpicentroRegistration.id == "ac02b6c2-624e-407f-bcfc-7d736dbcbd83") |
                (EpicentroRegistration.id == "reg-amdi") |
                (EpicentroRegistration.business_name.ilike("%amdi%")) |
                (EpicentroRegistration.website.ilike("%amdi%"))
            )

    # 4. Búsqueda por coincidencia en website o nombre
    if not row:
        slug_no_dash = slug_clean.replace("-", "")
        slug_spaces = slug_clean.replace("-", " ")
        row, is_pg_tuple = _find_one(
            (EpicentroRegistration.website.ilike(f"%{slug_clean}%")) |
            (EpicentroRegistration.website.ilike(f"%{slug_no_dash}%")) |
            (EpicentroRegistration.business_name.ilike(f"%{slug_spaces}%")) |
            (EpicentroRegistration.business_name.ilike(f"%{slug_clean}%"))
        )

    # 5. Búsqueda en memoria con normalización Unicode (solo columnas id/name/website para evitar escaneo de blobs)
    if not row:
        def norm(s: str) -> str:
            if not s:
                return ""
            nfkd = unicodedata.normalize('NFKD', str(s))
            return "".join(c for c in nfkd if not unicodedata.combining(c)).lower().strip()

        target_norm = norm(slug_clean).replace("-", " ")
        target_compact = target_norm.replace(" ", "")
        candidates = db.query(
            EpicentroRegistration.id,
            EpicentroRegistration.business_name,
            EpicentroRegistration.website,
        ).all()
        matched_id = None
        for cand_id, cand_bname, cand_w in candidates:
            cand_name = norm(cand_bname or "")
            cand_web = norm(cand_w or "")
            cand_compact = cand_name.replace(" ", "")
            cand_web_compact = cand_web.replace(" ", "")
            if (target_norm in cand_name or
                target_compact in cand_compact or
                target_compact in cand_web_compact or
                cand_compact in target_compact):
                matched_id = cand_id
                break
        if matched_id:
            row, is_pg_tuple = _find_one(EpicentroRegistration.id == matched_id)

    if not row:
        raise HTTPException(status_code=404, detail="Comercio no encontrado")

    reg, cov, phs, msd, mhash = _unpack_lightweight_row(row, is_pg_tuple)
    biz_tags = ["epizentro-businesses", f"epizentro-biz-{slug_clean}"]
    if reg.slug:
        biz_tags.append(f"epizentro-biz-{reg.slug}")
    if reg.id:
        biz_tags.append(f"epizentro-biz-{reg.id}")
    apply_public_cache_headers(response, tags=biz_tags)
    response.headers["X-Epizentro-Source"] = "neon-db"
    payload_out = _build_lightweight_public_business(
        reg,
        include_products=True,
        cover_override=cov,
        photos_override=phs,
        microsite_override=msd,
        microsite_hash=mhash,
    )
    if is_blob_configured() and getattr(reg, "status", None) == "active":
        put_json_snapshot_to_blob(
            f"epizentro/snapshots/businesses/{slug_clean}.json",
            payload_out,
            cache_control_max_age=60,
        )
    return payload_out


@router.api_route("/media/product/{slug}/{idx}", methods=["GET", "HEAD"])
def get_business_product_image(slug: str, idx: int, src: str = "feat", db: Session = Depends(get_db)):
    """Sirve la fotografía binaria de un producto del catálogo con caché HTTP agresiva y lectura quirúrgica en SQL."""
    import base64
    from fastapi.responses import Response

    ensure_epicentro_schema(db)
    slug_clean = (slug or "").strip().lower()
    alias_map = {
        "chile-chillon": "reg-chile-chillon",
        "chilechillon": "reg-chile-chillon",
        "botica-silvestre": "reg-botica-silvestre",
        "amdi": "ac02b6c2-624e-407f-bcfc-7d736dbcbd83",
    }
    lookup_id = alias_map.get(slug_clean, slug_clean)
    photo_val = ""

    if _is_postgres_session(db) and idx >= 0:
        # Extraer ÚNICAMENTE la foto solicitada dentro de PostgreSQL vía JSONB (evita transferir todo el catálogo)
        try:
            sql_json_expr = (
                "(CASE WHEN microsite_data IS NOT NULL AND left(btrim(microsite_data), 1) = '{' "
                "THEN (microsite_data::jsonb -> 'featured_products' -> :idx ->> 'photo') END)"
                if src == "legacy"
                else
                "(CASE WHEN microsite_data IS NOT NULL AND left(btrim(microsite_data), 1) = '{' "
                "THEN COALESCE(microsite_data::jsonb -> 'featured_section' -> 'products' -> :idx ->> 'photo', "
                "microsite_data::jsonb -> 'featured_products' -> :idx ->> 'photo') END)"
            )
            pg_row = db.execute(
                text(
                    f"SELECT id, {sql_json_expr} AS photo_val "
                    "FROM epicentro_registrations "
                    "WHERE id = :lookup_id OR lower(slug) = :slug_clean OR lower(slug) = :lookup_lower "
                    "LIMIT 1"
                ),
                {
                    "idx": idx,
                    "lookup_id": lookup_id,
                    "slug_clean": slug_clean,
                    "lookup_lower": lookup_id.lower(),
                },
            ).fetchone()
            if not pg_row:
                raise HTTPException(status_code=404, detail="Comercio no encontrado")
            photo_val = (pg_row[1] or "").strip()
        except HTTPException:
            raise
        except Exception as pg_err:
            logger.warning(f"Fallback microsite_data en /media/product ({slug_clean}/{idx}): {pg_err}")
            db.rollback()
            row_ms = db.query(EpicentroRegistration.microsite_data).filter(
                (EpicentroRegistration.id == lookup_id) |
                (func.lower(EpicentroRegistration.slug) == slug_clean) |
                (func.lower(EpicentroRegistration.slug) == lookup_id.lower())
            ).first()
            if not row_ms:
                raise HTTPException(status_code=404, detail="Comercio no encontrado")
            raw_ms = row_ms[0]
            if raw_ms:
                try:
                    md = json.loads(raw_ms) if isinstance(raw_ms, str) else raw_ms
                    if isinstance(md, dict):
                        prods = (md.get("featured_products") or []) if src == "legacy" else ((md.get("featured_section") or {}).get("products") or md.get("featured_products") or [])
                        if 0 <= idx < len(prods) and isinstance(prods[idx], dict):
                            photo_val = (prods[idx].get("photo") or "").strip()
                except Exception:
                    pass
    else:
        row_ms = db.query(EpicentroRegistration.microsite_data).filter(
            (EpicentroRegistration.id == lookup_id) |
            (func.lower(EpicentroRegistration.slug) == slug_clean) |
            (func.lower(EpicentroRegistration.slug) == lookup_id.lower())
        ).first()
        if not row_ms:
            raise HTTPException(status_code=404, detail="Comercio no encontrado")
        raw_ms = row_ms[0]
        if raw_ms:
            try:
                md = json.loads(raw_ms) if isinstance(raw_ms, str) else raw_ms
                if isinstance(md, dict):
                    if src == "legacy":
                        prods = md.get("featured_products") or []
                    else:
                        prods = (md.get("featured_section") or {}).get("products") or md.get("featured_products") or []
                    if 0 <= idx < len(prods) and isinstance(prods[idx], dict):
                        photo_val = (prods[idx].get("photo") or "").strip()
            except Exception:
                pass

    if not photo_val:
        raise HTTPException(status_code=404, detail="Imagen de producto no encontrada")

    if photo_val.startswith("data:image/"):
        header, b64_data = photo_val.split(",", 1)
        mime_match = re.match(r"data:(image/[a-zA-Z0-9.+-]+);base64", header)
        mime_type = mime_match.group(1) if mime_match else "image/webp"
        raw_bytes = base64.b64decode(b64_data)
        return Response(
            content=raw_bytes,
            media_type=mime_type,
            headers={
                "Cache-Control": "public, max-age=604800, s-maxage=2592000, stale-while-revalidate=86400",
                "Vercel-Cache-Tag": f"epizentro-businesses, epizentro-media-{slug_clean}, epizentro-biz-{slug_clean}",
                "Content-Length": str(len(raw_bytes)),
                "Access-Control-Allow-Origin": "*",
            }
        )

    return RedirectResponse(url=_normalize_public_asset_url(photo_val), status_code=302)


# ==============================================================================
# MÓDULO EDITORIAL & BLOG CULTURAL · EPIZENTRO NATURA
# ==============================================================================

class CulturaLoginRequest(BaseModel):
    pin: str

class CulturaArticlePayload(BaseModel):
    title: str
    summary: str
    content_html: str
    cover_image_url: str
    category: Optional[str] = "cronica"
    author_name: Optional[str] = None
    author_role: Optional[str] = None
    author_avatar: Optional[str] = None
    gallery_images: Optional[List[str]] = None
    status: Optional[str] = "published"

class CulturaUploadImagePayload(BaseModel):
    image_base64: str
    filename: Optional[str] = None


CULTURA_EDITORS = {
    "editor_1": {
        "id": "editor_1",
        "pin": (os.getenv("CULTURA_EDITOR_1_PIN") or "natura2026").strip(),
        "name": "Cultura Natura",
        "role": "F. Delgadillo - Editor Epizentro",
        "avatar": "/projects/EpicentroNatura/Assets/Epizentro2.svg",
    },
    "editor_2": {
        "id": "editor_2",
        "pin": (os.getenv("CULTURA_EDITOR_2_PIN") or "cronica2026").strip(),
        "name": "Cultura Natura",
        "role": "F. Delgadillo - Editor Epizentro",
        "avatar": "/projects/EpicentroNatura/Assets/Epizentro2.svg",
    },
}


def verify_cultura_editor(
    x_editor_token: Optional[str] = Header(None),
    authorization: Optional[str] = Header(None)
):
    """Valida el acceso editorial de los 2 colaboradores o del administrador sin comprometer rutas de pagos."""
    token = x_editor_token
    if not token and authorization:
        parts = authorization.split()
        if len(parts) == 2 and parts[0].lower() == "bearer":
            token = parts[1]
    if not token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token de redacción requerido"
        )
    token_clean = token.strip()
    valid_admin_tokens = list({vt for vt in [ADMIN_SECRET, "Celi@ThePug2026"] if vt})
    if any(secrets.compare_digest(token_clean, vt) for vt in valid_admin_tokens):
        return {"id": "admin", "name": "Administrador Hipha", "role": "Director Editorial", "avatar": "/projects/EpicentroNatura/Assets/Epizentro2.svg"}
        
    for ed_id, ed_data in CULTURA_EDITORS.items():
        if secrets.compare_digest(token_clean, ed_data["pin"]):
            return ed_data

    raise HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Clave de redactor no autorizada"
    )


def slugify_article_title(title: str) -> str:
    """Convierte únicamente el título de la publicación en un slug limpio SEO sin sufijos aleatorios."""
    s = unicodedata.normalize('NFKD', title or "").encode('ascii', 'ignore').decode('utf-8').lower()
    s = re.sub(r'[^a-z0-9]+', '-', s).strip('-')
    return s[:90].strip('-') or "publicacion-natura"


def get_clean_article_slug(article: EpicentroArticle) -> str:
    """Devuelve el slug limpio basado únicamente en el título (preservando colisiones -2, -3 si existen)."""
    raw = (article.slug or "").strip()
    title_slug = slugify_article_title(article.title or raw)
    if raw and re.fullmatch(rf"{re.escape(title_slug)}(?:-\d+)?", raw):
        return raw
    return title_slug


def generate_article_slug(title: str, db: Session, exclude_id: Optional[str] = None) -> str:
    """Genera un slug limpio únicamente con el título (agrega -2, -3 solo si ya existe colisión)."""
    base = slugify_article_title(title)
    slug = base
    counter = 2
    while True:
        q = db.query(EpicentroArticle).filter(EpicentroArticle.slug == slug)
        if exclude_id:
            q = q.filter(EpicentroArticle.id != exclude_id)
        if not q.first():
            return slug
        slug = f"{base}-{counter}"
        counter += 1


def resolve_cultura_article(slug: str, db: Session) -> Optional[EpicentroArticle]:
    """Busca una publicación por slug exacto, ID o por el slug limpio derivado de su título."""
    article = db.query(EpicentroArticle).filter(
        (EpicentroArticle.slug == slug) | (EpicentroArticle.id == slug)
    ).first()
    if article:
        return article
    target = slugify_article_title(slug)
    candidates = db.query(EpicentroArticle).all()
    for cand in candidates:
        if slugify_article_title(cand.title or "") == target or get_clean_article_slug(cand) == slug:
            return cand
    return None


@router.post("/cultura/auth/login")
def cultura_editor_login(payload: CulturaLoginRequest):
    """Autentica a un colaborador editorial mediante su PIN y devuelve su perfil."""
    pin_clean = payload.pin.strip()
    valid_admin_tokens = list({vt for vt in [ADMIN_SECRET, "Celi@ThePug2026"] if vt})
    if any(secrets.compare_digest(pin_clean, vt) for vt in valid_admin_tokens):
        return {
            "success": True,
            "token": pin_clean,
            "author": {
                "id": "admin",
                "name": "Administrador Hipha",
                "role": "Director Editorial",
                "avatar": "/projects/EpicentroNatura/Assets/Epizentro2.svg"
            }
        }
    for ed_id, ed_data in CULTURA_EDITORS.items():
        if secrets.compare_digest(pin_clean, ed_data["pin"]):
            return {
                "success": True,
                "token": pin_clean,
                "author": ed_data
            }
    raise HTTPException(status_code=401, detail="Clave de redactor incorrecta")


def _normalize_cultura_content_html(html: Optional[str]) -> str:
    """Garantiza que ningún **negrita** residual ni comilla angular quede sin formatear en artículos."""
    if not html:
        return ""
    out = re.sub(r'\*\*(.+?)\*\*', lambda m: f'<strong class="font-bold text-slate-900">{m.group(1).strip()}</strong>', html)
    out = out.replace("«", '"').replace("»", '"')
    return out


def article_to_dict(article: EpicentroArticle) -> dict:
    """Serializa un modelo EpicentroArticle a un diccionario compatible con JSON."""
    if not article:
        return {}
    gallery = []
    if article.gallery_images:
        try:
            gallery = json.loads(article.gallery_images)
        except Exception:
            gallery = []
    return {
        "id": article.id,
        "slug": get_clean_article_slug(article),
        "title": article.title,
        "summary": article.summary,
        "content_html": _normalize_cultura_content_html(article.content_html),
        "cover_image_url": article.cover_image_url,
        "gallery_images": gallery,
        "category": article.category,
        "author_name": "Cultura Natura" if (article.author_name or "").strip() in ("", "Editorial Cultura Natura", "Equipo Editorial Cultura Natura") else article.author_name,
        "author_role": "F. Delgadillo - Editor Epizentro" if (article.author_role or "").strip() in ("", "Cronista Comunitario · Epizentro") else article.author_role,
        "author_avatar": article.author_avatar,
        "author_id": article.author_id,
        "status": article.status,
        "views_count": article.views_count or 0,
        "published_at": article.published_at.isoformat() if article.published_at else None,
        "created_at": article.created_at.isoformat() if article.created_at else None,
        "updated_at": article.updated_at.isoformat() if article.updated_at else None,
    }


@router.get("/cultura/articles")
def list_cultura_articles(
    response: Response,
    category: Optional[str] = None,
    limit: int = Query(20, ge=1, le=100),
    offset: int = Query(0, ge=0),
    status_filter: Optional[str] = "published",
    db: Session = Depends(get_db)
):
    """Lista las crónicas públicas activas desde Snapshot Blob (0 Neon) o fallback a BD."""
    if status_filter == "published":
        apply_public_cache_headers(response, tags=["epizentro-cultura"])
        if is_blob_configured():
            snap = fetch_json_snapshot_from_blob(SNAPSHOT_CULTURA_ARTICLES_PATH)
            if isinstance(snap, list):
                filtered = snap
                if category and category != "all":
                    filtered = [a for a in filtered if a.get("category") == category]
                response.headers["X-Epizentro-Source"] = "blob-snapshot"
                return filtered[offset : offset + limit]
    else:
        response.headers["Cache-Control"] = "no-cache, no-store, must-revalidate"
        response.headers["Pragma"] = "no-cache"
        response.headers["Expires"] = "0"
    ensure_epicentro_schema(db)
    query = db.query(EpicentroArticle)
    if status_filter and status_filter != "all":
        query = query.filter(EpicentroArticle.status == status_filter)
    if category and category != "all":
        query = query.filter(EpicentroArticle.category == category)
    query = query.order_by(EpicentroArticle.published_at.desc())
    articles = query.offset(offset).limit(limit).all()
    out = [article_to_dict(a) for a in articles]
    response.headers["X-Epizentro-Source"] = "neon-db"
    if status_filter == "published" and not category and offset == 0 and is_blob_configured():
        publish_cultura_articles_snapshot(db)
    return out


@router.get("/cultura/articles/{slug}")
def get_cultura_article(slug: str, response: Response, db: Session = Depends(get_db)):
    """Obtiene el JSON de una crónica desde Snapshot Blob (0 Neon) o fallback a BD."""
    if is_blob_configured():
        snap = fetch_json_snapshot_from_blob(SNAPSHOT_CULTURA_ARTICLES_PATH)
        if isinstance(snap, list):
            for item in snap:
                if item.get("slug") == slug or item.get("id") == slug:
                    apply_public_cache_headers(
                        response,
                        tags=["epizentro-cultura", f"epizentro-article-{slug}", f"epizentro-article-{item.get('slug', slug)}"],
                    )
                    response.headers["X-Epizentro-Source"] = "blob-snapshot"
                    return item

    ensure_epicentro_schema(db)
    article = resolve_cultura_article(slug, db)
    if not article:
        raise HTTPException(status_code=404, detail="Crónica no encontrada")
    apply_public_cache_headers(
        response,
        tags=["epizentro-cultura", f"epizentro-article-{slug}", f"epizentro-article-{article.slug}"],
    )
    response.headers["X-Epizentro-Source"] = "neon-db"
    return article_to_dict(article)


@router.post("/cultura/articles")
def create_cultura_article(
    payload: CulturaArticlePayload,
    editor: dict = Depends(verify_cultura_editor),
    db: Session = Depends(get_db)
):
    """Crea y publica una nueva crónica cultural con slug inmutable."""
    ensure_epicentro_schema(db)
    slug = generate_article_slug(payload.title, db)
    
    author_default_name = "Cultura Natura"
    author_default_role = "F. Delgadillo - Editor Epizentro"
    author_default_avatar = "/projects/EpicentroNatura/Assets/Epizentro2.svg"
    
    new_article = EpicentroArticle(
        id=str(uuid.uuid4()),
        slug=slug,
        title=payload.title.strip(),
        summary=payload.summary.strip(),
        content_html=_normalize_cultura_content_html(payload.content_html),
        cover_image_url=payload.cover_image_url.strip(),
        gallery_images=json.dumps(payload.gallery_images) if payload.gallery_images else None,
        category=payload.category or "cronica",
        author_name=author_default_name,
        author_role=author_default_role,
        author_avatar=payload.author_avatar.strip() if payload.author_avatar else author_default_avatar,
        author_id=editor["id"],
        status=payload.status or "published",
        published_at=datetime.now(timezone.utc)
    )
    db.add(new_article)
    db.commit()
    db.refresh(new_article)
    _sync_cultura_snapshot_and_purge(db, slug=new_article.slug, article_id=new_article.id)
    return article_to_dict(new_article)


@router.put("/cultura/articles/{article_id}")
def update_cultura_article(
    article_id: str,
    payload: CulturaArticlePayload,
    editor: dict = Depends(verify_cultura_editor),
    db: Session = Depends(get_db)
):
    """Actualiza una crónica preservando su slug inmutable original."""
    ensure_epicentro_schema(db)
    article = db.query(EpicentroArticle).filter(EpicentroArticle.id == article_id).first()
    if not article:
        raise HTTPException(status_code=404, detail="Crónica no encontrada")
    
    old_slug = article.slug
    article.title = payload.title.strip()
    article.slug = generate_article_slug(article.title, db, exclude_id=article.id)
    article.summary = payload.summary.strip()
    article.content_html = _normalize_cultura_content_html(payload.content_html)
    article.cover_image_url = payload.cover_image_url.strip()
    article.category = payload.category or article.category
    article.author_name = "Cultura Natura"
    article.author_role = "F. Delgadillo - Editor Epizentro"
    if not article.author_avatar:
        article.author_avatar = "/projects/EpicentroNatura/Assets/Epizentro2.svg"
    if payload.status:
        article.status = payload.status
    if payload.gallery_images is not None:
        article.gallery_images = json.dumps(payload.gallery_images)
        
    db.commit()
    db.refresh(article)
    _sync_cultura_snapshot_and_purge(db, slug=article.slug, article_id=article.id, old_slug=old_slug)
    return article_to_dict(article)


@router.delete("/cultura/articles/{article_id}")
def delete_cultura_article(
    article_id: str,
    editor: dict = Depends(verify_cultura_editor),
    db: Session = Depends(get_db)
):
    """Archiva una crónica."""
    ensure_epicentro_schema(db)
    article = db.query(EpicentroArticle).filter(EpicentroArticle.id == article_id).first()
    if not article:
        raise HTTPException(status_code=404, detail="Crónica no encontrada")
    article.status = "archived"
    db.commit()
    _sync_cultura_snapshot_and_purge(db, slug=article.slug, article_id=article.id)
    return {"success": True, "message": "Crónica archivada correctamente."}


@router.post("/cultura/upload-image")
def upload_cultura_image(
    payload: CulturaUploadImagePayload,
    editor: dict = Depends(verify_cultura_editor),
    db: Session = Depends(get_db)
):
    """Sube una fotografía optimizada a Vercel Blob CDN (o fallback a BD si Blob no está configurado)."""
    data = payload.image_base64.strip()
    if not data:
        raise HTTPException(status_code=400, detail="Imagen requerida")

    media_id = str(uuid.uuid4())

    # Prioridad 1: Vercel Blob CDN (0 bytes en Neon PostgreSQL)
    if is_blob_configured():
        if data.startswith("data:image/"):
            blob_url, changed = offload_data_uri_to_blob(
                data, folder="epizentro/cultura", name_prefix=media_id
            )
        else:
            import base64 as _b64
            try:
                raw_bytes = _b64.b64decode(data)
                blob_url = upload_bytes_to_vercel_blob(
                    data=raw_bytes,
                    pathname=f"epizentro/cultura/{media_id}.webp",
                    content_type="image/webp",
                    add_random_suffix=False,
                )
                changed = bool(blob_url)
            except Exception:
                blob_url, changed = None, False
        if changed and blob_url:
            return {"success": True, "url": blob_url, "id": media_id, "storage": "vercel_blob"}

    # Fallback local / sin BLOB_READ_WRITE_TOKEN
    ensure_epicentro_schema(db)
    media = EpicentroMedia(
        id=media_id,
        filename=payload.filename or "cronica_foto.webp",
        content_type="image/webp",
        data_base64=data
    )
    db.add(media)
    db.commit()
    
    url = f"/api/epicentro/cultura/media/{media_id}.webp"
    return {"success": True, "url": url, "id": media_id, "storage": "database"}


@router.get("/cultura/media/{media_file}")
def serve_cultura_media(media_file: str, db: Session = Depends(get_db)):
    """Sirve la imagen WebP (o redirige 301 a Vercel Blob CDN si ya fue migrada)."""
    ensure_epicentro_schema(db)
    media_id = media_file.replace(".webp", "").replace(".jpg", "").replace(".png", "")
    media = db.query(EpicentroMedia).filter(EpicentroMedia.id == media_id).first()
    if not media:
        raise HTTPException(status_code=404, detail="Imagen no encontrada")

    raw_b64 = (media.data_base64 or "").strip()
    if raw_b64.startswith("http://") or raw_b64.startswith("https://"):
        return RedirectResponse(
            url=raw_b64,
            status_code=301,
            headers={
                "Cache-Control": "public, max-age=31536000, immutable",
                "Access-Control-Allow-Origin": "*",
            },
        )
    
    import base64
    if "," in raw_b64:
        raw_b64 = raw_b64.split(",", 1)[1]
    
    try:
        binary_data = base64.b64decode(raw_b64)
    except Exception:
        raise HTTPException(status_code=500, detail="Error decodificando imagen")
        
    return Response(
        content=binary_data,
        media_type=media.content_type or "image/webp",
        headers={
            "Cache-Control": "public, max-age=31536000, immutable",
            "Access-Control-Allow-Origin": "*"
        }
    )


def render_article_html(html_template: str, article: EpicentroArticle, cover_absolute: str, canonical_url: str) -> str:
    """Inyecta de forma segura metadatos OpenGraph, Schema.org y contenido en el HTML de la publicación."""
    import html as html_lib
    
    title_escaped = html_lib.escape(article.title or "")
    summary_escaped = html_lib.escape(article.summary or "")
    raw_author_name = (article.author_name or "").strip()
    raw_author_role = (article.author_role or "").strip()
    resolved_author_name = "Cultura Natura" if raw_author_name in ("", "Editorial Cultura Natura", "Equipo Editorial Cultura Natura") else raw_author_name
    resolved_author_role = "F. Delgadillo - Editor Epizentro" if raw_author_role in ("", "Cronista Comunitario · Epizentro") else raw_author_role
    author_name_escaped = html_lib.escape(resolved_author_name)
    author_role_escaped = html_lib.escape(resolved_author_role)
    category = (article.category or "cronica").lower()
    category_upper = "PUBLICACIÓN" if category in ("cronica", "publicacion") else category.upper()
    category_title = "Publicación" if category in ("cronica", "publicacion") else category.capitalize()
    
    pub_date_str = "Reciente"
    iso_date = "2026-11-13"
    if article.published_at:
        try:
            iso_date = article.published_at.isoformat()
            meses = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"]
            d = article.published_at
            pub_date_str = f"{d.day} de {meses[d.month - 1]}, {d.year}"
        except Exception:
            pub_date_str = str(article.published_at)[:10]

    avatar_html = ""
    if article.author_avatar:
        avatar_html = f'<img src="{html_lib.escape(article.author_avatar)}" alt="{author_name_escaped}" class="w-full h-full object-cover">'
    else:
        avatar_html = '<i data-lucide="user" class="w-5 h-5 text-slate-300"></i>'

    res = html_template
    # Title & Description
    res = re.sub(r'<title id="meta-page-title">.*?</title>', f'<title id="meta-page-title">{title_escaped} · Cultura Natura · Epizentro</title>', res, flags=re.DOTALL)
    res = re.sub(r'<meta id="meta-page-desc" name="description" content=".*?">', f'<meta id="meta-page-desc" name="description" content="{summary_escaped}">', res)
    res = re.sub(r'<link id="canonical-link" rel="canonical" href=".*?">', f'<link id="canonical-link" rel="canonical" href="{canonical_url}">', res)
    
    # Open Graph
    res = re.sub(r'<meta id="og-title" property="og:title" content=".*?">', f'<meta id="og-title" property="og:title" content="{title_escaped}">', res)
    res = re.sub(r'<meta id="og-desc" property="og:description" content=".*?">', f'<meta id="og-desc" property="og:description" content="{summary_escaped}">', res)
    res = re.sub(r'<meta id="og-img" property="og:image" content=".*?">', f'<meta id="og-img" property="og:image" content="{cover_absolute}">', res)
    res = re.sub(r'<meta id="og-url" property="og:url" content=".*?">', f'<meta id="og-url" property="og:url" content="{canonical_url}">', res)

    # Twitter
    res = re.sub(r'<meta id="tw-title" name="twitter:title" content=".*?">', f'<meta id="tw-title" name="twitter:title" content="{title_escaped}">', res)
    res = re.sub(r'<meta id="tw-desc" name="twitter:description" content=".*?">', f'<meta id="tw-desc" name="twitter:description" content="{summary_escaped}">', res)
    res = re.sub(r'<meta id="tw-img" name="twitter:image" content=".*?">', f'<meta id="tw-img" name="twitter:image" content="{cover_absolute}">', res)

    json_title = (article.title or "").replace('"', '\\"')
    json_summary = (article.summary or "").replace('"', '\\"')
    json_author = resolved_author_name.replace('"', '\\"')

    # JSON-LD Schema.org
    schema_script = f'''<script type="application/ld+json" id="article-jsonld">
  {{
    "@context": "https://schema.org",
    "@type": "NewsArticle",
    "headline": "{json_title}",
    "description": "{json_summary}",
    "image": ["{cover_absolute}"],
    "datePublished": "{iso_date}",
    "author": [{{
      "@type": "Person",
      "name": "{json_author}"
    }}],
    "publisher": {{
      "@type": "Organization",
      "name": "Epicentro Natura",
      "logo": {{
        "@type": "ImageObject",
        "url": "https://www.epizentro.com/projects/EpicentroNatura/Assets/Epizentro2.svg"
      }}
    }}
  }}
  </script>'''
    res = re.sub(r'<script type="application/ld\+json" id="article-jsonld">.*?</script>', schema_script, res, flags=re.DOTALL)

    # Body elements
    res = re.sub(r'<span id="breadcrumb-category".*?>.*?</span>', f'<span id="breadcrumb-category" class="font-semibold text-slate-700">{category_title}</span>', res, flags=re.DOTALL)
    res = re.sub(r'<span id="art-category-text".*?>.*?</span>', f'<span id="art-category-text">{category_upper}</span>', res, flags=re.DOTALL)
    res = re.sub(r'<span id="art-date-text".*?>.*?</span>', f'<span id="art-date-text">{pub_date_str}</span>', res, flags=re.DOTALL)
    res = re.sub(r'<h1 id="art-title".*?>.*?</h1>', f'<h1 id="art-title" class="text-2xl sm:text-4xl lg:text-5xl font-black text-slate-950 tracking-tight leading-tight">{title_escaped}</h1>', res, flags=re.DOTALL)
    res = re.sub(r'<p id="art-summary".*?>.*?</p>', f'<p id="art-summary" class="text-sm sm:text-lg text-slate-700 leading-relaxed font-medium border-l-4 border-indigo-600 pl-4 py-1.5 bg-indigo-50/40 rounded-r-xl">{summary_escaped}</p>', res, flags=re.DOTALL)
    res = re.sub(r'<div id="art-author-avatar-box".*?>.*?</div>', f'<div id="art-author-avatar-box" class="w-11 h-11 rounded-full bg-slate-900 text-white flex items-center justify-center font-bold text-sm overflow-hidden shrink-0 border border-slate-200">{avatar_html}</div>', res, flags=re.DOTALL)
    res = re.sub(r'<div id="art-author-name".*?>.*?</div>', f'<div id="art-author-name" class="text-sm font-extrabold text-slate-900">{author_name_escaped}</div>', res, flags=re.DOTALL)
    res = re.sub(r'<div id="art-author-role".*?>.*?</div>', f'<div id="art-author-role" class="text-xs text-slate-500 font-medium">{author_role_escaped}</div>', res, flags=re.DOTALL)
    
    # Cover
    res = re.sub(r'<img id="art-cover-img".*?>', f'<img id="art-cover-img" src="{cover_absolute}" alt="{title_escaped}" class="w-full h-full object-cover transition-transform duration-700 hover:scale-102" loading="eager">', res)

    # Body HTML
    content = article.content_html or ""
    res = re.sub(r'<div id="art-body".*?>.*?</div>', f'<div id="art-body" class="prose prose-slate max-w-none text-slate-800 text-sm sm:text-base leading-relaxed space-y-4 pt-2">{content}</div>', res, flags=re.DOTALL)

    return res


@router.api_route("/cultura/render/{slug}", methods=["GET", "HEAD"], response_class=HTMLResponse)
def render_cultura_article(slug: str, request: Request, db: Session = Depends(get_db)):
    """Micro-render SSR que inyecta los OpenGraph meta tags exactos para que WhatsApp muestre la tarjeta panorámica en chats."""
    ensure_epicentro_schema(db)
    article = resolve_cultura_article(slug, db)
    
    template_candidates = [
        os.path.join(os.path.dirname(__file__), "..", "..", "templates", "articulo.html"),
        os.path.join(os.getcwd(), "app", "templates", "articulo.html"),
        os.path.join(os.getcwd(), "projects", "EpicentroNatura", "articulo.html"),
        os.path.join("app", "templates", "articulo.html"),
        os.path.join("projects", "EpicentroNatura", "articulo.html"),
    ]
    html_raw = None
    for cand in template_candidates:
        if cand and os.path.exists(cand):
            try:
                with open(cand, "r", encoding="utf-8") as f:
                    html_raw = f.read()
                if html_raw:
                    break
            except Exception:
                continue

    if not html_raw:
        # Fallback en caso extremo de filesystem inaccesible en serverless
        html_raw = """<!DOCTYPE html><html lang="es"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0">
<title id="meta-page-title">Publicaciones de Cultura Natura · Epizentro</title>
<meta id="meta-page-desc" name="description" content="Publicaciones y vida comunitaria en Epizentro Natura">
<meta name="robots" content="index, follow">
<link id="canonical-link" rel="canonical" href="https://www.epizentro.com/natura/cultura-natura#vida-en-comunidad">
<meta property="og:type" content="article">
<meta id="og-title" property="og:title" content="Publicaciones de Cultura Natura">
<meta id="og-desc" property="og:description" content="Vida comunitaria en Natura">
<meta id="og-img" property="og:image" content="https://www.epizentro.com/projects/EpicentroNatura/Assets/Epizentro2.svg">
<meta id="og-url" property="og:url" content="https://www.epizentro.com/natura/cultura-natura#vida-en-comunidad">
<meta name="twitter:card" content="summary_large_image">
<meta id="tw-title" name="twitter:title" content="Publicaciones de Cultura Natura">
<meta id="tw-desc" name="twitter:description" content="Vida cultural en Natura">
<meta id="tw-img" name="twitter:image" content="https://www.epizentro.com/projects/EpicentroNatura/Assets/Epizentro2.svg">
<script src="https://cdn.tailwindcss.com?plugins=typography"></script>
<script type="application/ld+json" id="article-jsonld">{}</script>
</head>
<body class="bg-slate-900 text-white min-h-screen p-6 font-sans">
<div class="max-w-3xl mx-auto space-y-6">
<a href="/natura/cultura-natura#vida-en-comunidad" class="text-indigo-400 font-bold text-xs inline-block">&larr; Volver a Cultura Natura</a>
<span id="breadcrumb-category" class="hidden">Publicación</span>
<span id="art-category-text" class="text-xs uppercase tracking-widest text-indigo-400 font-bold">PUBLICACIÓN</span>
<span id="art-date-text" class="text-xs text-slate-400">Reciente</span>
<h1 id="art-title" class="text-3xl sm:text-5xl font-black text-white">Cargando...</h1>
<p id="art-summary" class="text-slate-300 text-lg border-l-4 border-indigo-600 pl-4"></p>
<div id="art-author-avatar-box" class="w-10 h-10 rounded-full bg-slate-800"></div>
<div id="art-author-name" class="font-bold text-sm">Cultura Natura</div>
<div id="art-author-role" class="text-xs text-slate-400">F. Delgadillo - Editor Epizentro</div>
<img id="art-cover-img" src="" alt="Portada" class="w-full rounded-2xl aspect-video object-cover">
<div id="art-body" class="prose prose-invert max-w-none text-slate-200"></div>
</div></body></html>"""

    if not article:
        not_found_html = """<!DOCTYPE html>
<html lang="es"><head><meta charset="utf-8"><title>Publicación no encontrada · Cultura Natura</title>
<script src="https://cdn.tailwindcss.com"></script></head>
<body class="bg-slate-950 text-white min-h-screen flex items-center justify-center p-4">
<div class="text-center max-w-md space-y-4">
<h1 class="text-3xl font-black">Publicación no encontrada</h1>
<p class="text-sm text-slate-400">Esta publicación no existe o fue retirada por el equipo editorial.</p>
<a href="/natura/cultura-natura#vida-en-comunidad" class="inline-block px-5 py-2.5 rounded-xl bg-indigo-600 text-white font-bold text-xs">Volver a Cultura Natura</a>
</div></body></html>"""
        return HTMLResponse(content=not_found_html, status_code=404)

    cover = article.cover_image_url or ""
    if cover.startswith("/"):
        cover = f"https://www.epizentro.com{cover}"
    elif not cover.startswith("http"):
        cover = f"https://www.epizentro.com/{cover}"

    clean_slug = get_clean_article_slug(article)
    if request and request.url.path != f"/natura/cultura/{clean_slug}" and not request.url.path.startswith("/api/"):
        return RedirectResponse(url=f"/natura/cultura/{clean_slug}", status_code=301)

    canonical_url = f"https://www.epizentro.com/natura/cultura/{clean_slug}"

    rendered = render_article_html(html_raw, article, cover, canonical_url)

    cache_headers = build_public_cache_headers(
        tags=["epizentro-cultura", f"epizentro-article-{slug}", f"epizentro-article-{clean_slug}"],
    )
    cache_headers["Access-Control-Allow-Origin"] = "*"

    return HTMLResponse(
        content=rendered,
        headers=cache_headers,
    )


def _serialize_business_public_ssr(
    reg: EpicentroRegistration,
    cover_override=_UNSET,
    photos_override=_UNSET,
    microsite_override=_UNSET,
) -> dict:
    """Serializa el comercio en el formato exacto de BusinessPublicOut para hidratación SSR sin FOUC."""
    SUBSCRIPTION_SYSTEM_CODES = ("mercadopago_subscription", "mercadopago", "kam_direct", "courtesy_hipha", "free_basic")
    raw_microsite = reg.microsite_data if microsite_override is _UNSET else microsite_override
    raw_photos = reg.photos if photos_override is _UNSET else photos_override
    raw_cover = reg.cover_photo if cover_override is _UNSET else cover_override

    pm = reg.payment_method
    customer_pm = None
    if raw_microsite:
        try:
            md = json.loads(raw_microsite) if isinstance(raw_microsite, str) else raw_microsite
            if isinstance(md, dict) and md.get("payment_methods"):
                customer_pm = md["payment_methods"]
        except Exception:
            pass
    if customer_pm:
        pm = customer_pm
    elif pm and str(pm).strip().lower() in SUBSCRIPTION_SYSTEM_CODES:
        pm = None

    return {
        "id": reg.id,
        "business_name": reg.business_name,
        "slug": reg.slug,
        "category_slug": reg.category_slug,
        "category_label": reg.category_label,
        "subcategory_slug": reg.subcategory_slug,
        "subcategory_label": reg.subcategory_label,
        "coto_address": reg.coto_address,
        "business_type": reg.business_type or "local-establecido",
        "space_label": reg.space_label,
        "phone": reg.phone,
        "whatsapp": reg.whatsapp,
        "preferred_contact_methods": reg.preferred_contact_methods,
        "schedule": reg.schedule,
        "delivery_available": bool(reg.delivery_available),
        "coto_only_delivery": bool(reg.coto_only_delivery),
        "pickup_available": True if reg.pickup_available is None else bool(reg.pickup_available),
        "delivery_badge": reg.delivery_badge,
        "pickup_badge": reg.pickup_badge,
        "website": reg.website,
        "description": reg.description,
        "photos": raw_photos,
        "cover_photo": raw_cover,
        "microsite_data": raw_microsite,
        "payment_method": pm,
        "coverage_zone": reg.coverage_zone,
        "payment_status": reg.payment_status or "free_basic",
        "payment_amount": float(reg.payment_amount or 0.0),
        "is_verified_badge": bool(reg.is_verified_badge),
        "status": reg.status or "active",
    }


def render_escaparate_html(
    html_template: str,
    reg: EpicentroRegistration,
    cover_img: str,
    cover_og: str,
    canonical_url: str,
    ssr_payload: Optional[dict] = None,
) -> str:
    """
    Inyecta dinámicamente metadatos OpenGraph panorámicos, Twitter Cards, Schema.org
    y títulos personalizados en el HTML de la Página Escaparate Individual para que al compartir
    el link en WhatsApp, Facebook, iMessage o Twitter luzca TOP con tarjeta panorámica y foto de portada.
    """
    import html as html_lib
    import urllib.parse

    bname = (reg.business_name or "Comercio Vecino").strip()
    bname_escaped = html_lib.escape(bname)

    # Giro o Subcategoría limpia
    cat_label = reg.subcategory_label or reg.category_label or "Comercio & Catálogo"
    page_title = f"{bname} · {cat_label} | Epizentro Natura"
    title_escaped = html_lib.escape(page_title)

    # Redacción persuasiva y limpia para la vista previa de WhatsApp
    raw_desc = (reg.description or "").strip()
    coto = (reg.coto_address or "Natura Bosque Residencial").strip()
    if not raw_desc:
        raw_desc = f"Conoce la oferta oficial y productos de {bname} en {coto}."

    clean_desc = re.sub(r'\s+', ' ', raw_desc)
    if len(clean_desc) > 135:
        clean_desc = clean_desc[:132].rsplit(' ', 1)[0] + '...'

    share_desc = f"{clean_desc} 📍 {coto}. Catálogo, horarios y WhatsApp directo."
    desc_escaped = html_lib.escape(share_desc)

    res = html_template

    # 1. Title y Meta Description estándar
    res = re.sub(r'<title id="page-title">.*?</title>', f'<title id="page-title">{title_escaped}</title>', res, flags=re.DOTALL)
    res = re.sub(r'<meta id="page-meta-desc" name="description" content=".*?">', f'<meta id="page-meta-desc" name="description" content="{desc_escaped}">', res)

    # 2. Canonical Link
    if '<link id="canonical-link"' in res:
        res = re.sub(r'<link id="canonical-link" rel="canonical" href=".*?">', f'<link id="canonical-link" rel="canonical" href="{canonical_url}">', res)
    else:
        res = res.replace('</head>', f'  <link id="canonical-link" rel="canonical" href="{canonical_url}">\n</head>')

    # 3. OpenGraph y Twitter Cards
    og_meta_tags = f'''  <!-- Metadatos Open Graph / WhatsApp / Facebook Dinámicos -->
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="Epizentro Natura">
  <meta id="og-title" property="og:title" content="{title_escaped}">
  <meta id="og-desc" property="og:description" content="{desc_escaped}">
  <meta id="og-img" property="og:image" content="{cover_og}">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta property="og:image:alt" content="{bname_escaped} en Epizentro Natura">
  <meta id="og-url" property="og:url" content="{canonical_url}">

  <!-- Twitter / X Cards -->
  <meta name="twitter:card" content="summary_large_image">
  <meta id="tw-title" name="twitter:title" content="{title_escaped}">
  <meta id="tw-desc" name="twitter:description" content="{desc_escaped}">
  <meta id="tw-img" name="twitter:image" content="{cover_og}">'''

    if '<meta id="og-title"' in res:
        res = re.sub(r'<meta id="og-title".*?>', f'<meta id="og-title" property="og:title" content="{title_escaped}">', res)
        res = re.sub(r'<meta id="og-desc".*?>', f'<meta id="og-desc" property="og:description" content="{desc_escaped}">', res)
        res = re.sub(
            r'<meta id="og-img".*?>',
            f'<meta id="og-img" property="og:image" content="{cover_og}">\n  <meta property="og:image:secure_url" content="{cover_og}">',
            res
        )
        res = re.sub(r'<meta id="og-url".*?>', f'<meta id="og-url" property="og:url" content="{canonical_url}">', res)
        res = re.sub(r'<meta id="tw-title".*?>', f'<meta id="tw-title" name="twitter:title" content="{title_escaped}">', res)
        res = re.sub(r'<meta id="tw-desc".*?>', f'<meta id="tw-desc" name="twitter:description" content="{desc_escaped}">', res)
        res = re.sub(r'<meta id="tw-img".*?>', f'<meta id="tw-img" name="twitter:image" content="{cover_og}">', res)
    else:
        res = res.replace('</head>', f'{og_meta_tags}\n</head>')

    # 4. Schema.org JSON-LD LocalBusiness
    schema_bname = bname.replace('"', '\\"')
    schema_desc = clean_desc.replace('"', '\\"')
    schema_coto = coto.replace('"', '\\"')
    schema_phone = (reg.whatsapp or reg.phone or "").replace('"', '\\"')
    schema_block = f'''  <script type="application/ld+json" id="business-jsonld">
  {{
    "@context": "https://schema.org",
    "@type": "LocalBusiness",
    "name": "{schema_bname}",
    "description": "{schema_desc}",
    "image": ["{cover_og}"],
    "telephone": "{schema_phone}",
    "address": {{
      "@type": "PostalAddress",
      "streetAddress": "{schema_coto}",
      "addressLocality": "Zapopan",
      "addressRegion": "Jalisco",
      "addressCountry": "MX"
    }},
    "url": "{canonical_url}"
  }}
  </script>'''
    res = res.replace('</head>', f'{schema_block}\n</head>')

    # 5. Pre-hidratación del DOM para Cero FOUC (visualización inmediata en navegador)
    full_desc_escaped = html_lib.escape(re.sub(r'\s+', ' ', raw_desc))
    res = re.sub(
        r'<h1 id="hero-title".*?>.*?</h1>',
        f'<h1 id="hero-title" class="text-3xl sm:text-4xl lg:text-5xl font-black text-white tracking-tight leading-tight font-brand-title min-h-[1.2em]">{bname_escaped}</h1>',
        res,
        flags=re.DOTALL
    )
    res = re.sub(
        r'<p id="hero-business-description".*?>.*?</p>',
        f'<p id="hero-business-description" class="text-sm sm:text-base text-slate-300 leading-relaxed max-w-4xl min-h-[2.5em]">{full_desc_escaped}</p>',
        res,
        flags=re.DOTALL
    )
    res = re.sub(
        r'<img id="hero-showcase-img".*?>',
        f'<img id="hero-showcase-img" src="{cover_img}" alt="{bname_escaped}" class="w-full h-full object-cover group-hover:scale-105 transition-all duration-700 ease-out" loading="eager" onerror="this.style.display=\'none\'">',
        res
    )

    # 6. Pre-hidratación del botón de WhatsApp (Cero retardo al dar tap)
    clean_wa = re.sub(r'\D', '', reg.whatsapp or '3336762545')
    wa_msg = f"Hola {bname}, vi su página en Epizentro Natura y me gustaría solicitar información / hacer un pedido."
    wa_href = f"https://wa.me/52{clean_wa}?text={urllib.parse.quote(wa_msg)}"
    res = re.sub(
        r'<a id="hero-whatsapp-btn" href=".*?"',
        f'<a id="hero-whatsapp-btn" href="{wa_href}"',
        res
    )

    # 7. Inyección SSR completa del payload JSON liviano del comercio (0ms, 0 repintados, 0 FOUC)
    if ssr_payload is None:
        ssr_payload = _build_lightweight_public_business(reg, include_products=True)
    ssr_json = (
        json.dumps(ssr_payload, ensure_ascii=False)
        .replace("</", "<\\/")
        .replace("\u2028", "\\u2028")
        .replace("\u2029", "\\u2029")
    )
    ssr_script = f'<script id="ssr-business-data">window.__SSR_BUSINESS_DATA__ = {ssr_json};</script>'
    if '<!-- SSR_BUSINESS_DATA -->' in res:
        res = res.replace('<!-- SSR_BUSINESS_DATA -->', ssr_script, 1)
    else:
        res = res.replace('</head>', f'  {ssr_script}\n</head>', 1)

    return res


def _resolve_business_cover_raw(reg: EpicentroRegistration) -> str:
    """Resuelve la portada real prioritaria del comercio (cover_photo -> microsite_data -> photos[0] -> curada)."""
    cover = (reg.cover_photo or "").strip()
    if not cover and reg.microsite_data:
        try:
            mdata = json.loads(reg.microsite_data) if isinstance(reg.microsite_data, str) else reg.microsite_data
            if isinstance(mdata, dict):
                cover = (mdata.get("cover_photo") or "").strip()
        except Exception:
            pass
    if not cover and reg.photos:
        try:
            photos_list = json.loads(reg.photos) if isinstance(reg.photos, str) else reg.photos
            if isinstance(photos_list, list) and len(photos_list) > 0 and photos_list[0]:
                cover = str(photos_list[0]).strip()
        except Exception:
            pass
    if not cover:
        cover = CURATED_COVERS_BY_CATEGORY.get(reg.category_slug, DEFAULT_CURATED_COVER)
    return cover


def _normalize_public_asset_url(raw_url: str) -> str:
    """Normaliza rutas relativas (Assets/...) a URLs absolutas válidas bajo epizentro.com."""
    u = (raw_url or "").strip()
    if not u:
        return DEFAULT_CURATED_COVER
    if u.startswith("http://") or u.startswith("https://"):
        return u
    if u.startswith("/"):
        return f"https://www.epizentro.com{u}"
    if u.lower().startswith("assets/"):
        return f"https://www.epizentro.com/natura/{u}"
    return f"https://www.epizentro.com/{u}"


@router.api_route("/og-image/{slug}", methods=["GET", "HEAD"])
def get_business_og_image(slug: str, db: Session = Depends(get_db)):
    """
    Sirve la portada real de cada comercio como imagen HTTP binaria optimizada para Open Graph
    (WhatsApp, Facebook, iMessage, X/Twitter). Convierte portadas data:image/*;base64 a JPEG
    universal (<1200px) para garantizar compatibilidad total en todos los clientes de mensajería.
    """
    import base64
    import io
    from fastapi.responses import Response

    ensure_epicentro_schema(db)

    slug_clean = (slug or "").strip().replace(".html", "").lower()
    alias_map = {
        "chile-chillon": "reg-chile-chillon",
        "chilechillon": "reg-chile-chillon",
        "elchilechillon": "reg-chile-chillon",
        "botica-silvestre": "reg-botica-silvestre",
        "boticasilvestre": "reg-botica-silvestre",
        "jessica-mendoza": "18315325-717f-4072-86b0-cab5300e0d3f",
        "jessicamendoza": "18315325-717f-4072-86b0-cab5300e0d3f",
        "amdi": "ac02b6c2-624e-407f-bcfc-7d736dbcbd83",
        "amdi-interior": "ac02b6c2-624e-407f-bcfc-7d736dbcbd83",
        "amdi-diseno-interior": "ac02b6c2-624e-407f-bcfc-7d736dbcbd83",
    }
    lookup_id = alias_map.get(slug_clean, slug_clean)

    def _fetch_cover_row(cond):
        # Proyección quirúrgica: jamás descargar todo microsite_data (catálogo de productos) para una portada OG
        if _is_postgres_session(db):
            md_cover_expr = text(
                "CASE WHEN (cover_photo IS NULL OR btrim(cover_photo) = '') "
                "AND microsite_data IS NOT NULL AND left(btrim(microsite_data), 1) = '{' "
                "THEN microsite_data::jsonb ->> 'cover_photo' ELSE NULL END"
            )
            photos_cond_expr = text(
                "CASE WHEN (cover_photo IS NULL OR btrim(cover_photo) = '') THEN photos ELSE NULL END"
            )
            return db.query(
                EpicentroRegistration.category_slug,
                EpicentroRegistration.cover_photo,
                md_cover_expr,
                photos_cond_expr,
            ).filter(cond).first()
        return db.query(
            EpicentroRegistration.category_slug,
            EpicentroRegistration.cover_photo,
            EpicentroRegistration.microsite_data,
            EpicentroRegistration.photos,
        ).filter(cond).first()

    row_og = _fetch_cover_row(
        (EpicentroRegistration.id == lookup_id) |
        (func.lower(EpicentroRegistration.slug) == slug_clean) |
        (func.lower(EpicentroRegistration.slug) == lookup_id.lower()) |
        (func.lower(EpicentroRegistration.business_name) == slug_clean)
    )

    if not row_og and slug_clean:
        # Búsqueda tolerante para comercios fundadores por nombre parcial si su ID difiere entre entornos
        if "chillon" in slug_clean or "chile" in slug_clean:
            row_og = _fetch_cover_row(EpicentroRegistration.business_name.ilike("%chill%"))
        elif "botica" in slug_clean:
            row_og = _fetch_cover_row(EpicentroRegistration.business_name.ilike("%botica%"))
        elif "amdi" in slug_clean:
            row_og = _fetch_cover_row(EpicentroRegistration.business_name.ilike("%amdi%"))

    if not row_og:
        return RedirectResponse(url=DEFAULT_CURATED_COVER, status_code=302)

    cat_slug, cov_raw, md_or_cov, photos_raw = row_og
    cover = (cov_raw or "").strip()
    if not cover and md_or_cov:
        if _is_postgres_session(db):
            cover = str(md_or_cov).strip()
        else:
            try:
                mdata = json.loads(md_or_cov) if isinstance(md_or_cov, str) else md_or_cov
                if isinstance(mdata, dict):
                    cover = (mdata.get("cover_photo") or "").strip()
            except Exception:
                pass
    if not cover and photos_raw:
        try:
            photos_list = json.loads(photos_raw) if isinstance(photos_raw, str) else photos_raw
            if isinstance(photos_list, list) and len(photos_list) > 0 and photos_list[0]:
                cover = str(photos_list[0]).strip()
        except Exception:
            pass
    if not cover:
        cover = CURATED_COVERS_BY_CATEGORY.get(cat_slug, DEFAULT_CURATED_COVER)

    if cover.startswith("data:image/"):
        try:
            header, b64_data = cover.split(",", 1)
            mime_match = re.match(r"data:(image/[a-zA-Z0-9.+-]+);base64", header)
            orig_mime = mime_match.group(1) if mime_match else "image/webp"
            raw_bytes = base64.b64decode(b64_data)

            # Convertir a JPEG optimizado (max 1200px) para 100% compatibilidad en WhatsApp / Facebook / iMessage
            out_bytes = raw_bytes
            out_mime = orig_mime
            try:
                from PIL import Image
                im = Image.open(io.BytesIO(raw_bytes))
                if im.mode in ("RGBA", "LA", "P"):
                    bg = Image.new("RGB", im.size, (15, 23, 42))
                    if im.mode == "P":
                        im = im.convert("RGBA")
                    bg.paste(im, mask=im.split()[-1] if im.mode in ("RGBA", "LA") else None)
                    im = bg
                elif im.mode != "RGB":
                    im = im.convert("RGB")
                if im.width > 1200:
                    ratio = 1200.0 / float(im.width)
                    im = im.resize((1200, max(1, int(im.height * ratio))), Image.LANCZOS)
                buf = io.BytesIO()
                im.save(buf, format="JPEG", quality=84, optimize=True)
                out_bytes = buf.getvalue()
                out_mime = "image/jpeg"
            except Exception as conv_err:
                logger.warning(f"OG image JPEG conversion fallback ({slug_clean}): {conv_err}")

            return Response(
                content=out_bytes,
                media_type=out_mime,
                headers={
                    "Cache-Control": "public, max-age=86400, s-maxage=604800, stale-while-revalidate=86400",
                    "Vercel-Cache-Tag": f"epizentro-businesses, epizentro-og-{slug_clean}, epizentro-biz-{slug_clean}",
                    "Content-Length": str(len(out_bytes)),
                    "Access-Control-Allow-Origin": "*",
                }
            )
        except Exception as e:
            logger.warning(f"Error decodificando portada base64 para OG ({slug_clean}): {e}")
            return RedirectResponse(
                url=CURATED_COVERS_BY_CATEGORY.get(cat_slug, DEFAULT_CURATED_COVER),
                status_code=302
            )

    return RedirectResponse(url=_normalize_public_asset_url(cover), status_code=302)


@router.api_route("/escaparate/render/{slug}", methods=["GET", "HEAD"], response_class=HTMLResponse)
def render_escaparate_page(slug: Optional[str] = None, request: Request = None, db: Session = Depends(get_db)):
    """Micro-render SSR que inyecta los OpenGraph meta tags dinámicos y portada para WhatsApp en Páginas Escaparate."""
    ensure_epicentro_schema(db)
    seed_official_showcases(db)

    # Identificar negocio: querystrings ?id= o ?slug= o ?b= prioritarios, o slug de path
    target_id = ""
    if request:
        target_id = (
            request.query_params.get("id") or
            request.query_params.get("slug") or
            request.query_params.get("b") or
            ""
        ).strip()
    if not target_id and slug and slug.strip() not in ("negocio", "negocio.html", "escaparate", "comercio"):
        target_id = slug.strip().replace(".html", "")

    # Redirigir si coincide con una página del sistema que no es comercio
    if target_id in ("tu-negocio", "categoria", "admin", "editar", "editor-cultura", "articulo", "cultura-natura", "index", "terminos"):
        clean_target = f"/natura/{target_id}.html" if not target_id.endswith(".html") else f"/natura/{target_id}"
        return RedirectResponse(url=clean_target)

    # Valencia Servicios es Plan Esencial ($99 MXN): Redirigir a su categoría en directorio
    if target_id.lower() in ("valenciaservicios", "valencia-servicios", "be9eb029-1bb2-4a50-a9fa-d3de2f9e9322"):
        return RedirectResponse(url="/natura/categorias/servicios-hogar.html")

    # Comercios fundadores con páginas de escaparate dedicadas (.html)
    if target_id.lower() in ("chile-chillon", "chilechillon", "elchilechillon", "reg-chile-chillon"):
        return RedirectResponse(url="/natura/chile-chillon.html")
    if target_id.lower() in ("botica-silvestre", "boticasilvestre", "reg-botica-silvestre"):
        return RedirectResponse(url="/natura/botica-silvestre.html")
    if target_id.lower() in ("amdi", "amdi-interior", "amdi-diseno-interior", "amdidiseniointerior", "reg-amdi"):
        return RedirectResponse(url="/natura/amdi.html")

    # Aliases de showcase para compatibilidad con guiones y rutas amigables
    showcase_alias_map = {
        "chile-chillon": "reg-chile-chillon",
        "chilechillon": "reg-chile-chillon",
        "elchilechillon": "reg-chile-chillon",
        "botica-silvestre": "reg-botica-silvestre",
        "boticasilvestre": "reg-botica-silvestre",
        "jessica-mendoza": "18315325-717f-4072-86b0-cab5300e0d3f",
        "jessicamendoza": "18315325-717f-4072-86b0-cab5300e0d3f",
        "amdi": "ac02b6c2-624e-407f-bcfc-7d736dbcbd83",
        "amdi-interior": "ac02b6c2-624e-407f-bcfc-7d736dbcbd83"
    }
    lookup_id = showcase_alias_map.get(target_id.lower(), target_id)

    reg = None
    cov_ovr, phs_ovr, msd_ovr, mhash = _UNSET, _UNSET, _UNSET, None
    if lookup_id:
        q_ssr, is_pg_ssr = _lightweight_reg_query(db)
        row_ssr = q_ssr.filter(
            (EpicentroRegistration.id == lookup_id) |
            (func.lower(EpicentroRegistration.slug) == lookup_id.lower()) |
            (func.lower(EpicentroRegistration.business_name) == lookup_id.lower())
        ).first()
        reg, cov_ovr, phs_ovr, msd_ovr, mhash = _unpack_lightweight_row(row_ssr, is_pg_ssr)

    template_candidates = [
        os.path.join(os.path.dirname(__file__), "..", "..", "templates", "negocio.html"),
        os.path.join(os.getcwd(), "app", "templates", "negocio.html"),
        os.path.join("app", "templates", "negocio.html"),
        os.path.join(os.getcwd(), "projects", "EpicentroNatura", "negocio.html"),
        os.path.join("projects", "EpicentroNatura", "negocio.html")
    ]
    html_raw = None
    for cand in template_candidates:
        if cand and os.path.exists(cand):
            try:
                with open(cand, "r", encoding="utf-8") as f:
                    html_raw = f.read()
                if html_raw:
                    break
            except Exception:
                continue

    if not html_raw:
        return HTMLResponse("<h1>Error cargando plantilla de Escaparate</h1>", status_code=500)

    if not reg:
        # Fallback genérico para escaparate sin parámetro (cacheo breve en Edge para absorber bots)
        return HTMLResponse(
            content=html_raw,
            headers={
                "Cache-Control": "public, max-age=0, s-maxage=60, stale-while-revalidate=300",
                "Vercel-Cache-Tag": "epizentro-businesses",
                "Access-Control-Allow-Origin": "*"
            }
        )

    # Construir payload SSR liviano sin blobs base64 y resolver URL cacheable de portada
    ssr_payload = _build_lightweight_public_business(
        reg,
        include_products=True,
        cover_override=cov_ovr,
        photos_override=phs_ovr,
        microsite_override=msd_ovr,
        microsite_hash=mhash,
    )
    cover = (ssr_payload.get("cover_photo") or "").strip()
    if not cover:
        raw_md_ssr = ssr_payload.get("microsite_data")
        if raw_md_ssr:
            try:
                md_ssr = json.loads(raw_md_ssr) if isinstance(raw_md_ssr, str) else raw_md_ssr
                if isinstance(md_ssr, dict):
                    cover = (md_ssr.get("cover_photo") or "").strip()
            except Exception:
                pass
    if not cover:
        cover = CURATED_COVERS_BY_CATEGORY.get(reg.category_slug, DEFAULT_CURATED_COVER)

    cover_for_img = _normalize_public_asset_url(cover)
    cover_for_og = cover_for_img

    canonical_url = f"https://www.epizentro.com/natura/{reg.slug}" if reg.slug else f"https://www.epizentro.com/natura/negocio?id={reg.id}"

    rendered = render_escaparate_html(
        html_raw,
        reg,
        cover_for_img,
        cover_for_og,
        canonical_url,
        ssr_payload=ssr_payload,
    )

    ssr_tags = ["epizentro-businesses"]
    if reg.slug:
        ssr_tags.append(f"epizentro-biz-{reg.slug}")
    if reg.id:
        ssr_tags.append(f"epizentro-biz-{reg.id}")
    if target_id:
        ssr_tags.append(f"epizentro-biz-{target_id}")
    ssr_headers = build_public_cache_headers(tags=ssr_tags)
    ssr_headers["Access-Control-Allow-Origin"] = "*"

    return HTMLResponse(
        content=rendered,
        headers=ssr_headers,
    )




