from collections import Counter
from datetime import timedelta
from django.db import transaction
from django.utils import timezone
from drf_spectacular.utils import extend_schema
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from apps.tasks.models import QuizAttempt, QuizQuestion
from .models import ClanSeat, Orbit
from .orbit import ZONE
from .voice import ice_servers
from uuid import uuid4


class PersonalView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(responses={200: {"type": "object"}})
    def get(self, request):
        if request.query_params.get("check") == "voice":
            return Response({"ice": ice_servers(uuid4().hex)}, headers={"Cache-Control": "no-store"})
        counts, errors, latest = Counter(), Counter(), {}
        attempts = QuizAttempt.objects.filter(user=request.user).select_related("category").order_by("-created_at", "-pk")[:100]
        for attempt in attempts:
            for item in attempt.feedback:
                if not isinstance(item, dict) or "is_correct" not in item or not isinstance(item.get("question_id"), int):
                    continue
                name = attempt.category.name
                counts[name] += 1
                errors[name] += int(not item["is_correct"])
                latest.setdefault(item["question_id"], item["is_correct"])
        ids = [pk for pk, correct in latest.items() if not correct][:150]
        rows = QuizQuestion.objects.filter(is_published=True).select_related("category").in_bulk(ids)
        questions = [dict(id=q.pk, topic=q.category.name, text=q.prompt,
                          options=[q.option_a,q.option_b,q.option_c,q.option_d],
                          correct=q.correct_index, explanation=q.explanation)
                     for pk in ids if (q := rows.get(pk))]
        topics = [dict(name=k, count=v, errors=errors[k]) for k,v in counts.items()]
        topics.sort(key=lambda t: (-t["errors"]/t["count"], -t["errors"]))
        return Response(dict(topics=topics, questions=questions), headers={"Cache-Control":"private, no-store"})


def puzzles(day):
    n = day.toordinal() % 37 + 4
    values = [n, n+3, n-2, n, 2*n]
    table = "scores(x) = " + str(values) + "\n"
    return [
        ("SQL", table+"SELECT SUM(x) FROM scores WHERE x > "+str(n), 3*n+3),
        ("Python", f"print(sum(range(1, {n}, 2)))", sum(range(1,n,2))),
        ("SQL", table+"SELECT COUNT(DISTINCT x) FROM scores WHERE x >= "+str(n), 3),
        ("Python", f"a = {values}\nprint(a[-1] - a[1] // 2)", 2*n-(n+3)//2),
    ]


class ContestView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(responses={200: {"type":"object"}})
    def get(self, request):
        return self.snapshot(request.user)

    @extend_schema(request={"application/json":{"type":"object","required":["day","index","answer"],
        "properties":{"day":{"type":"string"},"index":{"type":"integer"},"answer":{"type":"integer"}}}},
        responses={200:{"type":"object"},400:None,403:None,409:None})
    @transaction.atomic
    def post(self, request):
        return self.snapshot(request.user, request.data, True)

    def snapshot(self, user, data=None, submit=False):
        today = timezone.localdate(timezone=ZONE)
        week = str(today-timedelta(days=today.weekday()))
        tasks = puzzles(today)
        seat = ClanSeat.objects.filter(user=user).select_related("clan").first()
        if submit:
            if not seat:
                return Response(status=403)
            if not isinstance(data,dict) or type(data.get("index")) is not int or not 0 <= data["index"] < len(tasks) or type(data.get("answer")) is not int:
                return Response(status=400)
            if data.get("day") != str(today):
                return Response(status=409)
            orbit, _ = Orbit.objects.select_for_update().get_or_create(user=user)
            entry = orbit.state.get("contest", {})
            if entry.get("week") != week:
                entry = dict(week=week, clan=seat.clan_id, results={})
            if entry["clan"] != seat.clan_id:
                return Response(status=409)
            i = data["index"]
            entry["results"].setdefault(f"{today}:{i}", data["answer"] == tasks[i][2])
            orbit.state["contest"] = entry
            orbit.version += 1
            orbit.save(update_fields=["state","version"])
        scores = Counter()
        mine, locked = {}, False
        for uid, record in Orbit.objects.filter(state__contest__week=week).values_list("user_id","state__contest"):
            scores[record["clan"]] += sum(record["results"].values())
            if uid == user.pk:
                mine = record["results"]
                locked = bool(seat and seat.clan_id != record["clan"])
        from .models import Clan
        clans = Clan.objects.in_bulk(scores)
        ranking = [dict(name=clans[pk].title, points=points) for pk,points in scores.most_common() if pk in clans]
        return Response(dict(day=str(today), team=seat.clan.title if seat else None, locked=locked,
            ranking=ranking[:30], tasks=[dict(lang=l, code=c, result=mine.get(f"{today}:{i}"))
            for i,(l,c,_) in enumerate(tasks)]), headers={"Cache-Control":"no-store"})
