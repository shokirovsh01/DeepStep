from datetime import timedelta

from django.contrib.auth import get_user_model
from rest_framework.test import APITestCase

from apps.accounts.models import Note, Notification
from apps.submissions.models import SolutionBranch

from .daily import today
from .models import Challenge, GroupAssignment, PracticeSet, QuizQuestion, StudyGroup


SOURCE = (
    "Ускорение равно отношению равнодействующей силы к массе тела. "
    "Инерциальная система отсчёта задаёт условия применимости первого закона Ньютона. "
    "Сопротивление резистора выражается отношением напряжения к силе тока. "
    "Напряжение на участке цепи измеряется в вольтах. "
    "Молярная масса связывает количество вещества с массой образца. "
    "График линейной функции изображается прямой с постоянным наклоном. "
    "Массовая доля определяется отношением массы компонента к массе раствора."
)
CUSTOM = {"prompt": "How many metres?", "options": ["1 m", "2 m", "3 m", "4 m"],
          "correct_index": 1, "explanation": "Distance equals speed multiplied by time."}


class AdvancedStudyTests(APITestCase):
    def setUp(self):
        self.client.default_format = "json"
        self.owner = get_user_model().objects.create_user(username="study-owner", is_staff=True)
        self.learner = get_user_model().objects.create_user(username="study-learner")
        self.stranger = get_user_model().objects.create_user(username="study-outsider")
        self.client.force_authenticate(self.owner)
        self.root = "/api/v1/practice/"

    def test_today_plan_search_and_draft_remain_private(self):
        Note.objects.create(user=self.owner, title="Закон Ома", content="Напряжение")
        Note.objects.create(user=self.learner, title="Закон Ома чужой", content="Чужая заметка")
        self.assertEqual(len(self.client.get(self.root + "search/", {"q": "закон ома"}).json()), 1)
        plan = self.root + "study-plan/"
        result = self.client.put(plan, {"subject": "Физика", "exam_date": str(today() + timedelta(days=5)),
                                       "topics": ["Закон Ома", "Второй закон Ньютона"]})
        self.assertEqual(result.status_code, 200, result.content)
        self.assertEqual(self.client.get(self.root + "today/").json()["topic"], "Закон Ома")
        self.assertEqual(self.client.patch(plan, {"index": 0, "done": True}).json()["completed"], [0])
        self.assertEqual(self.client.get(self.root + "today/").json()["topic"], "Второй закон Ньютона")
        path = self.root + "draft/study-physics/"
        draft = {"text": "I = U/R", "strokes": [[[0.1, 0.3], [0.6, 0.7]]]}
        self.assertEqual(self.client.put(path, draft).json(), draft)
        self.client.force_authenticate(self.learner)
        self.assertEqual(self.client.get(path).json(), {"text": "", "strokes": []})

    def test_material_excerpts_are_local_and_result_can_be_saved_as_cards(self):
        generated = self.client.post(self.root + "from-material/", {"title": "Конспект", "text": SOURCE})
        self.assertEqual(generated.status_code, 201, generated.content)
        practice_id = generated.json()["id"]
        path = self.root + practice_id + "/"
        questions = PracticeSet.objects.get(pk=practice_id).questions
        self.assertEqual(len(questions), 5)
        self.assertNotIn("correct_index", self.client.get(path).json()["questions"][0])
        answers = [(item["correct_index"] + 1) % 4 for item in questions]
        graded = self.client.post(path, {"answers": answers}).json()["result"]
        self.assertTrue(all(item["source_quote"] in SOURCE for item in graded["feedback"]))
        save_path = self.root + "review-cards/from-result/"
        cards = self.client.post(save_path, {"practice_id": practice_id}).json()
        self.assertEqual(len(cards), 5)
        self.assertEqual(cards, self.client.post(save_path, {"practice_id": practice_id}).json())
        self.client.force_authenticate(self.learner)
        self.assertEqual(self.client.post(save_path, {"practice_id": practice_id}).status_code, 404)

    def test_groups_live_round_and_teacher_feedback(self):
        practice = PracticeSet.objects.create(owner=self.owner, kind=PracticeSet.SHARED, title="Practice", questions=[CUSTOM])
        group = StudyGroup.objects.create(owner=self.owner, title="8 класс")
        group.members.add(self.learner)
        base = self.root + f"groups/{group.pk}/"
        deadline = today() + timedelta(days=2)
        self.assertEqual(self.client.post(base + "assign/", {"practice_id": practice.pk, "deadline": f"{deadline}T18:00:00+05:00"}).status_code, 204)
        self.assertTrue(Notification.objects.filter(user=self.learner, title=group.title).exists())
        self.assertEqual(self.client.get(base).json()["assignments"][0]["pending"], [self.learner.username])
        feedback = {"practice_id": practice.pk, "learner": self.learner.username, "message": "Проверь единицы."}
        self.assertEqual(self.client.post(base + "feedback/", feedback).status_code, 204)
        response = self.client.post(self.root + "live/", {"group_id": group.pk, "practice_id": practice.pk})
        self.assertEqual(response.status_code, 201, response.content)
        room = self.root + "live/" + response.json()["code"] + "/"
        self.assertEqual(self.client.post(room + "advance/", {"phase": "waiting", "position": 0}).status_code, 204)
        self.client.force_authenticate(self.stranger)
        self.assertEqual(self.client.get(room).status_code, 404)
        self.client.force_authenticate(self.learner)
        self.assertEqual(self.client.get(base).json()["assignments"][0]["feedback"][0]["message"], feedback["message"])
        self.assertNotIn("correct_index", self.client.get(room).json())
        self.assertEqual(self.client.post(room, {"choice": 1, "position": 0}).status_code, 204)
        self.client.force_authenticate(self.owner)
        self.assertEqual(self.client.post(room + "advance/", {"phase": "question", "position": 0}).status_code, 204)
        self.assertEqual(self.client.get(room).json()["votes"], [{"choice": 1, "count": 1}])

    def test_peer_and_verified_bank_respect_roles(self):
        challenge = Challenge.objects.create(title="Решение", slug="public-peer-fixture")
        branch = SolutionBranch.objects.create(user=self.owner, challenge=challenge, title="Решение по шагам")
        root = self.root + "peer/"
        item = self.client.post(root, {"branch_id": branch.pk, "step": "Проверь второй шаг."})
        self.assertEqual(item.status_code, 201, item.content)
        branch.is_public = False
        branch.save(update_fields=["is_public"])
        self.client.force_authenticate(self.learner)
        self.assertEqual(self.client.get(root + str(item.json()["id"]) + "/").status_code, 404)
        practice = PracticeSet.objects.create(owner=self.learner, kind=PracticeSet.AI, title="AI", questions=[CUSTOM])
        report = self.client.post(self.root + "reports/", {"practice_id": practice.pk, "position": 0, "comment": "Проверьте числа."})
        self.assertEqual(report.status_code, 201, report.content)
        path = self.root + "reports/admin/" + str(report.json()["id"]) + "/"
        data = {"resolution": "Проверено.", "correction": CUSTOM, "publish_category": "physics"}
        self.assertEqual(self.client.patch(path, data).status_code, 403)
        self.client.force_authenticate(self.owner)
        self.assertEqual(self.client.patch(path, data).status_code, 204)
        self.assertTrue(QuizQuestion.objects.get(prompt=CUSTOM["prompt"]).verified)
