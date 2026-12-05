from datetime import UTC, datetime, timedelta

import jwt
from pwdlib import PasswordHash

from api.src.core.config import get_settings

settings = get_settings()
ALGORITHM = "HS256"

_hasher = (
    PasswordHash.recommended()
)  # Argon2: slow on purpose, so brute-forcing is expensive


def hash_password(plain: str) -> str:
    return _hasher.hash(plain)


def verify_password(plain: str, hashed: str) -> bool:
    return _hasher.verify(plain, hashed)


# Used when the email doesn't exist, so login takes the same time either way
# (otherwise an attacker could discover which emails are registered by timing).
DUMMY_HASH = _hasher.hash("timing-equaliser")


def create_access_token(user_id: int, role: str) -> str:
    now = datetime.now(UTC)
    payload = {
        "sub": str(user_id),  # whose token this is (must be a string)
        "role": role,
        "iat": now,
        "exp": now + timedelta(minutes=settings.ADMIN_JWT_EXPIRE_MINUTES),
    }
    return jwt.encode(payload, settings.ADMIN_JWT_SECRET, algorithm=ALGORITHM)


def decode_access_token(token: str) -> dict:
    """Raises jwt.PyJWTError if the token is forged, malformed or expired."""
    return jwt.decode(token, settings.ADMIN_JWT_SECRET, algorithms=[ALGORITHM])
