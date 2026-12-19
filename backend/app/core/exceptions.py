"""Domain exceptions mapped to HTTP responses in app.main."""
import uuid


class ConflictError(Exception):
    """409 conflict, optionally pointing at the existing record."""

    def __init__(self, detail: str, existing_id: uuid.UUID | None = None) -> None:
        super().__init__(detail)
        self.detail = detail
        self.existing_id = existing_id
