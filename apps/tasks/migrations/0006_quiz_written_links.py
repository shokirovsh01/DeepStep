from django.db import migrations


TOPICS = (
    ("python", "practice-python-basics", "Основы Python", "when-to-use-list-or-dict"),
    ("javascript", "practice-js-arrays", "Массивы JavaScript", "choose-javascript-array-methods"),
    ("web", "practice-web-forms", "Веб-формы", "write-helpful-form-errors"),
)


def link_written_tasks(apps, schema_editor):
    Challenge = apps.get_model("tasks", "Challenge")
    Criterion = apps.get_model("tasks", "EvaluationCriterion")
    Category = apps.get_model("skills", "SkillCategory")
    Skill = apps.get_model("skills", "Skill")
    database = schema_editor.connection.alias

    javascript_task, created = Challenge.objects.using(database).get_or_create(
        slug="choose-javascript-array-methods",
        defaults={
            "title": "Как обработать массив цен?",
            "difficulty": "easy",
            "description": (
                "Есть массив цен [120, 95, 180]. Нужно получить новый массив цен "
                "со скидкой 10%, а отдельно — массив исходных цен не ниже 100.\n\n"
                "Объясните, какие методы JavaScript подходят для каждой задачи и почему. "
                "Покажите ожидаемые результаты и скажите, изменится ли исходный массив."
            ),
        },
    )
    if created:
        Criterion.objects.using(database).bulk_create([
            Criterion(
                challenge=javascript_task,
                title="Выбор методов",
                description="Объяснена разница между преобразованием элементов и фильтрацией.",
                max_score=6,
            ),
            Criterion(
                challenge=javascript_task,
                title="Результаты",
                description="Приведены оба результата и объяснено, что происходит с исходным массивом.",
                max_score=4,
            ),
        ])

    for category_slug, skill_slug, skill_name, challenge_slug in TOPICS:
        category = Category.objects.using(database).filter(slug=category_slug).first()
        challenge = Challenge.objects.using(database).filter(slug=challenge_slug).first()
        if category is None or challenge is None:
            continue
        skill, _ = Skill.objects.using(database).get_or_create(
            slug=skill_slug, defaults={"category": category, "title": skill_name},
        )
        challenge.skills.add(skill)


class Migration(migrations.Migration):
    dependencies = [("tasks", "0005_quiz_attempt")]

    operations = [migrations.RunPython(link_written_tasks, migrations.RunPython.noop)]
