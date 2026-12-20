# Лабораторная работа № 5. Настройка Nginx, балансировка запросов PHP-FPM и проксирование WebSocket

## 1. Цель работы

Настроить обработку запросов PHP через Nginx и PHP-FPM. Проверить распределение запросов между двумя пулами PHP-FPM и двустороннюю передачу сообщений через WebSocket на примере чата Ratchet.

## 2. Теоретические сведения

**Nginx и FastCGI.** В зависимости от пути запроса в Nginx возможны выдача статического файла, передача параметров скрипта по FastCGI или проксирование HTTP-запроса. Для выполнения PHP-кода используется служба PHP-FPM. Связь между Nginx и локальным пулом PHP-FPM организована через Unix-сокет. Адрес назначения задаётся директивой [fastcgi_pass](https://nginx.org/en/docs/http/ngx_http_fastcgi_module.html#fastcgi_pass).

**Балансировка.** В блоке [upstream](https://nginx.org/en/docs/http/ngx_http_upstream_module.html#upstream) допускается объединение нескольких обработчиков под общим именем. При одинаковых весах и доступности обоих пулов ожидается равное распределение запросов. Для общей статистики и состояния группы между рабочими процессами Nginx предусмотрена разделяемая область памяти `zone`.

**WebSocket.** Для установления соединения сначала передаётся HTTP-запрос с предложением сменить протокол. При успешном согласовании возвращается ответ `101 Switching Protocols`. Затем по одному соединению возможна передача сообщений в обоих направлениях. В данной работе хранение списка подключений и рассылка сообщений реализованы в отдельном процессе PHP с библиотекой [Ratchet](https://socketo.me/docs/hello-world).

## 3. Диаграмма развёртывания

![Соединения между хостом Windows, Nginx, двумя пулами PHP-FPM и сервером Ratchet](deployment.png)

*Рисунок 1. UML-диаграмма развёртывания Nginx, PHP-FPM и Ratchet в VMware Workstation.*

Для загрузки `chat.html` и `chat.css` достаточно обращения к Nginx. При запросе `/` выполняется `index.php` в одном из двух пулов. Для пути `/ws` предусмотрено отдельное соединение с Ratchet по адресу `127.0.0.1:8082` внутри ВМ. Проброс порта 8082 на хост не требуется.

## 4. Ход выполнения работы

### 4.1. Подготовка виртуальной машины

В VMware Workstation создана полная копия выключенной машины `Apache-PHP-Lab` с установленной Ubuntu Server. Для исходной установки использован образ `ubuntu-24.04.3-live-server-amd64.iso` с включённым OpenSSH Server. Повторная установка ОС не потребовалась. Для копии выделен независимый диск, изменены имя узла и идентификатор системы, созданы отдельные ключи SSH. В сетевой конфигурации для DHCP выбран идентификатор на основе MAC-адреса.

| Параметр | Значение |
|---|---|
| Имя ВМ | `Nginx-PHP-Lab` |
| Имя узла | `nginx-php-lab` |
| ОС | Ubuntu Server 24.04.3 LTS, x86-64 |
| Процессоры и память | 2 виртуальных процессора, 2048 МБ ОЗУ |
| Диск | Динамический VMDK, 20 ГБ |
| Сеть | NAT, VMnet8, интерфейс `ens160` |
| IP-адрес во время проверки | `192.168.66.130` |
| Программное обеспечение | Nginx 1.24.0, PHP 8.3.6, Composer 2.7.1, Ratchet 0.4.4 |

Во избежание конфликта за порт 80 в копии отключён Apache. На исходной машине конфигурация Apache сохранена.

```bash
sudo hostnamectl set-hostname nginx-php-lab
sudo sed -i 's/apache-php-lab/nginx-php-lab/g' /etc/hosts
sudo systemctl disable --now apache2
```

### 4.2. Настройка доступа с хоста

Для проброса портов использовано локальное перенаправление OpenSSH через сеть VMnet8. Туннель установлен с хоста на адрес ВМ. В правой части каждой записи `-L` указан адрес, доступный со стороны гостевой системы.

| Назначение | Порт на хосте Windows | Адрес назначения в Ubuntu |
|---|---|---|
| Управление по SSH | `127.0.0.1:2222` | `127.0.0.1:22` |
| Сайт и WebSocket | `127.0.0.1:8080` | `127.0.0.1:80` |

Команда для создания туннеля в PowerShell из каталога ВМ с ключом доступа и списком известных узлов:

```powershell
ssh -N -i .\lab_ed25519 -o IdentitiesOnly=yes -o UserKnownHostsFile=lab_hosts `
    -o ExitOnForwardFailure=yes -o ServerAliveInterval=30 `
    -L 127.0.0.1:2222:127.0.0.1:22 -L 127.0.0.1:8080:127.0.0.1:80 `
    student@192.168.66.130
```

Подключение для настройки служб выполнено во втором сеансе через порт 2222.

```powershell
ssh -i .\lab_ed25519 -o UserKnownHostsFile=lab_hosts -p 2222 student@127.0.0.1
```

### 4.3. Установка пакетов и проверка PHP-FPM

После обновления индекса пакетов проверено наличие PHP-FPM, интерпретатора командной строки, расширений PHP и Composer. Большая часть пакетов уже присутствовала в копии Ubuntu. До установки Nginx определён путь к сокету стандартного пула `www`.

```bash
sudo apt-get update
sudo apt-get install -y php-fpm php-cli php-mbstring php-xml php-curl php-zip composer
php -v
ls /run/php/
composer --version
sudo apt-get install -y nginx
sudo systemctl enable --now nginx
sudo systemctl status nginx --no-pager
```

![Имя узла, версия Ubuntu, сокет стандартного пула и состояние Nginx](screens/system.png)

*Рисунок 2. Параметры ВМ и состояние Nginx при работе с одним пулом PHP-FPM.*

В выводе `ls /run/php/` обнаружен файл `php8.3-fpm.sock`. Файл `php-fpm.sock` является символической ссылкой на сокет стандартного пула. Наличие двух имён на данном этапе не означает запуск двух пулов.

### 4.4. Проверка Nginx с одним пулом PHP-FPM

Созданы отдельные каталоги для публичных файлов сайта и серверной части чата. Файлы конфигурации и приложения подготовлены в каталоге `src` и переданы с хоста в домашний каталог учётной записи `student` по SCP.

```bash
sudo mkdir -p /var/www/{phpapp,chat}
sudo chown "$USER":www-data /var/www/{phpapp,chat}
```

На хосте для передачи каталога применена команда с указанием пути к исходным файлам в переменной `$src`. Ключ SSH в состав исходных файлов не включён.

```powershell
scp -i .\lab_ed25519 -o UserKnownHostsFile=lab_hosts -P 2222 -r $src student@127.0.0.1:
```

Для проверки обработки PHP создан файл `/var/www/phpapp/index.php`. В вывод включены общие сведения и информация о модулях. Вывод переменных окружения и cookie исключён.

```php
<?php
// Общие сведения без разделов с переменными окружения и cookie.
phpinfo(INFO_GENERAL | INFO_MODULES);
```

Начальное содержимое `/etc/nginx/sites-available/phpapp` приведено ниже. В блоке обработки PHP указан сокет стандартного пула. Для доступа через SSH-туннель достаточно прослушивания адреса `127.0.0.1` внутри ВМ.

```nginx
server {
    listen 127.0.0.1:80;
    server_name localhost;
    root /var/www/phpapp;
    index index.php index.html;
    location / { try_files $uri $uri/ =404; }
    location ~ /\.ht { deny all; }
    location ~ \.php$ {
        include snippets/fastcgi-php.conf;
        fastcgi_pass unix:/run/php/php8.3-fpm.sock;
    }
}
```

Для включения сайта создана символическая ссылка в `sites-enabled` и отключена ссылка стандартного сайта.

```bash
cd ~/src
php -l index.php
cp index.php /var/www/phpapp/
sudo install -m 644 phpapp.initial /etc/nginx/sites-available/phpapp
sudo ln -s /etc/nginx/sites-available/phpapp /etc/nginx/sites-enabled/phpapp
sudo unlink /etc/nginx/sites-enabled/default
sudo nginx -t
sudo systemctl reload nginx
```

После первой перезагрузки конфигурации по адресу `http://localhost:8080/` по-прежнему открывалась стандартная страница. В журнале `/var/log/nginx/error.log` обнаружена запись `bind() to 127.0.0.1:80 failed (98: Address already in use)`. При переходе от прослушивания всех интерфейсов к локальному адресу потребовался полный перезапуск Nginx.

```bash
sudo tail -8 /var/log/nginx/error.log
sudo nginx -t && sudo systemctl restart nginx
sudo ss -lntp | grep ':80 '
```

После перезапуска получен ответ `200 OK`. В Google Chrome открыта страница `phpinfo()`. В строке `Server API` указано `FPM/FastCGI`, а в строке `Loaded Configuration File` указан файл `/etc/php/8.3/fpm/php.ini`.

![Страница phpinfo с версией 8.3.6 и режимом FPM/FastCGI](screens/phpinfo.jpg)

*Рисунок 3. Результат выполнения index.php через PHP-FPM на localhost:8080.*

### 4.5. Создание второго пула и проверка балансировки

В дополнение к стандартному пулу `www` создан пул `pool2`. В файле `/etc/php/8.3/fpm/pool.d/pool2.conf` указан отдельный путь к сокету. Для подключения со стороны Nginx назначены владелец и группа `www-data`. Параметром `pm.max_children` число дочерних процессов второго пула ограничено пятью.

```ini
[pool2]
; Отдельный адрес второго пула.
listen = /run/php/php8.3-fpm-pool2.sock
listen.owner = www-data
listen.group = www-data
listen.mode = 0660
user = www-data
group = www-data

; Динамическое число процессов с ограничением для ВМ с 2 ГБ ОЗУ.
pm = dynamic
pm.max_children = 5
pm.start_servers = 2
pm.min_spare_servers = 1
pm.max_spare_servers = 3
```

```bash
cd ~/src
sudo install -m 644 pool2.conf /etc/php/8.3/fpm/pool.d/pool2.conf
sudo php-fpm8.3 -t
sudo systemctl restart php8.3-fpm
ls /run/php/
```

В конфигурации Nginx перед блоком `server` определена группа `php_backends`. В блоке обработки PHP вместо пути к единственному сокету указано имя группы. Для контроля распределения добавлен диагностический заголовок `X-FPM-Socket` со значением переменной `$upstream_addr`. На первом этапе применена конфигурация без блока `/ws`. Полный файл приведён в разделе 4.7.

```bash
cd ~/src
sed '/# Постоянное соединение/,$d' phpapp > phpapp.pools
echo '}' >> phpapp.pools
sudo install -m 644 phpapp.pools /etc/nginx/sites-available/phpapp
sudo nginx -t && sudo systemctl reload nginx
```

Для проверки с хоста выполнена серия из восьми последовательных GET-запросов.

```powershell
1..8 | ForEach-Object {
    curl.exe -sS -o NUL -w "%{http_code}  %header{x-fpm-socket}\n" http://localhost:8080/
}
```

Внутри ВМ проверка повторена на порту 80. Для каждого запроса выведены порядковый номер, код HTTP и адрес выбранного сокета.

```bash
for i in {1..8}; do
    curl -sS -o /dev/null -w "$i  %{http_code}  %header{x-fpm-socket}\n" \
        http://127.0.0.1/
done
```

![Два сокета PHP-FPM и чередование ответов при восьми обращениях](screens/balance.png)

*Рисунок 4. Проверка синтаксиса PHP-FPM и Nginx, список сокетов и распределение запросов.*

| Пул | Сокет в /run/php/ | Номера запросов на рисунке 4 | Доля |
|---|---|---|---:|
| `www` | `php8.3-fpm.sock` | 1, 3, 5, 7 | 50 % |
| `pool2` | `php8.3-fpm-pool2.sock` | 2, 4, 6, 8 | 50 % |

Во всех восьми ответах получен код `200`. В обеих сериях зафиксировано чередование сокетов. Проверено распределение количества запросов. Для оценки времени выполнения и загрузки процессора отдельного измерения не проводилось.

### 4.6. Настройка WebSocket-сервера Ratchet

В каталоге `/var/www/chat` через Composer установлена библиотека `cboden/ratchet` версии `0.4.4`. Проверена совместимость с установленной версией PHP и расширениями.

```bash
cd /var/www/chat
composer require cboden/ratchet --no-interaction --prefer-dist
composer show cboden/ratchet
composer check-platform-reqs
```

Список зависимостей сохранён в `composer.json`, точные версии пакетов зафиксированы в `composer.lock`. Для повторной установки с зафиксированными версиями достаточно разместить оба файла в `/var/www/chat` и выполнить `composer install`.

**Серверная часть.** В файле `/var/www/chat/server.php` реализованы регистрация подключения, рассылка сообщений и удаление закрытого соединения из списка. Идентификатор клиента передаётся при подключении в сообщении типа `hello`. Для сообщений типа `message` предусмотрена отправка текста и номера источника всем подключённым клиентам.

```php
<?php
require __DIR__ . '/vendor/autoload.php';

use Ratchet\ConnectionInterface;
use Ratchet\MessageComponentInterface;
use Ratchet\Server\IoServer;
use Ratchet\Http\HttpServer;
use Ratchet\WebSocket\WsServer;

final class Chat implements MessageComponentInterface
{
    private SplObjectStorage $clients;

    public function __construct()
    {
        $this->clients = new SplObjectStorage();
    }

    public function onOpen(ConnectionInterface $conn)
    {
        $this->clients->attach($conn);
        // Идентификатор назначается на стороне сервера.
        $conn->send(json_encode(['type' => 'hello', 'id' => $conn->resourceId]));
        echo "Connected #{$conn->resourceId}\n";
    }

    public function onMessage(ConnectionInterface $from, $msg)
    {
        $text = trim((string)$msg);
        if ($text === '' || mb_strlen($text) > 500) {
            return;
        }
        $data = json_encode([
            'type' => 'message', 'id' => $from->resourceId, 'text' => $text
        ], JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE);

        // Рассылка всем активным соединениям, включая отправителя.
        foreach ($this->clients as $client) {
            $client->send($data);
        }
        echo "Message from #{$from->resourceId} to {$this->clients->count()} clients\n";
    }

    public function onClose(ConnectionInterface $conn)
    {
        $this->clients->detach($conn);
        echo "Disconnected #{$conn->resourceId}\n";
    }

    public function onError(ConnectionInterface $conn, Exception $e)
    {
        error_log($e->getMessage());
        $conn->close();
    }
}

// Приём соединений только по локальному адресу внутри ВМ.
$server = IoServer::factory(
    new HttpServer(new WsServer(new Chat())), 8082, '127.0.0.1'
);
echo "Ratchet listening on 127.0.0.1:8082\n";
$server->run();
```

**Запуск в фоновом режиме.** Для сохранения работы чата после завершения SSH-сеанса создана служба `/etc/systemd/system/ratchet-chat.service`. Для запуска PHP использована непривилегированная учётная запись `www-data`. При аварийном завершении процесса предусмотрен повторный запуск с интервалом три секунды.

```ini
[Unit]
Description=Ratchet WebSocket chat
After=network.target

[Service]
Type=simple
User=www-data
Group=www-data
WorkingDirectory=/var/www/chat
ExecStart=/usr/bin/php /var/www/chat/server.php
Restart=on-failure
RestartSec=3
NoNewPrivileges=true
PrivateTmp=true

[Install]
WantedBy=multi-user.target
```

**Клиентская часть.** В файле `/var/www/phpapp/chat.html` адрес WebSocket составлен из имени и порта текущего сайта с добавлением пути `/ws`. Передача текста выполняется через `send()`. Для добавления сообщения в ленту необходимо получение данных в обработчике `onmessage`. Благодаря этому по появлению собственной реплики в ленте можно проверить возврат сообщения с сервера. Для вывода текста использованы текстовые узлы DOM без интерпретации HTML.

Полный листинг клиентской части приведён в приложении. Файлы установлены следующими командами:

```bash
cd ~/src
php -l server.php
cp server.php /var/www/chat/
cp chat.html chat.css /var/www/phpapp/
sudo install -m 644 ratchet-chat.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now ratchet-chat
```

### 4.7. Настройка WebSocket в Nginx

В файле `/etc/nginx/sites-available/phpapp` добавлен блок `location = /ws`. Для запросов к этому пути задан адрес Ratchet. Заголовки `Upgrade` и `Connection` переданы явно. Время ожидания данных при чтении от серверной части увеличено до 3600 секунд.

**Итоговая конфигурация `phpapp`**

```nginx
# Общее состояние двух рабочих процессов Nginx для балансировки.
upstream php_backends {
    zone php_backends 64k;
    server unix:/run/php/php8.3-fpm.sock;
    server unix:/run/php/php8.3-fpm-pool2.sock;
}

server {
    # Доступ через локальный проброс SSH, без публикации в LAN.
    listen 127.0.0.1:80;
    server_name localhost;
    root /var/www/phpapp;
    index index.php index.html;
    access_log /var/log/nginx/phpapp.access.log;

    location / {
        try_files $uri $uri/ =404;
    }

    location ~ /\.ht {
        deny all;
    }

    location ~ \.php$ {
        include snippets/fastcgi-php.conf;
        fastcgi_pass php_backends;
        # Адрес выбранного сокета для проверки распределения запросов.
        add_header X-FPM-Socket $upstream_addr;
    }

    # Постоянное соединение с отдельным процессом Ratchet.
    location = /ws {
        proxy_pass http://127.0.0.1:8082;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_read_timeout 3600s;
    }
}
```

```bash
cd ~/src
sudo install -m 644 phpapp /etc/nginx/sites-available/phpapp
sudo nginx -t && sudo systemctl reload nginx
systemctl is-active nginx php8.3-fpm ratchet-chat
sudo ss -lntp | grep -E ':80 |:8082 '
```

В результате проверки синтаксиса получены сообщения `syntax is ok` и `test is successful`. Для трёх служб получено состояние `active`. За Nginx закреплён локальный порт 80, за процессом PHP CLI с Ratchet закреплён локальный порт 8082.

### 4.8. Проверка чата в двух вкладках

В двух вкладках Google Chrome открыт адрес `http://localhost:8080/chat.html`. Для первой вкладки получен идентификатор 50, для второй 82. В обоих случаях установлен адрес соединения `ws://localhost:8080/ws`.

1. Из второй вкладки отправлено сообщение «Проверка связи. Сообщение видно в первой вкладке?».
2. В первой вкладке подтверждено получение сообщения с префиксом «Пользователь 82:».
3. Из первой вкладки отправлен ответ «Да, сообщение получено. Ответ из первой вкладки.».
4. Во второй вкладке проверено появление ответа с префиксом «Пользователь 50:». Обновления страниц между отправкой и получением не потребовалось.

![Первая вкладка, клиент 50. Слева полученное сообщение, справа ответ](screens/chat-50.jpg)

*Рисунок 5. Первая вкладка, соединение 50. Получение вопроса и отправка ответа.*

![Вторая вкладка, клиент 82. Справа вопрос, слева полученный ответ](screens/chat-82.jpg)

*Рисунок 6. Вторая вкладка, соединение 82. Отправка вопроса и получение ответа.*

В обеих вкладках сохранён одинаковый порядок сообщений. Справа выделены собственные реплики, слева расположены входящие. Для независимой проверки числа подключений и рассылки во время работы чата выполнены команды:

```bash
ss -nt state established '( sport = :8082 )'
sudo journalctl -u ratchet-chat -o cat -n 6 --no-pager
```

![Два установленных TCP-соединения и рассылка сообщений обоим клиентам](screens/websocket.png)

*Рисунок 7. Состояние служб, результат nginx -t, соединения на порту 8082 и журнал Ratchet.*

На порту 8082 зафиксированы два установленных соединения. Для каждого сообщения в журнале службы указано число получателей `2`. После закрытия вкладок проверены журнал доступа Nginx и события отключения в Ratchet.

```bash
sudo awk '$7 ~ /^\/(chat.html|ws)$/ {print $4, $5, $6, $7, $8, $9}' \
    /var/log/nginx/phpapp.access.log
sudo journalctl -u ratchet-chat -o cat -n 8 --no-pager
systemctl is-enabled nginx php8.3-fpm ratchet-chat
```

![Две записи с кодом 101 в журнале Nginx и завершение обоих подключений](screens/log.png)

*Рисунок 8. Сопоставление журнала Nginx и событий службы ratchet-chat.*

При первой загрузке `/chat.html` получен ответ `200 OK`, при повторной проверке документа в кеше получен `304 Not Modified`. Для обоих запросов `GET /ws HTTP/1.1` зафиксирован код `101`. Две записи `Disconnected` соответствуют завершению сеансов 50 и 82.

## 5. Контрольные вопросы

**1. В чём разница между прямым и обратным прокси?**

При прямом проксировании от имени клиента выполняется обращение к выбранному ресурсу. При обратном проксировании для клиента предусмотрен общий адрес сервиса, а выбор внутреннего обработчика задан на стороне сервера. В данной конфигурации по одному внешнему адресу доступны PHP-страница, статические файлы и чат.

**2. Для чего нужны заголовки X-Forwarded-For и X-Real-IP?**

При подключении через прокси на принимающей стороне виден сетевой адрес ближайшего посредника. В `X-Real-IP` обычно передаётся один адрес клиента, в `X-Forwarded-For` возможна передача цепочки адресов. В Nginx переменной [$proxy_add_x_forwarded_for](https://nginx.org/en/docs/http/ngx_http_proxy_module.html#var_proxy_add_x_forwarded_for) соответствует исходное значение заголовка с добавлением `$remote_addr`. Для принятия решений о доступе необходима проверка доверенных прокси. В данном стенде из-за SSH-туннеля со стороны Nginx виден адрес `127.0.0.1`.

**3. Какой алгоритм балансировки нагрузки используется в Nginx по умолчанию?**

По умолчанию применяется взвешенный Round Robin. При равных весах и доступности обоих обработчиков запросы распределяются по очереди. В проведённой серии на каждый пул пришлось четыре запроса из восьми.

**4. Почему для PHP в Nginx используется PHP-FPM, а не встроенный модуль?**

В штатной поставке Nginx отсутствует встроенный интерпретатор PHP. Для передачи параметров запроса и пути к скрипту используется FastCGI. Исполнение кода и управление числом рабочих процессов вынесены в [PHP-FPM](https://www.php.net/manual/en/install.fpm.configuration.php). Для каждого пула можно отдельно задать сокет, права и ограничения числа процессов.

**5. Какие три директивы необходимы для проксирования WebSocket через Nginx?**

Для установленной версии Nginx 1.24.0 при проксировании WebSocket с механизмом [HTTP Upgrade](https://nginx.org/en/docs/http/websocket.html) применены следующие настройки.

| Директива | Назначение |
|---|---|
| `proxy_http_version 1.1;` | Использование HTTP/1.1 на участке от Nginx до Ratchet |
| `proxy_set_header Upgrade $http_upgrade;` | Передача запрошенного протокола WebSocket |
| `proxy_set_header Connection "upgrade";` | Явное указание на смену протокола в данном соединении |

Для выбора адреса получателя дополнительно необходим `proxy_pass`. Параметр `proxy_read_timeout` определяет допустимый интервал между последовательными операциями чтения от серверной части.

**6. Что произойдёт при ошибке в пути к сокету fastcgi_pass?**

При несуществующем пути невозможно установить соединение с указанным пулом. При единственном недоступном обработчике ожидается ответ `502 Bad Gateway`. В группе с несколькими обработчиками возможна повторная попытка через доступный пул. Для диагностики необходима сверка пути с выводом `ls -l /run/php/` и параметром `listen`, а также проверка `/var/log/nginx/error.log`. Успешная проверка синтаксиса сама по себе не подтверждает доступность сокета.

**7. Почему для Ratchet нужен отдельный процесс?**

Обычная обработка PHP через FPM ограничена циклом одного запроса. Для чата необходимо одновременно поддерживать открытые соединения и общий список получателей между сообщениями. В отдельном процессе PHP CLI для этого запущен цикл обработки событий Ratchet. За счёт такого разделения рабочие процессы PHP-FPM остаются доступны для запросов к сайту.

**8. Почему для проброса на хосте выбран порт 8080 вместо 80?**

При использовании порта 80 на том же адресе другим локальным веб-сервером возможен конфликт при создании проброса. Для лабораторного стенда выбран свободный порт 8080. Внутри ВМ сохранён порт 80. Технического запрета на проброс свободного порта 80 в VirtualBox или VMware нет. Прослушивание локального порта не препятствует исходящим обращениям браузера к внешним сайтам.

## 6. Выводы

Настроена передача запросов от Nginx к двум пулам PHP-FPM через отдельные Unix-сокеты. Выполнение PHP подтверждено значением `FPM/FastCGI` на странице `phpinfo()`. По адресам сокетов в ответах установлено равное распределение восьми последовательных запросов между пулами `www` и `pool2`.

Для чата настроено проксирование WebSocket на отдельную службу Ratchet. Два ответа `101 Switching Protocols` подтвердили смену протокола в обеих вкладках. По содержимому вкладок и журналу Ratchet подтверждена доставка каждого сообщения обоим клиентам без обновления страниц.

## Приложение. Клиентская часть чата

**Файл `/var/www/phpapp/chat.html`**

```html
<!doctype html>
<html lang="ru">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>WebSocket-чат</title>
  <link rel="stylesheet" href="/chat.css">
</head>
<body>
<main>
  <header>
    <div><small>NGINX / PHP RATCHET</small><h1>Общий чат</h1></div>
    <div id="state">Подключение…</div>
  </header>
  <section id="messages" role="log" aria-label="Сообщения"></section>
  <form>
    <input id="msg" aria-label="Сообщение" maxlength="500" required
           placeholder="Введите сообщение" autocomplete="off" disabled>
    <button disabled>Отправить</button>
  </form>
  <footer id="address"></footer>
</main>
<script>
const input = document.querySelector('#msg');
const send = document.querySelector('button');
const state = document.querySelector('#state');
const log = document.querySelector('#messages');
const protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
const ws = new WebSocket(protocol + '//' + location.host + '/ws');
document.querySelector('#address').textContent = ws.url;
let id;

ws.onmessage = event => {
    const data = JSON.parse(event.data);
    if (data.type === 'hello') {
        id = data.id;
        document.title = 'Чат | Пользователь ' + id;
        state.textContent = 'В сети · Пользователь ' + id;
        state.className = 'online';
        input.disabled = send.disabled = false;
        input.focus();
        return;
    }
    // Отображение только полученных от сервера данных.
    const row = document.createElement('article');
    if (data.id === id) row.className = 'own';
    const name = document.createElement('b');
    name.textContent = 'Пользователь ' + data.id + ':';
    row.append(name, document.createTextNode(data.text));
    log.append(row);
    log.scrollTop = log.scrollHeight;
};
document.querySelector('form').onsubmit = event => {
    event.preventDefault();
    if (ws.readyState === WebSocket.OPEN && input.value.trim()) {
        ws.send(input.value.trim());
        input.value = '';
    }
    input.focus();
};
ws.onclose = () => {
    state.textContent = 'Соединение закрыто';
    state.className = '';
    input.disabled = send.disabled = true;
};
</script>
</body>
</html>
```

**Файл `/var/www/phpapp/chat.css`**

```css
* {box-sizing:border-box}
body {margin:0; color:#172d42; background:#edf2f6; font:18px/1.45 "Segoe UI",sans-serif}
main {width:min(850px,95vw); margin:5vh auto; padding:32px 38px 22px; background:white;
      border-radius:17px; border:1px solid #d6e0e9; box-shadow:0 6px 26px #152f490a}
header,form {display:flex; align-items:center; gap:15px; justify-content:space-between}
header {padding-bottom:20px; border-bottom:1px solid #dae2eb}
small {font-size:13px; font-weight:700; color:#41618a; letter-spacing:1.6px}
h1 {font-size:32px; line-height:1.2; margin:4px 0}
#state {font-size:16px; font-weight:600; padding:7px 14px; border-radius:20px; background:#fff0df}
#state.online {color:#11654f; background:#e2f6ee}
section {height:clamp(250px,40vh,370px); overflow:auto; padding:24px 0}
article {width:fit-content; max-width:88%; padding:13px 20px; border-radius:14px 14px 14px 3px;
         margin:0 0 16px; background:#eef2f6; overflow-wrap:anywhere}
article.own {margin-left:auto; background:#dfeeff; border-radius:14px 14px 3px 14px}
b {display:block; font-size:15px; color:#375879; margin-bottom:3px}
input,button {border-radius:8px; font:inherit; border:1px solid #b1c2d4; padding:11px 16px}
input {min-width:0; flex:1}
input:focus {outline:2px solid #bed7f7; border-color:#4278b7}
button {border:none; background:#205a9e; color:white; font-weight:600; cursor:pointer}
button:disabled {background:#8095a9}
footer {margin-top:17px; color:#526881; font:15px Consolas,monospace}
@media (max-width:600px) {header,form {flex-wrap:wrap} main {padding:16px}}
```
