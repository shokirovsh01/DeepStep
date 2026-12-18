import asyncio
import json
import logging
import time

from asgiref.sync import async_to_sync
from channels.db import database_sync_to_async
from channels.generic.websocket import AsyncWebsocketConsumer
from channels.layers import get_channel_layer
from django.db import transaction
from django.db.models import Q
from redis.exceptions import RedisError
from rest_framework.exceptions import AuthenticationFailed
from apps.accounts.device_auth import DeviceAuthentication as JWTAuthentication
from rest_framework_simplejwt.exceptions import TokenError

from .models import ChessMatch

logger = logging.getLogger(__name__)


def chess_group(match_id):
    return f"chess.{match_id.hex}"


async def broadcast_revision(match_id, revision):
    channel_layer = get_channel_layer()
    await asyncio.wait_for(
        channel_layer.group_send(chess_group(match_id), {"type": "chess.changed", "revision": revision}),
        timeout=1,
    )


def notify_chess_players(match_id, revision):
    def publish():
        try:
            async_to_sync(broadcast_revision)(match_id, revision)
        except (RedisError, OSError, TimeoutError):
            logger.warning("Could not send a chess update for %s", match_id, exc_info=True)

    transaction.on_commit(publish)


@database_sync_to_async
def chess_access_expiry(match_id, token):
    auth = JWTAuthentication()
    try:
        validated_token = auth.get_validated_token(token)
        user = auth.get_user(validated_token)
    except (AuthenticationFailed, TokenError):
        return None

    if ChessMatch.objects.filter(Q(host=user) | Q(guest=user), pk=match_id).exists():
        return validated_token["exp"]
    return None


class AuthorizedRoomSocket(AsyncWebsocketConsumer):
    async def connect(self):
        self.group = None
        self.expired = False
        self.deadline = asyncio.get_running_loop().call_later(6, self.expire)
        await self.accept()

    def expire(self):
        self.expired = True
        self.expiry_task = asyncio.create_task(self.close(code=4401))

    async def receive(self, text_data=None, bytes_data=None):
        if self.expired or self.group:
            return

        try:
            data = json.loads(text_data) if text_data and len(text_data) <= 4096 else None
        except ValueError:
            data = None

        token = data.get("token") if isinstance(data, dict) else None
        if not isinstance(token, str):
            await self.close(code=4401)
            return

        access = await self.authorize(token)
        if self.expired or access is None or access[0] <= time.time():
            await self.close(code=4401)
            return

        expires, group = access
        try:
            await asyncio.wait_for(self.channel_layer.group_add(group, self.channel_name), timeout=2)
        except (RedisError, OSError, TimeoutError):
            await self.close(code=1013)
            return

        self.group = group
        if self.expired:
            return
        self.deadline.cancel()
        self.deadline = asyncio.get_running_loop().call_later(max(0, expires - time.time()), self.expire)
        await self.send(text_data='{"type":"ready"}')

    async def disconnect(self, close_code):
        self.deadline.cancel()
        if self.group:
            try:
                await asyncio.wait_for(self.channel_layer.group_discard(self.group, self.channel_name), timeout=2)
            except (RedisError, OSError, TimeoutError):
                pass


class ChessSocket(AuthorizedRoomSocket):
    async def authorize(self, token):
        match_id = self.scope["url_route"]["kwargs"]["match_id"]
        expires = await chess_access_expiry(match_id, token)
        return None if expires is None else (expires, chess_group(match_id))

    async def chess_changed(self, event):
        if self.group and not self.expired:
            await self.send(text_data=json.dumps({"type": "changed", "revision": event["revision"]}))
