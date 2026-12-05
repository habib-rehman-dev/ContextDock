import functools
import logging
from datetime import date, datetime
from typing import Annotated

from fastmcp import FastMCP  # the standalone fastmcp package
from pydantic import Field

from api.src.core.database import AsyncSessionLocal
from api.src.services import appointment_service, catalog_service, doctor_service, patient_service
from api.src.services import (
    slot_service,
)
from api.src.services.exceptions import ClinicError

# logging writes to STDERR, which is safe. Never print() in this file:
# over stdio, stdout is the protocol channel and a stray print breaks the connection.
logger = logging.getLogger("clinic.mcp")

# Server-level guidance. Clients pass this to the model once, so put the
# overall workflow and the global rules here instead of repeating them in every tool.
INSTRUCTIONS = """
Clinic appointment system. Typical flow:
1. Identify the patient with find_patient_by_phone. If not found, collect their details and call register_patient.
2. Find a doctor with search_doctors. If unsure of specialty/condition names, call list_specialties_and_conditions first.
3. Find a time with get_available_slots (a specific date) or find_next_available_slots (earliest options).
4. Show the patient the doctor, time and fee, and get their explicit confirmation.
5. Call book_appointment.
To change a booking use reschedule_appointment; to remove one use cancel_appointment.

Rules:
- Never invent ids, dates or times. Ids come from tool results; times must be copied exactly from a returned slot.
- Every tool returns ok=true or ok=false. If ok=false, read 'error', explain it simply to the patient and offer a next step.
- You may not diagnose or give medical advice. Only help find doctors and manage appointments.
"""

mcp = FastMCP(name="clinic", instructions=INSTRUCTIONS)


# ---------- reusable, self-explaining parameter types ----------
PatientId = Annotated[
    int,
    Field(
        description="Patient's numeric id. Take it ONLY from find_patient_by_phone or register_patient results. Never guess it."
    ),
]
DoctorId = Annotated[
    int,
    Field(
        description="Doctor's numeric id. Take it ONLY from search_doctors results. Never guess it."
    ),
]
AppointmentId = Annotated[
    int,
    Field(
        description="Appointment's numeric id, from list_patient_appointments or book_appointment results."
    ),
]
SlotStart = Annotated[
    datetime,
    Field(
        description="Exact slot start copied from a slot returned by get_available_slots or find_next_available_slots, e.g. 2026-12-07T09:00:00+05:00. Do not modify or invent it."
    ),
]


def safe(fn):
    """Wrap every tool in one consistent response envelope:
       success -> {"ok": True, ...data}     failure -> {"ok": False, "error_type", "error"}
    functools.wraps keeps the signature/annotations so FastMCP builds the right schema."""

    @functools.wraps(fn)
    async def wrapper(*args, **kwargs):
        try:
            result = await fn(*args, **kwargs)
            return {"ok": True, **result}
        except ClinicError as e:  # expected business errors
            return {"ok": False, "error_type": type(e).__name__, "error": str(e)}
        except Exception:  # bugs: log details, give the agent a safe message
            logger.exception("Unexpected error in tool %s", fn.__name__)
            return {
                "ok": False,
                "error_type": "InternalError",
                "error": "Something went wrong on our side. Please try again.",
            }

    return wrapper


# ====================== DISCOVERY (read-only) ======================


@mcp.tool(
    name="list_specialties_and_conditions",
    tags={"discovery"},
    annotations={"readOnlyHint": True},
)
@safe
async def list_specialties_and_conditions() -> dict:
    """List every medical specialty and the conditions each one treats.

    USE WHEN: you are unsure which specialty fits the patient's problem, or need exact names to filter doctors.
    DO NOT USE: to find actual doctors (use search_doctors).
    RETURNS: specialties, each with its conditions.
    NEXT: pass a specialty or condition name to search_doctors.
    """
    async with AsyncSessionLocal() as session:
        return {"specialties": await catalog_service.list_specialties(session)}


