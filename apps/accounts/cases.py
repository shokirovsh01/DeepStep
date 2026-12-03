from random import SystemRandom

from django.db import transaction
from django.db.models import F
from drf_spectacular.utils import extend_schema
from rest_framework import serializers, status
from rest_framework.generics import GenericAPIView
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from .badges import BADGES, badge_info
from .models import TitleUnlock, UserProfile
from .titles import ACHIEVEMENTS, CASE_PRICE, TITLES, title_info


class CaseRequestSerializer(serializers.Serializer):
    request_id = serializers.UUIDField()


class TitleChoiceSerializer(serializers.Serializer):
    code = serializers.ChoiceField(choices=("", *TITLES, *ACHIEVEMENTS), allow_blank=True)


class BadgeChoiceSerializer(serializers.Serializer):
    code = serializers.ChoiceField(choices=("", *BADGES), allow_blank=True)


def case_balance(profile):
    legacy_spend = max(0, profile.case_points_spent - profile.case_xp_spent)
    return max(0, profile.xp - legacy_spend)


def collection_data(profile, catalog=TITLES, item_info=title_info, active_field="active_title"):
    owned = set(profile.titles.filter(code__in=catalog).values_list("code", flat=True))
    weight = sum(item[1] for item in catalog.values())
    return {
        "points": case_balance(profile), "xp": profile.xp, "cost": CASE_PRICE,
        "active": item_info(getattr(profile, active_field)),
        "catalog": [
            {**item_info(code), "owned": code in owned, "chance": round(100 * item[1] / weight, 1)}
            for code, item in catalog.items()
        ],
    }


class TitleCaseView(GenericAPIView):
    serializer_class = CaseRequestSerializer
    permission_classes = [IsAuthenticated]
    catalog = TITLES
    item_info = staticmethod(title_info)
    active_field = "active_title"

    def collection(self, profile):
        return collection_data(profile, self.catalog, self.item_info, self.active_field)

    @extend_schema(request=None)
    def get(self, request):
        profile, _ = UserProfile.objects.get_or_create(user=request.user)
        return Response(self.collection(profile))

    def post(self, request):
        form = self.get_serializer(data=request.data)
        form.is_valid(raise_exception=True)
        profile, _ = UserProfile.objects.get_or_create(user=request.user)
        return self.open_case(profile, form.validated_data["request_id"])

    @transaction.atomic
    def open_case(self, profile, request_id):
        # Serialize openings across both case types before checking the shared balance.
        UserProfile.objects.filter(pk=profile.pk).update(case_points_spent=F("case_points_spent"))
        profile.refresh_from_db()
        previous = profile.case_openings.filter(request_id=request_id).first()
        if previous:
            if previous.code not in self.catalog:
                return Response({"code": "case_request_used"}, status=status.HTTP_409_CONFLICT)
            return Response({
                **self.collection(profile), "prize": self.item_info(previous.code), "duplicate": previous.duplicate,
            })
        legacy = profile.titles.filter(request_id=request_id).first()
        if legacy:
            if legacy.code not in self.catalog:
                return Response({"code": "case_request_used"}, status=status.HTTP_409_CONFLICT)
            return Response({**self.collection(profile), "prize": self.item_info(legacy.code), "duplicate": False})
        owned = set(profile.titles.filter(code__in=self.catalog).values_list("code", flat=True))
        if self.catalog.keys() <= owned:
            return Response({"code": "collection_complete"}, status=status.HTTP_409_CONFLICT)
        if case_balance(profile) < CASE_PRICE:
            return Response({"code": "case_insufficient_points"}, status=status.HTTP_409_CONFLICT)

        prize = SystemRandom().choices(list(self.catalog), weights=[item[1] for item in self.catalog.values()], k=1)[0]
        duplicate = prize in owned
        profile.case_openings.create(request_id=request_id, code=prize, duplicate=duplicate)
        if not duplicate:
            TitleUnlock.objects.create(profile=profile, code=prize, request_id=request_id)
        profile.xp -= CASE_PRICE
        profile.case_xp_spent += CASE_PRICE
        profile.case_points_spent += CASE_PRICE
        fields = ["xp", "case_points_spent", "case_xp_spent"]
        if not duplicate and not getattr(profile, self.active_field):
            setattr(profile, self.active_field, prize)
            fields.append(self.active_field)
        profile.save(update_fields=fields)
        return Response({**self.collection(profile), "prize": self.item_info(prize), "duplicate": duplicate})


class BadgeCaseView(TitleCaseView):
    catalog = BADGES
    item_info = staticmethod(badge_info)
    active_field = "active_badge"


class TitleChoiceView(GenericAPIView):
    serializer_class = TitleChoiceSerializer
    permission_classes = [IsAuthenticated]
    case_view = TitleCaseView

    def post(self, request):
        form = self.get_serializer(data=request.data)
        form.is_valid(raise_exception=True)
        profile, _ = UserProfile.objects.get_or_create(user=request.user)
        code = form.validated_data["code"]
        if code and not profile.titles.filter(code=code).exists():
            raise serializers.ValidationError({"code": "This item is not in your collection."})
        case = self.case_view()
        setattr(profile, case.active_field, code)
        profile.save(update_fields=[case.active_field])
        return Response(case.collection(profile))


class BadgeChoiceView(TitleChoiceView):
    serializer_class = BadgeChoiceSerializer
    case_view = BadgeCaseView
