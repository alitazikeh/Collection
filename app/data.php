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
    $old=query('SELECT created_by FROM inventory_items WHERE category=? AND item_id=? AND visibility="active" FOR UPDATE',$cat,$id)->fetch();
    if($action==='favorite'&&$old){
        if(post('on')==='1')query('INSERT INTO favorites(user_id,category,item_id) VALUES(?,?,?) ON DUPLICATE KEY UPDATE user_id=VALUES(user_id)',$user['id'],$cat,$id);
        else query('DELETE FROM favorites WHERE user_id=? AND category=? AND item_id=?',$user['id'],$cat,$id);
        $pdo->commit();http_response_code(204);exit;
    }
    if(!$editing||($id!==''&&!$old))stop(403);
    if($action==='delete'&&$old){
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
        $pairs=implode(',',array_map(fn($k)=>"$k=?",array_keys($fields)));
        if($old)query("UPDATE inventory_items SET $pairs WHERE category=? AND item_id=?",...array_merge(array_values($fields),[$cat,$id]));
        else {
            $id=bin2hex(random_bytes(16));
            query("INSERT INTO inventory_items SET category=?,item_id=?,created_by=?,$pairs",$cat,$id,$user['id'],...array_values($fields));
        }
        require "$base/app/upload.php";
    }else stop(400);
    $pdo->commit();
    if($action==='save'&&!$old)$_SESSION['added'][$cat]=$id;
    if($action==='save'&&$replaced)$_SESSION['replaced'][$cat]=$id;
    $_SESSION['notice']=$action==='save'?'Item saved.':($admin?'Moved to deleted items.':'Deletion requested. Hidden until reviewed.');
    go($path.'?edit=1');
}
function coinTypeFlag(){
    return match(post('coinType')){
        'Regular Circulation'=>0, 'Special'=>1, default=>stop(422,'Select a coin type.')
    };
}
function present($r,$missing=false){
    global $cat,$editing;
    $n=$r['denomination_cents'];
    $value=$r['display_value']??($n>=100?($n/100).' dollar'.($n==100?'':'s'):$n.' cent'.($n==1?'':'s'));
    return ['id'=>$missing?($r['missing_id']??'missing-'.$r['catalog_id']):$r['item_id'],
        'type'=>$cat,'name'=>$r['name'],'country'=>$r['country'],'value'=>$value,'year'=>$r['year_label'],
        'coinType'=>$cat==='coin' && $r['country']==='Canada' ? ($r['commemorative']?'Special':'Regular Circulation') : null,
        'collectionSet'=>$r['collection_set']??'','condition'=>$r['item_condition']??'','currency'=>$r['currency']??'',
        'quantity'=>$r['quantity']??0,'material'=>$r['material']??'','notes'=>$r['notes']??'',
        'catalog'=>$r['catalog_id'],'variant'=>$r['variant']??'','status'=>$missing?'missing':'owned',
        'editable'=>!$missing&&$editing,'favorite'=>!empty($r['favorite'])];
}
$items=[];
foreach(query('SELECT i.*,c.variant,c.commemorative,f.user_id AS favorite FROM inventory_items i
 LEFT JOIN catalog_items c USING(category,catalog_id)
 LEFT JOIN favorites f ON f.item_id=i.item_id AND f.category=i.category AND f.user_id=?
 WHERE i.visibility="active" AND i.category=? ORDER BY i.item_id',$user['id']??null,$cat) as $r)$items[$r['item_id']]=present($r);
$missing=[];
if($user)foreach(query('SELECT * FROM canadian_missing WHERE category=? AND country=?',$cat,'Canada') as $r)$missing[]=present($r,true);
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
if($user)$payload['missing']=$missing;
else foreach($payload['items'] as &$guestItem){
    unset($guestItem['status'],$guestItem['notes'],$guestItem['quantity'],$guestItem['editable'],$guestItem['favorite']);
}
unset($guestItem);
if($editing){
    $payload['added']=$_SESSION['added'][$cat]??null;
    $payload['replaced']=$_SESSION['replaced'][$cat]??null;
    unset($_SESSION['added'][$cat],$_SESSION['replaced'][$cat]);
    if($cat==='coin')$payload['catalog']=array_map(fn($r)=>present($r,true),$catalog);
}
