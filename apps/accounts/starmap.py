from datetime import datetime, timezone
from django.db import transaction
from django.db.models import Sum
from django.utils.timezone import now
from rest_framework.views import APIView
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from apps.tasks.models import QuizAttempt
from .models import ClanSeat, Influence, Orbit
from .economy import friends, ledger, free, require, save, spend
from .fleet import ROUTES, HULLS
from .campaign import campaign

EDGES = [(0,1),(0,2),(1,2),(1,3),(2,4),(3,4),(3,5),(4,5)]
WEEK = 604800


@transaction.atomic
def chart(user, body=None):
    orbit, _ = Orbit.objects.select_for_update().get_or_create(user=user)
    stamp = int(now().timestamp())
    week = stamp - (stamp + 259200) % WEEK
    e = ledger(orbit, friends(user.pk), stamp)
    nav = orbit.state.setdefault("navigation", dict(at=0, trip=None, log=[]))
    pets = nav.setdefault("pets", {})
    active = nav.get("companion")
    here, trip = nav["at"], nav["trip"]
    ships = e.get("fleet", {}).get("ships", {})
    capacity = max([2] + [HULLS[k]["capacity"] for k in ships])
    speed = max([1] + [s["engine"] * HULLS[k]["speed"] for k,s in ships.items()])
    def apply_bonus():
        nonlocal capacity
        kind = nav.get("companion")
        if not kind:
            return
        growth = pets[kind]["growth"]
        level = 1 + (growth >= 3) + (growth >= 8)
        if kind == "atlas":
            capacity += level
        if kind == "nova":
            for node in nodes:
                node["seconds"] = max(5, node["seconds"] * (10-level) // 10)

    nodes = [dict(name=name, give=give, receive=receive, seconds=max(5, seconds//speed),
                  nearby=(min(i,here), max(i,here)) in EDGES, ranks=[])
             for i,(name,_,give,receive,seconds) in enumerate(ROUTES)]
    seat = ClanSeat.objects.select_for_update().filter(user=user).first()
    clan = seat.clan_id if seat else None
    earned = QuizAttempt.objects.filter(user=user, xp_earned__gt=0, influence__isnull=True,
        created_at__gte=datetime.fromtimestamp(week,timezone.utc)).order_by("pk")
    order = None
    if body is not None:
        require(isinstance(body,dict))
        require(type(body.get("revision")) is int and body["revision"] == e["revision"],
                "Карта устарела. Обнови данные.")
        op = body.get("op")
        if op == "fly":
            apply_bonus()
            dest, n = body.get("to"), body.get("qty")
            require(not trip and type(dest) is int and 0 <= dest < len(nodes) and nodes[dest]["nearby"])
            require(type(n) is int and 0 <= n <= capacity)
            route = nodes[dest]
            if n:
                spend(e,{route["give"]:n,"fuel":1})
            nav["trip"] = dict(origin=here,to=dest,qty=n,start=stamp,end=stamp+route["seconds"],
                               companion=active, give=route["give"],receive=route["receive"])
        elif op == "land":
            require(trip and stamp >= trip["end"], "Сначала заверши перелёт.")
            e["stock"][trip["receive"]] += trip["qty"]
            if trip.get("companion"):
                pet = pets[trip["companion"]]
                if trip["companion"] == "mica":
                    bonus = 1 + (pet["growth"] >= 3) + (pet["growth"] >= 8)
                    e["stock"]["ore"] += bonus
                    trip["ore"] = bonus
                pet["growth"] = min(8, pet["growth"]+1)
                pet["flights"] += 1
            nav.update(at=trip["to"],trip=None,log=[trip,*nav["log"][:9]])
            for i,node in enumerate(nodes):
                node["nearby"] = (min(i,nav["at"]),max(i,nav["at"])) in EDGES
        elif op in ("incubate","hatch","feed","equip"):
            kind = body.get("kind")
            require(not trip and kind in ("nova","atlas","mica"), "Вернись на станцию.")
            if op == "incubate":
                require(kind not in pets and not nav.get("egg"))
                if pets:
                    spend(e, {"gem":2})
                nav["egg"] = dict(kind=kind, ready=stamp+10)
            elif op == "hatch":
                egg = nav.get("egg")
                require(egg and egg["kind"] == kind and stamp >= egg["ready"])
                pets[kind] = dict(growth=0, flights=0)
                nav["companion"] = kind
                del nav["egg"]
            else:
                require(kind in pets)
                if op == "equip":
                    nav["companion"] = kind
                else:
                    require(pets[kind]["growth"] < 8)
                    spend(e, {"ice":1})
                    pets[kind]["growth"] += 1
        elif op == "claim":
            require(not trip and clan and body.get("clan")==clan, "Проверь членство в альянсе и местоположение.")
            rows = [Influence(attempt_id=pk, clan_id=clan, sector=here, week=week, points=xp)
                    for pk,xp in earned.values_list("pk","xp_earned")]
            require(rows,"Пройди тест и получи XP.")
            Influence.objects.bulk_create(rows)
        elif op in ("attack","reinforce","offerPeace","acceptPeace","cancelPeace"):
            order=body
        else:
            require(False)
    if not body or body.get("op") != "fly":
        apply_bonus()
    scores = Influence.objects.filter(week=week).values("sector","clan_id","clan__title").annotate(
        score=Sum("points")).order_by("-score","clan_id")
    for row in scores:
        nodes[row["sector"]]["ranks"].append(dict(id=row["clan_id"],title=row["clan__title"],score=row["score"]))
    war = campaign(user,clan,week,stamp,nodes,nav,e,order)
    if body is not None:
        save(orbit)
    return Response(dict(**nav, war=war, now=stamp, reset=week+WEEK, clan=clan, capacity=capacity,
        nodes=nodes, edges=EDGES, stock=free(e), revision=e["revision"],
        xp=earned.aggregate(total=Sum("xp_earned"))["total"] or 0),headers={"Cache-Control":"private, no-store"})


class StarMap(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        return chart(request.user)

    def post(self, request):
        return chart(request.user, request.data)
