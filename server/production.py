import os

from .settings import *  # noqa: F403

DEBUG = False
SECRET_KEY = os.environ["SECRET_KEY"]
CORS_ALLOW_ALL_ORIGINS = False
STATIC_ROOT = STATE_DIR / "static"  # noqa: F405
CSRF_TRUSTED_ORIGINS = [
    origin.strip() for origin in os.getenv("CSRF_TRUSTED_ORIGINS", "").split(",") if origin.strip()
]

# The reverse proxy terminates HTTPS and forwards its protocol.
SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")
SESSION_COOKIE_SECURE = CSRF_COOKIE_SECURE = os.getenv("DEEPSTEP_PUBLIC_HTTPS", "true").lower() == "true"
SECURE_HSTS_SECONDS = 86400 if SESSION_COOKIE_SECURE else 0

RESET_ORIGIN = os.getenv("DEEPSTEP_RESET_ORIGIN") or TELEGRAM_SITE_URL or "https://student1.softclub.tj"
RESET_ORIGIN = RESET_ORIGIN.rstrip("/")
if not RESET_ORIGIN.startswith("https://") or os.getenv("DEEPSTEP_LOCAL_MAIL_DIR"):
    raise RuntimeError("Production recovery requires HTTPS and SMTP")
CACHES = {
    "default": {"BACKEND": "django.core.cache.backends.locmem.LocMemCache"},
    "recovery": {"BACKEND": "django.core.cache.backends.redis.RedisCache", "LOCATION": CELERY_BROKER_URL,
                 "KEY_PREFIX": "deepstep-recovery", "OPTIONS": {"socket_timeout": 2, "socket_connect_timeout": 2}},
}
