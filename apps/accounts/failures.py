from datetime import timedelta

from django.db import DatabaseError, transaction
from django.db.models import F, Max, Sum
from django.db.models.functions import Greatest
from django.utils import timezone

from .models import ApiFailure


def record_failure(request, status):
    route = getattr(getattr(request, "resolver_match", None), "route", None)
    if not route or not route.startswith("api/v1/") or route == "api/v1/system-status/":
        return
    now = timezone.now()
    method = request.method if request.method in {"GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"} else "OTHER"
    with transaction.atomic():
        entry, created = ApiFailure.objects.get_or_create(
            day=now.date(), method=method, route=route[:255], status=status,
            defaults={"last_seen": now},
        )
        if created:
            ApiFailure.objects.filter(day__lt=now.date() - timedelta(days=6)).delete()
        else:
            ApiFailure.objects.filter(pk=entry.pk).update(
                hits=F("hits") + 1, last_seen=Greatest(F("last_seen"), now)
            )


class FailureMonitor:
    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        response = self.get_response(request)
        if 500 <= response.status_code < 600:
            try:
                record_failure(request, response.status_code)
            except DatabaseError:
                # A database outage must never replace the original response.
                pass
        return response


def failure_summary():
    try:
        with transaction.atomic():
            rows = ApiFailure.objects.filter(day__gte=timezone.now().date() - timedelta(days=6))
            groups = rows.values("method", "route", "status").annotate(
                count=Sum("hits"), latest=Max("last_seen")
            ).order_by("-count", "-latest", "route")
            return {"total": rows.aggregate(n=Sum("hits"))["n"] or 0, "groups": list(groups[:10])}
    except DatabaseError:
        return None
