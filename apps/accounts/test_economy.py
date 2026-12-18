from datetime import timedelta
from unittest.mock import patch
from django.utils import timezone
from rest_framework.test import APITestCase
from .models import User, Friendship, Orbit


class EconomyTests(APITestCase):
    def setUp(self):
        self.a,self.b,self.c=[User.objects.create_user(username=n) for n in ("alice","bob","carol")]
        self.p=Friendship.objects.create(low=self.a,high=self.b,from_low=True,status="accepted")
        self.k=str(self.p.pk)
        self.url="/api/v1/orbit/?economy=1"
        self.offer=dict(room=self.k,give="ore",want="ice",qty=25,price=4)

    def read(self,user):
        self.client.force_authenticate(user)
        return self.client.get(self.url).data

    def send(self,user,op,code=200,**fields):
        rev=self.read(user)["revision"]
        payload={"action":"economy","op":op,"revision":rev,**fields}
        r=self.client.post(self.url,payload,format="json")
        self.assertEqual(r.status_code,code,r.data)
        return r.data

    def test_mining(self):
        o=Orbit.objects.create(user=self.a,state={"credits":11,"design":{"terrain":"sand"}})
        state=self.send(self.a,"mine")
        self.assertEqual(state["stock"]["ore"],35)
        self.send(self.a,"mine",400)
        with patch("apps.accounts.economy.timezone.now",return_value=timezone.now()+timedelta(days=2)):
            self.assertEqual(self.send(self.a,"mine")["stock"]["ore"],35+480*7)
        o.refresh_from_db()
        self.assertEqual(o.state["credits"],11)

    def test_factory(self):
        self.send(self.a,"mine")
        for product in ["alloy","fuel","core"]:
            self.send(self.a,"craft",product=product,count=2)
        state=self.send(self.a,"upgrade")
        self.assertEqual(state["level"],2)
        self.assertEqual(state["stock"]["core"],0)
        self.send(self.a,"upgrade",400)
        self.send(self.a,"craft",400,product="fuel",count=-5)

    def offer_id(self):
        self.send(self.a,"mine")
        return self.send(self.a,"offer",**self.offer)["offers"][self.k]["id"]

    def test_exchange(self):
        token=self.offer_id()
        self.send(self.a,"craft",400,product="alloy",count=2)
        self.send(self.b,"accept",400,room=self.k,id=token)
        self.send(self.b,"mine")
        self.send(self.b,"accept",room=self.k,id=token)
        self.send(self.b,"accept",400,room=self.k,id=token)
        self.assertEqual(self.read(self.a)["stock"]["ice"],24)
        self.assertEqual(self.read(self.b)["stock"]["ore"],55)
        self.assertEqual(len(self.read(self.a)["history"]),1)

    def test_release(self):
        token=self.offer_id()
        self.send(self.b,"decline",room=self.k,id=token)
        self.assertEqual(self.read(self.a)["free"]["ore"],30)
        item=self.send(self.a,"offer",**self.offer)["offers"][self.k]
        self.send(self.a,"cancel",room=self.k,id=item["id"])
        self.assertFalse(self.read(self.b)["incoming"])

    def test_expire_and_access(self):
        token=self.offer_id()
        self.send(self.c,"accept",400,room=self.k,id=token)
        with patch("apps.accounts.economy.timezone.now",return_value=timezone.now()+timedelta(days=2)):
            self.assertFalse(self.read(self.b)["incoming"])
            self.assertEqual(self.read(self.a)["free"]["ore"],30)
        self.p.delete()
        self.send(self.b,"accept",400,room=self.k,id=token)
        self.assertFalse(self.read(self.a)["offers"])

    def test_invalid(self):
        self.send(self.a,"mine")
        self.send(self.a,"offer",400,**dict(self.offer,price=-1))
        self.send(self.a,"craft",400,product="alloy",count=1,revision=0)
