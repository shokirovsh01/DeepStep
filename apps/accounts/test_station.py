from unittest.mock import patch
from datetime import timedelta
from django.utils.timezone import now
from rest_framework.test import APITestCase
from .models import User, Friendship, Orbit


class StationTests(APITestCase):
    def setUp(self):
        self.a,self.b,self.c=[User.objects.create_user(username=n) for n in ("alice","bob","cat")]
        self.room=Friendship.objects.create(low=self.a,high=self.b,status="accepted",from_low=True)

    def visit(self,user,deck="bridge",status=200,**kwargs):
        self.client.force_authenticate(user)
        r=self.client.post("/api/v1/universe/station/",dict(deck=deck,**kwargs),format="json")
        self.assertEqual(r.status_code,status,r.data)
        return r.data

    def test_presence(self):
        self.visit(self.a,"hangar",signal="hello",theme="ion")
        self.assertEqual(self.visit(self.b)["people"],[dict(room=str(self.room.pk),name="alice",theme="ion",signal="hello",deck="hangar")])
        self.assertFalse(self.visit(self.c)["people"])
        self.visit(self.a,"exit")
        self.assertFalse(self.visit(self.b)["people"])
        self.assertEqual(self.visit(self.a)["theme"],"ion")
        with patch("apps.accounts.station.now",return_value=now()+timedelta(seconds=31)):
            self.assertFalse(self.visit(self.b)["people"])

    def test_location(self):
        self.visit(self.a)
        Orbit.objects.create(user=self.b,state={"navigation":{"at":1}})
        self.assertFalse(self.visit(self.b)["people"])
        Orbit.objects.filter(user=self.a).update(state={"navigation":{"at":1,"trip":{"to":3}}})
        self.assertTrue(self.visit(self.a)["flying"])
        self.assertFalse(self.visit(self.b)["people"])
        self.visit(self.b,"bad",400)
        self.visit(self.b,signal="invalid",status=400)
        self.visit(self.b,theme="invalid",status=400)
