from datetime import datetime
from typing import TYPE_CHECKING

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from api.src.core.database import Base
from api.src.models.mixins import IdMixin

if TYPE_CHECKING:
    from api.src.models.doctor import Doctor


class DoctorTimeOff(IdMixin, Base):
    """A leave/holiday period that overrides the weekly schedule."""

    __tablename__ = "doctor_time_off"
    __table_args__ = (CheckConstraint("end_at > start_at", name="ck_time_off_order"),)

    doctor_id: Mapped[int] = mapped_column(
        ForeignKey("doctors.id", ondelete="CASCADE"), nullable=False, index=True
    )
    start_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    end_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    reason: Mapped[str | None] = mapped_column(String(255), nullable=True)

    doctor: Mapped["Doctor"] = relationship(back_populates="time_off")