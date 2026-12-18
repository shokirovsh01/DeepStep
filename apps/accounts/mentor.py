from collections import Counter
from datetime import timedelta

from django.utils import timezone
from drf_spectacular.utils import extend_schema
from rest_framework import serializers
from rest_framework.generics import GenericAPIView
from rest_framework.permissions import IsAuthenticated

from apps.tasks.models import QuizAttempt
from .models import MentorPreferences
from .conversations import private


class Preferences(serializers.Serializer):
    mentor = serializers.ChoiceField(choices=["lumi","nova","atlas"])
    memory_enabled = serializers.BooleanField()
    goal = serializers.CharField(max_length=160, allow_blank=True, default="")
    note = serializers.CharField(max_length=500, allow_blank=True, default="")

    def validate(self, attrs):
        if not attrs["memory_enabled"]:
            attrs.update(goal="",note="")
        return attrs


def progress(user):
    since = timezone.now() - timedelta(minutes=45)
    counts, misses = Counter(), Counter()
    recent = 0
    attempts = QuizAttempt.objects.filter(user=user).order_by("-created_at","-pk").values_list(
        "category__name", "created_at", "feedback")[:100]
    for name, stamp, rows in attempts:
        for item in rows or []:
            if not isinstance(item, dict) or not isinstance(item.get("is_correct"),bool):
                continue
            counts[name] += 1
            misses[name] += int(not item["is_correct"])
            recent += int(stamp >= since)
    weak = max(counts,key=lambda k:(misses[k],misses[k]/counts[k]),default=None)
    return dict(recent=recent, total=sum(counts.values()), mistakes=sum(misses.values()),
                topic=weak, topic_errors=misses[weak], topic_total=counts[weak], rest=recent>=25)


class MentorView(GenericAPIView):
    permission_classes = [IsAuthenticated]
    serializer_class = Preferences

    @extend_schema(responses={200:{"type":"object"}})
    def get(self, request):
        row = MentorPreferences.objects.filter(user=request.user).first() or MentorPreferences()
        return private(dict(settings=Preferences(row).data, progress=progress(request.user)))

    def post(self, request):
        form = Preferences(data=request.data)
        form.is_valid(raise_exception=True)
        row,_ = MentorPreferences.objects.update_or_create(user=request.user,defaults=form.validated_data)
        return private(Preferences(row).data)

    @extend_schema(responses={200:{"type":"object"}})
    def delete(self,request):
        MentorPreferences.objects.filter(user=request.user).update(memory_enabled=False,goal="",note="")
        return private({"deleted":True})


class GroupQuestion(GenericAPIView):
    permission_classes = [IsAuthenticated]
    serializer_class = Preferences

    @extend_schema(responses={200:{"type":"object"}})
    def get(self, request, pk):
        from django.shortcuts import get_object_or_404
        from apps.tasks.models import QuizQuestion
        from .conversations import group_access
        get_object_or_404(group_access(request.user),pk=pk)
        q = QuizQuestion.objects.filter(is_published=True).select_related("category").order_by("?").first()
        if not q:
            return private({},404)
        return private(dict(topic=q.category.name,prompt=q.prompt,
                            options=[q.option_a,q.option_b,q.option_c,q.option_d],
                            correct=q.correct_index,explanation=q.explanation))
