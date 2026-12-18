from . import test_school
from .school_events import DiplomaView
from rest_framework.test import APIRequestFactory
from apps.telegrambot.models import TelegramConnection, TelegramNotification


class Events(test_school.SchoolTests):
    def test_private_task(self):
        t=self.call(self.a,"task",assigned="child",title="Solo",text="secret").data["tasks"][0]
        self.assertEqual(self.call(self.b).data["tasks"][0]["title"],"Solo")
        self.assertNotIn(t["id"],[r["id"] for r in self.call(self.c).data["tasks"]])
        self.assertEqual(self.call(self.c,"submit",id=t["id"],text="answer").status_code,404)
        self.assertEqual(self.call(self.b,"submit",id=t["id"],text="answer").status_code,200)

    def test_diploma(self):
        self.assertEqual(self.call(self.b,"award",username="child",title="Math").status_code,403)
        code=self.call(self.a,"award",username="child",title="Math").data["diplomas"][0]["code"]
        def verify():
            return DiplomaView.as_view()(APIRequestFactory().get("/"),code=code).data
        self.assertEqual(verify()["learner"],"child")
        self.assertFalse(self.call(self.c).data["diplomas"])
        self.assertEqual(self.call(self.c,"withdraw",g=self.h,code=code).status_code,404)
        self.call(self.a,"withdraw",code=code)
        self.assertEqual(verify(),{"revoked":True})

    def test_cup(self):
        code=self.call(self.a,"cup",title="test",text="2+2|four").data["cups"][0]["code"]
        self.assertEqual(self.call(self.c,"joincup",g=self.h,code=code).status_code,200)
        def play(g):
            return self.call(self.b,"compete",g=g,code=code,solutions=["Four"])
        self.assertNotIn("four",str(self.call(self.b).data["cups"]))
        self.assertIsNone(play(self.h).data["cups"][0]["points"])
        self.assertEqual(play(self.g).status_code,400)
        self.assertEqual(self.call(self.c,"closecup",g=self.h,code=code).status_code,403)
        self.assertEqual(self.call(self.a,"closecup",code=code).data["cups"][0]["table"][0]["mean"],1)
        self.assertEqual(play(self.g).status_code,400)

    def test_brand(self):
        from apps.tasks.models import StudyGroup
        sibling=StudyGroup.objects.create(owner=self.a,title="parallel")
        self.call(self.a,"center",g=sibling,title="Center")
        self.call(self.c,"center",g=self.h,title="Center")
        self.call(self.a,"center",title="Center",motto="Ready",brand_color="gold",whole_center=True)
        self.assertEqual(self.call(self.a,g=sibling).data["motto"],"Ready")
        self.assertEqual(self.call(self.b,g=self.h).data["accent"],"sky")

    def test_guardian(self):
        TelegramConnection.objects.create(user=self.p,telegram_id=111)
        link=self.call(self.b,"invite",username="parent").data["guardians"][0]["id"]
        def grade(mark,revision):
            self.assertEqual(self.call(self.a,"review",id=self.row["id"],mark=mark,revision=revision).status_code,200)
        grade(3,1)
        self.assertFalse(TelegramNotification.objects.exists())
        self.call(self.p,"accept",id=link)
        grade(4,2)
        self.assertEqual(TelegramNotification.objects.count(),1)
        from unittest.mock import Mock
        from apps.telegrambot.delivery import send_due_notifications
        fake=Mock()
        send_due_notifications(fake)
        fake.call.assert_called_once()
        self.assertEqual(fake.call.call_args.args[1]["chat_id"],111)
        self.call(self.b,"revoke",id=link)
        grade(5,3)
        self.assertEqual(TelegramNotification.objects.count(),1)


