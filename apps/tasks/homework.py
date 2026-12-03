from datetime import datetime, time, timedelta
import re

from django.db.models import Exists, OuterRef
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import serializers, status
from rest_framework.generics import GenericAPIView
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from .daily import STUDY_ZONE, today
from .models import GroupAssignment, HomeworkItem, PracticeAttempt

INTERNAL_LINK = re.compile(
    r"/(?:practice/[0-9a-f-]{36}|my-work/\d+|challenges/[a-z0-9-]+|challenges(?:\?mode=study)?"
    r"|study-plan|workshop|language-lab|dictation|vocabulary|adaptive-practice|formula-trainer|notes)"
)


class HomeworkSerializer(serializers.ModelSerializer):
    draft = serializers.CharField(max_length=8000, required=False, allow_blank=True, trim_whitespace=False)

    class Meta:
        model = HomeworkItem
        fields = ("id", "title", "subject", "due_on", "done", "draft", "destination")
        read_only_fields = ("id",)

    def validate_due_on(self, value):
        if not 1900 <= value.year <= 2200:
            raise serializers.ValidationError("Use a year from 1900 through 2200.")
        return value

    def validate_destination(self, value):
        if value and not INTERNAL_LINK.fullmatch(value):
            raise serializers.ValidationError("Use an internal DeepStep link.")
        return value


class HomeworkWeekSerializer(serializers.Serializer):
    week = serializers.DateField(required=False)

    def validate_week(self, value):
        if not 1900 <= value.year <= 2200:
            raise serializers.ValidationError("Use a year from 1900 through 2200.")
        return value


class HomeworkView(GenericAPIView):
    permission_classes = [IsAuthenticated]
    serializer_class = HomeworkSerializer

    def get(self, request):
        form = HomeworkWeekSerializer(data=request.query_params)
        form.is_valid(raise_exception=True)
        requested = form.validated_data.get("week", today())
        first = requested - timedelta(days=requested.weekday())
        end = first + timedelta(days=7)
        items = request.user.homework.filter(due_on__gte=first, due_on__lt=end)
        start_time = timezone.make_aware(datetime.combine(first, time.min), STUDY_ZONE)
        end_time = timezone.make_aware(datetime.combine(end, time.min), STUDY_ZONE)
        assigned = GroupAssignment.objects.filter(
            group__members=request.user, deadline__gte=start_time, deadline__lt=end_time,
        ).select_related("practice", "group").annotate(done=Exists(PracticeAttempt.objects.filter(
            user=request.user, practice=OuterRef("practice"), finished_at__isnull=False,
        ))).order_by("deadline", "pk")
        return Response({
            "week": first, "today": today(), "items": self.get_serializer(items, many=True).data,
            "assigned": [{"id": item.pk, "title": item.practice.title, "subject": item.group.title,
                          "due_on": timezone.localdate(item.deadline, STUDY_ZONE), "done": item.done,
                          "destination": f"/practice/{item.practice_id}"} for item in assigned],
        }, headers={"Cache-Control": "no-store"})

    def post(self, request):
        form = self.get_serializer(data=request.data)
        form.is_valid(raise_exception=True)
        item = form.save(user=request.user)
        return Response(self.get_serializer(item).data, status=status.HTTP_201_CREATED)


class HomeworkItemView(GenericAPIView):
    permission_classes = [IsAuthenticated]
    serializer_class = HomeworkSerializer

    def patch(self, request, pk):
        item = get_object_or_404(request.user.homework, pk=pk)
        form = self.get_serializer(item, data=request.data, partial=True)
        form.is_valid(raise_exception=True)
        form.save()
        return Response(form.data)

    def delete(self, request, pk):
        get_object_or_404(request.user.homework, pk=pk).delete()
        return Response(status=status.HTTP_204_NO_CONTENT)
