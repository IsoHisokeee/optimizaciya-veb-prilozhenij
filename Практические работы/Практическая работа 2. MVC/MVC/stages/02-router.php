<?php
require __DIR__.'/../bootstrap.php';
$router = new App\Core\Router();
$router->get('/', fn()=>print '<h1>Главная — список статей</h1>');
$router->get('/about', fn()=>print '<h1>О проекте</h1>');
$router->get('/article/{id}', fn(int $id)=>print "<h1>Статья №$id</h1>");
$router->dispatch($_SERVER['REQUEST_METHOD'], $_SERVER['REQUEST_URI']);
