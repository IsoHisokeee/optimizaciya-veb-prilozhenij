<?php
declare(strict_types=1);
namespace App\Core;

final class Router
{
    private array $routes = [];

    public function get(string $path, callable|array $action): void
    {
        $pattern = str_replace('\{id\}', '([0-9]+)', preg_quote($path, '~'));
        $this->routes['GET']['~^'.$pattern.'$~D'] = $action;
    }

    public function dispatch(string $method, string $uri): void
    {
        $path = rtrim(explode('?', $uri, 2)[0], '/') ?: '/';
        foreach ($this->routes[$method] ?? [] as $pattern => $handler) {
            if (!preg_match($pattern, $path, $parts)) continue;
            $args = [];
            if (isset($parts[1])) {
                $id = filter_var($parts[1], FILTER_VALIDATE_INT, ['options'=>['min_range'=>1]]);
                if ($id === false) break;
                $args[] = $id;
            }
            if (is_array($handler) && is_string($handler[0])) {
                $handler = [new $handler[0](), $handler[1]];
            }
            $handler(...$args);
            return;
        }
        http_response_code(404);
        View::render('error', ['title'=>'Маршрут не найден']);
    }
}
