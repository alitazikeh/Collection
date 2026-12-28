-- Classify the original Canadian catalog once. Double-dated anniversary
-- issues can carry the same reverse design as a regular circulation coin.
START TRANSACTION;
UPDATE catalog_items
SET commemorative = CASE
    WHEN year_label IN ('1992','2002') THEN 1
    WHEN year_label='2021' AND denomination_cents=10 THEN 1
    WHEN denomination_cents=1 AND design IN ('Large Cent','Small Cent','Maple Leaf') THEN 0
    WHEN denomination_cents=5 AND design='Beaver' THEN 0
    WHEN denomination_cents=10 AND design='Bluenose' THEN 0
    WHEN denomination_cents=25 AND design='Caribou' THEN 0
    WHEN denomination_cents=100 AND design='Common Loon' THEN 0
    WHEN denomination_cents=200 AND design='Polar Bear' THEN 0
    ELSE 1 END,
    collection_set = COALESCE(NULLIF(collection_set,''), CASE
        WHEN year_label='1992' THEN 'Canada 125'
        WHEN year_label='2002' AND design NOT LIKE 'Canada Day%' THEN 'Golden Jubilee'
        WHEN design LIKE 'Lucky Loonie %' THEN 'Lucky Loonie'
        WHEN design IN ('Victory','Second World War','Battle of the Atlantic','D-Day','End of WWII','65th Anniversary of End of WWII') THEN 'Second World War'
        WHEN design IN ('Vimy Ridge','Armistice','90th Anniversary of End of WWI') THEN 'First World War'
    END)
WHERE category='coin' AND country='Canada' AND catalog_id REGEXP '^CA-[0-9]+-' AND commemorative IS NULL;

UPDATE inventory_items i JOIN catalog_items c USING(category,catalog_id)
SET i.collection_set=c.collection_set
WHERE i.category='coin' AND i.country='Canada' AND COALESCE(i.collection_set,'')=''
  AND c.collection_set IS NOT NULL;
COMMIT;
