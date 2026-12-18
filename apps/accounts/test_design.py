from rest_framework.test import APITestCase
from .models import User, Friendship, Orbit


class DesignTests(APITestCase):
    def setUp(self):
        self.a = User.objects.create_user(username="creator")
        self.b = User.objects.create_user(username="visitor")
        self.client.force_authenticate(self.a)
        self.url = "/api/v1/orbit/"
        self.design = dict(world="Nova", city="Star", terrain="ice", night=True, tiles=[1]*25)

    def save(self, **fields):
        return self.client.post(self.url, dict(action="design", revision=0, design={**self.design, **fields}), format="json")

    def test_persistence(self):
        self.client.post(self.url, {"action":"claim"})
        self.assertEqual(self.save().data["balance"], 10)
        self.assertEqual(self.save(world="Older").status_code, 409)
        self.assertEqual(self.client.get(self.url).data["design"], self.design)

    def test_validation(self):
        for fields in [dict(city=" "),dict(world="a"*29),dict(tiles=[0]),dict(tiles=[7]*25),
                       dict(terrain="other"),dict(credits=999),dict(night=2)]:
            self.assertEqual(self.save(**fields).status_code,400)
        self.assertFalse(Orbit.objects.filter(user=self.a).exists())

    def test_friend(self):
        self.save()
        f = Friendship.objects.create(low=self.a, high=self.b, from_low=True)
        url = f"{self.url}visit/{f.pk}/?crew=1"
        self.client.force_authenticate(self.b)
        self.assertEqual(self.client.get(url).status_code,404)
        f.status="accepted"
        f.save()
        self.assertEqual(self.client.get(url).data["design"], self.design)
        self.assertEqual(self.client.post(url, {}, format="json").status_code,405)
