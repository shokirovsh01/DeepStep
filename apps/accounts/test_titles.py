from unittest.mock import patch
from uuid import uuid4

from django.contrib.auth import get_user_model
from rest_framework.test import APITestCase

from apps.submissions.models import BranchLike, SolutionBranch
from apps.tasks.models import Challenge

from .models import TitleUnlock, UserProfile
from .titles import TITLES


class TitlesTests(APITestCase):
    @patch("apps.accounts.cases.SystemRandom")
    def test_case_spends_points_once_and_publishes_only_the_active_title(self, random):
        random.return_value.choices.side_effect = [["curious"], ["lab_explorer"]]
        user = get_user_model().objects.create(username="rank-profile", email="private@example.test")
        profile = UserProfile.objects.create(user=user, xp=6, bio="Private bio")
        self.client.force_authenticate(user)

        attempt = {"request_id": str(uuid4())}
        first = self.client.post("/api/v1/title-cases/", attempt, format="json")
        self.assertEqual(first.status_code, 200, first.content)
        self.assertEqual(first.json()["points"], 3)
        self.assertEqual(self.client.post("/api/v1/title-cases/", attempt, format="json").json(), first.json())
        second = self.client.post("/api/v1/title-cases/", {"request_id": str(uuid4())}, format="json")
        self.assertEqual(second.status_code, 200, second.content)
        self.assertEqual(second.json()["points"], 0)
        self.assertNotEqual(first.json()["prize"], second.json()["prize"])
        self.assertEqual(self.client.post("/api/v1/title-cases/", {"request_id": str(uuid4())}, format="json").status_code, 409)

        prize = second.json()["prize"]
        unowned = next(code for code in TITLES if code not in (prize["code"], first.json()["prize"]["code"]))
        self.assertEqual(self.client.post("/api/v1/titles/active/", {"code": unowned}, format="json").status_code, 400)
        self.assertEqual(self.client.post("/api/v1/titles/active/", {"code": prize["code"]}, format="json").json()["active"], prize)
        profile.refresh_from_db()
        self.assertEqual(profile.xp, 0)
        self.assertEqual(profile.case_xp_spent, 6)
        self.assertEqual(profile.case_points_spent, 6)
        self.assertEqual(profile.titles.count(), 2)

        viewer = get_user_model().objects.create(username="rank-viewer")
        self.client.force_authenticate(viewer)
        public = self.client.get("/api/v1/profiles/rank-profile/").json()
        self.assertEqual(public["title"], prize)
        self.assertEqual(public["xp"], 0)
        ranking = self.client.get("/api/v1/leaderboard/").json()
        self.assertEqual(ranking[0]["title"], prize)
        self.assertEqual(ranking[0]["xp"], 0)
        for private in ("email", "bio", "language", "theme", "case_points_spent"):
            self.assertNotIn(private, public)
            self.assertNotIn(private, ranking[0])

    @patch("apps.accounts.cases.SystemRandom")
    def test_repeat_title_charges_once_and_keeps_the_same_chances(self, random):
        random.return_value.choices.return_value = ["curious"]
        user = get_user_model().objects.create(username="case-repeat")
        profile = UserProfile.objects.create(user=user, xp=5, active_title="curious")
        legacy = TitleUnlock.objects.create(profile=profile, code="curious", request_id=uuid4())
        self.client.force_authenticate(user)
        url = "/api/v1/title-cases/"

        replay = self.client.post(url, {"request_id": str(legacy.request_id)}, format="json").json()
        self.assertFalse(replay["duplicate"])
        self.assertEqual(replay["xp"], 5)
        random.return_value.choices.assert_not_called()

        request = {"request_id": str(uuid4())}
        response = self.client.post(url, request, format="json")
        self.assertEqual(response.status_code, 200, response.content)
        outcome = response.json()
        self.assertTrue(outcome["duplicate"])
        self.assertEqual(outcome["prize"]["code"], "curious")
        self.assertEqual(outcome["xp"], 2)
        self.assertEqual(self.client.post(url, request, format="json").json(), outcome)
        self.assertEqual(profile.titles.count(), 1)
        self.assertEqual(profile.case_openings.count(), 1)
        random.return_value.choices.assert_called_once_with(
            list(TITLES), weights=[weight for _, weight in TITLES.values()], k=1,
        )
        self.assertEqual(outcome["catalog"], replay["catalog"])
        chances = {item["code"]: item["chance"] for item in outcome["catalog"]}
        self.assertEqual((chances["curious"], chances["lab_explorer"], chances["polymath"]), (6.6, 0.6, 0.2))
        self.assertEqual(len(chances), 30)
        for tier, count, chance in (("common", 14, 92.4), ("rare", 11, 6.6), ("legendary", 5, 1.0)):
            values = [item["chance"] for item in outcome["catalog"] if item["tier"] == tier]
            self.assertEqual(len(values), count)
            self.assertAlmostEqual(sum(values), chance)

    def test_old_case_balance_is_respected_and_new_cases_charge_xp(self):
        user = get_user_model().objects.create(username="case-legacy")
        profile = UserProfile.objects.create(user=user, xp=7, case_points_spent=3)
        self.client.force_authenticate(user)
        collection = self.client.get("/api/v1/title-cases/").json()
        self.assertEqual((collection["xp"], collection["points"]), (7, 4))
        result = self.client.post("/api/v1/title-cases/", {"request_id": str(uuid4())}, format="json")
        self.assertEqual(result.status_code, 200, result.content)
        self.assertEqual((result.json()["xp"], result.json()["points"]), (4, 1))
        self.assertEqual(self.client.get("/api/v1/users/me/").json()["xp"], 4)
        profile.refresh_from_db()
        self.assertEqual((profile.case_points_spent, profile.case_xp_spent), (6, 3))

    def test_public_profile_shows_rank_opted_in_bio_and_public_activity(self):
        member = get_user_model().objects.create(username="profile-member")
        viewer = get_user_model().objects.create(username="profile-viewer")
        UserProfile.objects.create(user=member, xp=4, bio="I study physics.", show_bio=True)
        UserProfile.objects.create(user=viewer, xp=8)
        challenge = Challenge.objects.get(slug="solve-linear-equation")
        published = SolutionBranch.objects.create(
            user=member, challenge=challenge, title="Published solution", approach_summary="Clear steps.",
        )
        BranchLike.objects.create(branch=published, user=viewer)
        SolutionBranch.objects.create(user=member, challenge=challenge, title="Private solution", is_public=False)
        SolutionBranch.objects.create(user=member, challenge=challenge, title="Inactive solution", is_active=False)
        SolutionBranch.objects.create(user=viewer, challenge=challenge, title="Someone else's solution")
        self.client.force_authenticate(viewer)

        response = self.client.get("/api/v1/profiles/profile-member/")
        self.assertEqual(response.status_code, 200, response.content)
        data = response.json()
        self.assertEqual(data["rank"], 2)
        self.assertEqual(data["bio"], "I study physics.")
        self.assertEqual(data["public_solution_count"], 1)
        self.assertEqual([row["id"] for row in data["recent_solutions"]], [published.pk])
        self.assertEqual(data["recent_solutions"][0]["likes"], 1)
        feed = self.client.get("/api/v1/feed/?author=profile-member").json()
        self.assertEqual([row["id"] for row in feed], [published.pk])

        self.client.force_authenticate(member)
        changed = self.client.patch("/api/v1/users/me/", {"show_bio": False}, format="json")
        self.assertEqual(changed.status_code, 200, changed.content)
        self.assertNotIn("bio", self.client.get("/api/v1/profiles/profile-member/").json())
