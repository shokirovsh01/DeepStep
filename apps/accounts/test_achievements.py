from django.contrib.auth import get_user_model
from django.utils import timezone
from rest_framework.test import APITestCase

from apps.checks.models import StudyMistake, StudyTraining, StudyTrainingStep, StudyWork
from apps.checks.study import save_study_work
from apps.checks.training import finish_if_done

from .models import UserProfile


class AchievementTests(APITestCase):
    def setUp(self):
        self.user = get_user_model().objects.create(username="achievement-learner", email="hidden@example.test")
        self.profile = UserProfile.objects.create(user=self.user, xp=7)
        self.client.force_authenticate(self.user)

    def work(self, subject, verdict="correct"):
        return StudyWork.objects.create(user=self.user, subject=subject, feedback={"verdict": verdict})

    def test_verified_fixes_unlock_titles_and_gallery_is_based_on_own_work(self):
        gallery = "/api/v1/achievements/"
        source = self.work("physics", "incorrect")
        mistake = StudyMistake.objects.create(work=source, issue_index=0, message="Check units.")

        save_study_work(
            {"subject": "physics", "revised_from": source, "solution": "6 m/s"},
            {"verdict": "correct", "changes": [{"issue_index": 0, "status": "fixed"}]},
            self.user,
        )
        self.assertTrue(self.profile.titles.filter(code="first_fix").exists())
        mistake.refresh_from_db()

        for message in ("Use newtons.", "Convert metres.", "Use seconds.", "Show the formula."):
            previous = self.work("physics", "partial")
            StudyMistake.objects.create(work=previous, message=message, issue_index=0, fixed_by=mistake.fixed_by)

        shown = {item["code"]: item for item in self.client.get(gallery).json()["achievements"]}
        self.assertTrue(shown["first_fix"]["earned"])
        self.assertTrue(shown["physics_repair"]["earned"])
        self.assertEqual(shown["mistake_detective"]["current"], 5)
        self.assertFalse(shown["mistake_detective"]["earned"])
        self.assertFalse(shown["three_disciplines"]["earned"])
        self.assertEqual(self.client.get(gallery).status_code, 200)
        self.assertEqual(self.profile.titles.count(), 2)

        picked = self.client.post("/api/v1/titles/active/", {"code": "physics_repair"}, format="json")
        self.assertEqual(picked.status_code, 200)
        self.assertEqual(picked.json()["active"]["code"], "physics_repair")
        self.assertEqual(picked.json()["xp"], 7)
        self.assertNotIn("physics_repair", [title["code"] for title in picked.json()["catalog"]])
        self.assertEqual(self.client.post("/api/v1/titles/active/", {"code": "perfect_five"}, format="json").status_code, 400)

        outsider = get_user_model().objects.create(username="achievement-viewer")
        self.client.force_authenticate(outsider)
        public = self.client.get("/api/v1/profiles/achievement-learner/").json()
        self.assertEqual({item["code"] for item in public["achievements"]}, {"first_fix", "physics_repair"})
        self.assertEqual(public["title"]["code"], "physics_repair")
        self.assertFalse(any(item["earned"] for item in self.client.get(gallery).json()["achievements"]))
        ranked = self.client.get("/api/v1/leaderboard/").json()
        self.assertEqual(ranked[0]["title"]["code"], "physics_repair")

    def test_only_five_correct_finished_training_steps_unlock_perfect_five(self):
        target = StudyMistake.objects.create(
            work=self.work("algebra", "incorrect"), issue_index=0, message="Check by substitution.",
        )
        partial = StudyTraining.objects.create(user=self.user, finished_at=timezone.now())
        for position in range(1, 6):
            StudyTrainingStep.objects.create(
                training=partial, mistake=target, position=position,
                answer=self.work("algebra") if position < 5 else None,
                skipped=position == 5,
            )
        gallery = "/api/v1/achievements/"
        previous = next(item for item in self.client.get(gallery).json()["achievements"] if item["code"] == "perfect_five")
        self.assertEqual(previous["current"], 4)
        self.assertFalse(previous["earned"])

        perfect = StudyTraining.objects.create(user=self.user)
        for position in range(1, 6):
            StudyTrainingStep.objects.create(training=perfect, mistake=target, position=position, answer=self.work("algebra"))
        self.assertFalse(self.profile.titles.filter(code="perfect_five").exists())
        finish_if_done(perfect.pk, self.user.pk)
        self.assertTrue(self.profile.titles.filter(code="perfect_five").exists())
        after = next(item for item in self.client.get(gallery).json()["achievements"] if item["code"] == "perfect_five")
        self.assertTrue(after["earned"])
        self.assertEqual(after["current"], 5)
