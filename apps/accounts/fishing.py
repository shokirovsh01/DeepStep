from secrets import randbelow
from django.db import transaction
from django.utils.timezone import now
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from .economy import friends, ledger, free, require, save, spend
from .fleet import ROUTES
from .models import Orbit

WEEK = 604800


@transaction.atomic
def ocean(user, body=None):
    orbit, _ = Orbit.objects.select_for_update().get_or_create(user=user)
    stamp = int(now().timestamp())
    week = stamp - (stamp + 259200) % WEEK
    nav = orbit.state.get("navigation", {})
    sector = nav.get("at", 0)
    peers = friends(user.pk)
    e = ledger(orbit, peers, stamp)
    f = orbit.state.setdefault("fishing", dict(level=1, tank={}, cast=None, last=None))
    if f.get("week") != week:
        f.update(week=week, best=[])
    cast = f["cast"]
    if cast and (nav.get("trip") or cast["sector"] != sector or stamp >= cast["end"]):
        f["cast"] = cast = None
    if body is not None:
        require(isinstance(body, dict) and not nav.get("trip"), "Дождись посадки.")
        require(type(body.get("revision")) is int and body["revision"] == e["revision"],
                "Данные изменились. Обнови страницу.")
        op = body.get("op")
        if op == "cast":
            depth = body.get("depth")
            require(not cast and type(depth) is int and depth in (0, 1))
            bite = stamp + 3 + randbelow(3) + 3*depth
            f["cast"] = dict(sector=sector, depth=depth, bite=bite, end=bite+9-4*depth+f["level"])
            f["last"] = None
        elif op == "reel":
            require(cast and stamp >= cast["bite"], "Поклёвки нет. Обнови страницу.")
            roll = randbelow(100)
            chance = 5*f["level"] + 10*cast["depth"]
            tier = 2 if roll < chance else int(roll < chance+30)
            key = str(sector*3+tier)
            weight = (100+randbelow(901)) * (1, 3, 8)[tier]
            item = f["tank"].setdefault(key, dict(count=0, record=0))
            item.update(count=item["count"]+1, record=max(item["record"], weight))
            f["best"] = sorted([*f["best"], weight], reverse=True)[:5]
            f.update(cast=None, last=dict(key=key, weight=weight))
        elif op == "upgrade":
            require(not cast and f["level"] < 3)
            spend(e, {"ore":5*f["level"], "gem":f["level"]})
            f["level"] += 1
        else:
            require(False)
        save(orbit)
    board = [dict(name=user.username, score=sum(f["best"]), me=True)]
    names = dict(peers.values())
    for uid, data in Orbit.objects.filter(user_id__in=names).values_list("user_id","state__fishing"):
        if data and data.get("week") == week:
            board.append(dict(name=names[uid], score=sum(data["best"]), me=False))
    board.sort(key=lambda r: (-r["score"], r["name"]))
    return Response(dict(**f, board=board, now=stamp, reset=week+WEEK,
                         revision=e["revision"], stock=free(e), sector=sector,
                         systems=[r[0] for r in ROUTES], flying=bool(nav.get("trip"))),
                    headers={"Cache-Control":"private, no-store"})


class Fishing(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        return ocean(request.user)

    def post(self, request):
        return ocean(request.user, request.data)
