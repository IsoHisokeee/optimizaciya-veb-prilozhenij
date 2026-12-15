<?php
declare(strict_types=1);
namespace App\Core;
use PDO;

final class Database
{
    private static ?PDO $pdo = null;
    public static function pdo(): PDO
    {
        $cfg = require __DIR__.'/../../config/db.php';
        return self::$pdo ??= new PDO($cfg['dsn'], $cfg['user'], $cfg['password'], [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES => false,
        ]);
    }
}
