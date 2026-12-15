# Практическая работа 2.1–2.4
П. Р. Пардаев, 4ИСИП-923

## Локальный запуск с SQLite
Нужен PHP 8.1+ с PDO и pdo_sqlite. Откройте каталог MVC и выполните команды в PowerShell.

```powershell
C:\xampp\php\php.exe init.php
C:\xampp\php\php.exe test.php
C:\xampp\php\php.exe -S 127.0.0.1:8080 -t public public/index.php
```

Перейдите по адресу http://127.0.0.1:8080/ и откройте статью. Остановка сервера по Ctrl+C. Повторная инициализация не дублирует данные.

## MySQL или MariaDB
Используйте отдельный учебный экземпляр, где ещё нет базы mvc_demo. В клиенте mysql, запущенном из каталога MVC, выполните `SOURCE db/mysql.sql;` один раз. Файл создаёт базу и таблицу articles, затем загружает три записи из db/seed.sql. При повторном запуске не перезаписывайте имеющуюся базу.

Задайте в среде PHP значение MVC_DSN равным `mysql:host=127.0.0.1;port=3306;dbname=mvc_demo;charset=utf8mb4`, MVC_USER и MVC_PASSWORD для своего подключения. Нужен модуль pdo_mysql. Пропустите init.php, выполните test.php и запустите сервер командой выше. Строка подключения и пароль не хранятся в проекте.

Для Apache используйте public как DocumentRoot, включите mod_rewrite, разрешите FileInfo и Indexes для .htaccess. Размещайте проект в корне отдельного локального хоста. Исходники и конфигурация остаются за пределами public.

## Этапы
Для запуска промежуточного этапа замените последний аргумент public/index.php на один из файлов.

- stages/01-switch.php — ручной разбор адреса и метод запроса.
- stages/02-router.php — таблица маршрутов и замыкания.
- stages/03-controller.php — массив данных и шаблоны с общей обёрткой.
- public/index.php — модель PDO, список и отдельная статья.

Маршруты для проверки — /, /about, /article/1, /article/1/?ref=test, /article/5, /article/999, /article/abc и /nope. В tests.json сохранены коды ответов контрольного прогона.
