"""Idempotent seed: courses, owner, sample fleet (V2), training data (V3).

Run: python -m app.seed
Local-dev owner defaults (owner@firstgear.local / ChangeMe123!) come from
settings and must be overridden via SEED_OWNER_* env in production.

Seed rows are created only when absent: re-running never overwrites owner
edits or deactivations. Sample instructors/vehicles are clearly labelled
SAMPLE placeholders to replace with real fleet/staff data. No fake
learners or bookings are seeded.
"""
from datetime import time

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import SessionLocal
from app.core.security import hash_password
from app.models.course import Course
from app.models.scheduling import (
    Instructor, InstructorAvailability, InstructorBreak, Vehicle,
)
from app.models.user import User
from app.seed_training import seed_training
from app.services import notification_service
from app.services.scheduling_common import get_scheduling_settings

CAR_FEATURES = [
    "20 driving lessons",
    "45 minutes per lesson",
    "Dual-control car",
    "Home pickup",
    "Theory classes",
    "4 simulator sessions",
]

COURSES: list[dict] = [
    {
        "slug": "two-wheeler",
        "name": "Two-Wheeler",
        "description": "Scooter training with road-signs class for new two-wheeler riders.",
        "price_paise": 350000,
        "billing_note": None,
        "lessons_count": 10,
        "lesson_duration_minutes": 30,
        "features": ["10 riding lessons", "30 minutes per lesson",
                     "Scooter training", "Road signs class"],
        "min_age_years": 16,
        "vehicle_type": "two_wheeler",
        "extra_lesson_price_paise": 35000,
        "sort_order": 1,
    },
    {
        "slug": "car-learner",
        "name": "Car Learner",
        "description": "Complete car driving course with dual-control car and home pickup.",
        "price_paise": 750000,
        "billing_note": None,
        "lessons_count": 20,
        "lesson_duration_minutes": 45,
        "features": CAR_FEATURES,
        "min_age_years": 18,
        "vehicle_type": "car",
        "extra_lesson_price_paise": 50000,
        "sort_order": 2,
    },
    {
        "slug": "car-licence",
        "name": "Car + Licence",
        "description": "Everything in Car Learner, plus licence and RTO test assistance.",
        "price_paise": 1050000,
        "billing_note": None,
        "lessons_count": 20,
        "lesson_duration_minutes": 45,
        "features": CAR_FEATURES + ["Licence form assistance",
                                    "RTO test booking assistance",
                                    "School car on test day"],
        "min_age_years": 18,
        "vehicle_type": "car",
        "extra_lesson_price_paise": 50000,
        "sort_order": 3,
    },
    {
        "slug": "refresher",
        "name": "Refresher",
        "description": "One-hour refresher lessons for existing licence holders.",
        "price_paise": 70000,
        "billing_note": "per lesson",
        "lessons_count": None,
        "lesson_duration_minutes": 60,
        "features": ["One-hour driving lesson",
                     "Designed for existing licence holders"],
        "min_age_years": 18,
        "vehicle_type": "car",
        "extra_lesson_price_paise": 70000,
        "sort_order": 4,
    },
]



# Sample instructors: mixed genders/qualifications, Mon-Sat 07:00-19:00
# with a 13:00-14:00 lunch break. Replace with real staff before use.
SAMPLE_INSTRUCTORS: list[dict] = [
    {"code": "INS-S01", "full_name": "Sample Instructor Anitha R",
     "gender": "female", "vehicle_types": ["car"],
     "qualification": "Sample data - replace with real instructor"},
    {"code": "INS-S02", "full_name": "Sample Instructor Priya S",
     "gender": "female", "vehicle_types": ["car", "two_wheeler"],
     "qualification": "Sample data - replace with real instructor"},
    {"code": "INS-S03", "full_name": "Sample Instructor Rahul M",
     "gender": "male", "vehicle_types": ["car"],
     "qualification": "Sample data - replace with real instructor"},
    {"code": "INS-S04", "full_name": "Sample Instructor Arun K",
     "gender": "male", "vehicle_types": ["car"],
     "qualification": "Sample data - replace with real instructor"},
    {"code": "INS-S05", "full_name": "Sample Instructor Divya N",
     "gender": "female", "vehicle_types": ["two_wheeler"],
     "qualification": "Sample data - replace with real instructor"},
    {"code": "INS-S06", "full_name": "Sample Instructor Manoj P",
     "gender": "male", "vehicle_types": ["two_wheeler"],
     "qualification": "Sample data - replace with real instructor"},
]


