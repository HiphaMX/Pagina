import hashlib
import hmac
import json
import logging
import secrets
import time
from datetime import datetime, date, timedelta, timezone
from typing import List, Optional

from fastapi import APIRouter, Depends, Header, HTTPException, Query, Response
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import get_db, ensure_db_initialized
from app.core.mailer import (
    send_linaypiel_appointment_confirmation,
    send_linaypiel_appointment_team_notification,
)
from app.models.lina_y_piel import (
    LinaYPielTreatment,
    LinaYPielScheduleRule,
    LinaYPielBlockedSlot,
    LinaYPielAppointment,
)
from app.services import lina_y_piel_calendar as gcal

router = APIRouter()
logger = logging.getLogger(__name__)

DAY_NAMES = [
    "Lunes",
    "Martes",
    "Miércoles",
    "Jueves",
    "Viernes",
    "Sábado",
    "Domingo",
]

# Menú oficial completo de Lina y Piel Cosmetology:
# 7 líneas Faciales + 6 líneas Corporales + Depilación Láser Diodo
DEFAULT_TREATMENTS = [
    # ==================== FACIALES ====================
    {
        "slug": "limpiezas-faciales",
        "name": "Limpiezas Faciales",
        "category": "facial",
        "short_description": "Higiene cutánea profesional personalizada según las necesidades de tu piel: oxigenante, hidratante, acné, antimanchas o reafirmante.",
        "full_description": "Cada piel es diferente. Iniciamos con diagnóstico de tu biotipo para elegir la limpieza facial ideal, desobstruyendo poros sin trauma, equilibrando el sebo y devolviendo luminosidad real con dermocosmética clínica.",
        "benefits": [
            "Limpieza facial",
            "Limpieza facial oxigenante",
            "Limpieza facial hidratante",
            "Limpieza facial para piel con acné",
            "Limpieza facial antimanchas",
            "Limpieza facial reafirmante",
        ],
        "ideal_for": "Todo tipo de piel · Mantenimiento mensual · Primera visita",
        "technology": "Higiene enzimática, extracción sin trauma, alta frecuencia y activos clínicos",
        "duration_minutes": 60,
        "sessions_recommended": "1 sesión cada 28 a 35 días",
        "image_url": "assets/img/tratamientos/limpiezas-faciales.jpg",
        "featured": True,
        "sort_order": 1,
    },
    {
        "slug": "hidratacion-cuidado-especializado",
        "name": "Hidratación y Cuidado",
        "category": "facial",
        "short_description": "Protocolos intensivos de hidratación, oxigenoterapia facial Beoxy y contorno de ojos para revitalizar y descansar tu rostro.",
        "full_description": "Tratamientos diseñados para restaurar la barrera hidrolipídica, infundir oxígeno puro y descongestionar el contorno ocular, logrando una piel luminosa, elástica y con efecto buena cara inmediato.",
        "benefits": [
            "Hidratación facial",
            "Hidratación intensiva PLUS",
            "Oxigenoterapia facial",
            "Tratamiento de contorno de ojos: hidratación y bolsas",
        ],
        "ideal_for": "Piel deshidratada, apagada, estresada o previa a eventos",
        "technology": "Sistema Beoxy de Oxigenoterapia Pura, fototerapia LED y activos hidratantes",
        "duration_minutes": 60,
        "sessions_recommended": "Sesión única para glow inmediato o plan mensual",
        "image_url": "assets/img/tratamientos/hidratacion-cuidado-especializado.jpg",
        "featured": True,
        "sort_order": 2,
    },
    {
        "slug": "rejuvenecimiento-reafirmacion",
        "name": "Rejuvenecimiento y Reafirmación",
        "category": "facial",
        "short_description": "Aparatología de vanguardia (HIFU, Lifting facial, Hollywood Peel, IPL y Radiofrecuencia Fraccionada) para firmeza, tono y luminosidad.",
        "full_description": "Soluciones no invasivas de alto desempeño para estimular colágeno profundo, tensar el óvalo facial, unificar el tono y rejuvenecer rostro, cuello y escote sin tiempos largos de recuperación.",
        "benefits": [
            "HIFU facial",
            "Lifting facial",
            "Hollywood Peel",
            "Reafirmación con IPL y radiofrecuencia fraccionada",
            "Fotorejuvenecimiento con IPL",
            "Rejuvenecimiento de cuello y escote",
        ],
        "ideal_for": "Anti-edad, firmeza, luminosidad y preparación para eventos",
        "technology": "HIFU facial, IPL, Radiofrecuencia Fraccionada y Láser Carbón Activado",
        "duration_minutes": 60,
        "sessions_recommended": "Según protocolo elegido y valoración en cabina",
        "image_url": "assets/img/tratamientos/rejuvenecimiento-reafirmacion.jpg",
        "featured": True,
        "sort_order": 3,
    },
    {
        "slug": "microneedling-bioestimulacion",
        "name": "Microneedling y Bioestimulación",
        "category": "facial",
        "short_description": "Inducción de colágeno con activos de última generación: PDRN de salmón, exosomas, péptidos de cobre, hidratantes y despigmentantes.",
        "full_description": "Bioestimulación cutánea controlada que potencia la autorreparación celular e infunde cócteles biotecnológicos estériles para transformar densidad, poros, manchas, cicatrices y firmeza.",
        "benefits": [
            "Microneedling hidratante",
            "Microneedling antimanchas",
            "Microneedling reafirmante",
            "Microneedling con PDRN de salmón",
            "Microneedling con exosomas",
            "Microneedling con péptidos de cobre",
        ],
        "ideal_for": "Regeneración profunda, marcas de acné, manchas y prevención anti-edad",
        "technology": "Dermapen de precisión con PDRN de salmón, Exosomas y Péptidos de cobre",
        "duration_minutes": 60,
        "sessions_recommended": "Plan de 3 a 6 sesiones cada 3 a 4 semanas",
        "image_url": "assets/img/tratamientos/microneedling-bioestimulacion.jpg",
        "featured": True,
        "sort_order": 4,
    },
    {
        "slug": "peelings-renovacion-cutanea",
        "name": "Peelings y Renovación Cutánea",
        "category": "facial",
        "short_description": "Renovación celular inteligente con BioRePeel y peeling antimanchas para una piel más uniforme, lisa y luminosa.",
        "full_description": "Exfoliación química bioestimulante controlada que renueva las capas superficiales de la piel, mejora manchas, textura irregular y luminosidad con protocolos seguros y cuidadosos.",
        "benefits": [
            "BioRePeel",
            "Peeling antimanchas",
        ],
        "ideal_for": "Manchas, textura opaca, poros dilatados y renovación celular",
        "technology": "BioRePeel bifásico y ácidos dermocosméticos despigmentantes",
        "duration_minutes": 45,
        "sessions_recommended": "Serie de 3 a 4 sesiones según valoración",
        "image_url": "assets/img/tratamientos/peelings-renovacion-cutanea.jpg",
        "featured": False,
        "sort_order": 5,
    },
    {
        "slug": "necesidades-especificas-faciales",
        "name": "Tratamientos para Necesidades Específicas",
        "category": "facial",
        "short_description": "Protocolos enfocados en acné y sus secuelas, manchas, textura, poros dilatados y terapia LED facial.",
        "full_description": "Abordaje empático y clínico para condiciones puntuales de la piel en adolescentes y adultos, combinando activos específicos, aparatología calmante y acompañamiento continuo.",
        "benefits": [
            "Tratamientos para acné y sus secuelas",
            "Tratamientos faciales antimanchas",
            "Tratamiento de textura y poros",
            "Terapia LED facial",
        ],
        "ideal_for": "Pieles con acné, manchas, poros dilatados o textura irregular",
        "technology": "Activos seboreguladores/despigmentantes y Terapia LED profesional",
        "duration_minutes": 60,
        "sessions_recommended": "Plan personalizado cada 15 a 21 días",
        "image_url": "assets/img/tratamientos/necesidades-especificas-faciales.jpg",
        "featured": True,
        "sort_order": 6,
    },
    {
        "slug": "tratamientos-especializados-faciales",
        "name": "Tratamientos Especializados",
        "category": "facial",
        "short_description": "Eliminación progresiva de tatuaje en cejas con láser cuatridiodo y tratamientos capilares especializados.",
        "full_description": "Procedimientos técnicos de alta precisión para corregir o borrar pigmentos en cejas respetando el vello natural, así como protocolos capilares para fortalecer y revitalizar el cuero cabelludo.",
        "benefits": [
            "Eliminación de tatuaje de cejas",
            "Tratamientos capilares",
        ],
        "ideal_for": "Remoción de micropigmentación en ceja y fortalecimiento capilar",
        "technology": "Láser Cuatridiodo de precisión y bioestimulación capilar",
        "duration_minutes": 45,
        "sessions_recommended": "Variable según valoración individual",
        "image_url": "assets/img/tratamientos/tratamientos-especializados-faciales.jpg",
        "featured": False,
        "sort_order": 7,
    },
    # ==================== DEPILACIÓN LÁSER ====================
    {
        "slug": "depilacion-laser-diodo",
        "name": "Depilación Láser Diodo",
        "category": "laser",
        "short_description": "Protocolos personalizados de depilación definitiva con láser diodo: seguros, confortables y calibrados a tu fototipo.",
        "full_description": "Depilación progresiva de alta eficacia con sistema de enfriamiento integrado para reducir el vello de forma duradera y eliminar irritación o foliculitis en rostro y cuerpo.",
        "benefits": [
            "Depilación láser rostro y bozo",
            "Depilación láser axilas y brazos",
            "Depilación láser piernas completas o medias",
            "Depilación láser bikini / área íntima",
            "Depilación láser espalda y pecho",
        ],
        "ideal_for": "Protocolos personalizados por zona para piel suave y libre de irritación",
        "technology": "Láser Diodo con enfriamiento de contacto",
        "duration_minutes": 45,
        "sessions_recommended": "Protocolo de 8 a 10 sesiones según zona",
        "image_url": "assets/img/tratamientos/depilacion-laser-diodo.jpg",
        "featured": True,
        "sort_order": 8,
    },
    # ==================== CORPORALES ====================
    {
        "slug": "modelado-reduccion-corporal",
        "name": "Modelado y Reducción Corporal",
        "category": "corporal",
        "short_description": "Protocolos reductivos, modeladores y remodelación corporal Express diseñados para estilizar tu silueta antes de eventos o como plan integral.",
        "full_description": "Tratamientos corporales personalizados que combinan aparatología y técnicas manuales para trabajar medidas, definir contorno y potenciar la firmeza de forma segura y progresiva.",
        "benefits": [
            "Tratamiento reductivo",
            "Tratamiento modelador",
            "Tratamiento reductivo y reafirmante",
            "Remodelación corporal Express para eventos especiales",
        ],
        "ideal_for": "Reducción de medidas, moldeamiento y preparación para eventos",
        "technology": "Aparatología reductiva, técnicas moldeadoras y activos lipolíticos",
        "duration_minutes": 60,
        "sessions_recommended": "Plan de 6 a 10 sesiones o sesión Express previa a evento",
        "image_url": "assets/img/tratamientos/modelado-reduccion-corporal.jpg",
        "featured": True,
        "sort_order": 9,
    },
    {
        "slug": "reafirmacion-tonificacion-corporal",
        "name": "Reafirmación y Tonificación",
        "category": "corporal",
        "short_description": "Tratamiento reafirmante, HIFU corporal para firmeza y elevación y modelado de glúteos.",
        "full_description": "Protocolos enfocados en mejorar la densidad, elasticidad y tono de la piel corporal, utilizando tecnología tensora profunda como HIFU corporal y técnicas específicas de elevación glútea.",
        "benefits": [
            "Tratamiento reafirmante corporal",
            "HIFU corporal para firmeza",
            "Elevación y modelado de glúteos",
        ],
        "ideal_for": "Flacidez corporal, tonificación y realce de glúteos",
        "technology": "HIFU corporal y aparatología reafirmante de grado estético",
        "duration_minutes": 60,
        "sessions_recommended": "Según zona y valoración personalizada",
        "image_url": "assets/img/tratamientos/reafirmacion-tonificacion-corporal.jpg",
        "featured": True,
        "sort_order": 10,
    },
    {
        "slug": "tratamientos-anticelulitis",
        "name": "Tratamientos Anticelulitis",
        "category": "corporal",
        "short_description": "Maderoterapia, presoterapia y protocolos combinados para alisar la piel de naranja, activar la circulación y drenar líquidos.",
        "full_description": "Combinamos terapias de drenaje linfático mecánico, modelado con maderoterapia y activos circulatorios para mejorar visiblemente la textura, ligereza y firmeza de piernas y glúteos.",
        "benefits": [
            "Tratamiento anticelulitis",
            "Maderoterapia",
            "Presoterapia",
            "Protocolos combinados para mejorar la apariencia de la piel de naranja",
        ],
        "ideal_for": "Piel de naranja, retención de líquidos y piernas cansadas",
        "technology": "Presoterapia secuencial, maderoterapia anatómica y protocolos combinados",
        "duration_minutes": 60,
        "sessions_recommended": "Plan progresivo de 6 a 10 sesiones",
        "image_url": "assets/img/tratamientos/modelado-reduccion-corporal.jpg",
        "featured": False,
        "sort_order": 11,
    },
    {
        "slug": "cuidado-renovacion-corporal",
        "name": "Cuidado y Renovación Corporal",
        "category": "corporal",
        "short_description": "Despigmentación delicada de axilas, zona íntima externa, rodillas y cuello, hidratación profunda de glúteos y antiestrías con microneedling.",
        "full_description": "Cuidado dermatológico-estético para zonas específicas del cuerpo que requieren unificación de tono, hidratación intensa o regeneración de estrías mediante microneedling.",
        "benefits": [
            "Tratamiento despigmentante de axilas",
            "Tratamiento despigmentante de zona íntima externa",
            "Tratamiento despigmentante de rodillas",
            "Tratamiento despigmentante de cuello",
            "Hidratación profunda de glúteos",
            "Tratamiento antiestrías con microneedling",
        ],
        "ideal_for": "Unificación de tono corporal, suavidad y atenuación de estrías",
        "technology": "Activos despigmentantes seguros y Microneedling corporal",
        "duration_minutes": 45,
        "sessions_recommended": "Plan personalizado de 4 a 6 sesiones",
        "image_url": "assets/img/tratamiento-skincare.jpg",
        "featured": False,
        "sort_order": 12,
    },
    {
        "slug": "tratamientos-espalda",
        "name": "Tratamientos de Espalda",
        "category": "corporal",
        "short_description": "Limpieza profunda de espalda, exfoliación y extracción de impurezas para una piel limpia, uniforme y libre de brotes.",
        "full_description": "Higiene cutánea completa en zona dorsal ideal para piel grasa, brotes en espalda o antes de lucir vestidos y escotes en eventos especiales.",
        "benefits": [
            "Limpieza profunda de espalda",
            "Exfoliación y extracción de impurezas",
        ],
        "ideal_for": "Espalda con brotes, poros obstruidos o preparación para eventos",
        "technology": "Exfoliación clínica, extracción cuidadosa y mascarilla purificante",
        "duration_minutes": 60,
        "sessions_recommended": "1 sesión mensual o previa a eventos",
        "image_url": "assets/img/tratamientos/bienestar-recuperacion-muscular.jpg",
        "featured": False,
        "sort_order": 13,
    },
    {
        "slug": "bienestar-recuperacion-muscular",
        "name": "Bienestar y Recuperación Muscular",
        "category": "corporal",
        "short_description": "Electroestimulación muscular, tratamiento descontracturante y terapias complementarias para relajación y recuperación física.",
        "full_description": "Sesiones enfocadas en liberar tensión acumulada, estimular el tono muscular y devolverte sensación de ligereza y bienestar integral en un entorno de cabina tranquilo y privado.",
        "benefits": [
            "Electroestimulación muscular",
            "Tratamiento descontracturante",
            "Terapias complementarias para relajación muscular y bienestar corporal",
        ],
        "ideal_for": "Tensión muscular, tonificación asistida y descanso profundo",
        "technology": "Electroestimulación muscular y terapias manuales descontracturantes",
        "duration_minutes": 60,
        "sessions_recommended": "Sesiones individuales o plan semanal de bienestar",
        "image_url": "assets/img/tratamientos/bienestar-recuperacion-muscular.jpg",
        "featured": False,
        "sort_order": 14,
    },
]


