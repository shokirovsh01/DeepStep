from datetime import timedelta
from unittest.mock import patch
from django.utils.timezone import now
from rest_framework.test import APITestCase
from .models import User, Friendship


class FarmTests(APITestCase):
    url="/api/v1/universe/farm/"

    def setUp(self):
        self.a,self.b,self.c=[User.objects.create_user(username=n) for n in ("grow","buy","other")]
        self.room=str(Friendship.objects.create(low=self.a,high=self.b,status="accepted",from_low=True).pk)
        for u in (self.b,self.a):
            self.client.force_authenticate(u)
            self.client.post("/api/v1/orbit/",dict(action="economy",op="mine",revision=0),format="json")
        clock=patch("apps.accounts.farm.now",return_value=now())
        self.time=clock.start()
        self.addCleanup(clock.stop)

    def act(self,op,status=200,**args):
        d=self.client.get(self.url).data
        body=dict(op=op,bed=0,crop="mint",revision=d["revision"],qty=2,price=5,room=self.room)
        r=self.client.post(self.url,{**body,**args},format="json")
        self.assertEqual(r.status_code,status,r.data)
        return r.data

    def harvest(self):
        self.act("plant")
        self.act("harvest",400)
        self.act("water")
        self.act("water",400)
        self.act("harvest",400)
        self.time.return_value+=timedelta(seconds=13)
        self.assertEqual(self.act("harvest")["available"]["mint"],2)
        self.act("harvest",400)

    def test_trade(self):
        self.harvest()
        offer=self.act("offer")["offers"][self.room]
        self.act("sell",400)
        self.client.force_authenticate(self.c)
        self.act("buy",400,id=offer["id"])
        self.client.force_authenticate(self.b)
        self.act("buy",400,id="bad")
        d=self.act("buy",id=offer["id"])
        self.assertEqual((d["stock"]["ore"],d["available"]["mint"]),(25,2))
        self.act("buy",400,id=offer["id"])
        self.client.force_authenticate(self.a)
        self.assertEqual(self.client.get(self.url).data["stock"]["ore"],35)

    def test_expiry(self):
        self.harvest()
        self.act("offer")
        self.time.return_value+=timedelta(days=1)
        self.assertEqual(self.act("sell")["stock"]["ore"],32)

    def test_growth(self):
        self.act("auto")
        self.assertEqual(self.act("plant")["stock"]["ice"],19)
        self.act("plant",400,bed=-1)
        self.act("plant",400,bed=1,revision=0)
        self.act("expand")
        self.assertEqual(len(self.act("expand")["beds"]),6)
        self.act("expand",400)
        self.client.force_authenticate(self.c)
        self.act("auto")
        self.act("plant",400)
        self.assertFalse(self.client.get(self.url).data["beds"][0])
