from django.test import TestCase
from rest_framework.test import APIRequestFactory, force_authenticate
from apps.skills.models import SkillCategory
from apps.tasks.models import QuizAttempt
from .mentor import MentorView
from .models import User,MentorPreferences


class MentorTests(TestCase):
    def setUp(self):
        self.a=User.objects.create_user(username="iris")
        self.b=User.objects.create_user(username="leo")

    def call(self,user,method="get",**data):
        request=getattr(APIRequestFactory(),method)("/",data,format="json")
        if user:
            force_authenticate(request,user=user)
        return MentorView.as_view()(request)

    def test_privacy(self):
        self.assertIn(self.call(None).status_code,[401,403])
        self.assertFalse(self.call(self.a).data["settings"]["memory_enabled"])
        self.call(self.a,"post",mentor="nova",memory_enabled=False,goal="private")
        self.assertFalse(MentorPreferences.objects.get().goal)
        self.call(self.a,"post",mentor="atlas",memory_enabled=True,goal="Python",note="loops")
        self.assertEqual(self.call(self.a).data["settings"]["note"],"loops")
        self.assertFalse(self.call(self.b).data["settings"]["note"])
        self.call(self.b,"delete")
        self.assertEqual(MentorPreferences.objects.get().goal,"Python")
        self.call(self.a,"delete")
        self.assertEqual(self.call(self.a).data["settings"],dict(mentor="atlas",memory_enabled=False,goal="",note=""))

    def test_progress(self):
        topic=SkillCategory.objects.create(name="Logic",slug="lumi-logic")
        QuizAttempt.objects.create(user=self.a,category=topic,round_key="lumi",
            feedback=[dict(is_correct=i%2==0) for i in range(26)])
        result=self.call(self.a).data["progress"]
        self.assertTrue(result["rest"])
        self.assertEqual(result["topic_errors"],13)
        self.assertEqual(result["topic"],"Logic")
        self.assertEqual(self.call(self.b).data["progress"]["total"],0)

    def test_group(self):
        from apps.tasks.models import QuizQuestion,StudyGroup
        from .mentor import GroupQuestion
        group=StudyGroup.objects.create(owner=self.a,title="Group")
        topic=SkillCategory.objects.create(name="Test",slug="mentor-sample")
        QuizQuestion.objects.create(category=topic,prompt="2+2",option_a="4",option_b="1",
                                    option_c="2",option_d="3",correct_index=0)
        for user,status in [(self.a,200),(self.b,404)]:
            req=APIRequestFactory().get("/")
            force_authenticate(req,user=user)
            result=GroupQuestion.as_view()(req,pk=group.pk)
            self.assertEqual(result.status_code,status)
            self.assertNotIn("settings",result.data)
