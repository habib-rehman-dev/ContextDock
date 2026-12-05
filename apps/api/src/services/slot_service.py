from datetime import UTC, date, datetime, time, timedelta
from zoneinfo import ZoneInfo

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from api.src.models import Appointment, AppointmentStatus, Doctor, DoctorTimeOff
from api.src.services.doctor_service import load_doctor


async def compute_free_slots(
    session: AsyncSession, doctor: Doctor, day: date
) -> list[tuple[datetime, datetime]]:
    """Core logic. free = weekly schedule - booked appointments - time off - past.
    `doctor` must already have .availability loaded."""
    tz = ZoneInfo(doctor.timezone)
    step = timedelta(minutes=doctor.slot_minutes)

    # 1) Candidate slots from the weekly schedule (only blocks for this weekday)
    candidates: list[tuple[datetime, datetime]] = []
    for block in doctor.availability:
        if block.day_of_week != day.weekday():  # Monday = 0, matches our model
            continue
        cursor = datetime.combine(day, block.start_time, tzinfo=tz)
        block_end = datetime.combine(day, block.end_time, tzinfo=tz)
        while cursor + step <= block_end:  # slot must fully fit in the block
            candidates.append((cursor, cursor + step))
            cursor += step
    if not candidates:
        return []

    # 2) Everything that blocks the doctor on that day
    day_start = datetime.combine(day, time.min, tzinfo=tz)
    day_end = day_start + timedelta(days=1)

    booked = await session.execute(
        select(Appointment.start_at, Appointment.end_at).where(
            Appointment.doctor_id == doctor.id,
            Appointment.status == AppointmentStatus.BOOKED,
            Appointment.start_at < day_end,
            Appointment.end_at > day_start,
        )
    )
    time_off = await session.execute(
        select(DoctorTimeOff.start_at, DoctorTimeOff.end_at).where(
            DoctorTimeOff.doctor_id == doctor.id,
            DoctorTimeOff.start_at < day_end,
            DoctorTimeOff.end_at > day_start,
        )
    )
    busy = [(r.start_at, r.end_at) for r in booked] + [
        (r.start_at, r.end_at) for r in time_off
    ]

    # 3) Remove overlapping + past slots. Overlap: s < busy_end AND e > busy_start
    now = datetime.now(UTC)
    free = [
        (s, e)
        for s, e in candidates
        if s > now and not any(s < b_end and e > b_start for b_start, b_end in busy)
    ]
    return sorted(free)


async def get_available_slots(session: AsyncSession, doctor_id: int, day: date) -> dict:
    doctor = await load_doctor(session, doctor_id)
    free = await compute_free_slots(session, doctor, day)
    tz = ZoneInfo(doctor.timezone)
    return {
        "doctor_id": doctor.id,
        "doctor_name": doctor.full_name,
        "date": day.isoformat(),
        "timezone": doctor.timezone,
        "fee": float(doctor.consultation_fee),
        # ISO strings in the doctor's local time, ready to pass to book_appointment
        "slots": [
            {"start": s.astimezone(tz).isoformat(), "end": e.astimezone(tz).isoformat()}
            for s, e in free
        ],
    }


async def find_next_available_slots(
    session: AsyncSession,
    doctor_id: int,
    from_date: date | None = None,
    days_ahead: int = 14,
    limit: int = 5,
) -> dict:
    """Walk forward day by day and collect the first `limit` free slots."""
    doctor = await load_doctor(session, doctor_id)
    tz = ZoneInfo(doctor.timezone)

    days_ahead = min(days_ahead, 30)  # hard caps so one call can't scan forever
    limit = min(limit, 20)
    start_day = from_date or datetime.now(tz).date()

    found: list[dict] = []
    for offset in range(days_ahead):
        day = start_day + timedelta(days=offset)
        for s, e in await compute_free_slots(session, doctor, day):
            found.append(
                {
                    "start": s.astimezone(tz).isoformat(),
                    "end": e.astimezone(tz).isoformat(),
                }
            )
            if len(found) >= limit:
                break
        if len(found) >= limit:
            break

    return {
        "doctor_id": doctor.id,
        "doctor_name": doctor.full_name,
        "timezone": doctor.timezone,
        "fee": float(doctor.consultation_fee),
        "slots": found,
    }
