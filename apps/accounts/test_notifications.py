from uuid import uuid4

from django.contrib.auth import get_user_model
from rest_framework.test import APITestCase

from apps.tasks.models import StudyGroup

from .models import Notification


class NotificationDeliveryTests(APITestCase):
    feed = "/api/v1/notifications/"

    def setUp(self):
        users = get_user_model().objects
        self.owner = users.create_user(username="notification-owner")
        self.member = users.create_user(username="notification-member")
        self.other = users.create_user(username="notification-outsider")
        self.group = StudyGroup.objects.create(title="Class A", owner=self.owner)
        self.group_path = f"/api/v1/practice/groups/{self.group.pk}/"

    def test_group_join_chat_and_read_state(self):
        self.client.force_authenticate(self.member)
        self.assertEqual(self.client.post(self.group_path).status_code, 204)
        self.assertEqual(self.client.post(self.group_path).status_code, 204)
        self.assertEqual(Notification.objects.filter(user=self.owner).count(), 1)

        self.client.force_authenticate(self.owner)
        for _ in range(2):
            self.assertEqual(self.client.post(self.group_path + "chat/", {
                "request_id": uuid4(), "body": "Private classroom message",
            }, format="json").status_code, 201)
        self.client.force_authenticate(self.other)
        self.assertEqual(self.client.get(self.feed).json(), [])

        self.client.force_authenticate(self.member)
        summary = self.client.get(self.feed, {"summary": 1})
        self.assertEqual(summary.json(), {"unread": 1})
        self.assertEqual(summary["Cache-Control"], "no-store")
        item = self.client.get(self.feed).json()[0]
        self.assertEqual(item["url"], f"/groups/{self.group.pk}/chat")
        newer = Notification.objects.create(user=self.member, title="Newer", message="")
        self.assertEqual(self.client.post(self.feed, {"through_id": item["id"]}, format="json").json()["unread"], 1)
        self.assertTrue(Notification.objects.get(pk=item["id"]).is_read)
        newer.refresh_from_db()
        self.assertFalse(newer.is_read)

    def test_chess_invite_is_private_and_notifies_both_sides_at_the_right_time(self):
        self.client.force_authenticate(self.owner)
        match = self.client.post("/api/v1/games/chess/", {
            "time_control": 300, "opponent": self.member.username,
        }, format="json")
        self.assertEqual(match.status_code, 201, match.content)
        identity = match.json()["id"]
        url = f"/api/v1/games/chess/{identity}/"
        self.client.force_authenticate(self.other)
        self.assertEqual(self.client.post(url).status_code, 404)
        self.assertEqual(self.client.get(self.feed, {"summary": 1}).json()["unread"], 0)
        self.client.force_authenticate(self.member)
        self.assertEqual(self.client.get(self.feed).json()[0]["url"], f"/games/chess/{identity}")
        self.assertEqual(self.client.post(url).status_code, 200)
        self.assertEqual(self.client.post(url).status_code, 200)
        self.assertEqual(Notification.objects.filter(user=self.owner).count(), 1)

