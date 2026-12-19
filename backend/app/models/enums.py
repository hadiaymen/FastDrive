"""Exact enum string values from the build contract.

StrEnum (not ``str, Enum``) so f-strings/audit summaries render the value
(e.g. "contacted"), not the member repr ("EnquiryStatus.contacted").
"""
import enum


class Role(enum.StrEnum):
    owner = "owner"
    office_staff = "office_staff"
    instructor = "instructor"
    learner = "learner"


class EnquirySource(enum.StrEnum):
    phone = "phone"
    walk_in = "walk_in"
    whatsapp = "whatsapp"
    other = "other"


class VehicleType(enum.StrEnum):
    car = "car"
    two_wheeler = "two_wheeler"


class EnquiryStatus(enum.StrEnum):
    new = "new"
    contacted = "contacted"
    trial_requested = "trial_requested"
    trial_scheduled = "trial_scheduled"
    trial_completed = "trial_completed"
    converted = "converted"
    not_interested = "not_interested"


class LearnerStatus(enum.StrEnum):
    registered = "registered"
    awaiting_documents = "awaiting_documents"
    enrollment_pending = "enrollment_pending"
    active = "active"
    on_hold = "on_hold"
    completed = "completed"
    cancelled = "cancelled"


class TrialStatus(enum.StrEnum):
    requested = "requested"
    scheduled = "scheduled"
    completed = "completed"
    cancelled = "cancelled"
    no_show = "no_show"


class EnrollmentStatus(enum.StrEnum):
    draft = "draft"
    pending_documents = "pending_documents"
    pending_signature = "pending_signature"
    confirmed = "confirmed"
    cancelled = "cancelled"


class PaymentStatus(enum.StrEnum):
    unpaid = "unpaid"
    partially_paid = "partially_paid"
    paid = "paid"


class DocumentType(enum.StrEnum):
    government_id = "government_id"
    address_proof = "address_proof"
    photograph = "photograph"
    other = "other"


class VerificationStatus(enum.StrEnum):
    not_uploaded = "not_uploaded"
    uploaded = "uploaded"
    under_review = "under_review"
    verified = "verified"
    rejected = "rejected"
    reupload_required = "reupload_required"


class Gender(enum.StrEnum):
    female = "female"
    male = "male"
    other = "other"
    prefer_not_to_say = "prefer_not_to_say"


class BookingStatus(enum.StrEnum):
    scheduled = "scheduled"
    confirmed = "confirmed"
    completed = "completed"
    cancelled = "cancelled"
    rescheduled = "rescheduled"
    no_show = "no_show"


class LessonType(enum.StrEnum):
    included = "included"
    extra = "extra"


class VehicleStatus(enum.StrEnum):
    """Vehicle availability; ``booked`` is display-only (derived)."""

    available = "available"
    booked = "booked"
    under_maintenance = "under_maintenance"
    out_of_service = "out_of_service"
    inactive = "inactive"


class LeaveApprovalStatus(enum.StrEnum):
    pending = "pending"
    approved = "approved"
    rejected = "rejected"
    cancelled = "cancelled"


class NotificationChannel(enum.StrEnum):
    in_app = "in_app"
    email = "email"
    whatsapp = "whatsapp"
    sms = "sms"


class NotificationStatus(enum.StrEnum):
    scheduled = "scheduled"
    pending = "pending"
    sent = "sent"
    failed = "failed"
    cancelled = "cancelled"
    mock_not_sent = "mock_not_sent"
    read = "read"
