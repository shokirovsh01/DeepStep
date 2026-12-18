from django.db import migrations, models
import django.db.models.deletion


class Migration(migrations.Migration):
    dependencies = [("tasks", "0022_chess_clocks")]

    operations = [
        migrations.AddField(model_name="chessmatch", name="rematch_requested",
                            field=models.CharField(blank=True, db_default="", default="", max_length=1)),
        migrations.AddField(model_name="chessmatch", name="rematch",
                            field=models.OneToOneField(blank=True, null=True, related_name="previous_match",
                                                       on_delete=django.db.models.deletion.SET_NULL,
                                                       to="tasks.chessmatch")),
    ]
