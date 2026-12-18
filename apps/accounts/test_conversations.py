from datetime import timedelta
from uuid import uuid4

from django.contrib.auth import get_user_model
from django.utils import timezone
from rest_framework.test import APITestCase

from apps.tasks.models import StudyGroup


class ConversationTests(APITestCase):
    def setUp(self):
        users = get_user_model().objects
        self.owner = users.create_user(username="room-owner")
        self.member = users.create_user(username="room-member")
        self.staff = users.create_user(username="support-staff", is_staff=True)
        self.other = users.create_user(username="other-member")
        self.group = StudyGroup.objects.create(owner=self.owner, title="Practice Group")
        self.group.members.add(self.member)
        self.chat = f"/api/v1/practice/groups/{self.group.pk}/chat/"

    def send(self, url, text, request_id=None):
        return self.client.post(url, {"body": text, "request_id": str(request_id or uuid4())}, format="json")

    def test_group_history_idempotency_and_presence(self):
        self.client.force_authenticate(self.owner)
        self.assertEqual(self.client.get(self.chat).status_code, 200)
        self.assertEqual(self.client.post("/api/v1/users/presence/").status_code, 204)
        key = uuid4()
        first = self.send(self.chat, "First message", key)
        self.assertEqual(first.status_code, 201)
        self.assertEqual(self.send(self.chat, "First message", key).status_code, 200)

        self.member.last_seen_at = timezone.now() - timedelta(minutes=5)
        self.member.save(update_fields=["last_seen_at"])
        self.client.force_authenticate(self.member)
        members = {entry["username"]: entry for entry in self.client.get(self.chat + "members/").json()}
        self.assertTrue(members[self.owner.username]["online"])
        self.assertFalse(members[self.member.username]["online"])
        self.assertTrue(members[self.member.username]["last_seen_at"])
        newest = self.send(self.chat, "Reply").json()
        history = self.client.get(self.chat, {"before": newest["id"]}).json()
        self.assertEqual(history["messages"], [first.json()])
        self.assertEqual(self.client.get(self.chat, {"after": first.json()["id"]}).json()["messages"], [newest])

        for outsider in (self.other, self.staff):
            self.client.force_authenticate(outsider)
            self.assertEqual(self.client.get(self.chat).status_code, 404)
            self.assertEqual(self.client.get(self.chat + "members/").status_code, 404)
            self.assertEqual(self.send(self.chat, "Hidden").status_code, 404)

    def test_support_conversation_is_private_and_staff_can_reply(self):
        self.client.force_authenticate(self.owner)
        support = "/api/v1/support/"
        response = self.client.post(support, {"subject": "Question", "body": "I need help"}, format="json")
        self.assertEqual(response.status_code, 201)
        thread = support + response.json()["id"] + "/"
        messages = thread + "messages/"
        self.assertEqual(self.client.get(messages).json()["messages"][0]["body"], "I need help")
        self.assertEqual(self.client.patch(thread, {"closed": True}, format="json").status_code, 403)
        self.client.force_authenticate(self.other)
        self.assertEqual(self.client.get(support).json()["count"], 0)
        self.assertEqual(self.client.get(thread).status_code, 404)
        self.assertEqual(self.send(messages, "Outsider").status_code, 404)
        self.client.force_authenticate(self.staff)
        self.assertEqual(self.client.get(support).json()["count"], 1)
        self.assertTrue(self.send(messages, "Here is the answer").json()["staff"])
        self.assertTrue(self.client.patch(thread, {"closed": True}, format="json").json()["closed"])
        self.client.force_authenticate(self.owner)
        self.assertEqual(self.client.get(messages).json()["messages"][-1]["body"], "Here is the answer")
        self.assertEqual(self.send(messages, "More").status_code, 409)
