from django.db import migrations, models
import django.db.models.deletion


class Migration(migrations.Migration):
    dependencies = [
        ("checks", "0008_titles_assistant"),
        ("submissions", "0004_version_revised_from"),
    ]
    operations = [
        migrations.CreateModel(
            name="WrittenReviewJob",
            fields=[
                ("submission", models.OneToOneField(
                    on_delete=django.db.models.deletion.CASCADE, primary_key=True,
                    serialize=False, to="submissions.submissionversion",
                )),
                ("attempt", models.UUIDField()),
                ("status", models.CharField(max_length=8)),
                ("deadline", models.DateTimeField()),
                ("lease_until", models.DateTimeField(null=True)),
            ],
        ),
    ]
