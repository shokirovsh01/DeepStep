from datetime import timedelta
from unittest.mock import patch
from django.utils import timezone
from rest_framework.test import APITestCase
from .models import User, Clan, ClanSeat, AllianceBase


class AllianceTests(APITestCase):
    url="/api/v1/clans/alliance/"

    def setUp(self):
        self.a,self.b,self.c=[User.objects.create_user(username=k) for k in ("capt","mate","guest")]
        self.clan=Clan.objects.create(title="Crew",emblem="*",owner=self.a)
        for u in (self.a,self.b):
            ClanSeat.objects.create(user=u,clan=self.clan,baseline=0)
            self.client.force_authenticate(u)
            self.client.post("/api/v1/orbit/",dict(action="economy",op="mine",revision=0),format="json")

    def read(self,u):
        self.client.force_authenticate(u)
        return self.client.get(self.url).data

    def act(self,u,op,key,n=1,status=200,revision=None):
        v=self.read(u).get("revision")
        r=self.client.post(self.url,dict(clan=self.clan.pk,revision=v if revision is None else revision,
            op=op,key=key,qty=n),format="json")
        self.assertEqual(r.status_code,status,r.data)
        return r.data

    def mission(self):
        self.act(self.a,"deposit","ore",12)
        self.act(self.b,"deposit","ice",9)
        self.act(self.a,"build","lab")
        self.act(self.a,"start","dust")

    def test_research(self):
        self.mission()
        self.act(self.a,"finish","dust",status=400)
        with patch("apps.accounts.alliance.timezone.now",return_value=timezone.now()+timedelta(minutes=1)):
            self.act(self.a,"finish","dust",status=400)
            self.act(self.b,"join","dust")
            self.act(self.b,"join","dust",status=400)
            self.assertEqual(self.act(self.b,"finish","dust")["stock"]["alloy"],2)
            self.act(self.a,"finish","dust",status=400)
            self.assertEqual(self.read(self.a)["discoveries"],{"dust":1})

    def test_poll(self):
        self.act(self.a,"vote","lab")
        self.act(self.b,"vote","dock")
        self.act(self.b,"vote","lab")
        poll=self.read(self.a)["poll"]
        self.assertEqual((poll["counts"]["lab"],poll["total"]),(2,2))
        self.act(self.b,"withdraw","lab")
        self.act(self.b,"withdraw","lab",status=400)
        self.act(self.c,"vote","lab",status=403)
        self.act(self.a,"vote","unknown",status=400)
        self.assertNotIn("votes",self.read(self.b))
        self.mission()
        self.assertEqual(self.read(self.b)["poll"]["total"],0)

    def test_departed_vote(self):
        self.act(self.b,"vote","dish")
        ClanSeat.objects.filter(user=self.b).delete()
        self.assertEqual(self.read(self.a)["poll"]["total"],0)

    def claim(self,user,key,status=200,start=None):
        d=self.read(user)
        r=self.client.post(self.url,dict(clan=self.clan.pk,revision=d["revision"],op="claim_week",
                           key=key,start=start or d["weekly"]["start"]),format="json")
        self.assertEqual(r.status_code,status,r.data)
        return r.data

    def test_week(self):
        self.claim(self.b,"supplies",400)
        self.mission()
        self.claim(self.a,"variety")
        self.assertEqual(self.claim(self.b,"supplies")["stock"]["fuel"],3)
        self.claim(self.a,"supplies",400)
        self.act(self.b,"join","dust")
        with patch("apps.accounts.alliance.timezone.now",return_value=timezone.now()+timedelta(minutes=1)):
            self.act(self.a,"finish","dust")
            self.assertEqual(self.claim(self.a,"research")["stock"]["core"],1)
            self.claim(self.b,"research",400)

    def test_rollover(self):
        start=self.act(self.a,"deposit","ore",20)["weekly"]["start"]
        with patch("apps.accounts.alliance.timezone.now",return_value=timezone.now()+timedelta(days=7)):
            d=self.read(self.a)
            self.assertEqual(d["weekly"]["supplies"],0)
            self.assertEqual(d["stock"]["ore"],20)
            self.act(self.b,"deposit","ore",20)
            self.claim(self.b,"supplies",400,start)
            self.claim(self.b,"supplies")

    def test_abort(self):
        self.mission()
        self.act(self.b,"abort","dust",status=403)
        self.assertEqual(self.act(self.a,"abort","dust")["stock"]["ice"],3)
        self.act(self.a,"abort","dust",status=400)

    def test_permissions(self):
        self.act(self.c,"deposit","ore",status=403)
        self.act(self.b,"build","lab",status=403)
        ClanSeat.objects.filter(user=self.b).delete()
        self.assertIsNone(self.read(self.b)["clan"])
        self.act(self.b,"deposit","ore",status=403)

    def test_balances(self):
        for n in [0,True,-5,31]:
            self.act(self.a,"deposit","ore",n,400)
        self.act(self.a,"deposit","ore",10)
        self.act(self.a,"deposit","ore",10,400,0)
        self.assertEqual(self.read(self.a)["personal"]["ore"],20)
        self.assertEqual(self.read(self.b)["stock"]["ore"],10)
        self.act(self.a,"build","lab",status=400)
        self.assertEqual(self.read(self.b)["stock"]["ore"],10)
        self.clan.delete()
        self.assertFalse(AllianceBase.objects.exists())
