import re
from datetime import date

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from api.src.models import Patient
from api.src.services.exceptions import PatientAlreadyExists, PatientNotFound


def normalize_phone(phone: str) -> str:
    """'0300-123 4567' and '+92 300 1234567' both become '03001234567'."""
    digits = re.sub(r"\D", "", phone)       # keep digits only
    if digits.startswith("92") and len(digits) == 12:
        digits = "0" + digits[2:]           # +92 300... -> 0300...
    return digits


def _to_dict(p: Patient) -> dict:
    """Plain, JSON-safe dict. Tools must never return ORM objects."""
    return {
        "id": p.id,
        "full_name": p.full_name,
        "phone": p.phone,
        "email": p.email,
        "date_of_birth": p.date_of_birth.isoformat() if p.date_of_birth else None,
        "gender": p.gender,
    }


async def find_patient_by_phone(session: AsyncSession, phone: str) -> dict | None:
    result = await session.execute(
        select(Patient).where(Patient.phone == normalize_phone(phone))
    )
    patient = result.scalar_one_or_none()
    return _to_dict(patient) if patient else None


async def get_patient(session: AsyncSession, patient_id: int) -> Patient:
    """Internal helper (returns the ORM object) used by other services."""
    patient = await session.get(Patient, patient_id)
    if patient is None:
        raise PatientNotFound(f"No patient with id {patient_id}. Register the patient first.")
    return patient


async def register_patient(
    session: AsyncSession,
    full_name: str,
    phone: str,
    email: str | None = None,
    date_of_birth: date | None = None,
    gender: str | None = None,
    address: str | None = None,
) -> dict:
    phone = normalize_phone(phone)

    # 1st defence: friendly pre-check
    if await find_patient_by_phone(session, phone):
        raise PatientAlreadyExists(f"A patient with phone {phone} is already registered.")

    patient = Patient(
        full_name=full_name.strip(),
        phone=phone,
        email=email,
        date_of_birth=date_of_birth,
        gender=gender,
        address=address,
    )
    session.add(patient)
    try:
        await session.commit()
    except IntegrityError:
        # 2nd defence: two requests raced, or the email is already taken
        await session.rollback()
        raise PatientAlreadyExists("This phone number or email is already registered.")

    await session.refresh(patient)  # loads id + created_at
    return _to_dict(patient)


# Fields a patient may change. Phone is NOT here: it is the identity key.
UPDATABLE_FIELDS = {"full_name", "email", "date_of_birth", "gender", "address"}


async def update_patient(session: AsyncSession, patient_id: int, **fields) -> dict:
    patient = await get_patient(session, patient_id)

    for key, value in fields.items():
        if key in UPDATABLE_FIELDS and value is not None:   # None = "not provided", skip it
            setattr(patient, key, value.strip() if isinstance(value, str) else value)

    try:
        await session.commit()
    except IntegrityError:
        await session.rollback()
        raise PatientAlreadyExists("That email is already used by another patient.")

    await session.refresh(patient)
    return _to_dict(patient)