def _set_no_cache_headers(response: Response) -> None:
    response.headers["Cache-Control"] = "no-cache, no-store, must-revalidate"
    response.headers["Pragma"] = "no-cache"
    response.headers["Expires"] = "0"


def _time_to_minutes(hhmm: str) -> int:
    h, m = hhmm.strip().split(":")
    return int(h) * 60 + int(m)


def _minutes_to_time(total: int) -> str:
    h = total // 60
    m = total % 60
    return f"{h:02d}:{m:02d}"


def _ranges_overlap(start_a: int, end_a: int, start_b: int, end_b: int) -> bool:
    return start_a < end_b and start_b < end_a


def ensure_lina_y_piel_seeded(db: Session) -> None:
    """Semilla estrictamente idempotente: nunca sobrescribe registros ya editados."""
    ensure_db_initialized()

    # Migración defensiva para columna google_event_id en bases ya creadas
    try:
        from sqlalchemy import text
        db.execute(text("ALTER TABLE lina_y_piel_appointments ADD COLUMN google_event_id VARCHAR(180) DEFAULT ''"))
        db.commit()
    except Exception:
        db.rollback()

    # 1. Insertar líneas oficiales si su slug aún no existe
    for item in DEFAULT_TREATMENTS:
        existing = (
            db.query(LinaYPielTreatment)
            .filter(LinaYPielTreatment.slug == item["slug"])
            .first()
        )
        if not existing:
            db.add(
                LinaYPielTreatment(
                    slug=item["slug"],
                    name=item["name"],
                    category=item["category"],
                    short_description=item["short_description"],
                    full_description=item["full_description"],
                    benefits_json=json.dumps(item["benefits"], ensure_ascii=False),
                    ideal_for=item["ideal_for"],
                    technology=item["technology"],
                    duration_minutes=item["duration_minutes"],
                    sessions_recommended=item["sessions_recommended"],
                    image_url=item["image_url"],
                    featured=item["featured"],
                    is_active=True,
                    sort_order=item["sort_order"],
                )
            )

    # Desactivar únicamente slugs heredados del borrador inicial si no se usan
    legacy_slugs = {
        "limpieza-facial-profunda",
        "oxigenoterapia-beoxy",
        "hollywood-peel",
        "protocolo-anti-acne",
        "microneedling-dermapen",
        "eliminacion-tatuaje-ceja",
        "ritual-antiedad-eventos",
        "estetica-corporal-aparatologia",
    }
    legacy_rows = (
        db.query(LinaYPielTreatment)
        .filter(LinaYPielTreatment.slug.in_(list(legacy_slugs)))
        .all()
    )
    for lr in legacy_rows:
        lr.is_active = False

    # 2. Reglas de horario (solo insertar si el día no existe)
    default_schedule = [
        (0, True, "10:00", "19:00", "", "", 30),  # Lunes
        (1, True, "10:00", "19:00", "", "", 30),  # Martes
        (2, True, "10:00", "19:00", "", "", 30),  # Miércoles
        (3, True, "10:00", "19:00", "", "", 30),  # Jueves
        (4, True, "10:00", "19:00", "", "", 30),  # Viernes
        (5, True, "10:00", "15:00", "", "", 30),  # Sábado
        (6, False, "10:00", "14:00", "", "", 30),  # Domingo
    ]
    for day_idx, is_open, open_t, close_t, b_start, b_end, interval in default_schedule:
        existing_rule = (
            db.query(LinaYPielScheduleRule)
            .filter(LinaYPielScheduleRule.day_of_week == day_idx)
            .first()
        )
        if not existing_rule:
            db.add(
                LinaYPielScheduleRule(
                    day_of_week=day_idx,
                    is_open=is_open,
                    open_time=open_t,
                    close_time=close_t,
                    break_start=b_start,
                    break_end=b_end,
                    slot_interval_minutes=interval,
                )
            )

    db.commit()


