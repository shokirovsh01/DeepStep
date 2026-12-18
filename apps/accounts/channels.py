from drf_spectacular.utils import extend_schema
from django.db import transaction
from django.db.models import Count, Exists, OuterRef, Q
from django.shortcuts import get_object_or_404
from rest_framework import serializers
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.generics import GenericAPIView
from rest_framework.permissions import IsAuthenticated

from .conversations import private
from .models import StudyChannel, Notification
from .notification_events import notify


class ChannelInput(serializers.Serializer):
    title = serializers.CharField(max_length=80)
    description = serializers.CharField(max_length=400, required=False, allow_blank=True)


class Operation(serializers.Serializer):
    action = serializers.ChoiceField(choices=["subscribe", "unsubscribe", "publish", "remove"])
    body = serializers.CharField(max_length=4000, required=False)
    request_id = serializers.UUIDField(required=False)
    post = serializers.IntegerField(min_value=1, max_value=2**63-1, required=False)


def channels(user):
    subscriptions = user.channel_subscriptions.filter(pk=OuterRef("pk"))
    return StudyChannel.objects.filter(owner__is_active=True).select_related("owner").annotate(
        followers=Count("subscribers"), subscribed=Exists(subscriptions))


def describe(row, user):
    return dict(id=row.pk, title=row.title, description=row.description, author=row.owner.username,
                mine=row.owner_id == user.pk, followers=row.followers, subscribed=row.subscribed)


def page(request, rows):
    offset = serializers.IntegerField(min_value=0, max_value=10**8).run_validation(request.query_params.get("offset", 0))
    items = list(rows.order_by("-pk")[offset:offset+21])
    return items[:20], len(items)>20


class Directory(GenericAPIView):
    permission_classes = [IsAuthenticated]
    serializer_class = ChannelInput

    @extend_schema(operation_id="channel_directory_get", responses={200:{"type":"object"}})
    def get(self, request):
        rows = channels(request.user)
        mode = request.query_params.get("mode")
        if mode == "mine":
            rows = rows.filter(owner=request.user)
        elif mode == "subscriptions":
            rows = rows.filter(subscribed=True)
        term = request.query_params.get("q", "").strip()[:80]
        if term:
            rows = rows.filter(Q(title__icontains=term) | Q(owner__username__icontains=term))
        items, more = page(request, rows)
        return private({"rows":[describe(row, request.user) for row in items], "more":more})

    @extend_schema(operation_id="channel_directory_post", responses={201:{"type":"object"}})
    def post(self, request):
        form = self.get_serializer(data=request.data)
        form.is_valid(raise_exception=True)
        data = form.validated_data
        row, created = StudyChannel.objects.get_or_create(owner=request.user, title=data["title"],
            defaults={"description":data.get("description","")})
        if not created:
            raise ValidationError("У тебя уже есть такой канал.")
        return private({"id":row.pk}, 201)


class ChannelView(GenericAPIView):
    permission_classes = [IsAuthenticated]
    serializer_class = Operation

    @extend_schema(operation_id="channel_detail_get", responses={200:{"type":"object"}})
    def get(self, request, pk):
        channel = get_object_or_404(channels(request.user), pk=pk)
        posts, more = page(request, channel.posts.values("id","body","created_at"))
        return private({"channel":describe(channel,request.user), "rows":posts, "more":more})

    @transaction.atomic
    @extend_schema(operation_id="channel_detail_post", responses={200:{"type":"object"}})
    def post(self, request, pk):
        row = get_object_or_404(StudyChannel.objects.select_for_update().filter(owner__is_active=True), pk=pk)
        form = self.get_serializer(data=request.data)
        form.is_valid(raise_exception=True)
        data = form.validated_data
        action = data["action"]
        if action in ("subscribe","unsubscribe"):
            if row.owner_id == request.user.pk:
                raise ValidationError("Это твой канал.")
            if action == "subscribe":
                row.subscribers.add(request.user)
            else:
                row.subscribers.remove(request.user)
        elif row.owner_id != request.user.pk:
            raise PermissionDenied()
        elif action == "remove":
            get_object_or_404(row.posts, pk=data.get("post")).delete()
        else:
            if not data.get("body") or not data.get("request_id"):
                raise ValidationError("Нужны текст и идентификатор публикации.")
            _, created = row.posts.get_or_create(request_id=data["request_id"], defaults={"body":data["body"]})
            if created:
                path = f"/channels/{pk}"
                unread = Notification.objects.filter(kind="channel", url=path, is_read=False)
                recipients = row.subscribers.filter(is_active=True).exclude(pk__in=unread.values("user_id"))
                notify(recipients.values_list("pk",flat=True),row.title,"Новая публикация в канале",path,"channel")
        return private({"ok":True})
