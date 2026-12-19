"""Human-readable sequential codes, e.g. ENQ-0001 (unique in DB)."""
from sqlalchemy import func, select
from sqlalchemy.orm import Session


def next_code(db: Session, model: type, code_column, prefix: str) -> str:
    """Return the next ``PREFIX-NNNN`` code for a model.

    Generated inside the creation transaction; the DB unique constraint is
    the final guard against duplicates.
    """
    count = db.scalar(select(func.count()).select_from(model)) or 0
    number = count + 1
    while db.scalar(select(model).where(code_column == f"{prefix}-{number:04d}")) is not None:
        number += 1
    return f"{prefix}-{number:04d}"
