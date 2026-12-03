from hashlib import sha256
import re
from unicodedata import normalize

from rest_framework import serializers, status
from rest_framework.generics import GenericAPIView
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from .daily import today
from .models import RecallCard

TOPICS = {"ru": "Словарь · Русский", "en": "Словарь · English"}
WORDS = {
    "ru": re.compile(r"[А-Яа-яЁё]+(?:[ -][А-Яа-яЁё]+)*"),
    "en": re.compile(r"[A-Za-z]+(?:[ '’\-][A-Za-z]+)*"),
}


class VocabularyInput(serializers.Serializer):
    language = serializers.ChoiceField(choices=tuple(TOPICS))
    word = serializers.CharField(max_length=70, min_length=2)
    example = serializers.CharField(max_length=360)
    rule = serializers.CharField(max_length=450, allow_blank=True, default="")

    def validate(self, data):
        data["word"] = normalize("NFC", data["word"])
        if not WORDS[data["language"]].fullmatch(data["word"]):
            raise serializers.ValidationError({"word": "Use words in the selected language."})
        if "___" not in data["example"]:
            raise serializers.ValidationError({"example": "Leave a blank for the word."})
        return data


def vocabulary_card(item):
    word, _, rule = item.answer.partition("\n")
    return {"id": item.pk, "language": item.source.split(":")[1], "word": word, "example": item.prompt,
            "rule": rule, "due_on": item.due_on, "level": item.level}


class VocabularyView(GenericAPIView):
    permission_classes = [IsAuthenticated]
    serializer_class = VocabularyInput

    def get(self, request):
        cards = RecallCard.objects.filter(user=request.user, source__startswith="word:")
        return Response({"date": today(), "items": [vocabulary_card(item) for item in cards]},
                        headers={"Cache-Control": "no-store"})

    def post(self, request):
        form = self.get_serializer(data=request.data)
        form.is_valid(raise_exception=True)
        data = form.validated_data
        word = data["word"]
        language = data["language"]
        canonical = word.casefold().replace("’", "'")
        source = f"word:{language}:" + sha256(canonical.encode()).hexdigest()[:56]
        item, created = RecallCard.objects.get_or_create(user=request.user, source=source, defaults={
            "topic": TOPICS[language], "prompt": data["example"], "answer": word + "\n" + data["rule"], "due_on": today(),
        })
        return Response(vocabulary_card(item), status=status.HTTP_201_CREATED if created else status.HTTP_200_OK)
