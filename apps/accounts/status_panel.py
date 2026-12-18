from pathlib import Path
import os
import shutil
import time
from django.conf import settings
from django.db import connection, DatabaseError
from drf_spectacular.utils import extend_schema
from rest_framework.permissions import IsAdminUser
from rest_framework.response import Response
from rest_framework.views import APIView


from .failures import failure_summary


class HealthPanel(APIView):
    permission_classes = [IsAdminUser]

    @extend_schema(responses={200: {"type": "object"}})
    def get(self, request):
        start = time.monotonic()
        try:
            with connection.cursor() as cursor:
                cursor.execute("SELECT 1")
                database = cursor.fetchone()[0] == 1
        except DatabaseError:
            database = False
        latency = round((time.monotonic() - start)*1000, 2)
        root = Path(settings.STATE_DIR)
        disk = shutil.disk_usage(root)
        folder = root / "verified-snapshots"
        latest = max((f.stat().st_mtime for f in folder.glob("verified-*.sqlite3") if f.is_file()), default=None)
        memory = None
        try:
            for line in Path("/proc/self/status").read_text().splitlines():
                if line.startswith("VmRSS:"):
                    memory = round(int(line.split()[1])/1024)
        except OSError:
            pass
        return Response(dict(failures=failure_summary() if database else None, database=database, latency=latency, memory=memory,
            free=disk.free//1048576, total=disk.total//1048576, latest=latest,
            turn=bool(os.getenv("DEEPSTEP_TURN_SECRET") and os.getenv("DEEPSTEP_TURN_URLS"))),
            headers={"Cache-Control":"private, no-store"})
