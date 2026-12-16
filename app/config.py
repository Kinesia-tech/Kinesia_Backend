"""Configuración centralizada de la API (leída desde variables de entorno / .env)."""

from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict

# Clave por defecto solo para desarrollo local. En producción SIEMPRE se define INTERNAL_API_KEY.
DEV_INTERNAL_API_KEY = "dev-internal-key-change-me"


class Settings(BaseSettings):
    """Ajustes de la aplicación cargados desde el entorno."""

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    app_name: str = "Kinesia API"
    app_env: str = "development"
    cors_origins: str = "http://localhost:5173"
    internal_api_key: str = DEV_INTERNAL_API_KEY
    predictor: str = "stub"  # "stub" (placeholder determinista) | "model" (modelo real, pendiente)

    @property
    def cors_origins_list(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]

    @property
    def is_production(self) -> bool:
        return self.app_env.lower() in {"production", "prod"}


@lru_cache
def get_settings() -> Settings:
    """Instancia única (singleton) de la configuración."""
    return Settings()
