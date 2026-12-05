from datetime import datetime
from decimal import Decimal
from typing import TYPE_CHECKING

from sqlalchemy import (
    CheckConstraint,
    DateTime,
    Enum,
    ForeignKey,
    Index,
    Numeric,
    String,
    Text,
    text,
)
from sqlalchemy.dialects.postgresql import ExcludeConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from api.src.core.database import Base
from api.src.models.enums import AppointmentStatus
from api.src.models.mixins import CreatedAtMixin, IdMixin

if TYPE_CHECKING:
    from api.src.models.doctor import Doctor
    from api.src.models.patient import Patient


class Appointment(IdMixin, CreatedAtMixin, Base):
    """A booking linking one patient to one doctor for one time range."""

    __tablename__ = "appointments"
    __table_args__ = (
        CheckConstraint("end_at > start_at", name="ck_appt_time_order"),

        # THE KEY RULE: one doctor cannot have two overlapping 'booked'
        # appointments. PostgreSQL enforces it, so even simultaneous requests
        # can't double-book. Needs the btree_gist extension (created in
        # models/__init__.py). Cancelled appointments are ignored by `where`.
        ExcludeConstraint(
            ("doctor_id", "="),
            (text("tstzrange(start_at, end_at)"), "&&"),
            name="excl_appointments_no_overlap",
            using="gist",
            where=text("status = 'booked'"),
        ),

        # Speed up the queries the tools run most often
        Index("idx_appointments_patient", "patient_id", "start_at"),
        Index("idx_appointments_doctor", "doctor_id", "start_at"),
    )

    # RESTRICT (default): can't delete a patient/doctor who has appointments
    patient_id: Mapped[int] = mapped_column(ForeignKey("patients.id"), nullable=False)
    doctor_id: Mapped[int] = mapped_column(ForeignKey("doctors.id"), nullable=False)

    start_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    end_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)

    # Stored as plain text ('booked', 'cancelled', ...) with a CHECK constraint.
    # values_callable makes the DB store the lowercase VALUES, not the enum NAMES.
    status: Mapped[AppointmentStatus] = mapped_column(
        Enum(
            AppointmentStatus,
            native_enum=False,
            length=20,
            create_constraint=True,
            name="ck_appt_status",
            values_callable=lambda e: [m.value for m in e],
        ),
        nullable=False,
        default=AppointmentStatus.BOOKED,
        server_default=AppointmentStatus.BOOKED.value,
    )

    reason: Mapped[str | None] = mapped_column(Text, nullable=True)

    # Copy of the doctor's fee at booking time, so later fee changes
    # don't rewrite history
    fee_charged: Mapped[Decimal] = mapped_column(Numeric(10, 2), nullable=False)

    # Same key sent twice = same booking (protects against agent retries)
    idempotency_key: Mapped[str | None] = mapped_column(
        String(100), unique=True, nullable=True
    )

    cancelled_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    cancel_reason: Mapped[str | None] = mapped_column(Text, nullable=True)

    patient: Mapped["Patient"] = relationship(back_populates="appointments")
    doctor: Mapped["Doctor"] = relationship(back_populates="appointments")