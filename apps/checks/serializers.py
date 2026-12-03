from rest_framework import serializers

from .models import AIReview, CriterionFeedback


class HealthCheckSerializer(serializers.Serializer):
    status = serializers.CharField()
    project = serializers.CharField()


class CriterionFeedbackSerializer(serializers.ModelSerializer):
    criterion_title = serializers.CharField(source="criterion.title", read_only=True)
    criterion_max_score = serializers.IntegerField(
        source="criterion.max_score", read_only=True
    )

    class Meta:
        model = CriterionFeedback
        fields = ["id", "criterion", "criterion_title", "criterion_max_score", "passed", "comment"]


class AIReviewSerializer(serializers.ModelSerializer):
    criterion_feedbacks = CriterionFeedbackSerializer(many=True, read_only=True)

    class Meta:
        model = AIReview
        fields = [
            "id",
            "submission",
            "summary",
            "verdict",
            "strengths",
            "improvements",
            "next_step_hint",
            "score",
            "xp_earned",
            "criterion_feedbacks",
            "created_at",
        ]
