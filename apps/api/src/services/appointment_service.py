from datetime import UTC, datetime, timedelta
from zoneinfo import ZoneInfo

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import joinedload

from api.src.models import Appointment, AppointmentStatus, Doctor
from api.src.services.doctor_service import load_doctor
from api.src.services.exceptions import (
    AppointmentNotFound,
    CancellationNotAllowed,
    RescheduleNotAllowed,
    SlotUnavailable,
)
from api.src.services.patient_service import get_patient
from api.src.services.slot_service import compute_free_slots

# ---------- helpers ----------


def _to_dict(a: Appointment, doctor: Doctor) -> dict:
    tz = ZoneInfo(doctor.timezone)  # always show the doctor's local time
    return {
        "appointment_id": a.id,
        "patient_id": a.patient_id,
        "doctor_id": a.doctor_id,
        "doctor_name": doctor.full_name,
        "start": a.start_at.astimezone(tz).isoformat(),
        "end": a.end_at.astimezone(tz).isoformat(),
        "status": a.status.value,
        "fee": float(a.fee_charged),
        "reason": a.reason,
    }


def _aware(dt: datetime, doctor: Doctor) -> datetime:
    """A naive datetime from the agent is treated as the doctor's local time."""
    return dt.replace(tzinfo=ZoneInfo(doctor.timezone)) if dt.tzinfo is None else dt


async def _load_owned(
    session: AsyncSession, appointment_id: int, patient_id: int
) -> Appointment:
    """Load an appointment ONLY if it belongs to this patient.
    Same error for 'missing' and 'someone else's' so we don't leak other patients' data."""
    result = await session.execute(
        select(Appointment)
        .where(Appointment.id == appointment_id)
        .options(joinedload(Appointment.doctor))
    )
    appt = result.scalar_one_or_none()
    if appt is None or appt.patient_id != patient_id:
        raise AppointmentNotFound("No such appointment for this patient.")
    return appt


async def _find_by_key(session: AsyncSession, key: str) -> Appointment | None:
    result = await session.execute(
        select(Appointment)
        .where(Appointment.idempotency_key == key)
        .options(joinedload(Appointment.doctor))
    )
    return result.scalar_one_or_none()


# ---------- book ----------


async def book_appointment(
    session: AsyncSession,
    patient_id: int,
    doctor_id: int,
    start_at: datetime,
    reason: str | None = None,
    idempotency_key: str | None = None,  # optional; the MCP tool doesn't expose it
) -> dict:
    # 1) explicit key retry
    if idempotency_key:
        existing = await _find_by_key(session, idempotency_key)
        if existing:
            return _to_dict(existing, existing.doctor)

    # 2) validate patient + doctor
    await get_patient(session, patient_id)
    doctor = await load_doctor(session, doctor_id)
    start_at = _aware(start_at, doctor)

    # 3) natural idempotency: same patient + doctor + time already booked -> return it.
    #    Must come BEFORE the free-slot check, because that slot is no longer "free".
    dup = (
        await session.execute(
            select(Appointment)
            .where(
                Appointment.patient_id == patient_id,
                Appointment.doctor_id == doctor_id,
                Appointment.start_at == start_at,
                Appointment.status == AppointmentStatus.BOOKED,
            )
            .options(joinedload(Appointment.doctor))
        )
    ).scalar_one_or_none()
    if dup:
        return _to_dict(dup, doctor)

    # 4) recompute free slots NOW; never trust an earlier check
    local_day = start_at.astimezone(ZoneInfo(doctor.timezone)).date()
    free = await compute_free_slots(session, doctor, local_day)
    if not any(s == start_at for s, _ in free):
        raise SlotUnavailable(
            "That time is not an available slot for this doctor. Please check the available slots again."
        )

    # 5) insert (fee copied so later fee changes don't alter this booking)
    appt = Appointment(
        patient_id=patient_id,
        doctor_id=doctor_id,
        start_at=start_at,
        end_at=start_at + timedelta(minutes=doctor.slot_minutes),
        reason=reason,
        fee_charged=doctor.consultation_fee,
        idempotency_key=idempotency_key,
    )
    session.add(appt)
    try:
        await session.commit()
    except IntegrityError:
        # the DB exclusion constraint fired: someone booked it a split second ago
        await session.rollback()
        raise SlotUnavailable(
            "Sorry, that slot was just taken. Please pick another slot."
        )

    await session.refresh(appt)
    return _to_dict(appt, doctor)


