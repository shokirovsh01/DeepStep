from django.db import migrations

from ._practice_bank_humanities import BANK as HUMANITIES
from ._practice_bank_programming import BANK as PROGRAMMING
from ._practice_bank_quant_school import BANK as QUANT_SCHOOL
from ._practice_bank_quant_university import BANK as QUANT_UNIVERSITY
from ._practice_bank_science import BANK as SCIENCE
from ._practice_bank_sport import BANK as SPORT
from ._practice_bank_university import BANK as UNIVERSITY


def add_questions(apps, schema_editor):
    database = schema_editor.connection.alias
    Category = apps.get_model("skills", "SkillCategory")
    Question = apps.get_model("tasks", "QuizQuestion")
    categories = Category.objects.using(database)
    questions = Question.objects.using(database)

    for bank in (HUMANITIES, SCIENCE, SPORT, UNIVERSITY, PROGRAMMING, QUANT_SCHOOL, QUANT_UNIVERSITY):
        for section in bank.strip().lstrip("@").split("\n@"):
            slug, *rows = section.strip().splitlines()
            category = categories.get(slug=slug)
            for index, row in enumerate(rows):
                prompt, correct, *wrong, explanation = [value.strip() for value in row.split("|")]
                if len(wrong) != 3 or len(set([correct, *wrong])) != 4 or not explanation:
                    raise ValueError(f"Invalid question in {slug}: {prompt}")
                correct_index = index % 4
                wrong.insert(correct_index, correct)
                questions.get_or_create(
                    category=category,
                    prompt=prompt,
                    defaults={
                        "option_a": wrong[0], "option_b": wrong[1], "option_c": wrong[2],
                        "option_d": wrong[3], "correct_index": correct_index,
                        "explanation": explanation, "difficulty": 2,
                    },
                )


class Migration(migrations.Migration):
    dependencies = [("tasks", "0018_expand_quiz_bank")]
    operations = [migrations.RunPython(add_questions, migrations.RunPython.noop)]
