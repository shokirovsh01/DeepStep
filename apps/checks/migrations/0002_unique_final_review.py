from django.db import migrations, models


def reopen_unverified_submissions(apps, schema_editor):
    Review = apps.get_model("checks", "AIReview")
    Submission = apps.get_model("submissions", "SubmissionVersion")
    database = schema_editor.connection.alias
    reviews = Review.objects.using(database)
    verified = reviews.filter(score__isnull=False).exclude(summary__startswith="Mock review for ")
    Submission.objects.using(database).filter(
        status="reviewed", pk__in=reviews.values("submission_id")
    ).exclude(pk__in=verified.values("submission_id")).update(status="submitted")


class Migration(migrations.Migration):
    dependencies = [
        ("checks", "0001_initial"),
        ("submissions", "0002_solutionbranch_is_public_branchcomment_branchlike"),
    ]

    operations = [
        migrations.AddField(
            model_name="aireview",
            name="is_final",
            field=models.BooleanField(default=False),
        ),
        migrations.AddConstraint(
            model_name="aireview",
            constraint=models.UniqueConstraint(
                fields=["submission"],
                condition=models.Q(is_final=True),
                name="unique_final_review_per_submission",
            ),
        ),
        migrations.RunPython(reopen_unverified_submissions, migrations.RunPython.noop),
    ]
