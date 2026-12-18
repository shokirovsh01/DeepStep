from . import test_economy
from rest_framework.test import APITestCase
from datetime import timedelta
from unittest.mock import patch
from django.utils import timezone


class FleetTests(APITestCase):
    send=test_economy.EconomyTests.send
    read=test_economy.EconomyTests.read
    def setUp(self):
        test_economy.EconomyTests.setUp(self)
        self.send(self.a,"mine")
        self.send(self.a,"craft",product="alloy",count=2)
        self.send(self.a,"craft",product="fuel",count=3)
        self.send(self.a,"build",model="scout")

    def fly(self,op,code=200,**kw):
        return self.send(self.a,op,code,model="scout",**kw)

    def test_discover(self):
        self.fly("build",400)
        self.fly("launch",400,sector=0,cargo=1)
        self.fly("launch",sector=0,cargo=0)
        self.fly("engine",400)
        self.fly("dock",400)
        with patch("apps.accounts.economy.timezone.now",return_value=timezone.now()+timedelta(minutes=1)):
            self.assertEqual(self.fly("dock")["fleet"]["known"],[0])
            self.fly("dock",400)
            self.fly("launch",400,sector=0,cargo=5)
            stock=self.fly("launch",sector=0,cargo=4)["stock"]
        with patch("apps.accounts.economy.timezone.now",return_value=timezone.now()+timedelta(minutes=2)):
            self.assertEqual(self.fly("dock")["stock"]["ice"],stock["ice"]+4)
            self.fly("dock",400)
        self.assertFalse(self.read(self.b)["fleet"]["ships"])

    def test_upgrade(self):
        self.fly("launch",400,sector=2,cargo=0)
        self.send(self.a,"craft",product="core",count=1)
        self.fly("engine")
        self.fly("launch",400,sector=-1,cargo=0)
        self.fly("launch",400,sector=2,cargo=-1)
        trip=self.fly("launch",sector=2,cargo=0)["fleet"]["ships"]["scout"]["trip"]
        self.assertEqual(trip["end"]-trip["start"],22)
