from django.test import TestCase
from rest_framework.test import APIRequestFactory, force_authenticate
from .models import Orbit, User
from .stars import StarsView


class StarsTest(TestCase):
    def test_resume(self):
        first=User.objects.create_user(username="first")
        second=User.objects.create_user(username="second")
        def call(user, **extra):
            data={"completed":[],"username":user.username,**extra}
            req=APIRequestFactory().post("/",data,format="json")
            force_authenticate(req,user=user)
            return StarsView.as_view()(req)
        self.assertEqual(call(first,resume="../oops").status_code,400)
        self.assertEqual(call(first,username="second",resume="linear").status_code,403)
        self.assertEqual(call(first,resume="linear").data["resume"],"linear")
        self.assertEqual(call(first).data["resume"],"linear")
        self.assertEqual(call(second).data["resume"],"")

    def test_merge(self):
        def sync(user, values):
            req = APIRequestFactory().post("/", {"completed": values, "username": user.username if user else ""}, format="json")
            if user:
                force_authenticate(req, user=user)
            return StarsView.as_view()(req)

        first = User.objects.create_user(username="astro")
        second = User.objects.create_user(username="pilot")
        orbit = Orbit.objects.create(user=first, state={"credits": 12})
        self.assertIn(sync(None, []).status_code, [401, 403])
        self.assertEqual(sync(first, [{}]).status_code, 400)
        self.assertEqual(sync(first, ["linear"]).data["completed"], ["linear"])
        self.assertEqual(sync(first, ["atoms", "linear"]).data["completed"], ["atoms", "linear"])
        self.assertEqual(sync(first, []).data["completed"], ["atoms", "linear"])
        self.assertEqual(sync(second, []).data["completed"], [])
        orbit.refresh_from_db()
        self.assertEqual(orbit.state["credits"], 12)

