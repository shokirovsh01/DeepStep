import base64
import sqlite3
import tempfile
from io import BytesIO
from pathlib import Path
from unittest.mock import patch
from types import SimpleNamespace

from PIL import Image
from django.core.files.uploadedfile import SimpleUploadedFile
from django.core.management.base import CommandError
from django.test import TestCase
from rest_framework.test import APIClient

from .models import User
from .management.commands.verified_backup import snapshot


class ReliabilityTests(TestCase):
    def test_private_image_and_dashboard(self):
        owner=User.objects.create_user(username="supportowner")
        other=User.objects.create_user(username="supportother")
        staff=User.objects.create_user(username="supportstaff",is_staff=True)
        client=APIClient()
        client.force_authenticate(owner)
        stream=BytesIO()
        Image.new("RGB",(200,100),"blue").save(stream,"PNG")
        def send(raw):
            return client.post("/api/v1/support/",dict(subject="Screen",body="Test",
                screenshot=SimpleUploadedFile("capture.png",raw,content_type="image/png")),format="multipart")
        self.assertEqual(send(b"not an image").status_code,400)
        response=send(stream.getvalue())
        self.assertEqual(response.status_code,201)
        url="/api/v1/support/"+response.json()["id"]+"/"
        image=client.get(url).json()["screenshot"]
        with Image.open(BytesIO(base64.b64decode(image.split(",")[1]))) as decoded:
            self.assertEqual(decoded.format,"JPEG")
        client.force_authenticate(other)
        self.assertEqual(client.get(url).status_code,404)
        self.assertEqual(client.get("/api/v1/system-status/").status_code,403)
        client.force_authenticate(staff)
        self.assertEqual(client.get(url).json()["screenshot"],image)
        self.assertTrue(client.get("/api/v1/system-status/").json()["database"])

    def test_snapshot_and_retention(self):
        with tempfile.TemporaryDirectory() as tmp:
            db=Path(tmp)/"source.db"
            folder=Path(tmp)/"copies"
            conn=sqlite3.connect(db)
            conn.executescript("CREATE TABLE django_migrations(id INTEGER); INSERT INTO django_migrations VALUES(42);")
            conn.close()
            for _ in range(8):
                saved=snapshot(db,folder)
            self.assertEqual(len(list(folder.glob("*.sqlite3"))),7)
            conn=sqlite3.connect(saved)
            self.assertEqual(conn.execute("select id from django_migrations").fetchone(),(42,))
            conn.close()
            with patch("apps.accounts.management.commands.verified_backup.shutil.disk_usage",return_value=SimpleNamespace(free=10)):
                with self.assertRaises(CommandError):
                    snapshot(db,folder)
            db.write_bytes(b"damaged")
            with self.assertRaises(sqlite3.DatabaseError):
                snapshot(db,folder)
            self.assertEqual(len(list(folder.glob("*.sqlite3"))),7)
