from unittest.mock import patch

from django.core import mail
from django.core.cache import cache
from django.test import TestCase, override_settings
from rest_framework_simplejwt.tokens import AccessToken
from rest_framework_simplejwt.authentication import JWTAuthentication
from rest_framework.exceptions import AuthenticationFailed

from .models import User
from .recovery import deliver


@override_settings(RESET_ENABLED=True, RESET_ORIGIN="https://study.example",
                   EMAIL_BACKEND="django.core.mail.backends.locmem.EmailBackend")
class RecoveryTests(TestCase):
    url = "/api/v1/auth/recovery/"

    def setUp(self):
        cache.clear()
        self.user = User.objects.create_user(username="pilot", email="pilot@example.org", password="Old-Test-419")
        def sync(address):
            deliver(address)
            return True
        mock = patch("apps.accounts.recovery.enqueue", side_effect=sync)
        mock.start()
        self.addCleanup(mock.stop)

    def request_mail(self, email="Pilot@example.org"):
        return self.client.post(self.url, {"email": email})

    def confirm(self, password="Better-Example-9841"):
        link = next(s for s in mail.outbox[0].body.splitlines() if s.startswith("https://study.example/reset-password#"))
        uid, token = link.split("#")[1].split("/")
        return self.client.post(self.url+"confirm/", {"uid":uid, "token":token, "password":password})

    def test_roundtrip(self):
        self.assertEqual(self.request_mail().status_code, 202)
        self.assertEqual(len(mail.outbox), 1)
        self.assertEqual(self.confirm("12345678").status_code, 400)
        self.assertEqual(self.confirm().status_code, 204)
        self.assertEqual(self.confirm().status_code, 400)
        self.user.refresh_from_db()
        self.assertTrue(self.user.check_password("Better-Example-9841"))
        self.assertFalse(self.user.check_password("Old-Test-419"))

    def test_private(self):
        missing = self.request_mail("unknown@example.org")
        self.assertEqual(len(mail.outbox), 0)
        self.assertEqual(missing.status_code, self.request_mail().status_code)
        self.assertEqual(missing.content, b"")

    def test_expired(self):
        self.request_mail()
        with self.settings(PASSWORD_RESET_TIMEOUT=-1):
            self.assertEqual(self.confirm().status_code,400)

    def test_limit(self):
        for _ in range(5):
            self.assertEqual(self.request_mail().status_code,202)
        self.assertEqual(len(mail.outbox),3)

    def test_inactive(self):
        self.user.is_active=False
        self.user.save()
        self.request_mail()
        self.assertEqual(len(mail.outbox),0)

    @override_settings(RESET_ENABLED=False)
    def test_unconfigured(self):
        self.assertEqual(self.request_mail().status_code,503)

    def test_revoke(self):
        from rest_framework_simplejwt.settings import api_settings
        if not api_settings.CHECK_REVOKE_TOKEN:
            self.skipTest("Recovery disabled in host settings")
        old=AccessToken.for_user(self.user)
        self.request_mail()
        self.assertEqual(self.confirm().status_code,204)
        with self.assertRaises(AuthenticationFailed):
            JWTAuthentication().get_user(old)
