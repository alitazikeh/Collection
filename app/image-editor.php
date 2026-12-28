<dialog id="photo" aria-labelledby="photoTitle">
  <header class="actions"><h2 id="photoTitle">Edit Image</h2><button class="collection-tab" id="photoReset">Reset</button></header>
  <div class="comparison">
    <section><strong>Before</strong>
      <div class="photo-stage"><div id="cropArea">
        <canvas id="sourceView"></canvas>
        <div id="bounds" role="group" aria-label="Crop boundaries" aria-describedby="cropHelp" hidden>
          <?php foreach(['nw','ne','sw','se'] as $corner): ?><span data-corner="<?=$corner?>"></span><?php endforeach ?>
        </div>
      </div></div>
      <small id="beforeInfo"></small>
    </section>
    <section><strong>After</strong>
      <div class="photo-stage"><img id="outputView" alt="Encoded preview"></div>
      <small id="afterInfo"></small>
    </section>
  </div>
  <div class="actions photo-tools">
    <button class="collection-tab" id="cutout" aria-pressed="false">Remove Background</button>
    <button class="collection-tab" id="cropTool" aria-pressed="false">Crop</button>
    <button class="collection-tab" id="turnLeft" aria-label="Rotate counterclockwise">↶ 90°</button>
    <button class="collection-tab" id="turnRight" aria-label="Rotate clockwise">↷ 90°</button>
    <button class="collection-tab" id="optimize" aria-controls="optimization" aria-expanded="false">Optimize Image</button>
  </div>
  <div id="maskOptions" hidden>
    <label>Background tolerance <input id="tolerance" type="range" min="1" max="160" value="42"></label>
    <small>Works best on a plain background. Check the edges before applying.</small>
  </div>
  <div id="cropOptions" hidden>
    <label>Zoom <input type="range" id="cropZoom" min="1" max="8" step=".01" value="1"></label>
    <small id="cropHelp">Drag the corners or move the box on Before. Use arrow keys to move, Shift + arrows to resize.</small>
  </div>
  <section id="optimization" hidden>
    <div class="actions">
      <button class="collection-tab" id="recommend">Recommended Optimization</button>
      <button class="collection-tab" id="advanced" aria-expanded="false" aria-controls="dimensions">Advanced Optimization</button>
    </div>
    <div id="dimensions" hidden>
      <label>Width (px)<input type="number" id="outWidth" min="1" max="8192"></label>
      <label>Height (px)<input type="number" id="outHeight" min="1" max="8192"></label>
      <label>Format<select id="outFormat"><option>WebP</option><option>JPEG</option><option>PNG</option></select></label>
      <label><input type="checkbox" id="lockRatio" checked> Lock aspect ratio</label>
      <button class="collection-tab" id="originalSize">Original dimensions</button>
      <label>Quality <output id="qualityLabel"></output><input id="outQuality" type="range" min="1" max="100" value="90"></label>
    </div>
  </section>
  <p role="status" id="photoStatus"></p>
  <footer class="actions"><button class="collection-tab" id="photoCancel">Cancel</button><button class="collection-tab is-active" id="photoApply" disabled>Apply Changes</button></footer>
</dialog>
