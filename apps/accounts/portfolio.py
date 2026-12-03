from django.db import transaction
from django.shortcuts import get_object_or_404
from rest_framework import serializers, status
from rest_framework.generics import GenericAPIView
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from apps.checks.models import StudyWork

from .models import PortfolioEntry, User


class PortfolioInput(serializers.Serializer):
    title = serializers.CharField(max_length=120)
    caption = serializers.CharField(max_length=500, allow_blank=True, default="")
    include_previous = serializers.BooleanField(default=False)


def public_work(work):
    return {"task": work.task, "solution": work.solution}


def entry_data(item):
    work = item.work
    previous = None
    if item.include_previous and work.revised_from_id and work.revised_from.user_id == work.user_id:
        previous = public_work(work.revised_from)
    return {"id": item.pk, "work_id": work.pk, "subject": work.subject, "title": item.title,
            "caption": item.caption, "current": public_work(work), "previous": previous, "published_at": item.published_at}


class ProfilePortfolioView(GenericAPIView):
    permission_classes = [IsAuthenticated]
    serializer_class = PortfolioInput

    def get(self, request, username):
        user = get_object_or_404(User, username=username)
        items = PortfolioEntry.objects.filter(work__user=user).select_related("work__revised_from")[:24]
        return Response([entry_data(item) for item in items], headers={"Cache-Control": "no-store"})


class PortfolioWorkView(GenericAPIView):
    permission_classes = [IsAuthenticated]
    serializer_class = PortfolioInput

    def get(self, request, pk):
        work = get_object_or_404(StudyWork, pk=pk, user=request.user)
        item = PortfolioEntry.objects.filter(work=work).first()
        return Response(entry_data(item) if item else None, headers={"Cache-Control": "no-store"})

    @transaction.atomic
    def put(self, request, pk):
        user = User.objects.select_for_update().get(pk=request.user.pk)
        work = get_object_or_404(StudyWork.objects.select_related("revised_from"), pk=pk, user=user)
        form = self.get_serializer(data=request.data)
        form.is_valid(raise_exception=True)
        data = form.validated_data
        if not work.solution.strip() and not data["caption"]:
            raise serializers.ValidationError({"detail": "Напиши публичный комментарий для работы без текстового решения."})
        entries = PortfolioEntry.objects.filter(work__user=user)
        if not entries.filter(work=work).exists() and entries.count() >= 24:
            raise serializers.ValidationError({"detail": "В портфолио можно сохранить до 24 работ."})
        data["include_previous"] = bool(data["include_previous"] and work.revised_from_id
                                        and work.revised_from.user_id == user.pk)
        item, _ = PortfolioEntry.objects.update_or_create(work=work, defaults=data)
        return Response(entry_data(item))

    def delete(self, request, pk):
        work = get_object_or_404(StudyWork, pk=pk, user=request.user)
        PortfolioEntry.objects.filter(work=work).delete()
        return Response(status=status.HTTP_204_NO_CONTENT)
