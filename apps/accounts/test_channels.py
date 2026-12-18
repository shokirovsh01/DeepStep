import uuid
from django.test import TestCase
from rest_framework.test import APIRequestFactory, force_authenticate
from .channels import Directory, ChannelView
from .models import User, Notification


class ChannelTests(TestCase):
    def test_channel(self):
        a,b = [User.objects.create_user(username=name) for name in ("alice","bob")]
        def call(user, pk=None, data=None, **query):
            factory = APIRequestFactory()
            req = factory.get("/",query) if data is None else factory.post("/",data,format="json")
            if user:
                force_authenticate(req,user=user)
            if pk:
                return ChannelView.as_view()(req,pk=pk)
            return Directory.as_view()(req)

        self.assertIn(call(None).status_code,[401,403])
        pk = call(a,data={"title":"Stars"}).data["id"]
        self.assertEqual(call(a,data={"title":"Stars"}).status_code,400)
        self.assertEqual(call(b,q="alice").data["rows"][0]["id"],pk)
        call(b,pk,{"action":"subscribe"})
        self.assertEqual(call(b,mode="subscriptions").data["rows"][0]["followers"],1)
        payload = dict(action="publish",body="Hi",request_id=str(uuid.uuid4()))
        self.assertEqual(call(b,pk,payload).status_code,403)
        for _ in range(2):
            self.assertEqual(call(a,pk,payload).status_code,200)
        posts = call(b,pk).data["rows"]
        self.assertEqual(len(posts),1)
        self.assertEqual(Notification.objects.filter(user=b,kind="channel").count(),1)
        remove = dict(action="remove",post=posts[0]["id"])
        self.assertEqual(call(b,pk,remove).status_code,403)
        call(a,pk,remove)
        self.assertFalse(call(b,pk).data["rows"])
        call(b,pk,{"action":"unsubscribe"})
        self.assertFalse(call(b,mode="subscriptions").data["rows"])
