from collections import defaultdict

from django.db import transaction
from django.shortcuts import get_object_or_404
from server import contracts
from rest_framework.views import APIView
from rest_framework.permissions import AllowAny
from rest_framework import serializers
from rest_framework.generics import GenericAPIView
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from apps.accounts.notification_events import group_recipients, notify
from .assessment import group_for_member
from .models import CourseCertificate, GroupAssignment, PracticeAttempt, PracticeSet


class LessonInput(serializers.Serializer):
    title = serializers.CharField(max_length=120)
    text = serializers.CharField(max_length=6000)
    quiz = serializers.UUIDField()


class CourseInput(serializers.Serializer):
    title = serializers.CharField(max_length=120)
    lessons = LessonInput(many=True, min_length=1, max_length=15)


class GroupCoursesView(GenericAPIView):
    permission_classes = [IsAuthenticated]
    serializer_class = CourseInput

    def get(self, request, pk):
        group = group_for_member(request.user, pk)
        owner = request.user.pk == group.owner_id
        courses = list(group.courses.order_by("-pk"))
        quizzes = {lesson["quiz"] for course in courses for lesson in course.lessons}
        attempts = PracticeAttempt.objects.filter(practice_id__in=quizzes, finished_at__isnull=False)
        if owner:
            attempts = attempts.filter(user__joined_study_groups=group)
            learners = list(group.members.order_by("username").values_list("id", "username"))
        else:
            attempts = attempts.filter(user=request.user)
            learners = [(request.user.pk, request.user.username)]
        certificates = dict(CourseCertificate.objects.filter(
            course__group=group, learner=request.user).values_list("course_id", "id"))
        done = defaultdict(set)
        for user, quiz in attempts.values_list("user_id", "practice_id"):
            done[user].add(str(quiz))
        return Response([{
            "certificate": certificates.get(course.pk),
            "id": course.pk, "title": course.title, "lessons": course.lessons,
            "progress": [{"name": name, "completed": [
                i for i, lesson in enumerate(course.lessons) if lesson["quiz"] in done[user]
            ]} for user, name in learners],
        } for course in courses], headers={"Cache-Control": "no-store"})

    @transaction.atomic
    def post(self, request, pk):
        group = group_for_member(request.user, pk, lock=True)
        if group.owner_id != request.user.pk:
            return Response(status=403)
        form = self.get_serializer(data=request.data)
        form.is_valid(raise_exception=True)
        title = form.validated_data["title"]
        lessons = form.validated_data["lessons"]
        ids = {item["quiz"] for item in lessons}
        quizzes = PracticeSet.objects.filter(pk__in=ids, owner=request.user, kind=PracticeSet.SHARED)
        if len(quizzes) != len(lessons):
            return Response({"detail": "Для каждого урока выбери отдельный свой тест."}, status=400)
        if group.courses.filter(title__iexact=title).exists():
            return Response({"detail": "В группе уже есть курс с таким названием."}, status=409)
        course = group.courses.create(title=title, lessons=form.data["lessons"])
        for quiz in quizzes:
            GroupAssignment.objects.get_or_create(group=group, practice=quiz)
        notify(group_recipients(group, request.user, include_owner=False), group.title,
               f"Новый курс «{title}»", f"/groups/{pk}#courses")
        return Response({"id": course.pk}, status=201)


@contracts.issue
class IssueCertificate(APIView):
    permission_classes = [IsAuthenticated]

    @transaction.atomic
    def post(self, request, pk, course_id):
        group = group_for_member(request.user, pk, lock=True)
        if group.owner_id == request.user.pk:
            return Response(status=403)
        course = get_object_or_404(group.courses, pk=course_id)
        quizzes = {lesson["quiz"] for lesson in course.lessons}
        finished = PracticeAttempt.objects.filter(user=request.user, practice_id__in=quizzes,
                                                   finished_at__isnull=False).count()
        if not quizzes or finished != len(course.lessons):
            return Response({"detail": "Сначала заверши все тесты курса."}, status=409)
        cert, created = CourseCertificate.objects.get_or_create(
            learner=request.user, course=course, defaults={"recipient": request.user.username})
        return Response({"id": cert.pk}, status=201 if created else 200)


@contracts.verify
class VerifyCertificate(APIView):
    permission_classes = [AllowAny]

    def get(self, request, code):
        cert = get_object_or_404(CourseCertificate.objects.select_related("course"), pk=code)
        return Response({"id": cert.pk, "recipient": cert.recipient, "course": cert.course.title,
                         "lessons": len(cert.course.lessons), "issued_at": cert.issued_at},
                        headers={"Cache-Control": "no-store", "X-Robots-Tag": "noindex"})

    def delete(self, request, code):
        if not request.user.is_authenticated:
            return Response(status=403)
        cert = get_object_or_404(CourseCertificate, pk=code, learner=request.user)
        cert.delete()
        return Response(status=204)
