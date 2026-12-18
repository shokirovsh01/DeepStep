from django.db import transaction
from django.db.models import Q,Count
from django.utils import timezone
from rest_framework import serializers
from rest_framework.exceptions import PermissionDenied,NotFound,ValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.tasks.models import StudyGroup
from .models import SocialTopic,SocialReply,SocialFollow,SocialVote,User


class TopicForm(serializers.Serializer):
    title=serializers.CharField(max_length=100)
    text=serializers.CharField(max_length=2000)
    kind=serializers.ChoiceField(choices=["post","research","club","teacher","poll","team","event","watch"])
    group=serializers.UUIDField(required=False,allow_null=True)
    options=serializers.ListField(child=serializers.CharField(max_length=80),max_length=6,required=False)
    starts=serializers.DateTimeField(required=False)


def groups(user):
    return StudyGroup.objects.filter(Q(owner=user)|Q(members=user)).distinct()


def visible(user):
    return SocialTopic.objects.filter(Q(group=None)|Q(group__in=groups(user)),author__is_active=True)


def topic_data(t,user,detail=False):
    result=dict(id=t.pk,kind=t.kind,title=t.title,text=t.text,author=t.author.username,
                mine=t.author_id==user.pk,created=t.created,starts=t.starts,
                group=t.group.title if t.group else None)
    if not detail:
        return result
    result.update(joined=t.participants.filter(pk=user.pk).exists(),
                  participants=list(t.participants.filter(is_active=True).values_list("username",flat=True)),
                  replies=[dict(id=r.pk,text=r.text,name=r.author.username,mine=r.author_id==user.pk)
                           for r in t.replies.select_related("author").order_by("-pk")[:100]])
    if t.kind=="poll":
        votes=t.votes.filter(Q(voter=t.group.owner)|Q(voter__in=t.group.members.all()))
        counts=dict(votes.values("choice").annotate(n=Count("pk")).values_list("choice","n"))
        result.update(options=t.options,choice=votes.filter(voter=user).values_list("choice",flat=True).first(),
                      totals=[counts.get(i,0) for i in range(len(t.options))])
    return result


def number(n):
    if type(n) is not int or not 0<n<2**63:
        raise ValidationError()
    return n


def video(t):
    elapsed=(timezone.now()-t.changed).total_seconds() if t.playing else 0
    return dict(playing=t.playing,position=t.position+max(0,elapsed))


from drf_spectacular.utils import extend_schema, extend_schema_view


@extend_schema_view(get=extend_schema(responses={200: dict,404: None}), post=extend_schema(request=dict,responses={200: dict}))
class SocialView(APIView):
    permission_classes=[IsAuthenticated]

    def get(self,request):
        user=request.user
        params=request.query_params
        qs=visible(user).select_related("author","group")
        if "id" in params:
            try:
                t=qs.get(pk=number(int(params["id"])))
            except (ValueError,SocialTopic.DoesNotExist):
                raise NotFound()
            if params.get("sync"):
                if t.kind!="watch":
                    raise ValidationError()
                return Response(video(t),headers={"Cache-Control":"private, no-store"})
            return Response(topic_data(t,user,True),headers={"Cache-Control":"private, no-store"})
        if params.get("kind"):
            qs=qs.filter(kind=params["kind"])
        if params.get("group"):
            gid=serializers.UUIDField().run_validation(params["group"])
            qs=qs.filter(group_id=gid)
        if params.get("q"):
            term=params["q"][:100]
            qs=qs.filter(Q(title__icontains=term)|Q(text__icontains=term)|Q(author__username__icontains=term))
        if params.get("following"):
            qs=qs.filter(author__in=user.social_follows.values("target"))
        if params.get("joined"):
            qs=qs.filter(Q(author=user)|Q(participants=user)).distinct()
        try:
            page=max(0,min(10000,int(params.get("page",0))))
        except ValueError:
            raise ValidationError()
        rows=list(qs.order_by("-pk")[page*20:page*20+21])
        return Response(dict(items=[topic_data(t,user) for t in rows[:20]],more=len(rows)>20,
            following=list(user.social_follows.values_list("target__username",flat=True)),
            groups=list(groups(user).values("id","title")),teacher=StudyGroup.objects.filter(owner=user).exists()),
            headers={"Cache-Control":"private, no-store"})

    @transaction.atomic
    def post(self,request):
        d=request.data
        user=request.user
        if not isinstance(d,dict):
            raise ValidationError()
        op=d.get("op")
        if op=="create":
            form=TopicForm(data=d)
            form.is_valid(raise_exception=True)
            data=form.validated_data
            kind=data["kind"]
            gid=data.pop("group",None)
            if gid and not groups(user).filter(pk=gid).exists():
                raise PermissionDenied()
            if kind=="teacher" and not StudyGroup.objects.filter(owner=user).exists():
                raise PermissionDenied()
            if kind=="poll":
                opts=data.get("options",[])
                if not gid or len(opts)<2 or len(set(map(str.casefold,opts)))!=len(opts):
                    raise ValidationError()
            if kind=="event" and ("starts" not in data or data["starts"]<=timezone.now()):
                raise ValidationError()
            topic=SocialTopic.objects.create(author=user,group_id=gid,**data)
            return Response({"id":topic.pk})
        if op in ("follow","unfollow"):
            if not isinstance(d.get("name"),str):
                raise ValidationError()
            target=User.objects.filter(username=d["name"],is_active=True).exclude(pk=user.pk).first()
            if not target:
                raise NotFound()
            if op=="follow":
                SocialFollow.objects.get_or_create(follower=user,target=target)
            else:
                SocialFollow.objects.filter(follower=user,target=target).delete()
            return Response({"ok":True})
        t=visible(user).select_for_update().filter(pk=number(d.get("id"))).first()
        if not t:
            raise NotFound()
        owner=t.author_id==user.pk
        moderator=owner or user.is_staff or (t.group_id and t.group.owner_id==user.pk)
        if op=="delete" and moderator:
            t.delete()
            return Response({"ok":True})
        if op=="reply":
            text=serializers.CharField(max_length=1000).run_validation(d.get("text"))
            if t.kind in ("research","club") and not owner and not t.participants.filter(pk=user.pk).exists():
                raise PermissionDenied()
            SocialReply.objects.create(topic=t,author=user,text=text)
        elif op=="remove":
            replies=t.replies.filter(pk=number(d.get("reply")))
            if not moderator:
                replies=replies.filter(author=user)
            if not replies.delete()[0]:
                raise PermissionDenied()
        elif op in ("join","leave") and t.kind in ("research","club","team","event") and not owner:
            if op=="join":
                t.participants.add(user)
            else:
                t.participants.remove(user)
        elif op=="vote" and t.kind=="poll":
            choice=d.get("choice")
            if type(choice) is not int or not 0<=choice<len(t.options):
                raise ValidationError()
            SocialVote.objects.update_or_create(topic=t,voter=user,defaults={"choice":choice})
        elif op=="sync" and owner and t.kind=="watch":
            pos=d.get("position")
            if type(pos) not in (int,float) or not 0<=pos<=86400 or type(d.get("playing")) is not bool:
                raise ValidationError()
            t.position=pos
            t.playing=d["playing"]
            t.save()
            return Response(video(t))
        else:
            raise PermissionDenied()
        return Response(topic_data(t,user,True))
