"""Regenerate Django SQLite query templates for the offline Studio lab."""
import json
from pathlib import Path

import django
from django.conf import settings

settings.configure(DATABASES={"default": {"ENGINE": "django.db.backends.sqlite3", "NAME": ":memory:"}})
django.setup()
from django.db import models


class Student(models.Model):
    name = models.CharField(max_length=50)
    team = models.CharField(max_length=20)
    score = models.IntegerField()

    class Meta:
        app_label = "lab"
        db_table = "students"


queries = {}
for lookup in ("gte", "lte", "exact"):
    filtered = Student.objects.filter(**{"score__" + lookup: 42})
    for order in ("-score", "score", "name", "team"):
        if order == "team":
            query = filtered.values("team").annotate(total=models.Count("id")).order_by("team")
        else:
            query = filtered.values("name", "team", "score").order_by(order, "id")
        sql, params = query.query.sql_with_params()
        assert params == (42,)
        queries[lookup + ":" + order] = sql.replace("%s", "?")
Path(__file__).with_name("src").joinpath("pages/ormQueries.json").write_text(
    json.dumps(queries, indent=2) + "\n", encoding="utf8"
)
