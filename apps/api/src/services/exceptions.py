class ClinicError(Exception):
    """Base class. The MCP layer catches this and returns the message as text."""


class PatientNotFound(ClinicError):
    pass


class PatientAlreadyExists(ClinicError):
    pass


class DoctorNotFound(ClinicError):
    pass


class SlotUnavailable(ClinicError):
    pass


class AppointmentNotFound(ClinicError):
    pass


class CancellationNotAllowed(ClinicError):
    pass


class RescheduleNotAllowed(ClinicError):
    pass