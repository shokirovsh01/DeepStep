from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [("accounts", "0016_league")]
    operations = [
        migrations.AddField(model_name="supportthread", name="screenshot",
                            field=models.BinaryField(editable=False, null=True)),
    ]
