from rest_framework.test import APITestCase
from .models import User,Friendship,Orbit,Voyage
from .voyages import puzzle


class VoyageTests(APITestCase):
    url="/api/v1/voyages/"

    def setUp(self):
        self.a,self.b,self.c=[User.objects.create_user(username=n) for n in ("first","second","third")]
        self.room=Friendship.objects.create(low=self.a,high=self.b,status="accepted",from_low=True)
        self.version=0

    def act(self,user,action,status=200,version=None,**kw):
        self.client.force_authenticate(user)
        response=self.client.post(self.url,dict(room=self.room.pk,version=self.version if version is None else version,
                                               action=action,**kw),format="json")
        self.assertEqual(response.status_code,status,response.content[:200])
        if status==200:
            self.version=response.data["version"]
            self.assertNotIn("seed",response.data["state"])
            return response.data["state"]

    def fly(self,route):
        self.act(self.a,"invite",route=route)
        self.act(self.a,"accept",400)
        self.act(self.b,"accept")
        for _ in range(3):
            state=Voyage.objects.get(room=self.room).state
            v=self.version
            for user in (self.a,self.b):
                last=self.act(user,"answer",version=v,answer=puzzle(state,user.pk)[1])
            self.act(self.a,"answer",409,version=v,answer=0)
        self.assertEqual(last["status"],"won")

    def test_rewards(self):
        for route in [0,1,2,2]:
            self.fly(route)
        for user in (self.a,self.b):
            self.assertEqual(Orbit.objects.get(user=user).state["credits"],38)
        self.assertEqual(len(Voyage.objects.get(room=self.room).history),4)

    def test_access(self):
        self.act(self.c,"invite",404,route=0)
        self.act(self.a,"invite",route=0)
        self.room.status="closed"
        self.room.save()
        self.act(self.b,"accept",404)
        self.assertEqual(self.client.get(self.url,dict(room=self.room.pk)).status_code,404)

    def test_failure(self):
        self.act(self.b,"invite",route=1)
        self.act(self.a,"accept")
        for _ in range(3):
            s=self.act(self.a,"answer",answer=9999)
        self.assertEqual(s["status"],"failed")
        self.assertFalse(Orbit.objects.exists())

    def test_decline(self):
        self.act(self.a,"invite",route=2)
        self.act(self.b,"cancel")
        self.act(self.a,"invite",429,route=1)
