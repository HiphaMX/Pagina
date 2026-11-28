from sqlalchemy import Column, Integer, String, Float, Text, DateTime
from sqlalchemy.sql import func
from app.core.database import Base


class LetreramaLead(Base):
    __tablename__ = "letrerama_leads"

    id = Column(Integer, primary_key=True, index=True)
    folio = Column(String(50), unique=True, index=True, nullable=False)
    nombre = Column(String(255), nullable=False, index=True)
    telefono = Column(String(50), nullable=True)
    email = Column(String(255), nullable=False, index=True)
    empresa = Column(String(255), nullable=True)
    tiene_vector = Column(String(10), default="NO")
    logo_base64 = Column(Text, nullable=True)
    logo_filename = Column(String(255), nullable=True)
    tecnica = Column(String(100), nullable=False)
    medida_ancho = Column(Float, nullable=False, default=0.0)
    medida_alto = Column(Float, nullable=False, default=0.0)
    medida_canto = Column(Float, nullable=True)
    iluminacion = Column(String(100), nullable=True)
    material = Column(String(100), nullable=True)
    altura_instalacion = Column(Float, default=0.0)
    direccion_instalacion = Column(Text, nullable=True)
    status = Column(String(50), default="NUEVO", index=True)  # NUEVO, COTIZADO, EN_TALLER, DESCARTADO
    notes = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now(), server_default=func.now())
