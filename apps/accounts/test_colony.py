from datetime import datetime, timezone
from unittest.mock import patch
from rest_framework.test import APITestCase
from .models import User, Clan
from .clans import join
from .colony import puzzle


class ColonyTests(APITestCase):
    def test_campaign(self):
        a,b,c=[User.objects.create_user(username=x) for x in ("alpha","beta","gamma")]
        clan=Clan.objects.create(owner=a,title="Star",emblem="S")
        join(a,clan)
        join(b,clan)
        url="/api/v1/clans/colony/"
        sunday=datetime(2026,12,13,12,tzinfo=timezone.utc)
        def act(user,slot,status=200,answer=None):
            self.client.force_authenticate(user)
            payload=dict(slot=slot,clan=clan.pk,day=str(sunday.date()),answer=answer)
            self.assertEqual(self.client.post(url,payload,format="json").status_code,status)
        with patch("apps.accounts.colony.timezone.now",return_value=sunday):
            act(c,0,403)
            act(a,3,409)
            act(a,0,422,0)
            for i in range(3):
                answer=puzzle(sunday.date(),a.pk,i)[1]
                act(a,i,200,answer)
                act(a,i,409,answer)
                act(b,i+3)
                act(a,i+3,409)
            result=self.client.get(url).json()
            self.assertEqual((result["level"],result["ore"],result["score"]),(3,0,105))
        with patch("apps.accounts.colony.timezone.now",return_value=sunday.replace(day=14)):
            act(a,0,409)
            result=self.client.get(url).json()
            self.assertEqual(result["previous"][0]["score"],105)
            self.assertEqual((result["level"],result["done"],result["leaders"]),(0,[],[]))
