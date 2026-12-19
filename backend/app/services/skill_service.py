"""Skill templates, assessments and current-state calculation (V3).

Assessments are append-only history. Current state per skill is the latest
assessment row; a latest rating of NULL means explicitly Not Assessed and
resets any earlier rating.
"""
import uuid
from collections import defaultdict

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.models.course import Course
from app.models.learner import Learner
from app.models.scheduling import Booking
from app.models.training import DrivingSkill, SkillAssessment, SkillCategory
from app.models.user import User
from app.schemas.training import (
    DrivingSkillCreate, DrivingSkillUpdate, SkillAssessmentsCreate,
    SkillCategoryCreate, SkillCategoryUpdate,
)
from app.services.training_common import (
    current_enrollment, learner_vehicle_type, now_utc, resolve_write_instructor,
)
from app.utils.audit import record_audit


# --- template CRUD -----------------------------------------------------------

def _category_payload(category: SkillCategory, include_inactive: bool) -> dict:
    skills = [s for s in category.skills if include_inactive or s.is_active]
    return {
        "id": category.id,
        "name": category.name,
        "description": category.description,
        "vehicle_type": category.vehicle_type,
        "course_id": category.course_id,
        "is_active": category.is_active,
        "display_order": category.display_order,
        "skills": [{
            "id": s.id, "name": s.name, "description": s.description,
            "is_essential": s.is_essential, "is_active": s.is_active,
            "display_order": s.display_order,
        } for s in sorted(skills, key=lambda s: (s.display_order, s.name))],
    }


def list_categories(
    db: Session, vehicle_type: str | None, include_inactive: bool,
) -> list[dict]:
    """Skill template; vehicle filter keeps matching + both-vehicle rows."""
    stmt = (select(SkillCategory).options(selectinload(SkillCategory.skills))
            .order_by(SkillCategory.display_order, SkillCategory.name))
    if not include_inactive:
        stmt = stmt.where(SkillCategory.is_active.is_(True))
    if vehicle_type:
        stmt = stmt.where(
            (SkillCategory.vehicle_type == vehicle_type)
            | (SkillCategory.vehicle_type.is_(None)))
    return [_category_payload(c, include_inactive) for c in db.scalars(stmt)]


def create_category(db: Session, payload: SkillCategoryCreate, actor: User) -> dict:
    """Create a skill category (owner/staff route-gated)."""
    if payload.course_id is not None and db.get(Course, payload.course_id) is None:
        raise HTTPException(status_code=404, detail="Course not found")
    category = SkillCategory(
        name=payload.name, description=payload.description,
        vehicle_type=payload.vehicle_type.value if payload.vehicle_type else None,
        course_id=payload.course_id, is_active=payload.is_active,
        display_order=payload.display_order)
    db.add(category)
    db.flush()
    record_audit(db, actor.id, "skill_category.created", "skill_category",
                 category.id, f"Skill category {category.name} created")
    db.commit()
    db.refresh(category)
    return _category_payload(category, include_inactive=True)


def update_category(
    db: Session, category_id: uuid.UUID, payload: SkillCategoryUpdate, actor: User,
) -> dict:
    """Patch a skill category (owner/staff route-gated)."""
    category = db.get(SkillCategory, category_id)
    if category is None:
        raise HTTPException(status_code=404, detail="Skill category not found")
    changes = payload.model_dump(exclude_unset=True)
    if changes.get("course_id") is not None and db.get(Course, changes["course_id"]) is None:
        raise HTTPException(status_code=404, detail="Course not found")
    for field, value in changes.items():
        setattr(category, field, value.value if hasattr(value, "value") else value)
    db.flush()
    record_audit(db, actor.id, "skill_category.updated", "skill_category",
                 category.id, f"Skill category {category.name} updated",
                 {"fields": sorted(changes.keys())})
    db.commit()
    db.refresh(category)
    return _category_payload(category, include_inactive=True)


def create_skill(
    db: Session, category_id: uuid.UUID, payload: DrivingSkillCreate, actor: User,
) -> dict:
    """Add a skill to a category (owner/staff route-gated)."""
    category = db.get(SkillCategory, category_id)
    if category is None:
        raise HTTPException(status_code=404, detail="Skill category not found")
    skill = DrivingSkill(
        category_id=category.id, name=payload.name,
        description=payload.description, is_essential=payload.is_essential,
        is_active=payload.is_active, display_order=payload.display_order)
    db.add(skill)
    db.flush()
    record_audit(db, actor.id, "driving_skill.created", "driving_skill",
                 skill.id, f"Driving skill {skill.name} created")
    db.commit()
    db.refresh(skill)
    return _skill_payload(skill)


