"""ORM models; importing this package registers every table."""
from app.models.audit_log import AuditLog
from app.models.course import Course
from app.models.document import LearnerDocument
from app.models.enquiry import Enquiry
from app.models.enrollment import Enrollment
from app.models.learner import Learner
from app.models.scheduling import (
    Booking, BookingHistory, ExtraLesson, Instructor, InstructorAvailability,
    InstructorBreak, InstructorLeave, LearnerSchedulingPreference, LessonUsage,
    Notification, NotificationTemplate, SchedulingSettings, Vehicle,
)
from app.models.signature import EnrollmentForm, SignatureRecord
from app.models.training import (
    DrivingSkill, GuardianAccess, LessonFeedback, PracticeTest,
    PracticeTestAttempt, PracticeTestResponse, ReadinessAssessment,
    SkillAssessment, SkillCategory, TheoryAnswerOption, TheoryCategory,
    TheoryQuestion, TrainingRecommendation,
)
from app.models.trial_lesson import TrialLesson
from app.models.user import User

__all__ = [
    "AuditLog", "Booking", "BookingHistory", "Course", "ExtraLesson",
    "Instructor", "InstructorAvailability", "InstructorBreak",
    "InstructorLeave", "Learner", "LearnerDocument",
    "LearnerSchedulingPreference", "LessonUsage", "Notification",
    "NotificationTemplate", "SchedulingSettings", "Vehicle",
    "DrivingSkill", "Enrollment", "EnrollmentForm", "Enquiry",
    "GuardianAccess", "LessonFeedback", "PracticeTest",
    "PracticeTestAttempt", "PracticeTestResponse", "ReadinessAssessment",
    "SignatureRecord", "SkillAssessment", "SkillCategory",
    "TheoryAnswerOption", "TheoryCategory", "TheoryQuestion",
    "TrainingRecommendation", "TrialLesson", "User",
]