def _seed_sample_instructors(db: Session) -> None:
    """Create sample instructors if absent (never overwrite owner edits)."""
    for data in SAMPLE_INSTRUCTORS:
        existing = db.scalar(select(Instructor).where(
            Instructor.instructor_code == data["code"]))
        if existing is not None:
            continue
        instructor = Instructor(
            instructor_code=data["code"], full_name=data["full_name"],
            gender=data["gender"], qualification=data["qualification"],
            vehicle_types=data["vehicle_types"], is_active=True)
        db.add(instructor)
        db.flush()
        for weekday in range(6):  # Monday-Saturday
            db.add(InstructorAvailability(
                instructor_id=instructor.id, weekday=weekday,
                start_time=time(7, 0), end_time=time(19, 0), is_available=True))
            db.add(InstructorBreak(
                instructor_id=instructor.id, weekday=weekday,
                start_time=time(13, 0), end_time=time(14, 0),
                reason="Lunch break"))
        db.flush()


def _seed_sample_vehicles(db: Session) -> None:
    """Create the sample fleet (12 cars + 6 scooters) if absent."""
    fleet = (
        [(f"VEH-S{i:02d}", f"SAMPLE-CAR-{i:02d}", "car",
          "Sample Car (replace)", "manual") for i in range(1, 13)]
        + [(f"VEH-S{12 + i:02d}", f"SAMPLE-SCOOTER-{i:02d}", "two_wheeler",
            "Sample Scooter (replace)", "automatic") for i in range(1, 7)]
    )
    for code, registration, vehicle_type, model, transmission in fleet:
        existing = db.scalar(select(Vehicle).where(
            Vehicle.registration_number == registration))
        if existing is not None:
            continue
        db.add(Vehicle(
            vehicle_code=code, registration_number=registration,
            vehicle_type=vehicle_type, model=model,
            transmission_type=transmission, operational_status="available",
            notes="SAMPLE placeholder vehicle - replace registration/model "
                  "with the real fleet vehicle before use."))
    db.flush()


def seed(db: Session) -> None:
    """Create courses/owner/sample scheduling data if absent.

    Existing rows are left untouched (owner edits and deactivations are
    preserved); only a missing extra-lesson price is filled in.
    """
    for data in COURSES:
        course = db.scalar(select(Course).where(Course.slug == data["slug"]))
        if course is None:
            db.add(Course(is_active=True, **data))
        elif course.extra_lesson_price_paise is None:
            course.extra_lesson_price_paise = data["extra_lesson_price_paise"]
    owner = db.scalar(select(User).where(User.email == settings.seed_owner_email.lower()))
    if owner is None:
        db.add(
            User(
                email=settings.seed_owner_email.lower(),
                password_hash=hash_password(settings.seed_owner_password),
                full_name=settings.seed_owner_name,
                role="owner",
                is_active=True,
            )
        )
    db.flush()
    get_scheduling_settings(db)
    notification_service.ensure_default_templates(db)
    _seed_sample_instructors(db)
    _seed_sample_vehicles(db)
    seed_training(db)
    db.commit()


def main() -> None:
    """CLI entrypoint: python -m app.seed"""
    with SessionLocal() as db:
        seed(db)
    print("Seed complete: courses, owner, sample instructors/fleet, "
          "skill templates, theory bank and practice tests ensured.")


if __name__ == "__main__":
    main()
