<?php
function field($key,$max,$required=false){
    $v=trim(post($key));
    if(($required&&$v==='')||strlen($v)>$max||preg_match('/[<>\x00]/',$v))stop(422,'Invalid field: '.$key);
    return $v===''?null:$v;
}
if($write){
    $id=post('id');
    $action=post('action');
    $pdo->beginTransaction();
    $old=query('SELECT created_by,original_metadata FROM inventory_items WHERE category=? AND item_id=? AND visibility="active" FOR UPDATE',$cat,$id)->fetch();
    if($action==='favorite'&&$old){
        if(post('on')==='1')query('INSERT INTO favorites(user_id,category,item_id) VALUES(?,?,?) ON DUPLICATE KEY UPDATE user_id=VALUES(user_id)',$user['id'],$cat,$id);
        else query('DELETE FROM favorites WHERE user_id=? AND category=? AND item_id=?',$user['id'],$cat,$id);
        $pdo->commit();http_response_code(204);exit;
    }
    if(!$editing)stop(403);
    $isMissing=post('recordType')==='missing';
    if($isMissing){
        if($action!=='save')stop(403);
        $catalog=field('catalog',191,true);
        $entry=query("SELECT * FROM catalog_items WHERE category=? AND catalog_id=? FOR UPDATE",$cat,$catalog)->fetch();
        if(!$entry || $id!==($entry['missing_id']??'missing-'.$catalog) ||
            !query('SELECT 1 FROM canadian_missing WHERE category=? AND catalog_id=?',$cat,$catalog)->fetchColumn())
            stop(409,'This item is no longer missing. Refresh the collection.');
        $details=['name'=>field('name',255,true),'year_label'=>field('year',64,true),
            'collection_set'=>field('set',255),'currency'=>field('currency',64),'material'=>field('material',255)];
        if($cat==='coin')$details['commemorative']=coinTypeFlag();
        $pairs=implode(',',array_map(fn($k)=>"$k=?",array_keys($details)));
        query("UPDATE catalog_items SET $pairs WHERE category=? AND catalog_id=?",...array_merge(array_values($details),[$cat,$catalog]));
        require "$base/app/upload.php";
    }elseif($id!==''&&!$old)stop(403);
    elseif($action==='delete'&&$old){
        query('UPDATE inventory_items SET visibility=? WHERE category=? AND item_id=?',$admin?'deleted':'pending',$cat,$id);
        query('INSERT INTO deletion_requests(category,item_id,requested_by,decision,reviewed_by,reviewed_at) VALUES(?,?,?,?,?,?)',
            $cat,$id,$user['id'],$admin?'approved':'pending',$admin?$user['id']:null,$admin?gmdate('Y-m-d H:i:s'):null);
    }elseif($action==='save'){
        $catalog=field('catalog',191);
        $country=field('country',64,true);
        $qty=filter_var(post('quantity'),FILTER_VALIDATE_INT,['options'=>['min_range'=>1,'max_range'=>2147483647]]);
        if(!$qty||($country==='Canada')!==($catalog!==null)||($country!=='Canada'&&strcasecmp($country,'Canada')===0))stop(422,'Check quantity and Canadian catalog selection.');
        if($cat==='coin'&&$catalog==='new'){
            $year=field('year',64,true);
            $name=field('name',255,true);
            $amount=strtolower(field('value',128,true));
            if(preg_match('/^(?:\$\s*)?(\d{1,6})(?:\.(\d{1,2}))?\s*(?:dollars?|cad)?$/D',$amount,$m)){
                $cents=100*(int)$m[1]+(int)str_pad($m[2]??'',2,'0');
            }elseif(preg_match('/^(\d{1,8})\s*(?:cents?|¢)$/D',$amount,$m)){
                $cents=(int)$m[1];
            }else stop(422,'Use a denomination such as 25 cents or 1 dollar.');
            if(!$cents||!preg_match('/^\d{4}$/D',$year))stop(422,'Enter a four-digit year and positive denomination.');
            $matches=query("SELECT catalog_id FROM catalog_items WHERE category='coin' AND year_label=? AND denomination_cents=? AND LOWER(name)=LOWER(?)",$year,$cents,$name)->fetchAll(PDO::FETCH_COLUMN);
            if(count($matches)>1)stop(422,'Select a specific Canadian catalog variant.');
            $catalog=$matches[0]??'CA-user-'.bin2hex(random_bytes(16));
            if(!$matches){
                query("INSERT INTO catalog_items(category,catalog_id,name,year_label,collection_set,currency,denomination_cents,design,commemorative) VALUES('coin',?,?,?,?,'CAD',?,?,?)",
                    $catalog,$name,$year,field('set',255),$cents,$name,coinTypeFlag());
            }
        }
        $type=$catalog?query('SELECT * FROM catalog_items WHERE category=? AND catalog_id=?',$cat,$catalog)->fetch():null;
        if($catalog&&!$type)stop(422,'Invalid catalog entry.');
        if($cat==='coin' && $type){
            query("UPDATE catalog_items SET commemorative=?,collection_set=? WHERE category='coin' AND catalog_id=?",
                coinTypeFlag(),field('set',255),$catalog);
        }
        $fields=['country'=>$country,'catalog_id'=>$catalog,'name'=>field('name',255,true),'year_label'=>field('year',64,true),
            'collection_set'=>field('set',255),'quantity'=>$qty,'display_value'=>field('value',128,true),
            'currency'=>field('currency',64),'material'=>field('material',255),'item_condition'=>field('condition',128),
            'notes'=>field('notes',4000),'denomination_cents'=>$type['denomination_cents']??null,'denomination'=>$type['denomination']??null];
        if($cat==='coin' && !$type){
            $meta=json_decode($old['original_metadata']??'{}',true,512,JSON_THROW_ON_ERROR);
            $region=field('region',32);
            if($region && !in_array($region,['Asia','Europe','Africa','North America','South America','Oceania'],true))stop(422,'Invalid region.');
            // Keep the source transcription intact when editing inventory.
            $meta['current_region']=$region;
            $meta['current_type']=coinTypeFlag()?'Special Circulation':'Normal Circulation';
            $fields['original_metadata']=json_encode($meta,JSON_THROW_ON_ERROR);
            $fields['denomination']=$fields['display_value'];
        }
        $pairs=implode(',',array_map(fn($k)=>"$k=?",array_keys($fields)));
        if($old)query("UPDATE inventory_items SET $pairs WHERE category=? AND item_id=?",...array_merge(array_values($fields),[$cat,$id]));
        else {
            $id=bin2hex(random_bytes(16));
            query("INSERT INTO inventory_items SET category=?,item_id=?,created_by=?,created_at=CURRENT_TIMESTAMP(6),$pairs",$cat,$id,$user['id'],...array_values($fields));
        }
        require "$base/app/upload.php";
    }else stop(400);
    $pdo->commit();
    if($action==='save'&&!$isMissing&&!$old)$_SESSION['added'][$cat]=$id;
    if($action==='save'&&$replaced)$_SESSION['replaced'][$cat]=$id;
    $_SESSION['notice']=$action==='save'?'Item saved.':($admin?'Moved to deleted items.':'Deletion requested. Hidden until reviewed.');
    $return=['mode'=>'items'];
    foreach(['view','geo','country','set'] as $key){
        if(is_string($_GET[$key]??null))$return[$key]=$_GET[$key];
    }
    go($path.'?'.http_build_query($return));
}
function coinTypeFlag(){
    return match(post('coinType')){
        'Regular Circulation'=>0, 'Special'=>1, default=>stop(422,'Select a coin type.')
    };
}
function present($r,$missing=false){
    global $cat,$editing;
    $foreign=$cat==='coin' && $r['country']!=='Canada';
    $meta=$foreign?(array)json_decode($r['original_metadata']??'{}',true):[];
    $circulation=$meta['current_type']??$meta['circulation_type']??null;
    $n=$r['denomination_cents'];
    $value=$r['display_value']??($n>=100?($n/100).' dollar'.($n==100?'':'s'):$n.' cent'.($n==1?'':'s'));
    return ['id'=>$missing?($r['missing_id']??'missing-'.$r['catalog_id']):$r['item_id'],
        'type'=>$cat,'name'=>$r['name'],'country'=>$r['country'],'value'=>$value,'year'=>$r['year_label'],
        'coinType'=>$foreign?match($circulation){
            'Normal Circulation'=>'Regular Circulation','Special Circulation'=>'Special',default=>null
        }:($cat==='coin'?($r['commemorative']?'Special':'Regular Circulation'):null),
        'region'=>array_key_exists('current_region',$meta)?$meta['current_region']:($meta['region']??''),
        'majorValue'=>($meta['denomination_label']??null)===$value && ($meta['currency']??null)===$r['currency'] ? ($meta['major_unit_value']??null):null,
        'mintMark'=>$meta['mint_mark']??'',
        'collectionSet'=>$r['collection_set']??'','condition'=>$r['item_condition']??'','currency'=>$r['currency']??'',
        'quantity'=>$r['quantity']??0,'material'=>$r['material']??'','notes'=>$r['notes']??'',
        'catalog'=>$r['catalog_id'],'variant'=>$r['variant']??$meta['variant']??'','status'=>$missing?'missing':'owned',
        'editable'=>$editing,'favorite'=>!empty($r['favorite'])];
}
$items=[];
foreach(query('SELECT i.*,c.variant,c.commemorative,f.user_id AS favorite FROM inventory_items i
 LEFT JOIN catalog_items c USING(category,catalog_id)
 LEFT JOIN favorites f ON f.item_id=i.item_id AND f.category=i.category AND f.user_id=?
 WHERE i.visibility="active" AND i.category=? ORDER BY i.item_id',$user['id']??null,$cat) as $r)$items[$r['item_id']]=present($r);
$missing=[];
foreach(query('SELECT * FROM canadian_missing WHERE category=? AND country=?',$cat,'Canada') as $r)$missing[]=present($r,true);
// Catalog photos travel with the design. Individual photos and edits take precedence.
if($cat==='coin'){
    $sides=[];
    foreach(query("SELECT catalog_id,side FROM coin_catalog_images") as $img)
        $sides[$img['catalog_id']][]=$img['side'];
    foreach([&$items,&$missing] as &$group){
        foreach($group as &$coin){
            foreach($sides[$coin['catalog']]??[] as $side){
                $args=['category'=>'coin','id'=>$coin['id'],'side'=>$side];
                if($coin['status']==='missing')$args['missing']=1;
                $coin[$side.'Image']='/image?'.http_build_query($args);
            }
        }
        unset($coin);
    }
    unset($group);
}
// Catalog uploads follow the design into Inventory. Per-copy photos still win.
$catalogChanges=[];
foreach(query('SELECT catalog_id,side,change_id FROM catalog_image_changes WHERE change_id IN
 (SELECT MAX(change_id) FROM catalog_image_changes WHERE category=? GROUP BY catalog_id,side)',$cat) as $photo)
    $catalogChanges[$photo['catalog_id']][$photo['side']]=$photo['change_id'];
foreach([&$items,&$missing] as &$group){
    foreach($group as &$entry){
        foreach($catalogChanges[$entry['catalog']]??[] as $side=>$revision){
            $args=['category'=>$cat,'id'=>$entry['id'],'side'=>$side,'v'=>$revision];
            if($entry['status']==='missing')$args['missing']=1;
            $entry[$side.'Image']='/image?'.http_build_query($args);
        }
    }
    unset($entry);
}
unset($group);
foreach(query('SELECT item_id,side,description,is_generated FROM item_images WHERE category=?',$cat) as $img){
    $id=$img['item_id'];$side=$img['side'];
    if(!isset($items[$id]))continue;
    $items[$id][$side.'Image']='/image?'.http_build_query(['category'=>$cat,'id'=>$id,'side'=>$side]);
    $items[$id][$side.'Description']=$img['description'];
    $items[$id][$side.'Generated']=$img['is_generated'];
}
foreach(query('SELECT change_id,item_id,side,change_type,is_generated,source_credit FROM image_changes WHERE change_id IN
 (SELECT MAX(change_id) FROM image_changes WHERE category=? GROUP BY item_id,side)',$cat) as $img){
    $id=$img['item_id'];$side=$img['side'];
    if(!isset($items[$id])||$img['change_type']==='original')continue;
    $items[$id][$side.'Image']=$img['change_type']==='remove'?'':'/image?'.http_build_query(['category'=>$cat,'id'=>$id,'side'=>$side,'v'=>$img['change_id']]);
    $items[$id][$side.'Generated']=$img['is_generated'];
    $items[$id][$side.'Description']=$img['source_credit'];
}
$catalog=$editing?query('SELECT * FROM catalog_items WHERE category=? ORDER BY year_label,name',$cat)->fetchAll():[];
$payload=['items'=>array_values($items),'csrf'=>$csrf,'category'=>$cat,'title'=>$titles[$path],'signedIn'=>(bool)$user,'scope'=>hash('sha256',($user['id']??'guest').$cat)];
$payload['missing']=$missing;
if($user){
    // One row per approved Canadian type, even for multiple copies or pending deletions.
    $payload['progress']=query("SELECT c.collection_set AS collectionSet, c.commemorative,
        COUNT(*) AS total, SUM(COALESCE(i.owned,0)) AS owned, SUM(i.catalog_id IS NULL) AS missing
        FROM catalog_items c LEFT JOIN (
            SELECT category,catalog_id, MAX(visibility='active') AS owned
            FROM inventory_items WHERE visibility<>'deleted' AND catalog_id IS NOT NULL
            GROUP BY category,catalog_id
        ) i USING(category,catalog_id)
        WHERE c.category=? AND c.country='Canada'
        GROUP BY c.collection_set,c.commemorative",$cat)->fetchAll();
}
else foreach(['items','missing'] as $list)foreach($payload[$list] as &$guestItem){
    unset($guestItem['notes'],$guestItem['quantity'],$guestItem['editable'],$guestItem['favorite']);
}
unset($guestItem);
if($editing){
    $payload['admin']=$admin;
    $payload['added']=$_SESSION['added'][$cat]??null;
    $payload['replaced']=$_SESSION['replaced'][$cat]??null;
    unset($_SESSION['added'][$cat],$_SESSION['replaced'][$cat]);
    if($cat==='coin')$payload['catalog']=array_map(fn($r)=>present($r,true),$catalog);
}
