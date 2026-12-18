from django.db.models import Count, Q, Sum
from django.shortcuts import get_object_or_404
from drf_spectacular.utils import extend_schema
from rest_framework import serializers, status
from rest_framework.generics import GenericAPIView
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response

from .models import Note, Notification, UserProfile
from .serializers import (
    LeaderboardEntrySerializer,
    NoteSerializer,
    NotificationSerializer,
    PublicProfileSerializer,
    RegisterSerializer,
    UserProfileSerializer,
)
from .titles import ACHIEVEMENTS, title_info


class RegisterView(GenericAPIView):
    serializer_class = RegisterSerializer
    permission_classes = [AllowAny]

    def post(self, request):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = serializer.save()
        profile = UserProfile.objects.get(user=user)
        return Response(
            UserProfileSerializer(profile).data,
            status=status.HTTP_201_CREATED,
        )


class MeView(GenericAPIView):
    serializer_class = UserProfileSerializer
    permission_classes = [IsAuthenticated]

    def get_profile(self):
        profile, _ = UserProfile.objects.get_or_create(user=self.request.user)
        return profile

    def get(self, request):
        return Response(UserProfileSerializer(self.get_profile()).data)

    def patch(self, request):
        profile = self.get_profile()
        serializer = UserProfileSerializer(profile, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        
        # Update user in context
        request.user.refresh_from_db()
        return Response(UserProfileSerializer(profile).data)


class NoteListCreateView(GenericAPIView):
    serializer_class = NoteSerializer
    permission_classes = [IsAuthenticated]

    @extend_schema(operation_id="note_list")
    def get(self, request):
        notes = Note.objects.filter(user=request.user)
        return Response(self.get_serializer(notes, many=True).data)

    @extend_schema(operation_id="note_create")
    def post(self, request):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        serializer.save(user=request.user)
        return Response(serializer.data, status=status.HTTP_201_CREATED)


class NoteDetailView(GenericAPIView):
    serializer_class = NoteSerializer
    permission_classes = [IsAuthenticated]

    def get_note(self, note_id):
        try:
            return Note.objects.get(pk=note_id, user=self.request.user)
        except Note.DoesNotExist:
            return None

    @extend_schema(operation_id="note_retrieve")
    def get(self, request, note_id):
        note = self.get_note(note_id)
        if not note:
            return Response({"detail": "Not found."}, status=status.HTTP_404_NOT_FOUND)
        return Response(self.get_serializer(note).data)

    @extend_schema(operation_id="note_partial_update")
    def patch(self, request, note_id):
        note = self.get_note(note_id)
        if not note:
            return Response({"detail": "Not found."}, status=status.HTTP_404_NOT_FOUND)
        serializer = self.get_serializer(note, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data)

    @extend_schema(operation_id="note_destroy")
    def delete(self, request, note_id):
        note = self.get_note(note_id)
        if not note:
            return Response({"detail": "Not found."}, status=status.HTTP_404_NOT_FOUND)
        note.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class NotificationReadSerializer(serializers.Serializer):
    id = serializers.IntegerField(min_value=1, max_value=2**63 - 1, required=False)
    through_id = serializers.IntegerField(min_value=1, max_value=2**63 - 1, required=False)

    def validate(self, values):
        if len(values) > 1:
            raise serializers.ValidationError("Choose one read operation.")
        return values


class NotificationListView(GenericAPIView):
    serializer_class = NotificationSerializer
    permission_classes = [IsAuthenticated]

    @extend_schema(operation_id="notification_list")
    def get(self, request):
        notifications = Notification.objects.filter(user=request.user)
        if request.query_params.get("summary") == "1":
            return Response({"unread": notifications.filter(is_read=False).count()}, headers={"Cache-Control": "no-store"})
        return Response(self.get_serializer(notifications, many=True).data, headers={"Cache-Control": "no-store"})

    @extend_schema(operation_id="notification_mark_read", request=NotificationReadSerializer)
    def post(self, request):
        form = NotificationReadSerializer(data=request.data)
        form.is_valid(raise_exception=True)
        filters = form.validated_data
        unread = Notification.objects.filter(user=request.user, is_read=False)
        if "id" in filters:
            unread.filter(pk=filters["id"]).update(is_read=True)
        elif "through_id" in filters:
            unread.filter(pk__lte=filters["through_id"]).update(is_read=True)
        else:
            unread.update(is_read=True)
        return Response({"status": "ok", "unread": unread.count()}, headers={"Cache-Control": "no-store"})


class PublicProfileView(GenericAPIView):
    serializer_class = PublicProfileSerializer
    permission_classes = [IsAuthenticated]

    def get(self, request, username):
        profile = get_object_or_404(UserProfile.objects.select_related("user"), user__username=username, user__is_active=True)
        categories = (
            profile.user.learning_rewards.filter(category__isnull=False)
            .values("category__slug", "category__name")
            .annotate(xp=Sum("points")).order_by("-xp", "category__name")
        )
        data = dict(self.get_serializer(profile).data)
        data["categories"] = [
            {"slug": row["category__slug"], "name": row["category__name"], "xp": row["xp"]}
            for row in categories
        ]
        data["rank"] = 1 + UserProfile.objects.filter(user__is_active=True).filter(
            Q(xp__gt=profile.xp) | Q(xp=profile.xp, user__username__lt=profile.user.username)
        ).count()
        if profile.show_bio and profile.bio:
            data["bio"] = profile.bio

        published = profile.user.branches.filter(is_public=True, is_active=True)
        latest = published.select_related("challenge").annotate(likes_count=Count("likes")).order_by("-created_at", "-pk")[:4]
        data["public_solution_count"] = published.count()
        data["achievements"] = [
            title_info(code) for code in profile.titles.filter(code__in=ACHIEVEMENTS)
            .order_by("-created_at").values_list("code", flat=True)
        ]
        data["recent_solutions"] = [
            {
                "id": branch.pk, "title": branch.title, "challenge": branch.challenge.title,
                "summary": branch.approach_summary[:420], "likes": branch.likes_count,
                "created_at": branch.created_at,
            }
            for branch in latest
        ]
        return Response(data)


class LeaderboardView(GenericAPIView):
    serializer_class = LeaderboardEntrySerializer
    permission_classes = [IsAuthenticated]

    @extend_schema(operation_id="leaderboard_list")
    def get(self, request):
        profiles = UserProfile.objects.select_related("user").filter(user__is_active=True)
        category = request.query_params.get("category")
        if not category:
            return Response(self.get_serializer(profiles.order_by("-xp", "user__username")[:50], many=True).data)

        ranked = list(
            profiles.annotate(
                category_points=Sum(
                    "user__learning_rewards__points",
                    filter=Q(user__learning_rewards__category__slug=category),
                )
            ).filter(category_points__gt=0).order_by("-category_points", "user__username")[:50]
        )
        rows = LeaderboardEntrySerializer(ranked, many=True).data
        for row, profile in zip(rows, ranked):
            row["xp"] = profile.category_points
        return Response(rows)


