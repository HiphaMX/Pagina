import logging
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from typing import Optional
from app.core.mailer import send_tukipa_notification_team

router = APIRouter()
logger = logging.getLogger(__name__)


class TukipaLeadForm(BaseModel):
    nombre: str
    telefono: str
    email: Optional[str] = ""
    turno_plan: Optional[str] = ""
    nivel: Optional[str] = ""
    mensaje: Optional[str] = ""
    honeypot: Optional[str] = None


@router.post("/tukipa")
async def submit_tukipa_lead_form(form_data: TukipaLeadForm):
    """
    Endpoint para procesar solicitudes de sesión muestra / contacto de Tukipa Fitness
    y notificar a los dueños vía el servidor SMTP de Hipha.
    """
    if form_data.honeypot:
        logger.warning(f"[SPAM DETECTED] Honeypot field filled for Tukipa Fitness (nombre: {form_data.nombre}).")
        return {"status": "success", "message": "Solicitud recibida correctamente."}

    sent = await send_tukipa_notification_team(form_data)
    if not sent:
        logger.error(
            f"[TUKIPA LEAD BACKUP - SMTP FALLÓ] nombre={form_data.nombre} | telefono={form_data.telefono} | "
            f"email={form_data.email} | turno_plan={form_data.turno_plan} | nivel={form_data.nivel} | mensaje={form_data.mensaje}"
        )
        raise HTTPException(status_code=500, detail="No pudimos enviar tu solicitud en este momento. Intenta de nuevo.")

    return {
        "status": "success",
        "message": "¡Solicitud recibida! El equipo de Tukipa Fitness se pondrá en contacto contigo a la brevedad."
    }
