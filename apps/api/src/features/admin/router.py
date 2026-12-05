from datetime import date
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, Response

from api.src.core.config import get_settings
from api.src.features.admin import schemas
from api.src.features.admin import service
from api.src.features.admin.deps import CurrentUserDep, SessionDep, require_admin
from api.src.features.admin.security import create_access_token
from api.src.models import AppointmentStatus

settings = get_settings()

router = APIRouter(prefix="/admin")

# ---------------- auth (no admin needed: this is how you GET a token) ----------------
auth_router = APIRouter(prefix="/auth", tags=["admin-auth"])


@auth_router.post("/login", response_model=schemas.TokenOut)
async def login(body: schemas.LoginRequest, session: SessionDep):
    user = await service.authenticate(session, body.email, body.password)
    if user is None:
        # Same message for 'wrong email' and 'wrong password': never reveal which
        raise HTTPException(401, "Invalid email or password")
    return schemas.TokenOut(
        access_token=create_access_token(user.id, user.role),
        expires_in=settings.ADMIN_JWT_EXPIRE_MINUTES * 60,
        user=schemas.MeOut.model_validate(user),
    )


@auth_router.get("/me", response_model=schemas.MeOut)
async def me(user: CurrentUserDep):
    return user


# ---------------- everything below requires a logged-in ADMIN ----------------
api = APIRouter(dependencies=[Depends(require_admin)], tags=["admin"])

# --- catalog ---
@api.get("/specialties", response_model=list[schemas.SpecialtyWithConditions])
async def list_specialties(session: SessionDep):
    return await service.list_specialties(session)


@api.post("/specialties", response_model=schemas.SpecialtyOut, status_code=201)
async def create_specialty(body: schemas.SpecialtyCreate, session: SessionDep):
    return await service.create_specialty(session, body)


@api.post("/conditions", response_model=schemas.ConditionOut, status_code=201)
async def create_condition(body: schemas.ConditionCreate, session: SessionDep):
    return await service.create_condition(session, body)


# --- doctors ---
@api.get("/doctors", response_model=list[schemas.DoctorOut])
async def list_doctors(
    session: SessionDep,
    search: str | None = None,
    is_active: bool | None = None,
):
    return await service.list_doctors(session, search, is_active)


@api.post("/doctors", response_model=schemas.DoctorOut, status_code=201)
async def create_doctor(body: schemas.DoctorCreate, session: SessionDep):
    return await service.create_doctor(session, body)


@api.get("/doctors/{doctor_id}", response_model=schemas.DoctorOut)
async def get_doctor(doctor_id: int, session: SessionDep):
    return await service.get_doctor(session, doctor_id)


@api.patch("/doctors/{doctor_id}", response_model=schemas.DoctorOut)
async def update_doctor(doctor_id: int, body: schemas.DoctorUpdate, session: SessionDep):
    return await service.update_doctor(session, doctor_id, body)


# --- weekly schedule ---
@api.get("/doctors/{doctor_id}/availability", response_model=list[schemas.AvailabilityOut])
async def get_availability(doctor_id: int, session: SessionDep):
    return await service.get_availability(session, doctor_id)


@api.put("/doctors/{doctor_id}/availability", response_model=list[schemas.AvailabilityOut])
async def replace_availability(doctor_id: int, body: schemas.AvailabilityReplace, session: SessionDep):
    return await service.replace_availability(session, doctor_id, body)


# --- time off ---
@api.get("/doctors/{doctor_id}/time-off", response_model=list[schemas.TimeOffOut])
async def list_time_off(doctor_id: int, session: SessionDep, include_past: bool = False):
    return await service.list_time_off(session, doctor_id, include_past)


@api.post("/doctors/{doctor_id}/time-off", response_model=schemas.TimeOffCreatedOut, status_code=201)
async def add_time_off(doctor_id: int, body: schemas.TimeOffCreate, session: SessionDep):
    return await service.add_time_off(session, doctor_id, body)


@api.delete("/doctors/{doctor_id}/time-off/{time_off_id}", status_code=204)
async def delete_time_off(doctor_id: int, time_off_id: int, session: SessionDep):
    await service.delete_time_off(session, doctor_id, time_off_id)
    return Response(status_code=204)


# --- patients ---
@api.get("/patients", response_model=schemas.Page[schemas.PatientOut])
async def list_patients(
    session: SessionDep,
    search: str | None = None,
    page: Annotated[int, Query(ge=1)] = 1,
    page_size: Annotated[int, Query(ge=1, le=100)] = 20,
):
    return await service.list_patients(session, search, page, page_size)


# --- appointments ---
@api.get("/appointments", response_model=schemas.Page[schemas.AppointmentAdminOut])
async def list_appointments(
    session: SessionDep,
    date_from: Annotated[date | None, Query(description="Clinic-local date, inclusive")] = None,
    date_to: Annotated[date | None, Query(description="Clinic-local date, inclusive")] = None,
    doctor_id: int | None = None,
    patient_id: int | None = None,
    status: AppointmentStatus | None = None,
    search: Annotated[str | None, Query(description="Patient name or phone")] = None,
    ascending: bool = False,
    page: Annotated[int, Query(ge=1)] = 1,
    page_size: Annotated[int, Query(ge=1, le=100)] = 20,
):
    return await service.list_appointments(
        session, date_from=date_from, date_to=date_to, doctor_id=doctor_id, patient_id=patient_id,
        status=status, search=search, ascending=ascending, page=page, page_size=page_size,
    )


@api.patch("/appointments/{appointment_id}/status", response_model=schemas.AppointmentAdminOut)
async def update_appointment_status(
    appointment_id: int, body: schemas.AppointmentStatusUpdate, session: SessionDep
):
    return await service.update_appointment_status(session, appointment_id, body)


# --- dashboard numbers ---
@api.get("/stats/overview", response_model=schemas.StatsOverview)
async def stats_overview(session: SessionDep):
    return await service.overview(session)


router.include_router(auth_router)
router.include_router(api)