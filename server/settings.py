"""
Django settings for server project (PROOFIT).
"""

import os
from pathlib import Path

from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent
STATE_DIR = Path(os.getenv("DEEPSTEP_STATE_DIR") or BASE_DIR)

load_dotenv(BASE_DIR / ".env")

OIDC_ORIGIN = os.getenv("OIDC_ORIGIN", "").rstrip("/")
OIDC_CLIENTS = {
    name: (os.getenv(name.upper()+"_CLIENT_ID", "").strip(), os.getenv(name.upper()+"_CLIENT_SECRET", "").strip())
    for name in ("google", "telegram")
}
PUSH_CONTACT = os.getenv("PUSH_CONTACT", "https://student1.softclub.tj")
TELEGRAM_BOT_TOKEN = os.getenv("TELEGRAM_BOT_TOKEN", "").strip()
TELEGRAM_BOT_USERNAME = os.getenv("TELEGRAM_BOT_USERNAME", "").strip().removeprefix("@")
TELEGRAM_BACKEND_URL = os.getenv("TELEGRAM_BACKEND_URL") or "http://127.0.0.1:8000/api/v1"
TELEGRAM_SITE_URL = os.getenv("TELEGRAM_SITE_URL", "").strip()

SECRET_KEY = os.getenv(
    "SECRET_KEY", "django-insecure-dev-secret-key-change-me-0123456789abcdef"
)

DEBUG = os.getenv("DEBUG", "True") == "True"
SANDBOX_USE_DOCKER = os.getenv("SANDBOX_USE_DOCKER", "false").lower() == "true"
SANDBOX_RUNNER_SOCKET = os.getenv("SANDBOX_RUNNER_SOCKET", "")
ASYNC_REVIEWS = os.getenv("ASYNC_REVIEWS", "false").lower() == "true"
CELERY_BROKER_URL = os.getenv("CELERY_BROKER_URL", "redis://localhost:6379/0")
CHESS_REDIS_URL = os.getenv("CHESS_REDIS_URL") or os.getenv("CELERY_BROKER_URL", "")
CHANNEL_LAYERS = {
    "default": {
        "BACKEND": "channels_redis.core.RedisChannelLayer",
        "CONFIG": {
            # Channels waits up to five seconds for an idle channel to receive a message.
            "hosts": [{"address": CHESS_REDIS_URL, "socket_timeout": 15, "socket_connect_timeout": 2}],
            "prefix": "deepstep-chess",
        },
    } if CHESS_REDIS_URL.startswith(("redis://", "rediss://")) else {
        "BACKEND": "channels.layers.InMemoryChannelLayer",
    }
}
CELERY_BROKER_CONNECTION_RETRY_ON_STARTUP = True
CELERY_BROKER_TRANSPORT_OPTIONS = {"visibility_timeout": 180, "socket_connect_timeout": 3, "socket_timeout": 3}
CELERY_WORKER_PREFETCH_MULTIPLIER = 1
CELERY_TASK_SERIALIZER = "json"
CELERY_ACCEPT_CONTENT = ["json"]
CELERY_TASK_IGNORE_RESULT = True
CELERY_TASK_PUBLISH_RETRY = False

ALLOWED_HOSTS = [
    host.strip()
    for host in os.getenv("ALLOWED_HOSTS", "localhost,127.0.0.1").split(",")
    if host.strip()
]

INSTALLED_APPS = [
    "django.contrib.admin",
    "django.contrib.auth",
    "django.contrib.contenttypes",
    "django.contrib.sessions",
    "django.contrib.messages",
    "django.contrib.staticfiles",
    # Third-party
    "rest_framework",
    "corsheaders",
    "drf_spectacular",
    # Project apps
    "apps.accounts",
    "apps.skills",
    "apps.tasks",
    "apps.submissions",
    "apps.checks",
    "apps.telegrambot",
]

MIDDLEWARE = [
    "apps.accounts.failures.FailureMonitor",
    "apps.accounts.health_alerts.HealthAlerts",
    "django.middleware.security.SecurityMiddleware",
    "corsheaders.middleware.CorsMiddleware",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "django.contrib.messages.middleware.MessageMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
]

ROOT_URLCONF = "server.urls"

TEMPLATES = [
    {
        "BACKEND": "django.template.backends.django.DjangoTemplates",
        "DIRS": [],
        "APP_DIRS": True,
        "OPTIONS": {
            "context_processors": [
                "django.template.context_processors.request",
                "django.contrib.auth.context_processors.auth",
                "django.contrib.messages.context_processors.messages",
            ],
        },
    },
]

