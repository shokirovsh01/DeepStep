from datetime import datetime, time, timedelta
from zoneinfo import ZoneInfo

from django.utils import timezone
from server import contracts
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.tasks.models import QuizAttempt
from django.shortcuts import get_object_or_404
from django.db.models import Q
from . import economy
from .models import Orbit, UserProfile, Friendship

from django.db import transaction

GEAR = {
    "suit": {"ice": 0, "sunset": 6, "nebula": 12, "jadeSuit": 18},
    "pet": {"spark": 0, "fox": 8, "whale": 14, "owl": 22},
    "relic": {"empty": 0, "shard": 5, "prismCore": 10, "nova": 20},
    "theme": {"midnight": 0, "lagoon": 8, "flare": 12, "violet": 18},
}
DEFAULTS = {slot: next(iter(items)) for slot, items in GEAR.items()}
SLOTS = {item: slot for slot, items in GEAR.items() for item in items}


def equipment(state):
    return {slot: state.get("equipped", {}).get(slot, default) for slot, default in DEFAULTS.items()}


def contacts(user):
    pairs = Friendship.objects.filter(Q(low=user) | Q(high=user), status="accepted",
                                      low__is_active=True, high__is_active=True).select_related("low", "high")
    return [{"id": p.pk, "name": (p.high if p.low_id == user.pk else p.low).username} for p in pairs]


def write_inventory(orbit, state):
    if not Orbit.objects.filter(pk=orbit.pk, version=orbit.version).update(state=state, version=orbit.version+1):
        from rest_framework.exceptions import APIException
        exc = APIException("Инвентарь изменился. Обнови страницу.")
        exc.status_code = 409
        raise exc


@transaction.atomic
def outfit(user, body):
    item = body.get("item")
    if not isinstance(item, str) or item not in SLOTS:
        return Response(status=400)
    slot = SLOTS[item]
    cost = GEAR[slot][item]
    orbit, _ = Orbit.objects.get_or_create(user=user)
    state = orbit.state.copy()
    inventory = state.setdefault("collection", [])
    equipped = state.setdefault("equipped", {})
    if body["action"] == "gift":
        room = body.get("friend")
        if type(room) is not int or not 0 < room < 2**63 or not cost or item not in inventory:
            return Response(status=400)
        if body.get("version") != orbit.version:
            return Response(status=409)
        pair = get_object_or_404(Friendship.objects.select_for_update().filter(Q(low=user)|Q(high=user)),
                                 pk=room,status="accepted",low__is_active=True,high__is_active=True)
        friend = pair.high if pair.low_id == user.pk else pair.low
        recipient, _ = Orbit.objects.get_or_create(user=friend)
        other = recipient.state.copy()
        items = other.setdefault("collection", [])
        if item in items:
            return Response({"detail":"У друга уже есть этот предмет."},status=400)
        inventory.remove(item)
        if equipped.get(slot) == item:
            equipped[slot] = DEFAULTS[slot]
        items.append(item)
        other["last_gift"] = {"name":user.username,"item":item}
        write_inventory(recipient,other)
    else:
        if cost and item not in inventory:
            profile,_ = UserProfile.objects.get_or_create(user=user)
            credits = state.get("credits",0)
            if (profile.xp+profile.case_xp_spent)//5+credits < cost:
                return Response(status=400)
            state["credits"] = credits-cost
            inventory.append(item)
        equipped[slot] = item
    write_inventory(orbit,state)
    return OrbitView().snapshot(user)


BUILDINGS = {"array": 5, "dome": 15, "port": 35}
SHIPS = {"scout": 0, "swift": 8, "falcon": 25, "eclipse": 50}
RINGS = {"bare": 0, "frost": 5, "solar": 15, "prism": 35}
PRICES = {"ocean": 0, "jade": 10, "ember": 30, "aurora": 60}


ZONE = ZoneInfo("Asia/Dushanbe")
MISSIONS = {"launch": (1, 3), "research": (5, 6), "expedition": (3, 15)}


def missions_for(user, today, state):
    monday = today - timedelta(days=today.weekday())
    start = datetime.combine(monday, time.min, ZONE)
    end = datetime.combine(today + timedelta(days=1), time.min, ZONE)
    attempts = QuizAttempt.objects.filter(
        user=user, created_at__gte=start, created_at__lt=end, xp_earned__gt=0
    ).values_list("created_at", "xp_earned")
    days = set()
    points = 0
    for stamp, earned in attempts:
        day = stamp.astimezone(ZONE).date()
        days.add(day)
        if day == today:
            points += earned
    progress = {"launch": int(today in days), "research": points, "expedition": len(days)}
    built = state.get("built", [])
    extra = {"research": 3 if "dome" in built else 0, "expedition": 10 if "port" in built else 0}
    result = {}
    for key, (goal, base) in MISSIONS.items():
        period = str(monday if key == "expedition" else today)
        paid = state.get("missions", {}).get(key, {})
        claimed = paid.get("period") == period
        result[key] = dict(period=period, goal=goal, progress=min(goal, progress[key]),
                           reward=paid["amount"] if claimed else base + extra.get(key, 0),
                           claimed=claimed)
    return result


