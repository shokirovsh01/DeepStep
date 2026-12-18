from django.core import signing
from django.db import transaction
from django.db.models import Q, F
from django.shortcuts import get_object_or_404
from django.utils import timezone
from drf_spectacular.utils import extend_schema
from rest_framework import serializers
from rest_framework.generics import GenericAPIView
from rest_framework.permissions import IsAuthenticated
from rest_framework.exceptions import PermissionDenied, ValidationError
from apps.tasks.models import StudyGroup, ClassDesk, ClassTask, ClassAnswer, FamilyAccess
from .models import User
from .notification_events import notify
from .school_events import extras, cup_action
from .conversations import private


from drf_spectacular.utils import extend_schema_serializer


@extend_schema_serializer(component_name="SchoolCommand")
class Command(serializers.Serializer):
    action = serializers.ChoiceField(choices=["award","withdraw","cup","joincup","closecup","compete","schedule","checkin","center","start","end","task","submit","review","invite","accept","revoke"])
    code = serializers.UUIDField(required=False)
    solutions = serializers.ListField(child=serializers.CharField(max_length=200),max_length=20,required=False)
    assigned = serializers.CharField(max_length=150,required=False,allow_blank=True)
    whole_center = serializers.BooleanField(required=False)
    brand_color = serializers.ChoiceField(choices=["sky","mint","gold"],required=False)
    motto = serializers.CharField(max_length=100,required=False,allow_blank=True)
    emblem = serializers.ChoiceField(choices=["✦","☀","☾","♜"],required=False)
    accent = serializers.ChoiceField(choices=["sky","mint","gold"],required=False)
    bells = serializers.ListField(child=serializers.RegexField(r"^(?:[01]\d|2[0-3]):[0-5]\d$"),max_length=16,required=False)
    ticket = serializers.CharField(max_length=512,required=False)
    group = serializers.UUIDField(required=False)
    title = serializers.CharField(max_length=120,required=False)
    text = serializers.CharField(max_length=5000,required=False)
    username = serializers.CharField(max_length=150,required=False)
    id = serializers.IntegerField(min_value=1,max_value=2**63-1,required=False)
    revision = serializers.IntegerField(min_value=1,required=False)
    mark = serializers.IntegerField(min_value=1,max_value=5,required=False)
    feedback = serializers.CharField(max_length=1200,allow_blank=True,required=False)

    def validate(self,d):
        if d["action"]=="schedule" and "bells" in d:
            times=d["bells"]
            if len(times)%2 or times!=sorted(set(times)):
                raise ValidationError("Проверь порядок звонков.")
        required = dict(award="group title username",withdraw="group code",cup="group title text",
                        joincup="group code",closecup="group code",compete="group code solutions",schedule="group bells accent",checkin="group ticket",center="group title",start="group title",end="group",task="group title text",
                        submit="group id text",review="group id revision mark",invite="group username",
                        accept="id",revoke="id")
        if not all(k in d for k in required[d["action"]].split()):
            raise ValidationError("Заполни обязательные поля.")
        if d["action"]=="task" and len(d["text"])>2000 or d["action"]=="center" and len(d["title"])>100:
            raise ValidationError("Слишком длинный текст.")
        return d


def snapshot(user,pk=None):
    groups = StudyGroup.objects.filter(Q(owner=user)|Q(members=user)).distinct().order_by("title","pk")
    data = {"groups":[dict(id=g.pk,title=g.title,teacher=g.owner_id==user.pk,
                           center=getattr(getattr(g,"classdesk",None),"center",""),
                           lesson=getattr(getattr(g,"classdesk",None),"lesson",""))
                      for g in groups.select_related("classdesk")]}
    access = FamilyAccess.objects.filter(guardian=user,group__members=F("learner")).select_related("group","learner")
    data["family"] = []
    for link in access:
        grades = []
        if link.approved:
            grades = list(ClassAnswer.objects.filter(task__group=link.group,learner=link.learner,
                          mark__isnull=False).order_by("-task_id").values("task__title","mark","feedback"))
        data["family"].append(dict(id=link.pk,title=link.group.title,child=link.learner.username,
                                   approved=link.approved,grades=grades))
    if pk:
        group = get_object_or_404(groups,pk=pk)
        teacher = group.owner_id==user.pk
        learners = group.members.exclude(pk=group.owner_id)
        answers = ClassAnswer.objects.filter(task__group=group,learner__in=learners)
        if not teacher:
            answers = answers.filter(learner=user)
        desk=getattr(group,"classdesk",None)
        config=desk.settings_school if desk else {}
        data.update(bells=config.get("bells",[]),accent=config.get("accent","sky"))
        if teacher:
            data["roll"]=config.get("roll",[])
        if desk and desk.started and desk.lesson and config.get('roll') and config['roll'][0]['time']==desk.started.isoformat():
            if teacher:
                data["ticket"]=signing.dumps([str(group.pk),desk.started.isoformat()],salt="school.roll")
            else:
                data["present"]=str(user.pk) in config.get("roll",[{}])[0].get("people",{}) if config.get("roll") else False
        extras(data,group,user,teacher,config)
        tasks=ClassTask.objects.filter(group=group)
        if not teacher:
            tasks=tasks.filter(Q(assigned=None)|Q(assigned=user))
        data.update(tasks=list(tasks.order_by("-id").values("id","title","instructions","created","assigned__username")),
                    members=list(learners.values_list("username",flat=True)) if teacher else [],
                    answers=list(answers.values("id","task_id","learner__username","text","revision","mark","feedback")),
                    guardians=list(FamilyAccess.objects.filter(group=group,learner=user)
                                   .values("id","guardian__username","approved")))
        data["selected"]=group.pk
    return private(data)


