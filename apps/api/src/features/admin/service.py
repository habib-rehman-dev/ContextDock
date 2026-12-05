from datetime import UTC, date, datetime, time, timedelta
from decimal import Decimal
from zoneinfo import ZoneInfo

from fastapi import HTTPException
from sqlalchemy import Date, cast, delete, func, literal_column, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import contains_eager, joinedload, selectinload

from api.src.features.admin import schemas
from api.src.features.admin.security import DUMMY_HASH, verify_password
from api.src.models import (
    AdminUser,
    Appointment,
    AppointmentStatus,
    Condition,
    Doctor,
    DoctorAvailability,
    DoctorTimeOff,
    Patient,
    Specialty,
)

# "Today" and "this day's appointments" are in the clinic's local time.
# (Same zone as the agent's prompt; we'll move it into settings later.)
CLINIC_TZ_NAME = "Asia/Karachi"
CLINIC_TZ = ZoneInfo(CLINIC_TZ_NAME)

S = AppointmentStatus


async def _commit(session: AsyncSession, conflict_message: str) -> None:
    """Commit; turn a unique-constraint violation into a clean 409 response."""
    try:
        await session.commit()
    except IntegrityError:
        await session.rollback()
        raise HTTPException(409, conflict_message)


def _day_start(d: date) -> datetime:
    return datetime.combine(d, time.min, tzinfo=CLINIC_TZ)


# ============================== auth ==============================


async def authenticate(
    session: AsyncSession, email: str, password: str
) -> AdminUser | None:
    result = await session.execute(select(AdminUser).where(AdminUser.email == email))
    user = result.scalar_one_or_none()
    if user is None:
        verify_password(
            password, DUMMY_HASH
        )  # same work whether or not the email exists
        return None
    if not verify_password(password, user.password_hash) or not user.is_active:
        return None
    return user


# ============================== catalog ==============================


async def list_specialties(session: AsyncSession) -> list[Specialty]:
    result = await session.execute(
        select(Specialty)
        .options(selectinload(Specialty.conditions))
        .order_by(Specialty.name)
    )
    return list(result.scalars().all())


async def create_specialty(
    session: AsyncSession, data: schemas.SpecialtyCreate
) -> Specialty:
    specialty = Specialty(name=data.name.strip(), description=data.description)
    session.add(specialty)
    await _commit(session, "A specialty with that name already exists.")
    return specialty


async def create_condition(
    session: AsyncSession, data: schemas.ConditionCreate
) -> Condition:
    if data.specialty_id is not None:
        await _ensure_specialty(session, data.specialty_id)
    condition = Condition(name=data.name.strip(), specialty_id=data.specialty_id)
    session.add(condition)
    await _commit(session, "A condition with that name already exists.")
    return condition


async def _ensure_specialty(session: AsyncSession, specialty_id: int) -> None:
    if await session.get(Specialty, specialty_id) is None:
        raise HTTPException(422, "Unknown specialty_id")


async def _load_conditions(session: AsyncSession, ids: list[int]) -> list[Condition]:
    if not ids:
        return []
    found = (
        (await session.execute(select(Condition).where(Condition.id.in_(ids))))
        .scalars()
        .all()
    )
    if len(found) != len(set(ids)):
        raise HTTPException(422, "Unknown id in condition_ids")
    return list(found)


# ============================== doctors ==============================


async def _get_doctor(session: AsyncSession, doctor_id: int) -> Doctor:
    """Doctor with specialty + conditions loaded. populate_existing forces a fresh read,
    otherwise SQLAlchemy could hand back a stale copy from before our commit."""
    result = await session.execute(
        select(Doctor)
        .where(Doctor.id == doctor_id)
        .options(selectinload(Doctor.specialty), selectinload(Doctor.conditions))
        .execution_options(populate_existing=True)
    )
    doctor = result.scalar_one_or_none()
    if doctor is None:
        raise HTTPException(404, "Doctor not found")
    return doctor


async def _ensure_doctor_exists(session: AsyncSession, doctor_id: int) -> None:
    if await session.get(Doctor, doctor_id) is None:
        raise HTTPException(404, "Doctor not found")


