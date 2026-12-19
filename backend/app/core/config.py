"""Application settings loaded from environment variables.

All secrets come from the environment; the defaults below are local-dev only
placeholders and must be overridden in production (see .env.example).
"""
from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict

TERMS_VERSION = "1.0"
TERMS_TEXT = (
    "FirstGear Driving School — Enrollment Terms (version 1.0)\n"
    "1. The learner confirms the personal details in this form are correct.\n"
    "2. The agreed course fee shown in this form is payable as arranged with "
    "the school office; payment status is tracked by the school.\n"
    "3. Lessons are scheduled subject to instructor and vehicle availability.\n"
    "4. The learner must carry a valid learner's licence / driving licence as "
    "applicable during training and tests.\n"
    "5. Rescheduling or cancellation of lessons should be informed to the "
    "school office in advance.\n"
    "6. The school may update these terms for future enrollments; the version "
    "accepted here is retained with this signed form."
)


class Settings(BaseSettings):
    """Runtime settings (env-driven, see .env.example)."""

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    database_url: str = "postgresql+psycopg://fastdrive:fastdrive@localhost:5432/fastdrive"
    jwt_secret: str = "dev-only-change-me"
    jwt_expire_minutes: int = 720
    cors_origins: str = "http://localhost:3000"
    local_storage_dir: str = "storage"
    s3_endpoint_url: str | None = None
    s3_bucket: str | None = None
    s3_access_key_id: str | None = None
    s3_secret_access_key: str | None = None
    s3_region: str | None = None
    redis_url: str | None = None  # reserved for future caching/jobs
    seed_owner_email: str = "owner@firstgear.local"
    seed_owner_password: str = "ChangeMe123!"
    seed_owner_name: str = "School Owner"
    environment: str = "development"
    # --- V2 scheduling ---
    school_timezone: str = "Asia/Kolkata"
    scheduler_enabled: bool = True
    notification_poll_seconds: int = 60
    # External notification providers: only "mock" is implemented; mock
    # deliveries are recorded as mock_not_sent and never actually sent.
    notification_provider: str = "mock"
    smtp_host: str | None = None
    smtp_port: int = 587
    smtp_username: str | None = None
    smtp_password: str | None = None
    smtp_from_address: str | None = None
    whatsapp_api_token: str | None = None
    whatsapp_phone_number_id: str | None = None
    sms_api_key: str | None = None
    sms_sender_id: str | None = None

    @property
    def cors_origin_list(self) -> list[str]:
        """CORS origins parsed from the comma-separated env value."""
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]


@lru_cache
def get_settings() -> Settings:
    """Return cached settings."""
    return Settings()


settings = get_settings()
