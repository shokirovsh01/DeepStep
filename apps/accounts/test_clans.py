from rest_framework.test import APITestCase
from .models import Clan, Friendship, User, UserProfile


class ClanTests(APITestCase):
    def test_clan(self):
        a,b,c=[User.objects.create_user(username=x) for x in ("one","two","three")]
        profile,_=UserProfile.objects.get_or_create(user=a)
        profile.xp=100
        profile.save()
        url="/api/v1/clans/"
        def act(user, action, expected=200, **kwargs):
            self.client.force_authenticate(user)
            self.assertEqual(self.client.post(url,dict(action=action,**kwargs),format="json").status_code,expected)
        act(a,"create",title="Orion",emblem="☀")
        pk=Clan.objects.get().pk
        self.assertEqual(self.client.get(url).json()["leaders"][0]["points"],0)
        act(a,"invite",403,username="three")
        act(c,"accept",403,id=pk)
        Friendship.objects.create(low=a,high=b,from_low=True,status="accepted")
        act(a,"invite",username="two")
        act(b,"accept",id=pk)
        act(b,"create",403,title="Other",emblem="☀")
        profile.xp=115
        profile.save()
        self.assertEqual(self.client.get(url).json()["leaders"][0]["points"],15)
        act(a,"leave")
        self.assertEqual(Clan.objects.get().owner,b)
        act(b,"leave")
        self.assertFalse(Clan.objects.exists())
