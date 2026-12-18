from django.test import TestCase
from rest_framework.test import APIClient
from apps.accounts.models import User
from .models import QuizQuestion, StudyGroup, SkillCategory,LiveQuiz


class QuickTests(TestCase):
    def test_room(self):
        host,player,other=[User.objects.create_user(username=n) for n in ("host","guest","other")]
        g=StudyGroup.objects.create(owner=host,title="test")
        cat=SkillCategory.objects.create(slug="blitz-test",name="test")
        for i in range(3):
            QuizQuestion.objects.create(category=cat,prompt=str(i),option_a="a",option_b="b",option_c="c",option_d="d",correct_index=0)
        api=APIClient()
        path="/api/v1/practice/live/"
        def post(u,url,**data):
            api.force_authenticate(u)
            return api.post(url,data,format="json")
        self.assertEqual(post(player,path,group_id=g.pk,count=3).status_code,404)
        room=post(host,path,group_id=g.pk,count=3)
        self.assertEqual(room.status_code,201)
        url=path+room.data["code"]+"/"
        self.assertEqual(post(player,url+"join/").status_code,200)
        self.assertFalse(g.members.filter(pk=player.pk).exists())
        self.assertEqual(api.get(url).data["players"],1)
        self.assertEqual(post(player,url+"advance/",phase="waiting",position=0).status_code,403)
        post(host,url+"advance/",phase="waiting",position=0)
        self.assertEqual(post(other,url+"join/").status_code,400)
        self.assertEqual(api.get(url).status_code,404)
        for i in range(3):
            self.assertEqual(post(player,url,position=i,choice=0).status_code,204)
            self.assertNotIn("correct_index",api.get(url).data["question"])
            post(host,url+"advance/",phase="question",position=i)
            post(host,url+"advance/",phase="review",position=i)
        self.assertEqual(LiveQuiz.objects.get(code=room.data["code"]).phase,"done")
