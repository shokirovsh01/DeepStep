from django.db import transaction
from django.db.models import F

from apps.accounts.models import UserProfile

from .models import LearningReward


@transaction.atomic
def grant_xp(user_id, category_id, source, object_ids, points):
    if points <= 0:
        return 0

    earned = 0
    for object_id in sorted(set(object_ids)):
        _, created = LearningReward.objects.get_or_create(
            user_id=user_id,
            source=source,
            object_id=object_id,
            defaults={"category_id": category_id, "points": points},
        )
        if created:
            earned += points

    if earned:
        UserProfile.objects.get_or_create(user_id=user_id)
        UserProfile.objects.filter(user_id=user_id).update(xp=F("xp") + earned)
    return earned
