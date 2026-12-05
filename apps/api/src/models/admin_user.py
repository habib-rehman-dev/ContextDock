from sqlalchemy import Boolean, CheckConstraint, ForeignKey, String
from sqlalchemy.orm import Mapped, mapped_column

from api.src.core.database import Base
from api.src.models.mixins import CreatedAtMixin, IdMixin


class AdminUser(IdMixin, CreatedAtMixin, Base):
    """A person who can log into the dashboard."""

    __tablename__ = "admin_users"
    __table_args__ = (CheckConstraint("role IN ('admin', 'doctor')", name="ck_admin_users_role"),)

    email: Mapped[str] = mapped_column(String(255), unique=True, nullable=False)
    password_hash: Mapped[str] = mapped_column(String(255), nullable=False)  # NEVER the real password
    full_name: Mapped[str] = mapped_column(String(150), nullable=False)

    # 'admin' sees everything. 'doctor' (later) will see only their own data.
    role: Mapped[str] = mapped_column(String(20), nullable=False, default="admin", server_default="admin")
    doctor_id: Mapped[int | None] = mapped_column(
        ForeignKey("doctors.id", ondelete="SET NULL"), nullable=True
    )

    # Switch off a login without deleting it
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True, server_default="true")