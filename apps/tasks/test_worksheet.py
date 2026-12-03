from django.contrib.auth import get_user_model
from rest_framework.test import APITestCase


class WorksheetSyncTests(APITestCase):
    url = "/api/v1/practice/worksheet/"

    def setUp(self):
        users = get_user_model().objects
        self.first = users.create_user(username="worksheet-first")
        self.second = users.create_user(username="worksheet-second")
        self.data = {
            "round": {"subject": "physics", "level": "start", "seed": 28, "answers": ["5", "", "", "", ""]},
            "history": [{"subject": "algebra", "level": "practice", "score": 4, "date": "2026-12-02T07:00:00Z"}],
        }

    def save(self, revision, data):
        return self.client.put(self.url, {
            "account": self.first.username,
            "revision": revision,
            "data": data,
        }, format="json")

    def test_same_account_resume_and_version_conflict(self):
        self.client.force_authenticate(self.first)
        url = self.url + "?account=" + self.first.username
        self.assertEqual(self.client.get(url).json(), {"revision": 0, "data": None})
        first = self.save(0, self.data)
        self.assertEqual(first.status_code, 200)
        self.assertEqual(self.client.get(url).json(), first.json())
        self.assertEqual(self.save(0, self.data).json(), first.json())

        changed = {**self.data, "round": {**self.data["round"], "answers": ["5", "7", "", "", ""]}}
        second = self.save(1, changed)
        self.assertEqual(second.json()["revision"], 2)
        conflict = self.save(1, self.data)
        self.assertEqual(conflict.status_code, 409)
        self.assertEqual(conflict.json(), second.json())

    def test_other_accounts_and_invalid_payload(self):
        self.client.force_authenticate(self.first)
        self.assertEqual(self.save(0, {**self.data, "round": {**self.data["round"], "seed": 997}}).status_code, 400)
        self.assertEqual(self.save(0, self.data).status_code, 200)
        self.client.force_authenticate(self.second)
        self.assertEqual(self.client.get(self.url + "?account=" + self.first.username).status_code, 403)
        self.assertEqual(self.save(0, self.data).status_code, 403)
        self.assertEqual(self.client.get(self.url + "?account=" + self.second.username).json(),
                         {"revision": 0, "data": None})
