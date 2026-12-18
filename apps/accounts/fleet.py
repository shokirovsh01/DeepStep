"""Server-owned flight plans. All mutations run in the economy transaction."""
from rest_framework.exceptions import ValidationError

HULLS = {
    "scout": dict(cost={"alloy":1}, capacity=4, speed=1),
    "atlas": dict(cost={"alloy":3,"core":1}, capacity=16, speed=1),
    "comet": dict(cost={"alloy":4,"core":2}, capacity=8, speed=2),
}
# destination, required engine, export, import, base seconds
ROUTES = [
    ("Лира",1,"ore","ice",15), ("Кассия",1,"ice","gem",30),
    ("Вега",2,"gem","alloy",45), ("Эридан",2,"ore","fuel",65),
    ("Селена",3,"ice","alloy",85), ("Зенит",4,"alloy","core",120),
]


def charter(e, now):
    f=e.setdefault("fleet",dict(ships={},known=[],log=[]))
    chart=[]
    for i,(name,level,goods,reward,seconds) in enumerate(ROUTES):
        known=i in f["known"]
        chart.append(dict(name=name if known else f"Сектор {i+1:02}", level=level,
                          goods=goods if known else None, reward=reward if known else None,
                          seconds=seconds, known=known))
    return dict(**f,chart=chart,hulls=HULLS,now=now)


def require(ok):
    if not ok:
        raise ValidationError({"detail":"Проверь корабль, уровень двигателя и доступность маршрута."})


def operate(e,body,now,spend):
    charter(e,now)
    f=e["fleet"]
    ships=f["ships"]
    model=body.get("model")
    op=body["op"]
    require(isinstance(model,str) and model in HULLS)
    hull=HULLS[model]
    if op=="build":
        require(model not in ships)
        spend(e,hull["cost"])
        ships[model]=dict(engine=1,trip=None)
        return
    require(model in ships)
    ship=ships[model]
    trip=ship["trip"]
    if op=="dock":
        require(trip and trip["end"]<=now)
        if not trip["cargo"]:
            f["known"].append(trip["sector"])
        e["stock"][trip["reward"]]+=trip["amount"]
        f["log"]=[dict(**trip,model=model)]+f["log"][:20]
        ship["trip"]=None
        return
    require(not trip and ship.get("deployed", 0) <= now)
    level=ship["engine"]
    if op=="engine":
        require(level<4)
        spend(e,{"core":level})
        ship["engine"]+=1
        return
    i=body.get("sector")
    require(type(i) is int and 0<=i<len(ROUTES))
    _,needed,goods,reward,duration=ROUTES[i]
    require(level>=needed)
    cargo=body.get("cargo")
    require(type(cargo) is int and 0<=cargo<=hull["capacity"])
    if cargo:
        require(i in f["known"])
        spend(e,{"fuel":1,goods:cargo})
        amount=cargo
    else:
        require(i not in f["known"] and not any(s["trip"] and s["trip"]["sector"]==i for s in ships.values()))
        spend(e,{"fuel":1})
        reward,amount="gem",2+level
    ship["trip"]=dict(sector=i,start=now,end=now+max(5,duration//(level*hull["speed"])),
                      cargo=cargo,reward=reward,amount=amount)
