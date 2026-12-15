<h1><?= e($title) ?></h1>
<?php if (!$articles): ?><p>Статей пока нет.</p><?php endif ?>
<?php foreach ($articles as $item): ?>
<a class="entry" href="/article/<?= (int)$item['id'] ?>">
<small>№ <?= (int)$item['id'] ?></small><strong><?= e($item['title']) ?></strong><span>→</span>
</a>
<?php endforeach ?>
