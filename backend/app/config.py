from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")
    environment: str = "development"
    database_url: str = "sqlite:///./tutorconnect.db"
    redis_url: str = "redis://localhost:6379/0"
    frontend_url: str = "http://localhost:3000"
    seed_demo: bool = False
    cookie_secure: bool = False
    storage_dir: str = "./private_uploads"
    storage_backend: str = "local"
    s3_endpoint: str = ""
    s3_bucket: str = "tutorconnect-private"
    s3_access_key: str = ""
    s3_secret_key: str = ""
    clamav_host: str = ""
    clamav_port: int = 3310
    smtp_host: str = ""
    smtp_port: int = 587
    smtp_username: str = ""
    smtp_password: str = ""
    smtp_from: str = ""
    whatsapp_token: str = ""
    whatsapp_phone_id: str = ""
    whatsapp_app_secret: str = ""
    ai_base_url: str = ""
    ai_api_key: str = ""
    ai_model: str = ""
    commission_rate_bps: int = 5000
    commission_due_days: int = 7


settings = Settings()
