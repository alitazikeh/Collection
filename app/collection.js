const data = JSON.parse(document.getElementById('data').textContent);
let inventory = data.items;
const missingCoins = data.missing ?? [];
const favorites = new Set(inventory.filter(i => i.favorite).map(i => i.id));
document.getElementById('switch').onchange = e => location.assign(e.target.value);
window.addEventListener('pageshow', e => { if (e.persisted) location.reload(); });
function esc(s) {return String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
const PAGE_SIZE = 48;
const STORAGE_KEY = "mc-" + data.scope;
const NORMAL_SET_FILTER = "__normal_circulation";
const SPECIAL_SET_FILTER = "__all_special_coins";

let visibleCount = PAGE_SIZE;
let currentFilteredInventory = [];
let activeView = "inventory";
let cardView = "images";
let sortState = {
  key: "year",
  direction: "asc"
};
let overlayItem = null;
let overlaySide = "front";
let overlayTurnTimer = null;
let overlayNavAnimating = false;

const elements = {
  filters: document.querySelector("#filters"),
  inventoryTitle: document.querySelector("#inventory-title"),
  viewTabs: document.querySelectorAll("[data-view]"),
  cardViewButtons: document.querySelectorAll("[data-card-view]"),
  totalItems: document.querySelector("#totalItems"),
  coinCount: document.querySelector("#coinCount"),
  banknoteCount: document.querySelector("#banknoteCount"),
  resultCount: document.querySelector("#resultCount"),
  shownCount: document.querySelector("#shownCount"),
  grid: document.querySelector("#inventoryGrid"),
  emptyState: document.querySelector("#emptyState"),
  seeMoreButton: document.querySelector("#seeMoreButton"),
  searchFilter: document.querySelector("#searchFilter"),
  typeFilter: document.querySelector("#typeFilter"),
  countryFilter: document.querySelector("#countryFilter"),
  valueFilter: document.querySelector("#valueFilter"),
  setFilter: document.querySelector("#setFilter"),
  yearFilter: document.querySelector("#yearFilter"),
  sortSelect: document.querySelector("#sortSelect"),
  sortMenu: document.querySelector("#sortMenu"),
  mobileFilterToggle: document.querySelector("#mobileFilterToggle"),
  resetFilters: document.querySelector("#resetFilters"),
  coinOverlay: document.querySelector("#coinOverlay"),
  overlayPanel: document.querySelector(".coin-overlay-panel"),
  overlayClose: document.querySelector("#overlayClose"),
  overlayDetails: document.querySelector("#overlayDetails"),
  overlayPrev: document.querySelector("#overlayPrev"),
  overlayNext: document.querySelector("#overlayNext"),
  overlayCoin: document.querySelector("#overlayCoin"),
  overlayCoinInner: document.querySelector("#overlayCoinInner")
};

function getPageConfig() {
  return {
    cardView,
    search: elements.searchFilter.value,
    type: elements.typeFilter.value,
    country: elements.countryFilter.value,
    value: elements.valueFilter.value,
    set: elements.setFilter.value,
    year: elements.yearFilter.value,
    sortKey: sortState.key,
    sortDirection: sortState.direction,
    visibleCount
  };
}

function savePageConfig() {
  try {
    const config = getPageConfig();
    history.replaceState({config,scope:data.scope},"",browseURL(scope(),itemMode?"items":"collections"));
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(config));
  } catch (error) {
    // Ignore storage errors so filtering still works in private/restricted modes.
  }
}

function restorePageConfig() {
  try {
    if (!itemMode || query.has("item")) return;
    const saved = history.state?.scope === data.scope ? history.state.config :
      (query.has("edit") && !query.has("mode") ? JSON.parse(sessionStorage.getItem(STORAGE_KEY) || "null") : null);
    if (!saved) return;


    cardView = saved.cardView === "list" ? "list" : "images";
    updateViewTabs();
    updateInventoryTitle();
    updateCardView();
    elements.searchFilter.value = saved.search || "";
    elements.typeFilter.value = data.category;
    refreshCountryOptions(saved.country || "all");
    refreshYearOptions(saved.year || "all");
    refreshValueOptions();
    elements.valueFilter.value = [...elements.valueFilter.options].some((option) => option.value === saved.value) ? saved.value : "all";
    refreshSetOptions();
    elements.setFilter.value = [...elements.setFilter.options].some((option) => option.value === saved.set) ? saved.set : "all";
    elements.yearFilter.value = [...elements.yearFilter.options].some((option) => option.value === saved.year) ? saved.year : "all";
    sortState = {
      key: ["year", "value", "country"].includes(saved.sortKey) ? saved.sortKey : "year",
      direction: saved.sortDirection === "desc" ? "desc" : "asc"
    };
    visibleCount = Math.max(PAGE_SIZE, Number(saved.visibleCount) || PAGE_SIZE);
  } catch (error) {
    sessionStorage.removeItem(STORAGE_KEY);
  }
}

function clearPageConfig() {
  try {
    sessionStorage.removeItem(STORAGE_KEY);
  } catch (error) {
    // Ignore storage errors.
  }
}
function normalize(value) {
  return String(value ?? "").trim().toLowerCase();
}

function label(value) {
  return value || "Not listed";
}

function uniqueSorted(items, key, predicate = () => true) {
  return [...new Set(items.filter(predicate).map((item) => item[key]).filter(Boolean))]
    .sort((a, b) => String(a).localeCompare(String(b), undefined, { numeric: true }));
}

function getYearParts(value) {
  return [...String(value ?? "").matchAll(/\d{4}/g)].map((match) => Number(match[0]));
}

function getSortYear(value, fallback = 0) {
  const years = getYearParts(value);
  return years.length ? years[years.length - 1] : fallback;
}


function getValueAmount(value) {
  const text = String(value ?? "").toLowerCase().replace(/,/g, "");
  const match = text.match(/\d+(?:\.\d+)?/);
  if (!match) return Number.MAX_SAFE_INTEGER;

  let amount = Number(match[0]);
  if (text.includes("cent")) amount /= 100;
  return amount;
}

function uniqueValuesByAmount(items) {
  return [...new Map(items.filter(i=>i.value).map(i=>[normalize(i.value),i.value])).values()]
    .sort((a, b) => getValueAmount(a) - getValueAmount(b)
      || String(a).localeCompare(String(b), undefined, { numeric: true }));
}

function getDecadeLabel(value) {
  const sortYear = getSortYear(value);
  if (!sortYear) return "Unknown year";
  return `${Math.floor(sortYear / 10) * 10}s`;
}

const northAmerica = {
  Anguilla:"ai", "Antigua and Barbuda":"ag", Aruba:"aw", Bahamas:"bs", "The Bahamas":"bs",
  Barbados:"bb", Belize:"bz", Bermuda:"bm", "British Virgin Islands":"vg", "Cayman Islands":"ky",
  "Costa Rica":"cr", Cuba:"cu", Curaçao:"cw", Curacao:"cw", Dominica:"dm", "Dominican Republic":"do",
  "El Salvador":"sv", Greenland:"gl", Grenada:"gd", Guadeloupe:"gp", Guatemala:"gt", Haiti:"ht",
  Honduras:"hn", Jamaica:"jm", Martinique:"mq", Mexico:"mx", Montserrat:"ms", Nicaragua:"ni",
  Panama:"pa", "Puerto Rico":"pr", "Saint Kitts and Nevis":"kn", "Saint Lucia":"lc",
  "Saint Vincent and the Grenadines":"vc", "Saint Barthélemy":"bl", "Saint Martin":"mf",
  "Sint Maarten":"sx", "Saint Pierre and Miquelon":"pm", "Trinidad and Tobago":"tt",
  "Turks and Caicos Islands":"tc", "U.S. Virgin Islands":"vi", "Caribbean Netherlands":"bq"
};
const canadianSets = {
  "Canada 125":"125th Anniversary of Confederation", "Canada 150":"Canada’s 150th Anniversary",
  "Millennium 1999":"1999 Millennium Collection", "Millennium 2000":"2000 Millennium Collection",
  "Vancouver 2010":"Vancouver 2010 Olympic and Paralympic Winter Games",
  "Canadian Flag":"Canadian Flag Anniversary"
};
const usSets = {
  "50 State Quarters":"50 State Quarters (1999–2008)",
  "DC and U.S. Territories Quarters":"DC & US Territories Quarters (2009)",
  "America the Beautiful Quarters":"America the Beautiful Quarters (2010–2021)",
  "Washington Crossing the Delaware":"Washington Crossing the Delaware (2021)",
  "American Women Quarters":"American Women Quarters (2022–2025)"
};
function denomination(item) {
  const value = formatValueLabel(item.value);
  if (item.type !== "coin" || !["Canada","United States"].includes(item.country)) return value;
  const us = item.country === "United States";
  const cents = Math.round(getValueAmount(item.value)*100);
  const year = getSortYear(item.year);
  const names = {1:"Penny",5:!us && year && year<1922?"Five Cents":"Nickel",10:"Dime",25:"Quarter",50:"Half-Dollar",
    100:us?"Dollar":year>=1987?"Loonie":year && year<=1967?"Silver Dollar":"Dollar",200:"Toonie"};
  return names[cents] ? (cents<100?cents+"¢":"$"+cents/100)+" – "+names[cents] : value;
}
function issueDate(item) {
  if (item.country!=="Canada" || item.type!=="coin") return item.year;
  if (item.catalog==="CA-25-2017-stanley-cup-standard" && item.year==="2017") return "1892–2017";
  const dates = {"Canadian Centennial":"1867–1967","Canada 125":"1867–1992",
    "Golden Jubilee":"1952–2002","Bluenose 100th Anniversary":"1921–2021"};
  const range = Object.hasOwn(dates,item.collectionSet) && dates[item.collectionSet];
  return range && range.endsWith(item.year) ? range : item.year;
}
function coinTheme(item) {
  if (item.type!=="coin" || item.coinType!=="Special") return "";
  if (item.country==="United States") return Object.hasOwn(usSets,item.collectionSet) ? "" : "Other Special Issues";
  if (item.country!=="Canada") return "";
  const key = item.collectionSet+" "+item.name;
  if (/Millennium/.test(item.collectionSet)) return item.collectionSet;
  if (/Vancouver|Lucky Loonie|Cup|Hockey|Canadiens|Maple Leafs|Summit Series/.test(key)) return "Sports & Olympic Games";
  if (/Veteran|Poppy|War|WWI|Victory|Flanders|Military|Peacekeeping|Legion|Navy|Vimy|Armistice|Soldier|Air Force|Battle|D-Day|Bravery/.test(key)) return "Remembrance & Military";
  if (/Cancer|Fox|Insulin|Equality|Vote|Volunteers/.test(key)) return "Health & Social Awareness";
  if (/Legendary Nature|Boreal Forest|Arctic Expedition|Life in the North/.test(key)) return "Nature, Wildlife & Environment";
  if (/Centennial|Acadia|Constitution|Royal Visit|Confederation|Jacques Cartier|Jubilee|Anniversary|Canada 1[25]|Mounted Police|Settlement|Canadian Flag|Founding|CN Tower/.test(key)) return "Centennial & Historical Anniversaries";
  return "Other Special Issues";
}
function subcategory(i) {
  if (i.type!=="coin" || !["Canada","United States"].includes(i.country)) return "";
  if (i.coinType==="Regular Circulation") return denomination(i);
  return coinTheme(i) || i.collectionSet;
}
function groupKeys(items) {
  return [...new Set(items.map(subcategory).filter(Boolean))];
}
function coinFlag(item, large=false) {
  const code=getCountryCode(item.country);
  if (!/^[a-z]{2}$/.test(code)) return "";
  return `<img loading="lazy" class="${large?"flag-placeholder":"country-flag"}" src="https://flagcdn.com/${code}.svg" alt="">`;
}


