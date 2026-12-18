from django.urls import path

from apps.telegrambot.views import TelegramConnectionView

from .operations import OperationsView
from .universe import Universe
from .starmap import StarMap
from .station import Station
from .fishing import Fishing
from .farm import Farm
from .archaeology import Archaeology
from .plans import Plans, Cloud
from .achievements import AchievementGalleryView
from .cases import BadgeCaseView, BadgeChoiceView, TitleCaseView, TitleChoiceView
from .conversations import SupportChatView, SupportDetailView, SupportThreadsView
from .presence import PresenceView
from .learning_tools import BookmarkDetailView, BookmarksView, LearningGoalView
from .portfolio import PortfolioWorkView, ProfilePortfolioView
from .statistics import (
    PersonalStatisticsView,
    SiteStatisticsView,
    StatisticsUserDetailView,
    StatisticsUserDirectoryView,
    StatisticsUserSearchView,
)

from .views import (
    LeaderboardView,
    MeView,
    NoteDetailView,
    NoteListCreateView,
    NotificationListView,
    PublicProfileView,
    RegisterView,
)

from .conversations import DirectChatView
from .oidc import SocialLogin, SocialLinks
from .push import PushView
from .collaboration import Partners, Workspace
from .mentor import MentorView, GroupQuestion
from .world import WorldView
from .school import SchoolView
from .school_events import DiplomaView
from .career import CareerView, ShowcaseView
from .interviews import Interviews
from .company import Company
from .hosting import Sites, PublicSite
from .voyages import Voyages
from .friends import FriendsView
from .channels import Directory, ChannelView
from .clans import ClanView
from .alliance import Alliance
from .colony import Colony
from .league import LeagueView
from .social import SocialView
from .championship import ChampionshipView
from .stars import StarsView
from .orbit import OrbitView, PlanetVisitView

from .expedition import PersonalView, ContestView

from .status_panel import HealthPanel

urlpatterns = [
    path("plans/", Plans.as_view()),
    path("cloud/", Cloud.as_view()),
    path("universe/archaeology/", Archaeology.as_view()),
    path("universe/farm/", Farm.as_view()),
    path("universe/fishing/", Fishing.as_view()),
    path("universe/station/", Station.as_view()),
    path("universe/map/", StarMap.as_view()),
    path("universe/", Universe.as_view()),
    path("operations/", OperationsView.as_view()),
    path("system-status/", HealthPanel.as_view()),
    path("personal-route/", PersonalView.as_view()),
    path("code-contest/", ContestView.as_view()),
    path("study-stars/", StarsView.as_view()),
    path("orbit/visit/<int:pk>/", PlanetVisitView.as_view()),
    path("league/championship/", ChampionshipView.as_view()),
    path("social/", SocialView.as_view()),
    path("league/", LeagueView.as_view()),
    path("clans/colony/", Colony.as_view()),
    path("clans/alliance/", Alliance.as_view()),
    path("clans/", ClanView.as_view()),
    path("friends/<int:pk>/", DirectChatView.as_view()),
    path("channels/", Directory.as_view()),
    path("channels/<int:pk>/", ChannelView.as_view()),
    path("mentor/group/<uuid:pk>/", GroupQuestion.as_view()),
    path("mentor/", MentorView.as_view()),
    path("school/diploma/<uuid:code>/", DiplomaView.as_view()),
    path("world/", WorldView.as_view()),
    path("school/", SchoolView.as_view()),
    path("school/class/<uuid:pk>/", SchoolView.as_view()),
    path("voyages/", Voyages.as_view()),
    path("sites/", Sites.as_view()),
    path("sites/<uuid:pk>/", PublicSite.as_view()),
    path("company/", Company.as_view()),
    path("career/interviews/", Interviews.as_view()),
    path("career/", CareerView.as_view()),
    path("profiles/<str:username>/showcase/", ShowcaseView.as_view()),
    path("partners/", Partners.as_view()),
    path("workspace/<int:pk>/", Workspace.as_view()),
    path("friends/", FriendsView.as_view()),
    path("orbit/", OrbitView.as_view()),
    path("auth/social/", SocialLogin.as_view()),
    path("social-links/", SocialLinks.as_view()),
    path("auth/register/", RegisterView.as_view(), name="register"),
    path("users/me/", MeView.as_view(), name="me"),
    path("users/presence/", PresenceView.as_view(), name="presence"),
    path("support/", SupportThreadsView.as_view(), name="support-threads"),
    path("support/<uuid:pk>/", SupportDetailView.as_view(), name="support-thread"),
    path("support/<uuid:pk>/messages/", SupportChatView.as_view(), name="support-messages"),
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
    path("statistics/admin/users/directory/", StatisticsUserDirectoryView.as_view(), name="statistics-user-directory"),
    path("statistics/admin/users/<int:pk>/", StatisticsUserDetailView.as_view(), name="statistics-user-detail"),
    path("bookmarks/", BookmarksView.as_view(), name="bookmarks"),
    path("bookmarks/<int:pk>/", BookmarkDetailView.as_view(), name="bookmark-detail"),
    path("learning-goal/", LearningGoalView.as_view(), name="learning-goal"),
    path("notes/", NoteListCreateView.as_view(), name="note-list"),
    path("notes/<int:note_id>/", NoteDetailView.as_view(), name="note-detail"),
    path("notifications/push/", PushView.as_view()),
    path("notifications/", NotificationListView.as_view(), name="notification-list"),
    path("leaderboard/", LeaderboardView.as_view(), name="leaderboard"),
]







from .recovery import RequestReset, ConfirmReset

urlpatterns += [
    path("auth/recovery/", RequestReset.as_view()),
    path("auth/recovery/confirm/", ConfirmReset.as_view()),
]
