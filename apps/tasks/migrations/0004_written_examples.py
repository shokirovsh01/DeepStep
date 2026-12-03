from django.db import migrations


TASKS = (
    (
        "when-to-use-list-or-dict",
        "Список или словарь?",
        "В приложении нужно хранить список покупок по порядку и быстро находить "
        "цену товара по его названию.\n\nОбъясните, какую структуру данных вы выберете "
        "для каждой части задачи: список или словарь. Приведите небольшой пример. "
        "Можно ответить своими словами или добавить код.",
        (
            ("Выбор структуры", "Выбрана подходящая структура для каждого случая и объяснено почему.", 6),
            ("Пример", "Пример показывает, как хранить порядок или находить значение по ключу.", 4),
        ),
    ),
    (
        "write-helpful-form-errors",
        "Как помочь пользователю исправить поле?",
        "В форме регистрации пользователь ввёл адрес без символа @. "
        "Придумайте сообщение об ошибке и объясните, где вы его покажете. "
        "Опишите, что произойдёт с уже заполненными полями после отправки формы.",
        (
            ("Сообщение об ошибке", "Сообщение называет поле и объясняет, что нужно исправить.", 5),
            ("Поведение формы", "Описано расположение подсказки и сохранение введённых данных.", 5),
        ),
    ),
)


def add_examples(apps, schema_editor):
    Challenge = apps.get_model("tasks", "Challenge")
    Criterion = apps.get_model("tasks", "EvaluationCriterion")
    database = schema_editor.connection.alias

    for slug, title, description, criteria in TASKS:
        challenge, created = Challenge.objects.using(database).get_or_create(
            slug=slug,
            defaults={"title": title, "description": description, "difficulty": "easy"},
        )
        if created:
            Criterion.objects.using(database).bulk_create([
                Criterion(challenge=challenge, title=name, description=notes, max_score=score)
                for name, notes, score in criteria
            ])


class Migration(migrations.Migration):
    dependencies = [("tasks", "0003_seed_quiz_questions")]

    operations = [migrations.RunPython(add_examples, migrations.RunPython.noop)]
