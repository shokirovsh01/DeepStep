from django.test import TestCase
from rest_framework.test import APIRequestFactory, force_authenticate
from .orbit import OrbitView, PlanetVisitView, Orbit, Friendship
from .models import User


class GearTests(TestCase):
    def setUp(self):
        self.a,self.b,self.c = [User.objects.create_user(username=n) for n in ("alice","bob","eve")]
        self.pair = Friendship.objects.create(low=self.a, high=self.b, from_low=True, status="accepted")
        Orbit.objects.create(user=self.a,state={"credits":20})

    def call(self,u,**body):
        req=APIRequestFactory().post("/",body,format="json") if body else APIRequestFactory().get("/")
        force_authenticate(req,user=u)
        return OrbitView.as_view()(req)

    def test_equip(self):
        self.assertEqual(self.call(self.a,action="equip",item="fox").data["balance"],12)
        self.assertEqual(self.call(self.a,action="equip",item="fox").data["balance"],12)
        self.assertEqual(self.call(self.a).data["equipped"]["pet"],"fox")
        self.assertEqual(self.call(self.a,action="equip",item="owl").status_code,400)
        self.assertEqual(self.call(self.a,action="equip",item="unknown").status_code,400)

    def test_transfer(self):
        data=self.call(self.a,action="equip",item="shard").data
        gift=dict(action="gift",item="shard",version=data["version"],friend=self.pair.pk)
        self.assertEqual(self.call(self.a,**gift).data["equipped"]["relic"],"empty")
        self.assertEqual(self.call(self.a,**gift).status_code,400)
        self.assertEqual(self.call(self.b).data["collection"],["shard"])
        self.assertEqual(self.call(self.b,action="equip",item="shard").data["balance"],0)
        self.call(self.a,action="equip",item="shard")
        self.assertEqual(self.call(self.a,**gift).status_code,409)
        gift["version"]=self.call(self.a).data["version"]
        self.assertEqual(self.call(self.a,**gift).status_code,400)
        self.assertIn("shard",self.call(self.a).data["collection"])

    def test_privacy(self):
        d=self.call(self.a,action="equip",item="flare").data
        req=APIRequestFactory().get("/?crew=1")
        force_authenticate(req,user=self.b)
        visitor=PlanetVisitView.as_view()(req,pk=self.pair.pk).data
        self.assertEqual(visitor["equipped"]["theme"],"flare")
        self.assertNotIn("contacts",visitor)
        pair=Friendship.objects.create(low=self.b,high=self.c,from_low=True,status="accepted")
        self.assertEqual(self.call(self.a,action="gift",item="flare",friend=pair.pk,version=d["version"]).status_code,404)
        self.assertEqual(self.call(self.c).data["collection"],[])