def _serialize_treatment(t: LinaYPielTreatment) -> dict:
    try:
        benefits = json.loads(t.benefits_json or "[]")
    except Exception:
        benefits = []
    return {
        "id": t.id,
        "slug": t.slug,
        "name": t.name,
        "category": t.category,
        "short_description": t.short_description,
        "full_description": t.full_description,
        "benefits": benefits,
        "ideal_for": t.ideal_for or "",
        "technology": t.technology or "",
        "duration_minutes": t.duration_minutes,
        "sessions_recommended": t.sessions_recommended or "",
        "image_url": t.image_url or "",
        "featured": bool(t.featured),
        "is_active": bool(t.is_active),
        "sort_order": t.sort_order,
    }


def _serialize_appointment(a: LinaYPielAppointment) -> dict:
    return {
        "id": a.id,
        "booking_code": a.booking_code,
        "treatment_slug": a.treatment_slug,
        "treatment_name": a.treatment_name,
        "duration_minutes": a.duration_minutes,
        "appointment_date": a.appointment_date,
        "start_time": a.start_time,
        "end_time": a.end_time,
        "client_name": a.client_name,
        "client_phone": a.client_phone,
        "client_email": a.client_email or "",
        "client_age_group": a.client_age_group or "",
        "notes": a.notes or "",
        "admin_notes": a.admin_notes or "",
        "google_event_id": getattr(a, "google_event_id", "") or "",
        "status": a.status,
        "created_at": a.created_at.isoformat() if a.created_at else None,
        "updated_at": a.updated_at.isoformat() if a.updated_at else None,
    }


