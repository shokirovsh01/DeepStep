from datetime import timedelta
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from .models import ChessMatch


class OnlineChessTests(TestCase):
    root = "/api/v1/games/chess/"

    def setUp(self):
        users = get_user_model()
        self.white = users.objects.create_user(username="white", email="white@example.com")
        self.black = users.objects.create_user(username="black", email="black@example.com")
        self.visitor = users.objects.create_user(username="visitor", email="visitor@example.com")
        self.client = APIClient()
        self.login(self.white)
        response = self.client.post(self.root)
        self.assertEqual(response.status_code, 201, response.content)
        self.detail = self.root + response.json()["id"] + "/"

    def login(self, player):
        self.client.force_authenticate(user=player)

    def join(self):
        self.login(self.black)
        response = self.client.post(self.detail)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["side"], "b")
        return response.json()

    def action(self, revision, action="move", move=None):
        payload = {"action": action, "revision": revision}
        if move:
            payload["move"] = move
        return self.client.post(self.detail + "action/", payload, format="json")

    def play(self, moves):
        game = self.join()
        for index, move in enumerate(moves):
            self.login(self.white if index % 2 == 0 else self.black)
            response = self.action(game["revision"], move=move)
            self.assertEqual(response.status_code, 200, (move, response.content))
            game = response.json()
        return game

    def test_invite_turn_order_legal_moves_and_old_revision(self):
        self.assertEqual(self.action(0, move="e2e4").status_code, 409)
        self.client.force_authenticate(user=None)
        self.assertEqual(self.client.get(self.detail).status_code, 401)
        self.login(self.black)
        preview = self.client.get(self.detail).json()
        self.assertEqual(preview["side"], "")
        self.assertIsNone(preview["black_name"])
        self.assertEqual(self.client.get(self.root).json(), [])
        self.assertEqual(self.action(0, move="e2e4").status_code, 404)
        game = self.join()
        self.assertEqual(self.client.post(self.detail).json()["revision"], game["revision"])
        self.assertEqual(self.action(game["revision"], move="e7e5").status_code, 409)
        self.login(self.visitor)
        self.assertEqual(self.client.get(self.detail).status_code, 404)
        self.assertEqual(self.client.post(self.detail).status_code, 404)
        self.login(self.white)
        for invalid in ("e2e5", "e2e2"):
            self.assertEqual(self.action(game["revision"], move=invalid).json()["code"], "illegal_move")
        played = self.action(game["revision"], move="e2e4")
        self.assertEqual(played.status_code, 200)
        next_game = played.json()
        self.assertEqual(next_game["moves"], [{"uci": "e2e4", "san": "e4"}])
        stale = self.action(game["revision"], move="d2d4")
        self.assertEqual(stale.status_code, 409)
        self.assertEqual(stale.json(), next_game)
        self.login(self.black)
        self.assertEqual(self.client.get(self.detail).json()["fen"], next_game["fen"])
        self.assertEqual(self.client.get(self.root).json()[0]["id"], next_game["id"])

    @patch("apps.tasks.chess_realtime.async_to_sync")
    def test_notifications_follow_committed_changes(self, to_sync):
        publish = to_sync.return_value
        with self.captureOnCommitCallbacks(execute=True):
            game = self.join()
        self.assertEqual(publish.call_args.args[1], game["revision"])

        publish.reset_mock()
        self.login(self.white)
        with self.captureOnCommitCallbacks(execute=True):
            rejected = self.action(game["revision"], move="e2e5")
            accepted = self.action(game["revision"], move="e2e4")
            stale = self.action(game["revision"], move="d2d4")
        self.assertEqual((rejected.status_code, accepted.status_code, stale.status_code), (400, 200, 409))
        publish.assert_called_once()
        self.assertEqual(publish.call_args.args[1], accepted.json()["revision"])

    def test_clocks_start_on_join_and_expire_on_server(self):
        self.assertEqual(self.client.post(self.root, {"time_control": 99}).status_code, 400)
        created = self.client.post(self.root, {"time_control": 60}).json()
        self.detail = self.root + created["id"] + "/"
        self.assertEqual(created["clocks"], {"w": 60000, "b": 60000})
        start = timezone.now()
        with patch("apps.tasks.chess_matches.timezone.now", return_value=start):
            game = self.join()
            self.assertEqual(self.action(game["revision"], action="flag").status_code, 409)
        self.login(self.white)
        with patch("apps.tasks.chess_matches.timezone.now", return_value=start + timedelta(seconds=2)):
            played = self.action(game["revision"], move="e2e4").json()
            self.assertEqual(played["clocks"], {"w": 58000, "b": 60000})
        self.login(self.black)
        with patch("apps.tasks.chess_matches.timezone.now", return_value=start + timedelta(seconds=62)):
            expired = self.action(played["revision"], move="e7e5").json()
            self.assertEqual((expired["result"], expired["reason"]), ("w", "timeout"))
            self.assertEqual(expired["clocks"], {"w": 58000, "b": 0})
            self.assertEqual(len(expired["moves"]), 1)

    def test_history_pages_only_the_viewers_completed_matches(self):
        played = self.play(("f2f3", "e7e5", "g2g4", "d8h4"))
        ChessMatch.objects.bulk_create([
            ChessMatch(host=self.white, guest=self.black, result="draw") for _ in range(20)
        ])
        pending = ChessMatch.objects.create(host=self.black)
        private = ChessMatch.objects.create(host=self.black, guest=self.visitor, result="w")
        self.login(self.white)
        first = self.client.get(self.root + "history/").json()
        second = self.client.get(self.root + "history/?page=2").json()
        listed = first["results"] + second["results"]
        self.assertEqual((first["count"], len(first["results"]), len(second["results"])), (21, 20, 1))
        self.assertTrue(all(match["side"] == "w" and match["updated_at"] for match in listed))
        self.assertIn(played["id"], {item["id"] for item in listed})
        self.assertNotIn(str(pending.id), {item["id"] for item in listed})
        self.assertNotIn(str(private.id), {item["id"] for item in listed})
        self.login(self.visitor)
        self.assertEqual(self.client.get(self.root + "history/").json()["count"], 1)
        self.assertEqual(self.client.get(self.detail).status_code, 404)

    def test_rematch_requires_both_players_and_swaps_colors_once(self):
        created = self.client.post(self.root, {"time_control": 300}).json()
        self.detail = self.root + created["id"] + "/"
        route = self.detail + "rematch/"
        game = self.join()
        self.assertEqual(self.client.post(route).status_code, 409)
        self.action(game["revision"], action="resign")

        self.login(self.visitor)
        self.assertEqual(self.client.post(route).status_code, 404)
        self.login(self.white)
        for _ in range(2):
            offered = self.client.post(route).json()
            self.assertEqual(offered["rematch_requested"], "w")
            self.assertIsNone(offered["rematch_id"])
        old_date = offered["updated_at"]

        self.login(self.black)
        accepted = self.client.post(route).json()
        rematch_id = accepted["rematch_id"]
        self.assertTrue(rematch_id)
        self.assertEqual(self.client.post(route).json()["rematch_id"], rematch_id)
        fresh = self.client.get(self.root + rematch_id + "/").json()
        self.assertEqual((fresh["white_name"], fresh["black_name"], fresh["side"], fresh["turn"]),
                         ("black", "white", "w", "w"))
        self.assertEqual((fresh["time_control"], fresh["moves"], fresh["result"]), (300, [], ""))
        self.assertEqual(ChessMatch.objects.filter(previous_match=created["id"]).count(), 1)
        self.assertEqual(self.client.get(self.detail).json()["updated_at"], old_date)
        self.assertEqual(self.client.get(self.root + "history/").json()["count"], 1)

    def test_checkmate_finishes_the_game(self):
        game = self.play(("f2f3", "e7e5", "g2g4", "d8h4"))
        self.assertEqual((game["reason"], game["result"]), ("checkmate", "b"))
        self.assertEqual(game["moves"][-1]["san"], "Qh4#")
        self.login(self.white)
        self.assertEqual(self.action(game["revision"], move="e2e3").status_code, 409)

    def test_en_passant_and_castling(self):
        game = self.play(("e2e4", "a7a6", "e4e5", "d7d5", "e5d6", "g8f6", "g1f3", "a6a5",
                          "f1e2", "a5a4", "e1g1"))
        self.assertEqual(game["moves"][4]["san"], "exd6")
        self.assertEqual(game["moves"][-1]["san"], "O-O")
        self.assertTrue(game["fen"].split()[0].endswith("RNBQ1RK1"))

    def test_draw_claim_uses_move_history(self):
        game = self.play(("g1f3", "g8f6", "f3g1", "f6g8") * 2)
        self.assertTrue(game["can_claim_draw"])
        self.assertEqual(self.action(game["revision"], action="claim_draw").status_code, 409)
        self.login(self.white)
        result = self.action(game["revision"], action="claim_draw").json()
        self.assertEqual((result["result"], result["reason"]), ("draw", "draw_claim"))

    def test_resignation_can_happen_on_the_other_turn(self):
        game = self.join()
        result = self.action(game["revision"], action="resign").json()
        self.assertEqual((result["result"], result["reason"]), ("w", "resignation"))
