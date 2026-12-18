import tempfile
from pathlib import Path
from unittest.mock import patch

import jwt
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import ec
from django.test import TestCase
from rest_framework.test import APIRequestFactory, force_authenticate

from .models import PushDevice, User
from .notification_events import notify
from .push import PushView, deliver_push


class PushTests(TestCase):
    @patch("apps.accounts.push.requests.post")
    @patch("apps.accounts.push.deliver_push.apply_async")
    def test_push(self, queue, post):
        a = User.objects.create_user(username="alice")
        b = User.objects.create_user(username="bob")
        url = "https://fcm.googleapis.com/fcm/send/example"
        def call(user, action, endpoint=url):
            req = APIRequestFactory().post("/",dict(endpoint=endpoint,action=action),format="json")
            force_authenticate(req,user=user)
            return PushView.as_view()(req)

        with tempfile.TemporaryDirectory() as tmp, self.settings(STATE_DIR=Path(tmp)):
            key = ec.generate_private_key(ec.SECP256R1())
            (Path(tmp)/".env.webpush.pem").write_bytes(key.private_bytes(
                serialization.Encoding.PEM,serialization.PrivateFormat.PKCS8,serialization.NoEncryption()))
            self.assertEqual(call(a,"enable","https://example.org/test").status_code,400)
            self.assertTrue(call(a,"enable").data["enabled"])
            self.assertFalse(call(b,"disable").data["enabled"])
            with self.captureOnCommitCallbacks(execute=True):
                notify([a.pk,b.pk],"Private","Body","/channels/1","channel")
            queue.assert_called_once()
            args = queue.call_args.kwargs["args"]
            self.assertEqual(args[1],a.pk)
            post.return_value.status_code = 201
            deliver_push(*args)
            headers = post.call_args.kwargs["headers"]
            token = headers["Authorization"].split("t=")[1].split(",")[0]
            jwt.decode(token,key.public_key(),algorithms=["ES256"],audience="https://fcm.googleapis.com")
            self.assertFalse(post.call_args.kwargs["allow_redirects"])
            self.assertNotIn("Body",str(post.call_args))
            post.return_value.status_code = 410
            deliver_push(*args)
            self.assertFalse(PushDevice.objects.exists())
            call(a,"enable")
            self.assertFalse(call(a,"disable").data["enabled"])
