<?php
require __DIR__.'/../bootstrap.php';
use App\Core\Controller;
use App\Core\Router;
final class ArrayController extends Controller
{
    private const TITLES = [1=>'Первая статья',2=>'Вторая статья',3=>'Третья статья'];
    public function index(): void {
        $articles = [];
        foreach (self::TITLES as $id=>$title) $articles[] = compact('id','title');
        $this->view('articles/index', ['articles'=>$articles,'title'=>'Все статьи']);
    }
    public function show(int $id): void {
        if (!isset(self::TITLES[$id])) {
            http_response_code(404);
            $this->view('error',['title'=>'Статья не найдена']);
            return;
        }
        $title = self::TITLES[$id];
        $content = 'Пример вывода без базы данных.';
        $this->view('articles/show',['title'=>$title, 'article'=>compact('id','title','content')]);
    }
}
$router = new Router();
$router->get('/',[ArrayController::class, 'index']);
$router->get('/article/{id}',[ArrayController::class, 'show']);
$router->get('/about',fn()=>App\Core\View::render('about',['title'=>'О проекте']));
$router->dispatch($_SERVER['REQUEST_METHOD'], $_SERVER['REQUEST_URI']);
