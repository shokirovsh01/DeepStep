from datetime import timedelta
from unittest.mock import patch

from django.db import OperationalError
from django.http import HttpResponse
from django.test import RequestFactory, TestCase
from django.urls import resolve
from django.utils import timezone
from rest_framework.test import APIClient

from .failures import FailureMonitor, failure_summary
from .models import ApiFailure, User


class ApiFailureTests(TestCase):
    def request(self, pk, status=503):
        req = RequestFactory().get(f"/api/v1/statistics/admin/users/{pk}/?secret=private")
        req.resolver_match = resolve(req.path)
        return FailureMonitor(lambda _: HttpResponse(status=status))(req)

    def test_groups_without_ids_and_only_staff(self):
        self.request(98765)
        self.request(12345)
        self.request(12345, 500)
        self.request(12345, 404)
        client = APIClient()
        user = User.objects.create_user(username="operator")
        client.force_authenticate(user)
        url = "/api/v1/system-status/"
        self.assertEqual(client.get(url).status_code, 403)
        user.is_staff = True
        data = client.get(url).json()["failures"]
        self.assertEqual(data["total"], 3)
        self.assertEqual([g["count"] for g in data["groups"]], [2, 1])
        for group in data["groups"]:
            self.assertNotIn("private", group["route"])
            self.assertNotIn("98765", group["route"])

    def test_window_and_cleanup(self):
        self.request(1)
        ApiFailure.objects.update(day=timezone.now().date()-timedelta(days=7))
        self.assertEqual(failure_summary()["total"], 0)
        self.request(1)
        self.assertEqual(ApiFailure.objects.count(), 1)

    @patch("apps.accounts.failures.record_failure", side_effect=OperationalError())
    def test_outage(self, _):
        self.assertEqual(self.request(1).status_code, 503)