function getCountryCode(country) {
  if (Object.hasOwn(northAmerica,country)) return northAmerica[country];
  return {
    "Hong Kong":"hk", Cyprus:"cy", "South Korea":"kr", Austria:"at", Belgium:"be", "Cayman Islands":"ky", Chile:"cl", Ecuador:"ec",
    Finland:"fi", France:"fr", Greece:"gr", Guernsey:"gg", Guyana:"gy", Hungary:"hu",
    Iceland:"is", Ireland:"ie", Israel:"il", Jersey:"je", Lithuania:"lt", Netherlands:"nl",
    Poland:"pl", Portugal:"pt", "Saudi Arabia":"sa", Slovakia:"sk", Slovenia:"si",
    Spain:"es", "United States":"us",
    Afghanistan: "af",
    Algeria: "dz",
    Argentina: "ar",
    Armenia: "am",
    Australia: "au",
    Azerbaijan: "az",
    Bangladesh: "bd",
    Belarus: "by",
    Bolivia: "bo",
    Brazil: "br",
    Bulgaria: "bg",
    Burundi: "bi",
    Cambodia: "kh",
    Canada: "ca",
    China: "cn",
    Croatia: "hr",
    Cuba: "cu",
    "Czech Republic": "cz",
    Denmark: "dk",
    "Dominican Republic": "do",
    Drcongo: "cd",
    Egypt: "eg",
    "European Union": "eu",
    Fiji: "fj",
    Georgia: "ge",
    Germany: "de",
    Ghana: "gh",
    Guinea: "gn",
    Honduras: "hn",
    Hongkong: "hk",
    India: "in",
    Indonesia: "id",
    Iran: "ir",
    Iraq: "iq",
    Italy: "it",
    Jamaica: "jm",
    Japan: "jp",
    Kenya: "ke",
    Kuwait: "kw",
    Laos: "la",
    Lebanon: "lb",
    Liberia: "lr",
    Madagascar: "mg",
    Malawi: "mw",
    Malaysia: "my",
    Mauritania: "mr",
    Mexico: "mx",
    Mozambique: "mz",
    Myanmar: "mm",
    Nepal: "np",
    Nigeria: "ng",
    "North Korea": "kp",
    Norway: "no",
    Oman: "om",
    Pakistan: "pk",
    Peru: "pe",
    Philippines: "ph",
    Qatar: "qa",
    Romania: "ro",
    Russia: "ru",
    Saudiarabia: "sa",
    Singapore: "sg",
    Somalia: "so",
    "South Africa": "za",
    "South Korea": "kr",
    Srilanka: "lk",
    Suriname: "sr",
    Sweden: "se",
    Switzerland: "ch",
    Syria: "sy",
    Tanzania: "tz",
    Thailand: "th",
    Transnistria: "md",
    "Trinidad and Tobago": "tt",
    Tunisia: "tn",
    Turkey: "tr",
    Turkmenistan: "tm",
    Uganda: "ug",
    Ukraine: "ua",
    "United Arab Emirates": "ae",
    "United Kingdom": "gb",
    Uruguay: "uy",
    Usa: "us",
    Ussr: "ru",
    Venezuela: "ve",
    Vietnam: "vn",
    Yemen: "ye",
    Yugoslavia: "rs",
    Zaire: "cd",
    Zambia: "zm",
    Zimbabwe: "zw"
  }[country] || "";
}

function titleCaseValue(value) {
  return label(value).toLowerCase().replace(/\b\w/g, (char) => char.toUpperCase());
}

function formatNumberGroups(value) {
  return String(value ?? "").replace(/\d{4,}/g, (match) => Number(match).toLocaleString("en-US"));
}

const exactLabels = new Set(inventory.filter(i => i.type === "coin" && i.country !== "Canada").map(i => i.value));
function formatValueLabel(value) {
  if (exactLabels.has(value)) return value;
  return titleCaseValue(formatNumberGroups(value));
}

function getDisplayValue(item) {
  if (item.type==="coin") return denomination(item);
  const value = formatValueLabel(item.value);

  if (item.country === "Canada") {
    return value.replace(/Dollar\b/, "Canadian Dollar").replace(/Dollars\b/, "Canadian Dollars").replace(/Cent\b/, "Canadian Cent").replace(/Cents\b/, "Canadian Cents");
  }

  return value;
}

function getCoinMaterial(item) {
  const year = getSortYear(item.year);
  const value = normalize(item.value);

  if (item.status !== "missing" || item.material !== "Not listed") return label(item.material);
  if (value === "1 cent") {
    if (year >= 2000) return "Copper-plated steel";
    if (year >= 1997) return "Copper-plated zinc";
    if (year >= 1978) return "Copper-heavy alloy";
    return "Bronze";
  }
  if (value === "5 cents") {
    if (year <= 1921) return "Silver";
    if (year >= 2000) return "Multi-ply plated steel";
    if (year >= 1982) return "Cupro-nickel";
    if (year >= 1942 && year <= 1945) return "Wartime tombac or steel issue";
    return "Nickel";
  }
  if (value === "10 cents") {
    if (year <= 1967) return "Silver";
    if (year >= 2000) return "Nickel-plated steel";
    return "Nickel";
  }
  if (value === "25 cents") {
    if (year <= 1967) return "Silver";
    if (year >= 2000) return "Nickel-plated steel";
    return "Nickel";
  }
  if (value === "1 dollar") {
    if (year <= 1967) return "Silver";
    if (year <= 1986) return "Nickel";
    if (year >= 2012) return "Brass-plated steel";
    return "Bronze-plated nickel";
  }
  if (value === "2 dollars") {
    if (year >= 2012) return "Plated steel ring with brass-plated core";
    return "Bi-metallic nickel ring with aluminum-bronze core";
  }
  return label(item.material);
}

function getMissingCoinNotes(item) {
  const year = getSortYear(item.year);
  const value = normalize(item.value);
  const name = label(item.name);

  if (item.status !== "missing") return item.notes;
  if (isCanadianSpecialCoin(item)) return name;

  if (value === "1 cent") {
    if ([1923, 1925].includes(year)) return "Key rarity: very low mintage small cent.";
    if (year === 1936) return "Notable variant year: 1936 Dot is a major rarity.";
    if (year === 1955) return "Notable variant: No Shoulder Fold variety.";
    if (year === 2006) return "Notable variants: logo, no-logo, P, and rare non-magnetic no-logo/no-P error.";
    if (year === 1967) return "Centennial Rock Dove design.";
    if (year === 2012) return "Final production year for the Canadian penny.";
  }
  if (value === "5 cents") {
    if (year === 1921) return "Key rarity: 1921 silver 5-cent, most mintage melted.";
    if (year >= 1943 && year <= 1945) return "Victory V wartime design with Morse code rim message.";
    if (year === 1951) return "Nickel Refinery commemorative design.";
    if (year === 1953) return "Shoulder Fold and No Shoulder Fold varieties exist.";
    if (year === 1967) return "Centennial Hare design.";
  }
  if (value === "10 cents") {
    if (year === 1936) return "Key variant year: Dot or Bar dime varieties are rare.";
    if (year === 1967) return "Centennial Mackerel design.";
    if (year === 1968) return "Transition year: silver and nickel versions exist.";
    if (year === 2021) return "Bluenose 100th anniversary, including colourized version.";
  }
  if (value === "25 cents") {
    if (year === 1973) return "RCMP Centennial Mountie design.";
    if (year === 1992) return "Canada 125 provincial and territorial quarter series.";
    if (year === 1999 || year === 2000) return "Millennium quarter series year.";
    if (year >= 2007 && year <= 2010) return "Vancouver Olympics or Paralympics quarter era.";
  }
  if (value === "1 dollar") {
    if (year === 1948) return "Key rarity: 1948 silver dollar has very low mintage.";
    if (year === 1987) return "First modern Loonie year.";
    if (year === 2023) return "King Charles III transition year.";
  }
  if (value === "2 dollars") {
    if (year === 1996) return "First Toonie year; German planchet variety exists.";
    if (year === 2012) return "Security feature transition year.";
    if (year === 2017) return "Dance of the Spirits glow-in-the-dark commemorative year.";
    if (year === 2022) return "Black-ring Queen Elizabeth II memorial issue.";
  }

  return "Missing from collection.";
}

function getKeyCollectibles(item) {
  if (item.status === "missing") return item.name;
  if (item.notes) return item.notes;
  if (isCanadianSpecialCoin(item)) return item.name;
  return "None listed";
}
function getTypeName(item) {
  return item.type === "banknote" ? "Banknote" : "Coin";
}

function getItemTypeLabel(item) {
  return `${getTypeName(item)} ${esc(denomination(item))}`;
}

function clearSelect(select, firstLabel) {
  select.innerHTML = "";
  const option = document.createElement("option");
  option.value = "all";
  option.textContent = firstLabel;
  select.appendChild(option);
}

function addSelectOptions(select, values) {
  values.forEach((value) => {
    const option = document.createElement("option");
    option.value = String(value);
    option.textContent = select === elements.valueFilter ? formatValueLabel(value) : setTitle(value);
    select.appendChild(option);
  });
}

function addSetQuickOption(value, labelText) {
  const option = document.createElement("option");
  option.value = value;
  option.textContent = labelText;
  option.className = "priority-set-option";
  elements.setFilter.appendChild(option);
}

