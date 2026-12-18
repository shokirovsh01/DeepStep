import secrets
from datetime import timedelta

from django.db import transaction
from django.shortcuts import get_object_or_404
from django.utils.timezone import now
from rest_framework import serializers
from rest_framework.generics import GenericAPIView
from rest_framework.permissions import IsAuthenticated

from .conversations import direct_rooms, private
from .models import Orbit, Voyage
from .notification_events import notify
from .orbit import write_inventory
from .pair_socket import changed

ROUTES = [("Ледяной маяк",8),("Пояс Ориона",12),("Сердце пульсара",18)]


class Command(serializers.Serializer):
    room = serializers.IntegerField(min_value=1,max_value=2**63-1)
    version = serializers.IntegerField(min_value=0)
    action = serializers.ChoiceField(choices=["invite","accept","cancel","answer"])
    route = serializers.IntegerField(min_value=0,max_value=2,required=False)
    answer = serializers.IntegerField(min_value=0,max_value=9999,required=False)


def generate(s):
    s["ready"]=[]
    s["seed"]=[secrets.randbelow(10000) for _ in range(5)]


def puzzle(s, uid):
    a,b,c,d,e=s["seed"]
    level=s["route"]
    stage=s["stage"]
    if (uid==s["captain"]) == (stage%2==0):
        x,y=a%5,b%5
        dx,dy=c%5-2,d%5-2
        if not dx and not dy:
            dx=1
        moves=[(dx,dy)]
        if level:
            moves.append((e%3-1,1 if e%2 else -1))
        if level==2:
            moves.append((1,-1))
        target=(x+sum(i for i,j in moves))%5+5*((y+sum(j for i,j in moves))%5)
        return dict(role="pilot",origin=x+5*y,moves=moves),target
    n=2+a%(4+level*4)
    m=2+b%(4+level*3)
    offset=1+c%8
    if stage==0:
        task=f"Каждый из {n} двигателей требует {m} ед. энергии. Добавь резерв {offset}."
        answer=n*m+offset
    elif stage==1:
        task=f"На частоте {n*m+offset} обнаружена помеха {offset}. Вычти её и раздели результат на {m} каналов."
        answer=n
    else:
        start=d%8+1
        task=f"Восстанови следующее число сигнала: {start}, {start+n}, {start+2*n}, {start+3*n}, …"
        answer=start+4*n
    return dict(role="engineer",task=task),answer


def award(room,route):
    paid={}
    for uid in (room.low_id,room.high_id):
        orbit,_=Orbit.objects.select_for_update().get_or_create(user_id=uid)
        routes=orbit.state.setdefault("voyages",[])
        paid[str(uid)]=0
        if route not in routes:
            routes.append(route)
            paid[str(uid)]=ROUTES[route][1]
            orbit.state["credits"]=orbit.state.get("credits",0)+ROUTES[route][1]
            write_inventory(orbit,orbit.state)
    return paid


def snapshot(v,user):
    s=v.state
    visible={k:value for k,value in s.items() if k!="seed"}
    if s.get("status")=="active" and user.pk not in s["ready"]:
        visible["puzzle"]=puzzle(s,user.pk)[0]
    return private(dict(state=visible,version=v.version,history=v.history,me=user.pk))


class Voyages(GenericAPIView):
    permission_classes=[IsAuthenticated]
    serializer_class=Command

    def get(self,request):
        rooms=direct_rooms(request.user)
        if "room" in request.query_params:
            pk=Command().fields["room"].run_validation(request.query_params["room"])
            room=get_object_or_404(rooms,pk=pk)
            return snapshot(Voyage.objects.filter(room=room).first() or Voyage(room=room),request.user)
        current={v.room_id:v.state for v in Voyage.objects.filter(room__in=rooms)}
        state=Orbit.objects.filter(user=request.user).values_list("state",flat=True).first() or {}
        crew=[]
        for r in rooms:
            s=current.get(r.pk,{})
            crew.append(dict(room=r.pk,name=(r.high if r.low_id==request.user.pk else r.low).username,
                             status=s.get("status"),incoming=s.get("captain")!=request.user.pk))
        return private(dict(crew=crew,routes=ROUTES,earned=state.get("voyages",[])))

    @transaction.atomic
    def post(self,request):
        form=self.get_serializer(data=request.data)
        form.is_valid(raise_exception=True)
        d=form.validated_data
        room=get_object_or_404(direct_rooms(request.user).select_for_update(),pk=d["room"])
        v,_=Voyage.objects.select_for_update().get_or_create(room=room)
        s=v.state
        uid=request.user.pk
        other=room.high_id if uid==room.low_id else room.low_id
        a=d["action"]
        status=s.get("status")
        simultaneous=(a=="answer" and status=="active" and s["ready"]==[other]
                      and s.get("ready_version")==d["version"]==v.version-1)
        if v.version!=d["version"] and not simultaneous:
            return private({"detail":"Экипаж обновил маршрут. Проверь текущую задачу."},409)
        message=None
        if a=="invite" and status not in ("active","pending") and "route" in d:
            if v.version and status=="cancelled" and v.updated>now()-timedelta(seconds=30):
                return private({"detail":"Подожди 30 секунд после отмены."},429)
            s=dict(captain=uid,route=d["route"],status="pending",stage=0,shield=3,ready=[])
            message="Приглашение в экспедицию"
        elif a=="accept" and status=="pending" and uid!=s["captain"]:
            s["status"]="active"
            generate(s)
            message="Экипаж готов"
        elif a=="cancel" and status in ("pending","active"):
            s["status"]="cancelled"
            message="Экспедиция отменена"
        elif a=="answer" and status=="active" and uid not in s["ready"] and "answer" in d:
            question,target=puzzle(s,uid)
            if question["role"]=="pilot" and d["answer"]>24:
                return private({"detail":"Выбери сектор на карте."},400)
            if d["answer"]!=target:
                s["shield"]-=1
                if not s["shield"]:
                    s["status"]="failed"
                    message="Щит разряжен"
            else:
                s["ready_version"]=v.version
                s["ready"].append(uid)
                if len(s["ready"])==2:
                    s["stage"]+=1
                    if s["stage"]==3:
                        s["status"]="won"
                        s["paid"]=award(room,s["route"])
                        message="Экспедиция завершена"
                    else:
                        generate(s)
            if s["status"] in ("failed","won"):
                v.history=[dict(at=now().isoformat(),status=s["status"],route=s["route"],shield=s["shield"],
                                stage=s["stage"],paid=s.get("paid",{}))]+v.history[:11]
        else:
            return private({"detail":"Это действие сейчас недоступно."},400)
        if not Voyage.objects.filter(pk=v.pk,version=v.version).update(state=s,version=v.version+1,
                                                                        history=v.history,updated=now()):
            transaction.set_rollback(True)
            return private({"detail":"Обнови маршрут."},409)
        v.state=s
        v.version+=1
        if message:
            notify([other],message,request.user.username+" · "+ROUTES[s["route"]][0],
                   "/expeditions?room="+str(room.pk),"voyage")
        transaction.on_commit(lambda:changed(room.pk),robust=True)
        return snapshot(v,request.user)
