"""ORM models; importing this package registers every table."""
from app.models.audit_log import AuditLog
from app.models.course import Course
from app.models.document import LearnerDocument
from app.models.enquiry import Enquiry
from app.models.enrollment import Enrollment
from app.models.learner import Learner
from app.models.signature import EnrollmentForm, SignatureRecord
from app.models.trial_lesson import TrialLesson
from app.models.user import User

__all__ = [
    "AuditLog", "Course", "LearnerDocument", "Enquiry", "Enrollment",
    "Learner", "EnrollmentForm", "SignatureRecord", "TrialLesson", "User",
]
