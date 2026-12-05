
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine
from sqlalchemy.orm import DeclarativeBase

from api.src.core.config import get_settings

settings = get_settings()




Engine = create_async_engine(settings.DATABASE_URL, echo=( bool(not settings.PRODUCTION_MODE)))

AsyncSessionLocal = async_sessionmaker(bind=Engine, expire_on_commit=False)


class Base(DeclarativeBase):
    pass


async def get_db():
    async with AsyncSessionLocal() as session:
        yield session
