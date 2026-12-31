<?php
declare(strict_types=1);
ini_set('display_errors','0');
header_remove('X-Powered-By');
header('Cache-Control: private, no-store');
header('X-Content-Type-Options: nosniff');
header('Referrer-Policy: no-referrer');
$policy = "Content-Security-Policy: default-src 'self'; style-src 'self' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' blob: https://flagcdn.com; form-action 'self'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'";
header($policy);
function stop(int $code, string $msg='Unavailable'): never { http_response_code($code); exit($msg); }
function go(string $url): never { header('Location: '.$url,true,303);exit; }
function h($v){return htmlspecialchars((string)$v,ENT_QUOTES|ENT_SUBSTITUTE,'UTF-8');}
function post($k){return is_string($_POST[$k]??null)?$_POST[$k]:'';}
function query($sql,...$args){
    global $pdo;
    $stmt=$pdo->prepare($sql);
    $stmt->execute($args);
    return $stmt;
}
set_exception_handler(function(Throwable $e){error_log('Collections error '.get_class($e).' at '.basename($e->getFile()).':'.$e->getLine());stop(503,'Collection temporarily unavailable.');});
$path=rtrim(explode('?',$_SERVER['REQUEST_URI'])[0],'/')?:'/';
$base=dirname(__DIR__);
$local=PHP_SAPI==='cli-server' && getenv('MC_PREVIEW')==='1';
if(!$local && ($_SERVER['HTTPS']??'')!=='on') stop(403,'HTTPS required.');
if($path==='/favicon.ico'){http_response_code(204);exit;}
if(in_array($path,['/styles.css','/site.css','/collection.js','/back.js'],true)){
    header('Content-Type: '.(str_ends_with($path,'.css')?'text/css':'text/javascript').'; charset=utf-8');
    readfile($base.($path==='/styles.css'?'/css':'/app').$path);exit;
}
if($path==='/home.png'){
    $file="$base/app/home.png";
    $etag='"'.filemtime($file).'-'.filesize($file).'"';
    header('Content-Type: image/png');
    header('Cache-Control: private, no-cache');
    header('ETag: '.$etag);
    if(($_SERVER['HTTP_IF_NONE_MATCH']??'')===$etag){http_response_code(304);exit;}
    readfile($file);exit;
}
if(!str_starts_with((string)getenv('MC_DSN'),'mysql:') ||
   (string)getenv('MC_USER')==='' || (string)getenv('MC_PASSWORD')===''){
    stop(503,'Collection temporarily unavailable.');
}
session_name('mc_session');
ini_set('session.use_only_cookies','1');
ini_set('session.use_strict_mode','1');
session_set_cookie_params(['httponly'=>true,'secure'=>!$local,'samesite'=>'Lax','path'=>'/']);
session_start();
if(time()-($_SESSION['last']??time())>3600) {$_SESSION=[];session_regenerate_id(true);}
$_SESSION['last']=time();
$csrf=$_SESSION['csrf']??=bin2hex(random_bytes(32));
$token='<input type="hidden" name="csrf" value="'.$csrf.'">';
$write=$_SERVER['REQUEST_METHOD']==='POST';
if($write&&!hash_equals($csrf,post('csrf')))stop(403,'Session expired. Reload and try again.');
if(!$write&&$_SERVER['REQUEST_METHOD']!=='GET')stop(405);
if($path==='/logout'&&$write){
    $_SESSION=[];session_destroy();
    setcookie(session_name(),'',time()-3600,'/');go('/');
}
$pdo=new PDO(getenv('MC_DSN'),getenv('MC_USER'),getenv('MC_PASSWORD'),[
    PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION,PDO::ATTR_DEFAULT_FETCH_MODE=>PDO::FETCH_ASSOC,
    PDO::ATTR_EMULATE_PREPARES=>false,PDO::MYSQL_ATTR_MULTI_STATEMENTS=>false
]);
$user=isset($_SESSION['uid'])?query('SELECT id,email,display_name,role_name,edit_category FROM users WHERE id=? AND active=1 AND session_version=?',$_SESSION['uid'],$_SESSION['version']??0)->fetch():null;
$titles=['/coin'=>'Coins','/banknote'=>'Banknotes','/nips'=>'Nips'];
$next=$_GET['next']??'/';
if(!is_string($next)||!isset($titles[$next]))$next='/';
$admin=($user['role_name']??null)==='admin';
$isAuth=$path==='/login';
if($path==='/register')stop(404);
$error='';
if($isAuth){
    if($user)go($next);
    if($write){
        $email=strtolower(trim(post('email')));
        $pw=post('password');
        // Keep loopback test servers from consuming the preview's login allowance.
        $scope=$local?'|preview:'.(int)$_SERVER['SERVER_PORT']:'';
        $key=hash('sha256',$_SERVER['REMOTE_ADDR'].'|'.$path.$scope);
        $limit=fopen(sys_get_temp_dir().'/mc-limit-'.$key,'c+');
        if(!flock($limit,LOCK_EX))stop(503);
        $hits=array_filter(json_decode(stream_get_contents($limit),true)?:[],fn($t)=>$t>time()-600);
        if(count($hits)>=12)stop(429,'Too many attempts. Try again in 10 minutes.');
        $hits[]=time();rewind($limit);ftruncate($limit,0);fwrite($limit,json_encode(array_values($hits)));fclose($limit);
        if(!filter_var($email,FILTER_VALIDATE_EMAIL)||strlen($email)>254||strlen($pw)>72||str_contains($pw,"\0")){
            $error='Use a valid email and a password of 12–72 bytes.';
        }else{
            $row=query('SELECT id,session_version,password_hash FROM users WHERE email=? AND active=1',$email)->fetch();
            if(!$row||!password_verify($pw,$row['password_hash']))$error='Email or password incorrect.';
            else $uid=$row['id'];
        }
        if(!$error){session_regenerate_id(true);$_SESSION=['uid'=>$uid,'version'=>$row['session_version'],'last'=>time()];go($next);}
    }
}
if($write&&!$user&&!$isAuth)stop(401,'Sign in required.');
if($path==='/image'){require "$base/app/image.php";exit;}
$account=$user?'<a class="collection-tab" href="/profile">Profile</a>'.'<form method="post" action="/logout">'.$token.'<button class="collection-tab">Log out</button></form>':'<a class="collection-tab is-active" href="/login?next='.rawurlencode($path).'">Login</a>';
if(in_array($path,['/profile','/admin'],true)){
    if(!$user)go('/login');
    if($path==='/admin'&&!$admin)stop(403);
    require "$base/app/account.php";exit;
}
if(in_array($path,['/banknote','/coin'],true)){
    $cat=substr($path,1);
    $canAdd=$admin||(($user['role_name']??null)==='contributor'&&$user['edit_category']===$cat);
    $editing=$canAdd;
    if($editing)header($policy."; connect-src 'self' https://api.openverse.org https://en.wikipedia.org https://upload.wikimedia.org https://live.staticflickr.com;");
    $asset=$_GET['asset']??'';
    if(!$write && in_array($asset,['image-editor.js','webp-worker.js','webp_enc.js','webp_enc.wasm','meta.js'],true)){
        if(!$editing)stop(403);
        session_write_close();
        if($asset==='webp-worker.js'){
            // Only the isolated encoder worker needs permission to compile WebAssembly.
            header("Content-Security-Policy: default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; connect-src 'self'");
        }
        $dir=in_array($asset,['image-editor.js','webp-worker.js'],true)?'app':'app/vendor/jsquash-webp';
        header('Content-Type: '.($asset==='webp_enc.wasm'?'application/wasm':'text/javascript; charset=utf-8'));
        readfile("$base/$dir/$asset");
        exit;
    }
    require "$base/app/data.php";
    require "$base/app/collection.php";
    exit;
}
if(!$isAuth&&$path!=='/'&&$path!=='/nips')stop(404);
require "$base/app/home.php";
