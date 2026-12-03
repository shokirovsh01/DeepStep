from django.shortcuts import get_object_or_404
from django.utils import timezone
from drf_spectacular.utils import extend_schema
from rest_framework import serializers, status
from rest_framework.generics import GenericAPIView
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from apps.checks.models import StudyWork
from apps.skills.models import SkillCategory
from apps.tasks.models import Challenge, QuizAttempt
from apps.tasks.quiz import QuizTopicSerializer

from .models import LearningBookmark, LearningGoal


class BookmarkSerializer(serializers.ModelSerializer):
    class Meta:
        model = LearningBookmark
        fields = ("id", "kind", "target", "label")
        read_only_fields = ("id",)
        extra_kwargs = {"label": {"required": False}}


class BookmarkLabelSerializer(serializers.Serializer):
    label = serializers.CharField(max_length=140, allow_blank=True)


class BookmarksView(GenericAPIView):
    permission_classes = [IsAuthenticated]
    serializer_class = BookmarkSerializer

    @extend_schema(responses=BookmarkSerializer(many=True))
    def get(self, request):
        items = LearningBookmark.objects.filter(user=request.user)
        kind, target = request.query_params.get("kind"), request.query_params.get("target")
        if kind is not None or target is not None:
            items = items.filter(kind=kind, target=target)
        return Response(self.get_serializer(items, many=True).data)

    def post(self, request):
        form = self.get_serializer(data=request.data)
        form.is_valid(raise_exception=True)
        kind, target = form.validated_data["kind"], form.validated_data["target"]
        if kind == "challenge":
            item = get_object_or_404(Challenge, slug=target, is_published=True)
            label = item.title[:140]
        else:
            if not target.isascii() or not target.isdecimal() or len(target) > 18:
                raise serializers.ValidationError({"target": "Invalid review ID."})
            item = get_object_or_404(StudyWork, pk=int(target), user=request.user)
            target = str(item.pk)
            label = ""
        bookmark, _ = LearningBookmark.objects.get_or_create(
            user=request.user, kind=kind, target=target,
            defaults={"label": form.validated_data.get("label", label)},
        )
        return Response(self.get_serializer(bookmark).data)


class BookmarkDetailView(GenericAPIView):
    permission_classes = [IsAuthenticated]
    serializer_class = BookmarkLabelSerializer

    @extend_schema(responses=BookmarkSerializer)
    def patch(self, request, pk):
        form = self.get_serializer(data=request.data)
        form.is_valid(raise_exception=True)
        item = get_object_or_404(LearningBookmark, user=request.user, pk=pk)
        item.label = form.validated_data["label"]
        item.save(update_fields=["label"])
        return Response(BookmarkSerializer(item).data)

    def delete(self, request, pk):
        get_object_or_404(LearningBookmark, user=request.user, pk=pk).delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class GoalInputSerializer(serializers.Serializer):
    slug = serializers.SlugField()
    target = serializers.IntegerField(min_value=3, max_value=50)


class GoalSerializer(serializers.Serializer):
    category = QuizTopicSerializer()
    target = serializers.IntegerField()
    progress = serializers.IntegerField()
    started_at = serializers.DateTimeField()


def goal_status(goal):
    quizzes = QuizAttempt.objects.filter(
        user_id=goal.user_id, category=goal.category, created_at__gt=goal.started_at,
    ).count()
    reviews = StudyWork.objects.filter(
        user_id=goal.user_id, subject=goal.category.slug, created_at__gt=goal.started_at,
    ).count()
    return GoalSerializer({
        "category": goal.category, "target": goal.target, "progress": quizzes + reviews,
        "started_at": goal.started_at,
    }).data


class LearningGoalView(GenericAPIView):
    permission_classes = [IsAuthenticated]
    serializer_class = GoalInputSerializer

    @extend_schema(responses=GoalSerializer(allow_null=True))
    def get(self, request):
        goal = LearningGoal.objects.filter(user=request.user).select_related("category").first()
        return Response(goal_status(goal) if goal else None)

    @extend_schema(responses=GoalSerializer)
    def put(self, request):
        form = self.get_serializer(data=request.data)
        form.is_valid(raise_exception=True)
        category = get_object_or_404(
            SkillCategory.objects.filter(quiz_questions__is_published=True).distinct(),
            slug=form.validated_data["slug"],
        )
        target = form.validated_data["target"]
        goal, created = LearningGoal.objects.get_or_create(user=request.user, defaults={"category": category, "target": target})
        if not created:
            if goal.category_id != category.pk:
                goal.category = category
                goal.started_at = timezone.now()
            goal.target = target
            goal.save(update_fields=["category", "started_at", "target"])
        return Response(goal_status(goal))
