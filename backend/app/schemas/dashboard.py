"""Dashboard statistics schema."""
from pydantic import BaseModel

from app.schemas.enquiry import EnquiryOut
from app.schemas.learner import LearnerOut


class DashboardStats(BaseModel):
    total_enquiries: int
    new_enquiries: int
    registered_learners: int
    active_learners: int
    pending_enrollments: int
    pending_documents: int
    recent_registrations: list[LearnerOut]
    recent_enquiries: list[EnquiryOut]
