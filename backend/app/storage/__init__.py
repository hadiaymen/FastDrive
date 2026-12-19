"""Storage abstraction: S3 when configured, local disk otherwise."""
from app.core.config import settings
from app.storage.base import StorageBackend
from app.storage.local import LocalStorage
from app.storage.s3 import S3Storage

__all__ = ["StorageBackend", "LocalStorage", "S3Storage", "get_storage"]


def get_storage() -> StorageBackend:
    """Return the configured storage backend.

    S3 (or S3-compatible, e.g. MinIO) is used when S3_BUCKET is set;
    otherwise files live under LOCAL_STORAGE_DIR and are only served
    through the authorized download endpoint.
    """
    if settings.s3_bucket:
        return S3Storage(
            bucket=settings.s3_bucket,
            endpoint_url=settings.s3_endpoint_url,
            access_key_id=settings.s3_access_key_id,
            secret_access_key=settings.s3_secret_access_key,
            region=settings.s3_region,
        )
    return LocalStorage(settings.local_storage_dir)
