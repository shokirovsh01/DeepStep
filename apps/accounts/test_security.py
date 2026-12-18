import time
from rest_framework.test import APITestCase
from .security import otp, User


class SecurityTests(APITestCase):
    def setUp(self):
        self.creds = dict(username="device37",password="testing-37-strong")
        self.user = User.objects.create_user(**self.creds)
        self.base = "/api/v1/"

    def post(self, path, **data):
        return self.client.post(self.base+path+"/",data,format="json")

    def login(self):
        return self.post("auth/token",**self.creds).data

    def use(self, tokens):
        self.client.credentials(HTTP_AUTHORIZATION="Bearer "+tokens["access"])

    def test_devices(self):
        a,b = self.login(), self.login()
        self.use(a)
        view = self.client.get(self.base+"security/").data
        self.assertEqual(len(view["devices"]),2)
        other = next(d["id"] for d in view["devices"] if str(d["id"])!=view["current"])
        self.assertEqual(self.post("security",action="revoke",id=str(other)).status_code,200)
        self.use(b)
        self.assertEqual(self.client.get(self.base+"security/").status_code,401)
        self.assertIn(self.post("auth/token/refresh",refresh=b["refresh"]).status_code,[401,403])
        self.assertEqual(self.post("auth/token/refresh",refresh=a["refresh"]).status_code,200)
        self.use(a)
        self.post("security",action="logout")
        self.assertEqual(self.client.get(self.base+"security/").status_code,401)

    def test_factor(self):
        self.assertEqual(otp(b"GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ",1),"287082")
        self.use(self.login())
        secret = self.post("security",action="setup",password=self.creds["password"]).data["secret"]
        step = int(time.time())//30
        code = otp(secret,step)
        codes = self.post("security",action="enable",code=code).data["codes"]
        challenge = self.login()
        self.assertNotIn("access",challenge)
        self.assertEqual(self.post("auth/second",**challenge,code=code).status_code,400)
        self.use(self.post("auth/second",**challenge,code=otp(secret,step+1)).data)
        self.use(self.post("auth/second",**self.login(),code=codes[0]).data)
        self.assertEqual(self.post("auth/second",**self.login(),code=codes[0]).status_code,400)
        self.assertEqual(self.post("security",action="disable",code=codes[1]).status_code,200)
        self.assertIn("access",self.login())
