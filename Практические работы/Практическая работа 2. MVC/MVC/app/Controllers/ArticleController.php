<?php
declare(strict_types=1);
namespace App\Controllers;
use App\Core\Controller;
use App\Models\Article;

final class ArticleController extends Controller
{
    private Article $model;
    public function __construct()
    {
        $this->model = new Article();
    }
    public function index(): void
    {
        $this->view('articles/index', ['title'=>'Все статьи', 'articles'=>$this->model->all()]);
    }
    public function show(int $id): void
    {
        $article = $this->model->find($id);
        if (!$article) {
            http_response_code(404);
            $this->view('error', ['title'=>'Статья не найдена']);
            return;
        }
        $this->view('articles/show', ['title'=>$article['title'], 'article'=>$article]);
    }
}
