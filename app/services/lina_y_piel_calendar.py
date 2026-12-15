import json
import logging
import os
from datetime import datetime, timedelta, timezone
from typing import List, Optional, Tuple
from urllib.parse import quote

from google.oauth2 import service_account
from google.auth.transport.requests import AuthorizedSession

from app.core.config import settings

logger = logging.getLogger(__name__)

CALENDAR_SCOPES = ["https://www.googleapis.com/auth/calendar"]
CALENDAR_API_ROOT = "https://www.googleapis.com/calendar/v3"

# Zona horaria de Guadalajara / Zapopan (CST permanente UTC-6 en México desde 2022)
MEXICO_OFFSET = timezone(timedelta(hours=-6))


def _load_service_account_info() -> Optional[dict]:
    raw = (
        settings.LINAYPIEL_GOOGLE_SERVICE_ACCOUNT_JSON
        or os.getenv("LINAYPIEL_GOOGLE_SERVICE_ACCOUNT_JSON", "")
    ).strip()
    if not raw:
        return None
    if raw.startswith("{"):
        try:
            return json.loads(raw)
        except Exception as exc:
            logger.error(f"[LINAYPIEL GCAL] JSON inválido en LINAYPIEL_GOOGLE_SERVICE_ACCOUNT_JSON: {exc}")
            return None
    if os.path.exists(raw):
        try:
            with open(raw, "r", encoding="utf-8") as f:
                return json.load(f)
        except Exception as exc:
            logger.error(f"[LINAYPIEL GCAL] No se pudo leer archivo de Service Account {raw}: {exc}")
            return None
    return None


def get_calendar_id() -> str:
    return (
        settings.LINAYPIEL_GOOGLE_CALENDAR_ID
        or os.getenv("LINAYPIEL_GOOGLE_CALENDAR_ID", "")
    ).strip()


def is_calendar_configured() -> bool:
    return bool(get_calendar_id() and _load_service_account_info())


def _get_authed_session() -> Optional[AuthorizedSession]:
    info = _load_service_account_info()
    if not info:
        return None
    try:
        creds = service_account.Credentials.from_service_account_info(
            info, scopes=CALENDAR_SCOPES
        )
        return AuthorizedSession(creds)
    except Exception as exc:
        logger.error(f"[LINAYPIEL GCAL] Error creando credenciales Service Account: {exc}")
        return None


