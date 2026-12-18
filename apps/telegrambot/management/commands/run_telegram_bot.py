import logging
from time import sleep

from django.conf import settings
from django.core.management.base import BaseCommand, CommandError
from django.db import OperationalError, close_old_connections

from apps.telegrambot.bot import TelegramBot
from apps.telegrambot.clients import TelegramClient, TelegramError
from apps.telegrambot.delivery import send_due_notifications
from apps.telegrambot.linking import TOKEN_PATTERN, USERNAME_PATTERN
from apps.telegrambot.models import TelegramBotCursor

logger = logging.getLogger(__name__)


class Command(BaseCommand):
    help = "Run DeepStep's Telegram bot using long polling."

    def add_arguments(self, parser):
        parser.add_argument("--check", action="store_true", help="Verify the token with Telegram and exit.")

    def handle(self, *args, **options):
        token = settings.TELEGRAM_BOT_TOKEN
        if not TOKEN_PATTERN.fullmatch(token):
            raise CommandError("Set a valid TELEGRAM_BOT_TOKEN in .env.")
        telegram = TelegramClient(token)
        try:
            identity = telegram.call("getMe")
        except TelegramError as error:
            raise CommandError(f"Telegram token check failed (status {error.status or 'network'}).") from None

        bot_id = int(token.partition(":")[0])
        username = identity.get("username", "")
        if identity.get("id") != bot_id or not USERNAME_PATTERN.fullmatch(username):
            raise CommandError("Telegram returned an unexpected bot identity.")
        expected_username = settings.TELEGRAM_BOT_USERNAME
        if expected_username and expected_username.casefold() != username.casefold():
            raise CommandError("TELEGRAM_BOT_USERNAME does not match the token's bot.")

        if options["check"]:
            self.stdout.write(f"Telegram bot @{username} verified.")
            return

        cursor, _ = TelegramBotCursor.objects.get_or_create(bot_id=bot_id, defaults={"username": username})
        if cursor.username != username:
            cursor.username = username
            cursor.save(update_fields=["username"])
        self.stdout.write(f"Telegram bot @{username} is polling.")
        bot = TelegramBot(telegram)
        offset = cursor.offset
        while True:
            close_old_connections()
            poll_timeout = 20
            try:
                if send_due_notifications(telegram):
                    poll_timeout = 1
            except OperationalError:
                logger.warning("Telegram delivery queue is temporarily unavailable.")
            try:
                updates = telegram.call(
                    "getUpdates",
                    {"offset": offset, "timeout": poll_timeout, "allowed_updates": ["message", "callback_query"]},
                    timeout=poll_timeout + 8,
                )
            except TelegramError as error:
                if error.status in (401, 404, 409):
                    raise CommandError(
                        "Telegram refused polling. Check the token and ensure only one bot instance is active."
                    ) from None
                logger.warning("Telegram polling unavailable (status %s).", error.status or "network")
                sleep(min(max(error.retry_after, 3), 60))
                continue

            for update in updates:
                update_id = update["update_id"]
                offset = max(offset, update_id + 1)
                accepted = TelegramBotCursor.objects.filter(bot_id=bot_id, offset__lte=update_id).update(offset=offset)
                if not accepted:
                    continue
                try:
                    bot.handle(update)
                except TelegramError as error:
                    logger.warning("Telegram reply unavailable (status %s).", error.status or "network")
                    if error.retry_after:
                        sleep(min(error.retry_after, 60))
