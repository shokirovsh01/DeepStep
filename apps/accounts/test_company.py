from datetime import timedelta
from django.utils.timezone import now
from rest_framework.test import APITestCase
from apps.tasks.models import StudyGroup
from .models import User


class CompanyTests(APITestCase):
    url = "/api/v1/company/"

    def setUp(self):
        self.a,self.b,self.c = [User.objects.create_user(username=n) for n in ("lead","dev","other")]
        self.team = StudyGroup.objects.create(owner=self.a,title="QA")
        self.team.members.add(self.b)
        self.client.force_authenticate(self.a)
        self.s = self.client.post(self.url,dict(action="create",team=str(self.team.pk),name="test",days=3),format="json").json()

    def act(self,user,action,status=200,index=0,**kwargs):
        self.client.force_authenticate(user)
        body = dict(sprint=self.s["id"],revision=self.s["revision"],index=index,action=action)
        body.update(kwargs)
        r = self.client.post(self.url,body,format="json")
        self.assertEqual(r.status_code,status,r.content[:150])
        if status==200:
            self.s = r.json()

    def test_team(self):
        self.act(self.c,"start",404)
        self.act(self.b,"assign",403,person=self.b.pk)
        self.act(self.a,"assign",person=self.b.pk)
        self.act(self.a,"start",400)
        self.act(self.b,"start",409,revision=1)
        self.act(self.b,"start")
        self.act(self.b,"submit",source="print(1)",text="v1")
        self.act(self.b,"approve",403,text="ok")
        self.act(self.a,"return",text="fix")
        self.act(self.b,"submit",source="print(2)",text="v2")
        self.assertEqual(self.s["tickets"][0]["previous"],"print(1)")
        self.act(self.a,"approve",text="ok")
        self.assertEqual(self.s["tickets"][0]["status"],"done")
        self.act(self.a,"close",400)
        self.team.members.remove(self.b)
        self.act(self.b,"comment",404,text="no")

    def test_schedule(self):
        self.act(self.a,"reschedule",400,deadline=(now()-timedelta(days=1)).isoformat())
        self.act(self.a,"reschedule",400,deadline=(now()+timedelta(days=6)).isoformat())
        due=(now()+timedelta(hours=8)).isoformat()
        self.act(self.a,"reschedule",deadline=due)
        self.act(self.a,"add",deadline=due,name="QA",language="python",priority="high",text="tests")
        self.assertEqual(len(self.s["tickets"]),4)

    def test_close(self):
        for i in range(3):
            self.act(self.b,"start",index=i)
            self.act(self.b,"submit",index=i,text="v",source="print(1)")
            self.act(self.a,"approve",index=i,text="ok")
        self.act(self.a,"close")
        self.assertTrue(self.s["closed"])
        self.act(self.b,"comment",400,text="locked")