@mcp.tool(name="search_doctors", tags={"discovery"}, annotations={"readOnlyHint": True})
@safe
async def search_doctors(
    specialty: Annotated[
        str | None,
        Field(description="Specialty name, e.g. 'Cardiology'. Partial match is fine."),
    ] = None,
    condition: Annotated[
        str | None,
        Field(
            description="A condition the doctor treats, e.g. 'acne'. Partial match is fine."
        ),
    ] = None,
    max_fee: Annotated[
        float | None,
        Field(description="Maximum consultation fee the patient will pay."),
    ] = None,
) -> dict:
    """Find active doctors, cheapest first. All filters are optional and combine with AND.

    USE WHEN: the patient wants a doctor by specialty, condition or budget.
    DO NOT USE: to see a doctor's free times (use get_available_slots).
    RETURNS: doctors with id, name, specialty, conditions treated, fee and visit length.
    NEXT: take a doctor 'id' and call get_available_slots or find_next_available_slots.
    """
    async with AsyncSessionLocal() as session:
        doctors = await doctor_service.search_doctors(
            session, specialty, condition, max_fee
        )
    data: dict = {"count": len(doctors), "doctors": doctors}
    if not doctors:
        data["note"] = (
            "No doctors matched. Try fewer filters, or call list_specialties_and_conditions for valid names."
        )
    return data


@mcp.tool(
    name="get_doctor_weekly_schedule",
    tags={"discovery"},
    annotations={"readOnlyHint": True},
)
@safe
async def get_doctor_weekly_schedule(doctor_id: DoctorId) -> dict:
    """Show a doctor's general weekly working days and hours, plus their profile and fee.

    USE WHEN: the patient asks 'which days does Dr X work?' or 'what are their hours?'.
    DO NOT USE: to book or to see bookable times. This is the usual pattern only and ignores
    existing bookings and leave. For real free times use get_available_slots.
    """
    async with AsyncSessionLocal() as session:
        return await doctor_service.get_doctor_schedule(session, doctor_id)


@mcp.tool(
    name="get_available_slots", tags={"discovery"}, annotations={"readOnlyHint": True}
)
@safe
async def get_available_slots(
    doctor_id: DoctorId,
    day: Annotated[
        date,
        Field(
            description="The calendar date to check, format YYYY-MM-DD, e.g. 2026-12-07."
        ),
    ],
) -> dict:
    """List the free, bookable appointment slots for one doctor on ONE specific date.

    USE WHEN: the patient names a date or day ('Monday', 'tomorrow'). Convert it to a real date first.
    DO NOT USE: when the patient just wants the earliest option (use find_next_available_slots).
    RETURNS: slots, each with 'start' and 'end' in the doctor's local time, plus the fee.
    NEXT: after the patient picks a slot and confirms, call book_appointment with that exact 'start'.
    """
    async with AsyncSessionLocal() as session:
        data = await slot_service.get_available_slots(session, doctor_id, day)
    if not data["slots"]:
        data["note"] = (
            "No free slots on this date: the doctor may not work that day, it may be fully booked, "
            "or it is in the past. Try another date or use find_next_available_slots."
        )
    return data


@mcp.tool(
    name="find_next_available_slots",
    tags={"discovery"},
    annotations={"readOnlyHint": True},
)
@safe
async def find_next_available_slots(
    doctor_id: DoctorId,
    from_day: Annotated[
        date | None,
        Field(
            description="Start searching from this date (YYYY-MM-DD). Defaults to today."
        ),
    ] = None,
    limit: Annotated[
        int, Field(ge=1, le=20, description="How many slots to return (1-20).")
    ] = 5,
) -> dict:
    """Find the EARLIEST free slots for a doctor, searching up to 14 days ahead.

    USE WHEN: the patient says 'earliest', 'soonest', 'any day' or gives no date.
    DO NOT USE: when the patient gave a specific date (use get_available_slots).
    RETURNS: the next free slots in time order, plus the fee.
    NEXT: after the patient picks a slot and confirms, call book_appointment with that exact 'start'.
    """
    async with AsyncSessionLocal() as session:
        data = await slot_service.find_next_available_slots(
            session, doctor_id, from_day, 14, limit
        )
    if not data["slots"]:
        data["note"] = (
            "No free slots in the next 14 days for this doctor. Suggest another doctor."
        )
    return data