function getCountryContinent(country) {
  return {
    Afghanistan: "Asia",
    Algeria: "Africa",
    Argentina: "South America",
    Armenia: "Asia",
    Australia: "Oceania",
    Azerbaijan: "Asia",
    Bangladesh: "Asia",
    Belarus: "Europe",
    Bolivia: "South America",
    Brazil: "South America",
    Bulgaria: "Europe",
    Burundi: "Africa",
    Cambodia: "Asia",
    China: "Asia",
    Croatia: "Europe",
    Cuba: "North America",
    "Czech Republic": "Europe",
    Denmark: "Europe",
    "Dominican Republic": "North America",
    Drcongo: "Africa",
    Egypt: "Africa",
    "European Union": "Europe",
    Fiji: "Oceania",
    Georgia: "Asia",
    Germany: "Europe",
    Ghana: "Africa",
    Guinea: "Africa",
    Honduras: "North America",
    Hongkong: "Asia",
    India: "Asia",
    Indonesia: "Asia",
    Iraq: "Asia",
    Italy: "Europe",
    Jamaica: "North America",
    Japan: "Asia",
    Kenya: "Africa",
    Kuwait: "Asia",
    Laos: "Asia",
    Lebanon: "Asia",
    Liberia: "Africa",
    Madagascar: "Africa",
    Malawi: "Africa",
    Malaysia: "Asia",
    Mauritania: "Africa",
    Mexico: "North America",
    Mozambique: "Africa",
    Myanmar: "Asia",
    Nepal: "Asia",
    Nigeria: "Africa",
    "North Korea": "Asia",
    Norway: "Europe",
    Oman: "Asia",
    Pakistan: "Asia",
    Peru: "South America",
    Philippines: "Asia",
    Qatar: "Asia",
    Romania: "Europe",
    Russia: "Europe",
    Saudiarabia: "Asia",
    Singapore: "Asia",
    Somalia: "Africa",
    "South Africa": "Africa",
    "South Korea": "Asia",
    Srilanka: "Asia",
    Suriname: "South America",
    Sweden: "Europe",
    Switzerland: "Europe",
    Syria: "Asia",
    Tanzania: "Africa",
    Thailand: "Asia",
    Transnistria: "Europe",
    "Trinidad and Tobago": "North America",
    Tunisia: "Africa",
    Turkey: "Asia",
    Turkmenistan: "Asia",
    Uganda: "Africa",
    Ukraine: "Europe",
    "United Arab Emirates": "Asia",
    "United Kingdom": "Europe",
    Uruguay: "South America",
    Usa: "North America",
    Ussr: "Europe",
    Venezuela: "South America",
    Vietnam: "Asia",
    Yemen: "Asia",
    Yugoslavia: "Europe",
    Zaire: "Africa",
    Zambia: "Africa",
    Zimbabwe: "Africa"
  }[country] || "";
}

// Collection links are real URLs. The existing item filters share the same scope.
const regions = data.category==="coin" ? ["North America","South America","Europe","Asia","Africa","Oceania"] : ["Asia","Europe","Africa","North America","South America","Oceania"];
const query = new URLSearchParams(location.search);
const editing = Boolean(document.getElementById("editor"));
if (query.get("layout")==="list") cardView="list";
let itemMode = query.get("mode") === "items" || Boolean(data.added || data.replaced);
let nation = query.get("country") || "";
if (data.signedIn && query.get("geo")==="Canada" && ["missing","all"].includes(query.get("view"))) activeView = query.get("view");

function geography(item) {
  if (item.country === "Canada" || (item.type==="coin" && item.country==="United States") || (item.type === "banknote" && item.country === "Iran")) return item.country;
  return "continent:" + getCountryGroup(item);
}

function geographicOptions(items) {
  const populated = new Set(items.map(geography));
  const priority = data.category === "coin" ? ["Canada","United States"] : ["Iran","Canada"];
  const options = [...priority, ...regions.map(name => "continent:" + name), "continent:Other Countries"];
  return options.filter(key => populated.has(key) ||
    (activeView !== "missing" && data.category === "coin" && key !== "continent:Other Countries"));
}

function geoLabel(key) {
  return key.replace(/^(continent|country):/, "");
}

function scope() {
  return {geo:elements.countryFilter.value, country:nation, set:elements.setFilter.value};
}

function browseURL({geo="all", country="", set="all"} = {}, mode="collections") {
  const params = new URLSearchParams();
  if (mode === "items") params.set("mode",mode);
  if (cardView==="list") params.set("layout","list");
  if (geo==="Canada" && activeView !== "inventory") params.set("view",activeView);
  if (geo !== "all") params.set("geo",geo);
  if (country) params.set("country",country);
  if (set !== "all") params.set("set",set);
  return location.pathname + (params.size ? "?" + params : "");
}

function setTitle(set) {
  if (set === NORMAL_SET_FILTER) return "Regular Circulation";
  if (set === SPECIAL_SET_FILTER) return "Special Coins";
  if (Object.hasOwn(usSets,set)) return usSets[set];
  return Object.hasOwn(canadianSets,set) ? canadianSets[set] : set;
}

function populateScope() {
  refreshCountryOptions(query.get("geo") || "all");
  const geo = elements.countryFilter.value;
  if (!isContinentFilter(geo) || !getActiveItems().some(i => i.country === nation && geography(i) === geo)) nation = "";
  refreshValueOptions();
  refreshSetOptions();
  const set = query.get("set");
  if ([...elements.setFilter.options].some(o => o.value === set)) elements.setFilter.value = set;
}

function progressMarkup(set) {
  if (!data.progress) return "";
  if (set !== "all" && ![NORMAL_SET_FILTER,SPECIAL_SET_FILTER].includes(set) &&
      !data.progress.some(row=>row.collectionSet===set)) return "";
  const rows = data.progress.filter(row => {
    if (set === NORMAL_SET_FILTER) return !Number(row.commemorative);
    if (set === SPECIAL_SET_FILTER) return Boolean(Number(row.commemorative));
    return set === "all" || row.collectionSet === set;
  });
  const sum = key => rows.reduce((n,row) => n + Number(row[key]),0);
  const total = sum("total"), owned = sum("owned");
  if (!total) return "";
  const percentage = +(100 * owned / total).toFixed(1);
  return `<span class="progress-text"><span>${owned} of ${total} types owned · ${sum("missing")} missing</span>
    <b>${percentage}%</b></span><progress value="${owned}" max="${total}" aria-label="Canadian catalog completion"></progress>`;
}

function namedSets(items) {
  return uniqueSorted(items,"collectionSet").filter(set => !regions.some(r => set === r+" Banknotes" || set === r+" Coins"));
}

function subdivisions(items, current) {
  const {geo,country,set} = current;
  if (set===NORMAL_SET_FILTER || set===SPECIAL_SET_FILTER) {
    const groups = groupKeys(items).map(key=>({title:setTitle(key),scope:{geo,country,set:key},
      items:items.filter(i=>subcategory(i)===key)}));
    if (set===SPECIAL_SET_FILTER) groups.unshift({title:"All Special Coins",scope:current,items,leaf:true});
    return groups;
  }
  if (set !== "all") return [];
  if (geo === "all") {
    return geographicOptions(items).map(key => ({
      title:geoLabel(key), scope:{geo:key}, items:items.filter(i => geography(i) === key)
    })).filter(g => g.items.length || (activeView!=="missing" && data.category==="coin"));
  }
  if (isContinentFilter(geo) && !country) {
    const countries = uniqueSorted(items,"country");
    if (countries.length) return countries.map(name => ({
      title:name, scope:{geo,country:name}, items:items.filter(i => i.country === name)
    }));
  }
  const sets = namedSets(items);
  if (["Canada","United States"].includes(geo) && data.category === "coin") {
    sets.splice(0,sets.length,NORMAL_SET_FILTER,SPECIAL_SET_FILTER);
  }
  return sets.map(key => ({
    title:setTitle(key), scope:{geo,country,set:key}, items:items.filter(i => matchesSetFilter(i,key))
  })).filter(g => g.items.length);
}

function cover(items, title) {
  const photos = [];
  const sides = data.category === "coin" ? ["back","front"] : ["front","back"];
  // Spread the cover across denominations and designs instead of adjacent IDs.
  const candidates = items.filter(i => sides.some(s => i[s+"Image"] && !i[s+"Generated"]));
  const indexes = new Set([0, Math.floor(candidates.length / 2), candidates.length - 1]);
  for (const index of indexes) {
    const item = candidates[index];
    if (!item) continue;
    const side = sides.find(s => item[s+"Image"] && !item[s+"Generated"]);
    if (side) photos.push(item[side+"Image"]);
  }
  // Flags decorate empty albums only. Never attach sample photos to a record.
  const codes = [...new Set(items.map(i=>getCountryCode(i.country)).filter(Boolean))];
  const flags = codes.length > 3 ? [codes[0],codes[Math.floor(codes.length/2)],codes.at(-1)] : codes;
  const fallback = `<span class="album-flags">
    <span class="album-medallion">${esc(codes.length===1 ? codes[0].toUpperCase() : title.slice(0,2).toUpperCase())}</span>
    ${flags.map(code=>`<img loading="lazy" src="https://flagcdn.com/${code}.svg" alt="">`).join("")}
  </span>`;
  return `<span class="album-cover" aria-hidden="true">
    ${photos.length ? "" : fallback}

    ${photos.map(src => `<img loading="lazy" decoding="async" src="${esc(src)}" alt="">`).join("")}</span>`;
}

