from datetime import timedelta
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIRequestFactory, force_authenticate
from .world import WorldView, WorldLog, QuizAttempt, QuizQuestion
from .models import User
from apps.skills.models import SkillCategory


class WorldTests(TestCase):
    def setUp(self):
        self.a=User.objects.create_user(username="pilot")
        self.b=User.objects.create_user(username="second")
        self.cat=SkillCategory.objects.create(name="Test",slug="test-world-26")
        self.q=QuizQuestion.objects.create(category=self.cat,prompt="2+2",option_a="4",option_b="3",
            option_c="2",option_d="5",correct_index=0,explanation="sum")
        QuizAttempt.objects.create(user=self.a,category=self.cat,round_key="world",
            feedback=[dict(question_id=self.q.pk,is_correct=False)],xp_earned=7)

    def call(self,user,**data):
        factory=APIRequestFactory()
        r=factory.post("/",data,format="json") if data else factory.get("/")
        if user:
            force_authenticate(r,user=user)
        return WorldView.as_view()(r)

    def test_history(self):
        self.assertIn(self.call(None).status_code,[401,403])
        d=self.call(self.a).data
        self.assertEqual(d["months"][0]["xp"],7)
        self.assertEqual(d["pending"],1)
        self.assertNotIn("correct_index",d["questions"][0])
        self.assertEqual(self.call(self.b).data["months"],[])
        self.assertEqual(self.call(self.b,action="play",question=self.q.pk,choice=0).status_code,400)

    def test_repair(self):
        for choice in (2,0,0):
            d=self.call(self.a,action="play",question=self.q.pk,choice=choice).data
            self.assertEqual(d["pending"],int(choice!=0))
        self.assertEqual(d["energy"],1)
        self.assertEqual(self.call(self.b).data["station"]["energy"],1)
        self.assertEqual(QuizAttempt.objects.count(),1)

    def test_capsule(self):
        d=self.call(self.a,action="seal",days=1,text="private").data
        self.assertNotIn("text",d["boxes"][0])
        self.assertFalse(self.call(self.b).data["boxes"])
        log=WorldLog.objects.get(user=self.a)
        log.data["boxes"][0]["opens"]=(timezone.now()-timedelta(days=1)).isoformat()
        log.save()
        self.assertEqual(self.call(self.a).data["boxes"][0]["text"],"private")

    def test_flight(self):
        self.assertEqual(self.call(self.a,action="fly",x=401,z=0).status_code,400)
        self.call(self.a,action="fly",x=40,z=5)
        craft=self.call(self.b).data["fleet"][0]
        self.assertEqual(set(craft),{"pilot","x","z"})
        self.call(self.a,action="leave")
        self.assertFalse(self.call(self.b).data["fleet"])

    def test_shift(self):
        for answers in ([1,0,2],[0,0,1]):
            d=self.call(self.a,action="shift",job="dev",answers=answers).data
            self.assertEqual(d["jobs"]["dev"],3)
            self.assertEqual(d["energy"],3)
        self.assertEqual(self.call(self.a,action="shift",job="dev",answers=[]).status_code,400)
