"""Application settings, loaded from environment variables / .env."""
from functools import lru_cache
from pathlib import Path

from pydantic import computed_field
from pydantic_settings import BaseSettings, SettingsConfigDict
from sqlalchemy.engine import URL

BACKEND_ROOT = Path(__file__).resolve().parents[2]


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=BACKEND_ROOT / ".env", env_file_encoding="utf-8", extra="ignore"
    )

    app_name: str = "NexusVision"
    environment: str = "development"
    log_level: str = "INFO"

    # Database
    database_url: str | None = None
    postgres_db: str = "nexusvision"
    postgres_user: str = "nexusvision"
    postgres_password: str = "change_me"
    postgres_host: str = "localhost"
    postgres_port: int = 5432

    # Files
    storage_dir: Path = BACKEND_ROOT / "storage"
    max_upload_mb: int = 500

    # CORS
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"

    # Authentication
    jwt_secret: str = ""  # REQUIRED, >= 32 chars. Generate: python -c "import secrets; print(secrets.token_urlsafe(48))"
    jwt_expire_minutes: int = 60
    media_token_expire_seconds: int = 300
    login_max_attempts: int = 5
    login_lockout_minutes: int = 15

    # AI engine integration
    ai_engine_path: str = ""
    ai_model_path: str = "models/yolo11n.pt"  # downloaded here automatically on first use
    # H.264 re-encode of the annotated video so browsers can play it. Empty = auto-detect
    # (ffmpeg on PATH, else the copy bundled with imageio-ffmpeg).
    ffmpeg_path: str = ""
    video_transcode_timeout_seconds: int = 900

    @computed_field  # type: ignore[prop-decorator]
    @property
    def sqlalchemy_url(self) -> str:
        if self.database_url:
            return self.database_url
        # URL.create escapes special characters in the password safely.
        return URL.create(
            "postgresql+psycopg",
            username=self.postgres_user,
            password=self.postgres_password,
            host=self.postgres_host,
            port=self.postgres_port,
            database=self.postgres_db,
        ).render_as_string(hide_password=False)

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]

    @property
    def max_upload_bytes(self) -> int:
        return self.max_upload_mb * 1024 * 1024

    @property
    def storage_root(self) -> Path:
        path = Path(self.storage_dir)
        if not path.is_absolute():
            path = BACKEND_ROOT / path
        return path.resolve()

    @property
    def ai_model_file(self) -> str:
        path = Path(self.ai_model_path)
        if not path.is_absolute():
            path = BACKEND_ROOT / path
        return str(path)

    @property
    def ai_engine_dir(self) -> Path | None:
        if not self.ai_engine_path:
            return None
        path = Path(self.ai_engine_path)
        if not path.is_absolute():
            path = BACKEND_ROOT / path
        return path.resolve()


@lru_cache
def get_settings() -> Settings:
    return Settings()
