from django.db import transaction
from django.utils import timezone
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework.exceptions import PermissionDenied, ValidationError

from . import economy
from .models import AllianceBase, ClanSeat, Clan, Orbit


MODULES = {
    "lab": {"ore": 12, "ice": 6},
    "dock": {"alloy": 3, "ore": 10},
    "dish": {"gem": 8, "alloy": 2},
}
MISSIONS = {
    "dust": ("lab", {"ice": 3}, {"alloy": 2}, 15),
    "mirror": ("dock", {"fuel": 2}, {"gem": 6, "alloy": 3}, 45),
    "signal": ("dish", {"fuel": 3, "gem": 2}, {"core": 3}, 90),
}


WEEKLY = {
    "supplies": (20, {"fuel": 3}),
    "variety": (2, {"alloy": 2}),
    "research": (1, {"core": 1}),
}


def week_state(state, now):
    monday = now - (now + 3*86400) % (7*86400)
    if state.get("weekly", {}).get("start") != monday:
        state["weekly"] = dict(start=monday, end=monday+7*86400,
                               supplies=0, materials=[], research=0, claimed=[])
    return state["weekly"]


def take(stock, cost):
    economy.require(all(stock[k]>=n for k,n in cost.items()), "Не хватает ресурсов на складе базы.")
    for k,n in cost.items():
        stock[k]-=n


def view(user, body=None):
    now=int(timezone.now().timestamp())
    seat=ClanSeat.objects.filter(user=user).first()
    headers={"Cache-Control":"private, no-store"}
    if not seat:
        if body is not None:
            raise PermissionDenied()
        return Response({"clan":None},headers=headers)
    clans=Clan.objects
    if body is not None:
        clans=clans.select_for_update()
    clan=clans.filter(pk=seat.clan_id).first()
    if not clan or not clan.seats.filter(pk=seat.pk).exists():
        raise PermissionDenied()
    owner=clan.owner_id==user.pk
    voters=set(map(str,clan.seats.filter(user__is_active=True).values_list("pk",flat=True)))
    members=len(voters)
    base,_=AllianceBase.objects.get_or_create(clan=clan)
    s=base.state or dict(stock=dict.fromkeys(economy.GOODS,0),levels=dict.fromkeys(MODULES,0),
                         active=None,discoveries={},log=[])
    week=week_state(s,now)
    votes={v:k for v,k in s.pop("votes",{}).items() if v in voters}
    voter=str(seat.pk)
    costs={k:{g:n*(1+s["levels"][k]) for g,n in recipe.items()} for k,recipe in MODULES.items()}
    orbit,_=Orbit.objects.get_or_create(user=user)
    e=economy.ledger(orbit,economy.friends(user.pk),now)
    if body is not None:
        economy.require(isinstance(body,dict))
        if (body.get("clan")!=clan.pk or type(body.get("revision")) is not int
                or body["revision"]!=base.version):
            raise ValidationError({"detail":"База изменилась. Обнови данные и проверь действие."})
        op=body.get("op")
        key=body.get("key")
        economy.require(isinstance(key,str))
        active=s["active"]
        if op in ("build","start","abort") and not owner:
            raise PermissionDenied()
        qty=1
        if op=="claim_week":
            economy.require(body.get("start")==week["start"] and key in WEEKLY and key not in week["claimed"])
            goal,reward=WEEKLY[key]
            progress=len(week["materials"]) if key=="variety" else week[key]
            economy.require(progress>=goal)
            for resource,n in reward.items():
                s["stock"][resource]+=n
            week["claimed"].append(key)
        elif op=="vote":
            economy.require(key in MODULES and s["levels"][key]<3)
            votes[voter]=key
        elif op=="withdraw":
            economy.require(key==votes.get(voter))
            del votes[voter]
        elif op=="deposit":
            qty=body.get("qty")
            economy.require(key in economy.GOODS and type(qty) is int and 1<=qty<=9999)
            economy.spend(e,{key:qty})
            economy.save(orbit)
            s["stock"][key]+=qty
            week["supplies"]+=qty
            if key not in week["materials"]:
                week["materials"].append(key)
        elif op=="build":
            economy.require(key in MODULES and s["levels"][key]<3)
            take(s["stock"],costs[key])
            s["levels"][key]+=1
            votes.clear()
        elif op=="start":
            economy.require(not active and key in MISSIONS)
            module,cost,reward,seconds=MISSIONS[key]
            level=s["levels"][module]
            economy.require(level>0)
            take(s["stock"],cost)
            s["active"]=dict(key=key,end=now+seconds,crew=[user.pk],need=min(2,members),
                             reward={k:v*level for k,v in reward.items()})
        elif op in ("join","finish","abort"):
            economy.require(active and active["key"]==key)
            if op=="join":
                economy.require(user.pk not in active["crew"])
                active["crew"].append(user.pk)
            elif op=="abort":
                for k,n in MISSIONS[key][1].items():
                    s["stock"][k]+=n
                s["active"]=None
            else:
                economy.require(active["end"]<=now and len(active["crew"])>=active["need"])
                for k,n in active["reward"].items():
                    s["stock"][k]+=n
                week["research"]+=1
                s["discoveries"][key]=s["discoveries"].get(key,0)+1
                s["active"]=None
        else:
            raise ValidationError({"detail":"Неизвестная операция."})
        event=dict(name=user.username,op=op,key=key,qty=qty,at=now)
        s["votes"]=votes
        if op not in ("vote","withdraw"):
            s["log"]=[event]+s["log"][:29]
        if not AllianceBase.objects.filter(pk=base.pk,version=base.version).update(state=s,version=base.version+1):
            raise ValidationError({"detail":"Обнови базу и повтори действие."})
        return Response({"ok":True},headers=headers)
    if s["active"]:
        a=s["active"]
        a["joined"]=user.pk in a["crew"]
        a["crew"]=len(a["crew"])
    poll=dict(mine=votes.get(voter),total=len(votes),
              counts={k:sum(value==k for value in votes.values()) for k in MODULES})
    return Response(dict(**s,goals=WEEKLY,poll=poll,now=now,clan=clan.pk,title=clan.title,owner=owner,members=members,
        personal=economy.free(e),revision=base.version,costs=costs,missions=MISSIONS),headers=headers)


class Alliance(APIView):
    permission_classes=[IsAuthenticated]

    def get(self,request):
        return view(request.user)

    def post(self,request):
        with transaction.atomic():
            view(request.user,request.data)
        return view(request.user)
