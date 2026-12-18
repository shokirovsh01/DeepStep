from rest_framework.test import APITestCase
from .models import User, HostedSite


class HostingTests(APITestCase):
    url="/api/v1/sites/"

    def setUp(self):
        self.owner=User.objects.create_user(username="maker")
        self.other=User.objects.create_user(username="viewer")
        self.client.force_authenticate(self.owner)
        self.files=[dict(name="index.html",code="<main>v1</main>"),dict(name="style.css",code="")]

    def act(self,action,expected=200,**params):
        res=self.client.post(self.url,dict(action=action,**params),format="json")
        self.assertEqual(res.status_code,expected,res.content[:120])
        if expected==200 and res.data["rows"]:
            self.row=res.data["rows"][0]
            return dict(id=self.row["id"],revision=self.row["revision"])

    def test_release(self):
        first=self.act("create",title="One",files=self.files)
        url=self.url+str(first["id"])+"/"
        second=self.act("update",title="Two",files=self.files,**first)
        self.act("delete",409,**first)
        self.client.force_authenticate(None)
        self.assertEqual(self.client.get(self.url).status_code,401)
        page=self.client.get(url)
        self.assertEqual(page.json()["title"],"Two")
        self.assertNotIn("previous",page.json())
        self.assertEqual(page["Content-Type"],"application/json")
        self.assertIn("no-store",page["Cache-Control"])
        self.client.force_authenticate(self.other)
        self.act("hide",404,**second)
        self.assertEqual(self.client.get(self.url,{"id":first["id"]}).status_code,404)
        self.client.force_authenticate(self.owner)
        third=self.act("rollback",**second)
        self.assertEqual(self.client.get(url).json()["title"],"One")
        hidden=self.act("hide",**third)
        self.assertEqual(self.client.get(url).status_code,404)
        live=self.act("publish",**hidden)
        self.assertEqual(self.client.get(url).status_code,200)
        self.act("delete",**live)
        self.assertEqual(self.client.get(url).status_code,404)

    def test_limits(self):
        for files in ([], self.files+[self.files[1]],self.files+[dict(name="../a.js",code="")],
                      [dict(name="index.html",code="я"*100001)]):
            self.act("create",400,title="test",files=files)
        self.assertFalse(HostedSite.objects.exists())
        for i in range(12):
            self.act("create",title=str(i),files=self.files)
        self.act("create",400,title="limit",files=self.files)
