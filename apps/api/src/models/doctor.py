from decimal import Decimal
from typing import TYPE_CHECKING

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    ForeignKey,
    Integer,
    Numeric,
    String,
    Text,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from api.src.core.database import Base
from api.src.models.associations import doctor_conditions
from api.src.models.mixins import CreatedAtMixin, IdMixin

if TYPE_CHECKING:
    from api.src.models.appointment import Appointment
    from api.src.models.condition import Condition
    from api.src.models.doctor_availability import DoctorAvailability
    from api.src.models.doctor_time_off import DoctorTimeOff
    from api.src.models.specialty import Specialty


class Doctor(IdMixin, CreatedAtMixin, Base):
    """Doctor profile: who they are, their fee, and how long one visit takes."""

    __tablename__ = "doctors"
    __table_args__ = (
        # Database-level safety checks (bad data is rejected even if app code has a bug)
        CheckConstraint("experience_years >= 0", name="ck_doctors_experience_nonneg"),
        CheckConstraint("consultation_fee >= 0", name="ck_doctors_fee_nonneg"),
        CheckConstraint("slot_minutes > 0", name="ck_doctors_slot_minutes_pos"),
    )

    full_name: Mapped[str] = mapped_column(String(150), nullable=False)
    email: Mapped[str | None] = mapped_column(String(255), unique=True, nullable=True)
    phone: Mapped[str | None] = mapped_column(String(30), nullable=True)

    # RESTRICT (default): you can't delete a specialty that still has doctors
    specialty_id: Mapped[int] = mapped_column(
        ForeignKey("specialties.id"), nullable=False
    )

    bio: Mapped[str | None] = mapped_column(Text, nullable=True)
    experience_years: Mapped[int | None] = mapped_column(Integer, nullable=True)

    # Numeric (not float) so money is exact
    consultation_fee: Mapped[Decimal] = mapped_column(Numeric(10, 2), nullable=False)

    # Length of one appointment; used by the slot calculator
    slot_minutes: Mapped[int] = mapped_column(
        Integer, nullable=False, default=30, server_default="30"
    )

    # The weekly schedule times are interpreted in this timezone
    timezone: Mapped[str] = mapped_column(
        String(50),
        nullable=False,
        default="Asia/Karachi",
        server_default="Asia/Karachi",
    )

    # Soft switch: hide a doctor from search without deleting their history
    is_active: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=True, server_default="true"
    )

    # --- Relationships ---
    specialty: Mapped["Specialty"] = relationship(back_populates="doctors")
    conditions: Mapped[list["Condition"]] = relationship(
        secondary=doctor_conditions, back_populates="doctors"
    )
    # delete-orphan: removing a doctor also removes their schedule rows
    availability: Mapped[list["DoctorAvailability"]] = relationship(
        back_populates="doctor", cascade="all, delete-orphan"
    )
    time_off: Mapped[list["DoctorTimeOff"]] = relationship(
        back_populates="doctor", cascade="all, delete-orphan"
    )
    # No cascade here on purpose: appointment history must never vanish silently
    appointments: Mapped[list["Appointment"]] = relationship(back_populates="doctor")