class SchoolView(GenericAPIView):
    serializer_class = Command
    permission_classes = [IsAuthenticated]

    @extend_schema(responses={200:{"type":"object"}})
    def get(self,request,pk=None):
        return snapshot(request.user,pk)

    @extend_schema(responses={200:{"type":"object"}})
    @transaction.atomic
    def post(self,request,pk=None):
        form = Command(data=request.data)
        form.is_valid(raise_exception=True)
        d = form.validated_data
        action,user = d["action"],request.user
        if action in ("accept","revoke"):
            links = FamilyAccess.objects.select_for_update().filter(Q(guardian=user)|Q(learner=user))
            link = get_object_or_404(links,pk=d["id"])
            if action=="accept":
                if link.guardian_id!=user.pk:
                    raise PermissionDenied()
                link.approved=True
                link.save()
            else:
                link.delete()
            return snapshot(user,pk)
        group = get_object_or_404(StudyGroup.objects.select_for_update(),pk=d["group"])
        if action in ("award","withdraw","cup","joincup","closecup","compete"):
            cup_action(group,user,d)
        elif action in ("submit","invite"):
            if group.owner_id==user.pk or not group.members.filter(pk=user.pk).exists():
                raise PermissionDenied()
            if action=="invite":
                parent = get_object_or_404(User.objects.filter(is_active=True).exclude(pk=user.pk),username=d["username"])
                FamilyAccess.objects.get_or_create(group=group,learner=user,guardian=parent)
            else:
                task = get_object_or_404(ClassTask.objects.filter(Q(assigned=None)|Q(assigned=user)),group=group,pk=d["id"])
                answer,_ = ClassAnswer.objects.get_or_create(task=task,learner=user,defaults={"text":d["text"]})
                if answer.mark is not None:
                    raise ValidationError("Работа уже оценена.")
                if answer.text!=d["text"]:
                    answer.text=d["text"]
                    answer.revision+=1
                    answer.save()
        elif action=="checkin":
            if not group.members.filter(pk=user.pk).exists() or group.owner_id==user.pk:
                raise PermissionDenied()
            desk=get_object_or_404(ClassDesk,group=group)
            try:
                ticket=signing.loads(d["ticket"],salt="school.roll",max_age=120)
            except signing.BadSignature:
                raise ValidationError("Обнови QR-код.")
            if not desk.started or not desk.settings_school.get("roll") or ticket!=[str(group.pk),desk.started.isoformat()]:
                raise ValidationError("Урок завершён.")
            desk.settings_school["roll"][0]["people"][str(user.pk)]=user.username
            desk.save(update_fields=["settings_school"])
        elif group.owner_id!=user.pk:
            raise PermissionDenied()
        elif action=="task":
            target=get_object_or_404(group.members.exclude(pk=user.pk),username=d["assigned"]) if d.get("assigned") else None
            ClassTask.objects.create(group=group,assigned=target,title=d["title"],instructions=d["text"])
        elif action=="review":
            answer=get_object_or_404(ClassAnswer,task__group=group,learner__in=group.members.all(),pk=d["id"])
            if answer.revision!=d["revision"]:
                raise ValidationError("Работа изменилась. Обнови страницу.")
            changed=answer.mark!=d["mark"]
            answer.mark=d["mark"]
            answer.feedback=d.get("feedback","")
            answer.revision+=1
            answer.save()
            if changed:
                parents=FamilyAccess.objects.filter(group=group,learner=answer.learner,approved=True,
                    guardian__is_active=True).values_list("guardian_id",flat=True)
                notify(parents,"Журнал DeepStep","Обновлена оценка. Подробности в семейном кабинете.","/school","school_grade")
        else:
            desk,_=ClassDesk.objects.get_or_create(group=group)
            if action=="schedule":
                desk.settings_school.update(bells=d["bells"],accent=d["accent"])
            elif action=="center":
                desk.center=d["title"]
                for field in ("emblem","motto"):
                    if field in d:
                        desk.settings_school[field]=d[field]
                if "brand_color" in d:
                    desk.settings_school["accent"]=d["brand_color"]
                if d.get("whole_center"):
                    siblings=ClassDesk.objects.select_for_update().filter(
                        group__owner=user,center=desk.center).exclude(group=group).order_by("pk")
                    for other in siblings:
                        for key in ("emblem","motto","accent"):
                            if key in desk.settings_school:
                                other.settings_school[key]=desk.settings_school[key]
                        other.save(update_fields=["settings_school"])
            else:
                desk.lesson=d.get("title","") if action=="start" else ""
                desk.started=timezone.now() if desk.lesson else None
                if desk.started:
                    entry=dict(title=desk.lesson,time=desk.started.isoformat(),people={})
                    desk.settings_school["roll"]=[entry]+desk.settings_school.get("roll",[])[:29]
            desk.save()
        return snapshot(user,group.pk)
