import json
from uuid import uuid4

from asgiref.sync import async_to_sync
from asgiref.testing import ApplicationCommunicator
from django.test import override_settings
from rest_framework.test import APITransactionTestCase
from django.test import RequestFactory
from .security import issue

from .conversations import ChatSocket
from .models import Friendship, User, Notification


@override_settings(CHANNEL_LAYERS={"default":{"BACKEND":"channels.layers.InMemoryChannelLayer"}})
class DirectTests(APITransactionTestCase):
    def setUp(self):
        self.a, self.b, self.c = [User.objects.create_user(username=x) for x in ("one","two","three")]
        self.room = Friendship.objects.create(low=self.a, high=self.b, from_low=True, status="accepted")
        self.url = f"/api/v1/friends/{self.room.pk}/"

    def test_messages(self):
        self.client.force_authenticate(self.a)
        body = {"body":"hello", "request_id":str(uuid4())}
        sent = self.client.post(self.url, body, format="json").json()
        self.assertEqual(self.client.post(self.url, body, format="json").status_code, 200)
        self.assertEqual(self.room.messages.count(), 1)
        self.assertEqual(self.client.post(self.url, {"read":sent["id"]}).status_code, 404)
        self.client.force_authenticate(self.c)
        self.assertEqual(self.client.get(self.url).status_code, 404)
        self.assertEqual(self.client.post(self.url, body).status_code, 404)
        self.client.force_authenticate(self.b)
        self.assertEqual(self.client.get("/api/v1/friends/").json()[0]["unread"], 1)
        self.assertEqual(self.client.get(self.url).json()["messages"], [sent])
        self.assertEqual(self.client.post(self.url, {"read":sent["id"]}).status_code, 200)
        self.assertFalse(Notification.objects.filter(user=self.b,is_read=False).exists())
        self.assertEqual(self.client.get("/api/v1/friends/").json()[0]["unread"], 0)
        self.client.force_authenticate(self.a)
        self.assertEqual(self.client.get(self.url).json()["read"], sent["id"])
        self.client.post("/api/v1/friends/", {"action":"remove","username":"two"})
        self.assertEqual(self.client.get(self.url).status_code,404)

    def test_socket(self):
        async_to_sync(self.exchange)([issue(RequestFactory().get("/"),u,"password")["access"] for u in (self.a,self.b,self.c)])

    async def exchange(self, tokens):
        sockets=[]
        for i,token in enumerate(tokens):
            s=ApplicationCommunicator(ChatSocket.as_asgi(), {"type":"websocket",
                "url_route":{"kwargs":{"kind":"direct","pk":self.room.pk}}})
            sockets.append(s)
            await s.send_input({"type":"websocket.connect"})
            await s.receive_output()
            await s.send_input({"type":"websocket.receive","text":json.dumps({"token":token})})
            response=await s.receive_output()
            if i==2:
                self.assertEqual(response["code"],4401)
            else:
                self.assertEqual(json.loads(response["text"])["type"],"ready")
        await sockets[0].send_input({"type":"websocket.receive","text":"typing"})
        self.assertEqual(json.loads((await sockets[1].receive_output())["text"])["type"],"typing")
        from channels.db import database_sync_to_async
        from .conversations import broadcast
        await broadcast("direct", self.room.pk)
        for s in sockets[:2]:
            self.assertEqual(json.loads((await s.receive_output())["text"])["type"], "changed")
        await database_sync_to_async(Friendship.objects.filter(pk=self.room.pk).update)(status="closed")
        await broadcast("direct", self.room.pk)
        for s in sockets[:2]:
            self.assertEqual((await s.receive_output())["code"], 4403)
        for s in sockets:
            await s.send_input({"type":"websocket.disconnect","code":1000})
            await s.wait()

