import base64
import uuid
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase
from rest_framework.test import APIRequestFactory, force_authenticate
from .conversations import DirectChatView, Friendship, User


class VoiceTest(TestCase):
    def test_recording(self):
        a,b,c = [User.objects.create_user(username=name) for name in ("alice","bob","eve")]
        room = Friendship.objects.create(low=a, high=b, from_low=True, status="accepted")
        factory = APIRequestFactory()

        def call(user, request):
            force_authenticate(request,user=user)
            return DirectChatView.as_view()(request,pk=room.pk)

        key = str(uuid.uuid4())
        def send(size):
            file = SimpleUploadedFile("test.pcm", b"x"*size)
            return call(a,factory.post("/",{"voice":file,"request_id":key},format="multipart"))

        for size in (20,6401,960002):
            self.assertEqual(send(size).status_code,400)
        sent = send(32000)
        self.assertEqual(sent.status_code,201)
        self.assertEqual(sent.data["voice_seconds"],1)
        self.assertEqual(send(32000).status_code,200)
        self.assertEqual(room.messages.count(),1)
        params = {"voice":sent.data["id"]}
        self.assertEqual(call(c,factory.get("/",params)).status_code,404)
        wav = base64.b64decode(call(b,factory.get("/",params)).data["wav"])
        self.assertEqual(wav[:4],b"RIFF")
        self.assertEqual(wav[44:],b"x"*32000)
        self.assertNotIn("wav",call(b,factory.get("/")).data["messages"][0])
