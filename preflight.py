"""Run local release checks in an isolated environment. Never deploy."""
import os
from pathlib import Path
import secrets
import shutil
import subprocess
import sys
import tempfile

ROOT = Path(__file__).resolve().parent

def main():
    npm = shutil.which("npm.cmd" if os.name == "nt" else "npm")
    if not npm:
        raise SystemExit("npm not found")
    with tempfile.TemporaryDirectory(prefix="deepstep-check-") as tmp:
        env = dict(os.environ, DEEPSTEP_STATE_DIR=tmp, PYTHON_DOTENV_DISABLED="1",
                   DB_NAME="", SECRET_KEY=secrets.token_hex(48), CHESS_REDIS_URL="",
                   CELERY_BROKER_URL="", TELEGRAM_BOT_TOKEN="", DEBUG="0")
        def run(*args, cwd=ROOT):
            print("Checking", *args, flush=True)
            subprocess.run(args, cwd=cwd, env=env, check=True)

        manage = (sys.executable, "manage.py")
        run(*manage, "check")
        run(*manage, "makemigrations", "--check", "--dry-run")
        run(*manage, "spectacular", "--file", str(Path(tmp)/"schema.yml"), "--fail-on-warn")
        run(*manage, "test", "--noinput")
        frontend = ROOT/"frontend"
        run("node", "--test", *[str(f) for f in sorted((frontend/"tests").glob("*.test.mjs"))], cwd=frontend)
        run(npm, "run", "lint", cwd=frontend)
        run(npm, "run", "build", "--", "--outDir", str(Path(tmp)/"dist"), cwd=frontend)
        print("Release checks passed", flush=True)

if __name__ == "__main__":
    main()
