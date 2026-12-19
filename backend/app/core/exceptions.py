"""Domain exceptions mapped to HTTP responses in app.main."""
import uuid


class ConflictError(Exception):
    """409 conflict, optionally pointing at the existing record / resource.

    ``resource`` names the contended scheduling resource
    (``learner`` / ``instructor`` / ``vehicle``) for booking conflicts.
    """

    def __init__(
        self,
        detail: str,
        existing_id: uuid.UUID | None = None,
        resource: str | None = None,
    ) -> None:
        super().__init__(detail)
        self.detail = detail
        self.existing_id = existing_id
        self.resource = resource
