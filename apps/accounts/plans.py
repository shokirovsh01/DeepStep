from datetime import timedelta

from django.db import transaction
from django.db.models import Count, F
from django.shortcuts import get_object_or_404
from django.utils import timezone
from drf_spectacular.utils import extend_schema
from rest_framework import serializers
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.generics import GenericAPIView
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from .models import CloudProject, CloudSnapshot, TrialEvent, TrialPlan, User


LIMITS = {
    "Free": dict(projects=2, versions=5, kib=16, styles=False, beta=False),
    "Pro": dict(projects=8, versions=20, kib=32, styles=True, beta=False),
    "Ultra": dict(projects=16, versions=40, kib=64, styles=True, beta=True),
}


def access(user):
    plan = TrialPlan.objects.filter(user=user, ends__gt=timezone.now()).first()
    tier = plan.tier if plan else "Free"
    return dict(tier=tier, ends=plan.ends if plan else None,
                grant=plan.grant if plan else None, limits=LIMITS[tier])


def private(data):
    return Response(data, headers={"Cache-Control": "private, no-store"})


def lock_user(pk):
    # Acquire a write lock before reading quotas, including on SQLite.
    User.objects.filter(pk=pk).update(last_seen_at=F("last_seen_at"))


class TrialInput(serializers.Serializer):
    key = serializers.UUIDField()
    action = serializers.ChoiceField(choices=["assign", "cancel", "refund"])
    username = serializers.CharField(max_length=150)
    grant = serializers.UUIDField(allow_null=True)
    tier = serializers.ChoiceField(choices=["Pro", "Ultra"], required=False)
    days = serializers.IntegerField(min_value=1, max_value=365, required=False)


class Plans(GenericAPIView):
    permission_classes = [IsAuthenticated]
    serializer_class = TrialInput

    def target(self, username):
        if not username or username == self.request.user.username:
            return self.request.user
        if not self.request.user.is_staff:
            raise PermissionDenied()
        return get_object_or_404(User, username=username, is_active=True)

    @extend_schema(responses={200: {"type": "object"}})
    def get(self, request):
        user = self.target(request.query_params.get("username"))
        projects = CloudProject.objects.filter(owner=user)
        result = dict(access(user), username=user.username, plans=LIMITS, used=projects.count())
        if user.pk == request.user.pk:
            result["projects"] = list(projects.annotate(saved=Count("versions"))
                                      .values("id", "title", "revision", "saved").order_by("-pk"))
        return private(result)

    @extend_schema(responses={200: {"type": "object"}})
    def post(self, request):
        form = self.get_serializer(data=request.data)
        form.is_valid(raise_exception=True)
        data = form.validated_data
        user = self.target(data["username"])
        action = data["action"]
        if action != "cancel" and not request.user.is_staff:
            raise PermissionDenied()
        if action == "assign" and not {"tier", "days"} <= data.keys():
            raise ValidationError({"detail": "Укажи тариф и срок."})
        operation = dict(form.data)
        with transaction.atomic():
            lock_user(user.pk)
            event, created = TrialEvent.objects.get_or_create(
                key=data["key"], defaults=dict(actor=request.user, user=user, operation=operation))
            if not created:
                if (event.actor_id, event.user_id, event.operation) != (request.user.pk, user.pk, operation):
                    return private_conflict()
            else:
                if access(user)["grant"] != data["grant"]:
                    raise ValidationError({"detail": "Тариф изменился. Обнови данные."})
                if action == "assign":
                    TrialPlan.objects.update_or_create(user=user, defaults=dict(
                        tier=data["tier"], ends=timezone.now()+timedelta(days=data["days"]), grant=data["key"]))
                elif data["grant"]:
                    TrialPlan.objects.filter(user=user, grant=data["grant"]).delete()
                else:
                    raise ValidationError({"detail": "Нет активной подписки."})
        return private(dict(access(user), username=user.username))


def private_conflict():
    return Response({"detail": "Данные изменились. Обнови страницу."}, status=409)


class SnapshotInput(serializers.Serializer):
    action = serializers.ChoiceField(choices=["save", "delete", "forget", "compare"])
    id = serializers.IntegerField(min_value=1, required=False)
    revision = serializers.IntegerField(min_value=0)
    number = serializers.IntegerField(min_value=1, required=False)
    title = serializers.CharField(max_length=80, required=False)
    text = serializers.CharField(trim_whitespace=False, max_length=65536, required=False)


class Cloud(GenericAPIView):
    permission_classes = [IsAuthenticated]
    serializer_class = SnapshotInput

    @extend_schema(responses={200: {"type": "object"}})
    def get(self, request):
        pk = serializers.IntegerField(min_value=1).run_validation(request.query_params.get("id"))
        project = get_object_or_404(CloudProject, owner=request.user, pk=pk)
        return private(dict(title=project.title, revision=project.revision, id=pk,
                            versions=list(project.versions.order_by("-number").values("number", "created", "text"))))

    @extend_schema(responses={200: {"type": "object"}})
    @transaction.atomic
    def post(self, request):
        form = self.get_serializer(data=request.data)
        form.is_valid(raise_exception=True)
        d = form.validated_data
        user = request.user
        lock_user(user.pk)
        limits = access(user)["limits"]
        projects = CloudProject.objects.filter(owner=user)
        action = d["action"]
        project = None
        if "id" in d:
            project = get_object_or_404(projects, pk=d["id"])
            if project.revision != d["revision"]:
                return private_conflict()
        elif action != "save" or not d.get("title") or d["revision"]:
            raise ValidationError({"detail": "Укажи проект."})
        if action == "delete":
            project.delete()
            return private({"deleted": True})
        if action in ("forget", "compare"):
            version = get_object_or_404(project.versions, number=d.get("number"))
            if action == "compare":
                if not limits["beta"]:
                    raise PermissionDenied()
                current = project.versions.latest("number")
                before, after = version.text.splitlines(), current.text.splitlines()
                changed = [i+1 for i in range(max(len(before), len(after))) if before[i:i+1] != after[i:i+1]]
                return private({"count": len(changed), "lines": changed[:30]})
            if project.versions.count() <= 1:
                raise ValidationError({"detail": "Нельзя удалить единственную версию."})
            version.delete()
            project.revision += 1
            project.save(update_fields=["revision"])
            return private({"id": project.pk})
        if not d.get("text") or len(d["text"].encode()) > limits["kib"]*1024:
            raise ValidationError({"detail": "Проверь текст и его размер."})
        if projects.count() + int(project is None) > limits["projects"]:
            raise ValidationError({"detail": "Лимит проектов. Экспорт и удаление доступны."})
        if not project:
            project = projects.create(owner=user, title=d["title"])
        if project.versions.count() >= limits["versions"]:
            raise ValidationError({"detail": "Лимит версий. Экспортируй историю и удали ненужные версии."})
        project.revision += 1
        project.save(update_fields=["revision"])
        CloudSnapshot.objects.create(project=project, number=project.revision, text=d["text"])
        return private({"id": project.pk})
