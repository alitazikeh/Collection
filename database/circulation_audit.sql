-- Historical circulation types. Dates are explicit, not interpolated from reigns.
-- The view derives Missing. Never insert owned copies from mintage data.
SET NAMES utf8mb4;
START TRANSACTION;
INSERT INTO catalog_items
(category,catalog_id,name,year_label,collection_set,currency,denomination_cents,design,variant,commemorative,source_url)
SELECT 'coin',CONCAT('CA-',t.cents,'-',y.issue_year,'-historical'),t.design,y.issue_year,t.series,'CAD',
       t.cents,t.design,'Standard',t.series IS NOT NULL,t.source
FROM (
  SELECT 1 cents, 'Maple Leaf Wreath – Large Cent' design, NULL series,
    'https://en.numista.com/440' source, '[1876,1881,1882,1884,1886,1887,1888,1890,1891,1892,1893,1894,1895,1896,1897,1898,1899,1900,1901]' years_list
  UNION ALL SELECT 1 cents, 'Maple Leaf Wreath – Large Cent' design, NULL series,
    'https://en.numista.com/7984' source, '[1858,1859]' years_list
  UNION ALL SELECT 1 cents, 'Maple Leaf Wreath – Large Cent' design, NULL series,
    'https://en.numista.com/439' source, '[1902,1903,1904,1905,1906,1907]' years_list
  UNION ALL SELECT 5 cents, 'Crossed Maple Boughs' design, NULL series,
    'https://en.numista.com/420' source, '[1858,1870,1871,1872,1874,1875,1880,1881,1882,1883,1884,1885,1886,1887,1888,1889,1890,1891,1892,1893,1894,1896,1897,1898,1899,1900,1901]' years_list
  UNION ALL SELECT 5 cents, 'Crossed Maple Boughs' design, NULL series,
    'https://en.numista.com/418' source, '[1903,1904,1905,1906,1907]' years_list
  UNION ALL SELECT 5 cents, 'Crossed Maple Boughs' design, NULL series,
    'https://en.numista.com/419' source, '[1902]' years_list
  UNION ALL SELECT 10 cents, 'Crossed Maple Boughs' design, NULL series,
    'https://en.numista.com/393' source, '[1858,1870,1871,1872,1874,1875,1880,1881,1882,1883,1884,1885,1886,1887,1888,1889,1890,1891,1892,1893,1894,1896,1898,1899,1900,1901]' years_list
  UNION ALL SELECT 10 cents, 'Crossed Maple Boughs' design, NULL series,
    'https://en.numista.com/392' source, '[1902,1903,1904,1905,1906,1907]' years_list
  UNION ALL SELECT 25 cents, 'Crossed Maple Boughs' design, NULL series,
    'https://en.numista.com/376' source, '[1870,1871,1872,1874,1875,1880,1881,1882,1883,1885,1886,1887,1888,1889,1890,1891,1892,1893,1894,1899,1900,1901]' years_list
  UNION ALL SELECT 25 cents, 'Crossed Maple Boughs' design, NULL series,
    'https://en.numista.com/375' source, '[1902,1903,1904,1905,1906,1907]' years_list
  UNION ALL SELECT 50 cents, 'Crossed Maple Boughs' design, NULL series,
    'https://en.numista.com/316' source, '[1870,1871,1872,1881,1888,1890,1892,1894,1898,1899,1900,1901]' years_list
  UNION ALL SELECT 50 cents, 'Crossed Maple Boughs' design, NULL series,
    'https://en.numista.com/315' source, '[1902,1903,1904,1905,1906,1907]' years_list
  UNION ALL SELECT 1 cents, 'Maple Leaf Wreath – Large Cent' design, NULL series,
    'https://www.mint.ca/en/discover/canadian-circulation/1-cent' source, '[1908,1909,1910,1911,1912,1913,1914,1915,1916,1918,1919,1920]' years_list
  UNION ALL SELECT 1 cents, 'Two Maple Leaves – Small Cent' design, NULL series,
    'https://www.mint.ca/en/discover/canadian-circulation/1-cent' source, '[1921,1922,1923,1924,1925,1926,1927,1928,1929,1930,1931,1933,1934,1935,1936]' years_list
  UNION ALL SELECT 1 cents, 'Maple Leaf' design, NULL series,
    'https://www.mint.ca/en/discover/canadian-circulation/1-cent' source, '[1937,1938,1939,1940,1941,1942,1943,1944,1945,1946,1947,1948,1949,1950,1951,1953,1954,1955,1956,1957,1958,1959,1960,1961,1962,1963,1964,1966,1968,1969,1970,1971,1972,1973]' years_list
  UNION ALL SELECT 5 cents, 'Crossed Maple Boughs' design, NULL series,
    'https://www.mint.ca/en/discover/canadian-circulation/5-cents' source, '[1908,1909,1910,1911,1912,1913,1914,1915,1916,1917,1918,1919,1920,1921]' years_list
  UNION ALL SELECT 5 cents, 'Two Maple Leaves' design, NULL series,
    'https://www.mint.ca/en/discover/canadian-circulation/5-cents' source, '[1922,1923,1924,1925,1926,1927,1928,1929,1930,1931,1932,1933,1934,1935,1936]' years_list
  UNION ALL SELECT 5 cents, 'Beaver' design, NULL series,
    'https://www.mint.ca/en/discover/canadian-circulation/5-cents' source, '[1937,1938,1939,1940,1941,1942,1946,1948]' years_list
  UNION ALL SELECT 5 cents, 'Victory' design, 'Second World War' series,
    'https://www.mint.ca/en/discover/canadian-circulation/5-cents' source, '[1943,1944]' years_list
  UNION ALL SELECT 10 cents, 'Crossed Maple Boughs' design, NULL series,
    'https://www.mint.ca/en/discover/canadian-circulation/10-cents' source, '[1908,1909,1910,1911,1912,1913,1914,1915,1916,1917,1918,1919,1920,1921,1928,1929,1930,1931,1932,1933,1934,1935,1936]' years_list
  UNION ALL SELECT 10 cents, 'Bluenose' design, NULL series,
    'https://www.mint.ca/en/discover/canadian-circulation/10-cents' source, '[1937,1938,1939,1940,1941,1942,1944,1945,1946,1947,1948,1949,1950,1951,1952,1953,1954,1955,1956,1957,1958,1959,1960,1961,1962,1963,1964,1965,1966]' years_list
  UNION ALL SELECT 25 cents, 'Crossed Maple Boughs' design, NULL series,
    'https://www.mint.ca/en/discover/canadian-circulation/25-cents' source, '[1908,1909,1910,1911,1912,1913,1914,1915,1916,1917,1918,1919,1920,1921,1927,1928,1929,1930,1931,1932,1933,1934,1935,1936]' years_list
  UNION ALL SELECT 25 cents, 'Caribou' design, NULL series,
    'https://www.mint.ca/en/discover/canadian-circulation/25-cents' source, '[1937,1938,1939,1940,1941,1942,1943,1944,1945,1946,1947,1948,1949,1950,1951,1952,1953,1954,1955,1956,1957,1958,1959,1960,1961,1962,1963,1964,1965,1966]' years_list
  UNION ALL SELECT 50 cents, 'Crossed Maple Boughs' design, NULL series,
    'https://www.mint.ca/en/discover/canadian-circulation/50-cents' source, '[1908,1909,1910,1911,1912,1913,1914,1916,1917,1918,1919,1920,1921,1929,1931,1932,1934,1936]' years_list
  UNION ALL SELECT 50 cents, 'Simplified Coat of Arms' design, NULL series,
    'https://www.mint.ca/en/discover/canadian-circulation/50-cents' source, '[1937,1938,1939,1940,1941,1942,1943,1944,1945,1946,1947,1948,1949,1950,1951,1952,1953,1954,1955,1956,1957,1958]' years_list
  UNION ALL SELECT 50 cents, 'Coat of Arms' design, NULL series,
    'https://www.mint.ca/en/discover/canadian-circulation/50-cents' source, '[1959,1960,1961,1962,1963,1964,1965,1966,1968,1969,1970,1971,1972,1973,1974,1975,1976,1977,1978,1979,1980,1981,1982,1983,1984,1985,1986]' years_list
  UNION ALL SELECT 50 cents, 'Howling Wolf' design, 'Canadian Centennial' series,
    'https://www.mint.ca/en/discover/canadian-circulation/50-cents' source, '[1967]' years_list
  UNION ALL SELECT 50 cents, 'Coat of Arms' design, 'Golden Jubilee' series,
    'https://www.mint.ca/en/discover/canadian-circulation/50-cents' source, '[2002]' years_list
  UNION ALL SELECT 100 cents, 'Voyageur' design, NULL series,
    'https://www.mint.ca/en/discover/canadian-circulation/1-dollar' source, '[1936,1937,1938,1945,1946,1947,1948,1950,1951,1952,1953,1954,1955,1956,1957,1959,1960,1961,1962,1963,1965,1966,1968,1969,1972,1975,1976,1977,1978,1979,1980,1981,1983,1985,1986]' years_list
  UNION ALL SELECT 100 cents, 'Royal Visit' design, 'Royal Visit' series,
    'https://www.mint.ca/en/discover/canadian-circulation/1-dollar' source, '[1939]' years_list
  UNION ALL SELECT 100 cents, 'Newfoundland Joins Confederation' design, 'Newfoundland Joins Confederation' series,
    'https://www.mint.ca/en/discover/canadian-circulation/1-dollar' source, '[1949]' years_list
  UNION ALL SELECT 100 cents, 'Founding of British Columbia' design, 'Founding of British Columbia' series,
    'https://www.mint.ca/en/discover/canadian-circulation/1-dollar' source, '[1958]' years_list
  UNION ALL SELECT 100 cents, 'Confederation Meetings' design, 'Confederation Meetings' series,
    'https://www.mint.ca/en/discover/canadian-circulation/1-dollar' source, '[1964]' years_list
  UNION ALL SELECT 100 cents, 'Manitoba Centennial' design, 'Manitoba Centennial' series,
    'https://www.mint.ca/en/discover/canadian-circulation/1-dollar' source, '[1970]' years_list
  UNION ALL SELECT 100 cents, 'British Columbia Centennial' design, 'British Columbia Centennial' series,
    'https://www.mint.ca/en/discover/canadian-circulation/1-dollar' source, '[1971]' years_list
  UNION ALL SELECT 100 cents, 'Prince Edward Island Centennial' design, 'Prince Edward Island Centennial' series,
    'https://www.mint.ca/en/discover/canadian-circulation/1-dollar' source, '[1973]' years_list
  UNION ALL SELECT 100 cents, 'Winnipeg Centennial' design, 'Winnipeg Centennial' series,
    'https://www.mint.ca/en/discover/canadian-circulation/1-dollar' source, '[1974]' years_list
  UNION ALL SELECT 100 cents, 'Constitution' design, 'Constitution' series,
    'https://www.mint.ca/en/discover/canadian-circulation/1-dollar' source, '[1982]' years_list
  UNION ALL SELECT 100 cents, 'Jacques Cartier on the Gaspé' design, 'Jacques Cartier on the Gaspé' series,
    'https://www.mint.ca/en/discover/canadian-circulation/1-dollar' source, '[1984]' years_list
  UNION ALL SELECT 100 cents, 'Voyageur – George V Silver Jubilee' design, 'Silver Jubilee' series,
    'https://www.mint.ca/en/discover/canadian-circulation/1-dollar' source, '[1935]' years_list
) t
JOIN JSON_TABLE(t.years_list, '$[*]' COLUMNS(issue_year CHAR(4) PATH '$')) y ON TRUE
WHERE NOT EXISTS (
  SELECT 1 FROM catalog_items c WHERE c.category='coin' AND c.denomination_cents=t.cents
    AND (c.year_label LIKE CONCAT('%',y.issue_year) OR c.catalog_id=CONCAT('CA-',t.cents,'-',y.issue_year,'-historical'))
) AND NOT EXISTS (
  SELECT 1 FROM inventory_items i WHERE i.category='coin' AND i.country='Canada'
    AND i.denomination_cents=t.cents AND i.year_label LIKE CONCAT('%',y.issue_year)
);

