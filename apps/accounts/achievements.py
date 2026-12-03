from uuid import uuid4

from django.db.models import Count, Q
from rest_framework import serializers
from rest_framework.generics import GenericAPIView
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from apps.checks.models import StudyMistake, StudyTraining, StudyWork

from .models import TitleUnlock, UserProfile
from .serializers import TitleSerializer
from .titles import ACHIEVEMENTS, title_info


def study_progress(user_id):
    by_subject = dict(
        StudyMistake.objects.filter(work__user_id=user_id, fixed_by__isnull=False)
        .values("work__subject").annotate(count=Count("pk")).values_list("work__subject", "count")
    )
    fixed = sum(by_subject.values())
    best_five = (
        StudyTraining.objects.filter(user_id=user_id, finished_at__isnull=False)
        .annotate(
            total=Count("steps"),
            correct=Count("steps", filter=Q(steps__skipped=False, steps__answer__feedback__verdict="correct")),
        )
        .filter(total=5).order_by("-correct").values_list("correct", flat=True).first()
    )
    return {
        "first_fix": fixed,
        "physics_repair": by_subject.get("physics", 0),
        "mistake_detective": fixed,
        "three_disciplines": sum(by_subject.get(subject, 0) > 0 for subject in StudyWork.SUBJECTS),
        "perfect_five": best_five or 0,
    }


def unlock_study_achievements(user_id, progress=None):
    if progress is None:
        progress = study_progress(user_id)
    qualified = [code for code, (_, target) in ACHIEVEMENTS.items() if progress[code] >= target]
    if not qualified:
        return
    profile, _ = UserProfile.objects.get_or_create(user_id=user_id)
    owned = set(profile.titles.filter(code__in=qualified).values_list("code", flat=True))
    if new_titles := [code for code in qualified if code not in owned]:
        TitleUnlock.objects.bulk_create([
            TitleUnlock(profile=profile, code=code, request_id=uuid4()) for code in new_titles
        ], ignore_conflicts=True)


class AchievementSerializer(TitleSerializer):
    current = serializers.IntegerField()
    target = serializers.IntegerField()
    earned = serializers.BooleanField()


class AchievementGallerySerializer(serializers.Serializer):
    active = TitleSerializer(allow_null=True)
    achievements = AchievementSerializer(many=True)


class AchievementGalleryView(GenericAPIView):
    serializer_class = AchievementGallerySerializer
    permission_classes = [IsAuthenticated]

    def get(self, request):
        profile, _ = UserProfile.objects.get_or_create(user=request.user)
        progress = study_progress(request.user.pk)
        unlock_study_achievements(request.user.pk, progress)
        owned = set(profile.titles.filter(code__in=ACHIEVEMENTS).values_list("code", flat=True))
        return Response({
            "active": title_info(profile.active_title),
            "achievements": [
                {
                    "code": code, "tier": tier, "current": min(progress[code], target),
                    "target": target, "earned": code in owned,
                }
                for code, (tier, target) in ACHIEVEMENTS.items()
            ],
        })
