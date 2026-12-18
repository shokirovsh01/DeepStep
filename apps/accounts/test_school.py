from django.test import TestCase
from rest_framework.test import APIRequestFactory,force_authenticate
from .school import SchoolView,StudyGroup,User


class SchoolTests(TestCase):
    def setUp(self):
        self.a,self.b,self.c,self.p=[User.objects.create_user(username=n) for n in ("teacher","child","other","parent")]
        self.g=StudyGroup.objects.create(owner=self.a,title="one")
        self.h=StudyGroup.objects.create(owner=self.c,title="two")
        self.g.members.add(self.b,self.c)
        self.h.members.add(self.b)
        self.task=self.call(self.a,"task",title="test",text="2+2").data["tasks"][0]["id"]
        self.row=self.call(self.b,"submit",id=self.task,text="4").data["answers"][0]

    def call(self,u,action=None,g=None,**fields):
        pk=(g or self.g).pk
        req=APIRequestFactory().post("/",dict(action=action,group=pk,**fields),format="json") if action else APIRequestFactory().get("/")
        force_authenticate(req,user=u)
        return SchoolView.as_view()(req,pk=None if u==self.p else pk)

    def test_bells_and_roll(self):
        fields=dict(bells=["08:00","08:45"],accent="gold")
        self.assertEqual(self.call(self.b,"schedule",**fields).status_code,403)
        self.assertEqual(self.call(self.a,"schedule",**fields).status_code,200)
        self.assertEqual(self.call(self.b).data["bells"],fields["bells"])
        self.assertEqual(self.call(self.a,"schedule",bells=["10:00","09:00"],accent="mint").status_code,400)
        t=self.call(self.a,"start",title="Math").data["ticket"]
        self.assertNotIn("ticket",self.call(self.b).data)
        self.assertEqual(self.call(self.b,"checkin",ticket=t+"x").status_code,400)
        for _ in range(2):
            self.assertTrue(self.call(self.b,"checkin",ticket=t).data["present"])
        self.assertNotIn("roll",self.call(self.c).data)
        self.assertEqual(len(self.call(self.a).data["roll"][0]["people"]),1)
        self.call(self.a,"end")
        self.assertEqual(self.call(self.c,"checkin",ticket=t).status_code,400)

    def test_isolation(self):
        self.assertEqual(self.call(self.c).data["answers"],[])
        self.assertEqual(self.call(self.b,"task",title="x",text="x").status_code,403)
        self.assertEqual(self.call(self.c,"review",id=self.row["id"],mark=5,revision=1).status_code,403)
        self.assertEqual(self.call(self.c,"review",g=self.h,id=self.row["id"],mark=5,revision=1).status_code,404)
        self.assertEqual(self.call(self.b,"submit",g=self.h,id=self.task,text="5").status_code,404)

    def test_family(self):
        link=self.call(self.b,"invite",username="parent").data["guardians"][0]["id"]
        self.call(self.a,"review",id=self.row["id"],mark=5,revision=1)
        self.assertEqual(self.call(self.p).data["family"][0]["grades"],[])
        self.assertEqual(self.call(self.c,"accept",id=link).status_code,404)
        grades=self.call(self.p,"accept",id=link).data["family"][0]["grades"]
        self.assertEqual(grades,[{"task__title":"test","feedback":"","mark":5}])
        self.call(self.b,"revoke",id=link)
        self.assertEqual(self.call(self.p).data["family"],[])

    def test_lesson(self):
        self.call(self.a,"start",title="Math")
        self.assertEqual(self.call(self.b).data["groups"][0]["lesson"],"Math")
        self.assertEqual(self.call(self.b,"end").status_code,403)
        self.call(self.a,"end")
        self.assertFalse(self.call(self.b).data["groups"][0]["lesson"])
        self.call(self.b,"submit",id=self.task,text="five")
        self.assertEqual(self.call(self.a,"review",id=self.row["id"],mark=2,revision=1).status_code,400)
