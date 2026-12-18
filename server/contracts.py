"""OpenAPI contracts for JSON views that build responses directly."""
from drf_spectacular.utils import extend_schema, extend_schema_view


def json_post(body, responses, **options):
    return extend_schema(request={"application/json": body}, responses=responses, **options)


def obj(**fields):
    return {"type": "object", "properties": fields}


def array(item):
    return {"type": "array", "items": item}


def command(*actions, **fields):
    action = {"type": "string"}
    if actions:
        action["enum"] = list(actions)
    return {**obj(action=action, **fields), "required": ["action"]}


text = {"type": "string"}
number = {"type": "integer"}
flag = {"type": "boolean"}
ok = obj(ok=flag)
clan = obj(id=number, title=text, emblem=text)
clans = extend_schema_view(
    get=extend_schema(responses={200: obj(current={**clan, "nullable": True},
                                    invites=array(clan), leaders=array(clan))}),
    post=json_post(body=command("create", "invite", "accept", "decline", "leave",
                                       title=text, emblem=text, id=number, username=text),
                       responses={200: ok, 400: None, 403: None, 409: None}),
)
friends = extend_schema_view(
    get=extend_schema(operation_id="friends_list", responses={200: array(obj(
        username=text, status=text, room=number, unread=number, mission=obj()))}),
    post=json_post(operation_id="friends_update", body={
        **command("send", "accept", "decline", "cancel", "remove", username=text),
        "required": ["action", "username"]},
        responses={200: ok, 400: None, 404: None, 409: None, 429: None}),
)
table = array(obj(rank=number, name=text, points=number, mine=flag))
league_state = obj(joined=flag, count=number, week={"type": "string", "format": "date"},
                   contributors=number, contribution=number, team={**text, "nullable": True},
                   season=number, rewards=obj(), study=table, chess=table)
league = extend_schema_view(
    get=extend_schema(responses={200: league_state}),
    post=json_post(body=command(), responses={200: league_state, 400: None, 409: None}),
)
appearance = dict(built=array(text), skin=text, ship=text, ring=text, xp=number)
orbit_state = obj(**appearance, missions=obj(), balance=number, claimed=flag, bonus=number,
                  buildings=obj(), season=obj(), ships=obj(), rings=obj(), wardrobe=array(text),
                  prices=obj(), owned=array(text), streak=number)
orbit = extend_schema_view(
    get=extend_schema(responses={200: orbit_state}),
    post=json_post(body=command(), responses={200: orbit_state, 400: None, 409: None}),
)
visit = extend_schema_view(get=extend_schema(responses={200: obj(name=text, **appearance), 404: None}))
completed = {**array({"type": "string", "pattern": "^[a-zA-Z0-9_-]{1,64}$"}), "maxItems": 256}
stars = extend_schema_view(post=json_post(
    body={**obj(username=text, completed=completed, resume=text), "required": ["username", "completed"]},
    responses={200: obj(completed=completed, resume=text), 400: None, 403: None},
))
presence = extend_schema_view(post=extend_schema(request=None, responses={204: None}))
uid = {"type": "string", "format": "uuid"}
issue = extend_schema_view(post=extend_schema(request=None, responses={
    200: obj(id=uid), 201: obj(id=uid), 403: None, 409: obj(detail=text),
}))
verify = extend_schema_view(
    get=extend_schema(responses={200: obj(id=uid, recipient=text, course=text, lessons=number,
                                          issued_at={"type": "string", "format": "date-time"}),
                                 404: obj(detail=text)}),
    delete=extend_schema(responses={204: None, 403: None, 404: obj(detail=text)}),
)

