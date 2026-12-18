import time
from unittest.mock import patch, Mock
import jwt
from cryptography.hazmat.primitives.asymmetric import rsa
from django.test import TestCase, override_settings
from rest_framework.test import APIRequestFactory, force_authenticate
from .oidc import SocialLogin, SocialLinks, SERVICES
from .models import User, LoginIdentity


@override_settings(OIDC_ORIGIN="http://localhost:5173",
                   OIDC_CLIENTS={"google":("abc","secret"),"telegram":("123","secret")})
class SocialTests(TestCase):
    def setUp(self):
        self.user = User.objects.create_user(username="existing")
        self.key = rsa.generate_private_key(public_exponent=65537,key_size=2048)

    def call(self,provider,user=None,register=False,**extra):
        client = "abc" if provider=="google" else "123"
        claims = dict(sub="stable",iss=SERVICES[provider][-1][0],aud=client,
                      exp=int(time.time())+60,iat=int(time.time()))
        claims.update(extra)
        token = jwt.encode(claims,self.key,algorithm="RS256")
        req = APIRequestFactory().post("/",dict(provider=provider,code="test",verifier="x"*43,
                                                register=register),format="json")
        if user:
            force_authenticate(req,user=user)
        with patch("apps.accounts.oidc.signing_keys") as keys, patch("apps.accounts.oidc.requests.post") as post:
            keys.return_value.get_signing_key_from_jwt.return_value=Mock(key=self.key.public_key())
            post.return_value.json.return_value={"id_token":token}
            return (SocialLinks if user else SocialLogin).as_view()(req)

    def test_link(self):
        self.assertEqual(self.call("google").status_code,404)
        self.assertEqual(self.call("google",self.user).status_code,200)
        self.assertIn("access",self.call("google").data)
        other=User.objects.create_user(username="other")
        self.assertEqual(self.call("google",other).status_code,409)
        self.user.is_active=False
        self.user.save()
        self.assertEqual(self.call("google").status_code,403)

    def test_signup(self):
        self.assertIn("refresh",self.call("telegram",register=True).data)
        self.assertIn("access",self.call("telegram").data)
        self.assertFalse(LoginIdentity.objects.get().user.has_usable_password())
        self.assertEqual(self.call("google").status_code,404)

    def test_invalid(self):
        for bad in ({"aud":"other"},{"iss":"other"},{"exp":1},{"azp":"other"}):
            self.assertEqual(self.call("google",register=True,**bad).status_code,400)
        self.assertFalse(LoginIdentity.objects.exists())
        self.assertIn(SocialLinks.as_view()(APIRequestFactory().get("/")).status_code,[401,403])
