from rest_framework.test import APITestCase
from .models import User, Notification


class FriendsTests(APITestCase):
    url = "/api/v1/friends/"

    def setUp(self):
        self.a, self.b, self.c = [User.objects.create_user(username=n) for n in ("a", "b", "c")]

    def act(self, who, action, peer, expected=200):
        self.client.force_authenticate(user=who)
        result = self.client.post(self.url, {"username": peer.username, "action": action}, format="json")
        self.assertEqual(result.status_code, expected)

    def test_privacy(self):
        self.assertIn(self.client.get(self.url).status_code, (401,403))
        self.act(self.a, "send", self.a, 404)
        self.act(self.a, "send", self.b)
        self.act(self.b, "send", self.a, 409)
        self.assertEqual(self.client.get(self.url).json(), [{"username":"a","status":"received"}])
        self.act(self.a, "accept", self.b, 409)
        self.act(self.c, "accept", self.b, 409)
        self.assertEqual(self.client.get(self.url).json(), [])
        self.act(self.b, "accept", self.a)
        self.assertIn("online", self.client.get(self.url).json()[0])
        self.assertEqual(Notification.objects.filter(url="/friends").count(), 2)
        self.act(self.a, "remove", self.b)
        self.assertEqual(self.client.get(self.url).json(), [])

    def test_decline(self):
        self.act(self.b, "send", self.a)
        self.act(self.a, "cancel", self.b, 409)
        self.act(self.a, "decline", self.b)
        self.act(self.b, "send", self.a, 429)
        self.act(self.a, "send", self.b)
        self.act(self.a, "cancel", self.b)
        self.assertEqual(self.client.get(self.url).json(), [])

    def test_daily_pair(self):
        from datetime import timedelta
        from django.utils import timezone
        from apps.tasks.models import QuizAttempt, SkillCategory

        category = SkillCategory.objects.create(name="Pair")
        self.act(self.a, "send", self.b)
        self.assertNotIn("mission", self.client.get(self.url).json()[0])
        self.act(self.b, "accept", self.a)
        for i, user in enumerate([self.a, self.a, self.a, self.b, self.b, self.b]):
            QuizAttempt.objects.create(user=user, category=category, round_key=str(i),
                                       feedback={}, xp_earned=0 if i == 4 else 2)
        QuizAttempt.objects.filter(round_key="5").update(created_at=timezone.now()-timedelta(days=1))
        pair = self.client.get(self.url).json()[0]["mission"]
        self.assertEqual((pair["mine"], pair["peer"], pair["goal"]), (1, 2, 2))
        self.assertFalse(any(pair["days"]))
        self.client.force_authenticate(self.a)
        self.assertEqual(self.client.get(self.url).json()[0]["mission"]["peer"], 1)
        QuizAttempt.objects.filter(round_key="4").update(xp_earned=1)
        self.assertTrue(self.client.get(self.url).json()[0]["mission"]["days"][-1])
        self.act(self.a, "remove", self.b)
        self.assertEqual(self.client.get(self.url).json(), [])

