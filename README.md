# INNOPROG PROJECTS
Web application for the INNOPROG company for the practice of projects in the field of IT education

## Вход и запуск

Веб и API используют один origin https://projects.innoprog.ru. Гость проходит
вход через клиент projects в INNOPROG ID. Django хранит сессию на сервере,
а для изменения данных проверяет CSRF. Пароль, Telegram и прямой вход по ID
внутри сервиса не поддерживаются. Новый подтверждённый пользователь получает
профиль участника без прав преподавателя.

Для локальной проверки в Python 3.12 установите зависимости из requirements.txt.
В каталоге backend выполните
`python manage.py test --settings=backend.test_settings`.
Эта проверка использует временную SQLite. В frontend выполняются
`npm ci` и `npm run build`.

## Первая установка

Применяется общий регламент innoprog-infrastructure/docs/production-delivery.md.
На Edge требуется отдельный владелец пустой базы в Yandex Managed PostgreSQL,
корневой сертификат в /etc/innoprog/projects/pg.crt и файл web.raw той же
директории с правами 0600. Переменные перечислены в backend/backend/settings.py.
Секрет клиента настраивается также в провайдере. Не добавляйте его в сборку.

Из чистого checkout на Edge запустите `deploy/bootstrap.sh FULL_SHA`.
Сценарий берёт блокировку обслуживания, собирает обе части, применяет миграции,
проверяет локальный API и подготавливает проверку домена. После настройки DNS
повторите с флагом `--public` для получения сертификата и проверки HTTPS.
Сценарий рассчитан только на первый запуск. Он отказывается заменять другую
действующую версию. Последующие обновления требуют параллельного слота и
переключения после проверок.
