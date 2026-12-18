from django.test import TestCase
from rest_framework.test import APIClient
from apps.skills.models import SkillCategory
from apps.tasks.models import QuizAttempt
from .models import User


class UniverseTests(TestCase):
    url = "/api/v1/universe/"

    def setUp(self):
        self.author = APIClient()
        self.student = APIClient()
        self.student_user = User.objects.create_user(username="learner35")
        self.student.force_authenticate(self.student_user)
        self.author.force_authenticate(User.objects.create_user(username="creator35"))

    def test_visibility_grading_resume(self):
        self.assertIn(APIClient().get(self.url).status_code, [401, 403])
        lesson = dict(text="Урок", question="Столица?", answer="Душанбе")
        result = self.author.post(self.url, dict(action="create", title="Города", lessons=[lesson]*2), format="json")
        code = result.json()["code"]

        def post(client, action, **params):
            return client.post(self.url, dict(code=code, action=action, **params), format="json").status_code

        self.assertEqual(post(self.student, "publish"), 404)
        self.assertEqual(post(self.student, "join"), 404)
        self.assertEqual(post(self.author, "publish"), 200)
        self.assertEqual(post(self.student, "join"), 200)
        self.assertNotIn("answer", self.student.get(self.url).json()["library"][0])
        self.assertEqual(post(self.student, "answer", index=0, answer="X"), 400)
        self.assertEqual(post(self.student, "answer", index=0, answer=" душанбе "), 200)
        self.assertEqual(post(self.student, "answer", index=0, answer="душанбе"), 409)
        self.assertEqual(post(self.author, "hide"), 200)
        self.assertNotIn("text", self.student.get(self.url).json()["library"][0])
        self.assertEqual(post(self.student, "answer", index=1, answer="Душанбе"), 404)
        self.assertEqual(post(self.author, "publish"), 200)
        self.assertEqual(post(self.student, "answer", index=1, answer="Душанбе"), 200)
        self.assertEqual(self.student.get(self.url).json()["library"][0]["done"], 2)

    def test_twin_private(self):
        cat = SkillCategory.objects.create(name="Тест35", slug="test35")
        QuizAttempt.objects.create(user=self.student_user, category=cat, round_key="a35",
                                   feedback=[{"is_correct": True}, {"is_correct": False}])
        self.assertEqual(self.student.get(self.url).json()["twin"], [dict(name=cat.name,right=1,total=2)])
        data = self.author.get(self.url).json()
        self.assertEqual(data["twin"], [])
        self.assertGreaterEqual(data["rounds"], 1)
