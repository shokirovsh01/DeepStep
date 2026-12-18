from datetime import timedelta

from django.db.models import Q
from django.utils import timezone
from server import contracts
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import User

ONLINE_WINDOW = timedelta(minutes=2)


def presence_data(user, now):
    seen = user.last_seen_at or user.last_login
    return {"online": bool(user.is_active and seen and now - seen < ONLINE_WINDOW), "last_seen_at": seen}


@contracts.presence
class PresenceView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        now = timezone.now()
        User.objects.filter(pk=request.user.pk).filter(
            Q(last_seen_at__isnull=True) | Q(last_seen_at__lt=now - timedelta(seconds=20))
        ).update(last_seen_at=now)
        return Response(status=204)