// Small continent silhouettes belong to the album caption, independent of cover photos.
const continentIcons = {
  "North America":"M1 5 6 3 10 4 14 2 17 5 20 4 19 8 23 8 19 11 17 15 16 13 13 14 13 17 17 20 19 20 18 22 12 19 9 15 7 9 6 6 1 8ZM21 1 29 2 26 7 23 8Z",
  "South America":"M10 1 16 2 19 5 25 7 23 12 20 14 19 17 15 19 14 23 16 25 12 24 11 18 11 13 7 9 6 5Z",
  Europe:"M3 15 8 15 7 12 11 10 14 11 17 8 14 5 15 2 20 1 23 4 27 4 29 12 25 14 21 14 22 18 18 19 15 15 13 15 16 20 14 21 11 16 9 16 7 20 3 19ZM7 11 5 9 7 5 9 10ZM10 7 14 1 15 3 13 8Z",
  Asia:"M1 10 4 4 10 3 14 1 20 3 28 3 31 5 26 8 25 12 22 15 19 14 21 19 18 17 16 13 12 19 9 13 7 14 5 17 2 13 5 11ZM17 20 22 21 27 20 30 23 22 23ZM27 10 29 8 28 13 26 14Z",
  Africa:"M8 2 15 1 17 4 22 4 24 10 28 10 23 15 22 19 17 25 14 24 12 18 13 15 10 12 5 12 3 8 5 5ZM26 17 27 19 25 23 24 21Z",
  Oceania:"M2 13 8 10 11 6 15 8 17 5 22 14 19 19 15 20 11 17 4 19ZM17 21 20 21 19 24ZM15 2 20 1 26 6 21 5ZM25 22 29 18 27 22 24 24ZM29 18 30 14 31 17Z"
};
function albumIcon({geo,country,set}) {
  if (set && set!=="all") return "";
  if (country==="Netherlands Antilles") {
    // Historical five-star flag, 1986–2010.
    const stars = [[0,0],[-8,3.31],[8,3.31],[-3.31,8],[3.31,8]].map(([x,y]) =>
      `<path fill="white" transform="translate(${x} ${y})" d="M0 -1.5 .34 -.46 1.43 -.46 .55 .18 .88 1.21 0 .57 -.88 1.21 -.55 .18 -1.43 -.46 -.34 -.46Z"/>`).join("");
    return `<svg aria-hidden="true" viewBox="-27 -14 54 36"><rect x="-27" y="-14" width="54" height="36" fill="white"/><rect x="-6" y="-14" width="12" height="36" fill="#dc171d"/><rect x="-27" y="-2" width="54" height="12" fill="#012a87"/>${stars}</svg>`;
  }
  if (country==="Eastern Caribbean") {
    return '<svg aria-hidden="true" viewBox="0 0 24 26" fill="currentColor"><path d="M1 2h6v2H1zM9 3l3 1-1 2-3-1zM14 6l2-1 1 3-2 1zM17 10l2-1 2 3-3 1zM18 14h2v3h-2zM17 18h2v3h-2zM14 22l2-1 1 3-3 1z"/></svg>';
  }
  if (!country && isContinentFilter(geo)) {
    const path = continentIcons[geoLabel(geo)];
    return path ? `<svg aria-hidden="true" viewBox="0 0 32 26" fill="currentColor"><path d="${path}"/></svg>` : "";
  }
  const code = country==="Bhutan" ? "bt" : country==="Sri Lanka" ? "lk" : "";
  return code ? `<img class="country-flag" src="https://flagcdn.com/${code}.svg" alt="">` : coinFlag({country:country || geoLabel(geo)});
}

function albumCard(group) {
  const {title,items,scope:next} = group;
  const matches = i => matchesCountrySelection(i,next.geo) && (!next.country || i.country === next.country)
    && matchesSetFilter(i,next.set || "all");
  const owned = inventory.filter(matches);
  const pictures = activeView !== "missing" && owned.some(i=>i.frontImage||i.backImage) ? owned : items;
  const leaf = group.leaf || (next.set && next.set!=="all" && !subdivisions(items,next).length);
  const href = browseURL(next,leaf ? "items" : "collections");
  const progress = next.geo === "Canada" ? progressMarkup(next.set || "all") : "";
  return `<a class="album" href="${esc(href)}">
    ${cover(pictures,title)}
    <span class="album-caption"><strong>${esc(title)}${group.aggregate ? "" : albumIcon(next)}</strong>
    <small>${items.length} ${activeView==="missing"?"missing ":activeView==="all"?"":"owned "}${items.length===1?"item":"items"}</small></span>
    ${progress ? '<span class="album-progress">'+progress+'</span>' : ""}
  </a>`;
}

function renderBrowser() {
  const current = scope();
  const {geo,country,set} = current;
  const crumbs = [["Home","/"],[data.title,browseURL()]];
  if (geo !== "all") crumbs.push([geoLabel(geo),browseURL({geo})]);
  if (country) crumbs.push([country,browseURL({geo,country})]);
  if (set !== "all") {
    const root = {geo,country};
    if (data.category==="coin" && ["Canada","United States"].includes(geo)) {
      const match = getActiveItems().find(i=>i.country===geo && matchesSetFilter(i,set));
      const parent = match?.coinType==="Special" ? SPECIAL_SET_FILTER : NORMAL_SET_FILTER;
      if (match && (set!==parent || (itemMode && set===SPECIAL_SET_FILTER))) {
        crumbs.push([setTitle(parent),browseURL({...root,set:parent})]);
      }
    }
    crumbs.push([itemMode && set===SPECIAL_SET_FILTER ? "All Special Coins" : setTitle(set),browseURL(current)]);
  } else if (itemMode) {
    crumbs.push(["All "+data.title,location.href]);
  }
  document.getElementById("crumbs").innerHTML = crumbs.map(([name,href],index) =>
    index === crumbs.length-1 ? `<span aria-current="page">${esc(name)}</span>` :
      `<a href="${esc(href)}">${esc(name)}</a>`).join('<span aria-hidden="true">›</span>');

  if (editing) document.getElementById("editor").action = browseURL(current,"items");
  const completion = document.getElementById("completion");
  if (completion) {
    const within = i => matchesCountrySelection(i,geo) && matchesSetFilter(i,set);
    document.getElementById("scopeOwned").textContent = inventory.filter(within).length;
    const missing = document.getElementById("scopeMissing");
    missing.parentElement.hidden = geo !== "Canada";
    missing.textContent = missingCoins.filter(within).length;
    completion.hidden = geo !== "Canada";
    completion.innerHTML = completion.hidden ? "" : progressMarkup(set);
  }
  const albums = document.getElementById("albums");
  const selected = Boolean(country) || (geo !== "all" && !isContinentFilter(geo));
  const listing = itemMode || (cardView==="list" && selected);
  document.getElementById("itemsView").hidden = !listing;
  albums.hidden = itemMode;
  albums.classList.toggle("country-list",cardView==="list");
  if (itemMode) return listing;
  const items = getActiveItems().filter(i => matchesCountrySelection(i,geo) && matchesSetFilter(i,set));
  const aggregate = {title:"All "+data.title,scope:current,items,leaf:true,aggregate:true};
  if (cardView==="list") {
    const links = set==="all" ? [`<a href="${esc(browseURL(current,"items"))}">${esc(aggregate.title)} (${items.length})</a>`] : [];
    if (!selected) {
      for (const name of uniqueSorted(items,"country")) {
        const region = geography(items.find(i=>i.country===name));
        const next = {geo:region,country:isContinentFilter(region)?name:""};
        links.push(`<a href="${esc(browseURL(next))}">${esc(name)} ${albumIcon({country:name})}</a>`);
      }
    }
    albums.innerHTML = links.join("");
    albums.hidden = !links.length;
  } else {
    const groups = subdivisions(items,current);
    if (set==="all") groups.unshift(aggregate);
    else if (!groups.length && items.length) groups.push({title:crumbs.at(-1)[0],items,scope:current,leaf:true});
    albums.innerHTML = groups.map(albumCard).join("") || "<p>No items in this selection.</p>";
  }
  return listing;
}

document.addEventListener("error",event => {
  if (event.target instanceof HTMLImageElement && event.target.closest(".album-cover")) event.target.remove();
},true);

function getCountryGroup(item) {
  if (item.type==="coin" && Object.hasOwn(northAmerica,item.country)) return "North America";
  if (item.type==="coin" && ["Hong Kong","South Korea","Japan","Cyprus"].includes(item.country)) return "Asia";
  if (item.region) return item.region;
  if (item.country === "Iran") return "Asia";
  if (item.country === "United States") return "North America";
  const countryContinent = getCountryContinent(item.country);
  if (countryContinent) return countryContinent;

  const match = String(item.collectionSet || "").match(/^(Europe|Asia|Africa|North America|South America|Oceania)\s+(Banknotes|Coins)$/);
  return match ? match[1] : "Other Countries";
}

function isContinentFilter(value) {
  return String(value).startsWith("continent:");
}

function matchesCountrySelection(item, selection) {
  if (selection.startsWith("country:")) return item.country===geoLabel(selection);
  return (selection === "all" || geography(item) === selection) && (!nation || item.country === nation);
}

function getActiveItems() {
  if (activeView === "missing") return missingCoins;
  if (activeView === "all") return [...inventory,...missingCoins];
  return inventory;
}

function updateInventoryTitle() {
  if (elements.inventoryTitle) {
    elements.inventoryTitle.textContent = data.title;
  }
}

function updateViewTabs() {
  const tabs = document.querySelector(".collection-tabs");
  if (tabs) tabs.hidden = elements.countryFilter.value !== "Canada";
  elements.viewTabs.forEach((tab) => {
    const isActive = tab.dataset.view === activeView;
    tab.classList.toggle("is-active", isActive);
    tab.setAttribute("aria-selected", String(isActive));
  });
}

function refreshYearOptions(preferredValue = elements.yearFilter.value) {
  const years = uniqueSorted(getActiveItems().map((item) => ({ decade: getDecadeLabel(item.year) })), "decade");

  clearSelect(elements.yearFilter, "All years");
  addSelectOptions(elements.yearFilter, years);
  elements.yearFilter.value = years.includes(preferredValue) ? preferredValue : "all";
}

function canOpenOverlay(item) {
  return Boolean(item);
}
function getItemsForSelectedType() {
  const type = elements.typeFilter.value;
  return getActiveItems().filter((item) => type === "all" || item.type === type);
}

function refreshCountryOptions(preferredValue = elements.countryFilter.value) {
  clearSelect(elements.countryFilter,"All Countries");
  for (const key of geographicOptions(getItemsForSelectedType())) {
    const option = new Option(geoLabel(key),key);
    if (!isContinentFilter(key)) option.className = "priority-country-option";
    elements.countryFilter.add(option);
  }
  if (activeView!=="missing") {
    const countries = uniqueSorted(inventory.filter(i=>isContinentFilter(geography(i))),"country");
    for (const name of countries) elements.countryFilter.add(new Option(name,"country:"+name));
  }
  elements.countryFilter.value = [...elements.countryFilter.options].some((option) => option.value === preferredValue)
    ? preferredValue
    : "all";
}
function getItemsForCountryOptions(options = {}) {
  const { ignoreValue = false } = options;
  const type = elements.typeFilter.value;
  const country = elements.countryFilter.value;
  if (!nation && (country === "all" || isContinentFilter(country))) return [];
  const value = ignoreValue ? "all" : elements.valueFilter.value;
  const decade = elements.yearFilter.value;


  return getActiveItems().filter((item) => {
    return (type === "all" || item.type === type)
      && matchesCountrySelection(item, country)
      && (value === "all" || normalize(item.value) === normalize(value))
      && (decade === "all" || getDecadeLabel(item.year) === decade);
  });
}

function refreshValueOptions() {
  const currentValue = elements.valueFilter.value;
  const items = getItemsForCountryOptions({ ignoreValue: true });
  const values = uniqueValuesByAmount(items);
  clearSelect(elements.valueFilter, "All values");
  elements.valueFilter.disabled = values.length === 0;
  addSelectOptions(elements.valueFilter, values);
  const country = elements.countryFilter.value;
  if (data.category==="coin" && ["Canada","United States"].includes(country)) {
    for (const option of [...elements.valueFilter.options].slice(1)) {
      const examples=items.filter(i=>i.value===option.value);
      const labels=[...new Set(examples.map(denomination))];
      option.textContent=labels.length ? labels.join(" / ") : denomination({country,type:"coin",value:option.value});
    }
  }

  elements.valueFilter.value = values.includes(currentValue) ? currentValue : "all";
}

