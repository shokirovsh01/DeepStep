import json
from uuid import uuid4

from asgiref.sync import async_to_sync
from asgiref.testing import ApplicationCommunicator
from django.test import override_settings
from rest_framework.test import APITransactionTestCase
from django.test import RequestFactory
from .security import issue

from .pair_socket import PairSocket
from .models import Friendship, User, Notification


@override_settings(CHANNEL_LAYERS={"default":{"BACKEND":"channels.layers.InMemoryChannelLayer"}})
class PairTests(APITransactionTestCase):
    def setUp(self):
        self.a, self.b, self.c = [User.objects.create_user(username=x) for x in ("one","two","three")]
        self.room = Friendship.objects.create(low=self.a, high=self.b, from_low=True, status="accepted")
        self.url = f"/api/v1/friends/{self.room.pk}/"

    def test_socket(self):
        async_to_sync(self.exchange)([issue(RequestFactory().get("/"),u,"password")["access"] for u in (self.a,self.b,self.c)])

    async def exchange(self, tokens):
        sockets=[]
        for i,token in enumerate(tokens):
            s=ApplicationCommunicator(PairSocket.as_asgi(), {"type":"websocket",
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
        await sockets[0].send_input({"type":"websocket.receive","text":json.dumps({"line":4,"section":"code"})})
        self.assertEqual(json.loads((await sockets[1].receive_output())["text"])["line"],4)
        from channels.db import database_sync_to_async
        from .pair_socket import changed
        await database_sync_to_async(changed)(self.room.pk)
        for s in sockets[:2]:
            self.assertEqual(json.loads((await s.receive_output())["text"])["type"], "changed")
        await database_sync_to_async(Friendship.objects.filter(pk=self.room.pk).update)(status="closed")
        await database_sync_to_async(changed)(self.room.pk)
        for s in sockets[:2]:
            self.assertEqual((await s.receive_output())["code"], 4403)
        for s in sockets:
            await s.send_input({"type":"websocket.disconnect","code":1000})
            await s.wait()