-- Two distinct sizes circulated in 1920. Colour is a separate design variant.
INSERT INTO catalog_items(category,catalog_id,name,year_label,currency,denomination_cents,design,variant,commemorative,source_url)
SELECT 'coin','CA-1-1920-small-cent-standard','Two Maple Leaves – Small Cent','1920','CAD',1,'Two Maple Leaves','Standard',0,
       'https://www.mint.ca/en/discover/canadian-circulation/1-cent'
WHERE NOT EXISTS (SELECT 1 FROM catalog_items WHERE category='coin' AND denomination_cents=1
  AND year_label='1920' AND catalog_id<>'CA-1-1920-historical');
INSERT INTO catalog_items(category,catalog_id,name,year_label,currency,denomination_cents,design,variant,commemorative,source_url)
SELECT 'coin','CA-100-2020-united-nations-charter-colored','United Nations Charter','2020','CAD',100,
       'United Nations Charter','Colored',1,'https://en.numista.com/244642'
WHERE NOT EXISTS (SELECT 1 FROM catalog_items WHERE category='coin' AND denomination_cents=100
  AND year_label='2020' AND catalog_id NOT IN ('CA-100-2020-common-loon-standard','CA-100-2020-united-nations-charter-uncolored'));

-- Update only the original names and empty set fields. Preserve later edits and image keys.
UPDATE catalog_items SET collection_set=CASE catalog_id
  WHEN 'CA-25-1973-royal-canadian-mounted-police-standard' THEN 'RCMP Centennial'
  WHEN 'CA-25-2004-remembrance-day-poppy-colored' THEN 'Remembrance Day Poppy'
  WHEN 'CA-25-2004-first-french-settlement-standard' THEN 'Acadia'
  WHEN 'CA-25-2005-year-of-the-veteran-standard' THEN 'Year of the Veteran'
  WHEN 'CA-25-2005-alberta-centennial-standard' THEN 'Alberta Centennial'
  WHEN 'CA-25-2005-saskatchewan-centennial-standard' THEN 'Saskatchewan Centennial'
  WHEN 'CA-25-2006-medal-of-bravery-standard' THEN 'Medal of Bravery'
  WHEN 'CA-25-2006-pink-ribbon-breast-cancer-colored' THEN 'Breast Cancer Awareness'
  WHEN 'CA-25-2013-life-in-the-north-frosted' THEN 'Arctic Expedition'
  WHEN 'CA-25-2013-life-in-the-north-unfrosted' THEN 'Arctic Expedition'
  WHEN 'CA-25-2013-arctic-expedition-unfrosted' THEN 'Arctic Expedition'
  WHEN 'CA-25-2017-stanley-cup-standard' THEN 'Stanley Cup Anniversary'
