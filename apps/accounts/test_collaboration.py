from django.test import TestCase
from rest_framework.test import APIRequestFactory,force_authenticate
from .collaboration import Partners, Workspace
from .models import User,Friendship


class CollaborationTests(TestCase):
    def setUp(self):
        self.a,self.b,self.c=[User.objects.create_user(username=x) for x in ("Alice","Bob","Eve")]
        self.room=Friendship.objects.create(low=self.a,high=self.b,from_low=True,status="accepted")

    def call(self,user,view=Workspace,**data):
        f=APIRequestFactory()
        req=f.post("/",data,format="json") if data else f.get("/")
        force_authenticate(req,user=user)
        return view.as_view()(req,**({"pk":self.room.pk} if view==Workspace else {}))

    def test_conflict(self):
        for section in ("code","notes","javascript"):
            change=dict(section=section,revision=0,text="    print(1)\n")
            self.assertEqual(self.call(self.a,**change).status_code,200)
            self.assertEqual(self.call(self.b,**change).status_code,409)
            self.assertEqual(self.call(self.b).data["docs"][section]["text"],change["text"])
            self.assertEqual(self.call(self.c,**change).status_code,404)
        self.room.status="closed"
        self.room.save(update_fields=["status"])
        self.assertEqual(self.call(self.b).status_code,404)

    def test_pair(self):
        self.call(self.a,Partners,learn="Python",teach="SQL",visible=True)
        self.call(self.b,Partners,learn="sql",teach="Python",visible=False)
        self.assertEqual(self.call(self.a,Partners).data["rows"],[])
        self.assertTrue(self.call(self.b,Partners).data["rows"][0]["mutual"])
        self.call(self.a,section="mentor",action="invite",text="SQL",revision=0)
        accept=dict(section="mentor",action="accept",revision=1)
        self.assertEqual(self.call(self.a,**accept).status_code,400)
        self.assertEqual(self.call(self.b,**accept).data["docs"]["mentor"]["state"],"active")
        self.assertEqual(self.call(self.a,section="mentor",action="end",revision=2).status_code,200)
