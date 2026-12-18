from rest_framework.test import APITestCase
from apps.tasks.models import StudyGroup
from .models import User,SocialVote


class SocialTests(APITestCase):
    url="/api/v1/social/"

    def test_permissions(self):
        self.assertIn(self.client.get(self.url).status_code,(401,403))
        a,b,c=[User.objects.create_user(username=x) for x in ("owner","member","other")]
        group=StudyGroup.objects.create(owner=a,title="Team")
        group.members.add(b)
        def post(u,op,status=200,**data):
            self.client.force_authenticate(u)
            r=self.client.post(self.url,dict(op=op,**data),format="json")
            self.assertEqual(r.status_code,status,r.data)
            return r.data
        def create(u,kind,status=200,**data):
            return post(u,"create",status,kind=kind,title="Test",text="Content",**data)
        gid=str(group.pk)
        create(c,"teacher",403)
        create(a,"teacher")
        create(c,"post",403,group=gid)
        create(a,"poll",400,options=["a","b"])
        t=create(a,"poll",group=gid,options=["a","b"])["id"]
        post(c,"vote",404,id=t,choice=0)
        self.assertEqual(self.client.get(self.url,{"id":t}).status_code,404)
        post(b,"vote",400,id=t,choice=-1)
        post(b,"vote",id=t,choice=0)
        self.assertEqual(post(b,"vote",id=t,choice=1)["totals"],[0,1])
        self.assertEqual(SocialVote.objects.count(),1)
        group.members.remove(b)
        post(b,"reply",404,id=t,text="private")
        post(b,"follow",name="owner")
        self.assertEqual(len(self.client.get(self.url,{"following":1}).data["items"]),1)
        post(b,"unfollow",name="owner")
        for kind in ("research","club","team","event"):
            opts={"starts":"2099-01-01T10:00:00Z"} if kind=="event" else {}
            i=create(a,kind,**opts)["id"]
            if kind in ("research","club"):
                post(c,"reply",403,id=i,text="x")
            self.assertTrue(post(b,"join",id=i)["joined"])
            r=post(b,"reply",id=i,text="x")["replies"][0]["id"]
            post(c,"remove",403,id=i,reply=r)
            post(b,"remove",id=i,reply=r)
            post(c,"delete",403,id=i)
            post(b,"leave",id=i)
        w=create(a,"watch")["id"]
        post(b,"sync",403,id=w,position=12,playing=True)
        post(a,"sync",id=w,position=12,playing=True)
        self.client.force_authenticate(b)
        self.assertGreaterEqual(self.client.get(self.url,{"id":w,"sync":1}).data["position"],12)
        post(a,"delete",id=w)
