"""Local-disk storage for development / single-server deployments."""
from pathlib import Path

from app.storage.base import StorageBackend


class LocalStorage(StorageBackend):
    """Stores objects as files under a private base directory."""

    def __init__(self, base_dir: str) -> None:
        self.base_dir = Path(base_dir)

    def _path_for(self, key: str) -> Path:
        # Keys are server-generated; still refuse path traversal defensively.
        path = (self.base_dir / key).resolve()
        base = self.base_dir.resolve()
        if base not in path.parents and path != base:
            raise ValueError("Invalid storage key")
        return path

    def save(self, key: str, data: bytes, content_type: str) -> str:
        path = self._path_for(key)
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(data)
        return key

    def delete(self, key: str) -> None:
        try:
            self._path_for(key).unlink(missing_ok=True)
        except ValueError:
            return

    def exists(self, key: str) -> bool:
        try:
            return self._path_for(key).is_file()
        except ValueError:
            return False

    def local_path(self, key: str) -> Path | None:
        path = self._path_for(key)
        return path if path.is_file() else None
