from django.contrib.auth import get_user_model
from rest_framework.test import APITestCase


class VocabularyTests(APITestCase):
    def test_cards_are_private_and_repeated_saves_preserve_the_review(self):
        users = get_user_model().objects
        owner = users.create_user(username="vocabulary-owner")
        admirer = users.create_user(username="vocabulary-outsider")
        endpoint = "/api/v1/practice/vocabulary/"
        payload = {"language": "ru", "word": "Привет", "example": "___, меня зовут Саша.", "rule": "Пишется с «и»."}
        self.client.force_authenticate(owner)
        created = self.client.post(endpoint, payload, format="json")
        self.assertEqual(created.status_code, 201)
        first = created.json()
        review = f"/api/v1/practice/review-cards/{first['id']}/"
        self.assertEqual(self.client.patch(review, {"remembered": True}, format="json").status_code, 204)
        duplicate = self.client.post(endpoint, {**payload, "word": "привет"}, format="json")
        self.assertEqual(duplicate.status_code, 200)
        self.assertEqual(duplicate.json()["id"], first["id"])
        self.assertGreater(duplicate.json()["due_on"], first["due_on"])
        self.assertEqual(self.client.get(endpoint).json()["items"][0]["rule"], payload["rule"])
        self.client.force_authenticate(admirer)
        self.assertEqual(self.client.get(endpoint).json()["items"], [])
        self.assertEqual(self.client.delete(review).status_code, 404)

    def test_rejects_non_words_and_examples_without_a_blank(self):
        owner = get_user_model().objects.create_user(username="vocab-validation")
        self.client.force_authenticate(owner)
        endpoint = "/api/v1/practice/vocabulary/"
        for payload in (
            {"language": "en", "word": "hello", "example": "hello world"},
            {"language": "ru", "word": "123", "example": "___"},
        ):
            self.assertEqual(self.client.post(endpoint, payload, format="json").status_code, 400)