def _make_admin_token() -> str:
    exp = int(time.time()) + 7 * 24 * 3600
    payload = f"linaypiel_admin:{exp}"
    secret = (settings.SECRET_KEY or "linaypiel-secret").encode("utf-8")
    sig = hmac.new(secret, payload.encode("utf-8"), hashlib.sha256).hexdigest()
    return f"{payload}:{sig}"


def _verify_admin_token(token: Optional[str]) -> bool:
    if not token:
        return False
    parts = token.strip().split(":")
    if len(parts) != 3 or parts[0] != "linaypiel_admin":
        return False
    try:
        exp = int(parts[1])
    except ValueError:
        return False
    if exp < int(time.time()):
        return False
    payload = f"{parts[0]}:{parts[1]}"
    secret = (settings.SECRET_KEY or "linaypiel-secret").encode("utf-8")
    expected = hmac.new(secret, payload.encode("utf-8"), hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected, parts[2])


def require_admin(
    x_admin_token: Optional[str] = Header(default=None, alias="X-Admin-Token"),
    authorization: Optional[str] = Header(default=None),
):
    token = x_admin_token
    if not token and authorization and authorization.lower().startswith("bearer "):
        token = authorization[7:].strip()
    if not _verify_admin_token(token):
        raise HTTPException(status_code=401, detail="Sesión de administración inválida o expirada.")
    return True


BUFFER_MINUTES = 15


def _get_mexico_today() -> date:
    """Fecha actual en hora local de Zapopan/Guadalajara (UTC-6)."""
    return (datetime.now(timezone.utc) - timedelta(hours=6)).date()


def _is_business_day(db: Session, d: date, open_weekdays: set, full_day_blocks: set) -> bool:
    if d.weekday() not in open_weekdays:
        return False
    if d.isoformat() in full_day_blocks:
        return False
    return True