function refreshSetOptions() {
  const currentSet = elements.setFilter.value;
  const optionItems = getItemsForCountryOptions();
  const sets = [...new Set([...groupKeys(optionItems), ...uniqueSorted(optionItems,"collectionSet")])];
  const quickValues = [NORMAL_SET_FILTER, SPECIAL_SET_FILTER].filter(key =>
    optionItems.some(item => item.type === "coin" && matchesSetFilter(item,key)));
  const availableValues = ["all", ...quickValues, ...sets];

  clearSelect(elements.setFilter, "All Collection Sets");
  elements.setFilter.disabled = availableValues.length === 1;
  for (const key of quickValues) addSetQuickOption(key, key === NORMAL_SET_FILTER ? "Regular Circulation" : "All Special Coins");
  addSelectOptions(elements.setFilter, sets);

  elements.setFilter.value = availableValues.includes(currentSet) ? currentSet : "all";
}

function setupFilters() {
  refreshCountryOptions();
  refreshYearOptions();
  refreshValueOptions();
  refreshSetOptions();
}



function getSortLabel(key) {
  return {
    year: "Year",
    value: "Value",
    country: "Country"
  }[key] || "Year";
}

function updateSortButtons() {
  const arrow = sortState.direction === "asc" ? "\u2193" : "\u2191";
  const activeLabel = getSortLabel(sortState.key);

  elements.sortSelect.textContent = `${activeLabel} ${arrow}`;
  elements.sortMenu.querySelectorAll("[data-sort-key]").forEach((button) => {
    const label = getSortLabel(button.dataset.sortKey);
    button.textContent = `${label} ${button.dataset.sortKey === sortState.key ? arrow : ""}`.trim();
    button.classList.toggle("is-active", button.dataset.sortKey === sortState.key);
  });
}

function getActiveFilterCount() {
  return [
    elements.searchFilter.value.trim(),

    elements.countryFilter.value !== "all",
    elements.valueFilter.value !== "all",
    elements.setFilter.value !== "all",
    elements.yearFilter.value !== "all"
  ].filter(Boolean).length;
}

function updateMobileFilterToggle() {
  const count = getActiveFilterCount();
  const suffix = count ? ` (${count})` : "";

  elements.mobileFilterToggle.textContent = `Filter${suffix}`;
}

function setMobileFiltersOpen(isOpen) {
  document.getElementById("filterPanel").hidden = !isOpen;
  elements.filters.classList.toggle("is-mobile-open", isOpen);
  elements.mobileFilterToggle.setAttribute("aria-expanded", String(isOpen));
}

function handleSortAction(key) {
  itemMode = true;
  sortState = {
    key,
    direction: sortState.key === key && sortState.direction === "asc" ? "desc" : "asc"
  };
  updateSortButtons();
  savePageConfig();
  renderInventory();
}


function updateCardView() {
  elements.grid.classList.remove("view-list", "view-images", "view-detailed");
  elements.grid.classList.add(cardView === "list" ? "view-list" : "view-images");
  elements.cardViewButtons.forEach((button) => {
    const isActive = button.dataset.cardView === cardView;
    button.classList.toggle("is-active", isActive);
    button.setAttribute("aria-pressed", String(isActive));
  });
}

function getSortValue(item, key) {
  if (key === "year") return getSortYear(item.year, Number.MAX_SAFE_INTEGER);
  if (key === "value") return item.majorValue != null ? Number(item.majorValue) : getValueAmount(item.value);
  if (key === "country") return item.country || "";
  return item.name;
}

function compareValues(a, b) {
  if (typeof a === "number" && typeof b === "number") return a - b;
  return String(a).localeCompare(String(b), undefined, { numeric: true });
}

function matchesSetFilter(item, set) {
  if (set === "all") return true;
  if (set === NORMAL_SET_FILTER) return item.coinType === "Regular Circulation";
  if (set === SPECIAL_SET_FILTER) return item.coinType === "Special";
  return item.collectionSet === set || subcategory(item) === set;
}

function getFilteredInventory() {
  const search = normalize(elements.searchFilter.value);
  const type = elements.typeFilter.value;
  const country = elements.countryFilter.value;
  const value = elements.valueFilter.value;
  const set = elements.setFilter.value;
  const decade = elements.yearFilter.value;

  return getActiveItems().filter((item) => {
    const searchableText = normalize([
      item.name,
      item.variant,
      item.mintMark,
      item.currency,
      item.region,
      item.country,
      item.year,
      item.collectionSet,
      item.coinType,
      item.value,
      item.material,
      item.condition,
      designName(item), denomination(item), issueDate(item), subcategory(item), setTitle(item.collectionSet),
      item.notes
    ].join(" "));

    return (!search || searchableText.includes(search))
      && (type === "all" || item.type === type)
      && matchesCountrySelection(item, country)
      && (value === "all" || normalize(item.value) === normalize(value))
      && matchesSetFilter(item, set)
      && (decade === "all" || getDecadeLabel(item.year) === decade);
  }).sort((a, b) => {
    const primary = compareValues(getSortValue(a, sortState.key), getSortValue(b, sortState.key));
    const ordered = sortState.direction === "asc" ? primary : -primary;

    return ordered
      || getSortYear(a.year, Number.MAX_SAFE_INTEGER) - getSortYear(b.year, Number.MAX_SAFE_INTEGER)
      || String(a.value).localeCompare(String(b.value), undefined, { numeric: true })
      || String(a.name).localeCompare(String(b.name));
  });
}

function hasAnyImage(item) {
  return hasImage(item, "front") || hasImage(item, "back");
}

function facePlaceholder(sideLabel) {
  return `<div class="image-placeholder" role="img" aria-label="${sideLabel} image unavailable"><span>${sideLabel}</span></div>`;
}

document.addEventListener("error", ({ target }) => {
  if (target instanceof HTMLImageElement && target.matches(".coin-face img[data-face]")) {
    target.outerHTML = facePlaceholder(target.dataset.face === "front" ? "Obverse" : "Reverse");
  }
}, true);

function getFaceMarkup(item, side) {
  const imageKey = side === "front" ? "frontImage" : "backImage";
  const fallbackImage = side === "front" ? item.image : "";
  const image = item[imageKey] || fallbackImage;
  const sideLabel = item.type === "coin" ? (side === "front" ? "Obverse" : "Reverse") : (side === "front" ? "Front" : "Back");

  if (image) {
    const face = item.type === "coin" ? ` data-face="${side}"` : "";
    return `<img${face} loading="lazy" decoding="async" src="${esc(image)}" alt="${sideLabel} of ${esc(label(item.name))}">`;
  }

  if (item.type==="coin" && !hasAnyImage(item)) return coinFlag(item,true) || facePlaceholder(sideLabel);
  return facePlaceholder(sideLabel);
}

function getImageMarkup(item) {
  const firstSide = item.type === "coin" && hasImage(item,"back") ? "back" : "front";
  const secondSide = firstSide === "back" ? "front" : "back";

  return `
    <button class="coin-flip" type="button" aria-pressed="false" aria-label="Flip ${esc(label(item.name))} to the other side">
      <span class="coin-flip-inner">
        <span class="coin-face coin-front">${getFaceMarkup(item, firstSide)}</span>
        <span class="coin-face coin-back">${getFaceMarkup(item, secondSide)}</span>
      </span>
    </button>
  `;
}

function getItemById(id) {
  return [...inventory, ...missingCoins].find((item) => item.id === id);
}

function hasImage(item, side) {
  return Boolean(item[side === "front" ? "frontImage" : "backImage"] || (side === "front" && item.image));
}

function getCoinFaceDescription(item, side) {
  if (item.frontDescription && side === "front") return item.frontDescription;
  if (item.backDescription && side === "back") return item.backDescription;
  if (item.country !== "Canada") return "";

  const sortYear = getSortYear(item.year);

  if (side === "front") {
    if (sortYear && sortYear < 1937) return "";
    if (sortYear && sortYear <= 1952) return "King George VI effigy";
    if (sortYear >= 2024) return "King Charles III effigy";
    if (sortYear === 2023) return "Transition monarch effigy, Queen Elizabeth II or King Charles III";
    return "Queen Elizabeth II effigy";
  }

  return item.name || "Reverse coin design";
}

function getWatchButton(item) {
  if (!canOpenOverlay(item)) return "";
  const buttonLabel = item.status === "missing" ? "Details" : item.type === "banknote" ? "See banknote" : "See coin";
  return `<button class="watch-coin-button" type="button" data-coin-id="${esc(item.id)}">${buttonLabel}</button>`;
}


function getListActionMarkup(item) {
  if (item.status === "missing") return getWatchButton(item);

  return `
    <button class="list-thumb coin-flip" type="button" aria-label="Open ${esc(label(item.name))}">
      <span class="coin-flip-inner">
        <span class="coin-face coin-front">${getFaceMarkup(item, item.type === "coin" ? "back" : "front")}</span>
        <span class="coin-face coin-back">${getFaceMarkup(item, item.type === "coin" ? "front" : "back")}</span>
      </span>
    </button>
  `;
}
function isCanadianSpecialCoin(item) {
  return item.type === "coin"
    && item.country === "Canada"
    && item.coinType === "Special";
}

const parkNames = {
  "Great Basin":"Great Basin National Park","Mount Rushmore":"Mount Rushmore National Memorial",
  Everglades:"Everglades National Park", Saratoga:"Saratoga National Historical Park",
  "Harpers Ferry":"Harpers Ferry National Historical Park","Theodore Roosevelt":"Theodore Roosevelt National Park",
  "Effigy Mounds":"Effigy Mounds National Monument","Apostle Islands":"Apostle Islands National Lakeshore",
  "Pictured Rocks":"Pictured Rocks National Lakeshore",Voyageurs:"Voyageurs National Park"
};
function designName(item) {
  if (item.country==="United States" && item.collectionSet==="America the Beautiful Quarters"
      && Object.hasOwn(parkNames,item.name)) return parkNames[item.name];
  return item.name;
}
function getCoinDisplayName(item) {
  if (item.type !== "coin") return "";
  const variant = /^(colored|uncolored|non-colored)$/i.test(item.variant) ?
    (/^colored$/i.test(item.variant)?"Colored":"Non-Colored") : "";
  return [designName(item).trim(),variant].filter(Boolean).join(" · ");
}

function isSpecialListItem(item) {
  return item.type === "coin";
}

