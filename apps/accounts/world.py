from datetime import timedelta
from django.db import transaction
from django.db.models import Sum, Count
from django.utils import timezone
from rest_framework import serializers
from rest_framework.generics import GenericAPIView
from rest_framework.permissions import IsAuthenticated
from rest_framework.exceptions import ValidationError
from apps.tasks.models import WorldLog, QuizQuestion, QuizAttempt
from .conversations import private


class Move(serializers.Serializer):
    action = serializers.ChoiceField(choices=["seal", "play", "shift", "fly", "leave"])
    text = serializers.CharField(max_length=600, required=False)
    days = serializers.IntegerField(min_value=1, max_value=365, required=False)
    question = serializers.IntegerField(min_value=1, max_value=2**53-1, required=False)
    choice = serializers.IntegerField(min_value=0, max_value=3, required=False)
    job = serializers.ChoiceField(choices=["dev","design","data"],required=False)
    answers = serializers.ListField(child=serializers.IntegerField(min_value=0,max_value=2),min_length=3,max_length=3,required=False)
    x = serializers.IntegerField(min_value=-400,max_value=400,required=False)
    z = serializers.IntegerField(min_value=-400,max_value=400,required=False)

    def validate(self,d):
        fields=dict(seal="text days",play="question choice",shift="job answers",fly="x z",leave="")
        if not all(k in d for k in fields[d["action"]].split()):
            raise ValidationError("Заполни все поля.")
        return d


def totals():
    return WorldLog.objects.filter(energy__gt=0).aggregate(energy=Sum("energy"),pilots=Count("pk"))


def fleet(user):
    rows=WorldLog.objects.filter(seen__gt=timezone.now()-timedelta(seconds=25)).exclude(user=user)
    return list(rows.order_by("-seen").values("pilot","x","z")[:40])


def history(user):
    months, districts, latest, missed = {}, {}, {}, set()
    attempts=QuizAttempt.objects.filter(user=user).order_by("created_at","pk").values_list(
        "created_at","category__name","feedback","xp_earned")
    for date, subject, feedback, xp in attempts.iterator():
        key=timezone.localtime(date).strftime("%Y-%m")
        m=months.setdefault(key,dict(month=key,total=0,right=0,xp=0,subjects={}))
        m["xp"]+=xp
        for item in feedback:
            if not isinstance(item,dict) or "is_correct" not in item:
                continue
            ok=bool(item["is_correct"])
            m["total"]+=1
            m["right"]+=int(ok)
            m["subjects"][subject]=m["subjects"].get(subject,0)+int(ok)
            districts[subject]=districts.get(subject,0)+int(ok)
            pk=item.get("question_id")
            if isinstance(pk,int) and pk>0:
                latest[pk]=(ok,date.timestamp())
                if not ok:
                    missed.add(pk)
    return list(months.values()),districts,latest,missed


class WorldView(GenericAPIView):
    permission_classes=[IsAuthenticated]
    serializer_class=Move

    def get(self,request):
        return self.world(request.user,WorldLog.objects.filter(user=request.user).first() or WorldLog(user=request.user),{})

    @transaction.atomic
    def post(self,request):
        form=Move(data=request.data)
        form.is_valid(raise_exception=True)
        d=form.validated_data
        log,_=WorldLog.objects.select_for_update().get_or_create(user=request.user)
        if d["action"] in ("fly","leave"):
            log.seen=None if d["action"]=="leave" else timezone.now()
            log.x,log.z=d.get("x",0),d.get("z",0)
            log.save(update_fields=["seen","x","z"])
            return private({"fleet":fleet(request.user),"station":totals()})
        return self.world(request.user,log,d)

    def world(self,user,log,d):
        months,city,latest,missed=history(user)
        state=log.data
        now=timezone.now()
        action=d.get("action")
        response={}
        fixed=state.get("fixed",{})
        def needs(pk):
            return not latest[pk][0] and latest[pk][1]>fixed.get(str(pk),0)
        if action=="seal":
            boxes=state.setdefault("boxes",[])
            if len(boxes)>=50:
                raise ValidationError("Достигнут предел в 50 капсул.")
            boxes.append(dict(text=d["text"],opens=(now+timedelta(days=d["days"])).isoformat()))
        if action=="play":
            pk=d["question"]
            q=QuizQuestion.objects.filter(pk=pk,is_published=True).first()
            if not q or pk not in latest:
                raise ValidationError("Вопрос недоступен.")
            correct=q.correct_index==d["choice"]
            if correct and needs(pk):
                fixed[str(pk)]=now.timestamp()
                state["fixed"]=fixed
            response.update(correct=correct,explanation=q.explanation)
        if action=="shift":
            key={"dev":[1,0,2],"design":[2,1,0],"data":[0,2,1]}[d["job"]]
            matches=[a==b for a,b in zip(d["answers"],key)]
            jobs=state.setdefault("jobs",{})
            jobs[d["job"]]=max(jobs.get(d["job"],0),sum(matches))
            response["matches"]=matches
        if action:
            log.energy=len(fixed)+sum(state.get("jobs",{}).values())
            log.save(update_fields=["energy","data"])
        available=QuizQuestion.objects.filter(pk__in=list(latest),is_published=True).in_bulk()
        pending=sorted((pk for pk in available if needs(pk)),key=lambda pk:latest[pk][1],reverse=True)
        sample=sorted(available,key=lambda pk:latest[pk][1],reverse=True)[:20]
        ids=list(dict.fromkeys(pending[:12]+sample))
        questions=[dict(id=pk,prompt=q.prompt,options=[q.option_a,q.option_b,q.option_c,q.option_d],
                        previous=latest[pk][0],repair=needs(pk)) for pk in ids for q in [available[pk]]]
        boxes=[b if b["opens"]<=now.isoformat() else {"opens":b["opens"]} for b in state.get("boxes",[])]
        station=totals()
        return private(dict(months=months,city=city,questions=questions,pending=len(pending),
            damaged=len(missed.intersection(available)),boxes=boxes,jobs=state.get("jobs",{}),
            station=station,energy=log.energy,fleet=fleet(user),**response))