def _parse_iso_to_local_minutes(iso_str: str, target_date_str: str) -> Tuple[int, int]:
    """Convierte un timestamp ISO 8601 a minutos desde 00:00 de target_date_str (en hora local México)."""
    clean = iso_str.replace("Z", "+00:00")
    dt = datetime.fromisoformat(clean)
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=MEXICO_OFFSET)
    local_dt = dt.astimezone(MEXICO_OFFSET)
    day_start = datetime.strptime(target_date_str, "%Y-%m-%d").replace(tzinfo=MEXICO_OFFSET)
    delta_min = int((local_dt - day_start).total_seconds() // 60)
    return delta_min


def get_busy_ranges_for_date(target_date_str: str) -> List[Tuple[int, int]]:
    """Consulta FreeBusy en Google Calendar de Lina para bloquear automáticamente
    cualquier cita o evento que ella anote desde su teléfono."""
    cal_id = get_calendar_id()
    if not cal_id:
        return []
    session = _get_authed_session()
    if not session:
        return []

    tz_name = settings.LINAYPIEL_GOOGLE_TIMEZONE or "America/Mexico_City"
    time_min = f"{target_date_str}T00:00:00-06:00"
    time_max = f"{target_date_str}T23:59:59-06:00"

    try:
        resp = session.post(
            f"{CALENDAR_API_ROOT}/freeBusy",
            json={
                "timeMin": time_min,
                "timeMax": time_max,
                "timeZone": tz_name,
                "items": [{"id": cal_id}],
            },
            timeout=5.0,
        )
        if resp.status_code != 200:
            logger.warning(f"[LINAYPIEL GCAL] freeBusy HTTP {resp.status_code}: {resp.text[:200]}")
            return []

        data = resp.json()
        busy_items = data.get("calendars", {}).get(cal_id, {}).get("busy", [])
        ranges: List[Tuple[int, int]] = []
        for item in busy_items:
            s_min = _parse_iso_to_local_minutes(item["start"], target_date_str)
            e_min = _parse_iso_to_local_minutes(item["end"], target_date_str)
            s_clamped = max(0, s_min)
            e_clamped = min(24 * 60, e_min)
            if e_clamped > s_clamped:
                ranges.append((s_clamped, e_clamped))
        return ranges
    except Exception as exc:
        logger.warning(f"[LINAYPIEL GCAL] Error consultando freeBusy: {exc}")
        return []


def _build_event_payload(appointment) -> dict:
    tz_name = settings.LINAYPIEL_GOOGLE_TIMEZONE or "America/Mexico_City"
    digits = "".join(ch for ch in (appointment.client_phone or "") if ch.isdigit())[-10:]
    wa_msg = quote(
        f"Hola {appointment.client_name}, te escribe Lina Arroyo de Lina y Piel Cosmetology "
        f"para confirmar tu cita de {appointment.treatment_name} el {appointment.appointment_date} "
        f"a las {appointment.start_time} hrs (Folio {appointment.booking_code})."
    )
    wa_link = f"https://wa.me/52{digits}?text={wa_msg}" if digits else ""

    status_prefix = "✅ " if appointment.status == "confirmed" else "🗓️ "
    summary = f"{status_prefix}{appointment.client_name} · {appointment.treatment_name}"

    desc_lines = [
        f"Folio: {appointment.booking_code}",
        f"Paciente: {appointment.client_name}",
        f"WhatsApp / Tel: {appointment.client_phone}",
        f"Tratamiento: {appointment.treatment_name} ({appointment.duration_minutes} min)",
        f"Estado: {appointment.status.upper()}",
    ]
    if appointment.notes:
        desc_lines.append(f"Mensaje del paciente: {appointment.notes}")
    if appointment.admin_notes:
        desc_lines.append(f"Notas de cabina: {appointment.admin_notes}")
    if wa_link:
        desc_lines.append("")
        desc_lines.append(f"Confirmar por WhatsApp (1 toque): {wa_link}")

    return {
        "summary": summary,
        "location": "Cabina Lina y Piel · Solares, Zapopan, Jalisco",
        "description": "\n".join(desc_lines),
        "start": {
            "dateTime": f"{appointment.appointment_date}T{appointment.start_time}:00-06:00",
            "timeZone": tz_name,
        },
        "end": {
            "dateTime": f"{appointment.appointment_date}T{appointment.end_time}:00-06:00",
            "timeZone": tz_name,
        },
        # Color 2 = Sage (verde salvia, idéntico al ADN de marca de Lina y Piel!)
        "colorId": "2" if appointment.status == "confirmed" else "5",
        "reminders": {
            "useDefault": False,
            "overrides": [
                {"method": "popup", "minutes": 1440},  # 24 horas antes
                {"method": "popup", "minutes": 60},    # 1 hora antes
            ],
        },
    }


def create_calendar_event(appointment) -> Optional[str]:
    """Crea el evento en el Google Calendar de Lina y devuelve su event_id."""
    cal_id = get_calendar_id()
    if not cal_id:
        return None
    session = _get_authed_session()
    if not session:
        return None

    try:
        resp = session.post(
            f"{CALENDAR_API_ROOT}/calendars/{quote(cal_id, safe='')}/events",
            json=_build_event_payload(appointment),
            timeout=6.0,
        )
        if resp.status_code in (200, 201):
            event_id = resp.json().get("id", "")
            logger.info(f"[LINAYPIEL GCAL] Evento creado {event_id} para cita {appointment.booking_code}")
            return event_id
        logger.warning(f"[LINAYPIEL GCAL] Error creando evento HTTP {resp.status_code}: {resp.text[:240]}")
        return None
    except Exception as exc:
        logger.warning(f"[LINAYPIEL GCAL] Excepción creando evento: {exc}")
        return None


def update_calendar_event(appointment) -> bool:
    """Actualiza o elimina el evento en Google Calendar según el estado de la cita."""
    event_id = getattr(appointment, "google_event_id", "") or ""
    if not event_id:
        return False

    if appointment.status in ("cancelled", "no_show"):
        return delete_calendar_event(event_id)

    cal_id = get_calendar_id()
    if not cal_id:
        return False
    session = _get_authed_session()
    if not session:
        return False

    try:
        resp = session.patch(
            f"{CALENDAR_API_ROOT}/calendars/{quote(cal_id, safe='')}/events/{quote(event_id, safe='')}",
            json=_build_event_payload(appointment),
            timeout=6.0,
        )
        if resp.status_code == 200:
            return True
        logger.warning(f"[LINAYPIEL GCAL] Error actualizando evento {event_id}: HTTP {resp.status_code}")
        return False
    except Exception as exc:
        logger.warning(f"[LINAYPIEL GCAL] Excepción actualizando evento {event_id}: {exc}")
        return False


def delete_calendar_event(google_event_id: str) -> bool:
    if not google_event_id:
        return False
    cal_id = get_calendar_id()
    if not cal_id:
        return False
    session = _get_authed_session()
    if not session:
        return False

    try:
        resp = session.delete(
            f"{CALENDAR_API_ROOT}/calendars/{quote(cal_id, safe='')}/events/{quote(google_event_id, safe='')}",
            timeout=6.0,
        )
        return resp.status_code in (200, 204, 404, 410)
    except Exception as exc:
        logger.warning(f"[LINAYPIEL GCAL] Excepción eliminando evento {google_event_id}: {exc}")
        return False


def check_calendar_connection() -> dict:
    """Verifica conexión y permisos sobre el calendario compartido de Lina."""
    cal_id = get_calendar_id()
    info = _load_service_account_info()
    if not cal_id or not info:
        return {
            "configured": False,
            "connected": False,
            "calendar_id": cal_id or None,
            "service_account_email": (info or {}).get("client_email"),
            "detail": "Faltan variables LINAYPIEL_GOOGLE_CALENDAR_ID y/o LINAYPIEL_GOOGLE_SERVICE_ACCOUNT_JSON.",
        }

    session = _get_authed_session()
    if not session:
        return {
            "configured": True,
            "connected": False,
            "calendar_id": cal_id,
            "service_account_email": info.get("client_email"),
            "detail": "No se pudo inicializar la sesión autenticada.",
        }

    try:
        resp = session.get(
            f"{CALENDAR_API_ROOT}/calendars/{quote(cal_id, safe='')}",
            timeout=5.0,
        )
        if resp.status_code == 200:
            meta = resp.json()
            return {
                "configured": True,
                "connected": True,
                "calendar_id": cal_id,
                "calendar_summary": meta.get("summary", ""),
                "time_zone": meta.get("timeZone", ""),
                "service_account_email": info.get("client_email"),
            }
        return {
            "configured": True,
            "connected": False,
            "calendar_id": cal_id,
            "service_account_email": info.get("client_email"),
            "detail": f"HTTP {resp.status_code}: verifica que el calendario esté compartido con {info.get('client_email')} con permiso 'Hacer cambios en eventos'.",
        }
    except Exception as exc:
        return {
            "configured": True,
            "connected": False,
            "calendar_id": cal_id,
            "service_account_email": info.get("client_email"),
            "detail": str(exc),
        }
