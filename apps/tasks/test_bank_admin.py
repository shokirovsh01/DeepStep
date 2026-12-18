from django.test import TestCase
from rest_framework.test import APIClient

from apps.accounts.models import User
from apps.skills.models import SkillCategory
from .models import QuizQuestion


class BankTests(TestCase):
    url = "/api/v1/practice/bank-admin/"

    def setUp(self):
        self.client = APIClient()
        self.staff = User.objects.create_user(username="bankadmin", is_staff=True)
        self.client.force_authenticate(self.staff)
        self.cat = SkillCategory.objects.create(name="Bank", slug="bank-tests")
        for prompt in ["Тест банка", "тест   БАНКА", "Один"]:
            QuizQuestion.objects.create(category=self.cat, prompt=prompt, correct_index=0,
                                        option_a="Ва ся", option_b="Ва  ся", option_c="c", option_d="d")

    def test_audit(self):
        data = self.client.get(self.url, {"category":self.cat.pk,"issue":"duplicate","q":"ТЕСТ"}).json()
        self.assertEqual(data["counts"]["duplicate"], 2)
        self.assertEqual(data["items"][0]["related"], [data["items"][1]["bank_id"]])
        self.assertIn("answers", data["items"][0]["flags"])
        self.assertIn("explanation", data["items"][0]["flags"])

    def test_edit(self):
        item = self.client.get(self.url, {"category":self.cat.pk}).json()["items"][0]
        url = self.url+str(item["bank_id"])+"/"
        item["explanation"] = "Пояснение"
        self.assertEqual(self.client.patch(url,item,format="json").status_code,400)
        item["options"] = ["звонИт","звОнит","звОнИт","звонитЬ"]
        item["prompt"] = "ОДИН"
        self.assertEqual(self.client.patch(url,item,format="json").status_code,400)
        item["prompt"] = "Изменённый"
        self.assertEqual(self.client.patch(url,item,format="json").status_code,204)
        self.assertEqual(self.client.patch(url,item,format="json").status_code,409)
        self.assertEqual(QuizQuestion.objects.get(pk=item["bank_id"]).verified_by,self.staff)

    def test_permissions(self):
        self.client.force_authenticate(User.objects.create_user(username="studentbank"))
        self.assertEqual(self.client.get(self.url).status_code,403)
        self.assertEqual(self.client.patch(self.url+"1/",{},format="json").status_code,403)
