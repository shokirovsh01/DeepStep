import wave
import asyncio
import base64
from io import BytesIO
from PIL import Image, ImageOps
import logging
from uuid import uuid4

from asgiref.sync import async_to_sync
from channels.db import database_sync_to_async
from channels.layers import get_channel_layer
from django.db import transaction
from django.db.models import Q
from django.shortcuts import get_object_or_404
from django.utils import timezone
from redis.exceptions import RedisError
from rest_framework import serializers
from rest_framework.exceptions import AuthenticationFailed, ValidationError
from rest_framework.generics import GenericAPIView, ListCreateAPIView
from rest_framework.pagination import PageNumberPagination
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from apps.accounts.device_auth import DeviceAuthentication as JWTAuthentication
from rest_framework_simplejwt.exceptions import TokenError

from apps.tasks.chess_realtime import AuthorizedRoomSocket
from apps.tasks.models import StudyGroup

from .models import SupportThread, User, Friendship, Notification
from .notification_events import group_recipients, notify
from .presence import presence_data

logger = logging.getLogger(__name__)


def group_access(user):
    return StudyGroup.objects.filter(Q(owner=user) | Q(members=user)).distinct()


def support_access(user):
    query = SupportThread.objects.all()
    return query if user.is_staff else query.filter(owner=user)


def chat_channel(kind, pk):
    return f"chat.direct.{pk}" if kind == "direct" else f"chat.{kind}.{pk.hex}"


async def broadcast(kind, pk):
    await asyncio.wait_for(get_channel_layer().group_send(chat_channel(kind, pk), {"type": "chat.changed"}), 1)


def notify_chat(kind, pk):
    def publish():
        try:
            async_to_sync(broadcast)(kind, pk)
        except (RedisError, OSError, asyncio.TimeoutError):
            logger.warning("Could not notify a chat room: %s %s", kind, pk, exc_info=True)

    transaction.on_commit(publish)


@database_sync_to_async
def authenticate_chat(kind, pk, token):
    auth = JWTAuthentication()
    try:
        validated = auth.get_validated_token(token)
        user = auth.get_user(validated)
    except (AuthenticationFailed, TokenError):
        return None
    if not can_open_room(kind, pk, user):
        return None
    return validated["exp"], user.pk


def can_open_room(kind, pk, user):
    if kind == "direct":
        return direct_rooms(user).filter(pk=pk).exists()
    rooms = group_access(user) if kind == "group" else support_access(user)
    return rooms.filter(pk=pk).exists()


@database_sync_to_async
def still_member(kind, pk, user_id):
    user = User.objects.filter(pk=user_id, is_active=True).first()
    return bool(user and can_open_room(kind, pk, user))


class ChatSocket(AuthorizedRoomSocket):
    async def authorize(self, token):
        route = self.scope["url_route"]["kwargs"]
        self.kind = route["kind"]
        self.room_id = route["pk"]
        access = await authenticate_chat(self.kind, self.room_id, token)
        if access is None:
            return None
        expires, self.viewer_id = access
        return expires, chat_channel(self.kind, self.room_id)

    async def receive(self, text_data=None, bytes_data=None):
        if not self.group:
            return await super().receive(text_data, bytes_data)
        if self.kind != "direct" or self.expired or text_data != "typing":
            return
        now = asyncio.get_running_loop().time()
        if now < getattr(self, "next_typing", 0):
            return
        self.next_typing = now + 1
        if await still_member(self.kind, self.room_id, self.viewer_id):
            await self.channel_layer.group_send(self.group, {"type":"chat.typing", "sender":self.viewer_id})

    async def chat_typing(self, event):
        if self.group and not self.expired and event["sender"] != self.viewer_id:
            if await still_member(self.kind, self.room_id, self.viewer_id):
                await self.send(text_data='{"type":"typing"}')

    async def chat_changed(self, event):
        if self.group and not self.expired:
            if await still_member(self.kind, self.room_id, self.viewer_id):
                await self.send(text_data='{"type":"changed"}')
            else:
                await self.close(code=4403)


class Interaction(serializers.Serializer):
    message = serializers.IntegerField(min_value=1, max_value=2**63-1)
    action = serializers.ChoiceField(choices=["pin", "unpin", "clear", "👍", "❤️", "🔥", "😂"])


