import secrets
from django.db import transaction
from django.utils.timezone import now
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from .economy import friends, ledger, free, require, save, spend
from .models import Orbit

# Seconds, harvest size, ore value per fruit
CROPS = {"mint": (12, 2, 1), "berry": (60, 4, 2), "sun": (180, 6, 4)}


def garden(orbit, peers, stamp):
    f = orbit.state.setdefault("garden", dict(beds=[None, None], auto=False,
        bin=dict.fromkeys(CROPS, 0), offers={}, harvested=0))
    f["offers"] = {k:v for k,v in f["offers"].items() if k in peers and v["end"] > stamp}
    return f


def available(f):
    amounts = f["bin"].copy()
    for sale in f["offers"].values():
        amounts[sale["crop"]] -= sale["qty"]
    return amounts


@transaction.atomic
def farm(user, body=None):
    require(body is None or isinstance(body, dict))
    op = body.get("op") if body is not None else None
    room = (body or {}).get("room")
    peers = friends(user.pk, op in ("offer","buy","decline","cancel"))
    ids = [user.pk]
    if op in ("offer","buy","decline","cancel"):
        require(isinstance(room,str) and room in peers, "Выбери друга.")
        if op in ("buy","decline"):
            ids.append(peers[room][0])
    Orbit.objects.get_or_create(user=user)
    locked = {o.user_id:o for o in Orbit.objects.select_for_update().filter(user_id__in=ids).order_by("user_id")}
    orbit = locked[user.pk]
    stamp = int(now().timestamp())
    e = ledger(orbit, peers, stamp)
    f = garden(orbit, peers, stamp)
    beds = f["beds"]
    if body is not None:
        require(type(body.get("revision")) is int and body["revision"] == e["revision"],
                "Склад изменился. Проверь данные и повтори.")
        crop = body.get("crop")
        if op in ("plant","water","harvest"):
            i = body.get("bed")
            require(type(i) is int and 0 <= i < len(beds))
            bed = beds[i]
            if op == "plant":
                require(not bed and isinstance(crop,str) and crop in CROPS)
                beds[i] = dict(crop=crop, start=None)
                bed = beds[i]
            require(bed)
            seconds, size, _ = CROPS[bed["crop"]]
            if op == "water" or (op == "plant" and f["auto"]):
                require(bed["start"] is None)
                spend(e, {"ice":1})
                bed["start"] = stamp
            elif op == "harvest":
                require(bed["start"] is not None and stamp >= bed["start"]+seconds, "Урожай ещё не созрел.")
                f["bin"][bed["crop"]] += size
                f["harvested"] += size
                beds[i] = None
        elif op == "auto":
            f["auto"] = not f["auto"]
        elif op == "expand":
            require(len(beds)<6)
            spend(e, {"ore":5,"gem":1})
            beds.extend([None,None])
        elif op in ("offer","sell"):
            qty = body.get("qty")
            require(isinstance(crop,str) and crop in CROPS and type(qty) is int and 1<=qty<=available(f)[crop])
            if op == "sell":
                f["bin"][crop] -= qty
                e["stock"]["ore"] += qty*CROPS[crop][2]
            else:
                price = body.get("price")
                require(type(price) is int and 1<=price<=9999 and room not in f["offers"])
                f["offers"][room] = dict(id=secrets.token_hex(12),crop=crop,qty=qty,price=price,end=stamp+86400)
        elif op in ("buy","decline","cancel"):
            seller = user.pk if op=="cancel" else peers[room][0]
            require(seller in locked)
            source = locked[seller]
            others = peers if seller==user.pk else friends(seller)
            shop = f if seller==user.pk else garden(source,others,stamp)
            item = shop["offers"].get(room)
            require(item and item["id"]==body.get("id"), "Предложение уже недоступно.")
            del shop["offers"][room]
            if op == "buy":
                account = ledger(source,others,stamp)
                spend(e, {"ore":item["price"]})
                account["stock"]["ore"] += item["price"]
                shop["bin"][item["crop"]] -= item["qty"]
                f["bin"][item["crop"]] += item["qty"]
            if seller!=user.pk:
                save(source)
        else:
            require(False)
        save(orbit)
    incoming = {}
    rooms = {uid:key for key,(uid,_) in peers.items()}
    for uid,offers in Orbit.objects.filter(user_id__in=rooms).values_list("user_id","state__garden__offers"):
        key = rooms[uid]
        sale = (offers or {}).get(key)
        if sale and sale["end"]>stamp:
            incoming[key] = sale
    return Response(dict(**f, available=available(f), crops=CROPS, stock=free(e), now=stamp,
        revision=e["revision"], incoming=incoming, peers={k:v[1] for k,v in peers.items()}),
        headers={"Cache-Control":"private, no-store"})


class Farm(APIView):
    permission_classes = [IsAuthenticated]

    def get(self,request):
        return farm(request.user)

    def post(self,request):
        return farm(request.user,request.data)
