"""Tests de la carga de variables de entorno desde `.env` (app/core/config.py)."""

import pytest

from app.core.config import DEV_INTERNAL_API_KEY, Settings, get_settings


@pytest.fixture(autouse=True)
def _clear_settings_cache() -> None:
    """La caché de settings debe limpiarse para no arrastrar valores entre tests."""
    get_settings.cache_clear()
    yield
    get_settings.cache_clear()


def test_settings_have_defaults_without_env_file() -> None:
    settings = Settings(_env_file=None)

    assert settings.app_name == "Kinesia API"
    assert settings.cors_origins_list == ["http://localhost:5173"]
    assert settings.internal_api_key == DEV_INTERNAL_API_KEY
    assert settings.predictor == "stub"
    assert settings.is_production is False


def test_settings_load_values_from_dotenv_file(tmp_path, monkeypatch: pytest.MonkeyPatch) -> None:
    """Debe leer las variables definidas en el archivo `.env` del directorio de trabajo."""
    (tmp_path / ".env").write_text(
        "APP_NAME=Kinesia Desde Env File\n"
        "CORS_ORIGINS=http://localhost:5173,http://localhost:3000\n"
        "INTERNAL_API_KEY=clave-que-viene-del-archivo\n"
        "PREDICTOR=model\n",
        encoding="utf-8",
    )
    monkeypatch.chdir(tmp_path)

    settings = get_settings()

    assert settings.app_name == "Kinesia Desde Env File"
    assert settings.cors_origins_list == ["http://localhost:5173", "http://localhost:3000"]
    assert settings.internal_api_key == "clave-que-viene-del-archivo"
    assert settings.predictor == "model"


def test_real_environment_overrides_dotenv_file(tmp_path, monkeypatch: pytest.MonkeyPatch) -> None:
    """Las variables de entorno reales tienen prioridad sobre `.env`."""
    (tmp_path / ".env").write_text("APP_NAME=Del Archivo\n", encoding="utf-8")
    monkeypatch.chdir(tmp_path)
    monkeypatch.setenv("APP_NAME", "Del Entorno")

    settings = get_settings()

    assert settings.app_name == "Del Entorno"


def test_cors_origins_parsing_ignores_blank_entries() -> None:
    settings = Settings(cors_origins=" http://a.com ,, http://b.com ", _env_file=None)

    assert settings.cors_origins_list == ["http://a.com", "http://b.com"]


def test_is_production_detects_production_env() -> None:
    assert Settings(app_env="production", _env_file=None).is_production is True
    assert Settings(app_env="development", _env_file=None).is_production is False
