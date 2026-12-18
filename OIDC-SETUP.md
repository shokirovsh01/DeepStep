# Вход в DeepStep

Для каждой среды используй свой OAuth-клиент. Укажи в закрытом окружении Django OIDC_ORIGIN без завершающего слеша, например http://localhost:5173 или https://student1.softclub.tj. Адрес должен совпадать с адресом открытого сайта.

| Провайдер | Переменные сервера | Точный адрес возврата на сайте |
| --- | --- | --- |
| Google | GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET | https://student1.softclub.tj/login/google |
| Telegram | TELEGRAM_CLIENT_ID, TELEGRAM_CLIENT_SECRET | https://student1.softclub.tj/login/telegram |

Для локальной среды замени начало адреса на зарегистрированный адрес фронтенда. Если провайдер требует HTTPS, используй отдельный тестовый HTTPS-домен. В Google настрой OAuth-клиент типа Web application, в BotFather настрой Web Login и оставь RS256. Токен бота используется отдельно. Секреты остаются на сервере. После изменения настроек перезапусти backend.

Проверь привязку из профиля, затем выйди и войди через того же провайдера. Должен открыться исходный профиль. Регистрация через ранее не связанный аккаунт создаёт отдельного пользователя со случайным именем без локального пароля. Связь с Telegram-ботом для уведомлений не даёт права входа.

[Google](https://developers.google.com/identity/openid-connect/openid-connect) · [Telegram](https://core.telegram.org/bots/telegram-login)
