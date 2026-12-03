from datetime import datetime, time, timedelta

from django.contrib.auth import get_user_model
from django.utils import timezone
from rest_framework.test import APITestCase

from .daily import STUDY_ZONE, today
from .models import GroupAssignment, PracticeAttempt, PracticeSet, StudyGroup


class HomeworkAndTeamQuizTests(APITestCase):
    def setUp(self):
        model = get_user_model()
        self.owner = model.objects.create_user(username="week-teacher")
        self.one = model.objects.create_user(username="week-first")
        self.two = model.objects.create_user(username="week-second")
        self.three = model.objects.create_user(username="week-third")
        self.outsider = model.objects.create_user(username="week-outsider")
        self.group = StudyGroup.objects.create(owner=self.owner, title="Физика")
        self.group.members.add(self.one, self.two, self.three)
        self.practice = PracticeSet.objects.create(owner=self.owner, kind=PracticeSet.SHARED, title="Тест",
                                                   questions=[{"prompt": "1 + 1?", "correct_index": 1,
                                                               "options": ["1", "2", "3", "4"],
                                                               "explanation": "Один плюс один — два."}])
        self.day = today()
        deadline = timezone.make_aware(datetime.combine(self.day, time(23, 30)), STUDY_ZONE)
        GroupAssignment.objects.create(group=self.group, practice=self.practice, deadline=deadline)

    def test_homework_week_links_drafts_and_group_completion(self):
        endpoint = "/api/v1/practice/homework/"
        self.client.force_authenticate(self.one)
        first = self.day - timedelta(days=self.day.weekday())
        payload = {"title": "Опыт", "subject": "Физика", "due_on": self.day.isoformat(), "draft": "Черновик",
                   "destination": f"/practice/{self.practice.pk}"}
        self.assertEqual(self.client.post(endpoint, {**payload, "destination": "//example.com"}, format="json").status_code, 400)
        response = self.client.post(endpoint, payload, format="json")
        self.assertEqual(response.status_code, 201, response.content)
        item = endpoint + str(response.json()["id"]) + "/"
        week = self.client.get(endpoint).json()
        self.assertEqual(week["week"], first.isoformat())
        self.assertEqual(week["items"][0]["draft"], "Черновик")
        self.assertEqual(week["assigned"][0]["due_on"], self.day.isoformat())
        self.assertFalse(week["assigned"][0]["done"])
        PracticeAttempt.objects.create(user=self.one, practice=self.practice, finished_at=timezone.now(), answers=[1])
        self.assertTrue(self.client.get(endpoint).json()["assigned"][0]["done"])
        self.assertTrue(self.client.patch(item, {"done": True}, format="json").json()["done"])
        after = (first + timedelta(days=7)).isoformat()
        self.assertEqual(self.client.get(endpoint, {"week": after}).json()["items"], [])
        self.client.force_authenticate(self.outsider)
        self.assertEqual(self.client.get(endpoint).json()["assigned"], [])
        self.assertEqual(self.client.patch(item, {"done": True}, format="json").status_code, 404)

    def test_teams_keep_rosters_private_and_report_results_after_the_round(self):
        self.client.force_authenticate(self.owner)
        room = self.client.post("/api/v1/practice/live/", {"group_id": str(self.group.pk),
                                "practice_id": str(self.practice.pk), "teams": True}, format="json")
        self.assertEqual(room.status_code, 201, room.content)
        endpoint = "/api/v1/practice/live/" + room.json()["code"] + "/"

        def advance(phase):
            self.client.force_authenticate(self.owner)
            self.assertEqual(self.client.post(endpoint + "advance/", {"phase": phase, "position": 0},
                                              format="json").status_code, 204)

        advance("waiting")
        self.client.force_authenticate(self.outsider)
        self.assertEqual(self.client.get(endpoint).status_code, 404)
        for user, expected, choice in [(self.one, "blue", 0), (self.two, "orange", 1), (self.three, "blue", 1)]:
            self.client.force_authenticate(user)
            data = self.client.get(endpoint).json()
            self.assertEqual(data["my_team"], expected)
            self.assertNotIn("score", data["teams"][0])
            self.assertNotIn("correct_index", data["question"])
            for _ in range(2):
                self.assertEqual(self.client.post(endpoint, {"position": 0, "choice": choice}, format="json").status_code, 204)
        advance("question")
        self.assertEqual(self.client.get(endpoint).json()["correct_index"], 1)
        advance("review")
        result = self.client.get(endpoint).json()
        self.assertEqual({team["id"]: (team["score"], team["possible"]) for team in result["teams"]},
                         {"blue": (1, 2), "orange": (1, 1)})
        self.assertEqual(result["hardest"][0]["wrong"], 1)
        self.assertEqual(result["hardest"][0]["total"], 3)
        self.assertEqual(result["hardest"][0]["answer"], "2")
