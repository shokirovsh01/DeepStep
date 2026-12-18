from datetime import timedelta
from random import randint, sample, shuffle

from django.db.models import Q
from django.shortcuts import get_object_or_404
from django.utils import timezone
from drf_spectacular.utils import extend_schema
from rest_framework import serializers
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.generics import GenericAPIView
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from .models import ArenaMatch, SkillCategory

WORDS = {
    "ru": "орбита луч старт ракета космос свет планета небо поток звезда берег полёт комета трасса гонка ветер путь облако скорость горизонт рассвет луна ритм север",
    "en": "orbit star sky moon light sail rocket planet comet path breeze race night engine pilot galaxy sunrise cloud speed solar flight space crystal wind",
    "tg": "осмон моҳ ситора замин офтоб нур роҳ суръат кайҳон парвоз абр шамол баҳор шаб рӯз равшан киштӣ сафар шаҳр кӯҳ дарё об вақт дӯст",
}
LIMIT = 120000


class Setup(serializers.Serializer):
    length = serializers.ChoiceField(choices=["short","normal"],default="normal")
    mode = serializers.ChoiceField(choices=["race","math","pair","subject"])
    pace = serializers.ChoiceField(choices=[0,100,180,280],default=0)
    lang = serializers.RegexField(r"^(ru|en|tg)$",default="ru")
    category = serializers.SlugField(required=False)


class Play(serializers.Serializer):
    action = serializers.ChoiceField(choices=["join","play"])
    index = serializers.IntegerField(min_value=0,required=False)
    value = serializers.CharField(max_length=250,trim_whitespace=False,required=False)


def questions(d):
    mode = d["mode"]
    if mode=="race":
        return " ".join(sample(WORDS[d["lang"]].split(),16)),d["lang"]
    if mode=="subject":
        category=get_object_or_404(SkillCategory,slug=d.get("category",""))
        rows=category.quiz_questions.filter(is_published=True).order_by("?")[:8]
        items=[[q.prompt,[q.option_a,q.option_b,q.option_c,q.option_d],q.correct_index] for q in rows]
        if not items:
            raise ValidationError("Нет опубликованных вопросов.")
        return items,category.name
    items=[]
    for i in range(10):
        a,b=randint(2,18),randint(2,15)
        if mode=="pair":
            step=randint(2,9)
            seq=[a+k*step for k in range(5)]
            missing=randint(1,4)
            answer=seq[missing]
            seq[missing]="?"
            prompt="  ·  ".join(map(str,seq))
        else:
            prompt,answer=[(f"{a} + {b}",a+b),(f"{a+b} − {a}",b),(f"{a} × {b}",a*b)][i%3]
        choices=[answer,answer+1,answer-1,answer+randint(2,6)]
        shuffle(choices)
        items.append([prompt,choices,choices.index(answer)])
    return items,""