# ====================== PATIENT ======================


@mcp.tool(
    name="find_patient_by_phone", tags={"patient"}, annotations={"readOnlyHint": True}
)
@safe
async def find_patient_by_phone(
    phone: Annotated[
        str,
        Field(
            description="Patient's phone number in any format, e.g. 0300-1234567 or +923001234567."
        ),
    ],
) -> dict:
    """Check whether a patient is already registered, using their phone number.

    USE WHEN: ALWAYS first, before booking, to get the patient_id.
    DO NOT USE: to create a patient (use register_patient).
    RETURNS: 'patient' (with id) or null if not registered.
    NEXT: if null, collect name and details and call register_patient. Otherwise continue with the patient id.
    """
    async with AsyncSessionLocal() as session:
        return {"patient": await patient_service.find_patient_by_phone(session, phone)}


@mcp.tool(
    name="register_patient",
    tags={"patient"},
    annotations={"readOnlyHint": False, "destructiveHint": False},
)
@safe
async def register_patient(
    full_name: Annotated[str, Field(description="Patient's full name.")],
    phone: Annotated[str, Field(description="Patient's phone number. Must be unique.")],
    email: Annotated[
        str | None,
        Field(description="Email address, if the patient wants to give one."),
    ] = None,
    date_of_birth: Annotated[
        date | None, Field(description="Date of birth, YYYY-MM-DD.")
    ] = None,
    gender: Annotated[
        str | None, Field(description="Gender, as the patient states it.")
    ] = None,
    address: Annotated[str | None, Field(description="Home address.")] = None,
) -> dict:
    """Create a NEW patient record. Required before a first booking.

    USE WHEN: find_patient_by_phone returned no patient, and you have at least a name and phone.
    DO NOT USE: if the patient already exists (use find_patient_by_phone) or to edit details (use update_patient_profile).
    RETURNS: the new patient, including 'id'.
    """
    async with AsyncSessionLocal() as session:
        patient = await patient_service.register_patient(
            session, full_name, phone, email, date_of_birth, gender, address
        )
    return {"patient": patient}


@mcp.tool(
    name="update_patient_profile",
    tags={"patient"},
    annotations={"readOnlyHint": False, "idempotentHint": True},
)
@safe
async def update_patient_profile(
    patient_id: PatientId,
    full_name: Annotated[str | None, Field(description="New full name.")] = None,
    email: Annotated[str | None, Field(description="New email.")] = None,
    date_of_birth: Annotated[
        date | None, Field(description="New date of birth, YYYY-MM-DD.")
    ] = None,
    gender: Annotated[str | None, Field(description="New gender.")] = None,
    address: Annotated[str | None, Field(description="New address.")] = None,
) -> dict:
    """Change details of an EXISTING patient. Only the fields you pass are changed.

    USE WHEN: a registered patient wants to correct or add their name, email, birth date, gender or address.
    DO NOT USE: to change the phone number (not supported) or to create a patient (use register_patient).
    """
    async with AsyncSessionLocal() as session:
        patient = await patient_service.update_patient(
            session,
            patient_id,
            full_name=full_name,
            email=email,
            date_of_birth=date_of_birth,
            gender=gender,
            address=address,
        )
    return {"patient": patient}


# ====================== APPOINTMENTS ======================


@mcp.tool(
    name="book_appointment",
    tags={"booking"},
    annotations={
        "readOnlyHint": False,
        "destructiveHint": False,
        "idempotentHint": True,
    },
)
@safe
async def book_appointment(
    patient_id: PatientId,
    doctor_id: DoctorId,
    start: SlotStart,
    reason: Annotated[
        str | None,
        Field(
            description="Short reason for the visit in the patient's own words, e.g. 'skin rash on arm'."
        ),
    ] = None,
) -> dict:
    """Book ONE appointment for a registered patient. This creates a real booking.

    USE WHEN: the patient has chosen a doctor and a specific slot AND has explicitly confirmed
    the doctor, time and fee in the conversation.
    DO NOT USE: before explicit confirmation; for an existing booking (use reschedule_appointment);
    or with a time that did not come from a slot tool.
    RETURNS: the booking, including 'appointment_id'. Calling again with the same patient, doctor and time
    returns the same booking instead of creating a duplicate.
    ERRORS: SlotUnavailable means the slot was taken. Get fresh slots and offer alternatives.
    """
    async with AsyncSessionLocal() as session:
        appt = await appointment_service.book_appointment(
            session, patient_id, doctor_id, start, reason
        )
    return {"appointment": appt}


