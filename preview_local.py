"""Local DeepStep preview. Run with .venv/Scripts/python.exe preview_local.py."""
import os
from pathlib import Path
import secrets
import shutil
import socket
import subprocess
import sys
import tempfile

ROOT = Path(__file__).resolve().parent
HOST = "127.0.0.1"
PORT = 5174
URL = f"http://{HOST}:{PORT}"
STATE = Path(os.environ.get("LOCALAPPDATA", Path.home())) / "DeepStepPreview"


def persistent_secret(name):
    file = STATE / name
    if not file.exists():
        with file.open("x", encoding="utf8") as output:
            output.write(secrets.token_urlsafe(40))
        file.chmod(0o600)
    return file.read_text(encoding="utf8").strip()


def start():
    with socket.socket() as check:
        check.bind((HOST, PORT))
    STATE.mkdir(parents=True, exist_ok=True)
    if STATE.is_symlink() or (STATE / "db.sqlite3").is_symlink():
        raise RuntimeError("Preview requires its own storage")
    # No credentials, Redis, database or integration URLs from the caller.
    keep = {"PATH","PATHEXT","SYSTEMROOT","WINDIR","COMSPEC","LOCALAPPDATA","APPDATA",
            "USERPROFILE","HOME","TEMP","TMP","SYSTEMDRIVE","PROGRAMFILES","PROGRAMFILES(X86)"}
    env = {key:value for key,value in os.environ.items() if key.upper() in keep}
    env.update(DEEPSTEP_LOCAL_MAIL_DIR=str(STATE/"mail"), DEEPSTEP_RESET_ORIGIN=URL, PYTHON_DOTENV_DISABLED="1", DEEPSTEP_STATE_DIR=str(STATE), DEBUG="False",
               SECRET_KEY=persistent_secret("signing-key"), ALLOWED_HOSTS=HOST,
               CORS_ALLOWED_ORIGINS=URL, CELERY_BROKER_URL="memory://", CHESS_REDIS_URL="",
               DJANGO_SETTINGS_MODULE="server.settings", PYTHONUTF8="1")
    with tempfile.TemporaryDirectory(prefix="build-", dir=STATE) as folder:
        work = Path(folder)
        for name in ["apps", "server"]:
            shutil.copytree(ROOT/name, work/name, ignore=shutil.ignore_patterns(
                "__pycache__", "*.pyc", ".env*", "*.sqlite3", "*.log", "*.pem", "*.key"))
        shutil.copyfile(__file__, work/"preview_local.py")
        env["PREVIEW_DIST"] = str(work/"dist")
        subprocess.run(["node","--input-type=module","-e",
            'import {build} from "vite"; await build({envDir:false,logLevel:"warn",'
            'plugins:[{name:"preview",enforce:"pre",transform(s,id){if(id.endsWith("/src/main.jsx"))return s.replace("import.meta.env.PROD &&","false &&");}}],'
            'define:{"import.meta.env.VITE_API_BASE_URL":JSON.stringify("/api/v1")},'
            'build:{emptyOutDir:true,outDir:process.env.PREVIEW_DIST}})'], cwd=ROOT/"frontend",env=env,check=True)
        subprocess.run([sys.executable, "-u", "preview_local.py", "--serve"], cwd=work, env=env,check=True)


def serve():
    if ROOT.parent.resolve() != STATE.resolve() or not ROOT.name.startswith("build-"):
        raise RuntimeError("Use the launcher, not --serve")
    import django
    import uvicorn
    django.setup()
    from django.conf import settings
    from django.core.management import call_command
    from django.contrib.auth import get_user_model
    from django.http import Http404
    from django.urls import re_path
    from django.views.static import serve as file_response
    from server.urls import urlpatterns
    from server.asgi import application

    db = settings.DATABASES["default"]
    if (db["ENGINE"] != "django.db.backends.sqlite3" or
            Path(db["NAME"]).resolve() != STATE.resolve()/"db.sqlite3" or
            settings.CELERY_BROKER_URL != "memory://" or settings.TELEGRAM_BOT_TOKEN):
        raise RuntimeError("Preview isolation check failed")
    settings.SESSION_COOKIE_NAME = "deepstep_preview_session"
    settings.CSRF_COOKIE_NAME = "deepstep_preview_csrf"
    settings.EMAIL_BACKEND = "django.core.mail.backends.filebased.EmailBackend"
    call_command("migrate", interactive=False, verbosity=0)
    User = get_user_model()
    for username, staff in [("preview_admin", True), ("preview_student", False)]:
        password = persistent_secret(username+".txt")
        if not User.objects.filter(username=username).exists():
            User.objects.create_user(username=username, password=password, is_staff=staff)

    dist = ROOT/"dist"
    index = dist/"index.html"
    html = index.read_text(encoding="utf8")
    html = html.replace("<title>DeepStep", "<title>[ТЕСТ] DeepStep")
    html = html.replace("<body>", """<body>
    <aside style="position:fixed;z-index:9999;right:0;top:43%;pointer-events:none;
    writing-mode:vertical-rl;background:#ffd78c;color:#282139;border-radius:9px 0 0 9px;
    padding:10px 3px;font:700 10px system-ui;letter-spacing:1px">ТЕСТОВАЯ ВЕРСИЯ</aside>""")
    index.write_text(html,encoding="utf8")

    def asset(request, path, document_root):
        from asgiref.sync import sync_to_async
        response = file_response(request, path, document_root=document_root)
        if getattr(response, "file_to_stream", None):
            source = response.file_to_stream

            async def chunks():
                read = sync_to_async(source.read, thread_sensitive=False)
                while block := await read(128 * 1024):
                    yield block

            response.streaming_content = chunks()
        return response

    def site(request, path):
        if path.split("/")[0] in {"api","ws","admin","static"} or path=="sw.js":
            raise Http404
        if not path or ("text/html" in request.headers.get("Accept","") and not Path(path).suffix):
            path = "index.html"
        response = asset(request, path, document_root=dist)
        if path=="index.html":
            response["Cache-Control"]="no-store"
        return response

    urlpatterns.extend([
        re_path(r"^media/(?P<path>.*)$", asset, {"document_root":settings.MEDIA_ROOT}),
        re_path(r"^(?P<path>.*)$", site),
    ])
    print("DeepStep preview", URL, "Test credentials in", STATE)
    uvicorn.run(application, host=HOST, port=PORT, lifespan="off", access_log=False)


if __name__ == "__main__":
    if sys.argv[1:] == ["--serve"]:
        serve()
    else:
        start()
