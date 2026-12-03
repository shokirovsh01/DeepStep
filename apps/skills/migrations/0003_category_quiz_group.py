from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [("skills", "0002_newsarticle_staticpage")]

    operations = [
        migrations.AddField(
            model_name="skillcategory",
            name="quiz_group",
            field=models.CharField(max_length=16, default="other", choices=[("other","Other"),("school","School"),("university","University"),("sport","Sport"),("programming","Programming")]),
        ),
    ]
