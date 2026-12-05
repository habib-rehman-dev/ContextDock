import asyncio
import getpass

from sqlalchemy import select

from api.src.core.database import AsyncSessionLocal
from api.src.features.admin.security import hash_password
from api.src.models import AdminUser


async def main() -> None:
    email = input("Admin email: ").strip().lower()
    full_name = input("Full name: ").strip()
    password = getpass.getpass("Password (min 10 characters): ")
    if len(password) < 10:
        print("Password too short.")
        return
    if password != getpass.getpass("Repeat password: "):
        print("Passwords do not match.")
        return

    async with AsyncSessionLocal() as session:
        exists = (await session.execute(select(AdminUser).where(AdminUser.email == email))).scalar_one_or_none()
        if exists:
            print("An admin with that email already exists.")
            return
        session.add(
            AdminUser(email=email, full_name=full_name, password_hash=hash_password(password), role="admin")
        )
        await session.commit()
        print(f"Admin {email} created.")


if __name__ == "__main__":
    asyncio.run(main())