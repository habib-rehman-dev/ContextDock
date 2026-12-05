import asyncio
from datetime import time

from sqlalchemy import select

from api.src.core.database import AsyncSessionLocal
from api.src.models import Condition, Doctor, DoctorAvailability, Specialty


def blocks(days: list[int], ranges: list[tuple[time, time]]) -> list[DoctorAvailability]:
    """Helper: one availability row per (day, time range). 0 = Monday."""
    return [
        DoctorAvailability(day_of_week=d, start_time=s, end_time=e)
        for d in days
        for s, e in ranges
    ]


async def seed() -> None:
    async with AsyncSessionLocal() as session:
        if (await session.execute(select(Specialty).limit(1))).scalar_one_or_none():
            print("Already seeded, skipping.")
            return

        cardio = Specialty(name="Cardiology", description="Heart and blood vessels")
        derm = Specialty(name="Dermatology", description="Skin, hair and nails")

        hypertension = Condition(name="Hypertension", specialty=cardio)
        chest_pain = Condition(name="Chest Pain", specialty=cardio)
        acne = Condition(name="Acne", specialty=derm)
        rash = Condition(name="Skin Rash", specialty=derm)

        ayesha = Doctor(
            full_name="Dr. Ayesha Khan", email="ayesha@clinic.test", specialty=cardio,
            consultation_fee=3000, experience_years=12, slot_minutes=30,
            conditions=[hypertension, chest_pain],
            availability=blocks([0, 2], [(time(9), time(13)), (time(17), time(20))]),  # Mon, Wed
        )
        bilal = Doctor(
            full_name="Dr. Bilal Ahmed", email="bilal@clinic.test", specialty=cardio,
            consultation_fee=2500, experience_years=8, slot_minutes=20,
            conditions=[hypertension],
            availability=blocks([1, 3], [(time(10), time(14))]),  # Tue, Thu
        )
        sara = Doctor(
            full_name="Dr. Sara Malik", email="sara@clinic.test", specialty=derm,
            consultation_fee=2000, experience_years=6, slot_minutes=30,
            conditions=[acne, rash],
            availability=blocks([0, 1, 2, 3, 4], [(time(15), time(19))]),  # Mon-Fri
        )

        session.add_all([ayesha, bilal, sara])
        await session.commit()
        print("Seeded 2 specialties, 4 conditions, 3 doctors.")


if __name__ == "__main__":
    asyncio.run(seed())