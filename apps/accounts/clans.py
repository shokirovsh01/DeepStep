from django.db import IntegrityError, transaction
from django.db.models import F, Q, Sum
from django.db.models.functions import Greatest, Coalesce
from server import contracts
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import Clan, ClanSeat, Friendship, User, UserProfile
from .notification_events import notify


def info(clan):
    return {"id": clan.pk, "title": clan.title, "emblem": clan.emblem}


def join(user, clan):
    profile, _ = UserProfile.objects.get_or_create(user=user)
    ClanSeat.objects.create(user=user, clan=clan, baseline=profile.xp+profile.case_xp_spent)
    user.clan_invites.clear()


@contracts.clans
class ClanView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        me = request.user
        seat = ClanSeat.objects.filter(user=me).select_related("clan").first()
        score = F("seats__user__profile__xp")+F("seats__user__profile__case_xp_spent")-F("seats__baseline")
        leaders = Clan.objects.annotate(points=Coalesce(Sum(Greatest(score, 0)), 0)).order_by("-points", "pk")[:30]
        current = None
        if seat:
            clan = seat.clan
            members = []
            for row in clan.seats.select_related("user__profile"):
                profile = getattr(row.user, "profile", None)
                members.append({"name":row.user.username, "captain":row.user_id==clan.owner_id,
                                "points":max(0, profile.xp+profile.case_xp_spent-row.baseline) if profile else 0})
            current = dict(info(clan), members=members, owner=me.pk==clan.owner_id)
        return Response({"current":current, "invites":[info(c) for c in me.clan_invites.all()],
                         "leaders":[dict(info(c), points=c.points) for c in leaders]},
                        headers={"Cache-Control":"private, no-store"})

    def post(self, request):
        if not isinstance(request.data, dict):
            return Response(status=400)
        try:
            with transaction.atomic():
                return self.change(request.user, request.data)
        except IntegrityError:
            return Response(status=409)

    def change(self, me, data):
        action = data.get("action")
        me = User.objects.select_for_update().get(pk=me.pk)
        seat = ClanSeat.objects.filter(user=me).first()
        if action=="create" and not seat:
            title, emblem = data.get("title"), data.get("emblem")
            if not isinstance(title,str) or not 3<=len(title.strip())<=40 or emblem not in ("☄","⚡","♞","✦","☀","☾"):
                return Response(status=400)
            if Clan.objects.filter(title__iexact=title.strip()).exists():
                return Response(status=409)
            join(me, Clan.objects.create(owner=me,title=title.strip(),emblem=emblem))
        elif action in ("accept","decline") and not seat:
            pk = data.get("id")
            if type(pk) is not int or not 0<pk<2**63:
                return Response(status=400)
            clan = me.clan_invites.select_for_update().filter(pk=pk).first()
            if not clan:
                return Response(status=403)
            if action=="accept":
                join(me, clan)
            else:
                clan.invites.remove(me)
        elif seat:
            clan = Clan.objects.select_for_update().get(pk=seat.clan_id)
            if action=="leave":
                if clan.owner_id==me.pk:
                    other = clan.seats.exclude(user=me).order_by("pk").first()
                    if not other:
                        clan.delete()
                        return Response({"ok":True})
                    clan.owner_id = other.user_id
                    clan.save(update_fields=["owner"])
                seat.delete()
            elif action=="invite" and clan.owner_id==me.pk:
                name = data.get("username")
                if not isinstance(name,str):
                    return Response(status=400)
                peer = User.objects.filter(username=name, is_active=True, clan_seat__isnull=True).first()
                if not peer or not Friendship.objects.filter(
                    Q(low=me, high=peer)|Q(low=peer, high=me), status="accepted").exists():
                    return Response(status=403)
                if not clan.invites.filter(pk=peer.pk).exists():
                    clan.invites.add(peer)
                    notify([peer.pk],"Приглашение в клан",f"{me.username} приглашает в «{clan.title}».","/clans","clan_invite")
            else:
                return Response(status=403)
        else:
            return Response(status=403)
        return Response({"ok":True})

