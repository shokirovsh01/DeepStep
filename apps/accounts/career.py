from django.db import transaction
from django.shortcuts import get_object_or_404
from drf_spectacular.utils import extend_schema
from rest_framework import serializers
from rest_framework.generics import GenericAPIView
from rest_framework.permissions import IsAuthenticated

from .conversations import private
from .models import CareerProgress, CareerProject, TitleUnlock, User
from .titles import ACHIEVEMENTS


class Project(serializers.ModelSerializer):
    class Meta:
        model = CareerProject
        fields = ("id","title","summary","language","source","url","published","updated")
        read_only_fields = ("published","updated")

    def validate_url(self,value):
        if value and not value.startswith("https://"):
            raise serializers.ValidationError("Используй ссылку HTTPS.")
        return value


class Action(serializers.Serializer):
    action = serializers.ChoiceField(choices=["save","publish","hide","delete","awards","step"])
    id = serializers.IntegerField(min_value=1,max_value=2**63-1,required=False)
    project = Project(required=False)
    awards = serializers.ListField(child=serializers.ChoiceField(choices=list(ACHIEVEMENTS)),required=False)
    route = serializers.ChoiceField(choices=["backend","frontend","data"],required=False)
    step = serializers.IntegerField(min_value=0,max_value=3,required=False)
    done = serializers.BooleanField(required=False)

    def validate(self,data):
        fields = {"save":["project"],"awards":["awards"],"step":["route","step","done"]}
        if any(key not in data for key in fields.get(data["action"],["id"])):
            raise serializers.ValidationError("Не хватает данных.")
        return data


def earned(user):
    return set(TitleUnlock.objects.filter(profile__user=user,code__in=ACHIEVEMENTS).values_list("code",flat=True))


def snapshot(user, public=False):
    profile = CareerProgress.objects.filter(user=user).first()
    projects = CareerProject.objects.filter(owner=user).order_by("-updated")
    if public:
        projects = projects.filter(published=True)
    owned = earned(user)
    result = {"projects":Project(projects,many=True).data,
              "awards":[code for code in profile.awards if code in owned] if profile else []}
    if not public:
        result["routes"] = profile.routes if profile else {}
    return private(result)


class ShowcaseView(GenericAPIView):
    permission_classes = [IsAuthenticated]
    serializer_class = Project

    @extend_schema(responses={200:{"type":"object"}})
    def get(self,request,username):
        return snapshot(get_object_or_404(User,username=username,is_active=True),public=True)


class CareerView(GenericAPIView):
    permission_classes = [IsAuthenticated]
    serializer_class = Action

    @extend_schema(responses={200:{"type":"object"}})
    def get(self,request):
        return snapshot(request.user)

    @extend_schema(responses={200:{"type":"object"}})
    @transaction.atomic
    def post(self,request):
        form = Action(data=request.data)
        form.is_valid(raise_exception=True)
        data = form.validated_data
        owner = User.objects.select_for_update().get(pk=request.user.pk)
        action = data["action"]
        if action in ("step","awards"):
            profile,_ = CareerProgress.objects.get_or_create(user=owner)
            if action=="awards":
                if set(data["awards"])-earned(owner):
                    raise serializers.ValidationError("Выбери только полученные достижения.")
                profile.awards = list(dict.fromkeys(data["awards"]))
            else:
                steps = set(profile.routes.get(data["route"],[]))
                (steps.add if data["done"] else steps.discard)(data["step"])
                profile.routes[data["route"]] = sorted(steps)
            profile.save()
        else:
            projects = CareerProject.objects.filter(owner=owner)
            item = get_object_or_404(projects,pk=data["id"]) if "id" in data else None
            if action=="save":
                if item is None:
                    if projects.count()>=24:
                        raise serializers.ValidationError("Можно сохранить до 24 проектов.")
                    item = CareerProject(owner=owner)
                for key,value in data["project"].items():
                    setattr(item,key,value)
                item.published=False
                item.save()
            elif action=="delete":
                item.delete()
            else:
                item.published=action=="publish"
                item.save(update_fields=["published","updated"])
        return snapshot(owner)
