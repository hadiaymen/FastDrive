"""Authentication and owner-only user management routes."""
import uuid

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.dependencies import get_current_user, require_owner
from app.core.exceptions import ConflictError
from app.core.security import create_access_token, hash_password, verify_password
from app.models.learner import Learner
from app.models.user import User
from app.schemas.common import Page
from app.schemas.user import LoginRequest, LoginResponse, UserCreate, UserOut, UserUpdate
from app.utils.audit import record_audit
from app.utils.pagination import list_envelope, paginate

router = APIRouter(tags=["auth"])


@router.post("/auth/login", response_model=LoginResponse)
def login(payload: LoginRequest, db: Session = Depends(get_db)) -> LoginResponse:
    """Log in with email + password; returns a JWT bearer token."""
    user = db.scalar(select(User).where(User.email == payload.email))
    if user is None or not user.is_active or not verify_password(payload.password, user.password_hash):
        raise HTTPException(status_code=401, detail="Invalid email or password")
    record_audit(db, user.id, "auth.login", "user", user.id, f"{user.full_name} logged in")
    db.commit()
    return LoginResponse(
        access_token=create_access_token(user.id, user.role),
        token_type="bearer",
        user=UserOut.model_validate(user),
    )


@router.post("/auth/logout")
def logout(current_user: User = Depends(get_current_user)) -> dict:
    """Stateless logout: the client discards its token."""
    return {"detail": "Logged out"}


@router.get("/auth/me", response_model=UserOut)
def me(current_user: User = Depends(get_current_user)) -> User:
    """Return the authenticated user."""
    return current_user


@router.get("/users", response_model=Page[UserOut])
def list_users(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    db: Session = Depends(get_db),
    _: User = Depends(require_owner),
) -> dict:
    """List users (owner only)."""
    rows, total = paginate(db, select(User).order_by(User.created_at.desc()), page, page_size)
    return list_envelope(rows, total, page, page_size)


def _validate_learner_link(db: Session, role: str, learner_id: uuid.UUID | None) -> None:
    if learner_id is not None and db.get(Learner, learner_id) is None:
        raise HTTPException(status_code=404, detail="Learner not found")


@router.post("/users", response_model=UserOut, status_code=status.HTTP_201_CREATED)
def create_user(
    payload: UserCreate, db: Session = Depends(get_db), actor: User = Depends(require_owner)
) -> User:
    """Create a user account (owner only); learner role links a profile."""
    existing = db.scalar(select(User).where(User.email == payload.email))
    if existing is not None:
        raise ConflictError("A user with this email already exists", existing_id=existing.id)
    _validate_learner_link(db, payload.role.value, payload.learner_id)
    user = User(
        email=payload.email,
        password_hash=hash_password(payload.password),
        full_name=payload.full_name,
        role=payload.role.value,
        learner_id=payload.learner_id,
        is_active=payload.is_active,
    )
    db.add(user)
    db.flush()
    record_audit(db, actor.id, "user.created", "user", user.id,
                 f"User {user.email} created with role {user.role}")
    db.commit()
    db.refresh(user)
    return user


@router.patch("/users/{user_id}", response_model=UserOut)
def update_user(
    user_id: uuid.UUID,
    payload: UserUpdate,
    db: Session = Depends(get_db),
    actor: User = Depends(require_owner),
) -> User:
    """Update a user account (owner only)."""
    user = db.get(User, user_id)
    if user is None:
        raise HTTPException(status_code=404, detail="User not found")
    changes = payload.model_dump(exclude_unset=True)
    if changes.get("email") and changes["email"] != user.email:
        existing = db.scalar(select(User).where(User.email == changes["email"]))
        if existing is not None:
            raise ConflictError("A user with this email already exists", existing_id=existing.id)
    _validate_learner_link(db, str(changes.get("role", user.role)), changes.get("learner_id"))
    if changes.get("password"):
        user.password_hash = hash_password(changes.pop("password"))
    else:
        changes.pop("password", None)
    for field, value in changes.items():
        setattr(user, field, value.value if hasattr(value, "value") else value)
    db.flush()
    record_audit(db, actor.id, "user.updated", "user", user.id,
                 f"User {user.email} updated", {"fields": sorted(changes.keys())})
    db.commit()
    db.refresh(user)
    return user
