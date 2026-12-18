import secrets
from functools import lru_cache

import jwt
import requests
from django.conf import settings
from django.db import IntegrityError, transaction
from drf_spectacular.utils import extend_schema
from rest_framework import serializers
from rest_framework.generics import GenericAPIView
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.throttling import AnonRateThrottle
from .security import begin

from .conversations import private
from .models import LoginIdentity, User, UserProfile

SERVICES = {
    "google": ("https://accounts.google.com/o/oauth2/v2/auth", "https://oauth2.googleapis.com/token",
               "https://www.googleapis.com/oauth2/v3/certs", ["https://accounts.google.com", "accounts.google.com"]),
    "telegram": ("https://oauth.telegram.org/auth", "https://oauth.telegram.org/token",
                 "https://oauth.telegram.org/.well-known/jwks.json", ["https://oauth.telegram.org"]),
}


def configured():
    origin = settings.OIDC_ORIGIN
    return {name: {"client_id":pair[0], "redirect_uri":origin+"/login/"+name,
                   "authorize":SERVICES[name][0]}
            for name,pair in settings.OIDC_CLIENTS.items() if origin and all(pair)}


@lru_cache(maxsize=2)
def signing_keys(provider):
    return jwt.PyJWKClient(SERVICES[provider][2], timeout=6)


def verify(provider, code, verifier):
    config = configured()[provider]
    client, secret = settings.OIDC_CLIENTS[provider]
    _, url, _, issuers = SERVICES[provider]
    data = dict(grant_type="authorization_code", code=code, redirect_uri=config["redirect_uri"],
                code_verifier=verifier, client_id=client)
    auth = None
    if provider == "telegram":
        auth = (client, secret)
    else:
        data["client_secret"] = secret
    response = requests.post(url, data=data, auth=auth, timeout=8, allow_redirects=False)
    response.raise_for_status()
    token = response.json()["id_token"]
    key = signing_keys(provider).get_signing_key_from_jwt(token).key
    claims = jwt.decode(token, key, algorithms=["RS256"], audience=client, issuer=issuers,
                        options={"require":["iss","aud","sub","exp","iat"],"strict_aud":True})
    sub = claims["sub"]
    if claims.get("azp",client) != client or not isinstance(sub,str) or not 1 <= len(sub) <= 255:
        raise ValueError
    return sub


class Exchange(serializers.Serializer):
    provider = serializers.ChoiceField(choices=list(SERVICES))
    code = serializers.CharField(max_length=4096)
    verifier = serializers.RegexField(r"^[A-Za-z0-9_-]{43,128}$")
    register = serializers.BooleanField(default=False)


class LoginThrottle(AnonRateThrottle):
    rate = "15/min"


class SocialLogin(GenericAPIView):
    authentication_classes = []
    permission_classes = [AllowAny]
    throttle_classes = [LoginThrottle]
    serializer_class = Exchange
    linking = False

    @extend_schema(responses={200:{"type":"object"}})
    def get(self, request):
        linked = list(request.user.login_identities.values_list("provider", flat=True)) if self.linking else []
        return private({"providers":configured(), "linked":linked})

    @extend_schema(responses={200:{"type":"object"}})
    def post(self, request):
        form = self.get_serializer(data=request.data)
        form.is_valid(raise_exception=True)
        data = form.validated_data
        provider = data["provider"]
        if provider not in configured():
            return private({"detail":"Способ входа недоступен."}, 503)
        try:
            subject = verify(provider, data["code"], data["verifier"])
        except (jwt.PyJWTError, requests.RequestException, KeyError, ValueError, TypeError, OverflowError):
            return private({"detail":"Не удалось подтвердить вход. Начни заново."}, 400)
        try:
            with transaction.atomic():
                identity = LoginIdentity.objects.select_related("user").filter(provider=provider, subject=subject).first()
                if self.linking:
                    if identity and identity.user_id != request.user.pk:
                        return private({"detail":"Этот аккаунт уже привязан."},409)
                    if not identity:
                        LoginIdentity.objects.create(provider=provider, subject=subject, user=request.user)
                    return private({"linked":True})
                if identity:
                    user = identity.user
                elif data["register"]:
                    user = User.objects.create_user(username=provider+"_"+secrets.token_hex(6), password=None)
                    UserProfile.objects.create(user=user)
                    LoginIdentity.objects.create(provider=provider, subject=subject, user=user)
                else:
                    return private({"detail":"Сначала привяжи аккаунт в профиле или выбери регистрацию."},404)
                if not user.is_active:
                    return private({"detail":"Аккаунт отключён."},403)
                return private(begin(request, user, provider))
        except IntegrityError:
            return private({"detail":"Привязка уже существует."},409)


class SocialLinks(SocialLogin):
    authentication_classes = GenericAPIView.authentication_classes
    permission_classes = [IsAuthenticated]
    linking = True
