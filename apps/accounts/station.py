from django.db import transaction
from django.utils.timezone import now
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from . import economy
from .fleet import ROUTES
from .models import Orbit, StationVisit


class Station(APIView):
    permission_classes = [IsAuthenticated]

    @transaction.atomic
    def post(self, request):
        user, body = request.user, request.data
        economy.require(isinstance(body, dict))
        deck = body.get("deck")
        if deck == "exit":
            StationVisit.objects.filter(user=user).update(seen=0, signal="")
            return Response({"left": True})
        economy.require(deck in ("bridge", "hangar", "market"))
        signal, theme = body.get("signal", ""), body.get("theme")
        economy.require(signal in ("", "hello", "trade", "flight"))
        economy.require(theme in (None, "aurora", "sunset", "ion"))
        orbit, _ = Orbit.objects.get_or_create(user=user)
        nav = orbit.state.get("navigation", {})
        sector = nav.get("at", 0)
        if nav.get("trip"):
            StationVisit.objects.filter(user=user).update(seen=0, signal="")
            return Response({"flying": True}, headers={"Cache-Control": "no-store"})
        stamp = int(now().timestamp())
        fields = dict(deck=deck, sector=sector, signal=signal, seen=stamp)
        if theme:
            fields["theme"] = theme
        visit, _ = StationVisit.objects.update_or_create(user=user, defaults=fields)
        peers = economy.friends(user.pk)
        rooms = {uid: room for room, (uid, _) in peers.items()}
        visitors = StationVisit.objects.filter(user_id__in=rooms, seen__gt=stamp-30, sector=sector)
        active = {v.user_id: v for v in visitors}
        people = []
        for uid, state in Orbit.objects.filter(user_id__in=active).values_list("user_id","state"):
            pos = state.get("navigation", {})
            if pos.get("trip") or pos.get("at", 0) != sector:
                continue
            v = active[uid]
            room = rooms[uid]
            people.append(dict(room=room, name=peers[room][1], deck=v.deck,
                               theme=v.theme, signal=v.signal))
        return Response(dict(sector=sector, name=ROUTES[sector][0], people=people,
                             theme=visit.theme), headers={"Cache-Control":"private, no-store"})