async def list_doctors(
    session: AsyncSession, search: str | None, is_active: bool | None
) -> list[Doctor]:
    stmt = (
        select(Doctor)
        .options(selectinload(Doctor.specialty), selectinload(Doctor.conditions))
        .order_by(Doctor.full_name)
    )
    if search:
        stmt = stmt.where(Doctor.full_name.ilike(f"%{search.strip()}%"))
    if is_active is not None:
        stmt = stmt.where(Doctor.is_active.is_(is_active))
    return list((await session.execute(stmt)).scalars().all())


async def get_doctor(session: AsyncSession, doctor_id: int) -> Doctor:
    return await _get_doctor(session, doctor_id)


async def create_doctor(session: AsyncSession, data: schemas.DoctorCreate) -> Doctor:
    await _ensure_specialty(session, data.specialty_id)
    conditions = await _load_conditions(session, data.condition_ids)

    doctor = Doctor(
        **data.model_dump(exclude={"condition_ids", "consultation_fee"}),
        consultation_fee=Decimal(
            str(data.consultation_fee)
        ),  # exact money, never float
        conditions=conditions,
    )
    session.add(doctor)
    await _commit(session, "A doctor with that email already exists.")
    return await _get_doctor(session, doctor.id)


# Columns that can't be NULL: a client sending null for them means "leave unchanged"
_NOT_NULLABLE = {
    "full_name",
    "specialty_id",
    "consultation_fee",
    "slot_minutes",
    "timezone",
    "is_active",
}


async def update_doctor(
    session: AsyncSession, doctor_id: int, data: schemas.DoctorUpdate
) -> Doctor:
    doctor = await _get_doctor(session, doctor_id)
    changes = {
        k: v
        for k, v in data.model_dump(exclude_unset=True).items()
        if not (v is None and k in _NOT_NULLABLE)
    }

    if "specialty_id" in changes:
        specialty_id = changes["specialty_id"]
        if specialty_id is not None:
            await _ensure_specialty(session, specialty_id)
    if "condition_ids" in changes:
        doctor.conditions = await _load_conditions(
            session, changes.pop("condition_ids") or []
        )
    if "consultation_fee" in changes:
        changes["consultation_fee"] = Decimal(str(changes["consultation_fee"]))

    for field, value in changes.items():
        setattr(doctor, field, value)

    await _commit(session, "A doctor with that email already exists.")
    return await _get_doctor(session, doctor_id)


# ============================== availability ==============================


async def get_availability(
    session: AsyncSession, doctor_id: int
) -> list[DoctorAvailability]:
    await _ensure_doctor_exists(session, doctor_id)
    result = await session.execute(
        select(DoctorAvailability)
        .where(DoctorAvailability.doctor_id == doctor_id)
        .order_by(DoctorAvailability.day_of_week, DoctorAvailability.start_time)
    )
    return list(result.scalars().all())


async def replace_availability(
    session: AsyncSession, doctor_id: int, data: schemas.AvailabilityReplace
) -> list[DoctorAvailability]:
    """Delete the old weekly schedule and insert the new one in ONE transaction.
    Existing appointments are NOT touched; only future slot calculation changes."""
    await _ensure_doctor_exists(session, doctor_id)
    await session.execute(
        delete(DoctorAvailability).where(DoctorAvailability.doctor_id == doctor_id)
    )
    session.add_all(
        [DoctorAvailability(doctor_id=doctor_id, **b.model_dump()) for b in data.blocks]
    )
    await session.commit()
    return await get_availability(session, doctor_id)


# ============================== time off ==============================


async def list_time_off(
    session: AsyncSession, doctor_id: int, include_past: bool
) -> list[DoctorTimeOff]:
    await _ensure_doctor_exists(session, doctor_id)
    stmt = (
        select(DoctorTimeOff)
        .where(DoctorTimeOff.doctor_id == doctor_id)
        .order_by(DoctorTimeOff.start_at)
    )
    if not include_past:
        stmt = stmt.where(DoctorTimeOff.end_at >= datetime.now(UTC))
    return list((await session.execute(stmt)).scalars().all())


async def add_time_off(
    session: AsyncSession, doctor_id: int, data: schemas.TimeOffCreate
) -> schemas.TimeOffCreatedOut:
    await _ensure_doctor_exists(session, doctor_id)
    time_off = DoctorTimeOff(doctor_id=doctor_id, **data.model_dump())
    session.add(time_off)
    await session.commit()

    # Warn about bookings that fall inside the leave (overlap: starts before end AND ends after start)
    conflicts = (
        await session.execute(
            select(func.count(Appointment.id)).where(
                Appointment.doctor_id == doctor_id,
                Appointment.status == S.BOOKED,
                Appointment.start_at < data.end_at,
                Appointment.end_at > data.start_at,
            )
        )
    ).scalar_one()
    base = schemas.TimeOffOut.model_validate(time_off).model_dump()
    return schemas.TimeOffCreatedOut(**base, conflicting_booked_appointments=conflicts)