def update_skill(
    db: Session, skill_id: uuid.UUID, payload: DrivingSkillUpdate, actor: User,
) -> dict:
    """Patch a skill (owner/staff route-gated)."""
    skill = db.get(DrivingSkill, skill_id)
    if skill is None:
        raise HTTPException(status_code=404, detail="Driving skill not found")
    changes = payload.model_dump(exclude_unset=True)
    if changes.get("category_id") is not None and \
            db.get(SkillCategory, changes["category_id"]) is None:
        raise HTTPException(status_code=404, detail="Skill category not found")
    for field, value in changes.items():
        setattr(skill, field, value)
    db.flush()
    record_audit(db, actor.id, "driving_skill.updated", "driving_skill",
                 skill.id, f"Driving skill {skill.name} updated",
                 {"fields": sorted(changes.keys())})
    db.commit()
    db.refresh(skill)
    return _skill_payload(skill)


def _skill_payload(skill: DrivingSkill) -> dict:
    return {
        "id": skill.id, "category_id": skill.category_id, "name": skill.name,
        "description": skill.description, "is_essential": skill.is_essential,
        "is_active": skill.is_active, "display_order": skill.display_order,
    }


# --- learner current state ---------------------------------------------------

def applicable_categories(db: Session, learner: Learner) -> tuple[str | None, list[SkillCategory]]:
    """Active categories for the learner's course vehicle type (or both).

    Falls back to the latest enrollment's course, then the learner's
    preferred vehicle type; with neither, every active category applies.
    A category pinned to a course applies only to that course.
    """
    enrollment = current_enrollment(db, learner.id)
    vehicle_type = learner_vehicle_type(db, learner)
    stmt = (select(SkillCategory).options(selectinload(SkillCategory.skills))
            .where(SkillCategory.is_active.is_(True))
            .order_by(SkillCategory.display_order, SkillCategory.name))
    categories = []
    for category in db.scalars(stmt):
        if category.course_id is not None:
            if enrollment is None or category.course_id != enrollment.course_id:
                continue
        elif vehicle_type and category.vehicle_type not in (None, vehicle_type):
            continue
        categories.append(category)
    return vehicle_type, categories


def assessments_by_skill(
    db: Session, learner_id: uuid.UUID,
) -> dict[uuid.UUID, list[SkillAssessment]]:
    """All assessments for a learner grouped by skill, newest first."""
    rows = db.scalars(
        select(SkillAssessment)
        .where(SkillAssessment.learner_id == learner_id)
        .order_by(SkillAssessment.assessment_date.desc(),
                  SkillAssessment.created_at.desc()))
    grouped: dict[uuid.UUID, list[SkillAssessment]] = defaultdict(list)
    for row in rows:
        grouped[row.driving_skill_id].append(row)
    return grouped


def current_ratings(db: Session, learner_id: uuid.UUID) -> dict[uuid.UUID, int | None]:
    """Latest rating per skill (None = latest record is Not Assessed)."""
    return {skill_id: rows[0].rating
            for skill_id, rows in assessments_by_skill(db, learner_id).items()}


def _trend(rows: list[SkillAssessment]) -> tuple[int | None, int | None, str]:
    """(current, previous rated, trend) from newest-first history."""
    if not rows:
        return None, None, "not_assessed"
    current = rows[0].rating
    previous = next((r.rating for r in rows[1:] if r.rating is not None), None)
    if current is None:
        return None, previous, "not_assessed"
    if previous is None:
        return current, None, "new"
    if current > previous:
        return current, previous, "improved"
    if current < previous:
        return current, previous, "declined"
    return current, previous, "unchanged"


def learner_skills(db: Session, learner: Learner) -> dict:
    """Applicable template + current state/trend per skill + summary."""
    vehicle_type, categories = applicable_categories(db, learner)
    grouped = assessments_by_skill(db, learner.id)
    summary = {"applicable_skills": 0, "assessed_skills": 0,
               "competent_skills": 0, "requiring_improvement": 0,
               "not_assessed": 0}
    out_categories = []
    for category in categories:
        skills_out = []
        for skill in sorted(
                (s for s in category.skills if s.is_active),
                key=lambda s: (s.display_order, s.name)):
            rows = grouped.get(skill.id, [])
            current, previous, trend = _trend(rows)
            latest = rows[0] if rows else None
            summary["applicable_skills"] += 1
            if current is None:
                summary["not_assessed"] += 1
            else:
                summary["assessed_skills"] += 1
                if current >= 4:
                    summary["competent_skills"] += 1
                if current <= 2:
                    summary["requiring_improvement"] += 1
            skills_out.append({
                **_skill_payload(skill),
                "current_rating": current,
                "current_observation": latest.observation if latest else None,
                "last_assessed_at": latest.assessment_date if latest else None,
                "last_instructor_name": (
                    latest.instructor.full_name
                    if latest and latest.instructor else None),
                "assessment_count": len(rows),
                "previous_rating": previous,
                "trend": trend,
            })
        out_categories.append({
            "id": category.id, "name": category.name,
            "description": category.description,
            "vehicle_type": category.vehicle_type,
            "course_id": category.course_id,
            "is_active": category.is_active,
            "display_order": category.display_order,
            "skills": skills_out,
        })
    return {"vehicle_type": vehicle_type, "categories": out_categories,
            "summary": summary}


