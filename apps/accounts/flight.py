"""Ephemeral two-pilot rooms for a single ASGI worker."""
import asyncio
import json
import math
import random
import time

from channels.db import database_sync_to_async
from channels.generic.websocket import AsyncWebsocketConsumer
from rest_framework.exceptions import AuthenticationFailed
from apps.accounts.device_auth import DeviceAuthentication as JWTAuthentication
from rest_framework_simplejwt.exceptions import TokenError

rooms = {}
gates = [(18, 22), (77, 16), (84, 72), (24, 84), (50, 48)]


@database_sync_to_async
def pilot(token):
    auth = JWTAuthentication()
    try:
        jwt = auth.get_validated_token(token)
        user = auth.get_user(jwt)
        return user.pk, user.username, jwt["exp"]
    except (AuthenticationFailed, TokenError):
        return None


class Room:
    def __init__(self):
        self.players = {}
        self.start = None
        self.winner = ""
        self.event = None
        self.next_event = time.monotonic()+3
        self.task = asyncio.create_task(self.loop())

    def reset(self):
        self.start = None
        self.winner = ""
        self.event = None
        self.next_event = time.monotonic()+3
        for p in self.players.values():
            p.update(ready=False, gate=0, boost=0)

    def ready(self, socket):
        if self.start:
            return
        self.players[socket]["ready"] = True
        if len(self.players)==2 and all(p["ready"] for p in self.players.values()):
            self.start = time.monotonic()+3
            self.event = None
            self.winner = ""
            self.next_event = self.start+2
            for p in self.players.values():
                p.update(x=50, y=50, target=[50,50], gate=0, boost=0, ready=False)

    def step(self, now, dt):
        if self.event and now>=self.event["end"]:
            self.event = None
        if now>=self.next_event:
            self.event = dict(x=random.randint(25,75), y=random.randint(30,70), end=now+8,
                              kind=random.choice(["comet","flare"]))
            self.next_event = now+13
        finish = []
        for p in self.players.values():
            if self.start and now<self.start:
                continue
            dx,dy = (p["target"][i]-p[k] for i,k in enumerate(("x","y")))
            distance = math.hypot(dx,dy)
            if distance:
                f = min(1,dt*(54 if now<p["boost"] else 32)/distance)
                p.update(x=p["x"]+dx*f,y=p["y"]+dy*f,angle=math.atan2(dy,dx))
            if self.event:
                if self.event["kind"]=="flare":
                    p["boost"] = now+.15
                elif math.hypot(p["x"]-self.event["x"],p["y"]-self.event["y"])<6:
                    p["boost"] = now+3
                    self.event = None
            if self.start:
                x,y = gates[p["gate"]]
                if math.hypot(x-p["x"],y-p["y"])<=6:
                    p["gate"]+=1
                    if p["gate"]==len(gates):
                        finish.append(p["name"])
        if finish:
            self.winner = finish[0] if len(finish)==1 else "Ничья"
            self.start = None

    async def loop(self):
        last = time.monotonic()
        while self.players:
            now = time.monotonic()
            self.step(now,min(now-last,.15))
            last = now
            payload = json.dumps(dict(players=list(self.players.values()), gates=gates,
                count=max(0,math.ceil((self.start or 0)-now)), racing=bool(self.start),
                winner=self.winner, event=self.event, now=now))
            for sock in list(self.players):
                try:
                    await asyncio.wait_for(sock.send(text_data=payload),.5)
                except (OSError,TimeoutError,RuntimeError):
                    sock.depart()
            await asyncio.sleep(.066)


class FlightSocket(AsyncWebsocketConsumer):
    room = None

    async def connect(self):
        self.key = self.scope["url_route"]["kwargs"]["room"].hex
        self.deadline = asyncio.get_running_loop().call_later(8,self.expire)
        self.expired = False
        await self.accept()

    def expire(self):
        self.expired = True
        self.depart()
        asyncio.create_task(self.close(code=4401))

    async def receive(self,text_data=None,bytes_data=None):
        try:
            data = json.loads(text_data) if text_data and len(text_data)<4096 else None
        except (ValueError,RecursionError):
            return
        if not isinstance(data,dict) or self.expired:
            return
        if not self.room:
            token = data.get("token")
            auth = await pilot(token) if isinstance(token,str) else None
            if not auth or self.expired:
                return await self.close(code=4401)
            uid,name,expiry = auth
            r = rooms.get(self.key)
            if r and (len(r.players)>=2 or any(p["id"]==uid for p in r.players.values())):
                return await self.close(code=4409)
            self.deadline.cancel()
            self.deadline = asyncio.get_running_loop().call_later(max(0,expiry-time.time()),self.expire)
            self.room = rooms[self.key] = r or Room()
            self.room.players[self] = dict(id=uid,name=name,x=50,y=45+10*len(self.room.players),
                target=[50,50],angle=0,gate=0,ready=False,boost=0,kit=[0,0,0])
        p = self.room.players[self]
        kit = data.get("kit")
        if isinstance(kit,list) and len(kit)==3 and all(type(i)is int and 0<=i<3 for i in kit):
            p["kit"] = kit
        target = data.get("target")
        if isinstance(target,list) and len(target)==2 and all(type(i) in (int,float) and 0<=i<=100 for i in target):
            p["target"] = target
        if data.get("ready") is True:
            self.room.ready(self)

    def depart(self):
        if self.room:
            self.room.players.pop(self,None)
            self.room.reset()
            if not self.room.players:
                rooms.pop(self.key,None)
                if self.room.task is not asyncio.current_task():
                    self.room.task.cancel()
            self.room = None

    async def disconnect(self,code):
        self.deadline.cancel()
        self.depart()
