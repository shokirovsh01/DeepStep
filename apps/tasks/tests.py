from django.contrib.auth import get_user_model
from django.core import signing
from rest_framework.test import APITestCase

from apps.accounts.models import UserProfile

from .models import Challenge, QuizAttempt, QuizQuestion
from .quiz import ROUND_SALT


class QuizTests(APITestCase):
    python_round = "/api/v1/challenges/quiz/python/"

    def test_round_has_unique_questions_and_avoids_the_previous_round(self):
        categories = self.client.get("/api/v1/challenges/quiz/categories/")
        self.assertEqual(categories.status_code, 200)
        self.assertTrue({"python", "javascript", "web"} <= {item["slug"] for item in categories.json()})

        first = self.client.get(self.python_round)
        self.assertEqual(first.status_code, 200)
        questions = first.json()["questions"]
        first_ids = {item["id"] for item in questions}
        self.assertEqual(len(first_ids), 4)
        self.assertEqual(set(questions[0]), {"id", "prompt", "options"})

        query = "&".join(f"previous={question_id}" for question_id in first_ids)
        second = self.client.get(self.python_round + "?" + query)
        self.assertEqual(second.status_code, 200)
        second_ids = {item["id"] for item in second.json()["questions"]}
        self.assertEqual(len(second_ids), 4)
        self.assertTrue(first_ids.isdisjoint(second_ids))

    def test_expanded_bank_is_grouped_and_graded(self):
        categories = self.client.get("/api/v1/challenges/quiz/categories/").json()
        by_slug = {category["slug"]: category for category in categories}
        self.assertGreaterEqual(len(by_slug), 32)
        self.assertGreaterEqual(min(item["question_count"] for item in categories), 80)
        for group, slug in (("school", "geometry"), ("university", "statistics"), ("sport", "chess")):
            self.assertEqual(by_slug[slug]["quiz_group"], group)
            self.assertGreaterEqual(by_slug[slug]["question_count"], 8)
            url = f"/api/v1/challenges/quiz/{slug}/"
            round_data = self.client.get(url).json()
            questions = QuizQuestion.objects.in_bulk([item["id"] for item in round_data["questions"]])
            answers = [questions[item["id"]].correct_index for item in round_data["questions"]]
            result = self.client.post(url, {"round_token": round_data["round_token"], "answers": answers}, format="json")
            self.assertEqual(result.status_code, 200)
            self.assertEqual(result.json()["score"], 4)
            self.assertTrue(all(item["explanation"] for item in result.json()["feedback"]))

    def test_answers_are_graded_against_the_ordered_round(self):
        first = self.client.get(self.python_round).json()
        ids = [item["id"] for item in first["questions"]]
        questions = QuizQuestion.objects.in_bulk(ids)
        answers = [questions[question_id].correct_index for question_id in ids]
        answers[0] = (answers[0] + 1) % 4
        data = {"round_token": first["round_token"], "answers": answers}
        scored = self.client.post(self.python_round, data, format="json")
        self.assertEqual(scored.status_code, 200)
        self.assertEqual(scored.json()["score"], 3)
        self.assertEqual(scored.json()["total"], 4)
        self.assertEqual(
            scored.json()["feedback"][0],
            {
                "question_id": ids[0],
                "correct_index": questions[ids[0]].correct_index,
                "is_correct": False,
                "explanation": questions[ids[0]].explanation,
            },
        )
        self.assertEqual(self.client.post(self.python_round, {**data, "answers": [0]}, format="json").status_code, 400)
        self.assertEqual(self.client.post("/api/v1/challenges/quiz/web/", data, format="json").status_code, 409)

    def test_retry_contains_only_missed_questions_and_links_written_task(self):
        python_task = Challenge.objects.get(slug="when-to-use-list-or-dict")
        advanced = Challenge.objects.create(
            slug="advanced-python", title="Advanced Python", difficulty="hard"
        )
        advanced.skills.add(*python_task.skills.all())
        first = self.client.get(self.python_round).json()
        ids = [item["id"] for item in first["questions"]]
        questions = QuizQuestion.objects.in_bulk(ids)
        answers = [questions[question_id].correct_index for question_id in ids]
        for position in (0, 2):
            answers[position] = (answers[position] + 1) % 4

        graded = self.client.post(
            self.python_round,
            {"round_token": first["round_token"], "answers": answers},
            format="json",
        ).json()
        self.assertEqual(graded["recommendation"]["slug"], "when-to-use-list-or-dict")
        retry_token = graded["retry_token"]
        retry = self.client.get(self.python_round, {"retry": retry_token})
        self.assertEqual(retry.status_code, 200, retry.content)
        self.assertEqual([item["id"] for item in retry.json()["questions"]], [ids[0], ids[2]])

        replay = self.client.post(
            self.python_round,
            {
                "round_token": retry.json()["round_token"],
                "answers": [questions[ids[0]].correct_index, questions[ids[2]].correct_index],
            },
            format="json",
        )
        self.assertEqual(replay.json()["score"], 2)
        self.assertIsNone(replay.json()["retry_token"])
        self.assertEqual(self.client.get(
            "/api/v1/challenges/quiz/web/", {"retry": retry_token}
        ).status_code, 400)

    def test_history_is_private_and_a_repeated_submit_does_not_duplicate_the_attempt(self):
        history_url = "/api/v1/challenges/quiz/history/list/"
        self.assertEqual(self.client.get(history_url).status_code, 401)
        user = get_user_model().objects.create(username="quiz-learner")
        self.client.force_authenticate(user)
        round_data = self.client.get(self.python_round).json()
        ids = [item["id"] for item in round_data["questions"]]
        questions = QuizQuestion.objects.in_bulk(ids)
        answers = [(questions[question_id].correct_index + 1) % 4 for question_id in ids]
        data = {"round_token": round_data["round_token"], "answers": answers}

        self.assertEqual(self.client.post(self.python_round, data, format="json").status_code, 200)
        self.assertEqual(self.client.post(self.python_round, data, format="json").status_code, 200)
        history = self.client.get(history_url).json()
        self.assertEqual(len(history), 1)
        self.assertEqual(history[0]["category"]["slug"], "python")
        self.assertEqual(history[0]["score"], 0)
        self.assertTrue(history[0]["retry_token"])
        self.assertEqual(QuizAttempt.objects.filter(user=user).count(), 1)

        other = get_user_model().objects.create(username="another-quiz-learner")
        self.client.force_authenticate(other)
        self.assertEqual(self.client.get(history_url).json(), [])

    def test_deck_exhausts_a_category_before_starting_a_new_cycle(self):
        seen = []
        last = []
        count = QuizQuestion.objects.filter(category__slug="python", is_published=True).count()
        for offset in range(0, count, 4):
            size = min(4, count - offset)
            response = self.client.get(self.python_round, {"seen": ",".join(map(str, seen)), "previous": last})
            self.assertEqual(response.status_code, 200, response.content)
            self.assertFalse(response.json()["reset_seen"])
            ids = [item["id"] for item in response.json()["questions"]]
            self.assertEqual(len(ids), size)
            self.assertTrue(set(seen).isdisjoint(ids))
            seen += ids
            last = ids

        response = self.client.get(self.python_round, {"seen": ",".join(map(str, seen)), "previous": last})
        self.assertTrue(response.json()["reset_seen"])
        self.assertTrue(set(last).isdisjoint(item["id"] for item in response.json()["questions"]))

    def test_correct_questions_award_xp_once_and_rank_only_their_category(self):
        user = get_user_model().objects.create(username="ranked-learner")
        self.client.force_authenticate(user)
        first = self.client.get(self.python_round).json()
        ids = [item["id"] for item in first["questions"]]
        questions = QuizQuestion.objects.in_bulk(ids)
        answers = [questions[question_id].correct_index for question_id in ids]
        data = {"round_token": first["round_token"], "answers": answers}
        graded = self.client.post(self.python_round, data, format="json")
        self.assertEqual(graded.json()["xp_earned"], 4)

        another_token = signing.dumps(
            [questions[ids[0]].category_id, ids, "different-round"], salt=ROUND_SALT
        )
        duplicate_topic = self.client.post(
            self.python_round, {**data, "round_token": another_token}, format="json"
        )
        self.assertEqual(duplicate_topic.json()["xp_earned"], 0)
        again = self.client.post(self.python_round, data, format="json")
        self.assertEqual(again.json()["xp_earned"], 4)
        self.assertEqual(UserProfile.objects.get(user=user).xp, 4)
        python = self.client.get("/api/v1/leaderboard/", {"category": "python"})
        self.assertEqual(python.json()[0]["xp"], 4)
        self.assertNotIn("email", python.json()[0])
        self.assertEqual(self.client.get("/api/v1/leaderboard/", {"category": "physics"}).json(), [])
