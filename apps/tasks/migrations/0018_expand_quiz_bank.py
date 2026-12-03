from django.db import migrations

from ._bank_extra import BANK as EXTRA
from ._bank_school import BANK as SCHOOL
from ._bank_sport import BANK as SPORT
from ._bank_university import BANK as UNIVERSITY


def seed_bank(apps, schema_editor):
    database = schema_editor.connection.alias
    Category = apps.get_model("skills", "SkillCategory")
    Question = apps.get_model("tasks", "QuizQuestion")
    categories = Category.objects.using(database)
    questions = Question.objects.using(database)

    for bank in (SCHOOL, UNIVERSITY, SPORT, EXTRA):
        for section in bank.strip().lstrip("@").split("\n@"):
            header, *rows = section.strip().splitlines()
            slug, name, group = header.split(";")
            category, _ = categories.get_or_create(slug=slug, defaults={"name": name, "quiz_group": group})
            if category.quiz_group == "other":
                categories.filter(pk=category.pk).update(quiz_group=group)
            for index, row in enumerate(rows):
                prompt, correct, distractor_a, distractor_b, distractor_c, explanation = row.split("|")
                correct_index = index % 4
                options = [distractor_a, distractor_b, distractor_c]
                options.insert(correct_index, correct)
                questions.get_or_create(
                    category=category,
                    prompt=prompt,
                    defaults={
                        "option_a": options[0],
                        "option_b": options[1],
                        "option_c": options[2],
                        "option_d": options[3],
                        "correct_index": correct_index,
                        "explanation": explanation,
                        "difficulty": 2 if group == "university" else 1,
                    },
                )


class Migration(migrations.Migration):
    dependencies = [
        ("tasks", "0017_worksheet_state"),
        ("skills", "0003_category_quiz_group"),
    ]

    # Keep questions and earned progress if application code is rolled back.
    operations = [migrations.RunPython(seed_bank, migrations.RunPython.noop)]
