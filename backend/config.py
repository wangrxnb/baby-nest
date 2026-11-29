"""宝宝小窝 - 全局配置。

所有配置都可以通过环境变量（或项目根目录的 .env 文件）覆盖，
方便本地开发和部署到服务器时使用不同的参数。
"""
import os
from pathlib import Path

from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent
PROJECT_ROOT = BASE_DIR.parent

# 先加载项目根目录的 .env，再读取环境变量
load_dotenv(PROJECT_ROOT / ".env")

DATA_DIR = Path(os.environ.get("BABY_NEST_DATA", str(BASE_DIR / "data")))
FRONTEND_DIR = PROJECT_ROOT / "frontend"
UPLOAD_DIR = DATA_DIR / "uploads"
THUMB_DIR = DATA_DIR / "thumbs"
DB_PATH = DATA_DIR / "baby-nest.db"

# 进小窝的共享暗号（公网部署时务必修改！）
APP_PASSWORD = os.environ.get("APP_PASSWORD", "baby520")

COOKIE_NAME = "baby_nest_session"
SESSION_DAYS = int(os.environ.get("SESSION_DAYS", "30"))
# 部署到 HTTPS 后建议设置 COOKIE_SECURE=1
COOKIE_SECURE = os.environ.get("COOKIE_SECURE", "").lower() in {"1", "true", "yes"}

MAX_UPLOAD_BYTES = int(os.environ.get("MAX_UPLOAD_MB", "30")) * 1024 * 1024
ALLOWED_IMAGE_EXT = {".jpg", ".jpeg", ".png", ".gif", ".webp"}


def _load_secret_key() -> bytes:
    """优先读环境变量；否则生成后保存在 data/secret.key，保证重启后登录态不失效。"""
    env_key = os.environ.get("SECRET_KEY")
    if env_key:
        return env_key.encode("utf-8")

    DATA_DIR.mkdir(parents=True, exist_ok=True)
    key_file = DATA_DIR / "secret.key"
    if key_file.exists():
        return key_file.read_bytes()

    key = os.urandom(32)
    key_file.write_bytes(key)
    return key


SECRET_KEY = _load_secret_key()

DATA_DIR.mkdir(parents=True, exist_ok=True)
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
THUMB_DIR.mkdir(parents=True, exist_ok=True)
