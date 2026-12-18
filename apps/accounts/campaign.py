from .models import Campaign, Clan
from .economy import require, spend

DURATION = 300
BONUS = 25


def diplomacy_key(a,b):
    return f"{min(a,b)}-{max(a,b)}"


def winner(b):
    return b["attack"] if b["red"] > b["blue"] else b["defense"]


def campaign(user, clan, week, stamp, nodes, nav, economy, body):
    query = Campaign.objects.select_for_update() if body else Campaign.objects
    record,_ = query.get_or_create(week=week)
    state = record.state or dict(wars={}, deals={}, bonus={}, history=[])
    wars, deals = state["wars"], state["deals"]
    titles = dict(Clan.objects.values_list("pk","title"))
    chief = bool(clan and Clan.objects.filter(pk=clan,owner=user).exists())
    changed = False
    for sector,b in list(wars.items()):
        if b["end"] > stamp:
            continue
        changed = True
        del wars[sector]
        scores = state["bonus"].setdefault(sector,{})
        key = str(winner(b))
        scores[key] = scores.get(key,0) + BONUS
        state["history"].insert(0,dict(sector=int(sector),**b))
        state["history"] = state["history"][:30]
    for i,node in enumerate(nodes):
        for key,extra in state["bonus"].get(str(i),{}).items():
            pk = int(key)
            if pk not in titles:
                continue
            rank = next((r for r in node["ranks"] if r["id"]==pk),None)
            if rank:
                rank["score"] += extra
            else:
                node["ranks"].append(dict(id=pk,title=titles[pk],score=extra))
        ranks=node["ranks"]
        ranks.sort(key=lambda r:-r["score"])
        node["owner"]=ranks[0] if ranks and (len(ranks)==1 or ranks[0]["score"]>ranks[1]["score"]) else None
        node["cooldown"]=max((h["end"]+900 for h in state["history"] if h["sector"]==i),default=0)
    ships=economy.get("fleet",{}).get("ships",{})
    available={k:s["engine"]+1 for k,s in ships.items() if not s["trip"] and s.get("deployed",0)<=stamp}
    if body:
        require(clan and body.get("clan")==clan and body.get("week")==week and body.get("version")==record.version,
                "Состояние кампании изменилось. Обнови карту.")
        op=body["op"]
        changed=True
        if op in ("offerPeace","acceptPeace","cancelPeace"):
            other=body.get("other")
            require(chief and type(other) is int and other in titles and other!=clan)
            pair=diplomacy_key(clan,other)
            require(not any({b["attack"],b["defense"]}=={clan,other} for b in wars.values()),
                    "Дождись окончания боя.")
            if op=="offerPeace":
                require(pair not in deals)
                deals[pair]=clan
            elif op=="acceptPeace":
                require(deals.get(pair)==other)
                deals[pair]=0
            else:
                require(pair in deals and deals[pair]!=0)
                del deals[pair]
        else:
            i=nav["at"]
            key=str(i)
            model=body.get("model")
            require(not nav["trip"] and body.get("sector")==i and isinstance(model,str) and model in available,
                    "Нужен свободный корабль в текущей системе.")
            if op=="attack":
                owner=nodes[i]["owner"]
                require(chief and key not in wars and owner and owner["id"]!=clan and owner["id"]==body.get("target"))
                require(nodes[i]["cooldown"]<=stamp and stamp+DURATION<week+604800,"Система под защитой.")
                pair=diplomacy_key(clan,owner["id"])
                require(deals.get(pair)!=0,"Действует перемирие.")
                deals.pop(pair,None)
                wars[key]=dict(attack=clan,defense=owner["id"],red=0,blue=0,end=stamp+DURATION,crew=[])
            b=wars.get(key)
            require(b and clan in (b["attack"],b["defense"]) and user.pk not in b["crew"])
            spend(economy,{"fuel":1})
            b["crew"].append(user.pk)
            b["red" if clan==b["attack"] else "blue"]+=available[model]
            ships[model]["deployed"]=b["end"]
            available.pop(model)
    if changed:
        require(Campaign.objects.filter(pk=week,version=record.version).update(state=state,version=record.version+1),
                "Обнови карту и повтори действие.")
        record.version+=1

    def public(b):
        return dict(attacker=titles.get(b["attack"],"—"),defender=titles.get(b["defense"],"—"),
                    red=b["red"],blue=b["blue"],end=b["end"],count=len(b["crew"]),
                    join=clan in (b["attack"],b["defense"]) and user.pk not in b["crew"])

    for i,node in enumerate(nodes):
        if str(i) in wars:
            node["battle"]=public(wars[str(i)])
    partners=[]
    if clan:
        for pk,title in titles.items():
            if pk==clan:
                continue
            value=deals.get(diplomacy_key(clan,pk))
            partners.append(dict(id=pk,title=title,status="none" if value is None else
                "peace" if not value else "sent" if value==clan else "received"))
    return dict(chief=chief,version=record.version,week=week,ships=available,partners=partners,
        history=[dict(**public(b),sector=b["sector"],winner=titles.get(winner(b),"—")) for b in state["history"][:6]])
