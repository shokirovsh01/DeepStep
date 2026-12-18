from collections import Counter
from importlib import import_module

from django.test import TestCase

from .models import QuizQuestion

atlas = import_module("apps.tasks.migrations.0028_atlas")


class AtlasTests(TestCase):
    def test_cards(self):
        rows = list(atlas.cards())
        counts = Counter(row[0] for row in rows)
        self.assertEqual(len(counts), 32)
        self.assertEqual(set(counts.values()), {40})
        self.assertEqual(len({p.casefold() for _,p,*_ in rows}),1280)
        saved = {(q.category.slug,q.prompt):q for q in
                 QuizQuestion.objects.select_related("category").filter(is_published=True)}
        for slug,prompt,choices,reason,level in rows:
            q=saved[slug,prompt]
            self.assertEqual(len(set(c.casefold() for c in choices)),4)
            self.assertTrue(reason and all(c.strip() for c in choices))
            self.assertEqual([q.option_a,q.option_b,q.option_c,q.option_d][q.correct_index],choices[0])
            self.assertEqual(q.explanation,reason)
            self.assertEqual(q.difficulty,level)

    def test_representative_solutions(self):
        for n in range(1,11):
            rows=list(atlas.exercises(n))
            self.assertEqual(len(rows),68)
            questions=[answer for slug,_,answer,_ in rows if slug=="python"]
            a,b=n+3,n+1
            self.assertEqual(questions,[sum(range(a)),len(list(range(1,2*a,2))),a*7//5+b,[a,b,17][-2]])
            for slug,_,answer,_ in rows:
                if slug=="probability":
                    self.assertTrue(0<answer<1)
                else:
                    self.assertGreaterEqual(answer,0)

    def test_round_trip_for_every_subject(self):
        from rest_framework.test import APIClient
        for slug in sorted({row[0] for row in atlas.cards()}):
            client = APIClient()
            url = f"/api/v1/challenges/quiz/{slug}/"
            data = client.get(url).json()
            bank = QuizQuestion.objects.in_bulk([q["id"] for q in data["questions"]])
            answers = [bank[q["id"]].correct_index for q in data["questions"]]
            result = client.post(url, {"round_token": data["round_token"], "answers": answers}, format="json")
            self.assertEqual(result.status_code, 200, slug)
            self.assertEqual(result.json()["score"], 4, slug)
            self.assertTrue(all(item["explanation"] for item in result.json()["feedback"]))

