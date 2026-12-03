import re
import shutil
import subprocess
from pathlib import Path
from random import SystemRandom
from tempfile import TemporaryDirectory

from django.shortcuts import get_object_or_404
from rest_framework import serializers, status
from rest_framework.generics import GenericAPIView
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from apps.checks.chat_files import read_chat_attachment

from .models import PracticeAttempt, PracticeSet

WORDS = re.compile(r"[^\W\d_]{5,}", re.UNICODE)
STOP_WORDS = set("который которая которое которые такой такие поэтому однако если чтобы после прежде тогда".split())
NUMBERS = re.compile(r"(?<!\w)-?\d+(?:[.,]\d+)?")


class MaterialInput(serializers.Serializer):
    title = serializers.CharField(max_length=120)
    text = serializers.CharField(max_length=16000, allow_blank=True, required=False)
    attachment = serializers.FileField(required=False)
    locale = serializers.ChoiceField(choices=("ru", "en", "tg"), default="ru")

    def validate(self, data):
        if not (data.get("text") or data.get("attachment")):
            raise serializers.ValidationError("Add notes or a file.")
        return data


def local_ocr(image, locale):
    script = Path(__file__).resolve().parents[2] / "frontend" / "server-ocr.mjs"
    node, tesseract = shutil.which("node"), shutil.which("tesseract")
    language = {"ru": "rus", "en": "eng", "tg": "tgk"}[locale]
    if not (node or tesseract):
        return ""

    with TemporaryDirectory() as directory:
        photo = Path(directory) / "notes.jpg"
        photo.write_bytes(image)
        args = [tesseract, str(photo), "stdout", "-l", language] if tesseract else [node, str(script), str(photo), language]
        try:
            result = subprocess.run(args, capture_output=True, timeout=25, check=True)
        except (OSError, subprocess.SubprocessError):
            return ""
        return result.stdout.decode("utf-8", errors="replace").strip()[:18000]


def make_questions(source, locale):
    paragraphs = re.split(r"(?<=[.!?;])\s+|\n+", source)
    lines = [re.sub(r"\s+", " ", item).strip() for item in paragraphs]
    words = {item.casefold(): item for item in WORDS.findall(source) if item.casefold() not in STOP_WORDS}
    random = SystemRandom()
    questions, seen = [], set()
    prompts = {
        "ru": "Какое слово пропущено в конспекте?",
        "en": "Which word is missing from the notes?",
        "tg": "Дар конспект кадом калима намерасад?",
    }
    explains = {"ru": "Это слово стоит в данном фрагменте.", "en": "This word appears in the excerpt.", "tg": "Ин калима дар порча омадааст."}
    for line in lines:
        if not 30 <= len(line) <= 440:
            continue
        for match in sorted(WORDS.finditer(line), key=lambda item: -len(item.group())):
            answer = match.group()
            key = answer.casefold()
            if key in seen or key in STOP_WORDS or line.casefold().count(key) != 1:
                continue
            distractors = [
                candidate for name, candidate in words.items()
                if name != key and name not in line.casefold() and abs(len(name) - len(key)) <= 5
            ]
            if len(distractors) < 3:
                continue
            options = [answer, *random.sample(distractors, 3)]
            random.shuffle(options)
            prompt = line[:match.start()] + "____" + line[match.end():]
            questions.append({
                "prompt": prompts[locale] + "\n" + prompt, "options": options,
                "correct_index": options.index(answer), "explanation": explains[locale], "source_quote": line,
            })
            seen.add(key)
            break
        if len(questions) == 5:
            break
    return questions


class MaterialQuizView(GenericAPIView):
    permission_classes = [IsAuthenticated]
    serializer_class = MaterialInput

    def post(self, request):
        form = self.get_serializer(data=request.data)
        form.is_valid(raise_exception=True)
        data = form.validated_data
        attachment = read_chat_attachment(data.get("attachment"))
        text = attachment.get("attachment_text", "").removeprefix("[Text extracted from the first 12 PDF pages at most]\n")
        if image := attachment.get("attachment_image"):
            text = local_ocr(image, data["locale"])
        source = "\n".join(part for part in (data.get("text"), text) if part)[:26000]
        questions = make_questions(source, data["locale"])
        if len(questions) != 5:
            return Response({"code": "material_incomplete"}, status=status.HTTP_422_UNPROCESSABLE_ENTITY)
        practice = PracticeSet.objects.create(owner=request.user, kind=PracticeSet.AI, title=data["title"], questions=questions)
        return Response({"id": practice.pk}, status=status.HTTP_201_CREATED)


class ReasonInput(serializers.Serializer):
    explanation = serializers.CharField(min_length=3, max_length=1400)
    position = serializers.IntegerField(min_value=0, max_value=19)
    locale = serializers.ChoiceField(choices=("ru", "en", "tg"), default="ru")


class AnswerReasonView(GenericAPIView):
    permission_classes = [IsAuthenticated]
    serializer_class = ReasonInput

    def post(self, request, pk):
        form = self.get_serializer(data=request.data)
        form.is_valid(raise_exception=True)
        data = form.validated_data
        attempt = get_object_or_404(
            PracticeAttempt.objects.select_related("practice"), user=request.user,
            practice_id=pk, finished_at__isnull=False,
        )
        position = data["position"]
        if position >= len(attempt.practice.questions):
            return Response(status=status.HTTP_404_NOT_FOUND)
        question = attempt.practice.questions[position]
        selected = attempt.answers[position] if position < len(attempt.answers) else None
        target = question["options"][question["correct_index"]]
        supplied = set(NUMBERS.findall(data["explanation"].replace(",", ".")))
        expected = set(NUMBERS.findall(target.replace(",", ".")))
        feedback = [question["explanation"]]
        if expected and supplied and expected.isdisjoint(supplied):
            feedback.append("Проверь вычисления: в объяснении нет числа из верного ответа.")
        elif selected != question["correct_index"]:
            feedback.append("Сравни свой ход рассуждений с разбором и отметь первый шаг, на котором выводы расходятся.")
        else:
            feedback.append("Вариант выбран верно. Сравни свой ход рассуждений с разбором.")
        return Response({"feedback": "\n\n".join(feedback)})
