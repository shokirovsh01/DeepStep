from datetime import timedelta
from unittest.mock import patch
from django.utils.timezone import now
from rest_framework.test import APITestCase
from apps.tasks.models import QuizAttempt, SkillCategory
from .models import User, Clan, ClanSeat, Orbit


class MapTests(APITestCase):
    url = "/api/v1/universe/map/"

    def setUp(self):
        self.a,self.b = [User.objects.create_user(username=x) for x in ["red","blue"]]
        self.client.force_authenticate(self.a)

    def read(self):
        return self.client.get(self.url).data

    def act(self, op, status=200, **kw):
        body = dict(revision=self.read()["revision"],op=op)
        body.update(kw)
        r = self.client.post(self.url,body,format="json")
        self.assertEqual(r.status_code,status,r.data)
        return r.data

    def test_flight(self):
        self.act("fly",400,to=5,qty=0)
        self.act("fly",400,to=1,qty=1)
        o = Orbit.objects.get(user=self.a)
        from .economy import ledger
        ledger(o,{},0)["stock"].update(ice=3,fuel=1)
        o.save()
        self.act("fly",400,to=1,qty=3)
        self.act("fly",400,to=1,qty=-1)
        self.act("fly",to=1,qty=2)
        self.act("fly",400,to=2,qty=0)
        self.act("land",400)
        with patch("apps.accounts.starmap.now",return_value=now()+timedelta(minutes=2)):
            result=self.act("land")
            self.assertEqual(result["at"],1)
            self.assertEqual([result["stock"][k] for k in ("fuel","ice","gem")],[0,1,2])
            self.act("land",400)
            self.act("fly",400,to=0,qty=0,revision=0)
            self.act("fly",to=0,qty=0)

    def test_contest(self):
        cat=SkillCategory.objects.create(name="Test")
        self.act("claim",400)
        for u in [self.a,self.b]:
            self.client.force_authenticate(u)
            c=Clan.objects.create(title=u.username,owner=u,emblem="*")
            ClanSeat.objects.create(user=u,clan=c,baseline=0)
            QuizAttempt.objects.create(user=u,category=cat,round_key="one",feedback={},xp_earned=10)
            owner=self.act("claim",clan=c.pk)["nodes"][0]["owner"]
            self.assertEqual(owner and owner["id"],c.pk if u==self.a else None)
            self.act("claim",400,clan=c.pk)
        QuizAttempt.objects.create(user=u,category=cat,round_key="two",feedback={},xp_earned=2)
        self.assertEqual(self.act("claim",clan=c.pk)["nodes"][0]["owner"]["score"],12)
        with patch("apps.accounts.starmap.now",return_value=now()+timedelta(days=7)):
            self.assertFalse(self.read()["nodes"][0]["ranks"])
