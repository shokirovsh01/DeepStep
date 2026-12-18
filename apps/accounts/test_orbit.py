from rest_framework.test import APITestCase, APIRequestFactory
from .models import User, Orbit
from .orbit import OrbitView


class OrbitTests(APITestCase):
    def test_rewards(self):
        user = User.objects.create_user(username="pilot")
        def call(action):
            req = APIRequestFactory().post("/", {"action": action}, format="json")
            req._force_auth_user = user
            return OrbitView.as_view()(req)
        self.assertEqual(call("ember").status_code, 400)
        self.assertEqual(call("claim").data["balance"], 10)
        self.assertEqual(call("claim").data["balance"], 10)
        self.assertEqual(call("jade").data["balance"], 0)
        self.assertEqual(call("ocean").data["skin"], "ocean")
        self.assertEqual(call("jade").data["skin"], "jade")
        self.assertEqual(call("fake").status_code, 400)
        self.assertEqual(Orbit.objects.count(), 1)

    def test_construction(self):
        from rest_framework.test import force_authenticate
        user = User.objects.create_user(username="builder")
        def send(action):
            request = APIRequestFactory().post("/", {"action": action}, format="json")
            force_authenticate(request, user=user)
            return OrbitView.as_view()(request)
        self.assertEqual(send("port").status_code, 400)
        send("claim")
        self.assertEqual(send("array").data["balance"], 5)
        self.assertEqual(send("array").data["balance"], 5)
        self.assertEqual(send("array").data["built"], ["array"])

    def test_mission_periods_and_bonus(self):
        from datetime import date, datetime, timedelta
        from unittest.mock import patch
        from apps.tasks.models import QuizAttempt, SkillCategory
        from .orbit import ZONE
        user = User.objects.create_user(username="explorer")
        other = User.objects.create_user(username="neighbor")
        category = SkillCategory.objects.create(name="Orbit math")
        day = date(2026, 12, 16)
        def call(action, when=day):
            self.client.force_authenticate(user=user)
            with patch("apps.accounts.orbit.timezone.localdate", return_value=when):
                return self.client.post("/api/v1/orbit/", {"action": action}, format="json")
        for i in range(4):
            attempt = QuizAttempt.objects.create(user=other if i == 3 else user,
                category=category, round_key=str(i), feedback={}, xp_earned=5)
            QuizAttempt.objects.filter(pk=attempt.pk).update(
                created_at=datetime(2026, 12, 14 + i, 0, 5, tzinfo=ZONE))
        Orbit.objects.create(user=user, state={"built":["array","dome","port"]})
        self.assertEqual(call("claim").data["balance"], 12)
        self.assertEqual(call("launch").data["balance"], 15)
        self.assertEqual(call("research").data["balance"], 24)
        self.assertEqual(call("research").data["balance"], 24)
        self.assertEqual(call("expedition").data["balance"], 49)
        self.assertEqual(call("launch", day + timedelta(days=1)).status_code, 400)
        self.assertEqual(call("expedition", day + timedelta(days=1)).data["balance"], 49)
        self.assertEqual(call("expedition", day + timedelta(days=5)).status_code, 400)

    def test_visit_and_shop(self):
        from .models import Friendship
        host, visitor, other = [User.objects.create_user(username=n) for n in ("sun","moon","sky")]
        pair = Friendship.objects.create(low=host,high=visitor,from_low=True)
        path = f"/api/v1/orbit/visit/{pair.pk}/"
        self.client.force_authenticate(visitor)
        self.assertEqual(self.client.get(path).status_code,404)
        pair.status = "accepted"
        pair.save()
        self.assertEqual(self.client.get(path).data["ship"],"scout")
        self.assertFalse(Orbit.objects.filter(user=host).exists())
        self.client.force_authenticate(host)
        def buy(item):
            return self.client.post("/api/v1/orbit/",{"action":item},format="json")
        buy("claim")
        self.assertEqual(buy("swift").data["balance"],2)
        self.assertEqual(buy("frost").status_code,400)
        buy("scout")
        self.assertEqual(buy("swift").data["balance"],2)
        self.client.force_authenticate(visitor)
        result = self.client.get(path).data
        self.assertEqual(set(result),{"ship","ring","skin","name","xp","built"})
        self.assertEqual(result["ship"],"swift")
        self.assertEqual(self.client.post(path,{"action":"bare"}).status_code,405)
        self.client.force_authenticate(other)
        self.assertEqual(self.client.get(path).status_code,404)
        pair.status="closed"
        pair.save()
        self.client.force_authenticate(visitor)
        self.assertEqual(self.client.get(path).status_code,404)

class SeasonTests(APITestCase):
    def test_season_ownership_rollover_and_retries(self):
        from datetime import date, datetime
        from unittest.mock import patch
        from apps.tasks.models import QuizAttempt, SkillCategory
        from .orbit import ZONE
        user = User.objects.create_user(username="seasonpilot")
        self.client.force_authenticate(user=user)
        def post(action, day=date(2026, 12, 15)):
            with patch("apps.accounts.orbit.timezone.localdate", return_value=day):
                return self.client.post("/api/v1/orbit/", {"action": action}, format="json")
        self.assertEqual(post("comet").status_code, 400)
        self.assertEqual(post("pass:2026-12:1").status_code, 400)
        for index, slug in enumerate(["physics", "chemistry"]):
            category = SkillCategory.objects.get(slug=slug)
            for day in range(9, 16):
                run = QuizAttempt.objects.create(user=user, category=category, round_key=f"{index}-{day}",
                                                 feedback=[], xp_earned=3)
                QuizAttempt.objects.filter(pk=run.pk).update(created_at=datetime(2026, 12, day, tzinfo=ZONE))
        first = post("pass:2026-12:1").data
        self.assertEqual(first["season"]["daily"], [1, 5, 2])
        self.assertEqual(first["season"]["points"], 21)
        self.assertEqual(post("pass:2026-12:1").data["balance"], first["balance"])
        for n, ship in [(3, "comet"), (6, "zenith")]:
            post(f"pass:2026-12:{n}")
            self.assertEqual(post(f"pass:2026-12:{n}").data["wardrobe"].count(ship), 1)
            self.assertEqual(post(ship).data["ship"], ship)
        jan = date(2027, 1, 1)
        self.assertEqual(post("pass:2026-12:6", jan).status_code, 400)
        later = post("comet", jan).data
        self.assertEqual(later["season"]["points"], 0)
        self.assertEqual(later["season"]["levels"][2]["reward"], 40)
        self.assertEqual(later["ship"], "comet")
