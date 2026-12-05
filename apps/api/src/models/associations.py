from sqlalchemy import Column, ForeignKey, Integer, Table

from api.src.core.database import Base

# Pure many-to-many link: which doctor treats which condition.
# No extra columns, so a plain Table is enough (no model class needed).
doctor_conditions = Table(
    "doctor_conditions",
    Base.metadata,
    Column("doctor_id", Integer, ForeignKey("doctors.id", ondelete="CASCADE"), primary_key=True),
    Column("condition_id", Integer, ForeignKey("conditions.id", ondelete="CASCADE"), primary_key=True),
)