function getListYearLabel(item) {
  const baseYear = label(issueDate(item));
  if (item.type === "banknote") {
    const languageMatch = String(item.name || "").match(/\((English|French)\)/i);
    const language = languageMatch ? ` (${languageMatch[1]})` : "";
    return `${esc(denomination(item))}${language}`;
  }
  if (!isSpecialListItem(item)) return baseYear;

  const detail = label(getCoinDisplayName(item))
    .replace(/^Canadian\s+/i, "")
    .replace(/\s+Coin$/i, "")
    .trim();

  return detail && detail !== baseYear ? `${baseYear} (${detail})` : baseYear;
}

function getListPrimaryGroup(item) {
  if (item.type === "coin") {
    return denomination(item);
  }

  if (item.type === "banknote") {
    const setLabel = getSetLabel(item);
    if (setLabel && setLabel !== "Not listed") return setLabel;
    if (item.country) return label(item.country);
    return getCountryGroup(item);
  }

  return "";
}

function renderYearListGroup(items) {
  const decadeGroups = new Map();

  items.forEach((item) => {
    const decade = getDecadeLabel(item.year);
    if (!decadeGroups.has(decade)) decadeGroups.set(decade, []);
    decadeGroups.get(decade).push(item);
  });

  return [...decadeGroups.entries()].map(([, groupItems]) => `
    <div class="year-list-group">
      ${groupItems.map((item, index) => `
        ${index ? '<span class="year-separator">-</span>' : ''}
        <button class="year-list-item" type="button" data-coin-id="${esc(item.id)}">${esc(getListYearLabel(item))}</button>
      `).join("")}
    </div>
  `).join("");
}

function renderYearList(items) {
  const countries = new Map();
  for (const item of items) {
    if (!countries.has(item.country)) countries.set(item.country, []);
    countries.get(item.country).push(item);
  }
  return [...countries].map(([country, group]) =>
    `<h2 class="list-country">${esc(country)} ${albumIcon({country})}</h2>${renderCountryItems(group)}`
  ).join("");
}

function renderCountryItems(items) {
  const primaryGroups = new Map();

  items.forEach((item) => {
    const primaryGroup = getListPrimaryGroup(item);
    if (!primaryGroups.has(primaryGroup)) primaryGroups.set(primaryGroup, []);
    primaryGroups.get(primaryGroup).push(item);
  });

  return [...primaryGroups.entries()].map(([groupName, groupItems]) => `
    <section class="year-list-section">
      ${groupName ? `<h2 class="year-list-title">${esc(groupName)}</h2>` : ""}
      ${renderYearListGroup(groupItems)}
    </section>
  `).join("");
}
function renderListHeader() {

  const columns = [
    ["year", "Year"],
    ["value", "Face value"]
  ];

  return `
    <div class="list-header" role="row">
      ${columns.map(([key, title]) => `
        <button class="list-sort ${sortState.key === key ? "is-active" : ""}" type="button" data-sort-key="${key}">
          ${title}${sortState.key === key ? (sortState.direction === "asc" ? " \u2193" : " \u2191") : ""}
        </button>
      `).join("")}
      <span>Type</span>
      <span></span>
    </div>
  `;
}

function renderCard(item) {
  const coinDisplayName = item.type === "coin" ? getCoinDisplayName(item) : item.name;
  const owned = item.status === "owned";
  return `
    <article class="inventory-card ${item.type} ${item.status === "missing" ? "missing" : ""}" data-coin-id="${esc(item.id)}">
      ${data.signedIn ? `<span role="img" aria-label="${owned ? 'Owned' : 'Missing'}" class="ownership ${owned ? 'owned' : 'absent'}">${owned ? '✓' : '✕'}</span>` : ""}
      <div class="list-row">
        <span class="list-year">${esc(label(issueDate(item)))}</span>
        <span class="list-value">${esc(denomination(item))}</span>
        <span class="list-type">${getTypeName(item)}</span>
        <span class="list-action">${getListActionMarkup(item)}</span>
      </div>
      <div class="item-image">
        ${getImageMarkup(item)}
      </div>
      <div class="item-quick">
        <div class="card-description">
          <span class="item-value">${esc(denomination(item))}</span>
          ${coinDisplayName && coinDisplayName!==item.country ? `<span class="item-name">${esc(coinDisplayName)}</span>` : ""}
          <span class="item-country">${esc(item.country)} ${albumIcon({country:item.country})}</span>
        </div>
        <div class="card-year">
          <span class="item-year">${esc(label(issueDate(item)))}</span>
          <button type="button" class="card-info">Info</button>
        </div>
      </div>
      ${item.editable ? '<button type="button" class="collection-tab card-edit">Edit</button>' : ""}
    </article>
  `;
}

function getSetLabel(item) {
  return label(String(item.collectionSet || "").replace(/\s+Banknotes?$/i, "").trim());
}

function getOverlayFavoriteAction(item) {
  if (!data.signedIn || !item || item.type === "coin" || item.status === "missing") return "";
  const labelText = favorites.has(item.id) ? "Remove from favorite" : "Add to favorite";
  return `<button class="reset-button favorite-overlay-button" type="button" data-favorite-item="${esc(item.id)}">${labelText}</button>`;
}

function renderOverlayDetails(item) {
  const coinDisplayName = designName(item);
  const countryCode = getCountryCode(item.country);
  const flag = countryCode ? `<img class="country-flag" src="https://flagcdn.com/${countryCode}.svg" alt="${esc(label(item.country))} flag">` : "";

  elements.overlayDetails.innerHTML = `
    <header class="overlay-country">
      ${flag}
      <span>${esc(label(item.country))}</span>
    </header>
    <dl>
      <div><dt>Value</dt><dd>${esc(getDisplayValue(item))}</dd></div>
      <div><dt>Name</dt><dd>${esc(coinDisplayName || item.name)}</dd></div>
      <div><dt>Year</dt><dd>${esc(label(issueDate(item)))}</dd></div>
      <div><dt>Type</dt><dd>${esc(item.coinType === "Regular Circulation" ? "Regular Circulation" : item.coinType === "Special" ? "All Special" : getTypeName(item))}</dd></div>
      <div><dt>Set</dt><dd>${esc(setTitle(getSetLabel(item)))}</dd></div>
      <div><dt>Material</dt><dd>${esc(getCoinMaterial(item))}</dd></div>
      <div><dt>Condition</dt><dd>${esc(label(item.condition))}</dd></div>
      <div><dt>Key Collectibles</dt><dd>${esc(getKeyCollectibles(item))}</dd></div>
      ${item.currency ? '<div><dt>Currency</dt><dd>'+esc(item.currency)+'</dd></div>' : ''}
      ${item.majorValue != null ? '<div><dt>Major units</dt><dd>'+esc(item.majorValue)+'</dd></div>' : ''}
      ${item.mintMark ? '<div><dt>Mint mark</dt><dd>'+esc(item.mintMark)+'</dd></div>' : ''}
      ${item.variant ? '<div><dt>Variant</dt><dd>'+esc(item.variant)+'</dd></div>' : ''}
      ${item.quantity ? '<div><dt>Quantity</dt><dd>'+item.quantity+'</dd></div>' : ''}
      ${item.frontGenerated || item.backGenerated ? '<div><dt>Generated image</dt><dd>'+[item.frontGenerated && 'Front',item.backGenerated && 'Back'].filter(Boolean).join(', ')+'</dd></div>' : ''}
    </dl>
    <div class="overlay-favorite-action">${getOverlayFavoriteAction(item)}${item.editable ? '<button class="reset-button" id="edit">Edit</button>' : ""}</div>
  `;
}
function renderOverlayBanknoteFace(item, side) {
  elements.overlayCoinInner.innerHTML = `<span class="coin-face coin-front">${getFaceMarkup(item, side)}</span>`;
}

function renderOverlayCoinFace(item, side) {
  elements.overlayCoinInner.innerHTML = `<span class="coin-face coin-front">${getFaceMarkup(item, side)}</span>`;
}

function getFaceImageSource(item, side) {
  const imageKey = side === "front" ? "frontImage" : "backImage";
  return item[imageKey] || (side === "front" ? item.image : "");
}

function preloadOverlayImages(item) {
  [getFaceImageSource(item, "front"), getFaceImageSource(item, "back")]
    .filter(Boolean)
    .forEach((src) => {
      const image = new Image();
      image.src = src;
      if (typeof image.decode === "function") {
        image.decode().catch(() => {});
      }
    });
}

function getOverlaySource() {
  if (overlayItem && Array.isArray(window.supabaseOverlayItems) && window.supabaseOverlayItems.some((item) => item.id === overlayItem.id)) {
    return window.supabaseOverlayItems;
  }

  return currentFilteredInventory.length ? currentFilteredInventory : getFilteredInventory();
}

function getOverlayIndex() {
  return getOverlaySource().findIndex((item) => item.id === overlayItem?.id);
}

function updateOverlayNavigation() {
  const source = getOverlaySource();
  const index = getOverlayIndex();
  const prevDisabled = index <= 0;
  const nextDisabled = index < 0 || index >= source.length - 1;

  elements.overlayPrev.disabled = prevDisabled;
  elements.overlayNext.disabled = nextDisabled;
  elements.overlayPrev.setAttribute("aria-disabled", String(prevDisabled));
  elements.overlayNext.setAttribute("aria-disabled", String(nextDisabled));
}

function clearOverlayMotionClasses() {
  elements.overlayCoin.classList.remove(
    "is-flipped",
    "is-twisting-out",
    "is-twisting-in",
    "is-nav-out-left",
    "is-nav-in-left",
    "is-nav-out-right",
    "is-nav-in-right"
  );
}

function setOverlayItem(item) {
  overlayItem = item;
  overlaySide = "front";
  window.clearTimeout(overlayTurnTimer);
  preloadOverlayImages(item);
  renderOverlayDetails(item);
  elements.overlayCoin.classList.toggle("banknote", item.type === "banknote");
  elements.overlayPanel.classList.toggle("banknote", item.type === "banknote");

  if (item.type === "banknote") {
    renderOverlayBanknoteFace(item, "front");
  } else {
    renderOverlayCoinFace(item, "front");
  }

  updateOverlayNavigation();
}

