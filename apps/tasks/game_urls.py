from django.urls import path

from .duels import DuelDetailView, DuelListView, DuelMoveView

urlpatterns = [
    path("duels/", DuelListView.as_view(), name="duel-list"),
    path("duels/<uuid:duel_id>/", DuelDetailView.as_view(), name="duel-detail"),
    path("duels/<uuid:duel_id>/move/", DuelMoveView.as_view(), name="duel-move"),
]
