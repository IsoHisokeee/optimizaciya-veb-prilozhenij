<?php
declare(strict_types=1);
if (PHP_SAPI !== 'cli') exit;
require __DIR__.'/bootstrap.php';
if (getenv('MVC_DSN')) exit("Для внешней БД используйте db/mysql.sql.\n");
if (!is_dir(__DIR__.'/var')) mkdir(__DIR__.'/var');
$pdo = App\Core\Database::pdo();
$pdo->beginTransaction();
$pdo->exec('CREATE TABLE IF NOT EXISTS articles (
    id INTEGER PRIMARY KEY, title TEXT NOT NULL, content TEXT NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
)');
if (!(int)$pdo->query('SELECT COUNT(*) FROM articles')->fetchColumn()) {
    $pdo->exec(file_get_contents(__DIR__.'/db/seed.sql'));
}
$pdo->commit();
echo "База готова.\n";
