from uuid import uuid4

from django.contrib.auth import get_user_model
from rest_framework.test import APITestCase

from apps.checks.models import StudyWork

from .models import Assessment, StudyGroup


class ClassroomFeaturesTests(APITestCase):
    def setUp(self):
        self.client.default_format = "json"
        users = get_user_model().objects
        self.teacher = users.create_user(username="classroom-teacher")
        self.learner = users.create_user(username="classroom-learner")
        self.other = users.create_user(username="classroom-outsider")
        self.group = StudyGroup.objects.create(owner=self.teacher, title="Школьные задачи")
        self.group.members.add(self.learner)
        self.client.force_authenticate(self.teacher)

    def test_assessment_pairs_topics_and_hides_the_other_variant(self):
        root = f"/api/v1/practice/groups/{self.group.pk}/assessments/"
        form = {"title": "Проверочная", "categories": ["algebra", "physics"], "difficulty": 3, "per_subject": 1}
        response = self.client.post(root, form)
        self.assertEqual(response.status_code, 201, response.content)
        item = Assessment.objects.get(pk=response.json()["id"])
        left, right = item.variant_a.questions, item.variant_b.questions
        self.assertEqual([q["subject"] for q in left], [q["subject"] for q in right])
        self.assertFalse({q["bank_id"] for q in left} & {q["bank_id"] for q in right})
        url = f"/api/v1/practice/assessments/{item.pk}/"
        self.client.force_authenticate(self.other)
        self.assertEqual(self.client.get(url).status_code, 404)
        self.client.force_authenticate(self.learner)
        self.assertEqual(self.client.post(root, form).status_code, 404)
        assigned = self.client.get(url).json()
        self.assertNotIn("variants", assigned)
        own = str(assigned["practice_id"])
        opposite = str(item.variant_b_id) if own == str(item.variant_a_id) else str(item.variant_a_id)
        self.assertEqual(self.client.get(f"/api/v1/practice/{opposite}/").status_code, 404)
        questions = left if own == str(item.variant_a_id) else right
        attempt = f"/api/v1/practice/{own}/"
        self.assertEqual(self.client.get(attempt).status_code, 200)
        answers = [(q["correct_index"] + 1) % 4 for q in questions]
        self.assertEqual(self.client.patch(attempt, {"answers": [answers[0], None], "revision": 1}).status_code, 204)
        self.assertEqual(self.client.get(attempt).json()["draft"], [answers[0], None])
        self.assertEqual(self.client.post(attempt, {"answers": answers, "revision": 2}).json()["result"]["score"], 0)
        self.client.force_authenticate(self.teacher)
        results = self.client.get(url).json()
        self.assertEqual(results["scores"][0]["username"], self.learner.username)
        self.assertEqual(len(results["hardest"]), 2)

    def test_board_comments_and_retries_are_private_and_idempotent(self):
        path = f"/api/v1/practice/groups/{self.group.pk}/board/"
        body = {"request_id": str(uuid4()), "points": [[0.1, 0.3], [0.6, 0.7]]}
        from unittest.mock import patch
        with patch("apps.accounts.conversations.broadcast") as broadcast, self.captureOnCommitCallbacks(execute=True):
            item = self.client.post(path, body).json()
            self.assertEqual(self.client.post(path, body).json()["id"], item["id"])
        broadcast.assert_awaited_once_with("group", self.group.pk)
        self.client.force_authenticate(self.learner)
        note = self.client.post(path, {"request_id": str(uuid4()), "message": "Согласен", "on_stroke": item["id"]})
        self.assertEqual(note.status_code, 201)
        self.assertEqual(self.client.get(path, {"after": item["id"]}).json()["items"], [note.json()])
        self.client.force_authenticate(self.other)
        self.assertEqual(self.client.get(path).status_code, 404)
        self.assertEqual(self.client.post(path, body).status_code, 404)

    def test_portfolio_is_opt_in_and_excludes_photos_and_feedback(self):
        first = StudyWork.objects.create(user=self.teacher, subject="physics", task="Условие",
                                         solution="Первый ответ", feedback={"summary": "Приватно"})
        work = StudyWork.objects.create(user=self.teacher, subject="physics", revised_from=first, task="Условие",
                                        solution="Уточнённый ответ", solution_photo=b"secret", feedback={"summary": "Скрыто"})
        url = f"/api/v1/portfolio/work/{work.pk}/"
        public = f"/api/v1/profiles/{self.teacher.username}/portfolio/"
        self.assertEqual(self.client.get(public).json(), [])
        result = self.client.put(url, {"title": "Две версии", "include_previous": True}).json()
        self.assertEqual(result["previous"]["solution"], "Первый ответ")
        self.client.force_authenticate(self.learner)
        self.assertEqual(self.client.put(url, {"title": "Чужая работа"}).status_code, 404)
        self.assertEqual(self.client.get(public).json()[0]["current"], {"task": "Условие", "solution": "Уточнённый ответ"})
        self.client.force_authenticate(self.teacher)
        self.assertEqual(self.client.delete(url).status_code, 204)
        self.assertEqual(self.client.get(public).json(), [])

    def test_group_marathon_weeks_and_access(self):
        from datetime import timedelta
        from django.utils import timezone
        from .models import PracticeSet, PracticeAttempt, GroupAssignment
        path = f"/api/v1/practice/groups/{self.group.pk}/"
        now = timezone.now()
        for days in (0, 7, 15):
            quiz = PracticeSet.objects.create(owner=self.teacher, kind="shared", title="Quiz", questions=[])
            assignment = GroupAssignment.objects.create(group=self.group, practice=quiz)
            GroupAssignment.objects.filter(pk=assignment.pk).update(assigned_at=now-timedelta(days=20))
            for user in (self.learner, self.other):
                PracticeAttempt.objects.create(user=user, practice=quiz, finished_at=now-timedelta(days=days))
        self.client.force_authenticate(self.other)
        self.assertNotIn("marathons", self.client.get(path).json())
        self.client.force_authenticate(self.learner)
        weeks = self.client.get(path).json()["marathons"]
        self.assertEqual([w["total"] for w in weeks], [1, 1])
        self.assertTrue(weeks[0]["ranking"][0]["mine"])
        self.group.members.add(self.other)
        week = self.client.get(path).json()["marathons"][0]
        self.assertEqual([row["rank"] for row in week["ranking"]], [1, 1])
        self.assertEqual(week["total"], 2)

    def test_group_course_access_and_progress(self):
        from django.utils import timezone
        from .models import PracticeAttempt, PracticeSet
        path = f"/api/v1/practice/groups/{self.group.pk}/courses/"
        def quiz(user):
            return PracticeSet.objects.create(owner=user, kind="shared", title="Test", questions=[])
        a, b = quiz(self.teacher), quiz(self.teacher)
        form = {"title": "Course", "lessons": [
            {"title": "Intro", "text": "One", "quiz": str(a.pk)},
            {"title": "Next", "text": "Two", "quiz": str(b.pk)}]}
        PracticeAttempt.objects.create(user=self.learner, practice=b, finished_at=timezone.now())
        PracticeAttempt.objects.create(user=self.learner, practice=a)
        self.assertEqual(self.client.post(path, form).status_code, 201)
        self.assertEqual(self.client.post(path, form).status_code, 409)
        self.assertEqual(self.group.assignments.count(), 2)
        form["title"] = "Clone"
        form["lessons"][0]["quiz"] = str(b.pk)
        self.assertEqual(self.client.post(path, form).status_code, 400)
        form["lessons"][0]["quiz"] = str(quiz(self.other).pk)
        self.assertEqual(self.client.post(path, form).status_code, 400)
        self.client.force_authenticate(self.other)
        self.assertEqual(self.client.get(path).status_code, 404)
        self.group.members.add(self.other)
        self.client.force_authenticate(self.teacher)
        self.assertEqual(len(self.client.get(path).json()[0]["progress"]), 2)
        self.client.force_authenticate(self.learner)
        self.assertEqual(self.client.post(path, form).status_code, 403)
        data = self.client.get(path).json()
        self.assertEqual(data[0]["progress"], [{"name": self.learner.username, "completed": [1]}])
        self.assertEqual(data[0]["lessons"][0]["text"], "One")

    def test_certificate_access_completion_and_revocation(self):
        from django.utils import timezone
        from .models import PracticeAttempt, PracticeSet
        quiz = PracticeSet.objects.create(owner=self.teacher, kind="shared", title="Quiz", questions=[])
        course = self.group.courses.create(title="Science", lessons=[{"quiz": str(quiz.pk), "text": "Private"}])
        path = f"/api/v1/practice/groups/{self.group.pk}/courses/{course.pk}/certificate/"
        self.assertEqual(self.client.post(path).status_code, 403)
        self.client.force_authenticate(self.other)
        self.assertEqual(self.client.post(path).status_code, 404)
        self.client.force_authenticate(self.learner)
        self.assertEqual(self.client.post(path).status_code, 409)
        PracticeAttempt.objects.create(practice=quiz, user=self.learner, finished_at=timezone.now())
        code = self.client.post(path).json()["id"]
        self.assertEqual(self.client.post(path).json()["id"], code)
        url = f"/api/v1/practice/certificates/{code}/"
        self.client.force_authenticate(None)
        data = self.client.get(url).json()
        self.assertEqual(set(data), {"course", "recipient", "lessons", "issued_at", "id"})
        self.assertEqual(data["recipient"], self.learner.username)
        self.assertIn(self.client.delete(url).status_code, (401, 403))
        self.client.force_authenticate(self.other)
        self.assertEqual(self.client.delete(url).status_code, 404)
        self.client.force_authenticate(self.learner)
        self.assertEqual(self.client.delete(url).status_code, 204)
        self.assertEqual(self.client.get(url).status_code, 404)
        self.assertNotEqual(self.client.post(path).json()["id"], code)
