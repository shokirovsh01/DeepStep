from rest_framework import serializers

from apps.checks.images import PhotoField

from .models import BranchComment, BranchLike, SolutionBranch, SubmissionVersion


class BranchCommentSerializer(serializers.ModelSerializer):
    username = serializers.CharField(source="user.username", read_only=True)

    class Meta:
        model = BranchComment
        fields = ["id", "username", "content", "created_at"]
        read_only_fields = ["id", "username", "created_at"]


class SolutionBranchSerializer(serializers.ModelSerializer):
    username = serializers.CharField(source="user.username", read_only=True)
    likes_count = serializers.IntegerField(source="likes.count", read_only=True)
    comments_count = serializers.IntegerField(source="comments.count", read_only=True)

    class Meta:
        model = SolutionBranch
        fields = [
            "id",
            "title",
            "approach_summary",
            "is_public",
            "is_active",
            "challenge",
            "user",
            "username",
            "likes_count",
            "comments_count",
            "created_at",
        ]
        read_only_fields = ["id", "challenge", "user", "created_at"]


class SubmissionVersionSerializer(serializers.ModelSerializer):
    solution_photo = PhotoField(write_only=True, required=False)
    keep_previous_photo = serializers.BooleanField(write_only=True, required=False)
    has_solution_photo = serializers.SerializerMethodField()

    def get_has_solution_photo(self, obj) -> bool:
        return bool(obj.solution_photo)

    def validate(self, attrs):
        previous = attrs.get("revised_from")
        keep_photo = attrs.pop("keep_previous_photo", False)
        if previous and previous.branch_id != self.context["branch"].pk:
            raise serializers.ValidationError({"revised_from": "Choose a version from this branch."})
        if keep_photo and not attrs.get("solution_photo"):
            if not previous or not previous.solution_photo:
                raise serializers.ValidationError({"keep_previous_photo": "No previous photo to keep."})
            attrs["solution_photo"] = previous.solution_photo
        if not attrs.get("code_or_answer", "").strip() and not attrs.get("solution_photo"):
            raise serializers.ValidationError("Enter an answer or attach a photo.")
        return attrs

    class Meta:
        model = SubmissionVersion
        fields = [
            "id",
            "version_number",
            "code_or_answer",
            "solution_photo",
            "has_solution_photo",
            "revised_from",
            "keep_previous_photo",
            "notes",
            "status",
            "created_at",
        ]
        read_only_fields = ["id", "version_number", "created_at"]