PASS_SHIPS = {"comet", "zenith"}
EXCLUSIVE_SHIPS = PASS_SHIPS | {"mirage", "atlas"}
PASS_LEVELS = [(1, 5), (3, 10), (6, "comet"), (10, 20), (15, 30), (21, "zenith")]


def season_for(user, today, state):
    first = today.replace(day=1)
    end = (first + timedelta(days=32)).replace(day=1)
    attempts = QuizAttempt.objects.filter(
        user=user, created_at__gte=datetime.combine(first, time.min, ZONE),
        created_at__lt=datetime.combine(today + timedelta(days=1), time.min, ZONE),
        xp_earned__gt=0,
    ).values_list("created_at", "xp_earned", "category_id")
    days = {}
    for stamp, xp, category in attempts:
        day = days.setdefault(stamp.astimezone(ZONE).date(), [0, set()])
        day[0] += xp
        day[1].add(category)
    points = sum(1 + int(xp >= 5) + int(len(categories) >= 2) for xp, categories in days.values())
    xp, subjects = days.get(today, (0, set()))
    period = first.strftime("%Y-%m")
    record = state.get("season", {})
    claimed = record.get("claimed", []) if record.get("period") == period else []
    levels = []
    for index, (goal, reward) in enumerate(PASS_LEVELS, 1):
        if reward in PASS_SHIPS and reward in state.get("wardrobe", []) and index not in claimed:
            reward = 40
        levels.append(dict(goal=goal, reward=reward, claimed=index in claimed,
                           action=f"pass:{period}:{index}"))
    return dict(period=period, last=str(end - timedelta(days=1)), points=points,
                daily=[min(xp, 1), min(xp, 5), min(len(subjects), 2)], levels=levels)


def atlas(user, change=None):
    pairs = Friendship.objects.filter(Q(low=user) | Q(high=user), status="accepted",
        low__is_active=True, high__is_active=True).values_list(
            "pk", "low_id", "low__username", "high_id", "high__username")
    friends = {pk: (hi, hn) if lo == user.pk else (lo, ln) for pk, lo, ln, hi, hn in pairs}
    orbit, _ = Orbit.objects.get_or_create(user=user)
    stars = set(orbit.state.get("atlas_stars", [])).intersection(friends)
    if change is not None:
        pk, enabled = change.get("room"), change.get("enabled")
        if type(pk) is not int or type(enabled) is not bool:
            return Response(status=400)
        if pk not in friends:
            return Response(status=404)
        if enabled:
            stars.add(pk)
        else:
            stars.discard(pk)
        write_inventory(orbit, {**orbit.state, "atlas_stars": sorted(stars)})
    designs = dict(Orbit.objects.filter(user_id__in=[uid for uid, _ in friends.values()])
                   .values_list("user_id", "state__design"))
    rows = [dict(room=pk, name=name, design=designs.get(uid), starred=pk in stars)
            for pk, (uid, name) in friends.items()]
    return Response({"planets": rows}, headers={"Cache-Control":"private, no-store"})


