import secrets
from django.db import transaction
from django.db.models import Q
from django.utils import timezone
from rest_framework.response import Response
from rest_framework.exceptions import ValidationError
from . import fleet
from .models import Friendship, Orbit

RAW = {"ore": 6, "ice": 4, "gem": 2}
RECIPES = {"alloy": {"ore": 4, "ice": 1}, "fuel": {"ice": 3, "gem": 1},
           "core": {"alloy": 1, "fuel": 1, "gem": 1}}
GOODS = [*RAW, *RECIPES]
BIOMES = {"isles":"ice", "ice":"ice", "sand":"ore", "lava":"gem"}


def require(condition, msg="Проверь параметры операции."):
    if not condition:
        raise ValidationError({"detail":msg})


def friends(uid, lock=False):
    pairs = Friendship.objects.filter(Q(low_id=uid)|Q(high_id=uid), status="accepted",
                                      low__is_active=True, high__is_active=True)
    if lock:
        pairs = pairs.select_for_update(of=("self",)).order_by("pk")
    return {str(pk):(hi,hn) if uid==lo else (lo,ln)
            for pk,lo,ln,hi,hn in pairs.values_list("pk","low_id","low__username","high_id","high__username")}


def ledger(orbit, peers, now):
    e = orbit.state.setdefault("economy",dict(stock=dict.fromkeys(GOODS,0), level=1,
        offers={}, history=[], tick=now-300, revision=0))
    e["offers"] = {k:v for k,v in e["offers"].items() if k in peers and v["until"]>now}
    return e


def free(e):
    stock = e["stock"].copy()
    for offer in e["offers"].values():
        stock[offer["give"]] -= offer["qty"]
    return stock


def mining(orbit,e,now):
    bonus = BIOMES.get(orbit.state.get("design",{}).get("terrain"))
    rates = {k:v*e["level"]+(k==bonus) for k,v in RAW.items()}
    elapsed = max(0,now-e["tick"])
    ready = {k:v*min(480,elapsed//60) for k,v in rates.items()}
    return dict(rates=rates,ready=ready,seconds=60-elapsed%60,bonus=bonus)


def snapshot(user):
    now = int(timezone.now().timestamp())
    peers = friends(user.pk)
    o,_ = Orbit.objects.get_or_create(user=user)
    e = ledger(o,peers,now)
    incoming = {}
    rooms = {uid:k for k,(uid,_) in peers.items()}
    for uid,offers in Orbit.objects.filter(user_id__in=rooms).values_list("user_id","state__economy__offers"):
        k = rooms[uid]
        offer = (offers or {}).get(k)
        if offer and offer["until"]>now:
            incoming[k]=offer
    return Response(dict(**{**e, 'fleet':fleet.charter(e,now)}, **mining(o,e,now), free=free(e), recipes=RECIPES, incoming=incoming,
                         peers={k:v[1] for k,v in peers.items()}),headers={"Cache-Control":"private, no-store"})


def spend(e,cost):
    available=free(e)
    require(all(available[k]>=n for k,n in cost.items()),"Не хватает свободных ресурсов.")
    for k,n in cost.items():
        e["stock"][k]-=n


def save(o):
    o.state["economy"]["revision"]+=1
    if not Orbit.objects.filter(pk=o.pk,version=o.version).update(state=o.state,version=o.version+1):
        raise ValidationError({"detail":"Запасы изменились. Обнови данные."})


@transaction.atomic
def transact(user,body):
    uid=user.pk
    op=body.get("op")
    room=body.get("room")
    trade=op in ("offer","cancel","accept","decline")
    peers=friends(uid,trade)
    ids=[uid]
    if trade:
        require(isinstance(room,str) and room in peers,"Обмен доступен только друзьям.")
        other,name=peers[room]
        if op in ("accept","decline"):
            ids.append(other)
    Orbit.objects.get_or_create(user=user)
    orbits={o.user_id:o for o in Orbit.objects.select_for_update().filter(user_id__in=ids).order_by("user_id")}
    now=int(timezone.now().timestamp())
    o=orbits[uid]
    e=ledger(o,peers,now)
    require(type(body.get("revision")) is int and body["revision"]==e["revision"],"Запасы изменились. Обнови данные.")
    if op in ("build","engine","launch","dock"):
        fleet.operate(e,body,now,spend)
    elif op=="mine":
        amounts=mining(o,e,now)["ready"]
        require(any(amounts.values()),"Следующая партия ещё добывается.")
        for k,n in amounts.items():
            e["stock"][k]+=n
        e["tick"]=now-(now-e["tick"])%60
    elif op=="craft":
        product=body.get("product")
        count=body.get("count")
        require(isinstance(product,str) and product in RECIPES and type(count) is int and 1<=count<=99)
        spend(e,{k:v*count for k,v in RECIPES[product].items()})
        e["stock"][product]+=count
    elif op=="upgrade":
        require(e["level"]<5)
        spend(e,{"core":e["level"]*2})
        for k,n in mining(o,e,now)["ready"].items():
            e["stock"][k]+=n
        e["tick"]=now
        e["level"]+=1
    elif op=="offer":
        give,want=body.get("give"),body.get("want")
        qty,price=body.get("qty"),body.get("price")
        require(give in GOODS and want in GOODS and give!=want and all(type(n) is int and 1<=n<=9999 for n in (qty,price)))
        require(room not in e["offers"],"Сначала отмени прежнее предложение.")
        require(free(e)[give]>=qty,"Не хватает свободных ресурсов.")
        e["offers"][room]=dict(id=secrets.token_hex(12),give=give,want=want,qty=qty,price=price,until=now+86400)
    elif op in ("cancel","accept","decline"):
        seller=uid if op=="cancel" else other
        require(seller in orbits)
        source=orbits[seller]
        sale=e if seller==uid else ledger(source,friends(seller),now)
        item=sale["offers"].get(room)
        require(item and item["id"]==body.get("id"),"Предложение уже недоступно.")
        del sale["offers"][room]
        if op=="accept":
            give,want,qty,price=[item[k] for k in ("give","want","qty","price")]
            spend(e,{want:price})
            spend(sale,{give:qty})
            e["stock"][give]+=qty
            sale["stock"][want]+=price
        for account,peer,sent in [(e,name,seller==uid)]+([(sale,user.username,True)] if seller!=uid else []):
            account["history"]=[dict(**item,peer=peer,sent=sent,at=now,result=op)]+account["history"][:19]
        if seller!=uid:
            save(source)
    else:
        raise ValidationError({"detail":"Неизвестная операция."})
    save(o)
