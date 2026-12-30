import logging
from typing import Any, Dict, List, Optional
import httpx
from fastapi import APIRouter, Header, HTTPException
from fastapi.responses import JSONResponse
from pydantic import BaseModel
from app.core.config import settings
from app.core.mailer import send_tukipa_notification_team

router = APIRouter()
logger = logging.getLogger(__name__)

NO_CACHE_HEADERS = {
    "Cache-Control": "no-cache, no-store, must-revalidate",
    "Pragma": "no-cache",
    "Expires": "0",
}


class TukipaLeadForm(BaseModel):
    nombre: str
    telefono: str
    email: Optional[str] = ""
    turno_plan: Optional[str] = ""
    nivel: Optional[str] = ""
    mensaje: Optional[str] = ""
    honeypot: Optional[str] = None


class TukipaSyncPayload(BaseModel):
    athletes: Optional[List[Dict[str, Any]]] = None
    prospects: Optional[List[Dict[str, Any]]] = None
    attendance: Optional[List[Dict[str, Any]]] = None
    attendanceLogs: Optional[List[Dict[str, Any]]] = None
    gear: Optional[List[Dict[str, Any]]] = None


class TukipaSaleItem(BaseModel):
    sku: str
    qty: int = 1


class TukipaSalePayload(BaseModel):
    items: List[TukipaSaleItem]
    buyerName: Optional[str] = "Público General"
    buyerType: Optional[str] = "publico"
    paymentMethod: Optional[str] = "Efectivo"
    notes: Optional[str] = ""


def _verify_tukipa_auth(x_tukipa_auth: Optional[str]) -> None:
    expected = settings.TUKIPA_DASHBOARD_PASSWORD or "Tuk1P4F1tN35S"
    if not x_tukipa_auth or x_tukipa_auth.strip() != expected:
        raise HTTPException(status_code=401, detail="Acceso no autorizado al Box Manager.")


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


@router.get("/state")
async def get_tukipa_sheets_state(x_tukipa_auth: Optional[str] = Header(default=None)):
    """
    Consulta en vivo el Google Sheet de Tukipa (Socios, ClasesPrueba, Asistencias,
    Incidencias, Inventario en solo lectura y Ventas).
    """
    _verify_tukipa_auth(x_tukipa_auth)
    webapp_url = (settings.TUKIPA_SHEETS_WEBAPP_URL or "").strip()
    if not webapp_url:
        return JSONResponse(
            content={"ok": True, "configured": False},
            headers=NO_CACHE_HEADERS,
        )

    try:
        async with httpx.AsyncClient(follow_redirects=True, timeout=15.0) as client:
            resp = await client.get(
                webapp_url,
                params={"token": settings.TUKIPA_SHEETS_API_TOKEN},
            )
            data = resp.json()
            if not data.get("ok"):
                raise HTTPException(status_code=502, detail=data.get("error", "Error leyendo Google Sheets"))
            data["configured"] = True
            return JSONResponse(content=data, headers=NO_CACHE_HEADERS)
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"[TUKIPA SHEETS GET ERROR] {e}")
        raise HTTPException(status_code=502, detail="No se pudo conectar con Google Sheets.")


@router.post("/sync")
async def sync_tukipa_operational_state(
    payload: TukipaSyncPayload,
    x_tukipa_auth: Optional[str] = Header(default=None),
):
    """
    Sincroniza los datos operativos de recepción (Socios, ClasesPrueba, Asistencias, Incidencias)
    hacia Google Sheets. Nunca modifica la pestaña Inventario.
    """
    _verify_tukipa_auth(x_tukipa_auth)
    webapp_url = (settings.TUKIPA_SHEETS_WEBAPP_URL or "").strip()
    if not webapp_url:
        return JSONResponse(
            content={"ok": True, "configured": False},
            headers=NO_CACHE_HEADERS,
        )

    body = {
        "token": settings.TUKIPA_SHEETS_API_TOKEN,
        "action": "sync_state",
        "athletes": payload.athletes,
        "prospects": payload.prospects,
        "attendance": payload.attendance,
        "attendanceLogs": payload.attendanceLogs,
        "gear": payload.gear,
    }
    try:
        async with httpx.AsyncClient(follow_redirects=True, timeout=18.0) as client:
            resp = await client.post(webapp_url, json=body)
            data = resp.json()
            if not data.get("ok"):
                raise HTTPException(status_code=502, detail=data.get("error", "Error guardando en Google Sheets"))
            data["configured"] = True
            return JSONResponse(content=data, headers=NO_CACHE_HEADERS)
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"[TUKIPA SHEETS SYNC ERROR] {e}")
        raise HTTPException(status_code=502, detail="No se pudo sincronizar con Google Sheets.")


@router.post("/sales")
async def register_tukipa_pos_sale(
    payload: TukipaSalePayload,
    x_tukipa_auth: Optional[str] = Header(default=None),
):
    """
    Registra una venta desde el Punto de Venta de recepción:
    valida stock en Google Sheets, descuenta existencias y guarda la fila en Ventas.
    """
    _verify_tukipa_auth(x_tukipa_auth)
    webapp_url = (settings.TUKIPA_SHEETS_WEBAPP_URL or "").strip()
    if not webapp_url:
        return JSONResponse(
            content={"ok": True, "configured": False},
            headers=NO_CACHE_HEADERS,
        )

    body = {
        "token": settings.TUKIPA_SHEETS_API_TOKEN,
        "action": "register_sale",
        "sale": payload.dict(),
    }
    try:
        async with httpx.AsyncClient(follow_redirects=True, timeout=18.0) as client:
            resp = await client.post(webapp_url, json=body)
            data = resp.json()
            if not data.get("ok"):
                raise HTTPException(status_code=400, detail=data.get("error", "No se pudo registrar la venta"))
            data["configured"] = True
            return JSONResponse(content=data, headers=NO_CACHE_HEADERS)
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"[TUKIPA POS SALE ERROR] {e}")
        raise HTTPException(status_code=502, detail="No se pudo registrar la venta en Google Sheets.")
