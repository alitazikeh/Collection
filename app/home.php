<!doctype html>
<html lang="en"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title><?= $isAuth?'Log in · ':($path==='/nips'?'Nips · ':'') ?>My Collections</title>
<?php if($path==='/'): ?><link rel="preload" as="image" href="/home.png" fetchpriority="high"><?php endif ?>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Instrument+Serif:ital@0;1&family=Manrope:wght@400;600;700;800&display=swap">
<link rel="stylesheet" href="/styles.css"><link rel="stylesheet" href="/site.css">
</head><body><main class="inventory landing">
<nav class="bar"><?php if($path!=='/'): ?><a href="/" class="brand"><span aria-hidden="true">✳</span> My Collections</a><?php endif ?>
<?php if(!$isAuth): ?><div class="actions"><?= $account ?></div><?php endif ?></nav>
<?php if($isAuth): ?>
<section class="signin">
<h1>Log in</h1>
<p><?= $next==='/'?'Access your collections.':'Continue to '.$titles[$next].'.' ?></p>
<?php if($error): ?><p role="alert"><?=h($error)?></p><?php endif ?>
<form method="post"><?= $token ?>
<label>Email<input type="email" autocomplete="email" name="email" required maxlength="254" value="<?= h(post('email')) ?>"></label>
<label>Password<input type="password" name="password" autocomplete="current-password" required  maxlength="72"></label>
<button class="collection-tab is-active">Log in</button>
</form>
</section>
<?php elseif($path==='/nips'): ?>
<section class="signin"><p class="eyebrow">Coming Soon</p><h1>Nips</h1><a href="/">Back to My Collections</a></section>
<?php else: ?>
<header class="mast"><h1>My Collections</h1></header>
<div class="shelves">
<?php foreach(array_keys($titles) as $i=>$url): ?>
<a class="shelf" href="<?=$url?>">
<span class="shelf-art"><img src="/home.png" alt="" loading="eager" fetchpriority="high"></span>
<div class="caption"><div><h2><?=$titles[$url]?></h2><small><?= $i===2?'Coming Soon':'View collection' ?></small></div></div>
</a>
<?php endforeach ?>
</div>
<?php
$recent=query("SELECT category,item_id,display_value,denomination_cents,country,year_label,name
    FROM inventory_items WHERE visibility='active' AND created_at IS NOT NULL
    ORDER BY created_at DESC,category,item_id LIMIT 4")->fetchAll();
if($recent): ?>
<section class="recent" aria-labelledby="latest">
<h2 id="latest">Recently Added</h2>
<div>
<?php foreach($recent as $row): ?>
<a href="/<?=h($row['category'])?>?mode=items&amp;item=<?=rawurlencode($row['item_id'])?>">
<small><?=h(ucfirst($row['category']))?> · <?=h($row['year_label'])?></small>
<strong><?=h($row['display_value']??$row['denomination_cents'].'¢')?> · <?=h($row['country'])?></strong>
<?php if($row['name']!==$row['display_value']): ?><span><?=h($row['name'])?></span><?php endif ?>
</a>
<?php endforeach ?>
</div>
</section>
<?php endif ?>
<?php endif ?>
</main></body></html>
