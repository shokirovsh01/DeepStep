# DeepStep

Учебная платформа с заданиями по предметам, ИИ-разбором работ, повторением ошибок и мини-играми.

- [О проекте и учебных сценариях](DEEPSTEP.md)
- [Локальный запуск, Docker и Telegram](DEPLOYMENT.md)
- [Аватарка Telegram-бота](deepstep-telegram-avatar.png)

Для локального запуска установите зависимости из `requirements.txt` и `frontend/package.json`, затем примените миграции Django. Пример настроек находится в `.env.example`. Реальные токены и ключи задаются в локальном `.env`.

Для шахмат с другом без Docker запустите Django командой `python -m uvicorn server.asgi:application --port 8000`, а интерфейс через `npm run dev` в каталоге `frontend`. Без Redis события между игроками обрабатывает один процесс Django. В Docker Redis доставляет обновления между процессами.
