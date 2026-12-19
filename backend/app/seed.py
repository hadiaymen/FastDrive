"""Idempotent seed: the 4 spec courses + owner user from env.

Run: python -m app.seed
Local-dev owner defaults (owner@firstgear.local / ChangeMe123!) come from
settings and must be overridden via SEED_OWNER_* env in production.
"""
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import SessionLocal
from app.core.security import hash_password
from app.models.course import Course
from app.models.user import User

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
        "sort_order": 4,
    },
]


def seed(db: Session) -> None:
    """Upsert courses by slug; create the owner user if absent."""
    for data in COURSES:
        course = db.scalar(select(Course).where(Course.slug == data["slug"]))
        if course is None:
            db.add(Course(is_active=True, **data))
        else:
            for field, value in data.items():
                setattr(course, field, value)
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
    db.commit()


def main() -> None:
    """CLI entrypoint: python -m app.seed"""
    with SessionLocal() as db:
        seed(db)
    print("Seed complete: 4 courses upserted, owner user ensured.")


if __name__ == "__main__":
    main()
