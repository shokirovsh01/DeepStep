from datetime import timedelta
from unittest.mock import patch
from django.utils.timezone import now
from rest_framework.test import APITestCase
from .models import User


class PetTests(APITestCase):
    url = "/api/v1/universe/map/"

    def setUp(self):
        self.user = User.objects.create_user(username="pilot")
        self.client.force_authenticate(self.user)
        self.client.post("/api/v1/orbit/",dict(action="economy",op="mine",revision=0),format="json")
        self.clock = patch("apps.accounts.starmap.now",return_value=now())
        self.time = self.clock.start()
        self.addCleanup(self.clock.stop)

    def act(self, op, status=200, kind="nova", **kw):
        d = self.client.get(self.url).data
        body = dict(op=op,kind=kind,revision=d["revision"])
        r = self.client.post(self.url,{**body,**kw},format="json")
        self.assertEqual(r.status_code,status,r.data)
        return r.data

    def hatch(self,kind):
        self.act("incubate",kind=kind)
        self.act("hatch",400,kind)
        self.time.return_value += timedelta(seconds=11)
        return self.act("hatch",kind=kind)

    def test_flight(self):
        self.act("incubate",400,"bad")
        self.hatch("nova")
        self.act("incubate",400)
        for _ in range(3):
            d=self.act("feed")
        self.assertEqual(d["stock"]["ice"],17)
        self.assertEqual(d["nodes"][1]["seconds"],24)
        self.act("fly",to=1,qty=0)
        self.act("feed",400)
        self.time.return_value += timedelta(seconds=25)
        d=self.act("land")
        self.assertEqual(d["pets"]["nova"]["growth"],4)
        self.act("land",400)

    def test_collection(self):
        self.assertEqual(self.hatch("atlas")["capacity"],3)
        self.assertEqual(self.hatch("mica")["stock"]["gem"],8)
        self.act("fly",to=1,qty=0)
        self.act("equip",400,"atlas")
        self.time.return_value += timedelta(seconds=32)
        self.assertEqual(self.act("land")["stock"]["ore"],31)
        self.act("equip",kind="atlas")
        for _ in range(8):
            d=self.act("feed",kind="atlas")
        self.assertEqual(d["capacity"],5)
        self.act("feed",400,"atlas")
        self.act("feed",400,"mica",revision=0)
        self.client.force_authenticate(User.objects.create_user(username="visitor"))
        self.assertFalse(self.client.get(self.url).data["pets"])
