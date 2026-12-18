from drf_spectacular.utils import extend_schema_field
from rest_framework import serializers

from .badges import badge_info
from .models import Note, Notification, User, UserProfile
from .titles import title_info


class RegisterSerializer(serializers.ModelSerializer):
    password = serializers.CharField(write_only=True, min_length=6)

    class Meta:
        model = User
        fields = ["id", "username", "email", "password"]

    def create(self, validated_data):
        user = User.objects.create_user(**validated_data)
        UserProfile.objects.create(user=user)
        return user


class TitleSerializer(serializers.Serializer):
    code = serializers.CharField()
    tier = serializers.CharField()


class TitledProfileSerializer(serializers.ModelSerializer):
    title = serializers.SerializerMethodField()
    badge = serializers.SerializerMethodField()

    def get_badge(self, profile) -> dict | None:
        return badge_info(profile.active_badge)

    @extend_schema_field(TitleSerializer(allow_null=True))
    def get_title(self, profile):
        return title_info(profile.active_title)


class UserProfileSerializer(TitledProfileSerializer):
    username = serializers.CharField(source="user.username", read_only=True)
    email = serializers.EmailField(source="user.email", read_only=True)
    is_staff = serializers.BooleanField(source="user.is_staff", read_only=True)

    class Meta:
        model = UserProfile
        fields = [
            "id",
            "username",
            "email",
            "is_staff",
            "bio",
            "show_bio",
            "avatar",
            "xp",
            "title",
            "badge",
            "language",
            "theme",
            "created_at",
        ]
        read_only_fields = ["id", "xp", "created_at"]


class LeaderboardEntrySerializer(UserProfileSerializer):
    class Meta(UserProfileSerializer.Meta):
        fields = ["id", "username", "avatar", "xp", "title", "badge"]
        read_only_fields = fields


class PublicProfileSerializer(LeaderboardEntrySerializer):
    class Meta(LeaderboardEntrySerializer.Meta):
        fields = [*LeaderboardEntrySerializer.Meta.fields, "created_at"]
        read_only_fields = fields


class NoteSerializer(serializers.ModelSerializer):
    class Meta:
        model = Note
        fields = ["id", "title", "content", "created_at", "updated_at"]
        read_only_fields = ["id", "created_at", "updated_at"]


class NotificationSerializer(serializers.ModelSerializer):
    class Meta:
        model = Notification
        fields = ["id", "title", "message", "is_read", "created_at", "url"]
        read_only_fields = ["id", "created_at"]