function animateOverlayToItem(nextItem, direction) {
  if (overlayNavAnimating || !nextItem) return;

  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    clearOverlayMotionClasses();
    setOverlayItem(nextItem);
    return;
  }

  overlayNavAnimating = true;
  elements.overlayPrev.disabled = true;
  elements.overlayNext.disabled = true;
  clearOverlayMotionClasses();

  const outClass = direction === "left" ? "is-nav-out-left" : "is-nav-out-right";
  const inClass = direction === "left" ? "is-nav-in-left" : "is-nav-in-right";

  requestAnimationFrame(() => {
    elements.overlayCoin.classList.add(outClass);
  });

  elements.overlayCoin.addEventListener("animationend", function handleOut(event) {
    if (event.target !== elements.overlayCoinInner || !elements.overlayCoin.classList.contains(outClass)) return;

    elements.overlayCoin.removeEventListener("animationend", handleOut);
    elements.overlayCoin.classList.remove(outClass);
    setOverlayItem(nextItem);

    requestAnimationFrame(() => {
      elements.overlayCoin.classList.add(inClass);
      elements.overlayCoin.addEventListener("animationend", function handleIn(innerEvent) {
        if (innerEvent.target !== elements.overlayCoinInner || !elements.overlayCoin.classList.contains(inClass)) return;

        elements.overlayCoin.removeEventListener("animationend", handleIn);
        elements.overlayCoin.classList.remove(inClass);
        overlayNavAnimating = false;
        updateOverlayNavigation();
      });
    });
  });
}

function openOverlayByOffset(offset) {
  const source = getOverlaySource();
  const index = getOverlayIndex();
  const nextItem = source[index + offset];

  animateOverlayToItem(nextItem, offset < 0 ? "left" : "right");
}

function openCoinOverlay(item) {
  if (!item) return;

  overlayNavAnimating = false;
  clearOverlayMotionClasses();
  setOverlayItem(item);
  elements.coinOverlay.hidden = false;
  document.body.classList.add("overlay-open");
}

function closeCoinOverlay() {
  overlayItem = null;
  overlaySide = "front";
  window.clearTimeout(overlayTurnTimer);
  overlayNavAnimating = false;
  clearOverlayMotionClasses();
  elements.overlayCoin.classList.remove("banknote");
  elements.overlayPanel.classList.remove("banknote");
  elements.coinOverlay.hidden = true;
  document.body.classList.remove("overlay-open");
}

function renderInventory(resetVisible = true) {
  updateViewTabs();
  updateCardView();
  updateMobileFilterToggle();
  syncFilters();
  if (!renderBrowser()) {
    elements.grid.replaceChildren();
    return;
  }
  if (resetVisible) {
    visibleCount = PAGE_SIZE;
  }

  currentFilteredInventory = getFilteredInventory();

  const visibleItems = cardView === "list" ? currentFilteredInventory : currentFilteredInventory.slice(0, visibleCount);
  const renderedItems = cardView === "list" ? renderYearList(visibleItems) : visibleItems.map(renderCard).join("");

  const hasMoreItems = cardView !== "list" && visibleCount < currentFilteredInventory.length;
  if (!hasMoreItems) {
    visibleCount = currentFilteredInventory.length;
  }

  elements.resultCount.textContent = currentFilteredInventory.length;
  elements.shownCount.textContent = visibleItems.length;
  elements.grid.innerHTML = renderedItems;
  elements.emptyState.hidden = currentFilteredInventory.length > 0;
  elements.seeMoreButton.hidden = !hasMoreItems;
  elements.seeMoreButton.setAttribute("aria-hidden", String(!hasMoreItems));
}

function resetAllFilters() {
  activeView = "inventory";
  nation = "";
  elements.valueFilter.value = "all";
  elements.searchFilter.value = "";
  elements.typeFilter.value = data.category;
  refreshCountryOptions("all");
  refreshYearOptions("all");
  elements.countryFilter.value = "all";
  elements.setFilter.value = "all";
  elements.yearFilter.value = "all";
  visibleCount = PAGE_SIZE;
  sortState = { key: "year", direction: "asc" };
  clearPageConfig();
  history.replaceState(null,"",browseURL({},itemMode?"items":"collections"));
  updateSortButtons();
  refreshValueOptions();
  refreshSetOptions();
  updateCardView();
  renderInventory();
}

function handleFilterChange(event) {
  itemMode = true;
  if (event.target === elements.countryFilter) {
    nation = "";
    elements.valueFilter.value = elements.setFilter.value = "all";
    if (elements.countryFilter.value !== "Canada" && activeView !== "inventory") {
      activeView = "inventory";
      refreshYearOptions();
    }
  }
  if (event.target === elements.typeFilter) {
    refreshCountryOptions();
  }

  if (event.target === elements.typeFilter) {
    refreshYearOptions();
  }

  if (event.target === elements.typeFilter || event.target === elements.countryFilter || event.target === elements.valueFilter || event.target === elements.yearFilter) {
    if (event.target !== elements.valueFilter) refreshValueOptions();
    refreshSetOptions();
  }

  visibleCount = PAGE_SIZE;
  updateSortButtons();
  savePageConfig();
  renderInventory();
}

[
  elements.searchFilter,
  elements.typeFilter,
  elements.countryFilter,
  elements.valueFilter,
  elements.setFilter,
  elements.yearFilter
].forEach((control) => {
  control.addEventListener("input", handleFilterChange);
});



elements.viewTabs.forEach((tab) => {
  tab.addEventListener("click", () => {
    const nextView = tab.dataset.view;
    if (!data.signedIn || scope().geo!=="Canada" || nextView === activeView) return;

    const previous = scope();
    activeView = nextView;
    itemMode = true;
    elements.searchFilter.value = "";
    elements.valueFilter.value = "all";
    visibleCount = PAGE_SIZE;
    refreshCountryOptions(previous.geo);
    refreshYearOptions("all");
    refreshValueOptions();
    refreshSetOptions();
    if ([...elements.setFilter.options].some(o => o.value === previous.set)) elements.setFilter.value = previous.set;
    updateSortButtons();

    updateCardView();
    savePageConfig();
    renderInventory();
  });
});


elements.cardViewButtons.forEach((button) => {
  button.addEventListener("click", () => {
    cardView = button.dataset.cardView === "list" ? "list" : "images";
    updateCardView();
    savePageConfig();
    renderInventory(false);
  });
});
// Keep the selects as the source of valid options when other filters change.
const filterFields = [...document.querySelectorAll("#filterPanel select")].map(select => {
  const field = select.parentElement;
  const label = field.firstChild.textContent.trim();
  const trigger = document.createElement("button");
  trigger.type = "button";
  trigger.className = "sort-select";
  trigger.setAttribute("aria-expanded","false");
  const menu = document.createElement("div");
  menu.className = "sort-menu";
  menu.id = select.id+"Options";
  menu.hidden = true;
  trigger.setAttribute("aria-controls", menu.id);
  select.hidden = true;
  field.append(trigger,menu);
  trigger.addEventListener("click", () => {
    const opening = menu.hidden;
    closeFilters();
    if (!opening) return;
    menu.replaceChildren(...Array.from(select.options, option => {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = option.text;
      button.classList.toggle("is-active", select===elements.countryFilter && nation ? option.value==="country:"+nation : option.selected);
      button.addEventListener("click", () => {
        closeFilters();
        trigger.focus();
        if (option.selected && !(select===elements.countryFilter && nation)) return;
        select.value = option.value;
        select.dispatchEvent(new Event("input",{bubbles:true}));
        select.dispatchEvent(new Event("change",{bubbles:true}));
      });
      return button;
    }));
    menu.hidden = false;
    trigger.setAttribute("aria-expanded","true");
  });
  return {trigger,select,menu,label};
});
function syncFilters() {
  for (const {trigger,select,label} of filterFields) {
    trigger.disabled = select.disabled;
    trigger.textContent = select===elements.countryFilter && nation ? nation : select.selectedOptions[0]?.text || label;
    trigger.setAttribute("aria-label",label+": "+trigger.textContent);
  }
}
function closeFilters() {
  for (const {trigger,menu} of filterFields) {
    trigger.setAttribute("aria-expanded","false");
    menu.hidden = true;
  }
}
elements.filters.addEventListener("submit",event=>event.preventDefault());
document.addEventListener("keydown",event=>{
  if (event.key !== "Escape") return;
  elements.filters.querySelector('[aria-expanded="true"].sort-select')?.focus();
  closeFilters();
  elements.sortMenu.hidden = true;
  elements.sortSelect.setAttribute("aria-expanded","false");
});

elements.sortSelect.addEventListener("click", () => {
  const isOpen = elements.sortSelect.getAttribute("aria-expanded") === "true";
  elements.sortSelect.setAttribute("aria-expanded", String(!isOpen));
  elements.sortMenu.hidden = isOpen;
});

elements.sortMenu.addEventListener("click", (event) => {
  const button = event.target.closest("[data-sort-key]");
  if (!button) return;

  handleSortAction(button.dataset.sortKey);
  elements.sortMenu.hidden = true;
  elements.sortSelect.setAttribute("aria-expanded", "false");
});

document.addEventListener("click", (event) => {
  if (!event.target.closest(".filter-field")) closeFilters();
  if (event.target.closest(".sort-label")) return;

  elements.sortMenu.hidden = true;
  elements.sortSelect.setAttribute("aria-expanded", "false");
});
elements.resetFilters.addEventListener("click", resetAllFilters);
elements.mobileFilterToggle.addEventListener("click", () => {
  setMobileFiltersOpen(!elements.filters.classList.contains("is-mobile-open"));
});
elements.seeMoreButton.addEventListener("click", () => {
  if (visibleCount >= currentFilteredInventory.length) {
    elements.seeMoreButton.hidden = true;
    elements.seeMoreButton.setAttribute("aria-hidden", "true");
    return;
  }

  visibleCount = Math.min(visibleCount + PAGE_SIZE, currentFilteredInventory.length);
  savePageConfig();
  renderInventory(false);
});

