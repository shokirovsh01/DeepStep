from datetime import date
from unittest.mock import patch
from rest_framework.test import APITestCase
from apps.tasks.models import SkillCategory, QuizAttempt
from .championship import paper
from .models import User, Contestant


class CupTests(APITestCase):
    url="/api/v1/league/championship/"

    def test_cup(self):
        self.assertIn(self.client.get(self.url).status_code,(401,403))
        users=[User.objects.create_user(username=f"pilot{i}") for i in range(11)]
        month=date(2026,12,1)
        def act(action,status=200,**kwargs):
            response=self.client.post(self.url,dict(action=action,month=str(month),**kwargs),format="json")
            self.assertEqual(response.status_code,status)
            return response.data
        category=SkillCategory.objects.create(name="Maths")
        with patch("apps.accounts.championship.timezone.localdate",return_value=month) as clock:
            for i,user in enumerate(users):
                self.client.force_authenticate(user)
                act("queue",403)
                act("join",school="School",city=" City ",region="Region")
                act("join",409)
                state=act("queue")
                self.assertEqual(state["match"]["number"],i//10+1)
                act("queue",409)
                answers=[q[1] for q in paper(month,user.pk)]
                act("exam",400,answers=[True]*10)
                act("exam",answers=answers)
                act("exam",409,answers=answers)
            self.client.force_authenticate(users[0])
            attempt=QuizAttempt.objects.create(user=users[0],category=category,round_key="test",feedback={},xp_earned=300)
            from datetime import datetime, timezone
            QuizAttempt.objects.filter(pk=attempt.pk).update(created_at=datetime(2026,11,30,20,tzinfo=timezone.utc))
            d=self.client.get(self.url).data
            self.assertEqual(d["leaders"][0]["points"],400)
            self.assertEqual(d["groups"]["city"][0]["points"],1400)
            self.assertEqual(len(d["match"]["teams"][1]),5)
            self.assertTrue(d["history"][0]["title"])
            clock.return_value=date(2027,1,1)
            act("join",409)
            month=clock.return_value
            state=act("join")
            self.assertEqual(state["hall"][0]["points"],400)
            self.assertEqual(state["history"][0]["division"],"Серебро")
            self.assertEqual(state["history"][0]["xp"],0)
            act("exam",answers=[0]*10)
            month=clock.return_value=date(2027,2,1)
            self.assertEqual(act("join")["history"][0]["division"],"Бронза")
            self.assertEqual(Contestant.objects.count(),13)
