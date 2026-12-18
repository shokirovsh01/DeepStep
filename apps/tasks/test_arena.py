from datetime import timedelta
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIRequestFactory,force_authenticate
from apps.accounts.models import User
from .arena import ArenaRoom,ArenaList,ArenaMatch,state


class ArenaTests(TestCase):
    def setUp(self):
        self.a,self.b,self.c=[User.objects.create_user(username=n) for n in ("alice","bob","chris")]

    def call(self,user,**data):
        req=APIRequestFactory().post("/",data,format="json")
        force_authenticate(req,user=user)
        if "mode" in data:
            return ArenaList.as_view()(req)
        return ArenaRoom.as_view()(req,pk=self.m.pk)

    def test_room_length(self):
        for mode in ("pair","math","race"):
            data=self.call(self.a,mode=mode,length="short").data
            content=ArenaMatch.objects.get(pk=data["id"]).content
            self.assertEqual(len(content.split()) if mode=="race" else len(content),8 if mode=="race" else 4)
        self.assertEqual(self.call(self.a,mode="math",length="invalid").status_code,400)

    def start(self,mode):
        self.m=ArenaMatch.objects.get(pk=self.call(self.a,mode=mode).data["id"])
        self.assertEqual(self.call(self.b,action="join").data["phase"],"countdown")
        self.assertEqual(self.call(self.c,action="join").data["role"],-1)
        self.m.refresh_from_db()
        self.m.start=timezone.now()-timedelta(seconds=2)
        self.m.save()

    def test_race(self):
        self.start("race")
        self.assertNotIn("text",state(self.m,self.c,timezone.now()))
        self.assertEqual(self.call(self.c,action="play",value="hi").status_code,403)
        self.assertEqual(self.call(self.a,action="play",value="!").data["score"],[0,0])
        self.call(self.b,action="play",value=self.m.content[:3])
        data=self.call(self.a,action="play",value=self.m.content).data
        self.assertEqual(data["result"],0)
        self.assertEqual(self.call(self.b,action="play",value=self.m.content).data["events"],data["events"])
        self.m.refresh_from_db()
        self.assertEqual(state(self.m,self.c,timezone.now())["score"],data["score"])

    def test_pairs(self):
        self.start("pair")
        for i,row in enumerate(self.m.content):
            side=[self.a,self.b][i%2]
            self.assertNotIn("options",state(self.m,self.c,timezone.now()))
            data=self.call(side,action="play",index=i,value=str(row[2])).data
            self.assertEqual(self.call(side,action="play",index=i,value="1").data["score"],data["score"])
        self.assertEqual(data["score"],[5,5])
        self.assertEqual(data["result"],2)

    def test_timeout(self):
        self.start("math")
        info=state(self.m,self.c,self.m.start+timedelta(seconds=120))
        self.assertEqual(info["result"],-1)
        self.assertNotIn("question",info)

    def test_bot(self):
        m=ArenaMatch.objects.get(pk=self.call(self.a,mode="race",pace=180).data["id"])
        data=state(m,self.a,m.start+timedelta(seconds=110))
        self.assertEqual(data["result"],1)
        self.assertEqual(data["score"][1],len(m.content))
