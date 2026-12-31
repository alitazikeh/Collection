<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title><?=$titles[$path]?> · My Collections</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Instrument+Serif:ital@0;1&family=Manrope:wght@400;600;700;800&display=swap" rel="stylesheet">
  <link rel="stylesheet" href="/styles.css"><link rel="stylesheet" href="/site.css">
<script defer src="/back.js"></script>
</head>
<body>
  <main>
    <section class="inventory" id="inventory" aria-labelledby="inventory-title">
      <header class="bar collection-header">
        <div class="brand-block"><a class="brand" href="/">My Collection</a><a class="back-link" href="/"><span aria-hidden="true">←</span> Back</a></div>
        <nav class="actions" aria-label="Account"><?=$account?></nav>
      </header>
      <nav id="crumbs" aria-label="Breadcrumb"></nav>
      <div class="page-title">
        <div>
          <h1 id="inventory-title"><?=$titles[$path]?></h1>
        </div>
        <div class="title-side">
          <?php if($editing): ?><button class="collection-tab is-active" id="add"><?=$cat==='coin'?'Add coin':'Add item'?></button><?php endif ?>
          <?php if($user): ?><div class="summary-strip" aria-label="Collection summary">
            <span><strong id="scopeOwned"><?=count($items)?></strong> owned</span>
            <span><strong id="scopeMissing"><?=count($missing)?></strong> missing</span></div><?php endif ?>
        </div>
      </div>

      <?php if($user): ?><div hidden class="collection-tabs" role="tablist" aria-label="Collection view">
        <button class="collection-tab" role="tab" type="button" data-view="all" aria-selected="false">All Items</button>
        <button class="collection-tab is-active" role="tab" type="button" data-view="inventory" aria-selected="true">Inventory</button>
        <button class="collection-tab" role="tab" type="button" data-view="missing" aria-selected="false">Missing</button>
      </div><?php endif ?>

      <?php if($user): ?><section id="completion" aria-label="Canadian collection progress" hidden></section><?php endif ?>

      <?php if($editing): ?>
      <form class="inventory-editor edit" action="<?=$path?>" id="editor" method="post" enctype="multipart/form-data" hidden>
        <?=$token?><input type="hidden" name="id"><input type="hidden" name="recordType" value="inventory">
        <h2 id="editorHeading" class="wide">Add item</h2>
        <?php if($cat==='coin'): ?>
        <label>Year<input name="year" list="coinYears" placeholder="Select or enter year" required></label>
        <label>Denomination<input name="value" list="coinValues" placeholder="Select or enter value" required></label>
        <label>Coin name<input name="name" list="coinNames" placeholder="Select or enter name" required></label>
        <label>Coin type<select name="coinType"><option value="Regular Circulation">Regular Circulation</option><option value="Special">All Special</option></select></label>
        <label id="regionField" hidden>Region<select name="region"><option value="">Automatic</option>
        <?php foreach(['Asia','Europe','Africa','North America','South America','Oceania'] as $region): ?>
        <option><?=h($region)?></option>
        <?php endforeach ?></select></label>
        <datalist id="coinYears"></datalist><datalist id="coinValues"></datalist><datalist id="coinNames"></datalist>
        <?php endif ?>
        <label class="wide">Canadian catalog entry<select name="catalog">
        <?php if($cat==='coin'): ?><option value="new">New Canadian coin</option><?php endif ?>
        <option value="">Foreign item</option>
        <?php foreach($catalog as $row): ?>
          <option value="<?=h($row['catalog_id'])?>"><?=h(implode(' · ',array_filter([$row['year_label'],$row['display_value']??$row['denomination_cents'].'¢',$row['name'],$row['variant'],$row['language_label']])))?></option>
        <?php endforeach ?></select></label>
        <?php foreach(array_merge($cat==='coin'?[]:['name','year','value'],['country','currency','set','quantity','material','condition']) as $key): ?>
        <label><?=$key==='set'?'Collection set':ucfirst($key)?><input name="<?=$key?>" <?=in_array($key,['name','country','year','value','quantity'])?'required':''?> <?=$key==='quantity'?'type="number" min="1" value="1"':'type="text"'?>></label>
        <?php endforeach ?>
        <label class="wide">Notes<textarea name="notes" maxlength="4000"></textarea></label>
        <div class="wide image-pair">
        <?php foreach(['front','back'] as $side): ?>
        <fieldset class="image-field" data-side="<?=$side?>"><legend><?=ucfirst($side)?> Image</legend>
        <div class="image-pair">
          <div>Current<img class="current" hidden alt="Current <?=$side?>"><small>No image</small></div>
          <div>New<img class="pending" hidden alt="New <?=$side?>"><small>No replacement</small></div>
        </div>
        <div class="image-choices"><label class="dropzone">Drop a JPEG, PNG or WebP here
          <input type="file" aria-label="Choose <?=$side?> image" accept="image/png,image/jpeg,image/webp,.webp">
        </label>
        <button type="button" class="collection-tab find-online">Find Image Online</button></div>
        <div class="online-results" aria-live="polite" hidden></div>
        <small role="status">Choose up to 24 MB. Save up to 2 MB per side.</small>
        <div class="actions"><button type="button" class="collection-tab edit-image" disabled>Edit Image</button>
        <button type="button" class="collection-tab discard" hidden>Discard replacement</button></div>
        </fieldset>
        <?php endforeach ?>
        </div>
        <div class="wide actions"><button name="action" value="save" class="collection-tab is-active">Add to Inventory</button>
        <button type="button" id="cancel" class="collection-tab">Cancel</button>
        <button name="action" value="delete" class="collection-tab danger" formnovalidate hidden><?=$admin?'Move to deleted items':'Request deletion'?></button></div>
      </form>
      <?php require __DIR__.'/image-editor.php'; ?>
      <?php endif ?>

      <div class="sticky-tools">
        <form class="filters" id="filters" aria-label="Inventory filters">
          <label class="filter-search">
            Keyword
            <input id="searchFilter" type="search" placeholder="Search name, country, notes...">
          </label>

          <div class="display-options" aria-label="Result view">
            <span>View</span>
            <button class="view-option is-active" type="button" data-card-view="images" aria-pressed="true">Image</button>
            <button class="view-option" type="button" data-card-view="list" aria-pressed="false">List</button>
          </div>

          <button class="mobile-filter-toggle" type="button" id="mobileFilterToggle" aria-expanded="false" aria-controls="filterPanel">
            Filter
          </button>

          <div class="sort-label">
            <span>Sort by</span>
            <button class="sort-select" type="button" id="sortSelect" aria-expanded="false">Year &#8595;</button>
            <div class="sort-menu" id="sortMenu" hidden>
              <button type="button" data-sort-key="year">Year &#8595;</button>
              <button type="button" data-sort-key="value">Value</button>
              <button type="button" data-sort-key="country">Country</button>
            </div>
          </div>

          <div id="filterPanel" hidden>
            <div class="filter-field">
              Collection
              <select id="switch"><option value="/coin" <?=$cat==='coin'?'selected':''?>>Coins</option><option value="/banknote" <?=$cat==='banknote'?'selected':''?>>Banknotes</option></select>
              <input type="hidden" id="typeFilter" value="<?=$cat?>">
            </div>

            <div class="filter-field">
              Country
              <select id="countryFilter">
                <option value="all">All Countries</option>
              </select>
            </div>

            <div class="filter-field">
              Value
              <select id="valueFilter">
                <option value="all">All values</option>
              </select>
            </div>

            <div class="filter-field">
              Collection set
              <select id="setFilter">
                <option value="all">All Collection Sets</option>
              </select>
            </div>

            <div class="filter-field">
              Year
              <select id="yearFilter">
                <option value="all">All years</option>
              </select>
            </div>

            <button class="reset-button" type="button" id="resetFilters">Clear Filters</button>
          </div>
        </form>
      </div>
      <div id="albums" class="<?=$cat?>-albums" hidden></div>
      <div id="itemsView" hidden>

        <div class="result-line">
          <p><strong id="resultCount">0</strong> item(s) found. Showing <strong id="shownCount">0</strong>.</p>
        </div>

      <div class="inventory-grid view-images" id="inventoryGrid" aria-live="polite"></div>
      <p class="empty-state" id="emptyState" hidden>No inventory items match these filters.</p>
      <button class="see-more-button" type="button" id="seeMoreButton" hidden>See more</button>
      </div>
    </section>
  </main>

  <div class="coin-overlay" id="coinOverlay" hidden>
    <div class="coin-overlay-panel" role="dialog" aria-modal="true" aria-label="Coin image viewer">
      <button class="overlay-close" type="button" id="overlayClose" aria-label="Close coin viewer">X</button>
      <div class="overlay-stage">
        <aside class="overlay-details" id="overlayDetails" aria-label="Currency details"></aside>
        <button class="overlay-coin coin-flip" type="button" id="overlayCoin" aria-label="Flip enlarged currency image">
          <span class="coin-flip-inner" id="overlayCoinInner"></span>
        </button>
      </div>
      <div class="overlay-nav-row">
        <button class="overlay-nav overlay-prev" type="button" id="overlayPrev" aria-label="Previous item">&#8592;</button>
        <button class="overlay-nav overlay-next" type="button" id="overlayNext" aria-label="Next item">&#8594;</button>
      </div>
    </div>
  </div>
  <script type="application/json" id="data"><?=json_encode($payload,JSON_HEX_TAG|JSON_THROW_ON_ERROR)?></script>
  <?php if($editing): ?><script src="<?=h($path)?>?edit=1&amp;asset=image-editor.js"></script><?php endif ?>
  <script src="/collection.js"></script>
</body>
</html>