async def delete_time_off(
    session: AsyncSession, doctor_id: int, time_off_id: int
) -> None:
    time_off = await session.get(DoctorTimeOff, time_off_id)
    if (
        time_off is None or time_off.doctor_id != doctor_id
    ):  # also blocks deleting another doctor's row
        raise HTTPException(404, "Time off not found")
    await session.delete(time_off)
    await session.commit()


# ============================== patients ==============================


async def list_patients(
    session: AsyncSession, search: str | None, page: int, page_size: int
) -> schemas.Page[schemas.PatientOut]:
    filters = []
    if search:
        like = f"%{search.strip()}%"
        filters.append(
            or_(
                Patient.full_name.ilike(like),
                Patient.phone.ilike(like),
                Patient.email.ilike(like),
            )
        )

    total = (
        await session.execute(select(func.count(Patient.id)).where(*filters))
    ).scalar_one()

    # Correlated subquery: how many appointments each patient has
    appt_count = (
        select(func.count(Appointment.id))
        .where(Appointment.patient_id == Patient.id)
        .correlate(Patient)
        .scalar_subquery()
    )
    rows = (
        await session.execute(
            select(Patient, appt_count)
            .where(*filters)
            .order_by(Patient.created_at.desc())
            .limit(page_size)
            .offset((page - 1) * page_size)
        )
    ).all()

    items = []
    for patient, count in rows:
        out = schemas.PatientOut.model_validate(patient)
        out.appointments_count = count
        items.append(out)
    return schemas.Page[schemas.PatientOut](
        items=items, total=total, page=page, page_size=page_size
    )


# ============================== appointments ==============================


async def list_appointments(
    session: AsyncSession,
    *,
    date_from: date | None,
    date_to: date | None,
    doctor_id: int | None,
    patient_id: int | None,
    status: AppointmentStatus | None,
    search: str | None,
    ascending: bool,
    page: int,
    page_size: int,
) -> schemas.Page[schemas.AppointmentAdminOut]:
    # Build the filters once and reuse them for both the count and the page query
    filters = []
    if date_from:
        filters.append(Appointment.start_at >= _day_start(date_from))
    if date_to:  # inclusive: up to the end of that local day
        filters.append(Appointment.start_at < _day_start(date_to + timedelta(days=1)))
    if doctor_id:
        filters.append(Appointment.doctor_id == doctor_id)
    if patient_id:
        filters.append(Appointment.patient_id == patient_id)
    if status:
        filters.append(Appointment.status == status)
    if search:
        like = f"%{search.strip()}%"
        filters.append(or_(Patient.full_name.ilike(like), Patient.phone.ilike(like)))

    total = (
        await session.execute(
            select(func.count(Appointment.id))
            .select_from(Appointment)
            .join(Appointment.patient)
            .where(*filters)
        )
    ).scalar_one()

    order = Appointment.start_at.asc() if ascending else Appointment.start_at.desc()
    rows = await session.execute(
        select(Appointment)
        .join(Appointment.patient)
        .join(Appointment.doctor)
        # contains_eager: reuse the joins above to fill patient/doctor (no extra queries)
        .options(
            contains_eager(Appointment.patient), contains_eager(Appointment.doctor)
        )
        .where(*filters)
        .order_by(order)
        .limit(page_size)
        .offset((page - 1) * page_size)
    )
    items = [
        schemas.AppointmentAdminOut.model_validate(a) for a in rows.scalars().all()
    ]
    return schemas.Page[schemas.AppointmentAdminOut](
        items=items, total=total, page=page, page_size=page_size
    )


