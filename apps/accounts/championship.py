from collections import defaultdict
from random import Random

from django.db import IntegrityError, transaction
from django.db.models import DateField, OuterRef, Subquery, Sum
from django.db.models.functions import Coalesce, TruncMonth
from django.utils import timezone
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.tasks.models import QuizAttempt
from .models import Championship, Contestant
from .orbit import ZONE

DIVISIONS = ("Бронза", "Серебро", "Золото", "Алмаз")


def paper(month, uid):
    rng = Random(f"{month}-{uid}")
    questions = []
    for a,b,c in zip(rng.sample(range(5,19),2), rng.sample(range(2,10),2), rng.sample(range(3,13),2)):
        questions.extend([
            (f"{a} + {b} × {c}", a+b*c),
            (f"x × {b} + {c} = {a*b+c}. Найди x", a),
            (f"Сколько минут в {b} ч {a} мин?", b*60+a),
            (f"Продолжи ряд с равным шагом · {c}, {c+b}, {c+2*b}, …", c+3*b),
            (f"Периметр прямоугольника со сторонами {a} и {c}", 2*(a+c)),
        ])
    return questions


def division(previous):
    if not previous:
        return 0
    mark = previous.exam or 0
    return max(0, min(3, previous.division + (mark >= 8) - (mark < 5)))


def awards(row):
    mark = row.exam or 0
    medals = []
    if row.xp >= 100:
        medals.append("Сотня XP")
    if mark >= 5:
        medals.append("Экзамен сдан")
    if mark >= 8:
        medals.append("Отличник")
    if mark == 10:
        medals.append("Идеальный полёт")
    title = "Магистр орбиты" if mark == 10 and row.xp >= 300 else "Безошибочный" if mark == 10 else ""
    return medals, title


def snapshot(user, month):
    totals = (QuizAttempt.objects.filter(user_id=OuterRef("player_id"), xp_earned__gt=0)
              .annotate(m=TruncMonth("created_at", tzinfo=ZONE, output_field=DateField()))
              .filter(m=OuterRef("season__month")).order_by()
              .values("user_id").annotate(total=Sum("xp_earned")).values("total"))
    rows = (Contestant.objects.filter(season__month__lte=month, player__is_active=True)
            .select_related("player", "season").annotate(xp=Coalesce(Subquery(totals), 0))
            .order_by("-season__month", "pk"))
    current, history, records = [], [], []
    champions = {}
    groups = {key: defaultdict(int) for key in ("school", "city", "region")}
    me = None
    for row in rows:
        medals, title = awards(row)
        score = row.xp + 10*(row.exam or 0)
        entry = dict(name=row.player.username, points=score, month=str(row.season.month)[:7],
                     division=DIVISIONS[row.division], title=title)
        if score:
            records.append(entry)
        if row.player_id == user.pk:
            history.append(dict(entry, medals=medals, exam=row.exam, xp=row.xp))
        if row.season.month != month:
            if score:
                winners = champions.setdefault(row.season.month, [])
                if not winners or winners[0]["points"] < score:
                    winners[:] = [entry]
                elif winners[0]["points"] == score:
                    winners.append(entry)
            continue
        if row.player_id == user.pk:
            me = row
        current.append(entry)
        for key in groups:
            label = getattr(row, key)
            if label:
                groups[key][label] += score

    def top(items):
        return sorted(items, key=lambda x: -x["points"])[:20]

    match = None
    if me and me.seat is not None:
        start = me.seat//10*10
        teams = [[], []]
        for p in rows:
            if p.season_id == me.season_id and p.seat is not None and start <= p.seat < start+10:
                teams[p.seat%2].append(dict(name=p.player.username, mark=p.exam))
        match = dict(teams=teams, side=me.seat%2, number=start//10+1)
    return dict(month=month, joined=bool(me), history=history, leaders=top(current),
                records=top(records), hall=[w for team in champions.values() for w in team],
                groups={k: top([dict(name=name, points=v) for name,v in g.items()]) for k,g in groups.items()},
                exam=[q for q,_ in paper(month,user.pk)] if me and me.exam is None else [],
                nextDivision=DIVISIONS[division(me)] if me else None, match=match)


from drf_spectacular.utils import extend_schema, extend_schema_view


@extend_schema_view(get=extend_schema(responses={200: dict,404: None}), post=extend_schema(request=dict,responses={200: dict}))
class ChampionshipView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        month = timezone.localdate(timezone=ZONE).replace(day=1)
        return Response(snapshot(request.user,month), headers={"Cache-Control":"private, no-store"})

    def post(self, request):
        data = request.data
        month = timezone.localdate(timezone=ZONE).replace(day=1)
        if not isinstance(data,dict) or data.get("month") != str(month):
            return Response(status=409)
        action = data.get("action")
        try:
            with transaction.atomic():
                if action == "join":
                    labels = {}
                    for key,limit in (("school",80),("city",60),("region",60)):
                        value = data.get(key,"")
                        if not isinstance(value,str) or len(value)>limit:
                            return Response(status=400)
                        labels[key] = " ".join(value.split()).casefold()
                    season,_ = Championship.objects.get_or_create(month=month)
                    prev = Contestant.objects.filter(player=request.user,season__month__lt=month).order_by("-season__month").first()
                    Contestant.objects.create(season=season,player=request.user,division=division(prev),**labels)
                elif action in ("exam","queue"):
                    season = Championship.objects.select_for_update().filter(month=month).first()
                    row = Contestant.objects.select_for_update().filter(season=season,player=request.user).first()
                    if not row:
                        return Response(status=403)
                    if action == "exam":
                        answers = data.get("answers")
                        if row.exam is not None:
                            return Response(status=409)
                        if not isinstance(answers,list) or len(answers)!=10 or any(type(x) is not int for x in answers):
                            return Response(status=400)
                        score = sum(x==q[1] for x,q in zip(answers,paper(month,request.user.pk)))
                        if not Contestant.objects.filter(pk=row.pk,exam=None).update(exam=score):
                            return Response(status=409)
                    else:
                        if row.seat is not None or row.exam is not None:
                            return Response(status=409)
                        row.seat = season.seats
                        row.save(update_fields=["seat"])
                        season.seats += 1
                        season.save(update_fields=["seats"])
                else:
                    return Response(status=400)
        except IntegrityError:
            return Response(status=409)
        return self.get(request)
