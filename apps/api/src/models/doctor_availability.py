from datetime import time
from typing import TYPE_CHECKING

from sqlalchemy import CheckConstraint, ForeignKey, SmallInteger, Time, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from api.src.core.database import Base
from api.src.models.mixins import IdMixin

if TYPE_CHECKING:
    from api.src.models.doctor import Doctor


class DoctorAvailability(IdMixin, Base):
    """One weekly working block, e.g. Monday 09:00-13:00.
    A doctor can have several blocks per day (morning + evening)."""

    __tablename__ = "doctor_availability"
    __table_args__ = (
        CheckConstraint("day_of_week BETWEEN 0 AND 6", name="ck_avail_day_of_week"),
        CheckConstraint("end_time > start_time", name="ck_avail_time_order"),
        # Prevent accidentally inserting the exact same block twice
        UniqueConstraint("doctor_id", "day_of_week", "start_time", name="uq_avail_block"),
    )

    doctor_id: Mapped[int] = mapped_column(
        ForeignKey("doctors.id", ondelete="CASCADE"), nullable=False, index=True
    )

    # 0 = Monday ... 6 = Sunday (matches Python's datetime.weekday())
    day_of_week: Mapped[int] = mapped_column(SmallInteger, nullable=False)

    # Local clock times in the doctor's timezone (no date part)
    start_time: Mapped[time] = mapped_column(Time, nullable=False)
    end_time: Mapped[time] = mapped_column(Time, nullable=False)

    doctor: Mapped["Doctor"] = relationship(back_populates="availability")