from datetime import timedelta, timezone as fixed_zone

from django.db.models import Count, Q, Sum
from django.shortcuts import get_object_or_404
from django.utils import timezone
from drf_spectacular.utils import extend_schema
from rest_framework import serializers
from rest_framework.generics import GenericAPIView, ListAPIView
from rest_framework.pagination import PageNumberPagination
from rest_framework.permissions import IsAdminUser, IsAuthenticated
from rest_framework.response import Response

from apps.checks.models import AIReview, StudyMistake, StudyTraining, StudyWork
from apps.skills.models import SkillCategory
from apps.tasks.models import LearningReward, QuizAttempt

from .achievements import unlock_study_achievements
from .badges import badge_info
from .models import User, UserProfile
from .presence import presence_data
from .serializers import TitleSerializer
from .titles import ACHIEVEMENTS, title_info


def written_reviews():
    return AIReview.objects.filter(is_final=True, score__isnull=False).exclude(summary__startswith="Mock review for ")


def subject_row(rows, slug):
    return rows.setdefault(slug, {"slug": slug, "xp": 0, "reviews": 0, "quizzes": 0, "fixed": 0, "open": 0})


def personal_statistics(user, *, synchronize_achievements=False):
    if synchronize_achievements:
        unlock_study_achievements(user.pk)
    profile = UserProfile.objects.filter(user=user).first()
    titles = []
    if profile:
        for code, date in profile.titles.order_by("-created_at", "-pk").values_list("code", "created_at"):
            if item := title_info(code):
                titles.append({
                    **item, "earned_at": date, "source": "achievement" if code in ACHIEVEMENTS else "case",
                })

    subjects = {}
    for slug, xp in LearningReward.objects.filter(user=user, category__isnull=False).values("category__slug").annotate(
        xp=Sum("points"),
    ).values_list("category__slug", "xp"):
        subject_row(subjects, slug)["xp"] = xp

    now = timezone.now().astimezone(fixed_zone(timedelta(hours=5)))
    first = now.date() - timedelta(days=13)
    days = [{"date": first + timedelta(days=i), "correct": 0, "questions": 0, "runs": 0} for i in range(14)]
    breakdown = {}
    quiz_total = quiz_correct = quiz_runs = 0
    recent = []
    quizzes = QuizAttempt.objects.filter(user=user).order_by("-created_at", "-pk")
    for pk, slug, date, feedback in quizzes.values_list("pk", "category__slug", "created_at", "feedback").iterator():
        correct = sum(bool(item["is_correct"]) for item in feedback)
        total = len(feedback)
        if total and date <= now and date >= now - timedelta(days=14):
            index = (date.astimezone(now.tzinfo).date() - first).days
            if index >= 0:
                day = days[index]
                day["correct"] += correct
                day["questions"] += total
                day["runs"] += 1
                if index >= 7:
                    row = breakdown.setdefault(slug, {"slug": slug, "questions": 0, "correct": 0})
                    row["questions"] += total
                    row["correct"] += correct
        quiz_total += total
        quiz_correct += correct
        quiz_runs += 1
        subject_row(subjects, slug)["quizzes"] += 1
        if quiz_runs <= 6:
            recent.append({"id": pk, "kind": "quiz", "subject": slug, "date": date, "score": correct, "total": total})

    works = StudyWork.objects.filter(user=user)
    for slug, count in works.order_by().values("subject").annotate(count=Count("pk")).values_list("subject", "count"):
        subject_row(subjects, slug)["reviews"] = count
    for pk, slug, date, verdict in works.values_list("pk", "subject", "created_at", "feedback__verdict")[:6]:
        recent.append({"id": pk, "kind": "study", "subject": slug, "date": date, "verdict": verdict})

    mistakes = StudyMistake.objects.filter(work__user=user)
    fixed = pending = 0
    for row in mistakes.values("work__subject").annotate(
        fixed=Count("pk", filter=Q(fixed_by__isnull=False)), open=Count("pk", filter=Q(fixed_by__isnull=True)),
    ):
        subject_row(subjects, row["work__subject"]).update(fixed=row["fixed"], open=row["open"])
        fixed += row["fixed"]
        pending += row["open"]

    trainings = StudyTraining.objects.filter(user=user, finished_at__isnull=False)
    for pk, date, correct, total in trainings.annotate(
        correct=Count("steps", filter=Q(steps__skipped=False, steps__answer__feedback__verdict="correct")),
        total=Count("steps"),
    ).order_by("-finished_at", "-pk").values_list("pk", "finished_at", "correct", "total")[:6]:
        recent.append({"id": pk, "kind": "training", "date": date, "score": correct, "total": total})

    written = written_reviews().filter(submission__branch__user=user)
    for pk, date, verdict, score in written.order_by("-created_at", "-pk").values_list("pk", "created_at", "verdict", "score")[:6]:
        recent.append({"id": pk, "kind": "written", "date": date, "verdict": verdict, "score": score})

    names = dict(SkillCategory.objects.filter(slug__in=subjects).values_list("slug", "name"))
    for item in subjects.values():
        item["name"] = names.get(item["slug"], "")
    results = sorted(recent, key=lambda item: item["date"], reverse=True)[:8]

    return {
        "member": {
            "username": user.username, "avatar": profile.avatar.url if profile and profile.avatar else "",
            "xp": profile.xp if profile else 0, "title": title_info(profile.active_title) if profile else None,
            "badge": badge_info(profile.active_badge) if profile else None,
            "joined_at": user.date_joined, "last_activity": results[0]["date"] if results else None,
        },
        "totals": {
            "quiz_runs": quiz_runs, "quiz_correct": quiz_correct, "quiz_questions": quiz_total,
            "study_reviews": works.count(), "written_reviews": written.count(), "trainings": trainings.count(),
            "fixed": fixed, "open": pending,
        },
        "subjects": sorted(subjects.values(), key=lambda item: (-item["xp"], item["slug"])),
        "titles": titles,
        "results": results,
        "weekly": {"days": days, "subjects": list(breakdown.values())},
    }


