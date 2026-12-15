<?php
declare(strict_types=1);
if (PHP_SAPI !== 'cli') exit;
require __DIR__.'/bootstrap.php';
use App\Models\Article;
use App\Core\Database;
$article = new Article();
$rows = $article->all();
$checks = [
    'Три записи' => count($rows) === 3,
    'Первая статья' => ($article->find(1)['title'] ?? null) === 'Первая статья',
    'Нет статьи 999' => $article->find(999) === null,
    'PDO переиспользуется' => Database::pdo() === Database::pdo(),
    'Спецсимволы' => e('A & B') === 'A &amp; B',
];
foreach ($checks as $name=>$ok) {
    echo ($ok ? 'OK ' : 'FAIL ').$name.PHP_EOL;
}
exit(in_array(false, $checks, true) ? 1 : 0);
