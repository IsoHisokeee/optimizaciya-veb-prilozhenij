<?php
return [
    'dsn' => getenv('MVC_DSN') ?: 'sqlite:'.__DIR__.'/../var/articles.sqlite',
    'user' => getenv('MVC_USER') ?: null,
    'password' => getenv('MVC_PASSWORD') === false ? null : getenv('MVC_PASSWORD'),
];
