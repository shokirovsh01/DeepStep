from unittest.mock import patch
from types import SimpleNamespace

from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from apps.tasks.models import QuizAttempt, QuizQuestion
from .expedition import puzzles, ZONE
from .models import Clan, ClanSeat, User, Notification
from .health_alerts import HealthAlerts


class ExpeditionTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.pilot = User.objects.create_user(username="route-pilot")
        self.friend = User.objects.create_user(username="route-friend")
        self.client.force_authenticate(self.pilot)

    def test_private_review_and_latest_answer(self):
        q = QuizQuestion.objects.filter(is_published=True).first()
        def attempt(user, correct, key):
            QuizAttempt.objects.create(user=user, category=q.category, round_key=key,
                feedback=[{"question_id":q.pk, "is_correct":correct}])
        attempt(self.friend, False, "other")
        url = "/api/v1/personal-route/"
        self.assertEqual(self.client.get(url).json()["topics"], [])
        attempt(self.pilot, False, "first")
        self.assertEqual(self.client.get(url).json()["questions"][0]["id"], q.pk)
        attempt(self.pilot, True, "second")
        result = self.client.get(url).json()
        self.assertEqual(result["questions"], [])
        self.assertEqual(result["topics"][0]["count"], 2)
        self.assertEqual(result["topics"][0]["errors"], 1)

    def test_one_attempt_per_day_per_player(self):
        today = timezone.localdate(timezone=ZONE)
        url = "/api/v1/code-contest/"
        data = dict(day=str(today),index=0,answer=puzzles(today)[0][2])
        self.assertEqual(self.client.post(url,data,format="json").status_code,403)
        team=Clan.objects.create(owner=self.pilot,title="Orbit",emblem="X")
        for user in (self.pilot,self.friend):
            ClanSeat.objects.create(user=user,clan=team,baseline=0)
            self.client.force_authenticate(user)
            self.assertEqual(self.client.post(url,{**data,"day":"2000-01-01"},format="json").status_code,409)
            self.client.post(url,data,format="json")
            self.client.post(url,{**data,"answer":-1},format="json")
        self.assertEqual(self.client.get(url).json()["ranking"],[{"name":"Orbit","points":2}])

    def test_health_warnings_staff_only(self):
        self.friend.is_staff=True
        self.friend.save(update_fields=["is_staff"])
        monitor=HealthAlerts(lambda request:SimpleNamespace(status_code=503))
        with patch("apps.accounts.health_alerts.next_check",0), patch("apps.accounts.health_alerts.sent",{}), patch(
                "apps.accounts.health_alerts.shutil.disk_usage",return_value=SimpleNamespace(free=500*1024**2)):
            monitor(None)
            monitor(None)
        self.assertEqual(Notification.objects.filter(user=self.friend,title__startswith="DeepStep · ").count(),2)
        self.assertFalse(Notification.objects.filter(user=self.pilot).exists())
