"""Shared list-pagination helpers (contract list envelope)."""
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.orm import Session


def paginate(db: Session, statement, page: int, page_size: int) -> tuple[list[Any], int]:
    """Execute a select with LIMIT/OFFSET; returns (rows, total)."""
    total = db.scalar(select(func.count()).select_from(statement.subquery())) or 0
    rows = list(db.scalars(statement.offset((page - 1) * page_size).limit(page_size)))
    return rows, total


def list_envelope(items: list[Any], total: int, page: int, page_size: int) -> dict[str, Any]:
    """Build the contract list response shape."""
    return {"items": items, "total": total, "page": page, "page_size": page_size}
