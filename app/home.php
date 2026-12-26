<!doctype html>
<html lang="en"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title><?= $isAuth?'Log in · ':($path==='/nips'?'Nips · ':'') ?>My Collections</title>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Instrument+Serif:ital@0;1&family=Manrope:wght@400;600;700;800&display=swap">
<link rel="stylesheet" href="/styles.css"><link rel="stylesheet" href="/site.css">
</head><body><main class="inventory landing">
<nav class="bar"><a href="/" class="brand"><span aria-hidden="true">✳</span> My Collections</a>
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
<header class="mast"><h1>My <em>Collections</em></h1></header>
<div class="shelves">
<?php foreach(array_keys($titles) as $i=>$url): ?>
<a class="shelf" href="<?=$url?>">
<div class="caption"><div><h2><?=$titles[$url]?></h2><small><?= $i===2?'Coming Soon':'View collection' ?></small></div><b aria-hidden="true">↗</b></div>
</a>
<?php endforeach ?>
</div>
<?php endif ?>
</main></body></html>
