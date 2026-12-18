from datetime import datetime, timezone
from pathlib import Path
import shutil
import sqlite3
import tempfile
import time

from django.conf import settings
from django.core.management.base import BaseCommand, CommandError
from django.db import connection


def restore_check(source, target):
    shutil.copyfile(source, target)
    restored = sqlite3.connect(target)
    try:
        if restored.execute("PRAGMA integrity_check").fetchall() != [("ok",)]:
            raise CommandError("SQLite integrity check failed")
        if restored.execute("PRAGMA foreign_key_check").fetchone():
            raise CommandError("Foreign key check failed")
        if not restored.execute("SELECT count(*) FROM django_migrations").fetchone()[0]:
            raise CommandError("No migrations found")
    finally:
        restored.close()


def snapshot(db, folder):
    folder.mkdir(mode=0o700, parents=True, exist_ok=True)
    if shutil.disk_usage(folder).free < 2 * db.stat().st_size + 512 * 1024**2:
        raise CommandError("Not enough disk space for backup and restore check")
    stamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%S%fZ")
    result = folder / f"verified-{stamp}.sqlite3"
    with tempfile.TemporaryDirectory(dir=folder) as temp:
        copy = Path(temp) / "copy.db"
        source = sqlite3.connect(db.resolve().as_uri()+"?mode=ro", uri=True)
        try:
            dest = sqlite3.connect(copy)
            try:
                source.backup(dest, pages=128, sleep=0.1)
            finally:
                dest.close()
        finally:
            source.close()
        restore_check(copy, Path(temp) / "restore.db")
        copy.chmod(0o600)
        copy.replace(result)
    for old in sorted(folder.glob("verified-????????T????????????Z.sqlite3"))[:-7]:
        if old.is_file() and not old.is_symlink():
            old.unlink()
    return result


class Command(BaseCommand):
    help = "Create a verified DeepStep SQLite snapshot. Keep seven successful snapshots."

    def add_arguments(self, parser):
        parser.add_argument("--daily", action="store_true")

    def handle(self, *args, **options):
        if connection.vendor != "sqlite":
            raise CommandError("Only SQLite is supported")
        folder = Path(settings.STATE_DIR) / "verified-snapshots"
        while True:
            try:
                latest = max((p.stat().st_mtime for p in folder.glob("verified-*.sqlite3")), default=0)
                if not options["daily"] or time.time() - latest >= 86400:
                    path = snapshot(Path(connection.settings_dict["NAME"]), folder)
                    self.stdout.write("Verified " + path.name)
            except (CommandError, sqlite3.Error, OSError) as exc:
                if not options["daily"]:
                    raise CommandError(str(exc)) from exc
                self.stderr.write(str(exc))
                from apps.accounts.health_alerts import alert
                alert("Р РµР·РµСЂРІРЅР°СЏ РєРѕРїРёСЏ", "РќРµ СѓРґР°Р»РѕСЃСЊ РїСЂРѕРІРµСЂРёС‚СЊ СЂРµР·РµСЂРІРЅСѓСЋ РєРѕРїРёСЋ. РџСЂРѕРІРµСЂСЊ РґРёСЃРє Рё Р¶СѓСЂРЅР°Р».")
            if not options["daily"]:
                return
            time.sleep(3600)
