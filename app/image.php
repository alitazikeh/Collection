<?php
foreach(['category','id','side'] as $key)if(!is_string($_GET[$key]??null))stop(404);
if(isset($_GET['missing']) && !$user)stop(404);
session_write_close();
$params=[$_GET['category'],$_GET['id'],$_GET['side']];
if($params[0]==='coin' && isset($_GET['missing'])){
    $row=query("SELECT ci.file_path,NULL AS change_type FROM canadian_missing c
        JOIN coin_catalog_images ci USING(category,catalog_id)
        WHERE c.category='coin' AND COALESCE(c.missing_id,CONCAT('missing-',c.catalog_id))=? AND ci.side=?",
        $params[1],$params[2])->fetch();
}else{
$row=query("SELECT COALESCE(m.file_path,ci.file_path) AS file_path,v.change_type,v.content,v.mime FROM inventory_items i
 LEFT JOIN coin_catalog_images ci ON ci.category=i.category AND ci.catalog_id=i.catalog_id AND ci.side=?
 LEFT JOIN item_images m ON m.category=i.category AND m.item_id=i.item_id AND m.side=?
 LEFT JOIN image_changes v ON v.change_id=(SELECT MAX(change_id) FROM image_changes WHERE category=i.category AND item_id=i.item_id AND side=?)
 WHERE i.category=? AND i.item_id=? AND i.visibility='active'",$params[2],$params[2],$params[2],$params[0],$params[1])->fetch();
}
if(!$row||$row['change_type']==='remove')stop(404);
if($row['change_type']==='upload'){
    header('Content-Type: '.$row['mime']);echo $row['content'];exit;
}
$file=$row['file_path'];
$pattern=$params[0]==='coin'?'~^images/coins/canada/[a-z0-9-]+/[a-zA-Z0-9 _-]+\.(png|webp)$~D':'~^images/banknotes/[a-zA-Z0-9_/-]+\.webp$~D';
if(!$file||!preg_match($pattern,$file)||!is_file("$base/$file"))stop(404);
// Revalidate only after checking visibility and resolving any upload or removal.
if($params[0]==='coin'){
    $etag='W/"'.hash('sha256',$file.':'.filemtime("$base/$file").':'.filesize("$base/$file")).'"';
    header('Cache-Control: private, no-cache');
    header('ETag: '.$etag);
    if(($_SERVER['HTTP_IF_NONE_MATCH']??'')===$etag){http_response_code(304);exit;}
}
header('Content-Type: image/'.pathinfo($file,PATHINFO_EXTENSION));readfile("$base/$file");
