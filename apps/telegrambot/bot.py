from secrets import token_hex

from apps.tasks.models import PracticeAttempt, PracticeSet

from .clients import BackendError, DeepStepClient, TelegramError
from .linking import bind_account
from .models import TelegramConnection

DAILY = "/challenges/quiz/daily/"
TRAININGS = "/study/trainings/"
LETTERS = ("А", "Б", "В", "Г")
VERDICTS = {
    "correct": "Решение верное.",
    "partial": "Есть что исправить.",
    "incorrect": "В решении есть ошибка.",
    "unclear": "Не удалось проверить решение.",
}


def keyboard(*entries, columns=1):
    buttons = [{"text": label, "callback_data": action} for label, action in entries]
    return [buttons[index:index + columns] for index in range(0, len(buttons), columns)]


MENU = keyboard(
    ("Задание дня", "m:today"), ("Тест по своей теме", "m:quiz"),
    ("Повторить ошибки в работах", "m:mistakes"), ("Ошибки в тестах", "m:retry"),
    ("Мой прогресс", "m:progress"), ("Продолжить", "m:continue"),
)


class TelegramBot:
    def __init__(self, telegram, api_factory=DeepStepClient):
        self.telegram = telegram
        self.api_factory = api_factory

    def handle(self, update):
        callback = update.get("callback_query")
        message = callback.get("message", {}) if callback else update.get("message", {})
        actor = callback.get("from", {}) if callback else message.get("from", {})
        chat = message.get("chat") or {}
        telegram_id = actor.get("id")
        if chat.get("type") != "private" or telegram_id is None or chat.get("id") != telegram_id:
            if callback:
                self.acknowledge(callback["id"], "Открой личный чат с ботом.")
            return

        connection = TelegramConnection.objects.select_related("user").filter(
            telegram_id=telegram_id, user__is_active=True,
        ).first()
        if callback:
            self.acknowledge(callback["id"])
            if connection:
                dialog = Dialog(self.telegram, connection, self.api_factory(connection))
                self.run(dialog, dialog.click, callback.get("data", ""))
            else:
                self.link_instructions(telegram_id)
            return

        text = (message.get("text") or "").strip()
        command, _, argument = text.partition(" ")
        command = command.split("@", 1)[0].lower()
        argument = argument.strip()
        if (command == "/start" and argument) or command == "/link":
            if connection is not None:
                self.telegram.send(telegram_id, "Этот Telegram уже привязан к DeepStep.", MENU)
                return
            outcome = bind_account(argument, telegram_id)
            if outcome == "linked":
                self.telegram.send(telegram_id, "Аккаунт DeepStep подключён. Результаты будут доступны и на сайте.", MENU)
            else:
                self.link_instructions(telegram_id, "Код истёк, уже использован или аккаунт привязан.")
            return
        if connection is None:
            self.link_instructions(telegram_id)
            return

        dialog = Dialog(self.telegram, connection, self.api_factory(connection))
        self.run(dialog, dialog.message, text, command, argument)

    def acknowledge(self, callback_id, text=""):
        try:
            self.telegram.call("answerCallbackQuery", {"callback_query_id": callback_id, "text": text})
        except TelegramError as error:
            if error.status != 400:
                raise

    def link_instructions(self, chat_id, prefix=""):
        instructions = "Открой профиль на сайте DeepStep, нажми «Подключить Telegram» и используй ссылку или отправь /link КОД."
        self.telegram.send(chat_id, f"{prefix}\n\n{instructions}" if prefix else instructions)

    def run(self, dialog, action, *args):
        try:
            action(*args)
        except BackendError as error:
            if error.code == "telegram_unlinked" or error.status in (401, 403):
                self.link_instructions(dialog.chat_id)
            elif error.status == 429:
                dialog.send("Запросов слишком много. Подожди минуту и попробуй снова.")
            elif error.code == "training_step_changed":
                dialog.send("Ты уже изменил эту тренировку. Открой её заново.", MENU)
            elif error.status == 409 and dialog.state.get("kind") == "daily":
                dialog.save({})
                dialog.send("Задание дня обновилось. Открой новое через /today.", MENU)
            else:
                dialog.send("Запрос пока не удалось завершить. Чтобы вернуться к этому заданию, нажми «Продолжить».", MENU)


