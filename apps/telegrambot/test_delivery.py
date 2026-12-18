from unittest.mock import Mock
from uuid import uuid4

from django.contrib.auth import get_user_model
from django.test import override_settings
from django.utils import timezone
from rest_framework.test import APITestCase

from apps.accounts.models import Notification
from apps.accounts.notification_events import notify
from apps.tasks.models import StudyGroup

from .clients import TelegramError
from .delivery import send_due_notifications
from .models import TelegramConnection, TelegramNotification


@override_settings(TELEGRAM_SITE_URL="https://student1.softclub.tj")
class TelegramDeliveryTests(APITestCase):
    def setUp(self):
        users = get_user_model().objects
        self.sender = users.create_user(username="sender")
        self.member = users.create_user(username="linked")
        self.other = users.create_user(username="unlinked")
        self.link = TelegramConnection.objects.create(user=self.member, telegram_id=123456)
        self.telegram = Mock()

    def test_chess_request_queues_and_polling_sends_once(self):
        self.client.force_authenticate(self.sender)
        response = self.client.post("/api/v1/games/chess/", {"opponent": self.member.username}, format="json")
        self.assertEqual(response.status_code, 201, response.content)
        self.telegram.call.assert_not_called()
        self.assertFalse(send_due_notifications(self.telegram))
        send_due_notifications(self.telegram)
        self.telegram.call.assert_called_once()
        method, packet = self.telegram.call.call_args.args
        self.assertEqual(method, "sendMessage")
        self.assertEqual(packet["chat_id"], self.link.telegram_id)
        self.assertIn(self.sender.username, packet["text"])
        url = packet["reply_markup"]["inline_keyboard"][0][0]["url"]
        self.assertEqual(url, "https://student1.softclub.tj/games/chess/" + response.json()["id"])
        self.assertEqual(TelegramNotification.objects.get().state, TelegramNotification.SENT)

    def test_group_chat_deduplicates_and_preserves_unlinked_site_notice(self):
        group = StudyGroup.objects.create(owner=self.sender, title="Study group")
        group.members.add(self.member, self.other)
        self.client.force_authenticate(self.sender)
        for _ in range(2):
            response = self.client.post(f"/api/v1/practice/groups/{group.pk}/chat/", {
                "body": "Private message body", "request_id": str(uuid4()),
            }, format="json")
            self.assertEqual(response.status_code, 201)
        self.assertEqual(TelegramNotification.objects.count(), 1)
        self.assertEqual(Notification.objects.filter(user=self.other).count(), 1)
        send_due_notifications(self.telegram)
        self.assertNotIn("Private message body", self.telegram.call.call_args.args[1]["text"])

    def test_retries_rate_limit_and_unlink_cancels_pending_work(self):
        notify([self.member.pk], "Group", "New event", "/groups/room")
        self.telegram.call.side_effect = TelegramError(429, 10)
        send_due_notifications(self.telegram)
        job = TelegramNotification.objects.get()
        self.assertEqual(job.state, TelegramNotification.PENDING)
        self.assertGreater(job.due_at, timezone.now())
        send_due_notifications(self.telegram)
        self.assertEqual(self.telegram.call.call_count, 1)
        self.link.delete()
        self.assertFalse(TelegramNotification.objects.exists())
        self.assertEqual(Notification.objects.filter(user=self.member).count(), 1)
        send_due_notifications(self.telegram)
        self.assertEqual(self.telegram.call.call_count, 1)

