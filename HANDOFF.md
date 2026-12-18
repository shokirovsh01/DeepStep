# DeepStep — передача проекта

## Начать здесь

Репозиторий https://github.com/shokirovsh01/DeepStep, ветка main. На исходном ПК рабочая копия D:\DeepStep. Публичный сайт https://student1.softclub.tj. Язык общения русский. Пользователь просит заканчивать этапы целиком, проверять на телефоне и ПК и не менять анимации галактики без запроса. Сервер общий, работать только с DeepStep. Не чистить общие ресурсы, не менять другие приложения, прокси и контейнеры.

## Состояние на момент передачи

На сайте опубликован этап 47, index-PpcEluue.js. Чат, доступы, локальная база, пользовательские медиа и содержимое .env в Git не переносятся.

Django + DRF, ASGI и WebSocket в server и apps. React + Vite в frontend. Маршруты в frontend/src/App.jsx. Начни с README.md, DEPLOYMENT.md, ROADMAP*.md и текущего кода. Старые планы и QA отражают разные даты. Приложение включает учебные инструменты и языки, Луми, песочницу, игры, группы и голосовые комнаты, подписки и безопасность. После этапов 39–41 (собеседования, симулятор IT-компании, хостинг проектов) добавлены экспедиции /expeditions, редактор /orbit#architect, атлас /orbit/atlas и экономика /orbit/economy. Склад, производство, добыча, резерв и обмен между друзьями используют Orbit.state и проверку версии.

## Этап 47

/alliance — общая база клана, вклад из свободного личного запаса, три модуля, три миссии, журнал. Вклады безвозвратны. Последний участник при выходе удаляет базу. Миграция accounts.0039_alliance_base применена локально и на сайте. Серверные тесты включают apps.accounts.test_alliance и apps.accounts.test_clans. Проверен цикл двух игроков на 320 и 1366 px в Chrome локально и на сайте.

/games — обновлены 29 обложек. /sandbox#web — кнопка «Скачать ZIP» экспортирует проект с подключёнными CSS и JS в папке DeepStep. Зависимость fflate, проверка node --test src/pages/studioZip.test.js из frontend. Проверен запуск распакованного примера с сайта. Физический телефон не проверялся.

## Этап 46

Флотилии доступны в /orbit/economy#fleet. В apps/accounts/fleet.py описаны строительство, двигатели, разведка и грузовые рейсы к станциям. Клиент в Fleet.jsx. Совместный полёт /flight использует FlightRoom.jsx и FlightRoom.css, восстановленные из сборки 45 после конфликта имён.

В /typing по 40 отрывков на русском и английском с очередью в localStorage. В режиме на время и по словам словарь перемешивается без возвращения. Словари гонок в apps/tasks/arena.py расширены для ru, en, tg.

Проверены 29 серверных и 14 клиентских тестов, сборка, Chrome 320 и 1366 локально и на сайте с временными аккаунтами. Проверены постройка, улучшение, разведка, грузовой рейс, остатки и смена отрывка. Вход в старую комнату полёта проверен локально. Реальные мобильные устройства не проверены. Следующий этап согласовать с пользователем.

## Локальный запуск из новой копии

Использовать отдельное окружение Python и локальные настройки по .env.example, без боевых ключей. Команды из корня в PowerShell. На старом ПК сначала проверить уже работающие процессы, локальный API ранее слушал 8019.

    python -m venv .venv
    .venv\Scripts\python.exe -m pip install -r requirements.txt
    .venv\Scripts\python.exe manage.py migrate
    .venv\Scripts\python.exe -m uvicorn server.asgi:application --host 127.0.0.1 --port 8019

В отдельном терминале из корня

    Set-Location frontend
    npm.cmd ci
    $env:VITE_BACKEND_TARGET="http://127.0.0.1:8019"
    npm.cmd run dev

Проверки из корня, только на тестовой конфигурации

    .venv\Scripts\python.exe manage.py check
    .venv\Scripts\python.exe manage.py test apps.accounts.test_fleet apps.accounts.test_economy apps.accounts.test_atlas apps.accounts.test_design apps.accounts.test_voyages apps.accounts.test_pair apps.accounts.test_orbit apps.tasks.test_arena
    Set-Location frontend
    node --test src/pages/shuffle.test.js src/pages/typingPractice.test.js src/pages/languageRules.test.js
    $env:VITE_API_BASE_URL="/api/v1"
    npm.cmd run build

Перед публикацией сверить текущие серверные версии, подготовить резервную копию и откат. Не отправлять .env, пароли, приватные ключи, базы или журналы в чат или Git. Новый аккаунт должен получить доступ к репозиторию и отдельно к окружению развёртывания. Наличие ссылки само по себе такого доступа не даёт.
