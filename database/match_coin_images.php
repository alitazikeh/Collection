<?php
// Local CLI only. Apply database/coin_images.sql first. Pass --apply to migrate matching paths and insert new links.
if (PHP_SAPI !== 'cli') exit;
chdir(dirname(__DIR__));
$db=new PDO('mysql:host=127.0.0.1;port=3398;dbname=preview_mc;charset=utf8mb4','mc',trim(file_get_contents('.preview/key')));
$rows=$db->query("SELECT c.catalog_id,c.denomination_cents,c.year_label,c.design,c.variant,i.item_id
 FROM catalog_items c LEFT JOIN inventory_items i ON i.category=c.category AND i.catalog_id=c.catalog_id AND i.visibility='active'
 LEFT JOIN canadian_missing m ON m.category=c.category AND m.catalog_id=c.catalog_id
 WHERE c.category='coin' AND (i.item_id IS NOT NULL OR m.catalog_id IS NOT NULL)
 ORDER BY c.denomination_cents,c.year_label,c.design,c.variant")->fetchAll(PDO::FETCH_ASSOC);
function keyFor($n,$y,$d,$v){
    return "$n/$y/".preg_replace('/[^a-z0-9]/','',strtolower($d))."/$v";
}
foreach($rows as $r) $index[keyFor($r['denomination_cents'],$r['year_label'],$r['design'],$r['variant'])][$r['catalog_id']]=true;

// Approved catalog design names for the supplied filenames. Variants checked on the reverses.
function identify($file){
    // Verified against the photographs. The two anniversary files both show reverses.
    if($file==='canada-dime-2021-front-front.webp')return [10,2021,'Bluenose 100th Anniversary',['Colored'],'back',1];
    if($file==='canada-dime-2021-front-back.webp')return [10,2021,'Bluenose 100th Anniversary',['Uncolored'],'back',1];
    if(preg_match('/^canada-dime-2021-back-(front|back)\.webp$/',$file,$m))
        return [10,2021,'Bluenose',['Standard'],$m[1],1];
    if(preg_match('/^canada-10-cents-2001-canada-coin-ten-cent-canadian-coins-(front|back)\.webp$/',$file,$m))
        return [10,2001,'Bluenose',['Standard'],$m[1],1];
    if($file==='canada-1985_unc_10cent-800x800.webp')return [10,1985,'Bluenose',['Standard'],'back',2];
    if(preg_match('/^coin_canada_2011_25cents_canada_legendarynature_(orca|peregrinefalcon)_(front|back)_v1\.webp$/',$file,$m))
        return [25,2011,'Legendary Nature '.($m[1]==='orca'?'Orca':'Peregrine Falcon'),['Uncolored'],$m[2],1];
    if(preg_match('/^coin_canada_(\d{4})_1cent_canada_circulation_(front|back|f|b)_v1\.webp$/',$file,$m))
        return [1,$m[1],$m[1]==='2002'?'Golden Jubilee':'Maple Leaf',['Standard'],$m[2][0]==='f'?'front':'back',1];
    if(preg_match('/^canada-(?:dime|10-cents)-(\d{4})(?:-.*?)?-(front|back|f|b)\.webp$/',$file,$m)){
        // Generic filenames cannot distinguish the circulation and commemorative issues.
        if(in_array($m[1],['2001','2021'],true))return 'Dime design or variant unresolved';
        $design=['1967'=>'Mackerel','2002'=>'Golden Jubilee','2017'=>'Wings of Peace'][$m[1]]??'Bluenose';
        return [10,$m[1],$design,['Standard'],$m[2][0]==='f'?'front':'back',1];
    }
    if(preg_match('/^toonie-2024 - tomb of unknown soldier ([12])\.webp$/',$file,$m))
        return [200,2025,"Canada's Unknown Soldier",['Uncolored'],$m[1]==1?'back':'front',3];
    if(preg_match('/^(?:canada-)?5-cents-(\d{4})(?:-g)?-(front|back|f|b)\.webp$/',$file,$m))
        return [5,$m[1],'Beaver',['Standard'],$m[2][0]=='f'?'front':'back',3];
    if(!preg_match('/^coin_canada_(\d{4})_(5cents|25cents|1dollar|2dollars)_(?:canada_)?(.+?)_(front|back|f|b)(?:_(noncolored|colored))?_v([12])\.webp$/',$file,$m))return null;
    [, $y,$unit,$tag,$side,$color,$version]=$m;
    $side=$side[0]==='f'?'front':'back';
    $n=['5cents'=>5,'25cents'=>25,'1dollar'=>100,'2dollars'=>200][$unit];
    $variants=['Standard'];
    if($n===5){
        if(!in_array($tag,['circulation','confederation125','goldenjubilee']))return null;
        $d='Beaver';
    }elseif($n===25){
        if($tag==='lifeinthenorth_orca')return 'Frosted or unfrosted unresolved';
        if($tag==='confederation150_greenfuture' && $color!=='noncolored')return 'Variant not specified';
        $d=match(true){
            $tag==='circulation'=>$y==='2002'?'Golden Jubilee':'Caribou',
            $tag==='confederation125_newfoundland'=>'Newfoundland and Labrador',
            $tag==='confederation125_ontario'=>'Ontario',
            $tag==='confederation125_yukon'=>'Yukon',
            $tag==='canadaday'=>'Canada Day Maple Leaf',
            $tag==='saskatchewan100'=>'Saskatchewan Centennial',
            $tag==='stcroix'=>'First French Settlement',
            $tag==='remember'=>'Remembrance Day Poppy',
            $tag==='breastcancer'=>'Pink Ribbon Breast Cancer',
            $tag==='wwii65'=>'65th Anniversary of End of WWII',
            str_starts_with($tag,'vancouver2010_')=>$tag==='vancouver2010_sledgehockey'?'Ice Sledge Hockey':substr($tag,14),
            str_starts_with($tag,'millennium_')=>[
                '1999january'=>'A Country Unfolds','1999july'=>'A Nation of People',
                '1999september'=>"Canada Through a Child's Eye",'1999october'=>'A Tribute to First Nations',
                '2000january'=>'Celebration','2000february'=>'Health','2000september'=>'Natural Legacy','2000october'=>'Wisdom'
            ][$y.substr($tag,11)]??null,
            default=>['stanleycup125'=>'Stanley Cup','olympic_menshockey'=>"Men's Hockey",
                'warof1812_isaacbrock'=>'Isaac Brock','warof1812_desalaberry'=>'Charles de Salaberry',
                'canadianflag50'=>'Canadian Flag','confederation150_greenfuture'=>'Hope for a Green Future'][$tag]??null
        };
        $variants=match($tag){
            'remember','breastcancer','wwii65'=>['Colored'],
            'canadianflag50'=>$side==='front'?['Colored','Uncolored']:[$version==1?'Colored':'Uncolored'],
            'olympic_menshockey','warof1812_isaacbrock','confederation150_greenfuture'=>['Uncolored'],
            'warof1812_desalaberry'=>['Colored'],default=>['Standard']
        };
    }elseif($n===100){
        $d=['circulation'=>'Common Loon','klondike'=>'Klondike Gold Rush','alexander_graham_bell'=>'Alexander Graham Bell',
            'athens_olympics'=>'Lucky Loonie Athens','london_olympics'=>'Lucky Loonie London',
            'grey_cup'=>'Grey Cup','peacekeeping'=>'Peacekeeping','war_memorial'=>'National War Memorial'][$tag]??null;
        if(in_array($tag,['klondike','alexander_graham_bell'],true))$variants=['Uncolored'];
    }else{
        // Visible inscriptions override two mislabeled pairs: CANADA DOLLAR and CHARLES III 2025.
        if($tag==='1875-2025-supreme-court-anniversary' && $y==='2025')
            return [100,2025,'Supreme Court of Canada',['Colored'],$side,1];
        if($tag==='tombunknownsoldier' && $y==='2024')
            return [200,2025,"Canada's Unknown Soldier",['Uncolored'],$side,1];
        // The 2006 circulation pair shows a single date and the standard polar bear.
        $d=['nunavut'=>'Founding of Nunavut','knowledge'=>'Path of Knowledge',
            'warof1812_hmsshannon'=>'HMS Shannon','mccrae_flanderfields'=>'In Flanders Fields',
            'confederation150'=>'Dance of the Spirits','wwii'=>'End of WWII','queenelizabeth_memorial'=>'Tribute to Queen Elizabeth II',
            'dday75'=>'D-Day','indigenousday'=>'National Indigenous Peoples Day','riopelle100'=>'Jean Paul Riopelle',
            'inuit_nunangat'=>'Inuit Nunangat','rcaf_centennial'=>'Royal Canadian Air Force'][$tag]??null;
        if($tag==='circulation')$d=$y==='2002'?'Queen Elizabeth II – Golden Jubilee':'Polar Bear';
        $variants=match($tag){
            'confederation150','wwii'=>['Uncolored'],'queenelizabeth_memorial'=>['Unspecified'],
            'dday75','indigenousday','riopelle100','inuit_nunangat','rcaf_centennial'=>
                $side==='front'?['Colored','Uncolored']:[$color==='colored'?'Colored':'Uncolored'],
            default=>['Standard']
        };
    }
    return $d?[$n,$y,$d,$variants,$side,(int)$version]:null;
}
$folders=['1-cent'=>1,'5-cents'=>5,'10-cents'=>10,'25-cents'=>25,'1-dollar'=>100,'2-dollars'=>200];
$values=[1=>'1 cent',5=>'5 cents',10=>'10 cents',25=>'25 cents',100=>'1 dollar',200=>'2 dollars'];
$unused=$groups=$links=$used=$metadata=[];
foreach($rows as $r)$catalog[$r['denomination_cents']][$r['year_label']][]=$r['design'];
foreach(glob('images/coins/canada/*/*.webp') as $path){
    $file=strtolower(basename($path));
    $n=$folders[basename(dirname($path))]??null;
    if(!$n)throw new RuntimeException("Unexpected folder: $path");
    if((getimagesize($path)[2]??null)!==IMAGETYPE_WEBP)throw new RuntimeException("Invalid WebP: $path");
    preg_match('/(?:19|20)\d{2}/',$file,$date);
    $year=$date[0]??null;
    $metadata[$path]=[$n,$year];
    $declared=str_contains($file,'dime')?10:null;
    if(preg_match('/(?:^|[_ -])(25|10|5|1|2)[_ -]?(cent|dollar)/',$file,$den))
        $declared=(int)$den[1]*($den[2]==='dollar'?100:1);
    // These two photos show a 2000 Bluenose and its portrait. Preserve the original paths.
    if(preg_match('~^images/coins/canada/5-cents/10-cents-2000-misaligned-die-error-canada(- back)?\.webp$~D',$path,$pair)){
        $info=[10,2000,'Bluenose',['Standard'],isset($pair[1])?'back':'front',1];
    }elseif($declared && $declared!==$n){
        $unused[$path]=['unmatched',"Filename indicates {$values[$declared]} in {$values[$n]} folder"];
        continue;
    }else $info=identify($file);
    if(is_string($info)){
        $unused[$path]=['ambiguous',$info];
        continue;
    }
    if($info){
        [$n,$year,$design,$variants,$side,$rank]=$info;
        $metadata[$path]=[$n,$year];
    }
    if(!isset($catalog[$n]))$reason="No Canadian {$values[$n]} records in Inventory or Missing";
    elseif(!isset($catalog[$n][$year]))$reason="No Canadian {$values[$n]} record for $year";
    else $reason="No matching design or variant for $year {$values[$n]} (catalog: ".implode(', ',array_unique($catalog[$n][$year])).")";
    $unused[$path]=['unmatched',$reason];
    if(!$info)continue;
    foreach($variants as $v){
        $ids=array_keys($index[keyFor($n,$year,$design,$v)]??[]);
        if(count($ids)>1)$unused[$path]=['ambiguous','Multiple catalog keys'];
        if(count($ids)===1)$groups[$ids[0]][$side][$rank][]=$path;
    }
}
foreach($groups as $id=>$faces)foreach($faces as $side=>$options){
    ksort($options);
    foreach($options as $files)foreach($files as $p)$unused[$p]=['alternate',"$id $side"];
    $best=reset($options);
    if(count($best)>1){
        foreach($best as $p)$unused[$p]=['ambiguous',"Multiple candidates for $id $side"];
        continue;
    }
    $links[$id][$side]=$best[0];
    $used[$best[0]]=true;
}
$unused=array_diff_key($unused,$used);
if(in_array('--apply',$argv,true)){
    $db->beginTransaction();
    $update=$db->prepare("UPDATE coin_catalog_images SET file_path=? WHERE catalog_id=? AND side=? AND file_path=?");
    $insert=$db->prepare("INSERT INTO coin_catalog_images(catalog_id,side,file_path) VALUES(?,?,?)");
    foreach($db->query('SELECT * FROM coin_catalog_images FOR UPDATE') as $a)$existing[$a['catalog_id']][$a['side']]=$a['file_path'];
    foreach($existing??[] as $id=>$faces)foreach($faces as $side=>$old){
        $replacement=preg_replace('/\.png$/i','.webp',str_replace('/Canada/','/canada/',$old));
        if(!isset($metadata[$replacement]) || ($links[$id][$side]??null)!==$replacement)
            throw new RuntimeException("Review saved link for $id $side before migration");
    }
    foreach($links as $id=>$faces)foreach($faces as $side=>$file){
        $old=$existing[$id][$side]??null;
        if($old===null)$insert->execute([$id,$side,$file]);
        elseif($old!==$file)$update->execute([$file,$id,$side,$old]);
    }
    $db->commit();
}
function csvRow($fp,$row){fputcsv($fp,$row,',','"','');}
// Report gaps against saved mappings even when a later filename pass finds fewer candidates.
foreach($db->query('SELECT * FROM coin_catalog_images') as $saved){
    if(is_file($saved['file_path'])){
        $links[$saved['catalog_id']][$saved['side']]=$saved['file_path'];
        unset($unused[$saved['file_path']]);
        $used[$saved['file_path']]=true;
    }
}
$out=fopen('exports/coins_missing_images.csv','w');
csvRow($out,['id','year','denomination','design','variant','ownership_status','required_side']);
$missingText=fopen('exports/coins_missing_images.txt','w');
fwrite($missingText,"Coins requiring images\nYear | Value | Design | Variant | Status | Required side | ID\n\n");
$counts=$gaps=[];
foreach($rows as $r){
    $id=$r['catalog_id'];
    $faces=$links[$id]??[];
    $status=$r['item_id']?'Owned':'Missing';
    $counts[$status]??=[0,0,0];
    $counts[$status][count($faces)]++;
    if(count($faces)===2)continue;
    $gaps[$r['denomination_cents']][$r['year_label']][]=$id;
    $value=$values[$r['denomination_cents']];
    $required=!$faces?'both':(isset($faces['front'])?'reverse':'obverse');
    $record=$r['item_id']??$id;
    csvRow($out,[$record,$r['year_label'],$value,$r['design'],$r['variant'],$status,$required]);
    fwrite($missingText,implode(' | ',[$r['year_label'],$value,$r['design'],$r['variant'],$status,$required,$record])."\n");
}
$other=fopen('exports/coins_unmatched_images.csv','w');
csvRow($other,['file','classification','reason','same_year_and_denomination_gap_ids']);
$review=fopen('exports/coins_unmatched_images.txt','w');
fwrite($review,"Coin images needing review\nAlternates for already matched sides are excluded.\n");
$folder=null;
ksort($unused);
foreach($unused as $path=>[$kind,$reason]){
    [$cents,$year]=$metadata[$path];
    $possible=$kind==='alternate'?[]:($gaps[$cents][$year]??[]);
    csvRow($other,[$path,$kind,$reason,implode('|',$possible)]);
    if($kind==='alternate')continue;
    if($folder!==dirname($path)){
        $folder=dirname($path);
        fwrite($review,"\n$folder/\n");
    }
    fwrite($review,"  ".basename($path)." | $kind | $reason\n");
}
echo json_encode([$counts,count($used),array_count_values(array_column($unused,0))]),PHP_EOL;
