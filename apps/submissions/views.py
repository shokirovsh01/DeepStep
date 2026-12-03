from django.http import HttpResponse
from django.shortcuts import get_object_or_404
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import extend_schema
from rest_framework import status
from rest_framework.generics import GenericAPIView
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.tasks.models import Challenge

from .models import BranchComment, BranchLike, SolutionBranch, SubmissionVersion
from .serializers import (
    BranchCommentSerializer,
    SolutionBranchSerializer,
    SubmissionVersionSerializer,
)


class BranchListCreateView(GenericAPIView):
    queryset = SolutionBranch.objects.all()
    serializer_class = SolutionBranchSerializer
    permission_classes = [IsAuthenticated]

    def get_challenge(self):
        return get_object_or_404(
            Challenge, slug=self.kwargs["slug"], is_published=True
        )

    @extend_schema(responses=SolutionBranchSerializer(many=True))
    def get(self, request, slug):
        challenge = self.get_challenge()
        queryset = (
            SolutionBranch.objects.filter(user=request.user, challenge=challenge)
            .order_by("-created_at")
        )
        return Response(self.get_serializer(queryset, many=True).data)

    def post(self, request, slug):
        challenge = self.get_challenge()
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        serializer.save(user=request.user, challenge=challenge)
        return Response(serializer.data, status=status.HTTP_201_CREATED)


class SubmissionVersionListCreateView(GenericAPIView):
    queryset = SubmissionVersion.objects.all()
    serializer_class = SubmissionVersionSerializer
    permission_classes = [IsAuthenticated]

    def get_branch(self):
        return get_object_or_404(SolutionBranch, pk=self.kwargs["branch_id"])

    @extend_schema(responses=SubmissionVersionSerializer(many=True))
    def get(self, request, branch_id):
        branch = self.get_branch()
        if not branch.is_public and branch.user_id != request.user.id:
            return Response({"detail": "Not found."}, status=status.HTTP_404_NOT_FOUND)
        queryset = branch.versions.order_by("version_number")
        return Response(self.get_serializer(queryset, many=True).data)

    def post(self, request, branch_id):
        branch = self.get_branch()
        if branch.user_id != request.user.id:
            return Response({"detail": "Not found."}, status=status.HTTP_404_NOT_FOUND)

        context = {**self.get_serializer_context(), "branch": branch}
        serializer = self.get_serializer(data=request.data, context=context)
        serializer.is_valid(raise_exception=True)
        last_number = (
            branch.versions.order_by("-version_number")
            .values_list("version_number", flat=True)
            .first()
            or 0
        )
        serializer.save(branch=branch, version_number=last_number + 1)
        return Response(serializer.data, status=status.HTTP_201_CREATED)


class SubmissionPhotoView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(responses={(200, "image/jpeg"): OpenApiTypes.BINARY})
    def get(self, request, version_id):
        version = get_object_or_404(
            SubmissionVersion.objects.only("solution_photo"),
            pk=version_id,
            branch__user=request.user,
            solution_photo__isnull=False,
        )
        return HttpResponse(version.solution_photo, content_type="image/jpeg", headers={"Cache-Control": "private, no-store"})


class PublicFeedView(GenericAPIView):
    queryset = SolutionBranch.objects.filter(is_public=True)
    serializer_class = SolutionBranchSerializer
    permission_classes = [IsAuthenticated]

    @extend_schema(operation_id="public_feed_list")
    def get(self, request):
        queryset = self.queryset.select_related("user", "challenge").order_by("-created_at")
        author = request.query_params.get("author")
        if author:
            queryset = queryset.filter(user__username=author, user__is_active=True, is_active=True)
        return Response(self.get_serializer(queryset, many=True).data)


class BranchCommentListCreateView(GenericAPIView):
    queryset = BranchComment.objects.all()
    serializer_class = BranchCommentSerializer
    permission_classes = [IsAuthenticated]

    def get_branch(self):
        return get_object_or_404(SolutionBranch, pk=self.kwargs["branch_id"])

    @extend_schema(operation_id="branch_comment_list")
    def get(self, request, branch_id):
        branch = self.get_branch()
        comments = branch.comments.select_related("user").order_by("created_at")
        return Response(self.get_serializer(comments, many=True).data)

    @extend_schema(operation_id="branch_comment_create")
    def post(self, request, branch_id):
        branch = self.get_branch()
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        serializer.save(user=request.user, branch=branch)
        return Response(serializer.data, status=status.HTTP_201_CREATED)


class BranchLikeToggleView(GenericAPIView):
    serializer_class = SolutionBranchSerializer
    permission_classes = [IsAuthenticated]

    @extend_schema(operation_id="branch_like_toggle")
    def post(self, request, branch_id):
        branch = get_object_or_404(SolutionBranch, pk=branch_id)
        like, created = BranchLike.objects.get_or_create(branch=branch, user=request.user)
        if not created:
            like.delete()
            liked = False
        else:
            liked = True
        return Response({"liked": liked, "likes_count": branch.likes.count()})

