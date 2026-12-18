from secrets import randbelow
from django.db import transaction
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from .economy import ledger, friends, free, require, save
from .models import Orbit
from django.utils.timezone import now

SITES = [
    ("Обсерватория приливов","Лунная линза","Фазу Луны определяет…",["тень Земли","видимая часть освещённой половины","погода"],1),
    ("Ледяной архив","Тепловой ключ","Какая планета самая горячая?",["Венера","Меркурий","Марс"],0),
    ("Сад навигаторов","Карта туманностей","Что измеряют в световых годах?",["время","скорость","расстояние"],2),
    ("Кузница звёзд","Солнечная печать","Источник энергии Солнца?",["горение угля","термоядерный синтез","приливы"],1),
    ("Храм колец","Ледяная корона","Из чего в основном состоят кольца Сатурна?",["водяной лёд","плазма","жидкая вода"],0),
    ("Башня горизонта","Призма вечности","Как обнаружить экзопланету методом транзита?",["по фазам Луны","по вспышкам на Солнце","по повторяющимся спадам яркости звезды"],2),
]


@transaction.atomic
def explore(user,body=None):
    o,_=Orbit.objects.select_for_update().get_or_create(user=user)
    e=ledger(o,friends(user.pk),int(now().timestamp()))
    sites=o.state.setdefault("excavations",{})
    if body is not None:
        require(isinstance(body,dict) and type(body.get("revision")) is int and body["revision"]==e["revision"],
                "Обнови данные экспедиции.")
        i=body.get("site")
        require(type(i) is int and 0<=i<len(SITES))
        key=str(i)
        action=body.get("op")
        if action=="dig" and key not in sites:
            sites[key]=dict(target=randbelow(16),cells={},found=False,done=False)
        s=sites.get(key)
        require(s and not s["done"])
        if action=="dig":
            n=body.get("cell")
            require(not s["found"] and type(n) is int and 0<=n<16 and str(n) not in s["cells"])
            t=s["target"]
            s["cells"][str(n)]=abs(n//4-t//4)+abs(n%4-t%4)
            s["found"]=t==n
        elif action=="decode":
            require(s["found"] and type(body.get("answer")) is int and body["answer"]==SITES[i][4],
                    "Неверный шифр. Загляни в справочник и попробуй снова.")
            s["done"]=True
            e["stock"]["gem"]+=2
            if sum(v["done"] for v in sites.values())==len(SITES):
                e["stock"]["core"]+=1
        else:
            require(False)
        save(o)
    rows=[]
    for i,(title,relic,q,answers,_) in enumerate(SITES):
        s=sites.get(str(i),{})
        rows.append(dict(title=title,relic=relic if s.get("found") else None,question=q,answers=answers,
                         cells=s.get("cells",{}),done=s.get("done",False)))
    return Response(dict(sites=rows,revision=e["revision"],stock=free(e)),headers={"Cache-Control":"private, no-store"})


class Archaeology(APIView):
    permission_classes=[IsAuthenticated]

    def get(self,request):
        return explore(request.user)

    def post(self,request):
        return explore(request.user,request.data)
