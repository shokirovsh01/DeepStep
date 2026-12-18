from datetime import timedelta
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient
from .models import ServicePause, User


class OperationsTests(TestCase):
    def test_access_and_expiry(self):
        url = "/api/v1/operations/"
        staff = APIClient()
        staff.force_authenticate(User.objects.create_user(username="ops", is_staff=True))
        client = APIClient()
        client.force_authenticate(User.objects.create_user(username="learner"))
        self.assertEqual(client.get(url).status_code, 403)
        self.assertEqual(client.post(url, {"service":"live","minutes":15}).status_code, 403)
        for key, route in [("live", "practice/live/"), ("assistant", "assistant/1/messages/"), ("sandbox", "sandbox/run/")]:
            self.assertEqual(staff.post(url, {"service":key,"minutes":15}).status_code, 200)
            switch = {"service": key, "enabled": False}
            self.assertEqual(client.post(url, switch, format="json").status_code, 403)
            self.assertEqual(staff.post(url, dict(switch, minutes=0), format="json").status_code, 400)
            self.assertEqual(staff.post(url, switch, format="json").status_code, 200)
            staff.post(url, {"service": key, "minutes": 0})
            blocked = client.post("/api/v1/"+route, {}, format="json")
            self.assertEqual(blocked.status_code, 423)
            self.assertEqual(blocked.json()["code"], "disabled")
            staff.post(url, {"service": key, "minutes": 15})
            staff.post(url, dict(switch, enabled=True), format="json")
            result = client.post("/api/v1/"+route, {},format="json")
            self.assertEqual(result.status_code, 423)
            self.assertEqual(result.json()["code"], "maintenance")
            self.assertEqual(staff.post(url, {"service":key,"minutes":0}).status_code, 200)
            self.assertNotEqual(client.post("/api/v1/"+route, {},format="json").status_code, 423)
        self.assertEqual(staff.post(url, {"service":"unknown","minutes":60}).status_code, 400)
        self.assertEqual(staff.post(url, {"service":"live","minutes":-1}).status_code, 400)
        ServicePause.objects.update(until=timezone.now()-timedelta(seconds=1))
        self.assertFalse(any(row["until"] for row in staff.get(url).json()["services"]))
        self.assertNotEqual(client.post("/api/v1/practice/live/").status_code, 423)
