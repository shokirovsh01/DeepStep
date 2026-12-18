from django.db import migrations, models
from django.conf import settings


class Migration(migrations.Migration):
    dependencies = [('accounts', '0011_notification_events')]
    operations = [migrations.CreateModel(name='Orbit', fields=[
        ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
        ('user', models.OneToOneField(on_delete=models.CASCADE, to=settings.AUTH_USER_MODEL)),
        ('state', models.JSONField(default=dict)),
        ('version', models.PositiveIntegerField(default=0)),
    ])]
