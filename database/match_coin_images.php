<?php
// Local CLI only. Apply database/coin_images.sql first. Pass --apply to insert new links.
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
    if(preg_match('/^toonie-2024 - Tomb of Unknown Soldier ([12])\.webp$/',$file,$m))
        return [200,2025,"Canada's Unknown Soldier",['Uncolored'],$m[1]==1?'back':'front',3];
    if(preg_match('/^(?:canada-)?5-cents-(\d{4})(?:-g)?-(front|back|f|b)\.png$/',$file,$m))
        return [5,$m[1],'Beaver',['Standard'],$m[2][0]=='f'?'front':'back',3];
    if(!preg_match('/^coin_canada_(\d{4})_(5cents|25cents|1dollar|2dollars)_(?:canada_)?(.+?)_(front|back)(?:_(noncolored|colored))?_v([12])\.png$/',$file,$m))return null;
    [, $y,$unit,$tag,$side,$color,$version]=$m;
    $n=['5cents'=>5,'25cents'=>25,'1dollar'=>100,'2dollars'=>200][$unit];
    $variants=['Standard'];
    if($n===5){
        if(!in_array($tag,['circulation','confederation125','goldenjubilee']))return null;
        $d='Beaver';
    }elseif($n===25){
        if($tag==='lifeinthenorth_orca')return 'Frosted or unfrosted unresolved';
        if($tag==='confederation150_greenfuture' && $color!=='noncolored')return 'Variant not specified';
        $d=match(true){
            $tag==='circulation'=>'Caribou',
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
            'canadianflag50'=>$side==='front'?['Colored','Uncolored']:[$version==1?'Colored':'Uncolored'],
            'olympic_menshockey','warof1812_isaacbrock','confederation150_greenfuture'=>['Uncolored'],
            'warof1812_desalaberry'=>['Colored'],default=>['Standard']
        };
    }elseif($n===100){
        $d=['circulation'=>'Common Loon','klondike'=>'Klondike Gold Rush','alexander_graham_bell'=>'Alexander Graham Bell'][$tag]??null;
        if($tag!=='circulation')$variants=['Uncolored'];
    }else{
        // Visible inscriptions override two mislabeled pairs: CANADA DOLLAR and CHARLES III 2025.
        if($tag==='1875-2025-supreme-court-anniversary' && $y==='2025')
            return [100,2025,'Supreme Court of Canada',['Colored'],$side,1];
        if($tag==='tombunknownsoldier' && $y==='2024')
            return [200,2025,"Canada's Unknown Soldier",['Uncolored'],$side,1];
        if($tag==='circulation' && $y==='2006')return 'Anniversary design not confirmed';
        $d=['nunavut'=>'Founding of Nunavut','knowledge'=>'Path of Knowledge',
            'warof1812_hmsshannon'=>'HMS Shannon','mccrae_flanderfields'=>'In Flanders Fields',
            'confederation150'=>'Dance of the Spirits','wwii'=>'End of WWII','queenelizabeth_memorial'=>'Tribute to Queen Elizabeth II',
            'dday75'=>'D-Day','indigenousday'=>'National Indigenous Peoples Day','riopelle100'=>'Jean Paul Riopelle',
            'inuit_nunangat'=>'Inuit Nunangat','rcaf_centennial'=>'Royal Canadian Air Force'][$tag]??null;
        if($tag==='circulation' && $y==='2002')$d='Queen Elizabeth II – Golden Jubilee';
        $variants=match($tag){
            'confederation150','wwii'=>['Uncolored'],'queenelizabeth_memorial'=>['Unspecified'],
            'dday75','indigenousday','riopelle100','inuit_nunangat','rcaf_centennial'=>
                $side==='front'?['Colored','Uncolored']:[$color==='colored'?'Colored':'Uncolored'],
            default=>['Standard']
        };
    }
    return $d?[$n,$y,$d,$variants,$side,(int)$version]:null;
}
$unused=$groups=$links=$used=[];
foreach(glob('images/coins/Canada/*/*.{png,webp,jpg,jpeg}',GLOB_BRACE) as $path){
    $info=identify(basename($path));
    $unused[$path]=is_string($info)?['ambiguous',$info]:['unmatched','No matching catalog denomination, year and design'];
    if(!is_array($info))continue;
    [$n,$year,$design,$variants,$side,$rank]=$info;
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
    $insert=$db->prepare("INSERT INTO coin_catalog_images(catalog_id,side,file_path) VALUES(?,?,?)");
    foreach($db->query('SELECT * FROM coin_catalog_images') as $a)$existing[$a['catalog_id']][$a['side']]=$a['file_path'];
    foreach($links as $id=>$faces)foreach($faces as $side=>$file){
        $old=$existing[$id][$side]??null;
        if($old===null)$insert->execute([$id,$side,$file]);
        elseif($old!==$file)throw new RuntimeException("Existing link differs for $id $side");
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
$counts=$gaps=[];
foreach($rows as $r){
    $id=$r['catalog_id'];
    $faces=$links[$id]??[];
    $status=$r['item_id']?'Owned':'Missing';
    $counts[$status]??=[0,0,0];
    $counts[$status][count($faces)]++;
    if(count($faces)===2)continue;
    $gaps[$r['denomination_cents']][$r['year_label']][]=$id;
    $value=[5=>'5 cents',25=>'25 cents',100=>'1 dollar',200=>'2 dollars'][$r['denomination_cents']];
    csvRow($out,[$r['item_id']??$id,$r['year_label'],$value,$r['design'],$r['variant'],$status,
        !$faces?'both':(isset($faces['front'])?'reverse':'obverse')]);
}
$other=fopen('exports/coins_unmatched_images.csv','w');
csvRow($other,['file','classification','reason','same_year_and_denomination_gap_ids']);
foreach($unused as $path=>[$kind,$reason]){
    $name=preg_replace('/[^a-z0-9]/','',strtolower(basename($path)));
    preg_match('/(?:19|20)\d{2}/',$name,$year);
    $cents=match(true){
        str_contains($name,'dime'),str_contains($name,'10cent')=>10,
        str_contains($name,'25cent')=>25,str_contains($name,'5cent')=>5,
        str_contains($name,'1cent')=>1,str_contains($name,'1dollar')=>100,
        str_contains($name,'2dollar'),str_contains($name,'toonie')=>200,
        default=>null
    };
    $possible=$kind==='alternate'?[]:($gaps[$cents][$year[0]??'']??[]);
    if($kind==='unmatched' && $cents && $year)
        $reason=$possible?'Different design for same denomination and year':'No image gap for denomination and year';
    csvRow($other,[$path,$kind,$reason,implode('|',$possible)]);
}
echo json_encode([$counts,count($used),array_count_values(array_column($unused,0))]),PHP_EOL;
