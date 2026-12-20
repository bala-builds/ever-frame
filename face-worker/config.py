import os
from pathlib import Path


def load_root_env() -> None:
    env_path = Path(__file__).resolve().parent.parent / ".env"
    if not env_path.exists():
        return
    for raw in env_path.read_text(encoding="utf-8").splitlines():
        line = raw.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        k, v = line.split("=", 1)
        k = k.strip()
        v = v.strip().strip('"').strip("'")
        os.environ.setdefault(k, v)


load_root_env()


class Settings:
    supabase_url: str = os.environ.get("SUPABASE_URL", "").rstrip("/")
    supabase_secret_key: str = os.environ.get("SUPABASE_SECRET_KEY", "")
    r2_endpoint: str = os.environ.get("R2_ENDPOINT", "")
    r2_bucket: str = os.environ.get("R2_BUCKET", "everframe")
    r2_access_key_id: str = os.environ.get("R2_ACCESS_KEY_ID", "")
    r2_secret_access_key: str = os.environ.get("R2_SECRET_ACCESS_KEY", "")
    worker_secret: str = os.environ.get("FACE_WORKER_SECRET", "")
    match_threshold: float = float(os.environ.get("FACE_MATCH_THRESHOLD", "0.55"))
    autopoll_enabled: bool = os.environ.get("FACE_WORKER_AUTOPOLL", "true").lower() == "true"
    autopoll_interval_sec: int = int(os.environ.get("FACE_WORKER_POLL_INTERVAL", "15"))


settings = Settings()