# ---------- read ----------


async def get_appointment(
    session: AsyncSession, appointment_id: int, patient_id: int
) -> dict:
    appt = await _load_owned(session, appointment_id, patient_id)
    return _to_dict(appt, appt.doctor)


async def get_patient_appointments(
    session: AsyncSession, patient_id: int, upcoming_only: bool = False
) -> list[dict]:
    await get_patient(session, patient_id)
    stmt = (
        select(Appointment)
        .where(Appointment.patient_id == patient_id)
        .options(joinedload(Appointment.doctor))
        .order_by(Appointment.start_at)
    )
    if upcoming_only:
        stmt = stmt.where(
            Appointment.start_at > datetime.now(UTC),
            Appointment.status == AppointmentStatus.BOOKED,
        )
    result = await session.execute(stmt)
    return [_to_dict(a, a.doctor) for a in result.scalars().all()]


# ---------- cancel ----------


async def cancel_appointment(
    session: AsyncSession,
    appointment_id: int,
    patient_id: int,
    reason: str | None = None,
) -> dict:
    appt = await _load_owned(session, appointment_id, patient_id)

    if appt.status != AppointmentStatus.BOOKED:
        raise CancellationNotAllowed(
            f"This appointment is already {appt.status.value}."
        )
    if appt.start_at <= datetime.now(UTC):
        raise CancellationNotAllowed(
            "This appointment is in the past and cannot be cancelled."
        )

    appt.status = AppointmentStatus.CANCELLED  # never delete, keep the history
    appt.cancelled_at = datetime.now(UTC)
    appt.cancel_reason = reason
    await session.commit()
    await session.refresh(appt)
    return _to_dict(appt, appt.doctor)


# ---------- reschedule ----------


async def reschedule_appointment(
    session: AsyncSession, appointment_id: int, patient_id: int, new_start_at: datetime
) -> dict:
    """Move a booking to a new time with the SAME doctor, in ONE transaction:
    the old one is cancelled and the new one inserted together, so the patient
    never ends up with zero appointments if the new slot gets taken."""
    old = await _load_owned(session, appointment_id, patient_id)

    if old.status != AppointmentStatus.BOOKED:
        raise RescheduleNotAllowed(
            f"This appointment is already {old.status.value}, so it can't be rescheduled."
        )
    if old.start_at <= datetime.now(UTC):
        raise RescheduleNotAllowed(
            "This appointment is in the past and can't be rescheduled."
        )

    doctor = await load_doctor(session, old.doctor_id)
    new_start = _aware(new_start_at, doctor)
    if new_start == old.start_at:
        raise RescheduleNotAllowed(
            "The new time is the same as the current appointment time."
        )

    # the new time must be a genuinely free slot
    local_day = new_start.astimezone(ZoneInfo(doctor.timezone)).date()
    free = await compute_free_slots(session, doctor, local_day)
    if not any(s == new_start for s, _ in free):
        raise SlotUnavailable(
            "That new time is not available. Please check the available slots again."
        )

    old.status = AppointmentStatus.CANCELLED
    old.cancelled_at = datetime.now(UTC)
    old.cancel_reason = "Rescheduled by patient"

    new = Appointment(
        patient_id=patient_id,
        doctor_id=old.doctor_id,
        start_at=new_start,
        end_at=new_start + timedelta(minutes=doctor.slot_minutes),
        reason=old.reason,
        fee_charged=old.fee_charged,  # keep the fee the patient was quoted
    )
    session.add(new)
    try:
        await session.commit()  # both changes succeed together or not at all
    except IntegrityError:
        await session.rollback()  # undoes the cancel too
        raise SlotUnavailable(
            "Sorry, that new slot was just taken. Your original appointment is unchanged."
        )

    await session.refresh(new)
    return {"old_appointment_id": old.id, "new_appointment": _to_dict(new, doctor)}