END
WHERE category='coin' AND collection_set IS NULL AND catalog_id IN (
  'CA-25-1973-royal-canadian-mounted-police-standard',
  'CA-25-2004-remembrance-day-poppy-colored',
  'CA-25-2004-first-french-settlement-standard',
  'CA-25-2005-year-of-the-veteran-standard',
  'CA-25-2005-alberta-centennial-standard',
  'CA-25-2005-saskatchewan-centennial-standard',
  'CA-25-2006-medal-of-bravery-standard',
  'CA-25-2006-pink-ribbon-breast-cancer-colored',
  'CA-25-2013-life-in-the-north-frosted',
  'CA-25-2013-life-in-the-north-unfrosted',
  'CA-25-2013-arctic-expedition-unfrosted',
  'CA-25-2017-stanley-cup-standard'
);
UPDATE catalog_items SET name='Vancouver 2010 Lucky Loonie – Inukshuk',design=IF(design='Lucky Loonie – Vancouver','Vancouver 2010 Lucky Loonie – Inukshuk',design)
WHERE category='coin' AND catalog_id='CA-100-2010-lucky-loonie-vancouver-standard' AND name='Lucky Loonie – Vancouver';
UPDATE catalog_items SET name='Île Sainte-Croix – 400th Anniversary of the First French Settlement',design=IF(design='First French Settlement','Île Sainte-Croix – 400th Anniversary of the First French Settlement',design)
WHERE category='coin' AND catalog_id='CA-25-2004-first-french-settlement-standard' AND name='First French Settlement';
UPDATE catalog_items SET name='125th Anniversary of the Stanley Cup',design=IF(design='Stanley Cup','125th Anniversary of the Stanley Cup',design)
WHERE category='coin' AND catalog_id='CA-25-2017-stanley-cup-standard' AND name='Stanley Cup';
UPDATE catalog_items SET name='Common Loon – Golden Jubilee',design=IF(design='Common Loon','Common Loon – Golden Jubilee',design)
WHERE category='coin' AND catalog_id='CA-100-2002-common-loon-standard' AND name='Common Loon';
UPDATE inventory_items SET collection_set=CASE catalog_id
  WHEN 'CA-25-1973-royal-canadian-mounted-police-standard' THEN 'RCMP Centennial'
  WHEN 'CA-25-2004-remembrance-day-poppy-colored' THEN 'Remembrance Day Poppy'
  WHEN 'CA-25-2004-first-french-settlement-standard' THEN 'Acadia'
  WHEN 'CA-25-2005-year-of-the-veteran-standard' THEN 'Year of the Veteran'
  WHEN 'CA-25-2005-alberta-centennial-standard' THEN 'Alberta Centennial'
  WHEN 'CA-25-2005-saskatchewan-centennial-standard' THEN 'Saskatchewan Centennial'
  WHEN 'CA-25-2006-medal-of-bravery-standard' THEN 'Medal of Bravery'
  WHEN 'CA-25-2006-pink-ribbon-breast-cancer-colored' THEN 'Breast Cancer Awareness'
  WHEN 'CA-25-2013-life-in-the-north-frosted' THEN 'Arctic Expedition'
  WHEN 'CA-25-2013-life-in-the-north-unfrosted' THEN 'Arctic Expedition'
  WHEN 'CA-25-2013-arctic-expedition-unfrosted' THEN 'Arctic Expedition'
  WHEN 'CA-25-2017-stanley-cup-standard' THEN 'Stanley Cup Anniversary'
