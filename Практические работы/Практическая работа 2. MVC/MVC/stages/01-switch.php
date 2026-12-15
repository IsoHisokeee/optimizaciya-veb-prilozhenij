<?php
declare(strict_types=1);
require __DIR__.'/../bootstrap.php';
$uri = rtrim(explode('?', $_SERVER['REQUEST_URI'])[0], '/') ?: '/';
echo '<pre>'.e($_SERVER['REQUEST_METHOD'].' '.$_SERVER['REQUEST_URI']."\nPATH: ".$uri).'</pre>';
switch ($uri) {
    case '/': echo '<h1>Главная страница — список статей</h1>'; break;
    case '/about': echo '<h1>О проекте</h1>'; break;
    default:
        if (preg_match('~^/article/([0-9]+)$~D', $uri, $m)) echo '<h1>Статья №'.$m[1].'</h1>';
        else { http_response_code(404); echo '404'; }
}
