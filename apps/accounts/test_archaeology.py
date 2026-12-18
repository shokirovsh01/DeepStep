from unittest.mock import patch
from rest_framework.test import APITestCase
from .models import User
from .archaeology import SITES


class ExpeditionTests(APITestCase):
    url="/api/v1/universe/archaeology/"

    def act(self,i,op,status=200,**args):
        d=self.client.get(self.url).data
        r=self.client.post(self.url,dict(revision=d["revision"],site=i,op=op,**args),format="json")
        self.assertEqual(r.status_code,status,r.data)
        return r.data

    @patch("apps.accounts.archaeology.randbelow",return_value=5)
    def test_museum(self,_):
        self.client.force_authenticate(User.objects.create_user(username="arch"))
        self.act(0,"decode",400,answer=1)
        self.act(0,"dig",400,cell=16)
        for i,row in enumerate(SITES):
            d=self.act(i,"dig",cell=0)
            self.assertEqual(d["sites"][i]["cells"]["0"],2)
            self.assertNotIn("target",d["sites"][i])
            self.act(i,"dig",400,cell=0)
            self.act(i,"dig",cell=5)
            self.act(i,"decode",400,answer=9)
            d=self.act(i,"decode",answer=row[-1])
            self.act(i,"decode",400,answer=row[-1])
        self.assertEqual((d["stock"]["gem"],d["stock"]["core"]),(12,1))
        self.client.force_authenticate(User.objects.create_user(username="visitor"))
        self.assertFalse(self.client.get(self.url).data["sites"][0]["done"])
