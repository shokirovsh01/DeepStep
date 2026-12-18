from collections import Counter, defaultdict
from datetime import datetime, time, timedelta

from django.db.models import Q, Sum
from django.utils import timezone
from server import contracts
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.tasks.models import ChessMatch, QuizAttempt
from .models import ClanSeat, LeagueEntry, Orbit
from .orbit import ZONE


def period(start):
    return datetime.combine(start, time.min, ZONE)


def standings(entries, points, me):
    ordered = sorted(entries, key=lambda uid: (-points[uid], uid))
    rows = []
    for index, uid in enumerate(ordered):
        if not index or points[uid] != points[ordered[index-1]]:
            rank = index + 1
        if index < 20 or uid == me:
            rows.append(dict(rank=rank, name=entries[uid].user.username,
                             points=points[uid], mine=uid == me))
    return rows


@contracts.league
class LeagueView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        return self.snapshot(request.user)

    def post(self, request):
        action = request.data.get("action") if isinstance(request.data, dict) else None
        if not isinstance(action, str):
            return Response(status=400)
        return self.snapshot(request.user, action)

    def snapshot(self, user, action=None):
        today = timezone.localdate(timezone=ZONE)
        monday = today - timedelta(days=today.weekday())
        month = today.replace(day=1)
        end = period(today + timedelta(days=1))
        if action == "join":
            team = ClanSeat.objects.filter(user=user).values_list("clan_id", flat=True).first()
            LeagueEntry.objects.get_or_create(user=user, week=monday, defaults={"team_id": team})
        entries = {row.user_id: row for row in LeagueEntry.objects.filter(
            week=monday, user__is_active=True).select_related("user", "team")}
        me = entries.get(user.pk)
        quizzes = QuizAttempt.objects.filter(created_at__lt=end, xp_earned__gt=0)
        xp = Counter(dict(quizzes.filter(user_id__in=entries, created_at__gte=period(monday))
                          .order_by().values("user_id").annotate(total=Sum("xp_earned"))
                          .values_list("user_id", "total")))
        opponents = defaultdict(set)
        games = ChessMatch.objects.filter(updated_at__gte=period(monday), updated_at__lt=end,
            guest__isnull=False).filter(Q(host_id__in=entries, result="w") | Q(guest_id__in=entries, result="b"))
        for white, black, result in games.values_list("host_id", "guest_id", "result"):
            winner, loser = (white, black) if result == "w" else (black, white)
            opponents[winner].add(loser)
        wins = Counter({uid:len(players) for uid, players in opponents.items()})
        personal = quizzes.filter(user=user)
        season = personal.filter(created_at__gte=period(month)).aggregate(n=Sum("xp_earned"))["n"] or 0
        daily = personal.filter(created_at__gte=period(today)).aggregate(n=Sum("xp_earned"))["n"] or 0
        team = me.team if me else None
        crew = [uid for uid, entry in entries.items() if team and entry.team_id == team.pk]
        orbit, _ = Orbit.objects.get_or_create(user=user)
        state = orbit.state.copy()
        paid = state.get("league_rewards", {})
        rewards = {}

        def add(key, start, value, goal, amount, eligible=True):
            rewards[key] = dict(progress=min(value, goal), goal=goal, amount=amount,
                                period=str(start), claimed=paid.get(key)==str(start),
                                ready=value>=goal and eligible)

        for threshold, bonus in [(5,5),(20,10),(50,20),(100,40),(200,80)]:
            add(str(threshold), month, season, threshold, bonus)
        add("boss", today, daily, 10, 6)
        if team:
            add("team", monday, sum(xp[u] for u in crew), 60, 25,
                xp[user.pk]>0 and sum(xp[u]>0 for u in crew)>=2)
        subjects = personal.filter(created_at__gte=period(monday)).order_by().values("category_id").distinct().count()
        contributors = sum(xp[uid] >= 10 for uid in crew)
        add("mirage", monday, subjects, 4, 15)
        if team:
            add("atlas", monday, sum(xp[uid] for uid in crew), 90, 35,
                contributors >= 3 and xp[user.pk] >= 10)
        wardrobe = state.setdefault("wardrobe", ["scout", "bare"])
        for ship in ("mirage", "atlas"):
            if ship in rewards:
                rewards[ship]["owned"] = ship in wardrobe
        if action not in (None, "join"):
            item = rewards.get(action)
            if not item or not item["ready"]:
                return Response(status=400)
            if not item["claimed"]:
                if action in ("mirage", "atlas") and action not in wardrobe:
                    wardrobe.append(action)
                    item["owned"] = True
                state["credits"] = state.get("credits", 0) + item["amount"]
                state["league_rewards"] = {**paid, action:item["period"]}
                if not Orbit.objects.filter(pk=orbit.pk, version=orbit.version).update(
                        state=state, version=orbit.version+1):
                    return Response(status=409)
                item["claimed"] = True
        return Response(dict(joined=bool(me), count=len(entries), week=monday,
            contributors=contributors, contribution=xp[user.pk] if team else 0,
            team=team.title if team else None, season=season, rewards=rewards,
            study=standings(entries, xp, user.pk), chess=standings(entries, wins, user.pk)),
            headers={"Cache-Control":"private, no-store"})