def skill_summary(db: Session, learner: Learner) -> dict:
    """Progress-dimension skill numbers (real records only)."""
    data = learner_skills(db, learner)
    summary = data["summary"]
    ratings = [s["current_rating"] for c in data["categories"]
               for s in c["skills"] if s["current_rating"] is not None]
    applicable = summary["applicable_skills"]
    return {
        "applicable": applicable,
        "assessed": summary["assessed_skills"],
        "competent": summary["competent_skills"],
        "requiring_improvement": summary["requiring_improvement"],
        "not_assessed": summary["not_assessed"],
        "skill_progress_percentage": (
            round(100.0 * summary["assessed_skills"] / applicable, 1)
            if applicable else 0.0),
        "average_current_rating": (
            round(sum(ratings) / len(ratings), 2) if ratings else None),
        "basis": "Assessed applicable skills / applicable skills for the "
                 "learner's course vehicle type; current rating is the "
                 "latest assessment per skill.",
    }


# --- assessment writes / history ---------------------------------------------

def assessment_payload(row: SkillAssessment) -> dict:
    """One assessment row with display names."""
    return {
        "id": row.id,
        "learner_id": row.learner_id,
        "enrollment_id": row.enrollment_id,
        "booking_id": row.booking_id,
        "instructor_id": row.instructor_id,
        "instructor_name": row.instructor.full_name if row.instructor else None,
        "driving_skill_id": row.driving_skill_id,
        "skill_name": row.skill.name if row.skill else None,
        "rating": row.rating,
        "observation": row.observation,
        "assessment_date": row.assessment_date,
        "created_by": row.created_by,
        "created_at": row.created_at,
    }


def create_assessments(
    db: Session, payload: SkillAssessmentsCreate, actor: User,
) -> list[dict]:
    """Bulk-create assessments (instructor assigned, or staff on behalf)."""
    learner = db.get(Learner, payload.learner_id)
    if learner is None:
        raise HTTPException(status_code=404, detail="Learner not found")
    instructor = resolve_write_instructor(
        db, actor, learner.id, payload.instructor_id)
    if payload.booking_id is not None:
        booking = db.get(Booking, payload.booking_id)
        if booking is None or booking.learner_id != learner.id:
            raise HTTPException(
                status_code=422, detail="Booking does not belong to this learner")
    enrollment_id = payload.enrollment_id
    if enrollment_id is None:
        enrollment = current_enrollment(db, learner.id)
        enrollment_id = enrollment.id if enrollment else None
    when = payload.assessment_date or now_utc()
    created = []
    for item in payload.assessments:
        skill = db.get(DrivingSkill, item.driving_skill_id)
        if skill is None:
            raise HTTPException(status_code=404, detail="Driving skill not found")
        row = SkillAssessment(
            learner_id=learner.id, enrollment_id=enrollment_id,
            booking_id=payload.booking_id, instructor_id=instructor.id,
            driving_skill_id=skill.id, rating=item.rating,
            observation=item.observation, assessment_date=when,
            created_by=actor.id, created_at=now_utc())
        db.add(row)
        created.append(row)
    db.flush()
    record_audit(
        db, actor.id, "skill_assessment.created", "learner", learner.id,
        f"{len(created)} skill assessment(s) recorded for {learner.full_name}",
        {"instructor_id": str(instructor.id),
         "assessment_ids": [str(r.id) for r in created],
         "ratings": {str(r.driving_skill_id): r.rating for r in created}})
    db.commit()
    for row in created:
        db.refresh(row)
    return [assessment_payload(r) for r in created]


def skill_history_statement(learner_id: uuid.UUID, skill_id: uuid.UUID | None):
    """Newest-first assessment history select for pagination."""
    stmt = (select(SkillAssessment)
            .where(SkillAssessment.learner_id == learner_id)
            .order_by(SkillAssessment.assessment_date.desc(),
                      SkillAssessment.created_at.desc()))
    if skill_id is not None:
        stmt = stmt.where(SkillAssessment.driving_skill_id == skill_id)
    return stmt
