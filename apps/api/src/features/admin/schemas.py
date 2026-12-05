from datetime import date, datetime, time
from typing import Annotated, Generic, Literal, TypeVar
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from pydantic import (
    BaseModel,
    BeforeValidator,
    ConfigDict,
    Field,
    field_validator,
    model_validator,
)

from api.src.models.enums import AppointmentStatus

T = TypeVar("T")

# DB money columns are Decimal; the UI wants plain numbers
Money = Annotated[float, BeforeValidator(float)]


class ORM(BaseModel):
    """Base for response models: lets Pydantic read SQLAlchemy objects directly."""

    model_config = ConfigDict(from_attributes=True)


class Page(BaseModel, Generic[T]):
    items: list[T]
    total: int
    page: int
    page_size: int


# ---------- auth ----------
class LoginRequest(BaseModel):
    email: str = Field(min_length=3, max_length=255)
    password: str = Field(min_length=1, max_length=200)

    @field_validator("email")
    @classmethod
    def normalise_email(cls, v: str) -> str:
        return v.strip().lower()


class MeOut(ORM):
    id: int
    email: str
    full_name: str
    role: Literal["admin", "doctor"]
    doctor_id: int | None


class TokenOut(BaseModel):
    access_token: str
    token_type: str = "bearer"
    expires_in: int  # seconds; the frontend uses it as the cookie lifetime
    user: MeOut


# ---------- specialties / conditions ----------
class ConditionOut(ORM):
    id: int
    name: str
    specialty_id: int | None


class SpecialtyOut(ORM):
    id: int
    name: str
    description: str | None


class SpecialtyWithConditions(SpecialtyOut):
    conditions: list[ConditionOut]


class SpecialtyCreate(BaseModel):
    name: str = Field(min_length=2, max_length=100)
    description: str | None = None


class ConditionCreate(BaseModel):
    name: str = Field(min_length=2, max_length=150)
    specialty_id: int | None = None


# ---------- doctors ----------
def _blank_to_none(v):
    """HTML forms send '' for empty fields; store NULL instead."""
    return None if isinstance(v, str) and not v.strip() else v


def _check_timezone(v: str | None) -> str | None:
    if v is None:
        return v
    try:
        ZoneInfo(v)
    except (ZoneInfoNotFoundError, ValueError):
        raise ValueError("Unknown timezone. Use a name like Asia/Karachi")
    return v


class DoctorOut(ORM):
    id: int
    full_name: str
    email: str | None
    phone: str | None
    specialty: SpecialtyOut
    conditions: list[ConditionOut]
    bio: str | None
    experience_years: int | None
    consultation_fee: Money
    slot_minutes: int
    timezone: str
    is_active: bool
    created_at: datetime


class DoctorCreate(BaseModel):
    full_name: str = Field(min_length=2, max_length=150)
    email: str | None = Field(None, max_length=255)
    phone: str | None = Field(None, max_length=30)
    specialty_id: int
    bio: str | None = None
    experience_years: int | None = Field(None, ge=0, le=80)
    consultation_fee: float = Field(ge=0)
    slot_minutes: int = Field(30, ge=5, le=240)
    timezone: str = "Asia/Karachi"
    condition_ids: list[int] = []
    is_active: bool = True

    _blank = field_validator("email", "phone", "bio", mode="before")(_blank_to_none)
    _tz = field_validator("timezone")(_check_timezone)


class DoctorUpdate(BaseModel):
    """PATCH: every field optional; only the fields the client sends are changed."""

    full_name: str | None = Field(None, min_length=2, max_length=150)
    email: str | None = Field(None, max_length=255)
    phone: str | None = Field(None, max_length=30)
    specialty_id: int | None = None
    bio: str | None = None
    experience_years: int | None = Field(None, ge=0, le=80)
    consultation_fee: float | None = Field(None, ge=0)
    slot_minutes: int | None = Field(None, ge=5, le=240)
    timezone: str | None = None
    condition_ids: list[int] | None = None
    is_active: bool | None = None

    _blank = field_validator("email", "phone", "bio", mode="before")(_blank_to_none)
    _tz = field_validator("timezone")(_check_timezone)


# ---------- weekly availability ----------
class AvailabilityBlock(BaseModel):
    day_of_week: int = Field(ge=0, le=6)  # 0 = Monday ... 6 = Sunday
    start_time: time
    end_time: time

    @model_validator(mode="after")
    def end_after_start(self):
        if self.end_time <= self.start_time:
            raise ValueError("end_time must be after start_time")
        return self


class AvailabilityReplace(BaseModel):
    """The WHOLE weekly schedule. It replaces whatever was there before."""

    blocks: list[AvailabilityBlock]

    @model_validator(mode="after")
    def no_overlaps(self):
        # Overlapping blocks on the same day would produce duplicate slots
        by_day: dict[int, list[AvailabilityBlock]] = {}
        for b in self.blocks:
            by_day.setdefault(b.day_of_week, []).append(b)
        for blocks in by_day.values():
            blocks.sort(key=lambda b: b.start_time)
            for a, b in zip(blocks, blocks[1:]):
                if b.start_time < a.end_time:
                    raise ValueError(
                        "Availability blocks on the same day must not overlap"
                    )
        return self


class AvailabilityOut(ORM):
    id: int
    day_of_week: int
    start_time: time
    end_time: time


# ---------- time off ----------
class TimeOffCreate(BaseModel):
    start_at: datetime
    end_at: datetime
    reason: str | None = Field(None, max_length=255)

    @model_validator(mode="after")
    def valid_range(self):
        if self.start_at.tzinfo is None or self.end_at.tzinfo is None:
            raise ValueError(
                "start_at and end_at must include a timezone offset, e.g. +05:00"
            )
        if self.end_at <= self.start_at:
            raise ValueError("end_at must be after start_at")
        return self


class TimeOffOut(ORM):
    id: int
    doctor_id: int
    start_at: datetime
    end_at: datetime
    reason: str | None


class TimeOffCreatedOut(TimeOffOut):
    # Booked appointments that fall inside the new leave. The admin must handle these.
    conflicting_booked_appointments: int


# ---------- patients ----------
class PatientOut(ORM):
    id: int
    full_name: str
    phone: str
    email: str | None
    date_of_birth: date | None
    gender: str | None
    created_at: datetime
    appointments_count: int = 0


class PatientBrief(ORM):
    id: int
    full_name: str
    phone: str


class DoctorBrief(ORM):
    id: int
    full_name: str


# ---------- appointments ----------
class AppointmentAdminOut(ORM):
    id: int
    patient: PatientBrief
    doctor: DoctorBrief
    start_at: datetime
    end_at: datetime
    status: AppointmentStatus
    reason: str | None
    fee_charged: Money
    cancel_reason: str | None
    created_at: datetime


class AppointmentStatusUpdate(BaseModel):
    status: Literal["completed", "no_show", "cancelled"]
    cancel_reason: str | None = Field(None, max_length=500)


# ---------- stats ----------
class DailyCount(BaseModel):
    date: date
    count: int


class DoctorLoad(BaseModel):
    doctor_id: int
    doctor_name: str
    appointments: int


class StatsOverview(BaseModel):
    today_total: int  # today's appointments, not cancelled
    today_booked: int  # of which still marked 'booked'
    upcoming_7_days: int
    completed_last_30_days: int
    cancelled_last_30_days: int
    no_show_last_30_days: int
    completed_fees_last_30_days: float
    total_patients: int
    new_patients_last_30_days: int
    active_doctors: int
    busiest_doctors: list[DoctorLoad]
    daily_counts: list[DailyCount]  # last 14 days, missing days filled with 0
