import json
from asgiref.sync import async_to_sync
from asgiref.testing import ApplicationCommunicator
from channels.db import database_sync_to_async
from django.test import override_settings, TransactionTestCase
from django.test import RequestFactory
from .security import issue
from apps.tasks.models import StudyGroup
from .models import User, Clan, ClanSeat, Friendship
from .voice import VoiceSocket


@override_settings(CHANNEL_LAYERS={"default":{"BACKEND":"channels.layers.InMemoryChannelLayer"}})
class VoiceTests(TransactionTestCase):
    def test_membership(self):
        a,b,c=[User.objects.create_user(username=n) for n in ("a","b","other")]
        tokens=[issue(RequestFactory().get("/"),u,"password")["access"] for u in (a,b,c)]
        group=StudyGroup.objects.create(owner=a,title="room")
        group.members.add(b)
        clan=Clan.objects.create(owner=a,title="sun",emblem="☀")
        for user in (a,b):
            ClanSeat.objects.create(user=user,clan=clan,baseline=0)
        pair=Friendship.objects.create(low=a,high=b,status="accepted",from_low=True)
        for kind,room in (("direct",pair),("group",group),("clan",clan)):
            async_to_sync(self.exchange)(kind,room,tokens)

    async def exchange(self,kind,room,tokens):
        sockets=[]
        async def send(s,**body):
            await s.send_input({"type":"websocket.receive","text":json.dumps(body)})
        async def read(s):
            return json.loads((await s.receive_output())["text"])
        for i,token in enumerate(tokens):
            s=ApplicationCommunicator(VoiceSocket.as_asgi(),{"type":"websocket",
                "url_route":{"kwargs":{"kind":kind,"pk":room.pk}}})
            sockets.append(s)
            await s.send_input({"type":"websocket.connect"})
            await s.receive_output()
            await send(s,token=token)
            if i==2:
                self.assertEqual((await s.receive_output())["code"],4401)
            else:
                await read(s)
                self.assertEqual((await read(s))["op"],"joined")
        a,b,_=sockets
        hello=await read(a)
        self.assertEqual(hello["name"],"b")
        await send(a,op="offer",to=hello["peer"],payload={"sdp":"test"},name="fake")
        self.assertEqual((await read(b))["name"],"a")
        await send(b,op="mute",muted=True)
        self.assertTrue((await read(a))["muted"])
        await send(a,op="ping",token=tokens[0])
        self.assertEqual((await read(a))["op"],"pong")
        await database_sync_to_async(room.delete)()
        await send(b,op="ping",token=tokens[1])
        self.assertEqual((await b.receive_output())["code"],4403)
        for s in sockets:
            await s.send_input({"type":"websocket.disconnect","code":1000})
            await s.wait()
