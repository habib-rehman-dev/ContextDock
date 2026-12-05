from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from api.src.models import Condition, Doctor, Specialty
from api.src.services.exceptions import DoctorNotFound

DAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]


def _doctor_summary(d: Doctor) -> dict:
    return {
        "id": d.id,
        "full_name": d.full_name,
        "specialty": d.specialty.name,
        "conditions": sorted(c.name for c in d.conditions),
        "consultation_fee": float(d.consultation_fee),
        "experience_years": d.experience_years,
        "slot_minutes": d.slot_minutes,
    }


async def load_doctor(session: AsyncSession, doctor_id: int) -> Doctor:
    """Internal helper: ORM doctor with everything preloaded.
    selectinload = explicit loading, required in async (no lazy loading)."""
    result = await session.execute(
        select(Doctor)
        .where(Doctor.id == doctor_id)
        .options(
            selectinload(Doctor.specialty),
            selectinload(Doctor.conditions),
            selectinload(Doctor.availability),
        )
    )
    doctor = result.scalar_one_or_none()
    if doctor is None or not doctor.is_active:
        raise DoctorNotFound(f"No active doctor with id {doctor_id}.")
    return doctor


async def search_doctors(
    session: AsyncSession,
    specialty: str | None = None,
    condition: str | None = None,
    max_fee: float | None = None,
) -> list[dict]:
    # Start with the base query, then add filters only if given
    stmt = (
        select(Doctor)
        .where(Doctor.is_active.is_(True))
        .options(selectinload(Doctor.specialty), selectinload(Doctor.conditions))
        .order_by(Doctor.consultation_fee)
    )
    if specialty:
        stmt = stmt.where(Doctor.specialty.has(Specialty.name.ilike(f"%{specialty}%")))
    if condition:
        stmt = stmt.where(Doctor.conditions.any(Condition.name.ilike(f"%{condition}%")))
    if max_fee is not None:
        stmt = stmt.where(Doctor.consultation_fee <= max_fee)

    result = await session.execute(stmt)
    return [_doctor_summary(d) for d in result.scalars().all()]


async def get_doctor_schedule(session: AsyncSession, doctor_id: int) -> dict:
    doctor = await load_doctor(session, doctor_id)
    blocks = sorted(doctor.availability, key=lambda a: (a.day_of_week, a.start_time))
    return {
        **_doctor_summary(doctor),
        "timezone": doctor.timezone,
        "weekly_schedule": [
            {
                "day": DAY_NAMES[a.day_of_week],
                "start": a.start_time.strftime("%H:%M"),
                "end": a.end_time.strftime("%H:%M"),
            }
            for a in blocks
        ],
    }