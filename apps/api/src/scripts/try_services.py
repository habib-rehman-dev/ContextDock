import asyncio
from datetime import date, datetime, timedelta

from api.src.core.database import AsyncSessionLocal
from api.src.services import appointment_service, doctor_service, patient_service
from api.src.services import (
    slot_service,
)
from api.src.services.exceptions import ClinicError


def next_weekday(weekday: int) -> date:
    """Next date (after today) that falls on the given weekday, 0 = Monday."""
    d = date.today() + timedelta(days=1)
    while d.weekday() != weekday:
        d += timedelta(days=1)
    return d


async def main() -> None:
    async with AsyncSessionLocal() as s:
        print("search cardiology <= 3000:")
        docs = await doctor_service.search_doctors(s, specialty="cardio", max_fee=3000)
        for d in docs:
            print("  ", d)

        print("schedule of doctor 1:")
        print("  ", await doctor_service.get_doctor_schedule(s, 1))

        monday = next_weekday(0)
        slots = await slot_service.get_available_slots(s, 1, monday)
        print(f"{monday} slots:", len(slots["slots"]), "first:", slots["slots"][0])

        # Register (or reuse) a patient
        phone = "0300-1234567"
        patient = await patient_service.find_patient_by_phone(s, phone)
        if not patient:
            patient = await patient_service.register_patient(s, "Test Patient", phone)
        print("patient:", patient)

        # Book the first slot, then try the same slot again -> must fail cleanly
        start = datetime.fromisoformat(slots["slots"][0]["start"])
        booked = await appointment_service.book_appointment(
            s, patient["id"], 1, start, "checkup", "key-1"
        )
        print("booked:", booked)

        try:
            await appointment_service.book_appointment(
                s, patient["id"], 1, start, "again", "key-2"
            )
        except ClinicError as e:
            print("expected error:", type(e).__name__, "-", e)

        # Same idempotency key twice -> same booking, no duplicate
        again = await appointment_service.book_appointment(
            s, patient["id"], 1, start, "retry", "key-1"
        )
        print(
            "idempotent retry same id:",
            again["appointment_id"] == booked["appointment_id"],
        )

        print(
            "my appointments:",
            await appointment_service.get_patient_appointments(s, patient["id"]),
        )
        print(
            "cancel:",
            await appointment_service.cancel_appointment(
                s, booked["appointment_id"], patient["id"], "changed plans"
            ),
        )


asyncio.run(main())
