from collections.abc import AsyncIterator
from typing import Annotated

import jwt
from fastapi import Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.ext.asyncio import AsyncSession

from api.src.core.database import AsyncSessionLocal
from api.src.features.admin.security import decode_access_token
from api.src.models import AdminUser


async def get_session() -> AsyncIterator[AsyncSession]:
    """One DB session per request; closed automatically afterwards."""
    async with AsyncSessionLocal() as session:
        yield session


SessionDep = Annotated[AsyncSession, Depends(get_session)]

# auto_error=False so WE return a clean 401 instead of FastAPI's default 403
bearer = HTTPBearer(auto_error=False)


async def get_current_user(
    creds: Annotated[HTTPAuthorizationCredentials | None, Depends(bearer)],
    session: SessionDep,
) -> AdminUser:
    """Reads 'Authorization: Bearer <token>' and returns the logged-in user."""
    unauthorized = HTTPException(401, "Not authenticated")
    if creds is None:
        raise unauthorized
    try:
        payload = decode_access_token(creds.credentials)
        user_id = int(payload["sub"])
    except (jwt.PyJWTError, KeyError, ValueError):
        raise unauthorized

    # Load the user on EVERY request: deactivating a user takes effect immediately,
    # even though their token is still technically valid.
    user = await session.get(AdminUser, user_id)
    if user is None or not user.is_active:
        raise unauthorized
    return user


async def require_admin(user: Annotated[AdminUser, Depends(get_current_user)]) -> AdminUser:
    if user.role != "admin":
        raise HTTPException(403, "Admin access required")
    return user


CurrentUserDep = Annotated[AdminUser, Depends(get_current_user)]