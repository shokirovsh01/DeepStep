"""Run interactively from the DeepStep project root with the project venv."""
import getpass
import re
import secrets
import sys
from pathlib import Path

from django.core.mail import EmailMessage, get_connection
from django.conf import settings
from django.core.validators import validate_email


def main():
    if not sys.stdin.isatty():
        raise SystemExit("Interactive terminal required")
    env = Path(__file__).resolve().with_name(".env")
    if re.search(r"(?m)^\s*(?:export\s+)?DEEPSTEP_(SMTP_|LOCAL_MAIL_DIR|FROM_EMAIL)", env.read_text("utf8")):
        raise SystemExit("Existing mail settings found. No changes made.")
    sender = input("Dedicated DeepStep Gmail address: ").strip()
    if not re.fullmatch(r"[a-zA-Z0-9.]+@gmail\.com", sender):
        raise SystemExit("Expected a Gmail address")
    recipient = input("Your test inbox: ").strip()
    settings.configure(DEFAULT_CHARSET="utf-8", USE_I18N=False)
    validate_email(recipient)
    password = getpass.getpass("Google app password (hidden): ").replace(" ", "")
    if not re.fullmatch("[a-zA-Z0-9]{16}", password):
        raise SystemExit("Expected a 16-character app password")
    code = secrets.token_hex(4)
    with get_connection("django.core.mail.backends.smtp.EmailBackend",
                        host="smtp.gmail.com", port=587, username=sender,
                        password=password, use_tls=True, timeout=12) as smtp:
        msg = EmailMessage("DeepStep Gmail test", "Local delivery code: " + code,
                           sender, [recipient], connection=smtp)
        if msg.send() != 1:
            raise SystemExit("Message rejected")
    if input("Enter the delivery code from your inbox: ").strip() != code:
        raise SystemExit("Delivery unconfirmed. Nothing saved.")
    if input("Save locally in .env and enable recovery after restart (yes/no)? ") == "yes":
        with env.open("a", encoding="utf8") as f:
            f.write("\nDEEPSTEP_SMTP_HOST=smtp.gmail.com\nDEEPSTEP_SMTP_PORT=587\n")
            f.write(f"DEEPSTEP_SMTP_USER={sender}\nDEEPSTEP_SMTP_PASSWORD={password}\n")
        print("Saved locally. Restart DeepStep. Existing sessions may require login.")


if __name__ == "__main__":
    try:
        main()
    except Exception as exc:
        raise SystemExit("Gmail setup failed: " + type(exc).__name__) from None
