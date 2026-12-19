"""Course routes: readable by any authenticated role, owner-editable."""
import uuid

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.dependencies import require_authenticated, require_owner
from app.models.course import Course
from app.models.user import User
from app.schemas.course import CourseOut, CourseUpdate
from app.utils.audit import record_audit

router = APIRouter(tags=["courses"])


@router.get("/courses", response_model=list[CourseOut])
def list_courses(
    db: Session = Depends(get_db), _: User = Depends(require_authenticated)
) -> list[Course]:
    """All courses in display order (not paginated; 4 seeded rows)."""
    return list(db.scalars(select(Course).order_by(Course.sort_order, Course.name)))


@router.get("/courses/{course_id}", response_model=CourseOut)
def get_course(
    course_id: uuid.UUID, db: Session = Depends(get_db),
    _: User = Depends(require_authenticated),
) -> Course:
    """One course by id."""
    course = db.get(Course, course_id)
    if course is None:
        raise HTTPException(status_code=404, detail="Course not found")
    return course


@router.patch("/courses/{course_id}", response_model=CourseOut)
def update_course(
    course_id: uuid.UUID,
    payload: CourseUpdate,
    db: Session = Depends(get_db),
    actor: User = Depends(require_owner),
) -> Course:
    """Edit course details/price (owner only)."""
    course = db.get(Course, course_id)
    if course is None:
        raise HTTPException(status_code=404, detail="Course not found")
    changes = payload.model_dump(exclude_unset=True)
    for field, value in changes.items():
        setattr(course, field, value.value if hasattr(value, "value") else value)
    db.flush()
    record_audit(db, actor.id, "course.updated", "course", course.id,
                 f"Course {course.name} updated (price {course.price_paise} paise)",
                 {"fields": sorted(changes.keys())})
    db.commit()
    db.refresh(course)
    return course
