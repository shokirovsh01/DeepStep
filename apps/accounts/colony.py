from datetime import timedelta

from django.db import IntegrityError, transaction
from django.db.models import Sum
from django.utils import timezone
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import Clan, ClanSeat, ColonyEvent


def puzzle(day, uid, slot):
    a = 3 + (day.toordinal() + uid * 7) % 19
    b = 2 + (uid + day.toordinal() * 3) % 8
    return [
        (f"На орбите {a} спутников. Каждый передал {b} пакетов. Сколько пакетов получил зонд?", a*b),
        (f"В баке {a*b+a+2} л. На каждый из {b} манёвров нужно {a} л. Сколько литров останется после полёта?", a+2),
        (f"Восстанови код маяка. Какое число следующее, если шаг постоянный? {a}, {a+b}, {a+2*b}, …", a+3*b),
    ][slot]


def ranking(start):
    return list(ColonyEvent.objects.filter(day__range=(start, start+timedelta(days=6)))
                .values("clan_id", "clan__title").annotate(score=Sum("points"))
                .order_by("-score", "clan_id")[:10])


def progress(clan, player, day, start):
    events = ColonyEvent.objects.filter(clan=clan, day__range=(start, day))
    totals = events.aggregate(ore=Sum("ore", default=0), score=Sum("points", default=0))
    done = list(ColonyEvent.objects.filter(player=player, day=day, slot__lt=3).values_list("slot", flat=True))
    return dict(totals, level=events.filter(slot__gte=3).count(), done=done)


from drf_spectacular.utils import extend_schema, extend_schema_view


@extend_schema_view(get=extend_schema(responses={200: dict,404: None}), post=extend_schema(request=dict,responses={200: dict}))
class Colony(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        seat = ClanSeat.objects.filter(user=request.user).first()
        if not seat:
            return Response(status=403)
        day = timezone.now().date()
        start = day - timedelta(days=day.weekday())
        return Response(dict(progress(seat.clan_id, request.user, day, start),
            day=day, clan=seat.clan_id, end=start+timedelta(days=6),
            tasks=[puzzle(day, request.user.pk, i)[0] for i in range(3)],
            leaders=ranking(start), previous=ranking(start-timedelta(days=7))),
            headers={"Cache-Control":"private, no-store"})

    def post(self, request):
        data = request.data
        if not isinstance(data, dict) or type(data.get("slot")) is not int or not 0 <= data["slot"] < 6:
            return Response(status=400)
        slot = data["slot"]
        try:
            with transaction.atomic():
                seat = ClanSeat.objects.select_for_update().filter(user=request.user).first()
                if not seat or data.get("clan") != seat.clan_id:
                    return Response(status=403)
                clan = Clan.objects.select_for_update().get(pk=seat.clan_id)
                day = timezone.now().date()
                start = day - timedelta(days=day.weekday())
                state = progress(clan, request.user, day, start)
                if data.get("day") != str(day) or slot in state["done"]:
                    return Response(status=409)
                if slot < 3:
                    if str(data.get("answer")) != str(puzzle(day, request.user.pk, slot)[1]):
                        return Response(status=422)
                    ore, points = 10, 10
                else:
                    if slot != state["level"]+3 or state["ore"] < 10:
                        return Response(status=409)
                    ore, points = -10, 25
                ColonyEvent.objects.create(clan=clan, player=request.user, day=day if slot<3 else start,
                                           slot=slot, ore=ore, points=points)
        except IntegrityError:
            return Response(status=409)
        return Response({"ok": True})
