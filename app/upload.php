<?php
// Append only. The original mapping and older revisions remain private and intact.
$replaced=false;
foreach(['front','back'] as $side){
    $file=$_FILES[$side]??null;
    if(!$file||$file['error']===UPLOAD_ERR_NO_FILE){
        if(post($side.'_pending')==='1')stop(422,'Replacement image was not received.');
        continue;
    }
    if($file['error']!==UPLOAD_ERR_OK||!is_uploaded_file($file['tmp_name'])||
       $file['size']<1||$file['size']>2097152)stop(422,'Choose an image up to 2 MB.');
    $content=file_get_contents($file['tmp_name']);
    $info=@getimagesizefromstring($content);
    if(!$info||!in_array($info[2],[IMAGETYPE_JPEG,IMAGETYPE_PNG,IMAGETYPE_WEBP],true)||
       min($info[0],$info[1])<1||max($info[0],$info[1])>8192||$info[0]*$info[1]>16000000)
        stop(422,'Invalid image. Use JPEG, PNG or WebP up to 16 megapixels.');
    if(function_exists('imagecreatefromstring')){
        $decoded=@imagecreatefromstring($content);
        if(!$decoded)stop(422,'Cannot decode this image.');
        unset($decoded);
    }
    if($isMissing){
        query("INSERT INTO catalog_image_changes(category,catalog_id,side,mime,content,changed_by) VALUES(?,?,?,?,?,?)",
            $cat,$catalog,$side,$info['mime'],$content,$user['id']);
    }else query("INSERT INTO image_changes(category,item_id,side,change_type,mime,content,changed_by) VALUES(?,?,?,'upload',?,?,?)",
        $cat,$id,$side,$info['mime'],$content,$user['id']);
    $replaced=true;
}