END
WHERE category='coin' AND collection_set IS NULL AND catalog_id IN (
  'CA-25-1973-royal-canadian-mounted-police-standard',
  'CA-25-2004-remembrance-day-poppy-colored',
  'CA-25-2004-first-french-settlement-standard',
  'CA-25-2005-year-of-the-veteran-standard',
  'CA-25-2005-alberta-centennial-standard',
  'CA-25-2005-saskatchewan-centennial-standard',
  'CA-25-2006-medal-of-bravery-standard',
  'CA-25-2006-pink-ribbon-breast-cancer-colored',
  'CA-25-2013-life-in-the-north-frosted',
  'CA-25-2013-life-in-the-north-unfrosted',
  'CA-25-2013-arctic-expedition-unfrosted',
  'CA-25-2017-stanley-cup-standard'
);
UPDATE inventory_items SET name='Vancouver 2010 Lucky Loonie – Inukshuk'
WHERE category='coin' AND catalog_id='CA-100-2010-lucky-loonie-vancouver-standard' AND name='Lucky Loonie – Vancouver';
UPDATE inventory_items SET name='Île Sainte-Croix – 400th Anniversary of the First French Settlement'
WHERE category='coin' AND catalog_id='CA-25-2004-first-french-settlement-standard' AND name='First French Settlement';
UPDATE inventory_items SET name='125th Anniversary of the Stanley Cup'
WHERE category='coin' AND catalog_id='CA-25-2017-stanley-cup-standard' AND name='Stanley Cup';
UPDATE inventory_items SET name='Common Loon – Golden Jubilee'
WHERE category='coin' AND catalog_id='CA-100-2002-common-loon-standard' AND name='Common Loon';
COMMIT;
