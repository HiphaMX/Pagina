import logging
import datetime
from fastapi import APIRouter, HTTPException, Depends
from pydantic import BaseModel, EmailStr
from typing import Optional
from sqlalchemy.orm import Session
from app.core.database import get_db
from app.core.config import settings
from app.core.security import verify_recaptcha
from app.models.letrerama_lead import LetreramaLead
from app.core.mailer import (
    send_letrerama_quote_confirmation_customer,
    send_letrerama_quote_notification_team
)

router = APIRouter()
logger = logging.getLogger(__name__)

class LetreramaQuoteForm(BaseModel):
    nombre: str
    telefono: Optional[str] = ""
    email: EmailStr
    empresa: Optional[str] = ""
    tiene_vector: str  # "SI" / "NO"
    logo_base64: Optional[str] = None
    logo_filename: Optional[str] = None
    tecnica: str
    medida_ancho: float
    medida_alto: float
    medida_canto: Optional[float] = None
    iluminacion: str
    material: str
    altura_instalacion: float
    direccion_instalacion: str
    privacidad: bool
    honeypot: Optional[str] = None
    recaptcha_token: Optional[str] = None

@router.post("/letrerama")
async def submit_letrerama_quote(form_data: LetreramaQuoteForm, db: Session = Depends(get_db)):
    if form_data.honeypot:
        logger.warning(f"[SPAM DETECTED] Honeypot field filled for Letrerama (email: {form_data.email}).")
        return {"message": "Formulario recibido correctamente"}

    # Validar reCAPTCHA v3 si está configurado el secreto
    secret_key = settings.LETRERAMA_RECAPTCHA_SECRET_KEY or settings.HIPHA_RECAPTCHA_SECRET_KEY
    if secret_key:
        if not form_data.recaptcha_token or not form_data.recaptcha_token.strip():
            logger.warning(f"[SPAM DETECTED] Missing or empty reCAPTCHA token for Letrerama (email: {form_data.email}).")
            return {"message": "Formulario recibido correctamente"}

        is_human = await verify_recaptcha(form_data.recaptcha_token, secret_key, "Letrerama")
        if not is_human:
            logger.warning(f"[SPAM DETECTED] reCAPTCHA validation failed for Letrerama (email: {form_data.email}).")
            return {"message": "Formulario recibido correctamente"}

    # Generar folio único correlativo
    year = datetime.datetime.now().year
    try:
        count = db.query(LetreramaLead).count() + 1
        folio = f"WEB-{year}-{count:04d}"

        lead = LetreramaLead(
            folio=folio,
            nombre=form_data.nombre,
            telefono=form_data.telefono or "",
            email=form_data.email,
            empresa=form_data.empresa or "",
            tiene_vector=form_data.tiene_vector,
            logo_base64=form_data.logo_base64,
            logo_filename=form_data.logo_filename,
            tecnica=form_data.tecnica,
            medida_ancho=form_data.medida_ancho,
            medida_alto=form_data.medida_alto,
            medida_canto=form_data.medida_canto,
            iluminacion=form_data.iluminacion,
            material=form_data.material,
            altura_instalacion=form_data.altura_instalacion,
            direccion_instalacion=form_data.direccion_instalacion or "",
            status="NUEVO"
        )
        db.add(lead)
        db.commit()
        db.refresh(lead)
        logger.info(f"[Letrerama DB] Lead guardado exitosamente con folio {folio} (ID: {lead.id})")
    except Exception as e:
        logger.error(f"[Letrerama DB] Error al guardar lead en base de datos: {str(e)}")
        db.rollback()

    # Log received form data details in console
    logger.info(f"[Letrerama Backend] Cotización recibida de: {form_data.nombre} ({form_data.email})")
    logger.info(f"  Proyecto: {form_data.tecnica} | Medidas: {form_data.medida_ancho}x{form_data.medida_alto} cm")
    
    # Enviar correos de confirmación al cliente y notificación al equipo
    try:
        customer_email_sent = await send_letrerama_quote_confirmation_customer(form_data)
        team_email_sent = await send_letrerama_quote_notification_team(form_data)
    except Exception as e:
        logger.error(f"Excepción al despachar correos para {form_data.email}: {str(e)}")
        customer_email_sent = False
        team_email_sent = False

    return {"message": "Formulario recibido correctamente"}

