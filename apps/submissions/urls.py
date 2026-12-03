from django.urls import path

from .views import (
    BranchCommentListCreateView,
    BranchLikeToggleView,
    PublicFeedView,
    SubmissionVersionListCreateView,
)

urlpatterns = [
    path(
        "",
        SubmissionVersionListCreateView.as_view(),
        name="submission-version-list-create",
    ),
    path("feed/", PublicFeedView.as_view(), name="public-feed"),
    path(
        "branches/<int:branch_id>/comments/",
        BranchCommentListCreateView.as_view(),
        name="branch-comments",
    ),
    path(
        "branches/<int:branch_id>/like/",
        BranchLikeToggleView.as_view(),
        name="branch-like",
    ),
]