async def update_appointment_status(
    session: AsyncSession, appointment_id: int, data: schemas.AppointmentStatusUpdate
) -> schemas.AppointmentAdminOut:
    result = await session.execute(
        select(Appointment)
        .where(Appointment.id == appointment_id)
        .options(joinedload(Appointment.patient), joinedload(Appointment.doctor))
    )
    appt = result.scalar_one_or_none()
    if appt is None:
        raise HTTPException(404, "Appointment not found")
    if appt.status != S.BOOKED:
        raise HTTPException(409, f"This appointment is already {appt.status.value}.")

    new_status = S(data.status)
    now = datetime.now(UTC)
    if new_status in (S.COMPLETED, S.NO_SHOW) and appt.start_at > now:
        raise HTTPException(
            409, f"A future appointment can't be marked {new_status.value}."
        )

    appt.status = new_status
    if new_status == S.CANCELLED:
        appt.cancelled_at = now
        appt.cancel_reason = data.cancel_reason or "Cancelled by the clinic"
    await session.commit()
    return schemas.AppointmentAdminOut.model_validate(appt)


# ============================== stats ==============================


async def overview(session: AsyncSession) -> schemas.StatsOverview:
    now = datetime.now(UTC)
    today = datetime.now(CLINIC_TZ).date()
    day_start, day_end = _day_start(today), _day_start(today + timedelta(days=1))
    last_30 = now - timedelta(days=30)

    in_today = (Appointment.start_at >= day_start, Appointment.start_at < day_end)
    in_last_30 = (Appointment.start_at >= last_30, Appointment.start_at < now)

    async def count_appts(*conditions) -> int:
        result = await session.execute(
            select(func.count(Appointment.id)).where(*conditions)
        )
        return result.scalar_one()

    fees = (
        await session.execute(
            select(func.coalesce(func.sum(Appointment.fee_charged), 0)).where(
                Appointment.status == S.COMPLETED, *in_last_30
            )
        )
    ).scalar_one()

    busiest = (
        await session.execute(
            select(Doctor.id, Doctor.full_name, func.count(Appointment.id))
            .join(Appointment, Appointment.doctor_id == Doctor.id)
            .where(Appointment.status.in_([S.BOOKED, S.COMPLETED]), *in_last_30)
            .group_by(Doctor.id, Doctor.full_name)
            .order_by(func.count(Appointment.id).desc())
            .limit(5)
        )
    ).all()

    # Appointments per LOCAL day for the last 14 days.
    # literal_column inlines the zone name as a constant. With a normal bind parameter,
    # Postgres sees the SELECT and GROUP BY expressions as different and refuses to run.
    local_day = cast(
        func.timezone(literal_column(f"'{CLINIC_TZ_NAME}'"), Appointment.start_at), Date
    )
    first_day = today - timedelta(days=13)
    per_day = dict(
        (
            await session.execute(
                select(local_day, func.count(Appointment.id))
                .where(
                    Appointment.status != S.CANCELLED,
                    Appointment.start_at >= _day_start(first_day),
                    Appointment.start_at < day_end,
                )
                .group_by(local_day)
            )
        ).all()
    )

    return schemas.StatsOverview(
        today_total=await count_appts(Appointment.status != S.CANCELLED, *in_today),
        today_booked=await count_appts(Appointment.status == S.BOOKED, *in_today),
        upcoming_7_days=await count_appts(
            Appointment.status == S.BOOKED,
            Appointment.start_at >= now,
            Appointment.start_at < now + timedelta(days=7),
        ),
        completed_last_30_days=await count_appts(
            Appointment.status == S.COMPLETED, *in_last_30
        ),
        cancelled_last_30_days=await count_appts(
            Appointment.status == S.CANCELLED, *in_last_30
        ),
        no_show_last_30_days=await count_appts(
            Appointment.status == S.NO_SHOW, *in_last_30
        ),
        completed_fees_last_30_days=float(fees),
        total_patients=(
            await session.execute(select(func.count(Patient.id)))
        ).scalar_one(),
        new_patients_last_30_days=(
            await session.execute(
                select(func.count(Patient.id)).where(Patient.created_at >= last_30)
            )
        ).scalar_one(),
        active_doctors=(
            await session.execute(
                select(func.count(Doctor.id)).where(Doctor.is_active.is_(True))
            )
        ).scalar_one(),
        busiest_doctors=[
            schemas.DoctorLoad(doctor_id=i, doctor_name=name, appointments=n)
            for i, name, n in busiest
        ],
        daily_counts=[
            schemas.DailyCount(date=d, count=per_day.get(d, 0))
            for d in (first_day + timedelta(days=i) for i in range(14))
        ],
    )
