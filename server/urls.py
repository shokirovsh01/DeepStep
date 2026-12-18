from django.conf import settings
from django.conf.urls.static import static
from django.contrib import admin
from django.urls import include, path
from drf_spectacular.views import SpectacularAPIView, SpectacularSwaggerView
from apps.accounts.security import Login as TokenObtainPairView, Renew as TokenRefreshView, Complete, Security, AdminLogin

from apps.checks.chat import ConversationDetailView, ConversationListView, ConversationMessageView
from apps.checks.sandbox_view import SandboxRunView
from apps.checks.study import (
    StudyMistakeListView,
    StudyProgressView,
    StudyReviewView,
    StudySimilarView,
    StudyWorkDetailView,
    StudyWorkListView,
    StudyWorkPhotoView,
)
from apps.checks.training import (
    TrainingAnswerView, TrainingDetailView, TrainingExerciseView, TrainingListView, TrainingSkipView,
)
from apps.checks.views import HealthCheckView, SubmissionReviewView
from apps.skills.views import NewsListView, StaticPageView
from apps.submissions.views import (
    BranchCommentListCreateView,
    BranchLikeToggleView,
    PublicFeedView,
    SubmissionPhotoView,
    SubmissionVersionListCreateView,
)

admin.site.login_form = AdminLogin
urlpatterns = [
    path("api/v1/auth/second/", Complete.as_view()),
    path("api/v1/security/", Security.as_view()),
    path("admin/", admin.site.urls),

    # Auth and users
    path("api/v1/", include("apps.accounts.urls")),

    # JWT
    path("api/v1/auth/token/", TokenObtainPairView.as_view(), name="token_obtain_pair"),
    path("api/v1/auth/token/refresh/", TokenRefreshView.as_view(), name="token_refresh"),

    # Health check
    path("api/v1/health/", HealthCheckView.as_view(), name="health_check"),

    path("api/v1/sandbox/run/", SandboxRunView.as_view(), name="sandbox-run"),
    path("api/v1/assistant/", ConversationListView.as_view(), name="assistant-list"),
    path("api/v1/assistant/<int:pk>/", ConversationDetailView.as_view(), name="assistant-detail"),
    path("api/v1/assistant/<int:pk>/messages/", ConversationMessageView.as_view(), name="assistant-message"),
    path("api/v1/study/review/", StudyReviewView.as_view(), name="study-review"),
    path("api/v1/study/works/", StudyWorkListView.as_view(), name="study-work-list"),
    path("api/v1/study/mistakes/", StudyMistakeListView.as_view(), name="study-mistake-list"),
    path("api/v1/study/progress/", StudyProgressView.as_view(), name="study-progress"),
    path("api/v1/study/trainings/", TrainingListView.as_view(), name="study-training-list"),
    path("api/v1/study/trainings/<int:pk>/", TrainingDetailView.as_view(), name="study-training-detail"),
    path("api/v1/study/trainings/<int:pk>/steps/<int:step_id>/exercise/", TrainingExerciseView.as_view(), name="study-training-exercise"),
    path("api/v1/study/trainings/<int:pk>/steps/<int:step_id>/answer/", TrainingAnswerView.as_view(), name="study-training-answer"),
    path("api/v1/study/trainings/<int:pk>/steps/<int:step_id>/skip/", TrainingSkipView.as_view(), name="study-training-skip"),
    path("api/v1/study/works/<int:pk>/", StudyWorkDetailView.as_view(), name="study-work-detail"),
    path("api/v1/study/works/<int:pk>/similar/", StudySimilarView.as_view(), name="study-work-similar"),
    path("api/v1/study/works/<int:pk>/photos/<str:kind>/", StudyWorkPhotoView.as_view(), name="study-work-photo"),

    # AI mentor review of a submission version
    path(
        "api/v1/versions/<int:version_id>/review/",
        SubmissionReviewView.as_view(),
        name="submission-review",
    ),

    path("api/v1/versions/<int:version_id>/photo/", SubmissionPhotoView.as_view(), name="submission-photo"),

    # Skills, news, static pages
    path("api/v1/skills/", include("apps.skills.urls")),
    path("api/v1/news/", NewsListView.as_view(), name="news-list"),
    path("api/v1/pages/<str:page_type>/", StaticPageView.as_view(), name="static-page"),

    # Challenges and their branches
    path("api/v1/challenges/", include("apps.tasks.urls")),
    path("api/v1/practice/", include("apps.tasks.practice_urls")),
    path("api/v1/games/", include("apps.tasks.game_urls")),

    # Submission versions and feed/comments
    path(
        "api/v1/feed/",
        PublicFeedView.as_view(),
        name="public-feed",
    ),
    path(
        "api/v1/branches/<int:branch_id>/comments/",
        BranchCommentListCreateView.as_view(),
        name="branch-comments",
    ),
    path(
        "api/v1/branches/<int:branch_id>/like/",
        BranchLikeToggleView.as_view(),
        name="branch-like",
    ),
    path(
        "api/v1/branches/<int:branch_id>/versions/",
        SubmissionVersionListCreateView.as_view(),
        name="submission-version-list-create",
    ),

    # Checks (AI reviews)
    path("api/v1/checks/", include("apps.checks.urls")),

    # API documentation
    path("api/schema/", SpectacularAPIView.as_view(), name="schema"),
    path("api/docs/", SpectacularSwaggerView.as_view(url_name="schema"), name="swagger-ui"),
]

if settings.DEBUG:
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