def _get_booking_window_info(db: Session) -> dict:
    """Calcula dinámicamente la fecha mínima agendable según el horario actual:
    bloquea hoy y el siguiente día hábil abierto."""
    rules = db.query(LinaYPielScheduleRule).all()
    open_weekdays = {r.day_of_week for r in rules if r.is_open}
    closed_weekdays = sorted([d for d in range(7) if d not in open_weekdays])

    today = _get_mexico_today()
    blocks = (
        db.query(LinaYPielBlockedSlot)
        .filter(LinaYPielBlockedSlot.block_date >= today.isoformat())
        .all()
    )
    full_day_blocks = {
        b.block_date for b in blocks if not (b.start_time and b.end_time)
    }

    if not open_weekdays:
        earliest = today + timedelta(days=2)
    else:
        cursor = today + timedelta(days=1)
        business_days_skipped = 0
        earliest = None
        for _ in range(90):
            if _is_business_day(db, cursor, open_weekdays, full_day_blocks):
                if business_days_skipped < 1:
                    # Saltar el día hábil siguiente (no agendable)
                    business_days_skipped += 1
                else:
                    earliest = cursor
                    break
            cursor += timedelta(days=1)
        if earliest is None:
            earliest = today + timedelta(days=2)

    return {
        "today": today.isoformat(),
        "earliest_bookable_date": earliest.isoformat(),
        "closed_weekdays": closed_weekdays,
        "buffer_minutes": BUFFER_MINUTES,
    }


def _compute_slots_for_date(
    db: Session, target_date_str: str, duration_minutes: int
) -> dict:
    try:
        parsed_date = datetime.strptime(target_date_str, "%Y-%m-%d").date()
    except ValueError:
        raise HTTPException(status_code=400, detail="Formato de fecha inválido. Usa YYYY-MM-DD.")

    weekday = parsed_date.weekday()
    window = _get_booking_window_info(db)
    earliest_date = datetime.strptime(window["earliest_bookable_date"], "%Y-%m-%d").date()

    if parsed_date < earliest_date:
        return {
            "date": target_date_str,
            "day_name": DAY_NAMES[weekday],
            "is_open": False,
            "reason": "Las citas se agendan a partir del segundo día hábil siguiente.",
            "earliest_bookable_date": window["earliest_bookable_date"],
            "slots": [],
        }

    rule = (
        db.query(LinaYPielScheduleRule)
        .filter(LinaYPielScheduleRule.day_of_week == weekday)
        .first()
    )

    if not rule or not rule.is_open:
        return {
            "date": target_date_str,
            "day_name": DAY_NAMES[weekday],
            "is_open": False,
            "reason": "Cabina cerrada este día",
            "earliest_bookable_date": window["earliest_bookable_date"],
            "slots": [],
        }

    blocks = (
        db.query(LinaYPielBlockedSlot)
        .filter(LinaYPielBlockedSlot.block_date == target_date_str)
        .all()
    )
    for b in blocks:
        if not b.start_time or not b.end_time:
            return {
                "date": target_date_str,
                "day_name": DAY_NAMES[weekday],
                "is_open": False,
                "reason": b.reason or "Día no disponible",
                "earliest_bookable_date": window["earliest_bookable_date"],
                "slots": [],
            }

    open_min = _time_to_minutes(rule.open_time)
    close_min = _time_to_minutes(rule.close_time)
    interval = max(15, int(rule.slot_interval_minutes or 30))
    dur = max(15, int(duration_minutes or 60))

    break_range = None
    if rule.break_start and rule.break_end:
        try:
            b_s = _time_to_minutes(rule.break_start)
            b_e = _time_to_minutes(rule.break_end)
            if b_e > b_s:
                break_range = (b_s, b_e)
        except Exception:
            break_range = None

    block_ranges = []
    for b in blocks:
        if b.start_time and b.end_time:
            try:
                block_ranges.append((_time_to_minutes(b.start_time), _time_to_minutes(b.end_time)))
            except Exception:
                continue

    active_appts = (
        db.query(LinaYPielAppointment)
        .filter(
            LinaYPielAppointment.appointment_date == target_date_str,
            LinaYPielAppointment.status.in_(["pending", "confirmed"]),
        )
        .all()
    )
    # Cada cita reservada ocupa [start - BUFFER_MINUTES, end + BUFFER_MINUTES]
    # para garantizar al menos 15 min libres entre tratamiento y tratamiento
    booked_ranges = []
    for a in active_appts:
        try:
            a_s = _time_to_minutes(a.start_time)
            a_e = _time_to_minutes(a.end_time)
            booked_ranges.append((a_s, a_e))
        except Exception:
            continue

    # Sincronización bidireccional: leer eventos ocupados directamente del Google Calendar de Lina
    for g_s, g_e in gcal.get_busy_ranges_for_date(target_date_str):
        booked_ranges.append((g_s, g_e))

    booked_ranges.sort(key=lambda x: x[0])

    slots = []
    cursor = open_min
    while cursor + dur <= close_min:
        slot_end = cursor + dur
        conflict_jump = None

        if break_range and _ranges_overlap(cursor, slot_end, break_range[0], break_range[1]):
            conflict_jump = max(cursor + interval, break_range[1])

        if conflict_jump is None:
            for bs, be in block_ranges:
                if _ranges_overlap(cursor, slot_end, bs, be):
                    conflict_jump = max(cursor + interval, be)
                    break

        if conflict_jump is None:
            for a_s, a_e in booked_ranges:
                # Requerir 15 min de espacio antes y después de cualquier cita existente
                if _ranges_overlap(cursor, slot_end, a_s - BUFFER_MINUTES, a_e + BUFFER_MINUTES):
                    # Ajustar el próximo horario posible exactamente a fin_cita + 15 min
                    next_possible = a_e + BUFFER_MINUTES
                    conflict_jump = next_possible if next_possible > cursor else cursor + interval
                    break

        if conflict_jump is None:
            slots.append(
                {
                    "start_time": _minutes_to_time(cursor),
                    "end_time": _minutes_to_time(slot_end),
                }
            )
            cursor += interval
        else:
            cursor = conflict_jump

    return {
        "date": target_date_str,
        "day_name": DAY_NAMES[weekday],
        "is_open": True,
        "open_time": rule.open_time,
        "close_time": rule.close_time,
        "duration_minutes": dur,
        "buffer_minutes": BUFFER_MINUTES,
        "earliest_bookable_date": window["earliest_bookable_date"],
        "slots": slots,
    }


