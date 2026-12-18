from datetime import timedelta
from unittest.mock import patch
from django.utils.timezone import now
from rest_framework.test import APITestCase
from .models import User, Friendship, Orbit


class FishingTests(APITestCase):
    url="/api/v1/universe/fishing/"

    def setUp(self):
        self.a,self.b,self.c=[User.objects.create_user(username=n) for n in ("angler","friend","other")]
        Friendship.objects.create(low=self.a,high=self.b,status="accepted",from_low=True)
        self.client.force_authenticate(self.a)
        clock=patch("apps.accounts.fishing.now",return_value=now().replace(hour=1))
        self.time=clock.start()
        self.addCleanup(clock.stop)

    def act(self,op,status=200,**args):
        d=self.client.get(self.url).data
        body=dict(op=op,revision=d["revision"],depth=0)
        r=self.client.post(self.url,{**body,**args},format="json")
        self.assertEqual(r.status_code,status,r.data)
        return r.data

    @patch("apps.accounts.fishing.randbelow",return_value=0)
    def test_tournament(self,_):
        for _ in range(6):
            self.act("cast")
            self.act("reel",400)
            self.time.return_value+=timedelta(seconds=4)
            d=self.act("reel")
            self.act("reel",400)
        self.assertEqual(d["tank"]["2"]["count"],6)
        self.assertEqual(d["board"][0]["score"],4000)
        self.client.force_authenticate(self.b)
        self.assertEqual(len(self.client.get(self.url).data["board"]),2)
        self.client.force_authenticate(self.c)
        self.assertEqual(len(self.client.get(self.url).data["board"]),1)
        self.client.force_authenticate(self.a)
        self.time.return_value+=timedelta(days=7)
        data=self.client.get(self.url).data
        self.assertFalse(data["best"])
        self.assertEqual(data["tank"],d["tank"])

    def test_limits(self):
        self.act("upgrade",400)
        self.client.post("/api/v1/orbit/",dict(action="economy",op="mine",revision=0),format="json")
        self.assertEqual(self.act("upgrade")["stock"]["ore"],25)
        self.act("upgrade")
        self.act("upgrade",400)
        self.act("cast",400,depth=True)
        self.act("cast",400,revision=0)
        self.act("cast",depth=1)
        self.act("cast",400)
        self.time.return_value+=timedelta(seconds=30)
        self.act("reel",400)
        self.act("cast")
        o=Orbit.objects.get(user=self.a)
        o.state["navigation"]=dict(at=4,trip={"to":3})
        o.save()
        self.act("cast",400)
        self.act("reel",400)
