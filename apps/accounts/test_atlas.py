from rest_framework.test import APITestCase
from .models import User, Friendship, Orbit


class AtlasTests(APITestCase):
    def setUp(self):
        self.a, self.b, self.c = [User.objects.create_user(username=n) for n in ("one","two","three")]
        self.pair = Friendship.objects.create(low=self.a,high=self.b,status="accepted",from_low=True)
        self.url = "/api/v1/orbit/"
        self.client.force_authenticate(self.a)

    def rows(self):
        return self.client.get(self.url+"?atlas=1").data["planets"]

    def star(self, enabled=True):
        return self.client.post(self.url,dict(action="atlas_star",room=self.pair.pk,enabled=enabled),format="json")

    def test_private(self):
        Orbit.objects.create(user=self.b,state={"design":{"world":"Ice"},"credits":20})
        self.assertEqual(self.rows(),[dict(name="two",room=self.pair.pk,design={"world":"Ice"},starred=False)])
        self.client.force_authenticate(self.c)
        self.assertEqual(self.rows(),[])
        self.assertEqual(self.star().status_code,404)

    def test_stars(self):
        Orbit.objects.create(user=self.a,state={"credits":9})
        self.assertEqual(self.star("true").status_code,400)
        self.star()
        self.star()
        self.assertTrue(self.rows()[0]["starred"])
        self.assertEqual(Orbit.objects.get(user=self.a).state["credits"],9)
        self.client.force_authenticate(self.b)
        self.assertFalse(self.rows()[0]["starred"])
        self.client.force_authenticate(self.a)
        self.star(False)
        self.assertFalse(self.rows()[0]["starred"])

    def test_revoke(self):
        self.star()
        self.b.is_active=False
        self.b.save()
        self.assertEqual(self.rows(),[])
        self.assertEqual(self.star().status_code,404)
        self.b.is_active=True
        self.b.save()
        self.pair.delete()
        self.assertEqual(self.rows(),[])
