<?php
declare(strict_types=1);
namespace App\Core;

final class View
{
    public static function render(string $template, array $data): void
    {
        $root = __DIR__.'/../Views/';
        extract($data, EXTR_SKIP);
        ob_start();
        try {
            require $root.$template.'.php';
            $content = ob_get_contents();
        } finally {
            ob_end_clean();
        }
        require $root.'layout.php';
    }
}
