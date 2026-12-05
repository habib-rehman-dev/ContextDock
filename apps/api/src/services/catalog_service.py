from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from api.src.models import Specialty


async def list_specialties(session: AsyncSession) -> list[dict]:
    """All specialties with the conditions each one covers.
    The agent uses this to map 'my skin is itchy' -> a real specialty name."""
    result = await session.execute(
        select(Specialty).options(selectinload(Specialty.conditions)).order_by(Specialty.name)
    )
    return [
        {
            "specialty": s.name,
            "description": s.description,
            "conditions": sorted(c.name for c in s.conditions),
        }
        for s in result.scalars().all()
    ]