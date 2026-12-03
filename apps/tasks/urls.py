from django.urls import path

from apps.submissions.views import BranchListCreateView

from .daily import DailyQuizView
from .generated_quiz import GeneratedQuizView
from .quiz import QuizCategoriesView, QuizHistoryView, QuizRoundView
from .views import ChallengeDetailView, ChallengeListView

urlpatterns = [
    path("", ChallengeListView.as_view(), name="challenge-list"),
    path("quiz/generate/", GeneratedQuizView.as_view(), name="generated-quiz"),
    path("quiz/daily/", DailyQuizView.as_view(), name="daily-quiz"),
    path("quiz/categories/", QuizCategoriesView.as_view(), name="quiz-categories"),
    path("quiz/history/list/", QuizHistoryView.as_view(), name="quiz-history"),
    path("quiz/<slug:slug>/", QuizRoundView.as_view(), name="quiz-round"),
    path(
        "<slug:slug>/branches/",
        BranchListCreateView.as_view(),
        name="challenge-branch-list",
    ),
    path("<slug:slug>/", ChallengeDetailView.as_view(), name="challenge-detail"),
]
