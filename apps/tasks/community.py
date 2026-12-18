from datetime import timedelta
import re

from django.db import transaction
from django.db.models import Q, F, Prefetch
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import serializers
from rest_framework.generics import GenericAPIView
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from apps.accounts.conversations import group_access
from apps.accounts.models import User
from .models import CommunityEntry as Entry, CommunityProfile as Profile


from drf_spectacular.utils import extend_schema_serializer


@extend_schema_serializer(component_name="CommunityCommand")
class Command(serializers.Serializer):
    action = serializers.ChoiceField(choices=["status","thanks","save","create","join","star","close","delete","start","pause","resume","reset"])
    kind = serializers.ChoiceField(choices=["room","goal","meeting","material","project","post"],required=False)
    id = serializers.IntegerField(min_value=1,required=False)
    title = serializers.CharField(max_length=120,required=False)
    text = serializers.CharField(max_length=2000,allow_blank=True,default="")
    link = serializers.URLField(max_length=500,allow_blank=True,default="")
    starts = serializers.DateTimeField(required=False)
    target = serializers.IntegerField(min_value=1,max_value=10000,default=1)
    minutes = serializers.IntegerField(min_value=1,max_value=120,default=25)
    revision = serializers.IntegerField(min_value=0,required=False)
    enabled = serializers.BooleanField(default=True)


def toggle(field,user,enabled):
    if enabled:
        field.add(user)
    else:
        field.remove(user)


class Community(GenericAPIView):
    serializer_class=Command
    permission_classes=[IsAuthenticated]

    def get(self,request,pk):
        user=request.user
        group=get_object_or_404(group_access(user),pk=pk)
        params=request.query_params
        profile=Profile.objects.filter(group=group,user=user).first()
        saved=profile.saved.filter(group=group) if profile else group.chat_messages.none()
        if "q" in params:
            q=params["q"].strip()[:100]
            rows=saved if params.get("saved")=="1" else group.chat_messages.all()
            if q:
                rows=rows.filter(Q(body__iregex=re.escape(q))|Q(author__username__iregex=re.escape(q)))
            before=params.get("before","")
            if before.isdecimal() and len(before)<19:
                rows=rows.filter(pk__lt=int(before))
            data=list(rows.order_by("-pk").values("id","body","author__username","created_at","voice_seconds")[:31])
            ids=set(saved.filter(pk__in=[r["id"] for r in data]).values_list("pk",flat=True))
            for row in data:
                row["saved"]=row["id"] in ids
            return Response(dict(messages=data[:30],more=len(data)>30))
        members=User.objects.filter(Q(pk=group.owner_id)|Q(joined_study_groups=group)).distinct()
        profiles={p.user_id:p for p in Profile.objects.filter(group=group).prefetch_related("thanks")}
        people=[]
        for uid,name in members.values_list("pk","username"):
            person=profiles.get(uid)
            votes={v.pk for v in person.thanks.all()} if person else set()
            people.append(dict(id=uid,name=name,status=person.status if person else "",rating=len(votes),voted=user.pk in votes,me=uid==user.pk))
        entries=Entry.objects.filter(group=group).select_related("author").prefetch_related(
            Prefetch("stars",queryset=User.objects.filter(pk=user.pk),to_attr="mine"),"people")
        records=[]
        for e in entries.order_by("-pk"):
            records.append(dict(id=e.pk,kind=e.kind,title=e.title,text=e.text,link=e.link,starts=e.starts,
                parent=e.parent_id,target=e.target,author=e.author.username,manage=user.pk in (group.owner_id,e.author_id),
                closed=e.closed,star=bool(e.mine),people=[u.username for u in e.people.all()],
                deadline=e.deadline,remaining=e.remaining,revision=e.revision))
        return Response(dict(title=group.title,people=people,entries=records,now=timezone.now()),headers={"Cache-Control":"no-store"})

    @transaction.atomic
    def post(self,request,pk):
        user=request.user
        group=get_object_or_404(group_access(user),pk=pk)
        form=Command(data=request.data)
        form.is_valid(raise_exception=True)
        d=form.validated_data
        action=d["action"]
        key=d.get("id")
        now=timezone.now()
        rows=Entry.objects.filter(group=group)
        if action=="status":
            if len(d["text"])>80:
                raise serializers.ValidationError("Статус длиннее 80 символов.")
            Profile.objects.update_or_create(group=group,user=user,defaults={"status":d["text"]})
        elif action=="thanks":
            target=get_object_or_404(User.objects.filter(Q(pk=group.owner_id)|Q(joined_study_groups=group)).exclude(pk=user.pk).distinct(),pk=key)
            p,_=Profile.objects.get_or_create(group=group,user=target)
            toggle(p.thanks,user,d["enabled"])
        elif action=="save":
            msg=get_object_or_404(group.chat_messages,pk=key)
            p,_=Profile.objects.get_or_create(group=group,user=user)
            toggle(p.saved,msg,d["enabled"])
        elif action=="create":
            kind=d.get("kind")
            if not kind or not d.get("title"):
                raise serializers.ValidationError("Укажи название.")
            if kind=="meeting" and (not d.get("starts") or d["starts"]<=now):
                raise serializers.ValidationError("Выбери будущее время.")
            if d["link"] and not d["link"].lower().startswith(("https://","http://")):
                raise serializers.ValidationError("Нужна веб-ссылка.")
            parent=get_object_or_404(rows,pk=key,kind="room") if kind=="post" else None
            if rows.filter(author=user,kind=kind).count()>=100:
                raise serializers.ValidationError("Удалите старые записи этого типа.")
            item=Entry.objects.create(group=group,author=user,parent=parent,kind=kind,title=d["title"],
                text=d["text"],link=d["link"],starts=d.get("starts"),target=d["target"])
            return Response({"id":item.pk},status=201)
        else:
            item=get_object_or_404(rows.select_for_update(),pk=key)
            if action=="star":
                toggle(item.stars,user,d["enabled"])
            elif action=="join":
                if item.kind not in ("meeting","goal","project") or item.closed:
                    return Response(status=409)
                toggle(item.people,user,d["enabled"])
            elif action in ("close","delete"):
                if user.pk not in (item.author_id,group.owner_id):
                    return Response(status=403)
                if action=="delete":
                    item.delete()
                else:
                    rows.filter(pk=key).update(closed=d["enabled"])
            else:
                if item.kind!="room" or item.revision!=d.get("revision"):
                    return Response(status=409)
                left=max(0,round((item.deadline-now).total_seconds())) if item.deadline else item.remaining
                deadline=None
                remaining=0
                if action=="start":
                    if left:
                        return Response(status=409)
                    deadline=now+timedelta(minutes=d["minutes"])
                elif action=="pause" and item.deadline:
                    remaining=left
                elif action=="resume" and item.remaining:
                    deadline=now+timedelta(seconds=left)
                elif action!="reset":
                    return Response(status=409)
                if not rows.filter(pk=key,revision=item.revision).update(deadline=deadline,remaining=remaining,revision=F("revision")+1):
                    return Response(status=409)
        return Response({"ok":True})