class Dialog:
    def __init__(self, telegram, connection, api):
        self.telegram = telegram
        self.connection = connection
        self.api = api
        self.chat_id = connection.telegram_id
        self.state = connection.state
        self.locale = "ru"  # The first version of the bot's interface is Russian.

    def save(self, state):
        changed = TelegramConnection.objects.filter(pk=self.connection.pk).update(state=state)
        if not changed:
            raise BackendError(403, "telegram_unlinked")
        self.state = state

    def send(self, text, buttons=None):
        if not TelegramConnection.objects.filter(pk=self.connection.pk, user__is_active=True).exists():
            raise BackendError(403, "telegram_unlinked")
        self.telegram.send(self.chat_id, text, buttons)

    def get(self, path, **params):
        return self.api.request("GET", path, params=params or None)

    def post(self, path, **data):
        return self.api.request("POST", path, data=data)

    def message(self, text, command, argument):
        if command == "/quiz":
            self.topic(argument)
            return
        commands = {
            "/start": self.menu, "/help": self.menu, "/today": self.today,
            "/mistakes": self.mistakes, "/retry": self.retry, "/progress": self.progress,
            "/continue": self.resume, "/cancel": self.cancel,
        }
        if command in commands:
            commands[command]()
        elif command.startswith("/"):
            self.menu()
        elif self.state.get("kind") == "topic" and text:
            self.topic(text)
        elif self.state.get("kind") == "training" and text:
            self.answer_training(text)
        else:
            self.send("Выбери действие в меню. В тесте отвечай кнопками под вопросом.", MENU)

    def click(self, data):
        if data.startswith("m:"):
            actions = {
                "today": self.today, "quiz": self.topic, "mistakes": self.mistakes,
                "retry": self.retry, "progress": self.progress, "continue": self.resume,
            }
            action = actions.get(data[2:])
            if action:
                action()
        elif data.startswith("d:") and self.state.get("kind") == "subjects":
            slug = data[2:]
            if slug in self.state["slugs"]:
                self.open_daily(slug)
        elif data.startswith("q:"):
            self.answer_quiz(data)
        elif data == "t:next" and self.state.get("kind") == "training_reviewed":
            self.show_training(self.state["training_id"])
        else:
            self.send("Эта кнопка относится к прошлому заданию. Нажми «Продолжить».", MENU)

    def menu(self):
        self.send(f"DeepStep · {self.connection.user.username}\nВыбери формат занятия.", MENU)

    def cancel(self):
        self.save({})
        self.send("Текущий черновик в боте закрыт. Сданные работы сохранены в аккаунте.", MENU)

    def today(self):
        daily = self.get(DAILY)
        if daily.get("result"):
            if self.state.get("kind") in ("subjects", "daily"):
                self.save({})
            self.quiz_result(daily["result"], daily["questions"], "Задание дня уже выполнено")
            return
        if self.state.get("kind") == "daily" and self.state.get("day") == daily["day"]:
            self.show_question()
            return
        categories = self.get("/challenges/quiz/categories/")
        if not categories:
            self.send("Пока нет предметов для задания дня.", MENU)
            return
        self.save({"kind": "subjects", "slugs": [item["slug"] for item in categories]})
        self.send("Выбери предмет для задания дня.", keyboard(
            *((item["name"], f"d:{item['slug']}") for item in categories[:48]), columns=2,
        ))

    def open_daily(self, slug):
        daily = self.get(DAILY, category=slug)
        if daily.get("result"):
            self.quiz_result(daily["result"], daily["questions"], "Задание дня уже выполнено")
            return
        self.start_quiz("daily", daily["category"]["name"], daily["questions"],
                        token=daily["token"], day=daily["day"])

    def topic(self, title=""):
        if not title:
            self.save({"kind": "topic"})
            self.send("Напиши тему в одном сообщении, например «параллельное соединение проводников».")
            return
        if not 3 <= len(title) <= 300:
            self.save({"kind": "topic"})
            self.send("Тема должна быть длиной от 3 до 300 символов. Попробуй ещё раз.")
            return

        self.save({"kind": "topic", "topic": title})
        self.send("Готовлю и перепроверяю пять вопросов.")
        opened = self.post("/challenges/quiz/generate/", topic=title, locale=self.locale, save=True)
        self.save({"kind": "topic_created", "practice_id": opened["id"]})
        self.open_generated(opened["id"])

    def open_generated(self, practice_id):
        practice = self.get(f"/practice/{practice_id}/")
        if practice.get("result"):
            self.save({})
            self.quiz_result(practice["result"], practice["questions"], practice["title"])
            return
        self.start_quiz("ai", practice["title"], practice["questions"], practice_id=practice_id)

    def retry(self):
        history = self.get("/challenges/quiz/history/list/")
        recent = next((item for item in history if item.get("retry_token")), None)
        if recent is None:
            self.send("В недавних викторинах нет ошибок для повторения.", MENU)
            return
        slug = recent["category"]["slug"]
        task = self.get(f"/challenges/quiz/{slug}/", retry=recent["retry_token"])
        self.start_quiz("retry", recent["category"]["name"], task["questions"], slug=slug, token=task["round_token"])

    def start_quiz(self, kind, title, questions, **extra):
        self.save({
            "kind": kind, "title": title, "questions": questions, "answers": [],
            "nonce": token_hex(6), **extra,
        })
        self.show_question()

    def show_question(self):
        current = len(self.state["answers"])
        questions = self.state["questions"]
        if current >= len(questions):
            self.finish_quiz()
            return
        question = questions[current]
        lines = [self.state["title"], f"Вопрос {current + 1} из {len(questions)}", "", question["prompt"], ""]
        lines.extend(f"{label}. {option}" for label, option in zip(LETTERS, question["options"]))
        buttons = keyboard(
            *((label, f"q:{self.state['nonce']}:{current}:{index}") for index, label in enumerate(LETTERS)), columns=4,
        )
        self.send("\n".join(lines), buttons)

    def answer_quiz(self, data):
        if self.state.get("kind") not in ("daily", "ai", "retry"):
            self.send("Этот тест уже закрыт.", MENU)
            return
        current = len(self.state["answers"])
        if current >= len(self.state["questions"]):
            self.finish_quiz()
            return
        prefix = f"q:{self.state['nonce']}:{current}:"
        if not data.startswith(prefix) or data[len(prefix):] not in ("0", "1", "2", "3"):
            self.send("Этот вопрос уже пройден. Нажми «Продолжить».", MENU)
            return
        self.save({**self.state, "answers": [*self.state["answers"], int(data[-1])]})
        self.show_question()

    def finish_quiz(self):
        state = self.state
        if state["kind"] == "daily":
            response = self.post(DAILY, token=state["token"], answers=state["answers"])
            result, questions = response["result"], response["questions"]
        elif state["kind"] == "retry":
            result = self.post(f"/challenges/quiz/{state['slug']}/", round_token=state["token"], answers=state["answers"])
            questions = state["questions"]
        else:
            response = self.post(f"/practice/{state['practice_id']}/", answers=state["answers"])
            result, questions = response["result"], response["questions"]
        self.save({})
        self.quiz_result(result, questions, state["title"])

    def quiz_result(self, result, questions, title):
        total = len(questions)
        lines = [title, f"Верных ответов {result['score']} из {total}."]
        if result.get("xp_earned"):
            lines.append(f"XP за эту попытку: +{result['xp_earned']}.")
        for index, (review, question) in enumerate(zip(result["feedback"], questions), 1):
            if review["is_correct"]:
                continue
            answer = question["options"][review["correct_index"]]
            lines.extend(("", f"Вопрос {index}. Правильный ответ: {answer}.", review["explanation"]))
        self.send("\n".join(lines), MENU)

    def mistakes(self):
        try:
            response = self.post(TRAININGS, size=3)
        except BackendError as error:
            if error.code != "training_no_mistakes":
                raise
            self.send("В разобранных работах нет открытых ошибок. Можно повторить ошибки из викторин.", MENU)
            return
        self.show_training(response["id"])

    def show_training(self, training_id):
        data = self.get(f"{TRAININGS}{training_id}/")
        current = data["current"]
        if current is None:
            summary = data["summary"]
            self.save({})
            self.send(
                f"Тренировка завершена. Исправлено ошибок: {len(summary['fixed'])}. "
                f"Осталось повторить: {len(summary['remaining'])}.", MENU,
            )
            return

        self.save({"kind": "training", "training_id": training_id, "step_id": current["id"]})
        if not current["task"]:
            self.send("Подбираю задачу по твоей ошибке.")
            data = self.post(f"{TRAININGS}{training_id}/steps/{current['id']}/exercise/", locale=self.locale)
            current = data["current"]
            if current is None or current["id"] != self.state["step_id"]:
                self.show_training(training_id)
                return
        self.send(f"Задача {current['position']} из {data['total']}. Ответь текстом.\n\n{current['task']}")

    def answer_training(self, answer):
        if len(answer) > 8000:
            self.send("Разбей ход решения на краткие шаги до 8000 символов и отправь ещё раз.")
            return
        training_id = self.state["training_id"]
        step_id = self.state["step_id"]
        self.send("Проверяю ход решения.")
        result = self.post(f"{TRAININGS}{training_id}/steps/{step_id}/answer/", locale=self.locale, solution=answer)
        self.save({"kind": "training_reviewed", "training_id": training_id})
        text = "\n".join((VERDICTS.get(result["verdict"], ""), result["summary"], *result["improvements"]))
        self.send(text, keyboard(("Следующая задача или итог", "t:next")))

    def resume(self):
        mode = self.state.get("kind")
        if mode in ("daily", "subjects"):
            self.today()
        elif mode in ("ai", "retry"):
            self.show_question()
        elif mode in ("training", "training_reviewed"):
            self.show_training(self.state["training_id"])
        elif mode == "topic_created":
            self.open_generated(self.state["practice_id"])
        elif mode == "topic":
            self.topic(self.state.get("topic", ""))
        else:
            self.menu()

    def progress(self):
        stats = self.get("/statistics/me/")
        totals = stats["totals"]
        generated = PracticeAttempt.objects.filter(
            user_id=self.connection.user_id, finished_at__isnull=False, practice__kind=PracticeSet.AI,
        ).count()
        self.send(
            f"{stats['member']['username']} · {stats['member']['xp']} XP\n"
            f"Викторины: {totals['quiz_runs']} · Тесты по своей теме: {generated}\n"
            f"Тренировки: {totals['trainings']} · Исправлено ошибок: {totals['fixed']}\n"
            f"Ошибок к повторению: {totals['open']}.", MENU,
        )