@mcp.tool(
    name="list_patient_appointments",
    tags={"booking"},
    annotations={"readOnlyHint": True},
)
@safe
async def list_patient_appointments(
    patient_id: PatientId,
    upcoming_only: Annotated[
        bool,
        Field(
            description="true = only future booked appointments; false = full history incl. cancelled."
        ),
    ] = True,
) -> dict:
    """List a patient's appointments, oldest first.

    USE WHEN: the patient asks 'what do I have booked?', or you need an appointment_id to cancel or reschedule.
    DO NOT USE: to look up a single appointment you already have the id for (use get_appointment_details).
    """
    async with AsyncSessionLocal() as session:
        items = await appointment_service.get_patient_appointments(
            session, patient_id, upcoming_only
        )
    return {"count": len(items), "appointments": items}


@mcp.tool(
    name="get_appointment_details", tags={"booking"}, annotations={"readOnlyHint": True}
)
@safe
async def get_appointment_details(
    patient_id: PatientId, appointment_id: AppointmentId
) -> dict:
    """Get the full details and current status of ONE appointment of this patient.

    USE WHEN: the patient asks about a specific booking ('is my 5pm still on?', 'what was the fee?').
    DO NOT USE: to browse all bookings (use list_patient_appointments).
    """
    async with AsyncSessionLocal() as session:
        return {
            "appointment": await appointment_service.get_appointment(
                session, appointment_id, patient_id
            )
        }


@mcp.tool(
    name="reschedule_appointment",
    tags={"booking"},
    annotations={
        "readOnlyHint": False,
        "destructiveHint": False,
        "idempotentHint": False,
    },
)
@safe
async def reschedule_appointment(
    patient_id: PatientId,
    appointment_id: AppointmentId,
    new_start: Annotated[
        datetime,
        Field(
            description="Exact start of the NEW slot, copied from get_available_slots / find_next_available_slots for the SAME doctor."
        ),
    ],
) -> dict:
    """Move an existing upcoming appointment to a new time with the SAME doctor, safely in one step.

    USE WHEN: the patient wants a different time with the same doctor, and has confirmed the new time.
    DO NOT USE: to change doctor (cancel_appointment, then book_appointment with the new doctor),
    or for a brand-new booking (use book_appointment).
    RETURNS: the old appointment id and the new appointment. If the new slot is taken, the original stays untouched.
    """
    async with AsyncSessionLocal() as session:
        return await appointment_service.reschedule_appointment(
            session, appointment_id, patient_id, new_start
        )


@mcp.tool(
    name="cancel_appointment",
    tags={"booking"},
    annotations={
        "readOnlyHint": False,
        "destructiveHint": True,
        "idempotentHint": True,
    },
)
@safe
async def cancel_appointment(
    patient_id: PatientId,
    appointment_id: AppointmentId,
    reason: Annotated[
        str | None, Field(description="Why the patient is cancelling, if they said.")
    ] = None,
) -> dict:
    """Cancel ONE upcoming booked appointment. The slot becomes free for others.

    USE WHEN: the patient clearly asks to cancel and has confirmed which appointment.
    DO NOT USE: to change the time (use reschedule_appointment). Past or already-cancelled bookings cannot be cancelled.
    """
    async with AsyncSessionLocal() as session:
        return {
            "appointment": await appointment_service.cancel_appointment(
                session, appointment_id, patient_id, reason
            )
        }


if __name__ == "__main__":
    import sys

    if "--http" in sys.argv:
        # Runs ONE long-lived server at http://127.0.0.1:8000/mcp for the agent to connect to
        mcp.run(transport="http", host="127.0.0.1", port=8765)
    else:
        mcp.run()  # stdio, still works for the inspector