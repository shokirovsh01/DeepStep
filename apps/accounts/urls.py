from django.urls import path

from apps.telegrambot.views import TelegramConnectionView

from .achievements import AchievementGalleryView
from .cases import BadgeCaseView, BadgeChoiceView, TitleCaseView, TitleChoiceView
from .learning_tools import BookmarkDetailView, BookmarksView, LearningGoalView
from .portfolio import PortfolioWorkView, ProfilePortfolioView
from .statistics import PersonalStatisticsView, SiteStatisticsView, StatisticsUserDetailView, StatisticsUserSearchView

from .views import (
    LeaderboardView,
    MeView,
    NoteDetailView,
    NoteListCreateView,
    NotificationListView,
    PublicProfileView,
    RegisterView,
)

urlpatterns = [
    path("auth/register/", RegisterView.as_view(), name="register"),
    path("users/me/", MeView.as_view(), name="me"),
    path("users/me/telegram/", TelegramConnectionView.as_view(), name="telegram-connection"),
    path("portfolio/work/<int:pk>/", PortfolioWorkView.as_view(), name="portfolio-work"),
    path("profiles/<str:username>/portfolio/", ProfilePortfolioView.as_view(), name="profile-portfolio"),
    path("profiles/<str:username>/", PublicProfileView.as_view(), name="public-profile"),
    path("badge-cases/", BadgeCaseView.as_view(), name="badge-cases"),
    path("badges/active/", BadgeChoiceView.as_view(), name="badge-choice"),
    path("title-cases/", TitleCaseView.as_view(), name="title-cases"),
    path("titles/active/", TitleChoiceView.as_view(), name="title-choice"),
    path("achievements/", AchievementGalleryView.as_view(), name="achievement-gallery"),
    path("statistics/me/", PersonalStatisticsView.as_view(), name="personal-statistics"),
    path("statistics/admin/", SiteStatisticsView.as_view(), name="site-statistics"),
    path("statistics/admin/users/", StatisticsUserSearchView.as_view(), name="statistics-user-search"),
    path("statistics/admin/users/<int:pk>/", StatisticsUserDetailView.as_view(), name="statistics-user-detail"),
    path("bookmarks/", BookmarksView.as_view(), name="bookmarks"),
    path("bookmarks/<int:pk>/", BookmarkDetailView.as_view(), name="bookmark-detail"),
    path("learning-goal/", LearningGoalView.as_view(), name="learning-goal"),
    path("notes/", NoteListCreateView.as_view(), name="note-list"),
    path("notes/<int:note_id>/", NoteDetailView.as_view(), name="note-detail"),
    path("notifications/", NotificationListView.as_view(), name="notification-list"),
    path("leaderboard/", LeaderboardView.as_view(), name="leaderboard"),
]
