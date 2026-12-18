from datetime import timedelta
from uuid import uuid4
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient
from apps.accounts.models import User
from .models import StudyGroup, GroupMessage, CommunityEntry


class CommunityTest(TestCase):
    def setUp(self):
        self.a,self.b,self.c=[User.objects.create_user(username=n) for n in ("a","b","c")]
        self.g=StudyGroup.objects.create(owner=self.a,title="Lab")
        self.g.members.add(self.b)
        self.url=f"/api/v1/practice/groups/{self.g.pk}/community/"
        self.client=APIClient()

    def post(self,user,action,**d):
        self.client.force_authenticate(user)
        return self.client.post(self.url,dict(action=action,**d),format="json")

    def read(self,user,**params):
        self.client.force_authenticate(user)
        return self.client.get(self.url,params)

    def make(self,kind,**d):
        return self.post(self.a,"create",kind=kind,title="Space",**d).data["id"]

    def test_access(self):
        self.assertEqual(self.read(self.c).status_code,404)
        self.assertEqual(self.post(self.c,"create",title="x",kind="room").status_code,404)
        key=self.make("material",link="https://example.org")
        self.post(self.b,"star",id=key)
        self.assertTrue(self.read(self.b).data["entries"][0]["star"])
        self.assertFalse(self.read(self.a).data["entries"][0]["star"])
        self.assertEqual(self.post(self.b,"delete",id=key).status_code,403)
        self.g.members.remove(self.b)
        self.assertEqual(self.read(self.b).status_code,404)

    def test_status(self):
        self.post(self.a,"status",text="Учусь")
        for _ in range(2):
            self.post(self.b,"thanks",id=self.a.pk)
        self.assertEqual(self.post(self.a,"thanks",id=self.a.pk).status_code,404)
        row=next(p for p in self.read(self.b).data["people"] if p["id"]==self.a.pk)
        self.assertEqual((row["status"],row["rating"]),("Учусь",1))

    def test_timer(self):
        key=self.make("room")
        self.make("post",id=key,text="Hi")
        for rev,op in enumerate(["start","pause","resume","reset"]):
            self.assertEqual(self.post(self.a,op,id=key,revision=rev).status_code,200)
            self.assertEqual(self.post(self.b,op,id=key,revision=rev).status_code,409)
            row=self.read(self.b).data["entries"][-1]
            self.assertEqual(bool(row["deadline"]),op in ("start","resume"))
            self.assertEqual(bool(row["remaining"]),op=="pause")
        self.post(self.a,"delete",id=key)
        self.assertFalse(CommunityEntry.objects.exists())

    def test_participation(self):
        self.assertEqual(self.post(self.a,"create",kind="meeting",title="x",starts=timezone.now()).status_code,400)
        for kind in ("project","goal","meeting"):
            key=self.make(kind,starts=timezone.now()+timedelta(days=1))
            self.post(self.b,"join",id=key)
            self.assertEqual(self.read(self.a).data["entries"][0]["people"],["b"])
            self.post(self.a,"close",id=key)
            self.assertEqual(self.post(self.b,"join",id=key).status_code,409)

    def test_messages(self):
        for group in (self.g,StudyGroup.objects.create(owner=self.c,title="other")):
            GroupMessage.objects.create(group=group,author=group.owner,body="Привет!",request_id=uuid4())
        rows=self.read(self.b,q="прив").data["messages"]
        self.assertEqual(len(rows),1)
        self.post(self.b,"save",id=rows[0]["id"])
        self.assertEqual(len(self.read(self.b,q="",saved=1).data["messages"]),1)
        self.assertFalse(self.read(self.a,q="",saved=1).data["messages"])
