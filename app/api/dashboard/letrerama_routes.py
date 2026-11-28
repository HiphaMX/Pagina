import logging
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy.orm import Session
from sqlalchemy import desc

from app.core.database import get_db
from app.models.letrerama_lead import LetreramaLead

logger = logging.getLogger(__name__)

router = APIRouter()


class LetreramaLeadOut(BaseModel):
    id: int
    folio: str
    nombre: str
    telefono: Optional[str] = ""
    email: str
    empresa: Optional[str] = ""
    tiene_vector: str
    logo_base64: Optional[str] = None
    logo_filename: Optional[str] = None
    tecnica: str
    medida_ancho: float
    medida_alto: float
    medida_canto: Optional[float] = None
    iluminacion: Optional[str] = ""
    material: Optional[str] = ""
    altura_instalacion: float
    direccion_instalacion: Optional[str] = ""
    status: str
    notes: Optional[str] = None
    created_at: Optional[str] = None

    class Config:
        from_attributes = True


class UpdateLeadStatusRequest(BaseModel):
    status: str  # NUEVO, COTIZADO, EN_TALLER, DESCARTADO
    notes: Optional[str] = None


@router.get("/leads")
def get_letrerama_leads(
    status: Optional[str] = Query(None, description="Filtrar por estatus: NUEVO, COTIZADO, EN_TALLER, DESCARTADO"),
    search: Optional[str] = Query(None, description="Búsqueda por nombre, email, empresa o folio"),
    limit: int = Query(50, ge=1, le=200),
    db: Session = Depends(get_db)
):
    query = db.query(LetreramaLead)

    if status and status != "all":
        query = query.filter(LetreramaLead.status == status)

    if search and search.strip():
        term = f"%{search.strip()}%"
        query = query.filter(
            (LetreramaLead.nombre.ilike(term)) |
            (LetreramaLead.email.ilike(term)) |
            (LetreramaLead.empresa.ilike(term)) |
            (LetreramaLead.folio.ilike(term))
        )

    leads = query.order_by(desc(LetreramaLead.created_at)).limit(limit).all()

    results = []
    for l in leads:
        results.append({
            "id": l.id,
            "folio": l.folio,
            "nombre": l.nombre,
            "telefono": l.telefono or "",
            "email": l.email,
            "empresa": l.empresa or "",
            "tiene_vector": l.tiene_vector,
            "logo_base64": l.logo_base64,
            "logo_filename": l.logo_filename,
            "tecnica": l.tecnica,
            "medida_ancho": l.medida_ancho,
            "medida_alto": l.medida_alto,
            "medida_canto": l.medida_canto,
            "iluminacion": l.iluminacion or "",
            "material": l.material or "",
            "altura_instalacion": l.altura_instalacion,
            "direccion_instalacion": l.direccion_instalacion or "",
            "status": l.status,
            "notes": l.notes,
            "created_at": l.created_at.isoformat() if l.created_at else None
        })

    return {
        "total": len(results),
        "leads": results
    }


@router.get("/leads/{lead_id}")
def get_letrerama_lead_by_id(lead_id: int, db: Session = Depends(get_db)):
    lead = db.query(LetreramaLead).filter(LetreramaLead.id == lead_id).first()
    if not lead:
        raise HTTPException(status_code=404, detail="Lead no encontrado")

    return {
        "id": lead.id,
        "folio": lead.folio,
        "nombre": lead.nombre,
        "telefono": lead.telefono or "",
        "email": lead.email,
        "empresa": lead.empresa or "",
        "tiene_vector": lead.tiene_vector,
        "logo_base64": lead.logo_base64,
        "logo_filename": lead.logo_filename,
        "tecnica": lead.tecnica,
        "medida_ancho": lead.medida_ancho,
        "medida_alto": lead.medida_alto,
        "medida_canto": lead.medida_canto,
        "iluminacion": lead.iluminacion or "",
        "material": lead.material or "",
        "altura_instalacion": lead.altura_instalacion,
        "direccion_instalacion": lead.direccion_instalacion or "",
        "status": lead.status,
        "notes": lead.notes,
        "created_at": lead.created_at.isoformat() if lead.created_at else None
    }


@router.patch("/leads/{lead_id}/status")
def update_letrerama_lead_status(
    lead_id: int,
    body: UpdateLeadStatusRequest,
    db: Session = Depends(get_db)
):
    lead = db.query(LetreramaLead).filter(LetreramaLead.id == lead_id).first()
    if not lead:
        raise HTTPException(status_code=404, detail="Lead no encontrado")

    lead.status = body.status
    if body.notes is not None:
        lead.notes = body.notes

    db.commit()
    db.refresh(lead)

    return {
        "message": f"Estatus actualizado a {lead.status}",
        "lead": {
            "id": lead.id,
            "folio": lead.folio,
            "status": lead.status,
            "notes": lead.notes
        }
    }


@router.get("/stats")
def get_letrerama_dashboard_stats(db: Session = Depends(get_db)):
    total_leads = db.query(LetreramaLead).count()
    new_leads = db.query(LetreramaLead).filter(LetreramaLead.status == "NUEVO").count()
    quoted_leads = db.query(LetreramaLead).filter(LetreramaLead.status == "COTIZADO").count()
    workshop_leads = db.query(LetreramaLead).filter(LetreramaLead.status == "EN_TALLER").count()

    return {
        "total_leads": total_leads,
        "new_leads": new_leads,
        "quoted_leads": quoted_leads,
        "workshop_leads": workshop_leads
    }
