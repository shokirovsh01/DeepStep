import os

from channels.routing import ProtocolTypeRouter, URLRouter
from channels.security.websocket import OriginValidator
from django.conf import settings
from django.core.asgi import get_asgi_application
from django.urls import path

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "server.settings")
django_application = get_asgi_application()

from server.lab_socket import LabSocket
from apps.accounts.pair_socket import PairSocket
from apps.accounts.conversations import ChatSocket
from apps.accounts.voice import VoiceSocket
from apps.accounts.flight import FlightSocket
from apps.tasks.chess_realtime import ChessSocket

allowed_origins = [origin for origin in [*settings.ALLOWED_HOSTS, *settings.CORS_ALLOWED_ORIGINS] if origin != "*"]

application = ProtocolTypeRouter({
    "http": django_application,
    "websocket": OriginValidator(
        URLRouter([
            path("ws/chess/pair/<int:pk>/", PairSocket.as_asgi(), {"kind":"direct"}),
            path("ws/chess/lab/", LabSocket.as_asgi()),
            path("ws/chess/flight/<uuid:room>/", FlightSocket.as_asgi()),
            path("ws/chess/voice/group/<uuid:pk>/", VoiceSocket.as_asgi(), {"kind":"group"}),
            path("ws/chess/voice/clan/<int:pk>/", VoiceSocket.as_asgi(), {"kind":"clan"}),
            path("ws/chess/voice/direct/<int:pk>/", VoiceSocket.as_asgi(), {"kind":"direct"}),
            path("ws/chess/chat/direct/<int:pk>/", ChatSocket.as_asgi(), {"kind": "direct"}),
            path("ws/chess/<uuid:match_id>/", ChessSocket.as_asgi()),
            path("ws/chess/chat/group/<uuid:pk>/", ChatSocket.as_asgi(), {"kind": "group"}),
            path("ws/chess/chat/support/<uuid:pk>/", ChatSocket.as_asgi(), {"kind": "support"}),
        ]),
        allowed_origins,
    ),
})