# ==================== SCHEMAS ====================


class AppointmentCreate(BaseModel):
    treatment_slug: str
    specific_service: Optional[str] = ""
    appointment_date: str = Field(..., pattern=r"^\d{4}-\d{2}-\d{2}$")
    start_time: str = Field(..., pattern=r"^\d{2}:\d{2}$")
    client_name: str = Field(..., min_length=2, max_length=160)
    client_phone: str = Field(..., min_length=8, max_length=40)
    client_email: Optional[str] = ""
    client_age_group: Optional[str] = ""
    notes: Optional[str] = ""
    honeypot: Optional[str] = None


class AdminLoginRequest(BaseModel):
    password: str


class AppointmentUpdate(BaseModel):
    status: Optional[str] = None
    appointment_date: Optional[str] = None
    start_time: Optional[str] = None
    admin_notes: Optional[str] = None


class ScheduleRuleInput(BaseModel):
    day_of_week: int = Field(..., ge=0, le=6)
    is_open: bool
    open_time: str = Field(..., pattern=r"^\d{2}:\d{2}$")
    close_time: str = Field(..., pattern=r"^\d{2}:\d{2}$")
    break_start: Optional[str] = ""
    break_end: Optional[str] = ""
    slot_interval_minutes: int = Field(default=30, ge=15, le=120)


class ScheduleBulkUpdate(BaseModel):
    rules: List[ScheduleRuleInput]


class BlockedSlotCreate(BaseModel):
    block_date: str = Field(..., pattern=r"^\d{4}-\d{2}-\d{2}$")
    start_time: Optional[str] = ""
    end_time: Optional[str] = ""
    reason: Optional[str] = "Horario bloqueado"


class TreatmentAdminUpdate(BaseModel):
    name: Optional[str] = None
    duration_minutes: Optional[int] = None
    short_description: Optional[str] = None
    is_active: Optional[bool] = None
    featured: Optional[bool] = None


# ==================== PUBLIC ENDPOINTS ====================


@router.get("/treatments")
def list_public_treatments(
    response: Response,
    category: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
):
    _set_no_cache_headers(response)
    ensure_lina_y_piel_seeded(db)
    q = db.query(LinaYPielTreatment).filter(LinaYPielTreatment.is_active.is_(True))
    if category and category != "todos":
        q = q.filter(LinaYPielTreatment.category == category)
    items = q.order_by(LinaYPielTreatment.sort_order.asc(), LinaYPielTreatment.id.asc()).all()
    return {"treatments": [_serialize_treatment(t) for t in items]}


@router.get("/schedule")
def get_public_schedule(response: Response, db: Session = Depends(get_db)):
    _set_no_cache_headers(response)
    ensure_lina_y_piel_seeded(db)
    rules = (
        db.query(LinaYPielScheduleRule)
        .order_by(LinaYPielScheduleRule.day_of_week.asc())
        .all()
    )
    window = _get_booking_window_info(db)
    return {
        "earliest_bookable_date": window["earliest_bookable_date"],
        "closed_weekdays": window["closed_weekdays"],
        "buffer_minutes": window["buffer_minutes"],
        "schedule": [
            {
                "day_of_week": r.day_of_week,
                "day_name": DAY_NAMES[r.day_of_week],
                "is_open": bool(r.is_open),
                "open_time": r.open_time,
                "close_time": r.close_time,
                "break_start": r.break_start or "",
                "break_end": r.break_end or "",
                "slot_interval_minutes": r.slot_interval_minutes,
            }
            for r in rules
        ],
    }


@router.get("/availability")
def get_availability(
    response: Response,
    date_str: str = Query(..., alias="date"),
    treatment_slug: Optional[str] = Query(default=None),
    duration: Optional[int] = Query(default=None),
    db: Session = Depends(get_db),
):
    _set_no_cache_headers(response)
    ensure_lina_y_piel_seeded(db)
    dur = duration or 60
    if treatment_slug:
        t = (
            db.query(LinaYPielTreatment)
            .filter(LinaYPielTreatment.slug == treatment_slug)
            .first()
        )
        if t:
            dur = t.duration_minutes
    return _compute_slots_for_date(db, date_str, dur)


