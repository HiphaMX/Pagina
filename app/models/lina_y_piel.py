from sqlalchemy import Column, Integer, String, Text, Boolean, DateTime
from sqlalchemy.sql import func
from app.core.database import Base


class LinaYPielTreatment(Base):
    __tablename__ = "lina_y_piel_treatments"

    id = Column(Integer, primary_key=True, index=True)
    slug = Column(String(120), unique=True, index=True, nullable=False)
    name = Column(String(180), nullable=False)
    category = Column(String(60), index=True, nullable=False)  # faciales, laser, acne, antiedad, corporales
    short_description = Column(Text, nullable=False)
    full_description = Column(Text, nullable=False)
    benefits_json = Column(Text, nullable=False, default="[]")
    ideal_for = Column(String(255), nullable=True)
    technology = Column(String(180), nullable=True)
    duration_minutes = Column(Integer, nullable=False, default=60)
    sessions_recommended = Column(String(140), nullable=True)
    image_url = Column(String(255), nullable=True)
    featured = Column(Boolean, nullable=False, default=False)
    is_active = Column(Boolean, nullable=False, default=True)
    sort_order = Column(Integer, nullable=False, default=0)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())


class LinaYPielScheduleRule(Base):
    __tablename__ = "lina_y_piel_schedule_rules"

    id = Column(Integer, primary_key=True, index=True)
    day_of_week = Column(Integer, unique=True, nullable=False)  # 0=Lunes .. 6=Domingo
    is_open = Column(Boolean, nullable=False, default=True)
    open_time = Column(String(5), nullable=False, default="10:00")   # HH:MM
    close_time = Column(String(5), nullable=False, default="19:00")  # HH:MM
    break_start = Column(String(5), nullable=True, default="")       # HH:MM opcional
    break_end = Column(String(5), nullable=True, default="")         # HH:MM opcional
    slot_interval_minutes = Column(Integer, nullable=False, default=30)
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())


class LinaYPielBlockedSlot(Base):
    __tablename__ = "lina_y_piel_blocked_slots"

    id = Column(Integer, primary_key=True, index=True)
    block_date = Column(String(10), index=True, nullable=False)  # YYYY-MM-DD
    start_time = Column(String(5), nullable=True, default="")    # Vacío = día completo
    end_time = Column(String(5), nullable=True, default="")
    reason = Column(String(255), nullable=True, default="Horario bloqueado")
    created_at = Column(DateTime(timezone=True), server_default=func.now())


class LinaYPielAppointment(Base):
    __tablename__ = "lina_y_piel_appointments"

    id = Column(Integer, primary_key=True, index=True)
    booking_code = Column(String(32), unique=True, index=True, nullable=False)
    treatment_slug = Column(String(120), nullable=False)
    treatment_name = Column(String(180), nullable=False)
    duration_minutes = Column(Integer, nullable=False, default=60)
    appointment_date = Column(String(10), index=True, nullable=False)  # YYYY-MM-DD
    start_time = Column(String(5), nullable=False)                     # HH:MM
    end_time = Column(String(5), nullable=False)                       # HH:MM
    client_name = Column(String(160), nullable=False)
    client_phone = Column(String(40), nullable=False)
    client_email = Column(String(180), nullable=True, default="")
    client_age_group = Column(String(80), nullable=True, default="")
    notes = Column(Text, nullable=True, default="")
    admin_notes = Column(Text, nullable=True, default="")
    google_event_id = Column(String(180), nullable=True, default="")
    status = Column(String(30), index=True, nullable=False, default="pending")  # pending, confirmed, completed, cancelled, no_show
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())