class ChatInput(serializers.Serializer):
    reply_to = serializers.IntegerField(required=False, min_value=1, max_value=2**63-1)

    body = serializers.CharField(max_length=2000, required=False, allow_blank=True)
    voice = serializers.FileField(required=False, write_only=True)

    def validate_voice(self, upload):
        # Mono signed 16-bit little-endian PCM at 16 kHz.
        if not 6400 <= upload.size <= 960000 or upload.size % 2:
            raise serializers.ValidationError("Запись должна длиться от 0,2 до 30 секунд.")
        return upload.read()

    def validate(self, attrs):
        if not attrs.get("body") and not attrs.get("voice"):
            raise serializers.ValidationError("Добавь текст или запись.")
        return attrs
    request_id = serializers.UUIDField()


class ChatPage(serializers.Serializer):
    since = serializers.DateTimeField(required=False)
    before = serializers.IntegerField(min_value=1, required=False)
    after = serializers.IntegerField(min_value=0, required=False)

    def validate(self, attrs):
        if "before" in attrs and "after" in attrs:
            raise ValidationError("Use either before or after.")
        return attrs


def defaults_for(form, messages):
    target = form.validated_data.get("reply_to")
    pcm = form.validated_data.get("voice")
    return {"body": form.validated_data.get("body") or "Голосовое сообщение",
            "voice_pcm": pcm, "voice_seconds": (len(pcm)+31999)//32000 if pcm else 0,
            "reply_to": get_object_or_404(messages, pk=target) if target else None}


def preview(message):
    if message:
        return {"id": message.pk, "author": message.author.username, "body": message.body[:140]}


def message_data(message, user):
    votes = list(message.reactions.values())
    return {
        "reply": preview(message.reply_to),
        "voice_seconds": message.voice_seconds,
        "mineReaction": message.reactions.get(str(user.pk)),
        "counts": {emoji: votes.count(emoji) for emoji in set(votes)},
        "id": message.pk, "author": message.author.username, "staff": message.author.is_staff,
        "body": message.body, "created_at": message.created_at,
    }


def private(data, status=200):
    return Response(data, status=status, headers={"Cache-Control": "no-store"})


