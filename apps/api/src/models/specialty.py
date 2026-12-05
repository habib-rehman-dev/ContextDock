from typing import TYPE_CHECKING

from sqlalchemy import String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from api.src.core.database import Base
from api.src.models.mixins import IdMixin

# These imports only help your editor; they don't run at runtime,
# which avoids circular-import problems between model files.
if TYPE_CHECKING:
    from api.src.models.condition import Condition
    from api.src.models.doctor import Doctor


class Specialty(IdMixin, Base):
    """A medical field, e.g. Cardiology, Dermatology."""

    __tablename__ = "specialties"

    name: Mapped[str] = mapped_column(String(100), nullable=False, unique=True)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)

    # One specialty -> many doctors / many conditions
    doctors: Mapped[list["Doctor"]] = relationship(back_populates="specialty")
    conditions: Mapped[list["Condition"]] = relationship(back_populates="specialty")