<?php
declare(strict_types=1);
use App\Core\Router;
use App\Core\View;
use App\Controllers\ArticleController;

require dirname(__DIR__).'/bootstrap.php';
$router = new Router();
$router->get('/', [ArticleController::class, 'index']);
$router->get('/article/{id}', [ArticleController::class, 'show']);
$router->get('/about', fn()=>View::render('about', ['title'=>'О проекте']));
try {
    $router->dispatch($_SERVER['REQUEST_METHOD'], $_SERVER['REQUEST_URI']);
} catch (PDOException $error) {
    http_response_code(503);
    View::render('error', ['title'=>'База статей временно недоступна']);
}
