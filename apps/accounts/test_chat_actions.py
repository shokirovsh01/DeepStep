import uuid
from django.test import TestCase
from rest_framework.test import APIRequestFactory, force_authenticate
from .conversations import DirectChatView, Friendship, User


class ChatActionsTest(TestCase):
    def test_interactions(self):
        a, b, c = [User.objects.create_user(username=name) for name in ("one","two","three")]
        room, other = [Friendship.objects.create(low=a, high=u, from_low=True, status="accepted") for u in (b,c)]

        def call(user, method="get", **data):
            req = getattr(APIRequestFactory(), method)("/", data, format="json")
            force_authenticate(req, user=user)
            return DirectChatView.as_view()(req, pk=room.pk)

        mid = call(a,"post",body="hello",request_id=str(uuid.uuid4())).data["id"]
        since = call(a).data["since"].isoformat()
        foreign = other.messages.create(author=a, body="private",request_id=uuid.uuid4())
        self.assertEqual(call(c,"patch",message=mid,action="pin").status_code,404)
        self.assertEqual(call(b,"post",body="b",reply_to=foreign.pk,request_id=str(uuid.uuid4())).status_code,404)
        reply = call(b,"post",body="b",reply_to=mid,request_id=str(uuid.uuid4()))
        self.assertEqual(reply.data["reply"]["body"],"hello")
        for user in (a,b):
            self.assertEqual(call(user,"patch",message=mid,action="🔥").status_code,200)
            call(user,"patch",message=mid,action="pin")
        page = call(a,after=mid,since=since).data
        self.assertEqual(page["updates"][0]["counts"],{"🔥":2})
        self.assertEqual(page["pin"]["id"],mid)
        call(b,"patch",message=mid,action="clear")
        call(b,"patch",message=mid,action="unpin")
        self.assertIsNone(call(a).data["pin"])
        self.assertEqual(call(a).data["messages"][0]["counts"],{"🔥":1})
