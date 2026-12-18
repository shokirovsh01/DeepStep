from uuid import uuid4
from django.test import TestCase
from rest_framework.test import APIRequestFactory,force_authenticate
from .career import CareerView,ShowcaseView
from .models import User,UserProfile,TitleUnlock


class CareerTests(TestCase):
    def setUp(self):
        self.a=User.objects.create_user(username="alice")
        self.b=User.objects.create_user(username="bob")

    def call(self,user,**data):
        req=APIRequestFactory().post("/",data,format="json")
        force_authenticate(req,user=user)
        return CareerView.as_view()(req)

    def public(self):
        req=APIRequestFactory().get("/")
        force_authenticate(req,user=self.b)
        return ShowcaseView.as_view()(req,username=self.a.username).data

    def test_visibility(self):
        project=dict(title="Test",summary="Example",source="private",published=True)
        data=self.call(self.a,action="save",project=project).data
        pk=data["projects"][0]["id"]
        self.assertFalse(self.public()["projects"])
        for action in ("publish","delete","hide"):
            self.assertEqual(self.call(self.b,action=action,id=pk).status_code,404)
        self.call(self.a,action="publish",id=pk)
        self.assertEqual(self.public()["projects"][0]["source"],"private")
        self.call(self.a,action="hide",id=pk)
        self.assertFalse(self.public()["projects"])
        self.call(self.a,action="publish",id=pk)
        self.call(self.a,action="save",id=pk,project=project)
        self.assertFalse(self.public()["projects"])
        self.assertEqual(self.call(self.a,action="save",project=dict(project,url="http://example.com")).status_code,400)
        self.assertFalse(self.call(self.a,action="delete",id=pk).data["projects"])

    def test_awards(self):
        data=dict(action="awards",awards=["first_fix"])
        self.assertEqual(self.call(self.a,**data).status_code,400)
        profile,_=UserProfile.objects.get_or_create(user=self.a)
        TitleUnlock.objects.create(profile=profile,code="first_fix",request_id=uuid4())
        self.call(self.a,**data)
        self.assertEqual(self.public()["awards"],["first_fix"])
        self.call(self.a,action="awards",awards=[])
        self.assertFalse(self.public()["awards"])

    def test_route(self):
        for i in range(4):
            result=self.call(self.a,action="step",route="data",step=i,done=True)
        self.assertEqual(result.data["routes"]["data"],list(range(4)))
        self.assertNotIn("routes",self.public())
        self.assertEqual(self.call(self.a,action="step").status_code,400)


    def test_interview_history(self):
        from rest_framework.test import APIClient
        client = APIClient()
        url = "/api/v1/career/interviews/"
        client.force_authenticate(self.a)
        body = dict(key=str(uuid4()),route="frontend",level=1,answers=[0,1,2,-1],
                    source="  sample",checks=[True]*4,elapsed=22)
        for _ in range(2):
            rows = client.post(url,body,format="json").json()["rows"]
            self.assertEqual(len(rows),1)
            self.assertEqual(rows[0]["source"],body["source"])
        self.assertEqual(client.post(url,dict(body,answers=[9]),format="json").status_code,400)
        for _ in range(20):
            body["key"]=str(uuid4())
            rows=client.post(url,body,format="json").json()["rows"]
        self.assertEqual(len(rows),20)
        self.assertEqual(rows[0]["key"],body["key"])
        client.force_authenticate(self.b)
        self.assertEqual(client.get(url).json()["rows"],[])
        self.assertNotIn("source",str(self.public()))
