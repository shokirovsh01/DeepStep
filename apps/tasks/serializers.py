from rest_framework import serializers

from apps.skills.serializers import SkillSerializer

from .models import Challenge, EvaluationCriterion


class EvaluationCriterionSerializer(serializers.ModelSerializer):
    class Meta:
        model = EvaluationCriterion
        fields = ["id", "title", "description", "max_score"]


class ChallengeSerializer(serializers.ModelSerializer):
    skills = SkillSerializer(many=True, read_only=True)

    class Meta:
        model = Challenge
        fields = ["id", "title", "slug", "difficulty", "skills", "created_at"]


class ChallengeDetailSerializer(ChallengeSerializer):
    criteria = EvaluationCriterionSerializer(many=True, read_only=True)

    class Meta(ChallengeSerializer.Meta):
        fields = ChallengeSerializer.Meta.fields + ["description", "criteria"]
