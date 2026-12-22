"""Application configuration loaded from environment / .env."""

from pydantic import model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env", env_file_encoding="utf-8", extra="ignore"
    )

    app_name: str = "BK-88 Stadium API"
    # SQL Server via SQLAlchemy + pyodbc (odbc_connect = URL-encoded ODBC
    # connection string; see .env.example).
    database_url: str = (
        "mssql+pyodbc:///?odbc_connect=DRIVER%3D%7BODBC+Driver+18+for+SQL+Server"
        "%7D%3BSERVER%3Dlocalhost%5CSQLEXPRESS%3BDATABASE%3Dbk88_stadium"
        "%3BTrusted_Connection%3Dyes%3BTrustServerCertificate%3Dyes"
    )
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"

    # Clerk production mode: when CLERK_JWKS_URL is non-empty, Bearer tokens
    # are Clerk RS256 session JWTs and the dev-only auth endpoints are off.
    clerk_jwks_url: str = ""
    clerk_issuer: str = ""
    clerk_audience: str = ""

    # Local dev sessions require explicit opt-in and a machine-specific secret.
    dev_auth_enabled: bool = False
    dev_auth_secret: str = ""
    token_expire_seconds: int = 12 * 60 * 60

    @property
    def cors_origin_list(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]

    @property
    def clerk_enabled(self) -> bool:
        return bool(self.clerk_jwks_url.strip())


    @property
    def dev_enabled(self) -> bool:
        return self.dev_auth_enabled and not self.clerk_enabled

    @model_validator(mode="after")
    def validate_auth(self):
        if self.clerk_enabled and not self.clerk_issuer.strip():
            raise ValueError("CLERK_ISSUER is required with CLERK_JWKS_URL")
        if self.dev_enabled and len(self.dev_auth_secret.strip().encode()) < 32:
            raise ValueError("DEV_AUTH_SECRET must be at least 32 bytes in dev mode")
        return self


settings = Settings()
