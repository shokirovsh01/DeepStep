from django.db import transaction
from django.shortcuts import get_object_or_404
from django.db.models import Q
from drf_spectacular.utils import extend_schema
from rest_framework import serializers
from rest_framework.generics import GenericAPIView
from rest_framework.permissions import IsAuthenticated

from .conversations import direct_rooms, private
from .models import PartnerCard, Friendship
from .notification_events import notify


class CardInput(serializers.ModelSerializer):
    class Meta:
        model = PartnerCard
        fields = ("learn", "teach", "visible")


class Partners(GenericAPIView):
    permission_classes = [IsAuthenticated]
    serializer_class = CardInput

    @extend_schema(responses={200:{"type":"object"}})
    def get(self, request):
        me = request.user
        mine = PartnerCard.objects.filter(user=me).first()
        cards = PartnerCard.objects.filter(visible=True,user__is_active=True).exclude(user=me).select_related("user")
        query = request.query_params.get("q","").strip().casefold()[:160]
        offset = serializers.IntegerField(min_value=0,max_value=10**7).run_validation(request.query_params.get("offset",0))
        def topics(s):
            return {v.strip().casefold() for v in s.split(",") if v.strip()}
        learn, teach = (topics(mine.learn), topics(mine.teach)) if mine else (set(),set())
        hits = []
        for card in cards.order_by("pk").iterator():
            if query not in f"{card.learn} {card.teach} {card.user.username}".casefold():
                continue
            mutual = bool(learn & topics(card.teach) and teach & topics(card.learn))
            hits.append((not mutual,card))
        items = sorted(hits,key=lambda x:x[0])[offset:offset+20]
        ids = [card.user_id for _,card in items]
        relations = Friendship.objects.filter(Q(low=me,high_id__in=ids)|Q(high=me,low_id__in=ids))
        pairs = {r.high_id if r.low_id==me.pk else r.low_id:r for r in relations}
        rows = []
        for mismatch, card in items:
            pair = pairs.get(card.user_id)
            rows.append(dict(username=card.user.username,learn=card.learn,teach=card.teach,mutual=not mismatch,
                             room=pair.pk if pair and pair.status=="accepted" else None,
                             pending=bool(pair and pair.status=="pending")))
        return private({"mine":CardInput(mine).data if mine else None,"rows":rows,"more":len(hits)>offset+20})

    def post(self,request):
        form = self.get_serializer(data=request.data)
        form.is_valid(raise_exception=True)
        card,_ = PartnerCard.objects.update_or_create(user=request.user,defaults=form.validated_data)
        return private(CardInput(card).data)


class Change(serializers.Serializer):
    section = serializers.ChoiceField(choices=["notes","code","javascript","mentor"])
    revision = serializers.IntegerField(min_value=0)
    text = serializers.CharField(max_length=24000,allow_blank=True,trim_whitespace=False,required=False)
    action = serializers.ChoiceField(choices=["invite","accept","end"],required=False)


class Workspace(GenericAPIView):
    permission_classes = [IsAuthenticated]
    serializer_class = Change

    @extend_schema(responses={200:{"type":"object"}})
    def get(self,request,pk):
        room = get_object_or_404(direct_rooms(request.user),pk=pk)
        return private({"docs":room.workspace})

    @extend_schema(responses={200:{"type":"object"}})
    @transaction.atomic
    def post(self,request,pk):
        form = self.get_serializer(data=request.data)
        form.is_valid(raise_exception=True)
        room = get_object_or_404(direct_rooms(request.user).select_for_update(),pk=pk)
        data = form.validated_data
        section = data["section"]
        old = room.workspace.get(section,{})
        if old.get("revision",0)!=data["revision"]:
            return private({"docs":room.workspace},409)
        item = dict(revision=data["revision"]+1,author=request.user.username)
        if section=="mentor":
            peer = room.high if room.low_id==request.user.pk else room.low
            action = data.get("action")
            state = old.get("state","idle")
            if action=="invite" and state=="idle" and data.get("text","").strip() and len(data["text"])<=300:
                item.update(state="pending",text=data["text"],sender=request.user.pk)
                title = "Предложение взаимного наставничества"
            elif action=="accept" and state=="pending" and old["sender"]!=request.user.pk:
                item.update(state="active",text=old["text"])
                title = "Наставничество началось"
            elif action=="end" and state!="idle":
                item.update(state="idle")
                title = "Наставничество завершено"
            else:
                return private({},400)
            notify([peer.pk],title,request.user.username,f"/friends/{pk}","mentor")
        elif "text" in data:
            item["text"]=data["text"]
        else:
            return private({},400)
        room.workspace[section]=item
        room.save(update_fields=["workspace"])
        from .pair_socket import changed
        transaction.on_commit(lambda: changed(pk), robust=True)
        return private({"docs":room.workspace})
