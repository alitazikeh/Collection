<?php
foreach(['front','back'] as $side){
    $file=$_FILES[$side]??null;
    $mode=post($side.'_mode')?:'keep';
    $content=$mime=$credit=$generated=null;
    if($file&&$file['error']!==UPLOAD_ERR_NO_FILE){
        if($mode!=='keep')stop(422,'Choose either a file or a removal action.');
        if($file['error']!==UPLOAD_ERR_OK||!is_uploaded_file($file['tmp_name'])||$file['size']>2097152)stop(422,'Choose an image up to 2 MB.');
        $info=@getimagesize($file['tmp_name']);
        if(!$info||!in_array($info[2],[IMAGETYPE_JPEG,IMAGETYPE_PNG,IMAGETYPE_WEBP],true)||$info[0]*$info[1]>32000000)stop(422,'Invalid image. Use JPEG, PNG or WebP.');
        $mime=$info['mime'];
        $content=file_get_contents($file['tmp_name']);
        $mode='upload';
        $credit=field($side.'_credit',255);
        $generated=post($side.'_generated')==='1'?1:0;
    }elseif($mode==='keep')continue;
    elseif(!in_array($mode,['remove','original'],true))stop(422);
    query('INSERT INTO image_changes(category,item_id,side,change_type,mime,content,source_credit,is_generated,changed_by) VALUES(?,?,?,?,?,?,?,?,?)',
        $cat,$id,$side,$mode,$mime,$content,$credit,$generated,$user['id']);
}