WSGI_APPLICATION = "server.wsgi.application"

# Database: PostgreSQL via .env, fallback to SQLite when DB_NAME is not set.
if os.getenv("DB_NAME"):
    DATABASES = {
        "default": {
            "ENGINE": "django.db.backends.postgresql",
            "NAME": os.getenv("DB_NAME"),
            "USER": os.getenv("DB_USER", ""),
            "PASSWORD": os.getenv("DB_PASSWORD", ""),
            "HOST": os.getenv("DB_HOST", "localhost"),
            "PORT": os.getenv("DB_PORT", "5432"),
        }
    }
else:
    DATABASES = {
        "default": {
            "ENGINE": "django.db.backends.sqlite3",
            "NAME": STATE_DIR / "db.sqlite3",
            # Acquire the SQLite writer lock before reading in atomic blocks.
            # Upgrading a deferred read can fail immediately despite busy_timeout.
            "OPTIONS": {"timeout": 20, "transaction_mode": "IMMEDIATE"},
        }
    }

AUTH_PASSWORD_VALIDATORS = [
    {
        "NAME": "django.contrib.auth.password_validation.UserAttributeSimilarityValidator",
    },
    {
        "NAME": "django.contrib.auth.password_validation.MinimumLengthValidator",
    },
    {
        "NAME": "django.contrib.auth.password_validation.CommonPasswordValidator",
    },
    {
        "NAME": "django.contrib.auth.password_validation.NumericPasswordValidator",
    },
]

LANGUAGE_CODE = "en-us"

TIME_ZONE = "UTC"

USE_I18N = True

USE_TZ = True

STATIC_URL = "static/"

MEDIA_URL = "media/"
MEDIA_ROOT = STATE_DIR / "media"

DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"

AUTH_USER_MODEL = "accounts.User"

# CORS: allow all origins in development.
CORS_ALLOW_ALL_ORIGINS = DEBUG
CORS_ALLOWED_ORIGINS = [
    origin.strip() for origin in os.getenv("CORS_ALLOWED_ORIGINS", "").split(",") if origin.strip()
]
CORS_ALLOW_PRIVATE_NETWORK = os.getenv("CORS_ALLOW_PRIVATE_NETWORK", "False") == "True"

# Django REST Framework
REST_FRAMEWORK = {
    "DEFAULT_AUTHENTICATION_CLASSES": [
        "apps.accounts.device_auth.DeviceAuthentication",
    ],
    "DEFAULT_SCHEMA_CLASS": "drf_spectacular.openapi.AutoSchema",
}

SPECTACULAR_SETTINGS = {"ENUM_NAME_OVERRIDES": {"SchoolAccentEnum": ["sky", "mint", "gold"]}}

# DeepStep email recovery. The frontend origin must never come from the Host header.
PASSWORD_RESET_TIMEOUT = 1800
RESET_ORIGIN = os.getenv("DEEPSTEP_RESET_ORIGIN", "http://127.0.0.1:5173").rstrip("/")
EMAIL_HOST = os.getenv("DEEPSTEP_SMTP_HOST", "")
EMAIL_PORT = int(os.getenv("DEEPSTEP_SMTP_PORT", "587"))
EMAIL_HOST_USER = os.getenv("DEEPSTEP_SMTP_USER", "")
EMAIL_HOST_PASSWORD = os.getenv("DEEPSTEP_SMTP_PASSWORD", "")
EMAIL_USE_SSL = EMAIL_PORT == 465
EMAIL_USE_TLS = not EMAIL_USE_SSL
DEFAULT_FROM_EMAIL = os.getenv("DEEPSTEP_FROM_EMAIL") or EMAIL_HOST_USER
EMAIL_TIMEOUT = 10
RESET_ENABLED = bool(EMAIL_HOST and EMAIL_HOST_USER and EMAIL_HOST_PASSWORD and DEFAULT_FROM_EMAIL)
if os.getenv("DEEPSTEP_LOCAL_MAIL_DIR") and not EMAIL_HOST:
    EMAIL_BACKEND = "django.core.mail.backends.filebased.EmailBackend"
    EMAIL_FILE_PATH = os.environ["DEEPSTEP_LOCAL_MAIL_DIR"]
    DEFAULT_FROM_EMAIL = "DeepStep <noreply@localhost>"
    RESET_ENABLED = True
SIMPLE_JWT = {"CHECK_REVOKE_TOKEN": RESET_ENABLED}
