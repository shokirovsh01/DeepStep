from datetime import timedelta

from django.db import models, transaction
from django.db.models import Q
from django.shortcuts import get_object_or_404
from django.utils.timezone import now
from rest_framework import serializers
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.generics import GenericAPIView
from rest_framework.permissions import IsAuthenticated

from .conversations import group_access, private
from .models import CompanySprint, User
from .notification_events import notify


class Command(serializers.Serializer):
    action = serializers.ChoiceField(choices=["create","add","assign","start","submit","approve","return","comment","close","reschedule"])
    sprint = serializers.UUIDField(required=False)
    team = serializers.UUIDField(required=False)
    revision = serializers.IntegerField(min_value=1,required=False)
    index = serializers.IntegerField(min_value=0,max_value=29,required=False)
    name = serializers.CharField(max_length=90,required=False)
    text = serializers.CharField(max_length=1200,required=False)
    source = serializers.CharField(max_length=8000,trim_whitespace=False,required=False)
    person = serializers.IntegerField(min_value=1,required=False)
    days = serializers.IntegerField(min_value=1,max_value=30,required=False)
    language = serializers.ChoiceField(choices=["python","javascript"],required=False)
    deadline = serializers.DateTimeField(required=False)
    priority = serializers.ChoiceField(choices=["high","normal","low"],required=False)


def require(condition, message="Проверь поля задачи."):
    if not condition:
        raise ValidationError({"detail":message})


def roster(s):
    people = User.objects.filter(pk=s.owner_id)
    if s.team_id:
        people = User.objects.filter(Q(pk=s.owner_id)|Q(joined_study_groups=s.team_id)).distinct()
    return list(people.filter(is_active=True).values("id","username"))


def visible(user):
    return CompanySprint.objects.filter(Q(team__in=group_access(user))|Q(team=None,owner=user))


def ticket(name, text, deadline, language, priority, spec=None):
    return dict(name=name,text=text,due=deadline.isoformat(),language=language,priority=priority,
                status="todo",person=None,spec=spec,events=[],source="",author=None)


def detail(s):
    return private(dict(id=s.pk,name=s.name,team=s.team_id,owner=s.owner_id,people=roster(s),
                        deadline=s.deadline,closed=s.closed,tickets=s.tickets,revision=s.revision,server=now()))


class Company(GenericAPIView):
    serializer_class = Command
    permission_classes = [IsAuthenticated]

    def get(self,request):
        key = request.query_params.get("sprint")
        if key:
            return detail(get_object_or_404(visible(request.user),pk=serializers.UUIDField().run_validation(key)))
        rows = visible(request.user).order_by(models.F("closed").asc(nulls_first=True),"-created").values("id","name","team_id","deadline","closed")
        return private(dict(me=request.user.pk,teams=list(group_access(request.user).values("id","title","owner_id")),
                            rows=list(rows[:100])))

    @transaction.atomic
    def post(self,request):
        form = self.get_serializer(data=request.data)
        form.is_valid(raise_exception=True)
        d = form.validated_data
        u = request.user
        a = d["action"]
        stamp = now()
        if a=="create":
            User.objects.select_for_update().get(pk=u.pk)
            require("name" in d and "days" in d)
            team = get_object_or_404(u.owned_study_groups,pk=d["team"]) if "team" in d else None
            require(CompanySprint.objects.filter(owner=u,closed=None).count()<12,"Сначала заверши один из текущих спринтов.")
            span = timedelta(days=d["days"])
            tasks = [
                ticket("Расчёт корзины","Реализуй solve(values). Верни сумму положительных платежей. Для пустого списка верни 0.",stamp+span/2,"python","high","sum"),
                ticket("Цены на витрине","Реализуй solve(values). Верни новый массив удвоенных цен в исходном порядке.",stamp+span*0.75,"javascript","normal","prices"),
                ticket("Защита от повторов","Реализуй solve(values). Найди первый повторно встретившийся ID, иначе верни -1.",stamp+span,"python","high","duplicate")]
            s = CompanySprint.objects.create(owner=u,team=team,name=d["name"],deadline=stamp+span,tickets=tasks)
            return detail(s)

        require("sprint" in d)
        s = get_object_or_404(visible(u).select_for_update(),pk=d["sprint"])
        if s.revision!=d.get("revision"):
            return private({"detail":"Доска обновилась. Проверь изменения и повтори действие."},409)
        require(not s.closed,"Спринт уже закрыт.")
        lead = u.pk==s.owner_id
        if a in ("add","close","assign","reschedule") and not lead:
            raise PermissionDenied()
        if a=="close":
            require(all(t["status"]=="done" for t in s.tickets),"Сначала прими все задачи.")
            s.closed=stamp
        elif a=="add":
            require(len(s.tickets)<30 and all(k in d for k in ("name","text","language","priority","deadline")))
            require(stamp<d["deadline"]<=s.deadline,"Срок должен быть в будущем и в пределах спринта.")
            s.tickets.append(ticket(d["name"],d["text"],d["deadline"],d["language"],d["priority"]))
        else:
            require(d.get("index",99)<len(s.tickets))
            t = s.tickets[d["index"]]
            state = t["status"]
            person = t["person"]
            people = {p["id"] for p in roster(s)}
            require(len(t["events"])<200 or a!="comment","Достигнут лимит комментариев.")
            if a=="assign":
                require(state in ("todo","doing") and d.get("person") in people)
                t.update(person=d["person"],status="todo")
            elif a=="reschedule":
                require(state in ("todo","doing") and "deadline" in d and stamp<d["deadline"]<=s.deadline,
                        "Выбери будущий срок в пределах спринта.")
                t["due"]=d["deadline"].isoformat()
            elif a=="start":
                require(state=="todo" and person in (None,u.pk))
                t.update(person=u.pk,status="doing")
            elif a=="submit":
                require(person==u.pk and state=="doing" and d.get("source","").strip() and "text" in d)
                if t["source"]:
                    t["previous"]=t["source"]
                t.update(source=d["source"],author=u.pk,status="review",submitted=stamp.isoformat())
            elif a in ("approve","return"):
                require(state=="review" and "text" in d)
                if s.team_id and u.pk==t["author"]:
                    raise PermissionDenied("В команде решение проверяет другой участник.")
                if a=="approve":
                    t.update(status="done",reviewer=u.pk,accepted=stamp.isoformat())
                else:
                    t.update(status="doing" if person in people else "todo",person=person if person in people else None)
            else:
                require(a=="comment" and "text" in d)
            t["events"].append(dict(actor=u.username,action=a,text=d.get("text",""),at=stamp.isoformat(),
                                    person=t["person"],due=t["due"]))
            t["events"]=t["events"][-220:]
            recipients = {s.owner_id,t["person"]}
            if a=="submit" and s.team_id and s.owner_id==u.pk:
                recipients = people
            if a in ("assign","return","approve","submit","reschedule","comment"):
                notify((recipients & people)-{u.pk},"Спринт · "+s.name,
                       u.username+" · "+t["name"],"/company?sprint="+str(s.pk),"sprint")
        updated = CompanySprint.objects.filter(pk=s.pk,revision=s.revision).update(
            tickets=s.tickets,revision=s.revision+1,closed=s.closed)
        if not updated:
            transaction.set_rollback(True)
            return private({"detail":"Доска обновилась. Повтори действие."},409)
        s.revision+=1
        return detail(s)