@router.post("/appointments")
async def create_appointment(
    payload: AppointmentCreate,
    response: Response,
    db: Session = Depends(get_db),
):
    _set_no_cache_headers(response)
    ensure_lina_y_piel_seeded(db)

    if payload.honeypot:
        return {"ok": True, "booking_code": "LP-OK"}

    treatment = (
        db.query(LinaYPielTreatment)
        .filter(
            LinaYPielTreatment.slug == payload.treatment_slug,
            LinaYPielTreatment.is_active.is_(True),
        )
        .first()
    )
    if not treatment:
        raise HTTPException(status_code=404, detail="Tratamiento no encontrado o inactivo.")

    avail = _compute_slots_for_date(db, payload.appointment_date, treatment.duration_minutes)
    valid_starts = {s["start_time"]: s["end_time"] for s in avail.get("slots", [])}
    if payload.start_time not in valid_starts:
        raise HTTPException(
            status_code=409,
            detail="El horario seleccionado ya no está disponible. Por favor elige otro horario.",
        )

    end_time = valid_starts[payload.start_time]
    compact_date = payload.appointment_date.replace("-", "")
    booking_code = f"LP-{compact_date}-{secrets.token_hex(2).upper()}"

    specific = (payload.specific_service or "").strip()
    display_name = f"{specific} ({treatment.name})" if specific and specific != treatment.name else treatment.name

    appt = LinaYPielAppointment(
        booking_code=booking_code,
        treatment_slug=treatment.slug,
        treatment_name=display_name[:180],
        duration_minutes=treatment.duration_minutes,
        appointment_date=payload.appointment_date,
        start_time=payload.start_time,
        end_time=end_time,
        client_name=payload.client_name.strip(),
        client_phone=payload.client_phone.strip(),
        client_email=(payload.client_email or "").strip(),
        client_age_group=(payload.client_age_group or "").strip(),
        notes=(payload.notes or "").strip(),
        status="pending",
    )
    db.add(appt)
    db.commit()
    db.refresh(appt)

    # Crear evento automáticamente en el Google Calendar de Lina
    google_synced = False
    try:
        event_id = gcal.create_calendar_event(appt)
        if event_id:
            appt.google_event_id = event_id
            db.commit()
            db.refresh(appt)
            google_synced = True
    except Exception as gcal_err:
        logger.warning(f"[LINAYPIEL] Error sincronizando cita {booking_code} con Google Calendar: {gcal_err}")

    email_sent_client = False
    email_sent_team = False
    try:
        if appt.client_email:
            email_sent_client = await send_linaypiel_appointment_confirmation(appt)
        email_sent_team = await send_linaypiel_appointment_team_notification(appt)
    except Exception as mail_err:
        logger.warning(f"[LINAYPIEL] Error al enviar correos de cita {booking_code}: {mail_err}")

    return {
        "ok": True,
        "appointment": _serialize_appointment(appt),
        "google_calendar_synced": google_synced,
        "email_notifications": {
            "client": email_sent_client,
            "team": email_sent_team,
        },
    }


# ==================== ADMIN ENDPOINTS ====================


@router.post("/admin/login")
def admin_login(payload: AdminLoginRequest, response: Response):
    _set_no_cache_headers(response)
    expected = settings.LINAYPIEL_ADMIN_PASSWORD or "LinaPiel2026!"
    if not hmac.compare_digest(payload.password.strip(), expected):
        raise HTTPException(status_code=401, detail="Contraseña incorrecta.")
    return {
        "ok": True,
        "token": _make_admin_token(),
        "role": "admin",
        "name": "Lina Arroyo",
    }


@router.get("/admin/overview")
def admin_overview(
    response: Response,
    _: bool = Depends(require_admin),
    db: Session = Depends(get_db),
):
    _set_no_cache_headers(response)
    ensure_lina_y_piel_seeded(db)
    today_str = date.today().isoformat()
    all_appts = db.query(LinaYPielAppointment).all()
    today_count = sum(1 for a in all_appts if a.appointment_date == today_str and a.status in ("pending", "confirmed"))
    pending_count = sum(1 for a in all_appts if a.status == "pending")
    confirmed_count = sum(1 for a in all_appts if a.status == "confirmed")
    completed_count = sum(1 for a in all_appts if a.status == "completed")
    upcoming_count = sum(1 for a in all_appts if a.appointment_date >= today_str and a.status in ("pending", "confirmed"))
    return {
        "today": today_count,
        "pending": pending_count,
        "confirmed": confirmed_count,
        "completed": completed_count,
        "upcoming": upcoming_count,
        "total": len(all_appts),
    }


@router.get("/admin/appointments")
def admin_list_appointments(
    response: Response,
    status: Optional[str] = Query(default=None),
    date_filter: Optional[str] = Query(default=None, alias="date"),
    q: Optional[str] = Query(default=None),
    _: bool = Depends(require_admin),
    db: Session = Depends(get_db),
):
    _set_no_cache_headers(response)
    ensure_lina_y_piel_seeded(db)
    query = db.query(LinaYPielAppointment)
    if status and status != "all":
        query = query.filter(LinaYPielAppointment.status == status)
    if date_filter:
        query = query.filter(LinaYPielAppointment.appointment_date == date_filter)
    items = query.order_by(
        LinaYPielAppointment.appointment_date.asc(),
        LinaYPielAppointment.start_time.asc(),
        LinaYPielAppointment.id.desc(),
    ).all()
    if q and q.strip():
        needle = q.strip().lower()
        items = [
            a
            for a in items
            if needle in (a.client_name or "").lower()
            or needle in (a.client_phone or "").lower()
            or needle in (a.treatment_name or "").lower()
            or needle in (a.booking_code or "").lower()
        ]
    return {"appointments": [_serialize_appointment(a) for a in items]}


@router.patch("/admin/appointments/{appointment_id}")
def admin_update_appointment(
    appointment_id: int,
    payload: AppointmentUpdate,
    response: Response,
    _: bool = Depends(require_admin),
    db: Session = Depends(get_db),
):
    _set_no_cache_headers(response)
    appt = db.query(LinaYPielAppointment).filter(LinaYPielAppointment.id == appointment_id).first()
    if not appt:
        raise HTTPException(status_code=404, detail="Cita no encontrada.")

    if payload.status is not None:
        allowed = {"pending", "confirmed", "completed", "cancelled", "no_show"}
        if payload.status not in allowed:
            raise HTTPException(status_code=400, detail="Estado de cita no válido.")
        appt.status = payload.status

    if payload.appointment_date is not None:
        appt.appointment_date = payload.appointment_date

    if payload.start_time is not None:
        appt.start_time = payload.start_time
        start_m = _time_to_minutes(payload.start_time)
        appt.end_time = _minutes_to_time(start_m + int(appt.duration_minutes or 60))

    if payload.admin_notes is not None:
        appt.admin_notes = payload.admin_notes

    db.commit()
    db.refresh(appt)
    try:
        gcal.update_calendar_event(appt)
    except Exception as gcal_err:
        logger.warning(f"[LINAYPIEL] Error actualizando Google Calendar para cita {appt.booking_code}: {gcal_err}")
    return {"ok": True, "appointment": _serialize_appointment(appt)}


