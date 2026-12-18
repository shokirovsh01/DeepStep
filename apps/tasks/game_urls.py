from django.urls import path

from .chess_matches import ChessMatchActionView, ChessMatchDetailView, ChessMatchHistoryView, ChessMatchListView, ChessRematchView
from .arena import ArenaList, ArenaRoom
from .duels import DuelDetailView, DuelListView, DuelMoveView

from .chess_studio import Studio

urlpatterns = [
    path("chess/studio/", Studio.as_view()),
    path("arena/", ArenaList.as_view()),
    path("arena/<uuid:pk>/", ArenaRoom.as_view()),
    path("chess/", ChessMatchListView.as_view(), name="chess-list"),
    path("chess/history/", ChessMatchHistoryView.as_view(), name="chess-history"),
    path("chess/<uuid:match_id>/", ChessMatchDetailView.as_view(), name="chess-detail"),
    path("chess/<uuid:match_id>/action/", ChessMatchActionView.as_view(), name="chess-action"),
    path("chess/<uuid:match_id>/rematch/", ChessRematchView.as_view(), name="chess-rematch"),
    path("duels/", DuelListView.as_view(), name="duel-list"),
    path("duels/<uuid:duel_id>/", DuelDetailView.as_view(), name="duel-detail"),
    path("duels/<uuid:duel_id>/move/", DuelMoveView.as_view(), name="duel-move"),
]
