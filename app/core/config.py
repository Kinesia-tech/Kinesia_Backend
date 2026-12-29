"""Configuración centralizada de la API (cargada desde variables de entorno / .env)."""

from functools import lru_cache

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

# Clave por defecto solo para desarrollo local. En producción SIEMPRE se define INTERNAL_API_KEY.
DEV_INTERNAL_API_KEY = "dev-internal-key-change-me"

# CORS restringido: solo los métodos y cabeceras que la aplicación realmente usa.
CORS_ALLOWED_METHODS = ["GET", "POST"]
CORS_ALLOWED_HEADERS = ["Content-Type", "X-Internal-API-Key"]

# Rutas por defecto del modelo de reconocimiento (nivel básico).
DEFAULT_MODEL_PATH = "models/sign_model.onnx"
DEFAULT_LABELS_PATH = "models/labels.json"


class Settings(BaseSettings):
    """Ajustes de la aplicación cargados desde el entorno y desde el archivo `.env`."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_name: str = "Kinesia API"
    app_env: str = "development"
    cors_origins: str = "http://localhost:5173"
    internal_api_key: str = DEV_INTERNAL_API_KEY
    predictor: str = "stub"  # "stub" (placeholder determinista) | "model" (modelo real ONNX)
    model_path: str = DEFAULT_MODEL_PATH  # MODEL_PATH
    labels_path: str = DEFAULT_LABELS_PATH  # LABELS_PATH

    @field_validator("cors_origins")
    @classmethod
    def _reject_wildcard_origins(cls, value: str) -> str:
        """CORS restringido: exige al menos un origen y prohíbe el comodín `*`."""
        origins = [origin.strip() for origin in value.split(",") if origin.strip()]
        if not origins:
            raise ValueError("CORS_ORIGINS debe definir al menos un origen permitido.")
        if "*" in origins:
            raise ValueError("CORS_ORIGINS no permite el origen comodín '*'.")
        return value

    @property
    def cors_origins_list(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]

    @property
    def is_production(self) -> bool:
        return self.app_env.lower() in {"production", "prod"}


@lru_cache
def get_settings() -> Settings:
    """Instancia única (singleton) de la configuración.

    Las variables de entorno reales tienen prioridad sobre el archivo `.env`.
    """
    return Settings()