@contracts.orbit
class OrbitView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        if request.query_params.get("economy") == "1":
            return economy.snapshot(request.user)
        if request.query_params.get("atlas") == "1":
            return atlas(request.user)
        return self.snapshot(request.user)

    def post(self, request):
        action = request.data.get("action") if isinstance(request.data, dict) else None
        if action == "economy":
            economy.transact(request.user, request.data)
            return economy.snapshot(request.user)
        if action == "atlas_star":
            return atlas(request.user, request.data)
        if action == "design":
            design = request.data.get("design")
            revision = request.data.get("revision")
            if not isinstance(design, dict) or set(design) != {"world","city","terrain","tiles","night"}:
                return Response(status=400)
            for field in ("world","city"):
                value = design[field]
                if not isinstance(value,str) or not value.strip() or len(value)>28 or not value.isprintable():
                    return Response(status=400)
                design[field] = value.strip()
            tiles = design["tiles"]
            if (type(revision) is not int or type(design["night"]) is not bool
                    or design["terrain"] not in ("isles","ice","sand","lava")
                    or not isinstance(tiles,list) or len(tiles)!=25
                    or any(type(t) is not int or not 0 <= t <= 6 for t in tiles)):
                return Response(status=400)
            return self.snapshot(request.user, action, design, revision)
        if action in ("equip","gift"):
            return outfit(request.user, request.data)
        if not isinstance(action, str) or not (action == "claim" or action.startswith("pass:") or
                action in (PRICES | BUILDINGS | MISSIONS | SHIPS | RINGS) or action in EXCLUSIVE_SHIPS):
            return Response(status=400)
        return self.snapshot(request.user, action)

    def snapshot(self, user, action=None, design=None, revision=None):
        profile, _ = UserProfile.objects.get_or_create(user=user)
        xp = profile.xp + profile.case_xp_spent
        orbit, _ = Orbit.objects.get_or_create(user=user)
        state = orbit.state.copy()
        today = timezone.localdate(timezone=ZONE)
        claimed = state.get("date") == str(today)
        if not claimed and state.get("date") != str(today - timedelta(days=1)):
            state["streak"] = 0
        bonus = 10 + min(6, state.get("streak", 0)) * 2
        if "array" in state.get("built", []):
            bonus += 2
        missions = missions_for(user, today, state)
        owned = state.setdefault("owned", ["ocean"])
        wardrobe = state.setdefault("wardrobe", ["scout", "bare"])
        season = season_for(user, today, state)
        balance = xp // 5 + state.get("credits", 0)
        if action == "design":
            if state.get("design_revision",0) != revision:
                return Response(status=409)
            state.update(design=design, design_revision=revision+1)
        elif action == "claim" and not claimed:
            state.update(date=str(today), streak=state.get("streak", 0) + 1)
            balance += bonus
            claimed = True
        elif action and action.startswith("pass:"):
            level = next((row for row in season["levels"] if row["action"] == action), None)
            if not level or season["points"] < level["goal"]:
                return Response(status=400)
            if not level["claimed"]:
                reward = level["reward"]
                if reward in PASS_SHIPS:
                    wardrobe.append(reward)
                else:
                    balance += reward
                level["claimed"] = True
                state["season"] = {"period": season["period"], "claimed": [
                    i for i, row in enumerate(season["levels"], 1) if row["claimed"]]}
        elif action in EXCLUSIVE_SHIPS:
            if action not in wardrobe:
                return Response(status=400)
            state["ship"] = action
        elif action in MISSIONS:
            mission = missions[action]
            if mission["progress"] < mission["goal"]:
                return Response(status=400)
            if not mission["claimed"]:
                balance += mission["reward"]
                state.setdefault("missions", {})[action] = {
                    "period": mission["period"], "amount": mission["reward"]
                }
                mission["claimed"] = True
        elif action in BUILDINGS:
            built = state.setdefault("built", [])
            if action not in built:
                if balance < BUILDINGS[action]:
                    return Response(status=400)
                balance -= BUILDINGS[action]
                built.append(action)
        elif action in SHIPS or action in RINGS:
            catalog, slot = (SHIPS, "ship") if action in SHIPS else (RINGS, "ring")
            if action not in wardrobe:
                if balance < catalog[action]:
                    return Response(status=400)
                balance -= catalog[action]
                wardrobe.append(action)
            state[slot] = action
        elif action in PRICES:
            if action not in owned:
                if balance < PRICES[action]:
                    return Response(status=400)
                balance -= PRICES[action]
                owned.append(action)
            state["skin"] = action
        if action:
            state["credits"] = balance - xp // 5
            if not Orbit.objects.filter(pk=orbit.pk, version=orbit.version).update(
                state=state, version=orbit.version + 1
            ):
                return Response(status=409)
        return Response(dict(design=state.get("design"), design_revision=state.get("design_revision",0), gear=GEAR, equipped=equipment(state), collection=state.get("collection",[]),
                             contacts=contacts(user), last_gift=state.get("last_gift"), version=orbit.version+int(bool(action)),
                             missions=missions, xp=xp, balance=balance, claimed=claimed, bonus=bonus,
                             buildings=BUILDINGS, built=state.get("built", []),
                             season=season, ships={**SHIPS, **{k: 0 for k in wardrobe if k in EXCLUSIVE_SHIPS}}, rings=RINGS, wardrobe=wardrobe,
                             ship=state.get("ship","scout"), ring=state.get("ring","bare"),
                             prices=PRICES, owned=owned, skin=state.get("skin", "ocean"),
                             streak=state.get("streak", 0)), headers={"Cache-Control": "private, no-store"})





@contracts.visit
class PlanetVisitView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, pk):
        if pk > 2**63-1:
            return Response(status=404)
        pairs = Friendship.objects.filter(Q(low=request.user) | Q(high=request.user),
            status="accepted", low__is_active=True, high__is_active=True)
        pair = get_object_or_404(pairs.select_related("low", "high"), pk=pk)
        host = pair.high if pair.low_id == request.user.pk else pair.low
        state = Orbit.objects.filter(user=host).values_list("state", flat=True).first() or {}
        profile = UserProfile.objects.filter(user=host).first()
        xp = profile.xp + profile.case_xp_spent if profile else 0
        return Response(dict(**({"equipped": equipment(state), "design": state.get("design")} if request.query_params.get("crew")=="1" else {}), name=host.username, xp=xp, built=state.get("built", []),
            skin=state.get("skin", "ocean"), ship=state.get("ship", "scout"),
            ring=state.get("ring", "bare")), headers={"Cache-Control":"private, no-store"})
