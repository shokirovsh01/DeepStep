from django.db.models import F
from rest_framework import serializers, status
from rest_framework.generics import GenericAPIView
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from .models import WorksheetState


class WorksheetResultSerializer(serializers.Serializer):
    subject = serializers.ChoiceField(choices=["algebra", "physics", "chemistry"])
    level = serializers.ChoiceField(choices=["start", "practice", "challenge"])
    score = serializers.IntegerField(min_value=0, max_value=5)


class HistoryEntrySerializer(WorksheetResultSerializer):
    date = serializers.DateTimeField()


class RoundSerializer(WorksheetResultSerializer):
    seed = serializers.IntegerField(min_value=0, max_value=996)
    answers = serializers.ListField(
        child=serializers.CharField(max_length=40, allow_blank=True, trim_whitespace=False),
        min_length=5,
        max_length=5,
    )
    score = serializers.IntegerField(min_value=0, max_value=5, required=False)


class WorksheetSerializer(serializers.Serializer):
    round = RoundSerializer(allow_null=True)
    history = HistoryEntrySerializer(many=True, max_length=12)


class SaveWorksheetSerializer(serializers.Serializer):
    account = serializers.CharField(max_length=150, trim_whitespace=False)
    revision = serializers.IntegerField(min_value=0, max_value=2147483646)
    data = WorksheetSerializer()


class WorksheetStateView(GenericAPIView):
    permission_classes = [IsAuthenticated]
    serializer_class = SaveWorksheetSerializer

    def get(self, request):
        if request.query_params.get("account") != request.user.get_username():
            return Response(status=status.HTTP_403_FORBIDDEN)
        state = WorksheetState.objects.filter(user=request.user).first()
        return Response(self.snapshot(state))

    def put(self, request):
        form = self.get_serializer(data=request.data)
        form.is_valid(raise_exception=True)
        values = form.validated_data
        if values["account"] != request.user.get_username():
            return Response(status=status.HTTP_403_FORBIDDEN)
        data = form.data["data"]
        state, _ = WorksheetState.objects.get_or_create(user=request.user)
        changed = WorksheetState.objects.filter(pk=state.pk, revision=values["revision"]).update(
            revision=F("revision") + 1, data=data
        )
        if changed:
            return Response({"revision": values["revision"] + 1, "data": data})
        state.refresh_from_db()
        if state.revision and state.data == data:
            return Response(self.snapshot(state))
        return Response(self.snapshot(state), status=status.HTTP_409_CONFLICT)

    @staticmethod
    def snapshot(state):
        if state and state.revision:
            return {"revision": state.revision, "data": state.data}
        return {"revision": 0, "data": None}
