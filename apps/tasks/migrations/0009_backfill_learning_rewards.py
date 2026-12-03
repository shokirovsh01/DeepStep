from django.db import migrations
from django.db.models import F, Sum


def backfill_rewards(apps, schema_editor):
    database = schema_editor.connection.alias
    Attempt = apps.get_model("tasks", "QuizAttempt")
    Reward = apps.get_model("tasks", "LearningReward")
    Profile = apps.get_model("accounts", "UserProfile")
    Review = apps.get_model("checks", "AIReview")
    Question = apps.get_model("tasks", "QuizQuestion")

    attempts = Attempt.objects.using(database).order_by("created_at", "pk")
    for attempt in attempts.iterator():
        correct_ids = {
            item["question_id"] for item in attempt.feedback if item.get("is_correct")
        }
        question_ids = Question.objects.using(database).filter(
            pk__in=correct_ids, category_id=attempt.category_id
        ).values_list("pk", flat=True)
        earned = 0
        for question_id in question_ids:
            _, created = Reward.objects.using(database).get_or_create(
                user_id=attempt.user_id,
                source="quiz",
                object_id=question_id,
                defaults={"category_id": attempt.category_id, "points": 1},
            )
            earned += int(created)
        if earned:
            Profile.objects.using(database).get_or_create(user_id=attempt.user_id)
            Profile.objects.using(database).filter(user_id=attempt.user_id).update(xp=F("xp") + earned)
            Attempt.objects.using(database).filter(pk=attempt.pk).update(xp_earned=F("xp_earned") + earned)

    reviews = (
        Review.objects.using(database).filter(score__gt=0)
        .exclude(summary__startswith="Mock review for ")
        .select_related("submission__branch__challenge").order_by("created_at", "pk")
    )
    for review in reviews.iterator():
        branch = review.submission.branch
        challenge = branch.challenge
        maximum = challenge.criteria.aggregate(total=Sum("max_score"))["total"] or 0
        if not maximum:
            continue
        points = max(2, min(5, 5 * review.score // min(maximum, 32767)))
        category = challenge.skills.order_by("category_id").values_list("category_id", flat=True).first()
        Reward.objects.using(database).get_or_create(
            user_id=branch.user_id,
            source="written",
            object_id=challenge.pk,
            defaults={"category_id": category, "points": points},
        )


class Migration(migrations.Migration):
    dependencies = [
        ("tasks", "0008_school_subjects"),
        ("checks", "0003_aireview_xp_earned"),
        ("submissions", "0003_submissionversion_solution_photo_and_more"),
    ]

    operations = [migrations.RunPython(backfill_rewards, migrations.RunPython.noop)]