@router.delete("/admin/appointments/{appointment_id}")
def admin_delete_appointment(
    appointment_id: int,
    response: Response,
    _: bool = Depends(require_admin),
    db: Session = Depends(get_db),
):
    _set_no_cache_headers(response)
    appt = db.query(LinaYPielAppointment).filter(LinaYPielAppointment.id == appointment_id).first()
    if not appt:
        raise HTTPException(status_code=404, detail="Cita no encontrada.")
    if getattr(appt, "google_event_id", None):
        try:
            gcal.delete_calendar_event(appt.google_event_id)
        except Exception:
            pass
    db.delete(appt)
    db.commit()
    return {"ok": True}


@router.get("/admin/calendar-status")
def admin_calendar_status(
    response: Response,
    _: bool = Depends(require_admin),
):
    _set_no_cache_headers(response)
    return gcal.check_calendar_connection()


@router.get("/admin/schedule")
def admin_get_schedule(
    response: Response,
    _: bool = Depends(require_admin),
    db: Session = Depends(get_db),
):
    return get_public_schedule(response, db)


@router.put("/admin/schedule")
def admin_update_schedule(
    payload: ScheduleBulkUpdate,
    response: Response,
    _: bool = Depends(require_admin),
    db: Session = Depends(get_db),
):
    _set_no_cache_headers(response)
    ensure_lina_y_piel_seeded(db)
    for item in payload.rules:
        rule = (
            db.query(LinaYPielScheduleRule)
            .filter(LinaYPielScheduleRule.day_of_week == item.day_of_week)
            .first()
        )
        if rule:
            rule.is_open = item.is_open
            rule.open_time = item.open_time
            rule.close_time = item.close_time
            rule.break_start = item.break_start or ""
            rule.break_end = item.break_end or ""
            rule.slot_interval_minutes = item.slot_interval_minutes
    db.commit()
    return get_public_schedule(response, db)


@router.get("/admin/blocks")
def admin_list_blocks(
    response: Response,
    _: bool = Depends(require_admin),
    db: Session = Depends(get_db),
):
    _set_no_cache_headers(response)
    ensure_lina_y_piel_seeded(db)
    blocks = (
        db.query(LinaYPielBlockedSlot)
        .order_by(LinaYPielBlockedSlot.block_date.asc(), LinaYPielBlockedSlot.start_time.asc())
        .all()
    )
    return {
        "blocks": [
            {
                "id": b.id,
                "block_date": b.block_date,
                "start_time": b.start_time or "",
                "end_time": b.end_time or "",
                "reason": b.reason or "",
            }
            for b in blocks
        ]
    }


@router.post("/admin/blocks")
def admin_create_block(
    payload: BlockedSlotCreate,
    response: Response,
    _: bool = Depends(require_admin),
    db: Session = Depends(get_db),
):
    _set_no_cache_headers(response)
    ensure_lina_y_piel_seeded(db)
    block = LinaYPielBlockedSlot(
        block_date=payload.block_date,
        start_time=(payload.start_time or "").strip(),
        end_time=(payload.end_time or "").strip(),
        reason=(payload.reason or "Horario bloqueado").strip(),
    )
    db.add(block)
    db.commit()
    db.refresh(block)
    return {
        "ok": True,
        "block": {
            "id": block.id,
            "block_date": block.block_date,
            "start_time": block.start_time or "",
            "end_time": block.end_time or "",
            "reason": block.reason or "",
        },
    }


@router.delete("/admin/blocks/{block_id}")
def admin_delete_block(
    block_id: int,
    response: Response,
    _: bool = Depends(require_admin),
    db: Session = Depends(get_db),
):
    _set_no_cache_headers(response)
    block = db.query(LinaYPielBlockedSlot).filter(LinaYPielBlockedSlot.id == block_id).first()
    if not block:
        raise HTTPException(status_code=404, detail="Bloqueo no encontrado.")
    db.delete(block)
    db.commit()
    return {"ok": True}


@router.get("/admin/treatments")
def admin_list_treatments(
    response: Response,
    _: bool = Depends(require_admin),
    db: Session = Depends(get_db),
):
    _set_no_cache_headers(response)
    ensure_lina_y_piel_seeded(db)
    items = (
        db.query(LinaYPielTreatment)
        .filter(LinaYPielTreatment.sort_order > 0)
        .order_by(LinaYPielTreatment.sort_order.asc(), LinaYPielTreatment.id.asc())
        .all()
    )
    # Filtrar slugs heredados inactivos para mantener limpia la consola
    legacy_slugs = {
        "limpieza-facial-profunda",
        "oxigenoterapia-beoxy",
        "hollywood-peel",
        "protocolo-anti-acne",
        "microneedling-dermapen",
        "eliminacion-tatuaje-ceja",
        "ritual-antiedad-eventos",
        "estetica-corporal-aparatologia",
    }
    items = [t for t in items if t.slug not in legacy_slugs]
    return {"treatments": [_serialize_treatment(t) for t in items]}


@router.patch("/admin/treatments/{treatment_id}")
def admin_update_treatment(
    treatment_id: int,
    payload: TreatmentAdminUpdate,
    response: Response,
    _: bool = Depends(require_admin),
    db: Session = Depends(get_db),
):
    _set_no_cache_headers(response)
    t = db.query(LinaYPielTreatment).filter(LinaYPielTreatment.id == treatment_id).first()
    if not t:
        raise HTTPException(status_code=404, detail="Tratamiento no encontrado.")
    if payload.name is not None:
        t.name = payload.name.strip()
    if payload.duration_minutes is not None:
        t.duration_minutes = max(15, min(240, int(payload.duration_minutes)))
    if payload.short_description is not None:
        t.short_description = payload.short_description.strip()
    if payload.is_active is not None:
        t.is_active = bool(payload.is_active)
    if payload.featured is not None:
        t.featured = bool(payload.featured)
    db.commit()
    db.refresh(t)
    return {"ok": True, "treatment": _serialize_treatment(t)}
