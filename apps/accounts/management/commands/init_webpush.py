import os
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import ec
from django.conf import settings
from django.core.management.base import BaseCommand


class Command(BaseCommand):
    help = "Create a persistent Web Push signing key in the application state directory"

    def handle(self, *args, **options):
        path = settings.STATE_DIR / ".env.webpush.pem"
        key = ec.generate_private_key(ec.SECP256R1())
        try:
            fd = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
        except FileExistsError:
            self.stdout.write("Existing Web Push key preserved")
            return
        with os.fdopen(fd, "wb") as stream:
            stream.write(key.private_bytes(serialization.Encoding.PEM,
                                           serialization.PrivateFormat.PKCS8,
                                           serialization.NoEncryption()))
        self.stdout.write("Web Push key created")
