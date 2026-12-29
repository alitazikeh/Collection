<?php
// CLI only. Run after verifying a backup, with the project's MC_* connection settings.
// php database/import_foreign_coins.php <private.csv> [--apply]
if (PHP_SAPI !== 'cli') exit;
if (!isset($argv[1]) || ($argc > 2 && $argv[2] !== '--apply') || $argc > 3) {
    throw new InvalidArgumentException('Expected a CSV path and optional --apply.');
}
$file = fopen($argv[1], 'rb');
$columns = fgetcsv($file, 0, ',', '"', '');
$columns[0] = preg_replace('/^\xEF\xBB\xBF/', '', $columns[0]);
$expected = explode(',', 'coin_key,country,currency,denomination_cents,year,design,variant,collection,status,quantity,evidence,notes,denomination_label,major_unit_value,region,mint_mark,circulation_type');
if (array_diff($expected, $columns) || count($expected) !== count($columns)) {
    throw new RuntimeException('Unexpected CSV columns.');
}
$rows = [];
$totals = ['US'=>[0,0], 'Other'=>[0,0]];
while (($values = fgetcsv($file, 0, ',', '"', '')) !== false) {
    $row = array_combine($columns, $values);
    $id = $row['coin_key'];
    $country = trim($row['country']);
    if (!$id || isset($rows[$id]) || !$country || strcasecmp($country, 'Canada') === 0 ||
        $row['status'] !== 'Owned' || !preg_match('/^[1-9]\d*$/D', $row['quantity']) ||
        !$row['denomination_label'] || !preg_match('/^\d+(?:\.\d+)?$/D', $row['major_unit_value']) ||
        !in_array($row['region'], ['Africa','Asia','Europe','North America','South America','Oceania'], true) ||
        !in_array($row['circulation_type'], ['Normal Circulation','Special Circulation'], true)) {
        throw new RuntimeException('Invalid or duplicate coin at record '.(count($rows)+1));
    }
    $group = $country === 'United States' ? 'US' : 'Other';
    $totals[$group][0]++;
    $totals[$group][1] += (int)$row['quantity'];
    $rows[$id] = $row;
}
fclose($file);
if ($totals !== ['US'=>[102,107], 'Other'=>[100,112]]) {
    throw new RuntimeException('Unexpected import totals.');
}
if (!str_starts_with((string)getenv('MC_DSN'), 'mysql:')) throw new RuntimeException('Set MC_DSN.');
$db = new PDO(getenv('MC_DSN'), getenv('MC_USER'), getenv('MC_PASSWORD'), [
    PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION, PDO::ATTR_EMULATE_PREPARES=>false
]);
$db->exec("SET SESSION sql_mode='STRICT_ALL_TABLES'");
$db->beginTransaction();
$lookup = $db->prepare("SELECT original_metadata FROM inventory_items WHERE category='coin' AND item_id=? FOR UPDATE");
$insert = $db->prepare("INSERT INTO inventory_items
    (category,item_id,country,currency,name,year_label,collection_set,denomination,display_value,quantity,notes,original_metadata,created_at)
    VALUES ('coin',?,?,?,?,?,?,?,?,?,?,?,CURRENT_TIMESTAMP(6))");
$added = 0;
foreach ($rows as $id=>$row) {
    $lookup->execute([$id]);
    $prior = $lookup->fetchColumn();
    if ($prior !== false) {
        $source = json_decode($prior ?? 'null', true, 512, JSON_THROW_ON_ERROR);
        if (!is_array($source) || array_diff_assoc($row, $source)) {
            throw new RuntimeException('Conflicting coin ID. Import cancelled.');
        }
        continue; // Preserve subsequent edits, visibility and images.
    }
    // Keep the exact decimal string and source fields together. No cents conversion.
    $insert->execute([$id, $row['country'], $row['currency'], $row['design'], $row['year'],
        $row['collection'] ?: null, $row['denomination_label'], $row['denomination_label'],
        $row['quantity'], $row['notes'] ?: null, json_encode($row, JSON_THROW_ON_ERROR)]);
    $added++;
}
$apply = isset($argv[2]);
if ($apply) $db->commit();
else $db->rollBack();
printf("%s: 202 records, 219 coins. New %d, unchanged %d.\n", $apply?'Applied':'Rolled back dry run', $added, 202-$added);
