import enum


class AppointmentStatus(str, enum.Enum):
    """Allowed appointment states. Inheriting from `str` means the value
    behaves like a normal string (e.g. it serializes to JSON cleanly)."""

    BOOKED = "booked"
    CANCELLED = "cancelled"
    COMPLETED = "completed"
    NO_SHOW = "no_show"