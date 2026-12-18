from django.test import TestCase
from rest_framework.test import APIClient
from apps.accounts.models import User
from .models import ChessMatch, ChessPlayer


class StudioTests(TestCase):
    url="/api/v1/games/chess/studio/"

    def setUp(self):
        self.client=APIClient()
        self.a,self.b,self.c=[User.objects.create_user(username=n) for n in ("alice","bob","chris")]

    def call(self,u,action,**kw):
        self.client.force_authenticate(u)
        return self.client.post(self.url,{"action":action,**kw},format="json")

    def test_cancel(self):
        self.assertTrue(self.call(self.a,"find").data["waiting"])
        self.assertFalse(self.call(self.a,"cancel").data["waiting"])
        self.assertIsNone(self.call(self.b,"find").data["match"])

    def test_rating_once(self):
        self.call(self.a,"find")
        game=ChessMatch.objects.get(pk=self.call(self.b,"find").data["match"])
        self.assertEqual(self.call(self.a,"find").data["match"],game.pk)
        self.client.force_authenticate(game.host)
        url=f"/api/v1/games/chess/{game.pk}/action/"
        for code in (200,409):
            self.assertEqual(self.client.post(url,{"action":"resign","revision":0},format="json").status_code,code)
        self.assertEqual(ChessPlayer.objects.get(user=game.host).rating,1184)
        self.assertEqual(ChessPlayer.objects.get(user=game.guest).rating,1216)
        self.assertEqual(ChessPlayer.objects.filter(games=1,ranked=None).count(),2)

    def test_shared(self):
        club=str(self.call(self.a,"create",title="Space").data["club"]["id"])
        self.call(self.b,"join",club=club)
        args=dict(club=club,version=0,moves=["e2e4"],arrows=["e7e5"])
        self.assertEqual(self.call(self.c,"share",**args).status_code,403)
        self.assertEqual(self.call(self.b,"share",club=club,version=0,moves=["e2e7"]).status_code,400)
        self.assertEqual(self.call(self.a,"share",**args).status_code,200)
        self.assertEqual(self.call(self.b,"share",**args).status_code,409)
        self.assertEqual(self.client.get(self.url).data["club"]["study"]["moves"],["e2e4"])
        self.assertIsNone(self.call(self.b,"leave").data["club"])
