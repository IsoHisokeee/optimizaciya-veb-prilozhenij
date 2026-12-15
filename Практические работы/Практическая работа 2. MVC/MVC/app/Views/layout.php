<!doctype html>
<html lang="ru"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title><?= e($title) ?> · PHP / MVC</title>
<style>
*{box-sizing:border-box}body{margin:0 auto;width:min(760px,90%);background:#f8f6ef;color:#193345;font:18px/1.55 Arial,sans-serif}
header,footer,.entry{display:flex;align-items:center;justify-content:space-between;gap:14px}
header{border-bottom:2px solid #193345;padding:22px 0;font-weight:bold}
h1{font:normal clamp(36px,6vw,54px)/1.1 Georgia,serif;margin:35px 0 24px}
a{color:#145c63;text-underline-offset:5px}a:hover{color:#922f1e}
.entry{border-top:1px solid #b4c6c6;padding:17px 0;text-decoration:none}
.entry strong{font:normal 24px Georgia,serif;flex:1}
small,footer{font:14px Arial,sans-serif;letter-spacing:1px;color:#49626b}
footer{padding:18px 0;border-top:1px solid #b4c6c6;margin-top:30px}
</style></head>
<body><header><a href="/">Блокнот разработчика</a><a href="/about">О проекте</a></header>
<main><?= $content ?></main>
<footer><span>PHP / MVC</span><span>4ИСИП-923</span></footer></body></html>