class PersonalStatisticsSerializer(serializers.Serializer):
    weekly = serializers.DictField()
    member = serializers.DictField()
    totals = serializers.DictField(child=serializers.IntegerField())
    subjects = serializers.ListField(child=serializers.DictField())
    titles = serializers.ListField(child=serializers.DictField())
    results = serializers.ListField(child=serializers.DictField())


class PersonalStatisticsView(GenericAPIView):
    serializer_class = PersonalStatisticsSerializer
    permission_classes = [IsAuthenticated]

    def get(self, request):
        return Response(personal_statistics(request.user, synchronize_achievements=True))


class PeriodSerializer(serializers.Serializer):
    period = serializers.ChoiceField(choices=("7", "30", "all"), default="7")


class SiteStatisticsSerializer(serializers.Serializer):
    activity = serializers.ListField(child=serializers.DictField())
    totals = serializers.DictField(child=serializers.IntegerField())
    subjects = serializers.ListField(child=serializers.DictField())


class SiteStatisticsView(GenericAPIView):
    serializer_class = SiteStatisticsSerializer
    permission_classes = [IsAdminUser]

    @extend_schema(parameters=[PeriodSerializer])
    def get(self, request):
        form = PeriodSerializer(data=request.query_params)
        form.is_valid(raise_exception=True)
        period = form.validated_data["period"]
        start = timezone.now() - timedelta(days=int(period)) if period != "all" else None

        registrations = User.objects.all()
        quizzes = QuizAttempt.objects.all()
        reviews = StudyWork.objects.all()
        written = written_reviews()
        trainings = StudyTraining.objects.filter(finished_at__isnull=False)
        if start is not None:
            registrations = registrations.filter(date_joined__gte=start)
            quizzes = quizzes.filter(created_at__gte=start)
            reviews = reviews.filter(created_at__gte=start)
            written = written.filter(created_at__gte=start)
            trainings = trainings.filter(finished_at__gte=start)

        active = quizzes.order_by().values_list("user_id", flat=True).union(
            reviews.order_by().values_list("user_id", flat=True),
            trainings.order_by().values_list("user_id", flat=True),
            written.order_by().values_list("submission__branch__user_id", flat=True),
        )
        subjects = {}
        for slug, count in quizzes.order_by().values("category__slug").annotate(
            count=Count("pk"),
        ).values_list("category__slug", "count"):
            subjects[slug] = count
        for slug, count in reviews.order_by().values("subject").annotate(count=Count("pk")).values_list("subject", "count"):
            subjects[slug] = subjects.get(slug, 0) + count
        names = dict(SkillCategory.objects.filter(slug__in=subjects).values_list("slug", "name"))
        from apps.tasks.models import LiveQuiz, PracticeAttempt
        live = LiveQuiz.objects.all()
        completed = PracticeAttempt.objects.filter(finished_at__isnull=False)
        if start is not None:
            live = live.filter(created_at__gte=start)
            completed = completed.filter(finished_at__gte=start)
        activity = []
        for key, rows, field in [
            ("quiz", quizzes, "user_id"), ("reviews", reviews, "user_id"),
            ("training", trainings, "user_id"), ("written", written, "submission__branch__user_id"),
            ("live", live, "group__owner_id"), ("practice", completed, "user_id"),
        ]:
            activity.append(dict(key=key, **rows.aggregate(events=Count("pk"), people=Count(field, distinct=True))))
        return Response({
            "activity": sorted(activity, key=lambda row: (-row["people"], -row["events"])),
            "totals": {
                "users": User.objects.count(), "registrations": registrations.count(), "active": active.count(),
                "quiz_runs": quizzes.count(), "study_reviews": reviews.count(), "written_reviews": written.count(),
                "trainings": trainings.count(),
            },
            "subjects": [
                {"slug": slug, "name": names.get(slug, ""), "count": count}
                for slug, count in sorted(subjects.items(), key=lambda item: (-item[1], item[0]))[:8]
            ],
        })


