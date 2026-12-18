from datetime import timedelta

from django.db import transaction
from django.db.models import Count
from django.shortcuts import get_object_or_404
from django.utils import timezone
from drf_spectacular.utils import extend_schema
from rest_framework import serializers
from rest_framework.generics import GenericAPIView
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from apps.tasks.models import QuizAttempt
from .models import CourseSeat, MicroCourse, User
from .presence import ONLINE_WINDOW


class MicroLesson(serializers.Serializer):
    text = serializers.CharField(max_length=3000)
    question = serializers.CharField(max_length=300)
    answer = serializers.CharField(max_length=150)


class UniverseAction(serializers.Serializer):
    action = serializers.ChoiceField(choices=["create", "publish", "hide", "join", "answer"])
    title = serializers.CharField(max_length=100, required=False)
    lessons = MicroLesson(many=True, min_length=1, max_length=12, required=False)
    code = serializers.UUIDField(required=False)
    index = serializers.IntegerField(min_value=0, required=False)
    answer = serializers.CharField(max_length=150, required=False)

    def validate(self, attrs):
        fields = {"create": ["title", "lessons"], "answer": ["code", "index", "answer"]}
        if not all(k in attrs for k in fields.get(attrs["action"], ["code"])):
            raise serializers.ValidationError({"detail": "Заполни все поля."})
        return attrs


def portrait(user):
    topics = {}
    for name, answers in QuizAttempt.objects.filter(user=user).values_list("category__name", "feedback")[:50]:
        row = topics.setdefault(name, {"name": name, "right": 0, "total": 0})
        row["total"] += len(answers)
        row["right"] += sum(bool(a.get("is_correct")) for a in answers)
    return sorted((r for r in topics.values() if r["total"]), key=lambda r: r["right"]/r["total"])


def course_info(course, done):
    data = dict(title=course.title, code=str(course.code), published=course.published,
                count=len(course.lessons), done=done)
    if course.published and done < len(course.lessons):
        lesson = course.lessons[done]
        data.update(text=lesson["text"], question=lesson["question"])
    return data


class Universe(GenericAPIView):
    permission_classes = [IsAuthenticated]
    serializer_class = UniverseAction

    @extend_schema(responses={200: {"type": "object"}})
    def get(self, request):
        now = timezone.now()
        recent = QuizAttempt.objects.filter(created_at__gte=now-timedelta(hours=1))
        data = {"online": User.objects.filter(is_active=True, last_seen_at__gte=now-ONLINE_WINDOW).count(),
                "topics": list(recent.values("category__name").annotate(rounds=Count("pk")).order_by("-rounds")[:6]),
                "rounds": recent.count()}
        if "live" not in request.query_params:
            seats = CourseSeat.objects.filter(learner=request.user).select_related("course").order_by("-pk")
            own = MicroCourse.objects.filter(owner=request.user).annotate(students=Count("courseseat")).order_by("-pk")
            data.update(twin=portrait(request.user),
                        library=[course_info(s.course, s.completed) for s in seats],
                        own=[dict(course_info(c, 0), students=c.students) for c in own])
        return Response(data, headers={"Cache-Control": "no-store"})

    @extend_schema(responses={200: {"type": "object"}})
    @transaction.atomic
    def post(self, request):
        form = self.get_serializer(data=request.data)
        form.is_valid(raise_exception=True)
        d = form.validated_data
        action = d["action"]
        user = request.user
        if action == "create":
            if MicroCourse.objects.filter(owner=user).count() >= 50:
                return Response({"detail": "Достигнут лимит в 50 курсов."}, status=400)
            c = MicroCourse.objects.create(owner=user, title=d["title"], lessons=d["lessons"])
            return Response({"code": str(c.code)})
        courses = MicroCourse.objects.select_for_update()
        if action in ("publish", "hide"):
            course = get_object_or_404(courses, code=d["code"], owner=user)
            course.published = action == "publish"
            course.save(update_fields=["published"])
        else:
            course = get_object_or_404(courses, code=d["code"], published=True)
            if action == "join":
                CourseSeat.objects.get_or_create(course=course, learner=user)
            else:
                seat = get_object_or_404(CourseSeat, course=course, learner=user)
                if seat.completed != d["index"] or seat.completed >= len(course.lessons):
                    return Response({"detail": "Прогресс изменился. Обнови страницу."}, status=409)
                if course.lessons[seat.completed]["answer"].casefold() != d["answer"].casefold():
                    return Response({"detail": "Попробуй ещё раз. Проверь ответ по тексту урока."}, status=400)
                CourseSeat.objects.filter(pk=seat.pk, completed=seat.completed).update(completed=seat.completed+1)
        return Response({"ok": True})
