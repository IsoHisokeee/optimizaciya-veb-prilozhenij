<?php
declare(strict_types=1);
namespace App\Models;
use App\Core\Database;
use PDO;

final class Article
{
    public function all(): array
    {
        return Database::pdo()->query(
            'SELECT id, title FROM articles ORDER BY created_at DESC, id DESC'
        )->fetchAll();
    }
    public function find(int $id): ?array
    {
        $query = Database::pdo()->prepare('SELECT id, title, content FROM articles WHERE id = :id');
        $query->bindValue(':id', $id, PDO::PARAM_INT);
        $query->execute();
        return $query->fetch() ?: null;
    }
}
