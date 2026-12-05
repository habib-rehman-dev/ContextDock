from typing import TYPE_CHECKING

from sqlalchemy import ForeignKey, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from api.src.core.database import Base
from api.src.models.associations import doctor_conditions
from api.src.models.mixins import IdMixin

if TYPE_CHECKING:
    from api.src.models.doctor import Doctor
    from api.src.models.specialty import Specialty


class Condition(IdMixin, Base):
    """A disease/problem a doctor can treat, e.g. Acne, Migraine."""

    __tablename__ = "conditions"

    name: Mapped[str] = mapped_column(String(150), nullable=False, unique=True)

    # Optional link to a specialty. If the specialty is deleted, keep the condition.
    specialty_id: Mapped[int | None] = mapped_column(
        ForeignKey("specialties.id", ondelete="SET NULL"), nullable=True
    )

    specialty: Mapped["Specialty | None"] = relationship(back_populates="conditions")

    # Many-to-many through the doctor_conditions table
    doctors: Mapped[list["Doctor"]] = relationship(
        secondary=doctor_conditions, back_populates="conditions"
    )