from datetime import timedelta
from unittest.mock import patch
from django.utils.timezone import now
from rest_framework.test import APITestCase
from apps.tasks.models import QuizAttempt, SkillCategory
from .models import User, Clan, ClanSeat, Orbit
from .economy import ledger


class WarTests(APITestCase):
    url="/api/v1/universe/map/"

    def setUp(self):
        self.a,self.b,self.c=[User.objects.create_user(username=n) for n in ("red","blue","ally")]
        self.red=Clan.objects.create(title="Red",owner=self.a,emblem="*")
        self.blue=Clan.objects.create(title="Blue",owner=self.b,emblem="*")
        for u in [self.a,self.b,self.c]:
            ClanSeat.objects.create(user=u,clan=self.blue if u==self.b else self.red,baseline=0)
            o,_=Orbit.objects.get_or_create(user=u)
            e=ledger(o,{},0)
            e["stock"]["fuel"]=3
            e["fleet"]=dict(ships=dict(scout=dict(engine=1,trip=None)),known=[],log=[])
            o.save()
        QuizAttempt.objects.create(user=self.b,category=SkillCategory.objects.create(name="Q"),
            round_key="1",feedback={},xp_earned=8)
        self.act(self.b,"claim")

    def act(self,u,op,status=200,**args):
        self.client.force_authenticate(u)
        d=self.client.get(self.url).data
        data=dict(op=op,version=d["war"]["version"],week=d["war"]["week"],revision=d["revision"],
                  sector=0,model="scout",clan=d["clan"],target=self.blue.pk)
        r=self.client.post(self.url,{**data,**args},format="json")
        self.assertEqual(r.status_code,status,r.data)
        return r.data

    def test_treaty(self):
        self.act(self.c,"offerPeace",400,other=self.blue.pk)
        self.act(self.a,"offerPeace",other=self.blue.pk)
        self.act(self.a,"acceptPeace",400,other=self.blue.pk)
        self.act(self.b,"acceptPeace",other=self.red.pk)
        self.act(self.a,"attack",400)
        self.act(self.b,"cancelPeace",400,other=self.red.pk)

    def test_war(self):
        self.act(self.c,"attack",400)
        d=self.act(self.a,"attack")
        self.assertEqual(d["stock"]["fuel"],2)
        self.act(self.a,"reinforce",400)
        self.act(self.b,"offerPeace",400,other=self.red.pk)
        self.act(self.b,"reinforce")
        r=self.act(self.c,"reinforce")
        self.assertEqual(r["nodes"][0]["battle"]["count"],3)
        with patch("apps.accounts.starmap.now",return_value=now()+timedelta(minutes=6)):
            for _ in range(2):
                result=self.client.get(self.url).data
                self.assertEqual(result["nodes"][0]["owner"]["score"],25)
                self.assertEqual(result["nodes"][0]["owner"]["id"],self.red.pk)
            self.act(self.b,"attack",400,target=self.red.pk)
