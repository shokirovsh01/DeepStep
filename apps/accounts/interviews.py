from django.db import transaction
from rest_framework import serializers
from rest_framework.generics import GenericAPIView
from rest_framework.permissions import IsAuthenticated
from .conversations import private
from .models import InterviewAttempt, User


class Attempt(serializers.ModelSerializer):
    route = serializers.ChoiceField(choices=["backend","frontend","data"])
    level = serializers.IntegerField(min_value=0,max_value=1)
    answers = serializers.ListField(child=serializers.IntegerField(min_value=-1,max_value=2),min_length=4,max_length=4)
    checks = serializers.ListField(child=serializers.BooleanField(),min_length=4,max_length=4)
    elapsed = serializers.IntegerField(min_value=0,max_value=86400)
    source = serializers.CharField(max_length=8000,allow_blank=True,trim_whitespace=False)

    class Meta:
        model = InterviewAttempt
        fields = ["key","created","route","level","answers","checks","elapsed","source"]
        validators = []


class Interviews(GenericAPIView):
    permission_classes = [IsAuthenticated]
    serializer_class = Attempt

    def get(self, request):
        rows = InterviewAttempt.objects.filter(user=request.user).order_by("-id")[:20]
        return private({"rows":Attempt(rows,many=True).data})

    @transaction.atomic
    def post(self, request):
        form = self.get_serializer(data=request.data)
        form.is_valid(raise_exception=True)
        data = form.validated_data
        owner = User.objects.select_for_update().get(pk=request.user.pk)
        rows = InterviewAttempt.objects.filter(user=owner)
        rows.get_or_create(user=owner,key=data.pop("key"),defaults=data)
        stale = list(rows.order_by("-id").values_list("pk",flat=True)[20:])
        if stale:
            rows.filter(pk__in=stale).delete()
        return self.get(request)