class StatisticsSearchSerializer(serializers.Serializer):
    q = serializers.CharField(max_length=150, allow_blank=True, default="")


class StatisticsUserSerializer(serializers.ModelSerializer):
    class Meta:
        model = User
        fields = ("id", "username")


class StatisticsUserSearchView(GenericAPIView):
    serializer_class = StatisticsUserSerializer
    permission_classes = [IsAdminUser]

    @extend_schema(operation_id="statistics_admin_search_users", parameters=[StatisticsSearchSerializer], responses=StatisticsUserSerializer(many=True))
    def get(self, request):
        form = StatisticsSearchSerializer(data=request.query_params)
        form.is_valid(raise_exception=True)
        query = form.validated_data["q"]
        matches = User.objects.filter(username__icontains=query).order_by("username")[:20] if query else User.objects.none()
        return Response(self.get_serializer(matches, many=True).data)


class StatisticsDirectoryUserSerializer(StatisticsUserSerializer):
    online = serializers.SerializerMethodField()
    last_seen_at = serializers.SerializerMethodField()

    def get_online(self, user) -> bool:
        return presence_data(user, timezone.now())["online"]

    def get_last_seen_at(self, user) -> str | None:
        return serializers.DateTimeField().to_representation(user.last_seen_at or user.last_login)

    class Meta(StatisticsUserSerializer.Meta):
        fields = ("id", "username", "online", "last_seen_at")


class StatisticsUserDirectoryPagination(PageNumberPagination):
    page_size = 25


class StatisticsUserDirectoryView(ListAPIView):
    serializer_class = StatisticsDirectoryUserSerializer
    permission_classes = [IsAdminUser]
    pagination_class = StatisticsUserDirectoryPagination
    queryset = User.objects.only("id", "username", "is_active", "last_seen_at", "last_login").order_by("username", "pk")

    def list(self, request, *args, **kwargs):
        response = super().list(request, *args, **kwargs)
        response["Cache-Control"] = "no-store"
        return response


class StatisticsUserDetailView(GenericAPIView):
    serializer_class = PersonalStatisticsSerializer
    permission_classes = [IsAdminUser]

    def get(self, request, pk):
        return Response(personal_statistics(get_object_or_404(User, pk=pk)))
