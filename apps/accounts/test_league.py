from datetime import timedelta
from unittest.mock import patch

from django.utils import timezone
from rest_framework.test import APITestCase

from apps.tasks.models import QuizAttempt, ChessMatch, SkillCategory
from .models import User, Clan, ClanSeat, Orbit
from .orbit import ZONE


class LeagueTests(APITestCase):
    url = "/api/v1/league/"

    def test_rewards(self):
        a,b = [User.objects.create_user(username=name) for name in ("north","south")]
        team = Clan.objects.create(owner=a,title="Vega",emblem="☀")
        category = SkillCategory.objects.create(name="League")
        self.assertIn(self.client.get(self.url).status_code,(401,403))
        for u in (a,b):
            ClanSeat.objects.create(user=u,clan=team,baseline=0)
            self.client.force_authenticate(u)
            self.assertFalse(self.client.get(self.url).data["joined"])
            self.client.post(self.url, {"action":"join"})
        self.client.force_authenticate(a)
        def act(key):
            return self.client.post(self.url, {"action":key})
        self.assertEqual(act("boss").status_code,400)
        QuizAttempt.objects.create(user=a,category=category,round_key="one",feedback={},xp_earned=60)
        self.assertEqual(act("team").status_code,400)
        QuizAttempt.objects.create(user=b,category=category,round_key="two",feedback={},xp_earned=1)
        ChessMatch.objects.create(host=a,guest=b,result="w")
        ChessMatch.objects.create(host=b,guest=a,result="b")
        snapshot=act("join").data
        self.assertEqual(snapshot["count"],2)
        self.assertEqual(snapshot["chess"][0]["points"],1)
        self.assertEqual(snapshot["study"][0]["points"],60)
        for action in ("boss","team","5","5","team","boss"):
            self.assertTrue(act(action).data["rewards"][action]["claimed"])
        self.assertEqual(Orbit.objects.get(user=a).state["credits"],36)
        self.assertEqual(act("100").status_code,400)
        with patch("apps.accounts.league.timezone.localdate",return_value=timezone.localdate(timezone=ZONE)+timedelta(days=40)):
            snapshot=self.client.get(self.url).data
            self.assertEqual(snapshot["season"],0)
            self.assertFalse(snapshot["joined"])
            self.assertFalse(snapshot["rewards"]["boss"]["claimed"])

    def test_weekly_boss_requirements_and_unlocks(self):
        pilots = [User.objects.create_user(username=f"raider{i}") for i in range(4)]
        clan = Clan.objects.create(owner=pilots[0], title="Raid", emblem="☀")
        def act(key):
            return self.client.post(self.url, {"action":key}, format="json")
        for user in pilots:
            self.client.force_authenticate(user)
            ClanSeat.objects.create(user=user, clan=clan, baseline=0)
            act("join")
        def run(user, slug, amount):
            QuizAttempt.objects.create(user=user, category=SkillCategory.objects.get(slug=slug),
                                       round_key=slug, feedback=[], xp_earned=amount)
        self.client.force_authenticate(pilots[0])
        def equip(ship):
            return self.client.post("/api/v1/orbit/", {"action":ship}, format="json")
        self.assertEqual(equip("mirage").status_code, 400)
        run(pilots[0], "physics", 65)
        run(pilots[1], "physics", 25)
        self.assertEqual(act("atlas").status_code, 400)
        self.assertEqual(act("mirage").status_code, 400)
        run(pilots[2], "physics", 10)
        for slug in ("chemistry","algebra","python"):
            run(pilots[0], slug, 1)
        for ship in ("mirage","atlas"):
            for _ in range(2):
                self.assertTrue(act(ship).data["rewards"][ship]["claimed"])
            self.assertEqual(equip(ship).data["ship"],ship)
        self.assertEqual(Orbit.objects.get(user=pilots[0]).state["credits"],50)
        self.client.force_authenticate(pilots[3])
        self.assertEqual(act("atlas").status_code,400)
        self.assertEqual(equip("atlas").status_code,400)
        self.client.force_authenticate(pilots[0])
        with patch("apps.accounts.league.timezone.localdate",return_value=timezone.localdate(timezone=ZONE)+timedelta(days=7)):
            self.assertEqual(act("mirage").status_code,400)
            self.assertEqual(equip("atlas").data["ship"],"atlas")
