from datetime import timedelta
from uuid import uuid4

from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from .models import User, TrialPlan, TrialEvent


class PlansTests(TestCase):
    plans = "/api/v1/plans/"
    cloud = "/api/v1/cloud/"

    def setUp(self):
        self.user = User.objects.create_user(username="learner36")
        self.student = APIClient()
        self.student.force_authenticate(self.user)
        self.admin = APIClient()
        self.admin.force_authenticate(User.objects.create_user(username="staff36", is_staff=True))

    def event(self, tier="Pro", action="assign"):
        return dict(key=str(uuid4()), action=action, username=self.user.username, days=7, tier=tier,
                    grant=self.student.get(self.plans).json()["grant"])

    def assign(self, tier="Pro"):
        data = self.event(tier)
        result = self.admin.post(self.plans, data, format="json")
        self.assertEqual(result.status_code, 200, result.data)
        return data

    def send(self, **data):
        return self.student.post(self.cloud, data, format="json")

    def test_lifecycle(self):
        self.assertEqual(self.student.get(self.plans).json()["tier"], "Free")
        self.assertEqual(self.student.post(self.plans, self.event(), format="json").status_code, 403)
        self.assertEqual(self.student.get(self.plans+"?username=staff36").status_code, 403)
        first = self.assign()
        old_cancel = self.event(action="cancel")
        self.assign("Ultra")
        self.assertEqual(self.student.post(self.plans, old_cancel, format="json").status_code, 400)
        self.assertEqual(self.admin.post(self.plans, first, format="json").json()["tier"], "Ultra")
        self.assertEqual(TrialEvent.objects.count(), 2)
        self.assertEqual(self.admin.post(self.plans, dict(first, days=8), format="json").status_code, 409)
        self.assertEqual(self.student.post(self.plans, self.event(action="refund"), format="json").status_code, 403)
        self.assertEqual(self.admin.post(self.plans, self.event(action="refund"), format="json").json()["tier"], "Free")
        self.assign()
        self.assertEqual(self.student.post(self.plans, self.event(action="cancel"), format="json").json()["tier"], "Free")
        self.user.refresh_from_db()
        self.assertFalse(self.user.is_staff)

    def test_limits_and_export(self):
        new = dict(action="save", revision=0, title="demo", text="x")
        self.assertEqual(self.send(**dict(new, text="я"*8193)).status_code, 400)
        pk = self.send(**new).json()["id"]
        self.assertEqual(self.admin.get(self.cloud+"?id="+str(pk)).status_code, 404)
        self.assertEqual(self.admin.post(self.cloud, dict(action="delete", id=pk, revision=1), format="json").status_code, 404)
        for i in range(1, 5):
            self.assertEqual(self.send(action="save", revision=i, id=pk, text=str(i)).status_code, 200)
        save = dict(action="save", revision=5, id=pk, text="a\nb")
        self.assertEqual(self.send(**save).status_code, 400)
        self.send(**new)
        self.assertEqual(self.send(**new).status_code, 400)
        self.assign()
        self.assertEqual(self.send(**save).status_code, 200)
        self.assertEqual(self.send(**save).status_code, 409)
        compare = dict(action="compare", revision=6, id=pk, number=1)
        self.assertEqual(self.send(**compare).status_code, 403)
        self.assign("Ultra")
        self.assertEqual(self.send(**compare).json()["lines"], [1, 2])
        self.assertEqual(self.send(**new).status_code, 200)
        TrialPlan.objects.update(ends=timezone.now()-timedelta(seconds=1))
        self.assertEqual(self.student.get(self.plans).json()["tier"], "Free")
        self.assertEqual(self.send(**compare).status_code, 403)
        self.assertEqual(self.send(**new).status_code, 400)
        versions = self.student.get(self.cloud+"?id="+str(pk)).json()["versions"]
        self.assertEqual(len(versions), 6)
        self.assertEqual(versions[0]["text"], save["text"])
        self.assertEqual(self.send(**dict(compare, action="forget")).status_code, 200)
        self.assertEqual(self.send(action="delete", revision=7, id=pk).status_code, 200)
