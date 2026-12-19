"""Storage backend interface (private objects only, never public URLs)."""
from abc import ABC, abstractmethod
from pathlib import Path


class StorageBackend(ABC):
    """Interface implemented by local-disk and S3 storage."""

    @abstractmethod
    def save(self, key: str, data: bytes, content_type: str) -> str:
        """Store bytes under `key`; returns the key."""

    @abstractmethod
    def delete(self, key: str) -> None:
        """Delete an object; missing objects are ignored."""

    @abstractmethod
    def exists(self, key: str) -> bool:
        """Return True when the object exists."""

    def presigned_url(self, key: str, filename: str, disposition: str) -> str | None:
        """Short-lived download URL, or None when streaming locally."""
        return None

    def local_path(self, key: str) -> Path | None:
        """Filesystem path for local streaming, or None for remote storage."""
        return None