class ChatView(GenericAPIView):
    permission_classes = [IsAuthenticated]
    serializer_class = ChatInput

    def may_pin(self, room, user):
        return self.kind == "direct" or user.is_staff or (self.kind == "group" and room.owner_id == user.pk)

    @transaction.atomic
    def patch(self, request, pk):
        room, messages = self.room(request.user, pk)
        room = type(room).objects.select_for_update().get(pk=room.pk)
        if getattr(room, "closed", False):
            return private({}, 409)
        form = Interaction(data=request.data)
        form.is_valid(raise_exception=True)
        action = form.validated_data["action"]
        msg = get_object_or_404(messages.select_for_update(), pk=form.validated_data["message"])
        if action in ("pin", "unpin"):
            if not self.may_pin(room, request.user):
                return private({}, 403)
            if action == "pin":
                messages.filter(pinned=True).update(pinned=False)
            msg.pinned = action == "pin"
            msg.save(update_fields=["pinned"])
        else:
            key = str(request.user.pk)
            if action == "clear":
                msg.reactions.pop(key, None)
            else:
                msg.reactions[key] = action
            msg.interaction_at = timezone.now()
            msg.save(update_fields=["reactions", "interaction_at"])
        notify_chat(self.kind, pk)
        return private({"ok": True})

    def get(self, request, pk):
        room, messages = self.room(request.user, pk)
        if "voice" in request.query_params:
            mid = serializers.IntegerField(min_value=1, max_value=2**63-1).run_validation(request.query_params["voice"])
            message = get_object_or_404(messages, pk=mid, voice_seconds__gt=0)
            out = BytesIO()
            with wave.open(out, "wb") as audio:
                audio.setparams((1, 2, 16000, 0, "NONE", ""))
                audio.writeframes(bytes(message.voice_pcm))
            return private({"wav": base64.b64encode(out.getvalue()).decode("ascii")})
        form = ChatPage(data=request.query_params)
        form.is_valid(raise_exception=True)
        page = form.validated_data
        messages = messages.select_related("author", "reply_to__author").defer("voice_pcm", "reply_to__voice_pcm")
        meta = {"since": timezone.now(), "pin": preview(messages.filter(pinned=True).first()),
                "mayPin": self.may_pin(room, request.user)}
        if "since" in page and "after" in page:
            changes = messages.filter(pk__lte=page["after"], interaction_at__gte=page["since"])
            meta["updates"] = [message_data(row, request.user) for row in changes[:200]]
        if "after" in page:
            rows = list(messages.filter(pk__gt=page["after"]).order_by("pk")[:51])
            return private({**meta, "messages": [message_data(row, request.user) for row in rows[:50]], "more": len(rows) > 50})
        if "before" in page:
            messages = messages.filter(pk__lt=page["before"])
        rows = list(messages.order_by("-pk")[:51])
        return private({**meta, "messages": [message_data(row, request.user) for row in reversed(rows[:50])], "older": len(rows) > 50})

    def post(self, request, pk):
        room, messages = self.room(request.user, pk)
        form = self.get_serializer(data=request.data)
        form.is_valid(raise_exception=True)
        request_id = form.validated_data["request_id"]
        with transaction.atomic():
            if self.kind == "support":
                available = SupportThread.objects.filter(pk=pk, closed=False).update(updated_at=timezone.now())
                if not available:
                    existing = messages.filter(author=request.user, request_id=request_id).first()
                    if existing:
                        return private(message_data(existing, request.user))
                    return private({"detail": "Support thread is closed."}, status=409)
            message, created = messages.get_or_create(author=request.user, request_id=request_id,
                                                      defaults=defaults_for(form, messages))
            if created:
                if self.kind == "group":
                    notify(group_recipients(room, request.user), room.title, "Новые сообщения в чате группы.",
                           f"/groups/{pk}/chat", kind="group_chat")
                elif room.owner_id != request.user.pk:
                    notify([room.owner_id], "Поддержка DeepStep", f"Новый ответ по обращению «{room.subject}».",
                           f"/support/{pk}")
                notify_chat(self.kind, room.pk)
        return private(message_data(message, request.user), status=201 if created else 200)


class GroupChatView(ChatView):
    kind = "group"

    def room(self, user, pk):
        group = get_object_or_404(group_access(user), pk=pk)
        return group, group.chat_messages


class GroupChatMembersView(GenericAPIView):
    permission_classes = [IsAuthenticated]
    serializer_class = ChatPage

    def get(self, request, pk):
        group = get_object_or_404(group_access(request.user), pk=pk)
        people = User.objects.filter(Q(pk=group.owner_id) | Q(joined_study_groups=group)).distinct().order_by("username")
        now = timezone.now()
        return private([{"username": user.username, **presence_data(user, now)} for user in people])


class SupportThreadSerializer(serializers.ModelSerializer):
    owner = serializers.CharField(source="owner.username", read_only=True)

    class Meta:
        model = SupportThread
        fields = ("id", "owner", "subject", "closed", "created_at", "updated_at")
        read_only_fields = ("id", "owner", "closed", "created_at", "updated_at")


class ThreadWithImage(SupportThreadSerializer):
    screenshot = serializers.SerializerMethodField()

    class Meta(SupportThreadSerializer.Meta):
        fields = SupportThreadSerializer.Meta.fields + ("screenshot",)

    def get_screenshot(self, obj) -> str:
        if not obj.screenshot:
            return ""
        return "data:image/jpeg;base64," + base64.b64encode(obj.screenshot).decode("ascii")


class SupportCreateSerializer(SupportThreadSerializer):
    screenshot = serializers.FileField(required=False, write_only=True)

    def validate_screenshot(self, upload):
        if upload.size > 2 * 1024**2:
            raise serializers.ValidationError("Скриншот больше 2 МБ.")
        try:
            with Image.open(upload, formats=("JPEG","PNG","WEBP")) as image:
                if image.width * image.height > 10000000:
                    raise ValueError
                image.thumbnail((1600,1600))
                out = BytesIO()
                ImageOps.exif_transpose(image).convert("RGB").save(out, format="JPEG", quality=82)
                if out.tell() > 1024**2:
                    raise ValueError
                return out.getvalue()
        except (ValueError, OSError, Image.DecompressionBombError, SyntaxError):
            raise serializers.ValidationError("Проверь формат и размер изображения.")

    body = serializers.CharField(max_length=2000, write_only=True)

    class Meta(SupportThreadSerializer.Meta):
        fields = SupportThreadSerializer.Meta.fields + ("body","screenshot")

    def create(self, data):
        body = data.pop("body")
        with transaction.atomic():
            thread = super().create(data)
            thread.messages.create(author=thread.owner, body=body, request_id=uuid4())
        return thread


