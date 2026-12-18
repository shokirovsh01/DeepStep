from datetime import timedelta

from django.db import transaction
from django.db.models.functions import TruncDate
from django.db.models import Q, Count, F
from django.utils import timezone
from server import contracts
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.tasks.models import QuizAttempt
from .orbit import ZONE
from .models import Friendship, User
from .conversations import notify_chat
from .notification_events import notify
from .presence import presence_data


@contracts.friends
class FriendsView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        me = request.user.pk
        now = timezone.now()
        rows = Friendship.objects.filter(Q(low_id=me) | Q(high_id=me)).exclude(
            status="closed").select_related("low", "high").order_by("-changed")
        rows = rows.annotate(unread=Count("messages", filter=(
            Q(low_id=me, messages__pk__gt=F("low_read")) | Q(high_id=me, messages__pk__gt=F("high_read"))
        ) & ~Q(messages__author_id=me)))
        # One grouped query for all confirmed pairs, independent of chat volume.
        ids = {r.high_id if r.low_id == me else r.low_id for r in rows if r.status == "accepted"}
        midnight = now.astimezone(ZONE).replace(hour=0, minute=0, second=0, microsecond=0)
        monday = midnight - timedelta(days=midnight.weekday())
        goal = 2
        totals = {}
        if ids:
            attempts = QuizAttempt.objects.filter(
                user_id__in=ids | {me}, created_at__gte=monday,
                created_at__lt=midnight + timedelta(days=1), xp_earned__gt=0,
            ).order_by().annotate(day=TruncDate("created_at", tzinfo=ZONE))
            for uid, day, count in attempts.values("user_id", "day").annotate(
                rounds=Count("pk")
            ).values_list("user_id", "day", "rounds"):
                totals[uid, day] = min(count, goal)

        def mission(peer, since):
            days = [monday.date() + timedelta(days=i) for i in range(midnight.weekday()+1)]
            shared = [day >= since and totals.get((me, day)) == goal and
                      totals.get((peer, day)) == goal for day in days]
            return dict(goal=goal, mine=totals.get((me, midnight.date()), 0),
                        peer=totals.get((peer, midnight.date()), 0), days=shared)

        result = []
        for row in rows:
            low = row.low_id == me
            peer = row.high if low else row.low
            if not peer.is_active:
                continue
            accepted = row.status == "accepted"
            status = "friends" if accepted else ("sent" if low == row.from_low else "received")
            result.append({"username": peer.username, "status": status,
                           **(dict(presence_data(peer, now), room=row.pk, unread=row.unread,
                                   mission=mission(peer.pk, row.changed.astimezone(ZONE).date())) if accepted else {})})
        return Response(result, headers={"Cache-Control": "private, no-store"})

    @transaction.atomic
    def post(self, request):
        data = request.data if isinstance(request.data, dict) else {}
        action, name = data.get("action"), data.get("username")
        if not isinstance(name, str) or not 1 <= len(name) <= 150:
            return Response(status=400)
        me = request.user
        peer = User.objects.filter(username=name.strip(), is_active=True).exclude(pk=me.pk).first()
        if not peer:
            return Response(status=404)
        low, high = sorted([me.pk, peer.pk])
        outgoing = low == me.pk
        pair = Friendship.objects.select_for_update().filter(low_id=low, high_id=high)
        if action == "send":
            row, created = pair.get_or_create(low_id=low, high_id=high, defaults={"from_low": outgoing})
            if not created:
                if row.status != "closed":
                    return Response(status=409)
                if row.from_low == outgoing and row.changed > timezone.now() - timedelta(days=1):
                    return Response(status=429)
                row.from_low, row.status = outgoing, "pending"
                row.save()
            notify([peer.pk], "Заявка в друзья", f"{me.username} хочет добавить тебя в друзья.", "/friends", "friend_request")
        else:
            rules = {"accept": ("pending", not outgoing), "decline": ("pending", not outgoing),
                     "cancel": ("pending", outgoing), "remove": ("accepted", None)}
            if action not in tuple(rules):
                return Response(status=400)
            status, direction = rules[action]
            query = pair.filter(status=status)
            if direction is not None:
                query = query.filter(from_low=direction)
            if not query.update(status="accepted" if action == "accept" else "closed",
                                changed=timezone.now()):
                return Response(status=409)
            if action == "remove":
                notify_chat("direct", pair.get().pk)
            if action == "accept":
                notify([peer.pk], "Заявка принята", f"Теперь вы с {me.username} друзья.", "/friends", "friend_accepted")
        return Response({"ok": True})

