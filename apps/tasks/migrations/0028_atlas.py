from collections import Counter
from fractions import Fraction
from random import Random

from django.db import migrations

from ._atlas_numbers import exercises
from ._atlas_pairs import PAIRS


def cards():
    for slug, (term, meaning, text) in PAIRS.items():
        pairs = [line.split("|") for line in text.strip().splitlines()]
        rng = Random(slug)
        for reverse in (0, 1):
            source, target = (meaning, term) if reverse else (term, meaning)
            for index, pair in enumerate(pairs):
                cue, answer = pair[reverse], pair[1-reverse]
                others = [item[1-reverse] for j, item in enumerate(pairs) if j != index]
                prompt = f"{source[0].upper() + source[1:]}: «{cue}». Что подходит в пару? Категория ответа — {target}."
                if slug in ("english", "tajik"):
                    prompt = f"Как перевести «{cue}» на " + (("английский" if slug=="english" else "таджикский") if reverse else "русский") + " язык?"
                elif slug=="history":
                    prompt = f"Какое событие произошло в {cue} году?" if reverse else f"В каком году произошло событие «{cue}»?"
                elif slug=="literature":
                    prompt = f"Какое произведение написал {cue}?" if reverse else f"Кто написал произведение «{cue}»?"
                elif slug=="geography":
                    prompt = f"Для какой страны {cue} — столица?" if reverse else f"Страна на карте — {cue}. Назови её столицу."
                elif slug=="chemistry":
                    prompt = f"Как записать символ элемента «{cue}»?" if reverse else f"Как называется элемент с символом {cue}?"
                elif slug=="russian":
                    prompt = f"В каком слове пропуск можно проверить словом «{cue}»?" if reverse else f"Выбери проверочное слово для «{cue}»."
                else:
                    prompt = f"{source[0].upper()+source[1:]}: «{cue}». Выбери подходящий вариант ({target})."
                explanation = f"{term[0].upper()+term[1:]}: {pair[0]}. {meaning.capitalize()}: {pair[1]}."
                yield slug, prompt, [answer, *rng.sample(others, 3)], explanation, 1

    for n in range(1, 11):
        for slug, prompt, answer, reasoning in exercises(n):
            rng = Random(prompt)
            if isinstance(answer, Fraction):
                pool = {Fraction(i, j) for j in range(2, 12) for i in range(1, j)}
                pool.update([1-answer, answer/2, answer*2])
                pool = sorted(x for x in pool if 0 < x < 1 and x != answer)
            else:
                step = max(1, answer // 8)
                pool = sorted({answer + d*s for d in (-3,-2,-1,1,2,3) for s in (1,step) if answer+d*s >= 0})
            choices = [str(answer), *map(str, rng.sample(pool, 3))]
            yield slug, prompt, choices, f"{reasoning} Ответ: {answer}.", 2


def seed(apps, schema_editor):
    db = schema_editor.connection.alias
    category = apps.get_model("skills", "SkillCategory")
    question = apps.get_model("tasks", "QuizQuestion")
    ids = dict(category.objects.using(db).values_list("slug", "id"))
    existing = set(question.objects.using(db).values_list("category_id", "prompt"))
    batch = []
    counts = Counter()
    for slug, prompt, choices, explanation, difficulty in cards():
        counts[slug] += 1
        if slug not in ids or (ids[slug], prompt) in existing:
            continue
        if len(prompt)>950 or len(set(choices))!=4 or any(not c or len(c)>200 for c in choices):
            raise ValueError(f"Invalid card: {slug}, {prompt}")
        correct = choices[0]
        Random("atlas:"+prompt).shuffle(choices)
        batch.append(question(category_id=ids[slug], prompt=prompt,
            option_a=choices[0], option_b=choices[1], option_c=choices[2], option_d=choices[3],
            correct_index=choices.index(correct), explanation=explanation, difficulty=difficulty))
        existing.add((ids[slug],prompt))
    if len(counts)!=32 or set(counts.values())!={40}:
        raise ValueError(counts)
    question.objects.using(db).bulk_create(batch, batch_size=75)


class Migration(migrations.Migration):
    dependencies = [("tasks","0027_course_certificate")]
    operations = [migrations.RunPython(seed, migrations.RunPython.noop)]

