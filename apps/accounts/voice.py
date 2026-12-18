"""Member-only WebRTC signaling. Audio never traverses Django."""
import asyncio
import base64
import hashlib
import hmac
import json
import os
import time
from uuid import uuid4

from channels.db import database_sync_to_async
from apps.accounts.device_auth import DeviceAuthentication as JWTAuthentication
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework.exceptions import AuthenticationFailed

from apps.tasks.chess_realtime import AuthorizedRoomSocket
from .conversations import group_access, direct_rooms
from .models import ClanSeat, User


def allowed(kind, pk, user):
    if kind == "group":
        return group_access(user).filter(pk=pk).exists()
    if kind == "direct":
        return direct_rooms(user).filter(pk=pk).exists()
    return kind == "clan" and ClanSeat.objects.filter(clan_id=pk, user=user).exists()


@database_sync_to_async
def identity(kind, pk, token):
    if not isinstance(token, str) or isinstance(pk, int) and pk > 2**63-1:
        return None
    auth = JWTAuthentication()
    try:
        validated = auth.get_validated_token(token)
        user = auth.get_user(validated)
    except (AuthenticationFailed, TokenError):
        return None
    if user.is_active and allowed(kind, pk, user):
        return user.pk, user.username, validated["exp"]


@database_sync_to_async
def member(kind, pk, uid):
    user = User.objects.filter(pk=uid, is_active=True).first()
    return user and allowed(kind, pk, user)


def ice_servers(peer):
    servers = [{"urls": "stun:stun.cloudflare.com:3478"}]
    secret = os.getenv("DEEPSTEP_TURN_SECRET")
    urls = [s.strip() for s in os.getenv("DEEPSTEP_TURN_URLS","").split(",")
            if s.strip().startswith(("turn:", "turns:"))]
    if secret and urls:
        username = f"{int(time.time())+7200}:{peer}"
        digest = hmac.new(secret.encode(), username.encode(), hashlib.sha1).digest()
        servers.append(dict(urls=urls, username=username, credential=base64.b64encode(digest).decode()))
    return servers


class VoiceSocket(AuthorizedRoomSocket):
    async def authorize(self, token):
        params = self.scope["url_route"]["kwargs"]
        self.kind, self.pk = params["kind"], params["pk"]
        result = await identity(self.kind, self.pk, token)
        if not result:
            return None
        self.uid, self.name, expires = result
        self.expires = expires
        self.peer = uuid4().hex
        self.visual = "off"
        self.muted = False
        self.window, self.events = time.monotonic(), 0
        return expires, f"voice.{self.kind}.{self.pk}"

    async def emit(self, op, target=None, payload=None):
        await self.channel_layer.group_send(self.group, {
            "type":"voice.event", "target":target, "sender":self.peer,
            "data":dict(op=op, peer=self.peer, name=self.name, muted=self.muted, visual=getattr(self, 'visual', 'off'), payload=payload),
        })

    async def receive(self, text_data=None, bytes_data=None):
        if not self.group:
            await super().receive(text_data, bytes_data)
            if self.group and not self.expired:
                await self.send(text_data=json.dumps(dict(op="joined", peer=self.peer, ice=ice_servers(self.peer), expires=self.expires)))
                await self.emit("hello")
            return
        if self.expired or not text_data or len(text_data)>24000:
            return
        if time.monotonic()-self.window >= 10:
            self.window, self.events = time.monotonic(), 0
        self.events += 1
        if self.events > 180:
            return await self.close(code=4429)
        try:
            data = json.loads(text_data)
        except (ValueError, RecursionError):
            return
        if not isinstance(data, dict):
            return
        op, target = data.get("op"), data.get("to")
        if op == "ping":
            result = await identity(self.kind, self.pk, data.get("token"))
            if not result or result[0] != self.uid:
                return await self.close(code=4403)
            self.deadline.cancel()
            self.deadline = asyncio.get_running_loop().call_later(max(0,result[2]-time.time()),self.expire)
            await self.send(text_data=json.dumps(dict(op="pong", expires=result[2])))
            return
        if not await member(self.kind, self.pk, self.uid):
            return await self.close(code=4403)
        if op == "visual" and data.get("mode") in ("camera","screen","off"):
            self.visual = data["mode"]
            await self.emit("visual")
        elif op == "draft":
            draft = data.get("payload")
            if isinstance(draft, str) and 0 < len(draft.encode("utf8", "replace")) <= 2400 and draft.strip():
                await self.emit("draft", payload=draft)
        elif op == "mute":
            self.muted = data.get("muted") is True
            await self.emit("mute")
        elif isinstance(target, str) and len(target)==32:
            if op == "here":
                await self.emit("here", target)
            elif op in ("offer","answer","ice") and isinstance(data.get("payload"),dict):
                await self.emit(op, target, data["payload"])

    async def voice_event(self, event):
        if self.expired or not self.group or event["sender"]==self.peer:
            return
        if event["target"] not in (None,self.peer):
            return
        if not await member(self.kind,self.pk,self.uid):
            return await self.close(code=4403)
        await self.send(text_data=json.dumps(event["data"]))

    async def disconnect(self, code):
        try:
            if self.group:
                await self.emit("left")
        finally:
            await super().disconnect(code)

