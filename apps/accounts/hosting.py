import re
from django.db import transaction
from django.db.models import Q
from django.shortcuts import get_object_or_404
from rest_framework import serializers
from rest_framework.generics import GenericAPIView
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.renderers import JSONRenderer
from .models import HostedSite, User
from .conversations import private


class Source(serializers.Serializer):
    name = serializers.CharField(max_length=50)
    code = serializers.CharField(max_length=200000, allow_blank=True, trim_whitespace=False)


class Publication(serializers.Serializer):
    action = serializers.ChoiceField(choices=["create","update","hide","publish","rollback","delete"])
    id = serializers.UUIDField(required=False)
    revision = serializers.IntegerField(min_value=1,required=False)
    title = serializers.CharField(max_length=80,required=False)
    files = Source(many=True,required=False,min_length=1,max_length=24)

    def validate_files(self, files):
        names = [f["name"] for f in files]
        if (names[0]!="index.html" or len(set(names))!=len(names) or
                any(not re.fullmatch(r"[a-zA-Z0-9_-]{1,45}\.(css|js)",n) for n in names[1:])):
            raise serializers.ValidationError("Проверь имена файлов.")
        if sum(len(f["code"].encode()) for f in files)>200000:
            raise serializers.ValidationError("Размер проекта превышает 200 КБ.")
        if not any(f["code"].strip() for f in files):
            raise serializers.ValidationError("Пустой проект.")
        return files

    def validate(self, data):
        if data["action"] in ("create","update") and not ("files" in data and "title" in data):
            raise serializers.ValidationError("Укажи название и файлы.")
        if data["action"]!="create" and not ("id" in data and "revision" in data):
            raise serializers.ValidationError("Не указана версия.")
        return data


class PublicSite(GenericAPIView):
    permission_classes = [AllowAny]
    authentication_classes = []
    renderer_classes = [JSONRenderer]
    serializer_class = Publication

    def get(self,request,pk):
        site = get_object_or_404(HostedSite.objects.defer("previous"),pk=pk,published=True,owner__is_active=True)
        return private(dict(title=site.title,files=site.files,revision=site.revision))


class Sites(GenericAPIView):
    permission_classes = [IsAuthenticated]
    serializer_class = Publication

    def get(self,request):
        rows = HostedSite.objects.filter(owner=request.user)
        if request.method=="GET" and "id" in request.query_params:
            pk = serializers.UUIDField().run_validation(request.query_params["id"])
            site = get_object_or_404(rows,pk=pk)
            return private(dict(title=site.title,files=site.files,revision=site.revision))
        return private(dict(rows=[dict(id=s.pk,title=s.title,revision=s.revision,published=s.published,
                              updated=s.updated,rollback=s.has_backup)
                          for s in rows.defer("files","previous").annotate(has_backup=Q(previous__isnull=False)).order_by("-updated","pk")]))

    @transaction.atomic
    def post(self,request):
        form=self.get_serializer(data=request.data)
        form.is_valid(raise_exception=True)
        data=form.validated_data
        owner=User.objects.select_for_update().get(pk=request.user.pk)
        rows=HostedSite.objects.filter(owner=owner)
        action=data["action"]
        if action=="create":
            if rows.count()>=12:
                return private({"detail":"Достигнут лимит 12 проектов."},400)
            rows.create(owner=owner,title=data["title"],files=data["files"])
        else:
            site=get_object_or_404(rows.select_for_update(),pk=data["id"])
            if site.revision!=data["revision"]:
                return private({"detail":"Версия изменилась. Обнови список проектов."},409)
            if action=="delete":
                site.delete()
            else:
                if action in ("update","rollback"):
                    target=data if action=="update" else site.previous
                    if not target:
                        return private({"detail":"Нет предыдущей версии."},400)
                    site.previous=dict(files=site.files,title=site.title)
                    site.files,site.title=target["files"],target["title"]
                else:
                    site.published=action=="publish"
                site.revision+=1
                site.save()
        return self.get(request)