class SupportPagination(PageNumberPagination):
    page_size = 25


class SupportThreadsView(ListCreateAPIView):
    permission_classes = [IsAuthenticated]
    serializer_class = SupportThreadSerializer
    pagination_class = SupportPagination

    def get_queryset(self):
        return support_access(self.request.user).defer("screenshot").select_related("owner").order_by("-updated_at", "-pk")

    def get_serializer_class(self):
        return SupportCreateSerializer if self.request.method == "POST" else SupportThreadSerializer

    def perform_create(self, serializer):
        serializer.save(owner=self.request.user)

    def finalize_response(self, request, response, *args, **kwargs):
        response = super().finalize_response(request, response, *args, **kwargs)
        response["Cache-Control"] = "no-store"
        return response


class SupportDetailView(GenericAPIView):
    permission_classes = [IsAuthenticated]
    serializer_class = ThreadWithImage

    def get(self, request, pk):
        return private(self.get_serializer(get_object_or_404(support_access(request.user), pk=pk)).data)

    def patch(self, request, pk):
        thread = get_object_or_404(support_access(request.user), pk=pk)
        if not request.user.is_staff:
            return private({"detail": "Only the support team can change the status."}, status=403)
        closed = serializers.BooleanField().run_validation(request.data.get("closed"))
        thread.closed = closed
        thread.save(update_fields=["closed", "updated_at"])
        notify_chat("support", pk)
        return private(self.get_serializer(thread).data)


class SupportChatView(ChatView):
    kind = "support"

    def room(self, user, pk):
        thread = get_object_or_404(support_access(user), pk=pk)
        return thread, thread.messages



def direct_rooms(user):
    return Friendship.objects.filter(Q(low=user) | Q(high=user), status="accepted",
                                     low__is_active=True, high__is_active=True).select_related("low", "high")


class DirectChatView(ChatView):
    kind = "direct"

    def room(self, user, pk):
        thread = get_object_or_404(direct_rooms(user), pk=pk)
        return thread, thread.messages

    def get(self, request, pk):
        response = super().get(request, pk)
        thread, _ = self.room(request.user, pk)
        low = thread.low_id == request.user.pk
        response.data.update(peer=(thread.high if low else thread.low).username,
                             read=thread.high_read if low else thread.low_read,
                             mine=thread.low_read if low else thread.high_read)
        return response

    @transaction.atomic
    def post(self, request, pk):
        thread = get_object_or_404(direct_rooms(request.user).select_for_update(), pk=pk)
        low = thread.low_id == request.user.pk
        peer = thread.high if low else thread.low
        path = f"/friends/{pk}"
        if isinstance(request.data, dict) and "read" in request.data:
            cursor = serializers.IntegerField(min_value=1, max_value=2**63-1).run_validation(request.data["read"])
            get_object_or_404(thread.messages, pk=cursor, author=peer)
            field = "low_read" if low else "high_read"
            if cursor > getattr(thread, field):
                Friendship.objects.filter(pk=pk).update(**{field: cursor})
                if not thread.messages.filter(author=peer, pk__gt=cursor).exists():
                    Notification.objects.filter(user=request.user, url=path, kind="direct", is_read=False).update(is_read=True)
                notify_chat("direct", pk)
            return private({"ok": True})
        form = ChatInput(data=request.data)
        form.is_valid(raise_exception=True)
        message, created = thread.messages.get_or_create(author=request.user,
            request_id=form.validated_data["request_id"], defaults=defaults_for(form, thread.messages))
        if created:
            if not Notification.objects.filter(user=peer, kind="direct", url=path, is_read=False).exists():
                notify([peer.pk], "Личное сообщение", f"Новое сообщение от {request.user.username}", path, "direct")
            notify_chat("direct", pk)
        return private(message_data(message, request.user), status=201 if created else 200)
