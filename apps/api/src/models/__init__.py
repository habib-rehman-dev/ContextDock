from sqlalchemy import DDL, event

from api.src.core.database import Base
from api.src.models.appointment import Appointment

# Import every model so Base.metadata knows about all tables.
# The order below doesn't matter because relationships use class names
# and the association table is passed as an object.
from api.src.models.associations import doctor_conditions
from api.src.models.condition import Condition
from api.src.models.doctor import Doctor
from api.src.models.doctor_availability import DoctorAvailability
from api.src.models.doctor_time_off import DoctorTimeOff
from api.src.models.enums import AppointmentStatus
from api.src.models.patient import Patient
from api.src.models.specialty import Specialty
from api.src.models.admin_user import AdminUser
# ... and add "AdminUser" to __all__

# The no-double-booking constraint needs this PostgreSQL extension.
# This hook runs it automatically right before create_all() builds the tables.
event.listen(
    Base.metadata,
    "before_create",
    DDL("CREATE EXTENSION IF NOT EXISTS btree_gist"),
)

__all__ = [
    "Appointment",
    "AppointmentStatus",
    "Base",
    "Condition",
    "Doctor",
    "DoctorAvailability",
    "DoctorTimeOff",
    "Patient",
    "Specialty",
    "doctor_conditions",
    "AdminUser",
]
