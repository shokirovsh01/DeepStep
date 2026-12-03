from random import Random

from django.db import migrations, models

from ._bank_applied_exercises import applied_exercises

TARGET = 80
PROMPT_LIMIT = 950
SUBJECTS = (
    "javascript", "python", "web", "algebra", "english", "geography", "history", "physics",
    "chemistry", "geometry", "biology", "russian", "literature", "astronomy", "ecology",
    "music", "art", "tajik", "linear-algebra", "calculus", "statistics", "probability",
    "economics", "logic", "research-methods", "discrete-math", "football", "basketball",
    "chess", "athletics", "swimming", "volleyball",
)


def options(row):
    return [row.option_a, row.option_b, row.option_c, row.option_d]


def candidates(slug, source):
    yield from applied_exercises(slug)
    points = [
        (row.prompt, options(row)[row.correct_index], row.explanation,
         options(row)[(row.correct_index + 1) % 4])
        for row in source
    ]
    usable = [
        point for point in points
        if len(point[0]) <= 145 and max(len(point[1]), len(point[3])) <= 115
    ]
    random = Random(slug)
    for index, (prompt, correct, explanation, _) in enumerate(points):
        others = [point for point in points if point[0] != prompt and point[2] != explanation]
        random.shuffle(others)
        definitions = list(dict.fromkeys(point[2] for point in others if len(point[2]) <= 200))
        prompts = list(dict.fromkeys(point[0] for point in others if len(point[0]) <= 200))
        if len(explanation) <= 200 and len(definitions) >= 3:
            yield (
                f"Выбери объяснение ответа «{correct}».\n{prompt}",
                [explanation, *definitions[:3]],
                explanation,
            )
        if len(prompt) <= 200 and len(prompts) >= 3:
            yield (
                f"К какому заданию подходит это объяснение?\n{explanation}",
                [prompt, *prompts[:3]],
                f"Задание «{prompt}» имеет ответ «{correct}». {explanation}",
            )
        if len(usable) >= 4:
            sample = random.sample(usable, 4)
            wrong_index = index % 4
            questions = "\n".join(f"{position}. {point[0]}" for position, point in enumerate(sample, 1))
            answers = [
                f"{position + 1}. {point[3 if position == wrong_index else 1]}"
                for position, point in enumerate(sample)
            ]
            wrong = sample[wrong_index]
            yield (
                f"Укажи строку, в которой ответ не соответствует вопросу.\n{questions}",
                [answers[wrong_index], *answers[:wrong_index], *answers[wrong_index + 1:]],
                f"В строке {wrong_index + 1} правильный ответ — «{wrong[1]}». {wrong[2]}",
            )

    # Additional comparisons if some original cards share one explanation.
    if len(usable) >= 4:
        for _ in range(TARGET):
            sample = random.sample(usable, 4)
            questions = "\n".join(f"{position}. {point[0]}" for position, point in enumerate(sample, 1))
            right = random.randrange(4)
            answers = [f"{position + 1}. {point[1 if position == right else 3]}" for position, point in enumerate(sample)]
            yield (
                f"Укажи строку с правильным ответом.\n{questions}",
                [answers[right], *answers[:right], *answers[right + 1:]],
                f"Верна строка {right + 1}. {sample[right][2]}",
            )


def seed(apps, schema_editor):
    Category = apps.get_model("skills", "SkillCategory")
    Question = apps.get_model("tasks", "QuizQuestion")
    database = schema_editor.connection.alias
    questions = Question.objects.using(database)
    for category in Category.objects.using(database).filter(slug__in=SUBJECTS):
        bank = questions.filter(category=category)
        source = list(bank.filter(is_published=True).order_by("pk"))
        existing = set(bank.values_list("prompt", flat=True))
        new = []
        random = Random(category.slug)
        for prompt, choices, explanation in candidates(category.slug, source):
            if len(source) + len(new) >= TARGET:
                break
            if prompt in existing or len(prompt) > PROMPT_LIMIT or len(set(choices)) != 4:
                continue
            if any(not choice or len(choice) > 200 for choice in choices):
                continue
            correct = choices[0]
            random.shuffle(choices)
            new.append(Question(
                category=category, prompt=prompt, option_a=choices[0], option_b=choices[1],
                option_c=choices[2], option_d=choices[3], correct_index=choices.index(correct),
                explanation=explanation, difficulty=2,
            ))
            existing.add(prompt)
        if len(source) + len(new) < TARGET:
            raise ValueError(f"Insufficient published source questions for {category.slug}")
        questions.bulk_create(new)


class Migration(migrations.Migration):
    dependencies = [("tasks", "0019_deepen_quiz_bank")]
    operations = [
        migrations.AlterField(
            model_name="quizquestion", name="prompt",
            field=models.CharField(max_length=PROMPT_LIMIT),
        ),
        migrations.RunPython(seed, migrations.RunPython.noop),
    ]