def state(m,user,now):
    role=0 if m.host_id==user.pk else 1 if m.guest_id==user.pk else -1
    ms=int((now-m.start).total_seconds()*1000) if m.start else -1
    total=len(m.content)
    score=[0,0]
    count=[0,0]
    at=[None,None]
    events=list(m.events)
    for t,side,points in events:
        score[side]=points
        count[side]+=1
        at[side]=t
    if m.pace and ms>=0:
        finish=min(ms,LIMIT,at[0] if score[0]==total else LIMIT)
        score[1]=min(total,finish*m.pace//60000)
        if score[1]==total:
            at[1]=(total*60000+m.pace-1)//m.pace
    pair=m.mode=="pair"
    race=m.mode=="race"
    done=ms>=LIMIT or (total in score if race else sum(count)==total if pair else min(count)==total)
    result=None
    length=min(max(ms,0),LIMIT)
    if done:
        if race and total in score:
            length=min(at[i] for i in range(2) if score[i]==total)
            result=next(i for i in range(2) if score[i]==total and at[i]==length)
            if score[0]==score[1] and at[0]==at[1]:
                result=-1
        else:
            result=-1 if score[0]==score[1] else int(score[1]>score[0])
            if (sum(count)==total if pair else min(count)==total):
                length=events[-1][0]
        if pair:
            result=2
    data=dict(id=m.pk,mode=m.mode,topic=m.topic,pace=m.pace,role=role,total=total,
              names=[m.host.username,"Nova" if m.pace else m.guest.username if m.guest_id else None],
              phase="done" if done else "waiting" if not m.start else "countdown" if ms<0 else "live",
              score=score,count=count,ms=length if done else ms,limit=LIMIT,result=result,version=m.version)
    if done:
        data["events"]=events
    elif role>=0 and ms>=0:
        index=sum(count) if pair else count[role]
        if race:
            data["text"]=m.content
        elif index<total and (not pair or index%2==role):
            data["question"],data["options"]=m.content[index][:2]
            data["index"]=index
    return data


def response(data):
    return Response(data,headers={"Cache-Control":"no-store"})


class ArenaList(GenericAPIView):
    serializer_class=Setup
    permission_classes=[IsAuthenticated]

    @extend_schema(operation_id="arena_history",responses={200:{"type":"object"}})
    def get(self,request):
        u=request.user
        rooms=ArenaMatch.objects.filter(Q(host=u)|Q(guest=u)).select_related("host","guest").order_by("-created")[:20]
        topics=SkillCategory.objects.filter(quiz_questions__is_published=True).distinct().order_by("name")
        now=timezone.now()
        return response(dict(rooms=[state(m,u,now) for m in rooms],topics=list(topics.values("name","slug"))))

    @extend_schema(operation_id="arena_new",responses={200:{"type":"object"}})
    def post(self,request):
        form=Setup(data=request.data)
        form.is_valid(raise_exception=True)
        d=form.validated_data
        content,topic=questions(d)
        if d["length"]=="short":
            content=" ".join(content.split()[:8]) if d["mode"]=="race" else content[:4]
        pace=d["pace"] if d["mode"]=="race" else 0
        m=ArenaMatch.objects.create(host=request.user,mode=d["mode"],content=content,topic=topic,
            pace=pace,start=timezone.now()+timedelta(seconds=3) if pace else None)
        return response(state(m,request.user,timezone.now()))


class ArenaRoom(GenericAPIView):
    serializer_class=Play
    permission_classes=[IsAuthenticated]

    @extend_schema(responses={200:{"type":"object"}})
    def get(self,request,pk):
        m=get_object_or_404(ArenaMatch.objects.select_related("host","guest"),pk=pk)
        return response(state(m,request.user,timezone.now()))

    @extend_schema(responses={200:{"type":"object"}})
    def post(self,request,pk):
        form=Play(data=request.data)
        form.is_valid(raise_exception=True)
        d=form.validated_data
        for _ in range(5):
            m=get_object_or_404(ArenaMatch.objects.select_related("host","guest"),pk=pk)
            now=timezone.now()
            info=state(m,request.user,now)
            side=info["role"]
            if d["action"]=="join":
                if side!=-1 or m.start:
                    return response(info)
                changes=dict(guest=request.user,start=now+timedelta(seconds=3))
            else:
                if side<0:
                    raise PermissionDenied()
                if info["phase"]!="live":
                    return response(info)
                points=info["score"][side]
                value=d.get("value","")
                if m.mode=="race":
                    if len(value)<=points or not m.content.startswith(value):
                        return response(info)
                    points=len(value)
                else:
                    if "index" not in info or d.get("index")!=info["index"] or value not in ("0","1","2","3"):
                        return response(info)
                    points+=int(int(value)==m.content[info["index"]][2])
                changes=dict(events=m.events+[[info["ms"],side,points]])
            if ArenaMatch.objects.filter(pk=pk,version=m.version).update(version=m.version+1,**changes):
                return self.get(request,pk)
        raise ValidationError("Повтори действие.")
