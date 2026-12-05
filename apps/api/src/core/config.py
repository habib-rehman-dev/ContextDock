from functools import lru_cache

from pydantic import SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    # Reads values from the .env file; ignores variables we don't declare
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    # WhatsApp settings
    WHATSAPP_TOKEN: str = ""  # Added this (it was missing or conflicting before)
    WHATSAPP_PHONE_ID: str = ""  # Added this
    WHATSAPP_WEBHOOK_SECRET: str = ""  # Added this (often used to verify Meta payloads)
    WHATSAPP_APP_SECRET: str = ""
    WHATSAPP_API_VERSION: str = "v23.0"
    WHATSAPP_ALLOWED_SENDERS: str = ""
    ENABLE_DEBUG_CHAT: bool = False

    PRODUCTION_MODE: bool = False

    # API Keys
    GROQ_API_KEY: SecretStr
    DATABASE_URL: str
    LLM_MODEL: str

    # frontend stuff for the dashboard
    FRONTEND_URL: str = "http://localhost:3000"
    ADMIN_JWT_SECRET: str                    # no default on purpose: the app refuses to start without it
    ADMIN_JWT_EXPIRE_MINUTES: int = 480      # 8 hours

    @property
    def cors_origins(self) -> list[str]:
        return [
            origin.strip().rstrip("/")
            for origin in self.FRONTEND_URL.split(",")
            if origin.strip()
        ]


@lru_cache
def get_settings() -> Settings:
    return Settings()  # type: ignore
