from django.shortcuts import get_object_or_404
from drf_spectacular.utils import extend_schema
from rest_framework.generics import GenericAPIView
from rest_framework.response import Response

from .models import Challenge
from .serializers import ChallengeDetailSerializer, ChallengeSerializer


class ChallengeListView(GenericAPIView):
    queryset = Challenge.objects.all()
    serializer_class = ChallengeSerializer

    @extend_schema(responses=ChallengeSerializer(many=True))
    def get(self, request):
        queryset = (
            Challenge.objects.filter(is_published=True)
            .prefetch_related("skills")
            .order_by("-created_at")
        )

        difficulty = request.query_params.get("difficulty")
        if difficulty:
            queryset = queryset.filter(difficulty=difficulty)

        skill = request.query_params.get("skill")
        if skill:
            queryset = queryset.filter(skills__slug=skill)

        return Response(self.get_serializer(queryset, many=True).data)


class ChallengeDetailView(GenericAPIView):
    queryset = Challenge.objects.all()
    serializer_class = ChallengeDetailSerializer

    def get(self, request, slug):
        challenge = get_object_or_404(
            Challenge.objects.prefetch_related("skills", "criteria"),
            slug=slug,
            is_published=True,
        )
        return Response(self.get_serializer(challenge).data)
