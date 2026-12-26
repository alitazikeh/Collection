<?php
$panel=$path==='/admin';
$target=$user['id'];
if($panel&&is_string($_GET['user']??null))$target=$_GET['user'];
$profile=query('SELECT id,email,display_name,role_name,active,edit_category FROM users WHERE id=?',$target)->fetch();
if(!$profile)stop(404);
$self=$target===$user['id'];
if($write){
    $action=post('action');
    if(in_array($action,['approve','reject','restore'],true)){
        if(!$panel||!$admin)stop(403);
        $pdo->beginTransaction();
        $request=query('SELECT * FROM deletion_requests WHERE request_id=? FOR UPDATE',post('request'))->fetch();
        $restore=$action==='restore';
        if(!$request||$request['decision']!==($restore?'approved':'pending'))stop(409,'Request already handled.');
        $decision=['approve'=>'approved','reject'=>'rejected','restore'=>'restored'][$action];
        $updated=query('UPDATE inventory_items SET visibility=? WHERE category=? AND item_id=? AND visibility=?',
            $action==='approve'?'deleted':'active',$request['category'],$request['item_id'],$restore?'deleted':'pending');
        if($updated->rowCount()!==1)stop(409);
        query('UPDATE deletion_requests SET decision=?, reviewed_by=?, reviewed_at=CURRENT_TIMESTAMP WHERE request_id=?',
            $decision,$user['id'],$request['request_id']);
        $pdo->commit();go('/admin');
    }
    if($action!=='profile'||post('id')!==$target||(!$self&&!$admin))stop(403);
    $email=strtolower(trim(post('email')));
    $name=trim(post('display_name'));
    $new=post('password');
    if(!filter_var($email,FILTER_VALIDATE_EMAIL)||strlen($email)>254||!$name||strlen($name)>100)stop(422,'Invalid name or email.');
    if(!password_verify(post('current'),query('SELECT password_hash FROM users WHERE id=?',$user['id'])->fetchColumn()))stop(403,'Incorrect current password.');
    if($new!==''&&(strlen($new)<12||strlen($new)>72||str_contains($new,"\0")))stop(422,'Choose a password of 12–72 bytes.');
    $role=$profile['role_name'];$active=$profile['active'];$scope=$profile['edit_category'];
    if(!$self){
        $role=post('role');$active=(int)(post('active')==='1');
        if(!in_array($role,['visitor','contributor','admin'],true))stop(422);
        $scope=$role==='contributor'?'coin':null;
    }
    try{
        query('UPDATE users SET email=?,display_name=?,password_hash=COALESCE(?,password_hash),role_name=?,active=?,edit_category=?,session_version=session_version+1 WHERE id=?',
            $email,$name,$new!==''?password_hash($new,PASSWORD_DEFAULT):null,$role,$active,$scope,$target);
    }catch(PDOException $e){if($e->getCode()==='23000')stop(409,'Email already in use.');throw $e;}
    if($self){session_regenerate_id(true);$_SESSION['version']++;unset($_SESSION['csrf']);}
    go($path.'?saved=1');
}
$roles=['admin'=>'Super Admin','contributor'=>'Coins Contributor','visitor'=>'Visitor'];
?>
<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title><?=$panel?'Admin':'Profile'?> · My Collections</title>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Instrument+Serif&family=Manrope:wght@400;600;700;800&display=swap">
<link rel="stylesheet" href="/styles.css"><link rel="stylesheet" href="/site.css"></head>
<body><main class="inventory management">
<nav class="bar"><a class="brand" href="/">← My Collections</a><div class="actions"><?=$account?></div></nav>
<?php if(isset($_GET['saved'])): ?><p role="status">Profile saved.</p><?php endif ?>
<?php if(!$panel||isset($_GET['user'])): ?>
<section class="signin"><h1><?=$self?'My profile':'Edit profile'?></h1>
<form method="post"><?=$token?><input type="hidden" name="id" value="<?=h($target)?>">
<label>Name<input required name="display_name" value="<?=h($profile['display_name'])?>"></label>
<label>Email<input required type="email" name="email" value="<?=h($profile['email'])?>"></label>
<?php if(!$self): ?>
<label>Role<select name="role"><?php foreach($roles as $key=>$name): ?><option value="<?=$key?>" <?=$profile['role_name']===$key?'selected':''?>><?=$name?></option><?php endforeach ?></select></label>
<label>Access<select name="active"><option value="1">Active</option><option value="0" <?=$profile['active']?'':'selected'?>>Disabled</option></select></label>
<?php else: ?><p><?=$roles[$profile['role_name']]?></p><?php endif ?>
<label>New password (optional)<input name="password" type="password" minlength="12" maxlength="72" autocomplete="new-password"></label>
<label>Your current password<input required type="password" name="current" autocomplete="current-password"></label>
<button name="action" value="profile" class="collection-tab is-active">Save profile</button></form></section>
<?php else: ?>
<?php foreach(['pending'=>'Pending Deletions','approved'=>'Deleted items'] as $state=>$heading): ?>
<h2><?=$heading?></h2>
<?php $rows=query("SELECT r.*,u.email,i.name,i.year_label,i.country FROM deletion_requests r JOIN users u ON u.id=r.requested_by JOIN inventory_items i ON i.category=r.category AND i.item_id=r.item_id WHERE r.decision=? ORDER BY requested_at DESC",$state)->fetchAll();
if(!$rows)echo '<p>None</p>';
foreach($rows as $r): ?>
<form class="bar" method="post"><?=$token?><input type="hidden" name="request" value="<?=$r['request_id']?>">
<div><strong><?=h($r['name'])?></strong> · <?=h($r['category'].' · '.$r['country'].' · '.$r['year_label'])?>
<br>Requested by <?=h($r['email'].' · '.$r['requested_at'])?></div>
<div class="actions"><?php if($state==='pending'): ?>
<button name="action" value="reject" class="collection-tab">Reject</button>
<button name="action" value="approve" class="collection-tab danger">Approve</button>
<?php else: ?><button name="action" value="restore" class="collection-tab">Restore</button><?php endif ?></div></form>
<?php endforeach; endforeach ?>
<h2>Users</h2>
<?php foreach(query('SELECT id,email,role_name,active FROM users ORDER BY active DESC,email') as $row): ?>
<div class="bar"><span><?=h($row['email'])?> · <?=$roles[$row['role_name']]?> <?=$row['active']?'':'(disabled)'?></span>
<a class="collection-tab" href="/admin?user=<?=rawurlencode($row['id'])?>">Manage</a></div>
<?php endforeach; endif ?>
</main></body></html>