elements.overlayCoin.addEventListener("click", () => {
  if (!overlayItem) return;

  if (overlayItem.type !== "banknote") {
    if (elements.overlayCoin.classList.contains("is-twisting-out") || elements.overlayCoin.classList.contains("is-twisting-in")) return;

    const nextSide = overlaySide === "front" ? "back" : "front";

    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      overlaySide = nextSide;
      renderOverlayCoinFace(overlayItem, overlaySide);
      return;
    }

    window.clearTimeout(overlayTurnTimer);
    elements.overlayCoin.classList.add("is-twisting-out");

    elements.overlayCoin.addEventListener("animationend", function handleCoinTwistOut(event) {
      if (event.target !== elements.overlayCoinInner || !elements.overlayCoin.classList.contains("is-twisting-out")) return;

      elements.overlayCoin.removeEventListener("animationend", handleCoinTwistOut);
      overlaySide = nextSide;
      renderOverlayCoinFace(overlayItem, overlaySide);
      elements.overlayCoin.classList.remove("is-twisting-out");

      requestAnimationFrame(() => {
        elements.overlayCoin.classList.add("is-twisting-in");
        elements.overlayCoin.addEventListener("animationend", function handleCoinTwistIn(innerEvent) {
          if (innerEvent.target !== elements.overlayCoinInner || !elements.overlayCoin.classList.contains("is-twisting-in")) return;

          elements.overlayCoin.removeEventListener("animationend", handleCoinTwistIn);
          elements.overlayCoin.classList.remove("is-twisting-in");
        });
      });
    });
    return;
  }

  if (elements.overlayCoin.classList.contains("is-twisting-out") || elements.overlayCoin.classList.contains("is-twisting-in")) return;

  const nextSide = overlaySide === "front" ? "back" : "front";

  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    overlaySide = nextSide;
    renderOverlayBanknoteFace(overlayItem, overlaySide);
    return;
  }

  window.clearTimeout(overlayTurnTimer);
  elements.overlayCoin.classList.add("is-twisting-out");

  elements.overlayCoin.addEventListener("animationend", function handleTwistOut(event) {
    if (event.target !== elements.overlayCoinInner || !elements.overlayCoin.classList.contains("is-twisting-out")) return;

    elements.overlayCoin.removeEventListener("animationend", handleTwistOut);
    overlaySide = nextSide;
    renderOverlayBanknoteFace(overlayItem, overlaySide);
    elements.overlayCoin.classList.remove("is-twisting-out");

    requestAnimationFrame(() => {
      elements.overlayCoin.classList.add("is-twisting-in");
      elements.overlayCoin.addEventListener("animationend", function handleTwistIn(innerEvent) {
        if (innerEvent.target !== elements.overlayCoinInner || !elements.overlayCoin.classList.contains("is-twisting-in")) return;

        elements.overlayCoin.removeEventListener("animationend", handleTwistIn);
        elements.overlayCoin.classList.remove("is-twisting-in");
      });
    });
  });
});

elements.overlayPrev.addEventListener("click", () => openOverlayByOffset(-1));
elements.overlayNext.addEventListener("click", () => openOverlayByOffset(1));

elements.overlayDetails.addEventListener("click", (event) => {
  const button = event.target.closest("[data-favorite-item]");
  if (!button) return;
  window.dispatchEvent(new CustomEvent("inventory:favorite-toggle", {
    detail: { id: button.dataset.favoriteItem }
  }));
});

elements.overlayClose.addEventListener("click", closeCoinOverlay);
elements.coinOverlay.addEventListener("click", (event) => {
  if (event.target === elements.coinOverlay) {
    closeCoinOverlay();
  }
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && !elements.coinOverlay.hidden) {
    closeCoinOverlay();
  }
});

elements.grid.addEventListener("click", (event) => {
  const sortButton = event.target.closest(".list-sort");
  if (sortButton) {
    const nextKey = sortButton.dataset.sortKey;
    sortState = {
      key: nextKey,
      direction: sortState.key === nextKey && sortState.direction === "asc" ? "desc" : "asc"
    };
    updateSortButtons();
    renderInventory();
    return;
  }

  const yearButton = event.target.closest(".year-list-item");
  if (yearButton) {
    const item = getItemById(yearButton.dataset.coinId);
    if (canOpenOverlay(item)) openCoinOverlay(item);
    return;
  }

  const flip = event.target.closest(".coin-flip");
  if (flip) {
    // A click may arrive while the desktop hover transition is still turning.
    const transform = getComputedStyle(flip.querySelector(".coin-flip-inner")).transform;
    const showingBack = flip.classList.contains("manual")
      ? flip.classList.contains("is-flipped")
      : transform !== "none" && new DOMMatrixReadOnly(transform).m11 < 0;
    const flipped = !showingBack;
    flip.classList.add("manual");
    flip.classList.toggle("is-flipped", flipped);
    flip.setAttribute("aria-pressed", String(flipped));
    return;
  }
  if (event.target.closest(".card-info")) {
    const item = getItemById(event.target.closest(".inventory-card").dataset.coinId);
    if (canOpenOverlay(item)) openCoinOverlay(item);
    return;
  }

  const watchButton = event.target.closest(".watch-coin-button");
  if (watchButton) {
    const item = getItemById(watchButton.dataset.coinId);
    if (canOpenOverlay(item)) openCoinOverlay(item);
    return;
  }


});

function refreshInventoryControls() {
  refreshCountryOptions(elements.countryFilter.value);
  refreshYearOptions(elements.yearFilter.value);
  refreshValueOptions();
  refreshSetOptions();

  updateSortButtons();
  updateCardView();
}

function setInventorySource(items) {
  inventory = Array.isArray(items) ? items : [];
  visibleCount = PAGE_SIZE;
  refreshInventoryControls();
  renderInventory(false);
}

window.currencyCollectionApp = {
  setInventorySource,
  getInventoryItems: () => inventory,
  renderInventory,
  refreshFilters: refreshInventoryControls
};
setupFilters();
populateScope();
restorePageConfig();
if (data.added || (data.replaced && !getFilteredInventory().some(i => i.id === data.replaced))) {
  resetAllFilters();
  savePageConfig();
}
refreshCountryOptions(elements.countryFilter.value);
refreshYearOptions(elements.yearFilter.value);
refreshValueOptions();
refreshSetOptions();

updateSortButtons();
if (data.replaced) {
  cardView = "images";
  visibleCount = Math.max(visibleCount, getFilteredInventory().findIndex(i => i.id === data.replaced) + 1);
}
updateCardView();
renderInventory(false);
if (itemMode && query.has("item")) {
  const target = currentFilteredInventory.find(i => i.id === query.get("item"));
  if (target) {
    visibleCount = Math.max(visibleCount,currentFilteredInventory.indexOf(target)+1);
    renderInventory(false);
    openCoinOverlay(target);
    history.replaceState(null,"",browseURL(scope(),"items"));
  }
}
if (data.replaced) {
  elements.grid.querySelector('[data-coin-id="' + CSS.escape(data.replaced) + '"]')?.scrollIntoView({block:'center'});
}













window.addEventListener('inventory:favorite-toggle', async ({detail:{id}}) => {
  const on = !favorites.has(id);
  const button = elements.overlayDetails.querySelector('[data-favorite-item]');
  if (button) button.disabled = true;
  try {
    const response = await fetch(location.pathname, {method:'POST',
      body:new URLSearchParams({action:'favorite',id,csrf:data.csrf,on:on?'1':'0'})});
    if (response.status === 401) return location.reload();
    if (response.status !== 204) throw Error();
    if (on) favorites.add(id); else favorites.delete(id);
    if (overlayItem) renderOverlayDetails(overlayItem);
  } catch { alert('Unable to save favorite. Reload and try again.'); }
  finally { if (button) button.disabled = false; }
});
const editor = document.getElementById('editor');
if (editor) {
  const field = key => editor.elements.namedItem(key);
  function coinOptions() {
    if (!data.catalog) return;
    const year = field('year').value.trim();
    const value = field('value').value.trim().toLowerCase();
    const rows = data.catalog.filter(r => !year || r.year === year);
    const choices = rows.filter(r => !value || r.value.toLowerCase() === value);
    const options = (id, values) => document.getElementById(id).replaceChildren(
      ...[...new Set(values)].map(v => new Option(v, v)));
    options('coinYears',data.catalog.map(r=>r.year).sort().reverse());
    options('coinValues',[...rows.map(r=>r.value),'1 cent','5 cents','10 cents','25 cents','50 cents','1 dollar','2 dollars'].sort((a,b)=>getValueAmount(a)-getValueAmount(b)));
    options('coinNames',(choices.length?choices:data.catalog).map(r=>r.name).sort());
    if (!field('id').value && field('country').value==='Canada') {
      const match=choices.filter(r=>r.name.toLowerCase()===field('name').value.trim().toLowerCase());
      field('catalog').value = year && value && match.length===1 ? match[0].catalog : 'new';
      if(match.length===1){
        field('set').value=match[0].collectionSet;
        field('coinType').value=match[0].coinType;
      }
    }
  }
  if(data.catalog) for(const key of ['year','value','name'])field(key).addEventListener('input',coinOptions);
  function editItem(item) {
    closeCoinOverlay();
    editor.reset();
    const missing=item?.status==='missing';
    field('recordType').value=missing?'missing':'inventory';
    for(const key of ['country','quantity','condition','notes','catalog','value']){
      const control=field(key);
      control.disabled=missing && key!=='catalog';
      control.closest('label').hidden=missing && key!=='value';
    }
    document.getElementById('editorHeading').textContent = missing ? 'Edit missing item · stays in Missing' : item ? 'Edit item' : 'Add item';
    for (const k of ['id','name','country','year','value','currency','quantity','material','condition','notes','catalog'])
      field(k).value = item?.[k] ?? (k==='quantity'?1:'');
    field('set').value = item?.collectionSet || '';
    if(data.catalog){
      field('coinType').value=item?.coinType || 'Regular Circulation';
      field('region').value=item?.region || '';
      document.getElementById("regionField").hidden=!item || item.country==="Canada";
    }
    if(data.catalog&&!item){
      field('country').value='Canada';
      field('currency').value='CAD';
      document.getElementById('editorHeading').textContent='Add coin';
    }
    coinOptions();
    imageFields.load(item);
    editor.querySelector('[value=save]').textContent = item ? 'Save Changes' : 'Add to Inventory';
    editor.querySelector('[value=delete]').hidden = !item || missing;
    editor.hidden = false;
    editor.scrollIntoView({block:'start'});
    field(data.catalog?'year':'name').focus({preventScroll:true});
  }
  elements.grid.addEventListener('click', e => {
    if (e.target.matches('.card-edit')) editItem(getItemById(e.target.closest('article').dataset.coinId));
  });
  document.getElementById('add').onclick=()=>editItem(null);
  document.getElementById('cancel').onclick=()=>{imageFields.load(null);editor.reset();editor.hidden=true};
  elements.overlayDetails.addEventListener('click', e=>{if(e.target.id==='edit')editItem(overlayItem)});
  if(data.catalog)field('country').addEventListener("input",()=>{
    document.getElementById("regionField").hidden=field("country").value==="Canada";
  });
  field('catalog').onchange=()=>{
    if(data.catalog)document.getElementById("regionField").hidden=field("catalog").value!=="";
    const selected = (data.catalog || [...missingCoins,...inventory]).find(i=>i.catalog===field('catalog').value);
    if (!selected) {
      const canadian=field('catalog').value==='new';
      field('country').value=canadian?'Canada':'';
      field('currency').value=canadian?'CAD':'';
      return;
    }
    for (const k of ['country','year','name','currency','material','value']) field(k).value=selected[k]||'';
    field('set').value=selected.collectionSet;
    if(data.catalog)field('coinType').value=selected.coinType;
  };
  editor.onsubmit=e=>{
    if(e.submitter?.value==='delete'){
      const message = data.admin ? 'Move to deleted items?' : 'Request deletion for administrator approval?';
      if(!confirm(message+' This hides the item from public view.'))e.preventDefault();
    }else if(!imageFields.ready())e.preventDefault();
  };
}
