from django.db.models import Avg, Count, Q
from django.shortcuts import get_object_or_404
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.permissions import AllowAny
from rest_framework.views import APIView
from apps.tasks.models import SchoolCup, SchoolDiploma, CupScore, StudyGroup
from .conversations import private


from drf_spectacular.utils import extend_schema, extend_schema_view


@extend_schema_view(get=extend_schema(responses={200: dict,404: None}))
class DiplomaView(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []

    def get(self, request, code):
        record = get_object_or_404(SchoolDiploma.objects.select_related("learner", "issuer"), code=code)
        if record.revoked:
            return private({"revoked": True})
        return private(dict(title=record.title, center=record.center, issued=record.issued,
                            learner=record.learner.username, issuer=record.issuer.username))


def extras(data, group, user, teacher, config):
    data["motto"] = config.get("motto", "")
    data["emblem"] = config.get("emblem", "✦")
    diplomas = SchoolDiploma.objects.filter(group=group)
    if not teacher:
        diplomas = diplomas.filter(learner=user)
    data["diplomas"] = list(diplomas.order_by("-issued").values(
        "code","title","issued","learner__username","revoked","center"))
    data["cups"] = []
    for cup in SchoolCup.objects.filter(teams=group).prefetch_related("cupscore_set").order_by("-pk"):
        scores = list(cup.cupscore_set.all())
        own = next((s.points for s in scores if s.learner_id == user.pk), None)
        table = []
        if cup.closed:
            table = list(cup.teams.annotate(
                mean=Avg("cupscore__points",filter=Q(cupscore__cup=cup)),
                count=Count("cupscore",filter=Q(cupscore__cup=cup))
            ).filter(count__gt=0).order_by("-mean","title").values("title","classdesk__center","mean","count"))
        data["cups"].append(dict(code=cup.code, host=group==cup.host and teacher,
            title=cup.title, closed=cup.closed, questions=[q[0] for q in cup.questions],
            teams=cup.teams.count(), played=own is not None, points=own if cup.closed else None, table=table))


def cup_action(group, user, d):
    action = d["action"]
    if action == "compete":
        if group.owner_id == user.pk or not group.members.filter(pk=user.pk).exists():
            raise PermissionDenied()
    elif group.owner_id != user.pk:
        raise PermissionDenied()
    if action == "award":
        learner = get_object_or_404(group.members.exclude(pk=user.pk), username=d["username"])
        SchoolDiploma.objects.create(group=group, learner=learner, issuer=user,
            title=d["title"], center=getattr(getattr(group,"classdesk",None),"center","") or group.title[:100])
        return
    if action == "withdraw":
        diploma = get_object_or_404(SchoolDiploma, group=group, code=d["code"])
        diploma.revoked = True
        diploma.save(update_fields=["revoked"])
        return
    if action == "cup":
        questions = [[v.strip() for v in line.rsplit("|",1)] for line in d["text"].splitlines() if line.strip()]
        if not 1 <= len(questions) <= 20 or any(len(q)!=2 or not all(q) or len(q[1])>200 for q in questions):
            raise ValidationError("Нужны вопрос и ответ через |.")
        cup = SchoolCup.objects.create(host=group,title=d["title"],questions=questions)
        cup.teams.add(group)
        return
    cup = get_object_or_404(SchoolCup.objects.select_for_update(),code=d["code"])
    if cup.closed:
        raise ValidationError("Олимпиада завершена.")
    if action == "joincup":
        cup.teams.add(group)
    elif action == "closecup":
        if group.pk != cup.host_id:
            raise PermissionDenied()
        cup.closed = True
        cup.save(update_fields=["closed"])
    else:
        if not cup.teams.filter(pk=group.pk).exists() or StudyGroup.objects.filter(
                schoolcup=cup,owner=user).exists():
            raise PermissionDenied()
        if len(d["solutions"]) != len(cup.questions):
            raise ValidationError("Ответь на каждый вопрос.")
        points = sum(answer.casefold()==q[1].casefold() for answer,q in zip(d["solutions"],cup.questions))
        _, created = CupScore.objects.get_or_create(cup=cup,learner=user,defaults=dict(team=group,points=points))
        if not created:
            raise ValidationError("Попытка уже использована.")
