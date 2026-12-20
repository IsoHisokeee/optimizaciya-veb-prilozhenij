# Лабораторная работа № 4. Настройка Apache и PHP-FPM. Динамический каталог магазина на SQLite

## 1. Цель работы

Настроить обработку PHP-запросов в Apache через FastCGI, реализовать каталог с человекопонятными URL и проверить сохранение товаров в SQLite. Организовать доступ к виртуальной машине по SSH и к сайту через браузер основной системы.

## 2. Теоретические сведения

**Apache и PHP-FPM.** Для приёма HTTP-запросов используется Apache. В конфигурации виртуального хоста заданы корневой каталог сайта, разрешения на чтение файлов и обработчик PHP. Передача скриптов в PHP-FPM организована через [модуль mod_proxy_fcgi](https://httpd.apache.org/docs/2.4/mod/mod_proxy_fcgi.html) и Unix-сокет. Для локальной связи между Apache и PHP-FPM отдельный TCP-порт не требуется.

**Человекопонятные URL (ЧПУ).** В пути к товару последовательно указаны раздел, категория и товар. Короткое строковое обозначение категории или товара называется слагом. Например, в адресе `/catalog/books/clean-code` слаг категории равен `books`, слаг книги равен `clean-code`. Для передачи этих значений в PHP предусмотрена внутренняя перезапись пути средствами `mod_rewrite`.

**Данные каталога.** Для хранения категорий и товаров выбрана файловая база SQLite. Между таблицами задана связь «один ко многим» по полю `category_id`. Для обращения к базе из PHP использован интерфейс PDO с драйвером SQLite. В запросах с параметрами предусмотрено раздельное задание текста SQL и значений полей.

## 3. Ход выполнения работы

### 3.1. Создание виртуальной машины и настройка сети

В VMware Workstation создана виртуальная машина `Apache-PHP-Lab`. Установка выполнена в автоматическом режиме с загрузочной копии образа `ubuntu-24.04.3-live-server-amd64.iso`. В параметрах установки включён OpenSSH Server, для учётной записи `student` задан вход по ключу.

| Параметр | Значение |
|---|---|
| Операционная система | Ubuntu Server 24.04.3 LTS, x86-64 |
| Виртуальные процессоры | 2 |
| Оперативная память | 2048 МБ |
| Виртуальный диск | VMDK, 20 ГБ, динамическое расширение |
| Сетевой адаптер | NAT, VMnet8 |
| Адрес ВМ при проверке | `192.168.66.130` |
| Серверное ПО | Apache 2.4.58, PHP 8.3.6, SQLite 3.45.1 |

Проброс портов выполнен через локальное перенаправление OpenSSH поверх сети VMnet8. Оба порта открыты на петлевом интерфейсе Windows. Для подключения извне правила не создавались.

| Назначение | Адрес в Windows | Адрес внутри ВМ |
|---|---|---|
| SSH | `127.0.0.1:2222` | `127.0.0.1:22` |
| HTTP | `127.0.0.1:8080` | `127.0.0.1:80` |

Для запуска туннеля из каталога с ключом использована команда PowerShell. Параметр `-N` предназначен для работы без открытия удалённой оболочки.

```powershell
ssh -i .\lab_ed25519 -o IdentitiesOnly=yes -o UserKnownHostsFile=lab_hosts `
    -o ExitOnForwardFailure=yes -o ServerAliveInterval=30 -N `
    -L 127.0.0.1:2222:127.0.0.1:22 -L 127.0.0.1:8080:127.0.0.1:80 `
    student@192.168.66.130
```

Подключение для настройки Ubuntu выполнено через порт 2222 во втором сеансе.

```powershell
ssh -i .\lab_ed25519 -o UserKnownHostsFile=lab_hosts -p 2222 student@127.0.0.1
```

### 3.2. Установка Apache и PHP-FPM

После обновления индекса пакетов установлены веб-сервер, интерпретатор PHP, расширения, Composer и SQLite. Для подключения к базе через PDO дополнительно установлен пакет `php-sqlite3`.

```bash
sudo apt-get update
sudo apt-get install -y apache2 php-fpm php-cli php-mbstring php-xml \
    php-curl php-zip composer sqlite3 php-sqlite3
php -v
php -m | grep -i sqlite
ls /run/php/
```

В каталоге `/run/php/` обнаружен сокет `php8.3-fpm.sock`. Для проверки версии PHP использована команда `php -v`, для проверки работы пула FPM дополнительно проверены состояние службы и тип файла сокета.

![Проверка версии PHP, драйвера SQLite и сокета FPM](screens/php.png)

*Рисунок 1. Версия PHP, модули SQLite и содержимое каталога /run/php/.*

Для передачи запросов по FastCGI включены модули `proxy` и `proxy_fcgi`. Для обработки ЧПУ включён `rewrite`. Перед включением модулей предусмотрена проверка наличия активного `mod_php`.

```bash
if [ -e /etc/apache2/mods-enabled/php8.3.load ]; then
    sudo a2dismod php8.3
fi
sudo a2enmod proxy proxy_fcgi rewrite
sudo systemctl restart apache2
```

### 3.3. Настройка виртуального хоста

Корневой каталог сайта создан в `/var/www/shop`. Для размещения файла базы внутри него выделен подкаталог `data`.

```bash
sudo mkdir -p /var/www/shop/data
sudo chown -R "$USER":www-data /var/www/shop
```

В файле `/etc/apache2/sites-available/shop.conf` указан путь к найденному сокету. Для корневого каталога разрешено использование `.htaccess`. Для каталога базы запрещено скачивание файлов по HTTP.

```apache
<VirtualHost *:80>
    ServerName localhost
    DocumentRoot /var/www/shop
    DirectoryIndex index.php

    # Разрешение правил .htaccess без вывода списка файлов.
    <Directory /var/www/shop>
        Options FollowSymLinks
        AllowOverride All
        Require all granted
    </Directory>

    # Доступ к файлу SQLite только со стороны приложения.
    <Directory /var/www/shop/data>
        AllowOverride None
        Require all denied
    </Directory>

    # Передача PHP-скриптов в пул FPM через локальный сокет.
    <FilesMatch "\.php$">
        SetHandler "proxy:unix:/run/php/php8.3-fpm.sock|fcgi://localhost"
    </FilesMatch>
    ErrorLog ${APACHE_LOG_DIR}/shop_error.log
    CustomLog ${APACHE_LOG_DIR}/shop_access.log combined
</VirtualHost>
```

Подготовленные файлы переданы по SCP в `~/site`. Команда на хосте выполнена из рабочего каталога с ключом и папкой `site`.

```powershell
scp -i .\lab_ed25519 -o UserKnownHostsFile=lab_hosts -P 2222 -r site student@127.0.0.1:
```

После копирования конфигурации включён сайт магазина, отключён стандартный сайт Apache и проверен синтаксис.

```bash
cd ~/site
sudo install -m 644 shop.conf /etc/apache2/sites-available/shop.conf
sudo a2ensite shop.conf
sudo a2dissite 000-default.conf
sudo apachectl configtest
sudo systemctl reload apache2
```

При первой проверке вместе с `Syntax OK` получено предупреждение `AH00558` об отсутствии глобального имени сервера. Для устранения предупреждения задано значение `ServerName localhost` вне блока виртуального хоста. Затем выполнена повторная проверка.

```bash
echo ServerName localhost | sudo tee /etc/apache2/conf-available/lab-servername.conf
sudo a2enconf lab-servername
sudo apachectl configtest
sudo systemctl reload apache2
sudo apachectl -M | grep -E 'proxy|rewrite|mpm|php'
systemctl is-active apache2 php8.3-fpm
```

![Проверка синтаксиса и загруженных модулей Apache](screens/apache.png)

*Рисунок 2. Результат проверки синтаксиса Apache и состояние служб.*

Получен результат `Syntax OK`. Для обеих служб подтверждено состояние `active`. Проверка правил из `.htaccess` выполнена отдельно при обращении к страницам каталога.

### 3.4. Создание базы данных

В файле `schema.sql` заданы структура таблиц и начальные записи. Для цены установлено ограничение на положительное значение. Уникальность пары `(category_id, slug)` исключает повтор одного адреса в пределах категории.

```sql
PRAGMA foreign_keys = ON;
BEGIN;
CREATE TABLE categories (
    id INTEGER PRIMARY KEY,
    slug TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL
);
CREATE TABLE products (
    id INTEGER PRIMARY KEY,
    category_id INTEGER NOT NULL REFERENCES categories(id),
    slug TEXT NOT NULL,
    name TEXT NOT NULL,
    price REAL NOT NULL CHECK (price > 0),
    description TEXT NOT NULL DEFAULT '',
    -- Одинаковые слаги допустимы только в разных категориях.
    UNIQUE (category_id, slug)
);
INSERT INTO categories (slug, name) VALUES
    ('electronics', 'Электроника'),
    ('books', 'Книги');
INSERT INTO products (category_id, slug, name, price, description) VALUES
    (1, 'smartphone-x', 'Смартфон X', 29999, 'Мощный смартфон с отличной камерой'),
    (1, 'laptop-pro', 'Ноутбук Pro', 74999, 'Ноутбук для работы и творчества'),
    (2, 'php-book', 'PHP для профессионалов', 1500, 'Лучшая книга по PHP');
COMMIT;
```

Для инициализации базы и назначения прав выполнены команды из каталога `~/site`.

```bash
sqlite3 -bail /var/www/shop/data/shop.db < schema.sql
sudo chown www-data:www-data /var/www/shop/data{,/shop.db}
sudo chmod 664 /var/www/shop/data/shop.db
```

После инициализации в базе содержалось две категории и три товара. Право записи для `www-data` предоставлено также на каталог базы для создания временного журнала транзакций SQLite.

### 3.5. Настройка ЧПУ

В файл `/var/www/shop/.htaccess` внесены правила обработки запросов. Для существующих файлов и каталогов сохранён обычный порядок доступа. Для корневого пути `/` задан индексный файл `index.php` в конфигурации виртуального хоста.

```apache
RewriteEngine On
RewriteBase /

# Для существующих файлов и каталогов подмена адреса не требуется.
RewriteCond %{REQUEST_FILENAME} -f [OR]
RewriteCond %{REQUEST_FILENAME} -d
RewriteRule ^ - [L]

# Форма добавления и список категорий.
RewriteRule ^admin/add-product/?$ admin_add_product.php [L,QSA]
RewriteRule ^catalog/?$ index.php [L,QSA]

# Один сегмент после catalog задаёт категорию, два сегмента задают товар.
RewriteRule ^catalog/([a-z0-9-]+)/?$ category.php?slug=$1 [L,QSA]
RewriteRule ^catalog/([a-z0-9-]+)/([a-z0-9-]+)/?$ product.php?category_slug=$1&product_slug=$2 [L,QSA]
```

В подстановке `$1` соответствует первому захваченному фрагменту пути, `$2` соответствует второму. Флаг `QSA` предназначен для сохранения исходных параметров строки запроса при добавлении новых.

| Внешний путь | Результат внутренней подстановки |
|---|---|
| `/admin/add-product` | `admin_add_product.php` |
| `/catalog` | `index.php` |
| `/catalog/electronics` | `category.php?slug=electronics` |
| `/catalog/electronics/smartphone-x` | `product.php?category_slug=electronics&product_slug=smartphone-x` |

### 3.6. Реализация страниц каталога

**Общий файл `common.php`.** Для всех страниц вынесены в отдельный файл подключение к SQLite, экранирование HTML, форматирование цены и формирование ответа при отсутствии записи.

```php
<?php
// Общие параметры соединения и проверка внешних ключей для каждого запроса.
$db = new PDO('sqlite:' . __DIR__ . '/data/shop.db', null, null, [
    PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
    PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC
]);
$db->exec('PRAGMA foreign_keys = ON');

function h(string $s): string {
    return htmlspecialchars($s, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
}

function rub(float $price): string {
    return number_format($price, $price == floor($price) ? 0 : 2, ',', ' ') . ' ₽';
}

function page(string $title): void { ?>
<!doctype html>
<html lang="ru">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title><?= h($title) ?></title>
    <link rel="stylesheet" href="/style.css">
</head>
<body><main>
<header><a href="/">Каталог магазина</a><a href="/admin/add-product">+ Добавить товар</a></header>
<?php }

function missing(string $message): never {
    http_response_code(404);
    page($message);
    echo '<h1>' . h($message) . '</h1></main></body></html>';
    exit;
}
```

**Главная страница `index.php`.** Для получения числа товаров по каждой категории применено левое соединение таблиц. При отсутствии товаров в категории значение счётчика равно нулю.

```php
<?php
require __DIR__ . '/common.php';
// Выборка всех категорий с количеством товаров, включая пустые категории.
$rows = $db->query('SELECT c.id, c.slug, c.name, COUNT(p.id) AS total
    FROM categories c LEFT JOIN products p ON c.id = p.category_id
    GROUP BY c.id ORDER BY c.id');
page('Каталог магазина');
?>
<h1>Категории</h1>
<?php foreach ($rows as $c): ?>
    <a class="row" href="/catalog/<?= h($c['slug']) ?>">
        <?= h($c['name']) ?><span>Товаров: <?= $c['total'] ?> &nbsp; →</span>
    </a>
<?php endforeach; ?>
</main></body></html>
```

**Страница категории `category.php`.** По слагу из адреса определён идентификатор категории. Для выборки товаров задано условие по `category_id`. При отсутствии категории предусмотрен ответ `404`.

```php
<?php
require __DIR__ . '/common.php';
// Поиск категории по значению из правила RewriteRule.
$q = $db->prepare('SELECT * FROM categories WHERE slug = ?');
$q->execute([$_GET['slug'] ?? '']);
$c = $q->fetch() ?: missing('Категория не найдена');
$items = $db->prepare('SELECT * FROM products WHERE category_id = ? ORDER BY id');
$items->execute([$c['id']]);
page($c['name']);
?>
<h1><?= h($c['name']) ?></h1>
<?php foreach ($items as $p): ?>
    <a class="row" href="/catalog/<?= h($c['slug']) ?>/<?= h($p['slug']) ?>">
        <?= h($p['name']) ?><span><?= rub($p['price']) ?> &nbsp; →</span>
    </a>
<?php endforeach; ?>
<a href="/">← Все категории</a>
</main></body></html>
```

**Карточка товара `product.php`.** Для получения названия категории и характеристик товара выполнено соединение таблиц. Поиск ограничен одновременно слагами категории и товара.

```php
<?php
require __DIR__ . '/common.php';
// Для открытия карточки требуется совпадение обоих сегментов адреса.
$q = $db->prepare('SELECT p.*, c.name AS category, c.slug AS cat
    FROM products p JOIN categories c ON c.id = p.category_id
    WHERE c.slug = ? AND p.slug = ?');
$q->execute([$_GET['category_slug'] ?? '', $_GET['product_slug'] ?? '']);
$p = $q->fetch() ?: missing('Товар не найден');
page($p['name']);
?>
<nav><a href="/">Категории</a> / <a href="/catalog/<?= h($p['cat']) ?>">
    <?= h($p['category']) ?></a></nav>
<h1><?= h($p['name']) ?></h1>
<p><?= h($p['description']) ?></p>
<strong><?= rub($p['price']) ?></strong>
<a href="/catalog/<?= h($p['cat']) ?>">← Вернуться в категорию</a>
</main></body></html>
```

### 3.7. Добавление товара

В файле `admin_add_product.php` реализованы вывод формы и обработка POST-запроса. Перед сохранением предусмотрены проверки существования категории, заполнения названия, формата слага и цены. При конфликте уникальности вставка пропускается. Для различения успешной операции и повтора проверено количество добавленных строк.

```php
<?php
require __DIR__ . '/common.php';
$categories = $db->query('SELECT * FROM categories ORDER BY name')->fetchAll();
$id = (int)($_POST['category_id'] ?? 0);
$name = trim($_POST['name'] ?? '');
$slug = trim($_POST['slug'] ?? '');
$price = trim($_POST['price'] ?? '');
$desc = trim($_POST['description'] ?? '');
$errors = [];

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    // Проверка категории и всех обязательных полей на сервере.
    $cats = array_column($categories, 'slug', 'id');
    if (!isset($cats[$id])) $errors[] = 'Выберите категорию.';
    if ($name === '') $errors[] = 'Укажите название товара.';
    if (!preg_match('/^[a-z0-9-]+$/D', $slug)) {
        $errors[] = 'Для слага допустимы строчные латинские буквы, цифры и дефис.';
    }
    if (!preg_match('/^\d{1,10}(\.\d{1,2})?$/D', $price) || (float)$price <= 0) {
        $errors[] = 'Укажите положительную цену с точностью до копеек.';
    }
    if (!$errors) {
        // При повторе пары (категория, слаг) новая строка не создаётся.
        $q = $db->prepare('INSERT INTO products
            (category_id, slug, name, price, description) VALUES (?, ?, ?, ?, ?)
            ON CONFLICT(category_id, slug) DO NOTHING');
        $q->execute([$id, $slug, $name, $price, $desc]);
        if ($q->rowCount() === 1) {
            header("Location: /catalog/{$cats[$id]}/{$slug}", true, 303);
            exit;
        }
        $errors[] = 'Товар с таким слагом уже есть в этой категории.';
    }
    http_response_code(422);
}
page('Добавить товар');
?>
<h1>Добавить товар</h1>
<?php foreach ($errors as $e): ?>
    <p role="alert"><?= h($e) ?></p>
<?php endforeach; ?>
<form method="post" action="/admin/add-product">
    <label>Категория
        <select name="category_id" required>
            <option value="">Выберите категорию</option>
            <?php foreach ($categories as $c): ?>
                <option value="<?= $c['id'] ?>" <?= $c['id'] == $id ? 'selected' : '' ?>>
                    <?= h($c['name']) ?>
                </option>
            <?php endforeach; ?>
        </select>
    </label>
    <label>Название
        <input name="name" value="<?= h($name) ?>" required>
    </label>
    <label>Слаг (URL)
        <input name="slug" value="<?= h($slug) ?>" pattern="[a-z0-9\-]+" required>
    </label>
    <label>Цена (₽)
        <input type="number" step="0.01" min="0.01" name="price"
               value="<?= h($price) ?>" required>
    </label>
    <label class="wide">Описание
        <textarea name="description" rows="2"><?= h($desc) ?></textarea>
    </label>
    <button>Сохранить товар</button><a href="/">Отмена</a>
</form>
</main></body></html>
```

Проверка синтаксиса PHP и размещение файлов в корневом каталоге выполнены из `~/site`.

```bash
for file in *.php; do php -l "$file"; done
cp .htaccess *.php style.css /var/www/shop/
```

### 3.8. Проверка с основного компьютера

Проверка выполнена в Google Chrome на хосте Windows. На снимках экрана сохранена адресная строка для сопоставления открытой страницы с правилами перезаписи.

**Главная страница.** По адресу `http://localhost:8080/` получен список категорий. До добавления книги в разделе «Электроника» находилось два товара, в разделе «Книги» один. На итоговом снимке в каждой категории указано по два товара. В верхней части страницы доступна ссылка «+ Добавить товар».

![Список категорий после добавления книги](screens/home.jpg)

*Рисунок 3. Главная страница каталога после добавления книги «Чистый код».*

**Страница категории.** После перехода по ссылке «Электроника» открыт путь `/catalog/electronics`. В списке представлены «Смартфон X» за 29 999 ₽ и «Ноутбук Pro» за 74 999 ₽. Товары из категории «Книги» в выборку не попали.

![Два товара в категории Электроника](screens/electronics.jpg)

*Рисунок 4. Содержимое категории «Электроника».*

**Карточка товара.** По ссылке `/catalog/electronics/smartphone-x` открыта карточка с описанием и ценой. В адресной строке отсутствуют имя скрипта и строка параметров.

![Смартфон X с ценой и описанием](screens/phone.jpg)

*Рисунок 5. Карточка «Смартфон X».*

**Добавление товара.** По адресу `/admin/add-product` открыта форма. Выбрана категория «Книги», введены название «Чистый код», слаг `clean-code`, цена 2 000 ₽ и краткое описание.

![Данные новой книги перед отправкой](screens/form.jpg)

*Рисунок 6. Заполненная форма добавления товара.*

**Результат сохранения.** После нажатия кнопки «Сохранить товар» получен ответ `303 See Other`. По адресу `/catalog/books/clean-code` открыта карточка добавленной книги. При обновлении страницы повторной отправки формы не произошло.

![Карточка добавленной книги по новому адресу](screens/book.jpg)

*Рисунок 7. Карточка «Чистый код» после перенаправления.*

**Повтор слага.** После возврата к форме выполнена повторная отправка тех же данных. Получен ответ `422` с сообщением «Товар с таким слагом уже есть в этой категории». Введённые значения сохранены в полях формы.

![Ошибка при повторной отправке слага clean-code](screens/duplicate.jpg)

*Рисунок 8. Проверка уникальности слага в категории.*

**Контроль списка.** После двух отправок формы в разделе `/catalog/books` представлены две книги. Для «Чистого кода» отображена одна строка.

![Список книг после проверки уникальности](screens/books.jpg)

*Рисунок 9. Содержимое категории «Книги» после добавления товара.*

### 3.9. Сверка с базой данных и журналом Apache

Для проверки целостности и состава базы выполнены команды в Ubuntu.

```bash
cd /var/www/shop
sqlite3 data/shop.db 'PRAGMA integrity_check;'
sqlite3 -header -column data/shop.db \
  'SELECT c.slug AS category, p.slug AS product, p.price
   FROM products p JOIN categories c ON c.id=p.category_id ORDER BY p.id;'
sudo awk '$7 ~ /add-product|clean-code/ {print $6, $7, $9}' \
  /var/log/apache2/shop_access.log | tail -10
```

![Проверка SQLite и последовательность запросов в журнале Apache](screens/db.png)

*Рисунок 10. Четыре строки в таблице товаров и коды ответов Apache.*

Результат `PRAGMA integrity_check` равен `ok`. В журнале зафиксированы первый POST с кодом `303`, два GET с кодом `200` при открытии и обновлении карточки и повторный POST с кодом `422`. В базе обнаружена одна строка с парой `books` и `clean-code`.

Дополнительно с хоста отправлены запросы к служебным и несуществующим адресам. Для проверки серверной валидации использованы прямые POST-запросы без браузерной проверки полей.

| Проверка | HTTP | Результат |
|---|---:|---|
| `GET /catalog` | 200 | Открыт список категорий |
| `GET /catalog/electronics/` | 200 | Поддержан завершающий слеш |
| `GET /catalog/unknown` | 404 | Категория не найдена |
| `GET /catalog/books/smartphone-x` | 404 | Товар в указанной категории отсутствует |
| `GET /data/shop.db` | 403 | Скачивание базы запрещено |
| `POST /admin/add-product` с нулевой ценой | 422 | Цена отклонена |
| `POST /admin/add-product` со слагом `Не слаг` | 422 | Формат слага отклонён |

После отключения установочных образов и повторной загрузки ВМ подтверждён автоматический запуск Apache и PHP-FPM. Повторно проверены доступность каталога и наличие четырёх записей в таблице товаров.

## 4. Контрольные вопросы

**1. В чём разница между прямым и обратным прокси?**

При прямом проксировании от имени клиента выполняется обращение к выбранному им ресурсу. При обратном проксировании со стороны клиента виден единый входной адрес сервиса. Выбор внутреннего обработчика задан на стороне сервера. В данной конфигурации для файлов PHP назначен обработчик FastCGI.

**2. Для чего нужны заголовки X-Forwarded-For и X-Real-IP?**

За прокси в качестве сетевого адреса источника обычно виден адрес ближайшего посредника. В [X-Forwarded-For](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/X-Forwarded-For) возможна передача цепочки адресов, в [X-Real-IP](https://nginx.org/en/docs/http/ngx_http_proxy_module.html#proxy_set_header) обычно передаётся один адрес клиента. Для ограничения доступа допустимо использовать только значения, полученные от доверенных прокси с известными правилами обработки заголовков. При пробросе TCP-портов по SSH добавления этих HTTP-заголовков не происходит.

**3. Какой алгоритм балансировки нагрузки принят в Apache по умолчанию?**

В [mod_proxy_balancer](https://httpd.apache.org/docs/2.4/mod/mod_proxy.html#proxypass) по умолчанию задан метод `byrequests`. При распределении учитываются число запросов и вес каждого обработчика. Например, при весах 2 и 1 на первый узел приходится примерно две трети запросов. В работе использован один сокет PHP-FPM, без группы балансировки.

**4. Каковы преимущества PHP-FPM перед mod_php?**

При использовании `mod_php` интерпретатор загружен в процессы Apache. В [PHP-FPM](https://www.php.net/manual/en/install.fpm.php) предусмотрены отдельные пулы процессов, раздельные настройки числа обработчиков и прав доступа. За счёт этого возможна работа Apache с многопоточным модулем `mpm_event` и независимая настройка ресурсов PHP.

**5. Какова роль mod_rewrite в реализации ЧПУ?**

С помощью правил перезаписи возможна привязка понятного адреса к PHP-скрипту без внешнего перенаправления. Например, для `/catalog/electronics` внутренний путь имеет вид `category.php?slug=electronics`. В адресной строке сохранён исходный путь.

**6. Что произойдёт без AllowOverride All?**

Результат зависит от унаследованных настроек каталога. При [AllowOverride None](https://httpd.apache.org/docs/2.4/mod/core.html#allowoverride) и отсутствии отдельных разрешений файл `.htaccess` игнорируется. Для виртуальных путей в такой конфигурации ожидается ответ `404`. Для одних правил перезаписи достаточно разрешения `AllowOverride FileInfo` при включённом `FollowSymLinks`.

**7. Чем различаются RewriteRule и RewriteCond?**

В `RewriteRule` заданы шаблон пути и действие при совпадении. В `RewriteCond` задано дополнительное условие для следующего правила. В данной работе перед пропуском запроса без изменений предусмотрена проверка существования файла или каталога.

**8. Для чего нужен флаг [L]?**

При совпадении правила с [флагом L](https://httpd.apache.org/docs/2.4/rewrite/flags.html#flag_l) дальнейший просмотр правил в текущем проходе прекращается. После внутренней подстановки в контексте `.htaccess` возможен новый проход. Для уже существующего PHP-файла предусмотрен выход по первому правилу.

**9. Что произойдёт при ошибке в пути к сокету SetHandler?**

При отсутствии указанного сокета невозможно подключение к PHP-FPM. Для PHP-страниц типичен ответ `503 Service Unavailable`. Для диагностики необходима сверка пути в `SetHandler` со списком файлов в `/run/php/`, состоянием службы и записями `shop_error.log`. Успешная проверка синтаксиса возможна и при ошибочном пути.

**10. Для чего после INSERT необходимо перенаправление?**

При ответе [303 See Other](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Status/303) после POST выполняется отдельный GET по адресу из заголовка `Location`. При обновлении карточки повторяется только чтение данных. Для защиты от повторной отправки самой формы дополнительно задано ограничение `UNIQUE` в SQLite.

**11. Почему для проброса на хосте выбран порт 8080 вместо 80?**

При занятом порте 80 возможен конфликт с локальным веб-сервером на том же адресе. Для стенда выбран свободный порт 8080, внутри ВМ сохранён стандартный порт 80. Технического запрета на проброс свободного порта 80 нет. Входящий порт на хосте не мешает исходящим соединениям браузера с удалёнными сайтами.

## 5. Выводы

На Ubuntu Server настроена передача запросов от Apache к PHP-FPM через Unix-сокет. Для категорий и товаров реализованы человекопонятные адреса. На примере запроса `/catalog/books/smartphone-x` проверен поиск по двум частям пути. При указании чужой категории получен код `404`.

В результате добавления книги число товаров увеличилось с трёх до четырёх. По журналу Apache и содержимому SQLite подтверждено отсутствие дубликатов при обновлении карточки и повторной отправке формы. В первом случае выполнен повторный GET, во втором сработало ограничение уникальности пары `(category_id, slug)`.

<details>
<summary>Приложение. Таблица стилей style.css</summary>

```css
* { box-sizing: border-box }
body { margin: 0; background: #f3f5f8; color: #16263a; font: 17px/1.5 "Segoe UI", sans-serif }
main { margin: 36px auto; width: min(720px, 94%); background: white;
       border: 1px solid #dfe5ec; border-radius: 14px; padding: 26px 36px 36px }
header, .row { display: flex; align-items: center; justify-content: space-between; gap: 12px }
header { padding-bottom: 20px; border-bottom: 1px solid #dfe5ec }
header a:first-child { font-size: 21px; font-weight: 700; color: #16263a }
a { color: #1654a1; font-weight: 600; text-decoration: none }
a:hover { text-decoration: underline }
h1 { margin: 22px 0; font-size: 32px; line-height: 1.2 }
.row { padding: 18px; background: #f2f6fd; border-radius: 8px; margin-bottom: 14px; font-size: 19px }
.row span { font-size: 16px; color: #435873 }
nav { margin-top: 20px; color: #66778d }
strong { display: block; font-size: 27px; margin: 16px 0 24px }
form { display: grid; grid-template-columns: 1fr 1fr; gap: 16px 22px; align-items: center }
label { font-weight: 600; font-size: 16px; min-width: 0 }
input, select, textarea, button { font: 17px "Segoe UI", sans-serif; border-radius: 6px;
    background: white; color: inherit; border: 1px solid #aebccd; padding: 9px 12px;
    display: block; width: 100%; margin-top: 5px }
button { color: white; background: #1654a1; border: none; font-weight: 600; cursor: pointer; margin: 0 }
.wide { grid-column: 1 / -1 }
[role="alert"] { color: #9c231e; background: #fff1ef; border-left: 4px solid #c44235; padding: 12px }
@media (max-width: 550px) { form { grid-template-columns: 1fr } main { padding: 18px } }
```

</details>
