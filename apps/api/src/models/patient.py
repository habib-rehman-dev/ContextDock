from datetime import date
from typing import TYPE_CHECKING

from sqlalchemy import Date, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from api.src.core.database import Base
from api.src.models.mixins import CreatedAtMixin, IdMixin

if TYPE_CHECKING:
    from api.src.models.appointment import Appointment


class Patient(IdMixin, CreatedAtMixin, Base):
    """A registered patient. Must exist before they can book."""

    __tablename__ = "patients"

    full_name: Mapped[str] = mapped_column(String(150), nullable=False)
    email: Mapped[str | None] = mapped_column(String(255), unique=True, nullable=True)

    # Main identifier in chat flows, so it's required and unique
    phone: Mapped[str] = mapped_column(String(30), nullable=False, unique=True)

    date_of_birth: Mapped[date | None] = mapped_column(Date, nullable=True)
    gender: Mapped[str | None] = mapped_column(String(20), nullable=True)
    address: Mapped[str | None] = mapped_column(Text, nullable=True)

    appointments: Mapped[list["Appointment"]] = relationship(back_populates="patient")