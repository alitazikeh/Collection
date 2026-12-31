// Only served to an authorized collection editor. Keep drafts local until form submission.
const imageFields = (() => {
  const $ = id => document.getElementById(id);
  const dialog = $('photo'), bounds = $('bounds'), stage = $('cropArea');
  const width = $('outWidth'), height = $('outHeight'), format = $('outFormat');
  const quality = $('outQuality'), lock = $('lockRatio'), tolerance = $('tolerance');
  const apply = $('photoApply'), status = $('photoStatus');
  const limit = 2 * 1024 * 1024;
  const size = file => file.size.toLocaleString() + ' bytes';
  const clamp = (x,low,high) => Math.max(low,Math.min(high,x));
  const validDimensions = (w,h) => Number.isInteger(w) && Number.isInteger(h) &&
    Math.min(w,h)>0 && Math.max(w,h)<=8192 && w*h<=16000000;
  const sides = [...document.querySelectorAll('.image-field')].map(field => {
    const find = selector => field.querySelector(selector);
    return {field,side:field.dataset.side,current:find('.current'),pending:find('.pending'),
      input:find('input'),edit:find('.edit-image'),discard:find('.discard'),message:find('[role=status]'),version:0};
  });
  function preview(img, file) {
    if (img.src.startsWith('blob:')) URL.revokeObjectURL(img.src);
    img.hidden = !file;
    if (file) img.src = URL.createObjectURL(file);
    else img.removeAttribute('src');
  }
  const optimizeHint='Use Edit Image → Optimize Image → Recommended Optimization before saving (2 MB max).';
  function update(s,file,source=file,settings=null) {
    clearSearch(s);
    s.version++;
    Object.assign(s,{file,source,settings,busy:false,needsResize:false});
    preview(s.pending,file);
    s.input.value = '';
    s.edit.disabled = !file && s.current.hidden;
    s.discard.hidden = !file;
    s.message.textContent = file ? size(file) + (file.size>limit ? ' — '+optimizeHint : ' — ready to replace on save.') : 'Choose up to 24 MB. Save up to 2 MB per side.';
  }
  function load(item) {
    for(const s of sides){
      const url = item?.[s.side+'Image'];
      s.current.hidden = !url;
      if(url) s.current.src = url;
      else s.current.removeAttribute('src');
      update(s,null);
    }
  }
  async function decodeImage(file){
    if(typeof createImageBitmap==='function'){
      try{return await createImageBitmap(file)}catch{/* Try the browser's normal image decoder. */}
    }
    const image=new Image();
    const url=URL.createObjectURL(file);
    try{
      image.src=url;
      await image.decode();
      return image;
    }finally{URL.revokeObjectURL(url)}
  }
  async function select(s,file) {
    if(!file)return;
    const version = ++s.version;
    s.busy = s.edit.disabled = true;
    try{
      if((!file.type||file.type==='application/octet-stream') && /\.webp$/i.test(file.name)){
        file=file.slice(0,file.size,'image/webp');
      }
      if(!/^image\/(png|jpeg|webp)$/.test(file.type)||file.size>24*1024*1024)
        throw Error('Choose a JPEG, PNG or WebP up to 24 MB.');
      const bitmap = await decodeImage(file);
      const valid = bitmap.width*bitmap.height<=64000000 && Math.max(bitmap.width,bitmap.height)<=16384;
      const needsResize=!validDimensions(bitmap.width,bitmap.height);
      bitmap.close?.();
      if(!valid)throw Error('Choose up to 64 megapixels and 16384 px per edge.');
      if(version===s.version){
        update(s,file);
        s.needsResize=needsResize;
        if(needsResize)s.message.textContent=size(file)+' — '+optimizeHint;
      }
    }catch(e){
      if(version!==s.version)return;
      s.busy=false;
      s.input.value='';
      s.edit.disabled=!s.file && s.current.hidden;
      s.message.textContent = 'Selection rejected. '+e.message;
    }
  }
  function clearSearch(s){
    s.search?.abort();
    s.results.querySelectorAll('img').forEach(img=>URL.revokeObjectURL(img.src));
    s.results.replaceChildren();
    s.results.hidden=true;
    s.find.disabled=false;
    s.search=null;
  }

  let cachedSearch;
  let openverseRetry=0;
  async function wikiImages(request,country,value,kind){
    const terms=[country,value,kind==='banknote'?'banknote':'','filetype:bitmap'].join(' ');
    const params=new URLSearchParams({action:'query',format:'json',formatversion:2,origin:'*',
      generator:'search',gsrnamespace:6,gsrsearch:terms,gsrlimit:30,
      prop:'imageinfo',iiprop:'url|mime',iiurlwidth:960});
    const result=await (await request('https://en.wikipedia.org/w/api.php?'+params)).json();
    if(result.error)throw Error(result.error.code);
    return (result.query?.pages||[]).flatMap(page=>{
      const info=page.imageinfo?.[0];
      if(page.imagerepository!=='shared'||!info?.url.startsWith('https://upload.wikimedia.org/'))return [];
      const thumb=info.thumburl||info.url;
      if(!thumb.startsWith('https://upload.wikimedia.org/'))return [];
      return [{url:info.url,title:page.title.slice(5),thumb,
        source:'https://commons.wikimedia.org/wiki/'+encodeURIComponent(page.title),
        creator:'Wikimedia Commons',license:'Check license'}];
    });
  }
  async function findOnline(s){
    clearSearch(s);
    const read=key=>$('editor').elements.namedItem(key).value.trim();
    const country=read('country'), value=read('value'), year=read('year'), design=read('name');
    const kind=location.pathname.startsWith('/coin')?'coin':'banknote';
    const front=s.side==='front';
    const obverse=/\b(obverse|front|recto|avers)\b/i;
    const reverse=/\b(reverse|back|rear|verso|revers)\b/i;
    const opposite=front?reverse:obverse;
    const wanted=front?obverse:reverse;
    const note=document.createElement('small');
    s.results.hidden=false;
    s.results.append(note);
    if(!country||!value||!year){
      note.textContent='Enter country, denomination and year first.';
      return;
    }
    s.find.disabled=true;
    note.textContent='Searching for the '+s.side+'…';
    const controller=s.search=new AbortController();
    const timer=setTimeout(()=>controller.abort(),20000);
    const request=async url=>{
      const response=await fetch(url,{signal:controller.signal,credentials:'omit',referrerPolicy:'no-referrer'});
      if(response.status===429){
        if(url.startsWith('https://api.openverse.org/')){
          const body=await response.json().catch(()=>({}));
          const wait=Number(body.detail?.match(/in (\d+) seconds/)?.[1])||300;
          openverseRetry=Date.now()+wait*1000;
        }
        throw Error('rate');
      }
      if(!response.ok)throw Error('HTTP '+response.status);
      return response;
    };
    const matches=new Map();
    try{
      // Share the candidate pool between sides. Rank year, design and side locally.
      const q=[country,value,kind].join(' ').slice(0,200);
      let rows=cachedSearch?.q===q ? cachedSearch.rows : null;
      if(!rows){
        if(Date.now()>=openverseRetry){
          try{
            const params=new URLSearchParams({q,page_size:20,license:'cc0,pdm,by,by-sa'});
            const result=await (await request('https://api.openverse.org/v1/images/?'+params)).json();
            rows=result.results?.filter(row=>/^[a-f0-9-]{36}$/i.test(row.id)).map(row=>({
              title:row.title,url:row.url,creator:row.creator,license:row.license,
              thumb:'https://api.openverse.org/v1/images/'+row.id+'/thumb/',
              source:'https://openverse.org/image/'+row.id+'/'}));
          }catch(error){
            if(controller.signal.aborted)throw error;
          }
        }
        if(!rows?.length)rows=await wikiImages(request,country,value,kind);
        cachedSearch={q,rows};
      }
      for(const row of rows){
        const title=row.title||'';
        if(opposite.test(title)&&!wanted.test(title))continue;
        if(/money\s*clip|cufflinks?|jewelry|pendant|earrings?|comparison/i.test(title))continue;
        if(/\b(18|19|20)\d\d\b/.test(title)&&/^\d{4}$/.test(year)&&!title.includes(year))continue;
        const words=title.toLowerCase();
        const has=term=>term && words.includes(term.toLowerCase());
        const designHits=design.toLowerCase().split(/\W+/).filter(w=>w.length>3 && !q.toLowerCase().includes(w) && has(w)).length;
        const amount=value.match(/^\d+/)?.[0];
        if(amount && !title.match(/\d+/g)?.includes(amount) && !has(value) && !designHits)continue;
        if(!has(value)&&!designHits&&!(has(kind)&&has(year)))continue;
        const score=(wanted.test(title)?8:0)+(has(year)?6:0)+designHits*3+(has(value)?4:0)+(has(country)?2:0);
        matches.set(row.url,{row,score});
      }
      let count=0;
      for(const {row} of [...matches.values()].sort((a,b)=>b.score-a.score).slice(0,7)){
        if(controller.signal.aborted)break;
        const thumb=row.thumb;
        const img=new Image();
        let blob;
        try{
          blob=await (await request(thumb)).blob();
          if(!/^image\/(jpeg|png|webp)$/.test(blob.type))continue;
          img.src=URL.createObjectURL(blob);
          await img.decode();
        }catch(error){
          URL.revokeObjectURL(img.src);
          if(error.message==='rate'){
            if(count)break;
            if(thumb.startsWith('https://api.openverse.org/')){
              cachedSearch=null;
              return await findOnline(s);
            }
            throw error;
          }
          continue;
        }
        if(controller.signal.aborted){URL.revokeObjectURL(img.src);break}
        const card=document.createElement('div'), button=document.createElement('button');
        button.type='button';
        img.alt='';
        button.append(img,row.title);
        const link=document.createElement('a');
        link.href=row.source;
        link.target='_blank';
        link.rel='noopener noreferrer';
        link.textContent=(row.creator||'Source')+' · '+row.license.toUpperCase();
        button.onclick=async()=>{
          const version=++s.version;
          const search=s.search;
          s.busy=true;
          s.find.disabled=s.edit.disabled=true;
          button.disabled=true;
          let file=blob;
          if(/^https:\/\/(upload\.wikimedia\.org|live\.staticflickr\.com)\//.test(row.url)){
            try{
              const response=await fetch(row.url,{credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(8000)});
              if(response.ok && Number(response.headers.get('content-length'))<=24*1024*1024){
                const original=await response.blob();
                if(/^image\/(jpeg|png|webp)$/.test(original.type)&&original.size<=24*1024*1024)file=original;
              }
            }catch{/* The decoded preview remains usable. */}
          }
          button.disabled=false;
          if(version===s.version && search===s.search && button.isConnected){
            s.find.disabled=false;
            await select(s,new File([file],s.side+'.'+file.type.split('/')[1],{type:file.type}));
          }
        };
        card.append(button,link);
        s.results.append(card);
        if(++count===3)break;
      }
      note.textContent=count?'Check the year, side and license before choosing. Preview resolution may be used if the original is unavailable.':
        matches.size?'Could not load previews. Try again.':'No matching images found.';
    }catch(error){
      note.textContent=error.message==='rate'?'Image search limit reached. Try again later.':
        controller.signal.aborted?'Image search timed out. Try again.':'Image search failed ('+error.message+'). Try again or choose a local file.';
    }finally{
      clearTimeout(timer);
      if(s.search===controller)s.find.disabled=false;
    }
  }
  for(const s of sides){
    s.find=s.field.querySelector('.find-online');
    s.results=s.field.querySelector('.online-results');
    s.find.onclick=()=>findOnline(s);
    s.input.onchange=()=>select(s,s.input.files[0]);
    s.field.ondragover=e=>{e.preventDefault();s.field.classList.add('dragging')};
    s.field.ondragleave=()=>s.field.classList.remove('dragging');
    s.field.ondrop=e=>{
      e.preventDefault();
      s.field.classList.remove('dragging');
      select(s,e.dataTransfer.files[0]);
    };
    s.discard.onclick=()=>update(s,null);
    s.edit.onclick=()=>open(s);
    s.current.onerror=()=>{s.current.hidden=true;s.edit.disabled=!s.file};
  }
  $('editor').addEventListener('formdata',({formData})=>{
    if(formData.get('action')!=='save')return;
    for(const s of sides)if(s.file){
      formData.set(s.side+'_pending','1');
      formData.set(s.side,s.file,s.side+'.'+s.file.type.split('/')[1]);
    }
  });
  function ready(){
    const invalid=sides.find(s=>s.busy||s.needsResize||s.file?.size>limit);
    if(!invalid)return true;
    invalid.message.textContent=invalid.busy?'Please wait for the preview.':optimizeHint;
    invalid.field.scrollIntoView({block:'center'});
    return false;
  }

  // Flood only border-connected pixels close to the sampled background.
  // A fixed reference prevents gradual color changes from leaking into the design.
  function removeBackground(ctx,w,h,threshold){
    const pixels=ctx.getImageData(0,0,w,h), rgba=pixels.data;
    const samples=[0,w-1,w*(h-1),w*h-1].map(i=>rgba.slice(4*i,4*i+4));
    const distance=(a,b)=> (a[0]-b[0])**2+(a[1]-b[1])**2+(a[2]-b[2])**2;
    const score=a=>samples.filter(b=>distance(a,b)<=threshold**2).length;
    const [r,g,b]=samples.sort((a,b)=>score(b)-score(a))[0];
    const queue = new Uint32Array(w*h);
    let end=0;
    function visit(i){
      const k=i*4;
      if(!rgba[k+3])return;
      if((rgba[k]-r)**2+(rgba[k+1]-g)**2+(rgba[k+2]-b)**2>threshold**2)return;
      rgba[k+3]=0;
      queue[end++]=i;
    }
    for(let x=0;x<w;x++){visit(x);visit(w*(h-1)+x)}
    for(let y=0;y<h;y++){visit(y*w);visit(y*w+w-1)}
    for(let i=0;i<end;i++){
      const n=queue[i];
      if(n%w)visit(n-1);
      if(n%w<w-1)visit(n+1);
      if(n>=w)visit(n-w);
      if(n<w*(h-1))visit(n+w);
    }
    ctx.putImageData(pixels,0,0);
    return end;
  }

  let active, original, bitmap, rotation, crop, circle, cut, result, timer, generation=0;
  const before=$('sourceView'), after=$('outputView');
  function fit(){
    if(!dialog.open||!bitmap)return;
    const box=stage.parentElement;
    const scale=Math.min(box.clientWidth/before.width,box.clientHeight/before.height);
    stage.style.width=before.width*scale+'px';
    stage.style.height=before.height*scale+'px';
  }
  new ResizeObserver(fit).observe(stage.parentElement);
  function draw(){
    const scale=Math.min(1,8192/Math.max(bitmap.width,bitmap.height),Math.sqrt(16000000/(bitmap.width*bitmap.height)));
    const w=Math.max(1,Math.floor(bitmap.width*scale)),h=Math.max(1,Math.floor(bitmap.height*scale));
    before.width=rotation%2?h:w;
    before.height=rotation%2?w:h;
    const ctx=before.getContext('2d');
    ctx.translate(before.width/2,before.height/2);
    ctx.rotate(rotation*Math.PI/2);
    ctx.drawImage(bitmap,-w/2,-h/2,w,h);
    fit();
  }
  function showCrop(){
    const {x,y,w,h}=crop;
    Object.assign(bounds.style,{left:100*x/before.width+'%',top:100*y/before.height+'%',
      width:100*w/before.width+'%',height:100*h/before.height+'%'});
    $('cropZoom').value=Math.min(before.width/w,before.height/h);
  }
  function settings(){
    return {rotation,crop:{...crop},circle,cut,threshold:tolerance.value,w:+width.value,h:+height.value,
      format:format.value,q:quality.value,locked:lock.checked};
  }
  function reset(saved){
    rotation=saved?.rotation??0;
    draw();
    crop=saved?.crop?{...saved.crop}:{x:0,y:0,w:before.width,h:before.height};
    cut=saved?.cut??false;
    tolerance.value=saved?.threshold??42;
    format.value=saved?.format??'WebP';
    quality.value=saved?.q??90;
    lock.checked=saved?.locked??true;
    setShape(saved?.circle??false);
    width.value=saved?.w??crop.w;
    height.value=saved?.h??crop.h;
    toggle('cropTool',false);
    toggle('cutout',cut);
    expand('optimize',false);
    expand('advanced',false);
    showCrop();
    schedule();
  }
  async function open(s){
    const version=++s.version;
    s.busy=s.edit.disabled=true;
    try{
      let file=s.source;
      if(!file){
        const response=await fetch(s.current.src,{cache:'no-store'});
        if(!response.ok)throw Error();
        file=await response.blob();
      }
      const decoded=await decodeImage(file);
      if(version!==s.version||dialog.open){decoded.close?.();return}
      active=s;bitmap=decoded;original=file;
      $('photoTitle').textContent=s.side==='front'?'Edit Front Image':'Edit Back Image';
      $('beforeInfo').textContent=bitmap.width+' × '+bitmap.height+' · '+size(original);
      dialog.showModal();
      dialog.scrollTop=0;
      reset(s.settings);
      if(s.needsResize || s.file?.size>limit)expand('optimize',true);
    }catch{
      if(version===s.version)s.message.textContent='Cannot open this image. Check the format and dimensions.';
    }finally{
      if(version===s.version)s.busy=s.edit.disabled=false;
    }
  }
  // Only load the local encoder when native canvas export can't produce WebP.
  // Serialize fallback jobs so dragging a crop never queues full-size pixel buffers.
  let worker, pending, nativeWebP;
  function stopWorker(){
    worker?.terminate();
    worker=null;
    pending?.(null);
  }
  function webpFallback(ctx,w,h,quality){
    return new Promise(resolve=>{
      const done=blob=>{
        clearTimeout(timeout);
        pending=null;
        resolve(blob);
      };
      pending=done;
      const timeout=setTimeout(stopWorker,60000);
      try{
        worker ??= new Worker(location.pathname+'?edit=1&asset=webp-worker.js',{type:'module'});
        worker.onmessage=e=>done(e.data);
        worker.onerror=worker.onmessageerror=stopWorker;
        const pixels=ctx.getImageData(0,0,w,h).data;
        worker.postMessage({pixels,width:w,height:h,quality},[pixels.buffer]);
      }catch{stopWorker()}
    });
  }
  const exportCanvas=(canvas,mime,q)=>new Promise(resolve=>canvas.toBlob(resolve,mime,q/100));
  async function outputBlob(ctx,kind,q,token){
    const canvas=ctx.canvas;
    const mime='image/'+kind.toLowerCase();
    if(kind!=='WebP')return exportCanvas(canvas,mime,q);
    if(nativeWebP===undefined){
      const probe=document.createElement('canvas');
      probe.width=probe.height=1;
      nativeWebP=(await exportCanvas(probe,mime,q).catch(()=>null))?.type===mime;
    }
    if(token!==generation)return;
    if(nativeWebP){
      const blob=await exportCanvas(canvas,mime,q).catch(()=>null);
      if(blob?.type===mime)return blob;
    }
    if(token!==generation)return;
    const blob=await webpFallback(ctx,canvas.width,canvas.height,q);
    if(blob || token!==generation)return blob;
    // Keep editing usable even when the browser also blocks WebAssembly.
    return exportCanvas(canvas,'image/png',q);
  }
  let encoding=Promise.resolve();
  function schedule(recommended=false){
    clearTimeout(timer);
    const token=++generation;
    result=null;
    apply.disabled=true;
    quality.disabled=format.value==='PNG';
    $('qualityLabel').textContent=quality.disabled?'Lossless':quality.value+'%';
    $('recommend').setAttribute('aria-pressed',String(recommended));
    status.textContent='Preparing preview…';
    $('afterInfo').textContent='';
    timer=setTimeout(()=>{
      encoding=encoding.then(()=>token===generation ? encode(token,recommended) : undefined);
    },100);
  }
  async function encode(token,recommended){
    const {w,h,q,format:requested,threshold}=settings();
    let kind=requested;
    const canvas=document.createElement('canvas');
    try{
      if(!validDimensions(w,h))throw Error('Use whole pixels up to 8192 per edge and 16 megapixels.');
      canvas.width=w;canvas.height=h;
      const ctx=canvas.getContext('2d',{willReadFrequently:cut||nativeWebP===false});
      if(!ctx)throw Error('Not enough memory. Try smaller dimensions.');
      ctx.imageSmoothingQuality='high';
      ctx.drawImage(before,crop.x,crop.y,crop.w,crop.h,0,0,w,h);
      const removed=cut?removeBackground(ctx,w,h,+threshold):0;
      if(circle){
        // Flood fill needs the original corners. Apply the circular mask afterwards.
        ctx.globalCompositeOperation='destination-in';
        ctx.beginPath();
        ctx.arc(w/2,h/2,w/2,0,Math.PI*2);
        ctx.fill();
      }
      if(kind==='JPEG'){
        ctx.globalCompositeOperation='destination-over';
        ctx.fillStyle='white';ctx.fillRect(0,0,w,h);
      }
      const blob=await outputBlob(ctx,requested,q,token);
      if(token!==generation)return;
      if(requested==='WebP' && blob?.type==='image/png')kind='PNG';
      if(!blob||blob.type!=='image/'+kind.toLowerCase())throw Error('Cannot create this output. Try a smaller size.');
      const baseline=active.file||original;
      if(recommended){
        const target=100*1024;
        if(blob.size>target && Math.max(w,h)>128){
          const factor=clamp(Math.sqrt(target/blob.size)*.96,.45,.92);
          width.value=Math.max(1,Math.floor(w*factor));
          height.value=Math.max(1,Math.floor(h*factor));
          schedule(true);
          return;
        }
        if(blob.size>=baseline.size){
          preview(after,baseline);
          $('afterInfo').textContent='Unchanged · '+size(baseline);
          status.textContent='Optimization would not reduce the file size. Keep the current image or try Advanced Optimization.';
          return;
        }
      }
      if(requested!==kind){
        format.value=kind;
        quality.disabled=true;
        $('qualityLabel').textContent='Lossless';
      }
      preview(after,blob);
      await after.decode();
      if(token!==generation)return;
      const delta=100*(1-blob.size/(recommended?baseline:original).size);
      $('afterInfo').textContent=w+' × '+h+' · '+kind+' · '+size(blob)+' · '+Math.abs(delta).toFixed(1)+'% '+(delta<0?'larger':'smaller');
      status.textContent=blob.size>limit?'Over 2 MB. Reduce dimensions or quality.':
        cut&&removed===w*h?'Entire image removed. Lower the tolerance.':
        kind==='JPEG'?'JPEG uses white instead of transparency.':
        cut&&!removed?'No matching border pixels. Adjust tolerance.':'Changes stay on this device until you save the item.';
      if(requested!==kind)status.textContent='WebP unavailable. Using PNG. '+status.textContent;
      if(blob.size<=limit&&(!cut||removed<w*h)){result=blob;apply.disabled=false}
    }catch(e){
      if(token===generation){preview(after,null);status.textContent=e.message}
    }finally{canvas.width=canvas.height=1}
  }
  apply.onclick=()=>{
    if(!result)return;
    update(active,result,original,settings());
    dialog.close();
  };
  $('photoCancel').onclick=()=>dialog.close();
  dialog.onclose=()=>{
    clearTimeout(timer);generation++;
    stopWorker();
    bitmap?.close?.();
    active=original=bitmap=result=null;
    before.width=before.height=1;
    preview(after,null);
  };
  $('photoReset').onclick=()=>reset();
  function toggle(id,on){
    $(id).setAttribute('aria-pressed',String(on));
    if(id==='cropTool'){
      bounds.hidden=$('cropOptions').hidden=!on;
      bounds.tabIndex=on?0:-1;
    }else $('maskOptions').hidden=!on;
  }
  function expand(id,on){
    $(id).setAttribute('aria-expanded',String(on));
    $($(id).getAttribute('aria-controls')).hidden=!on;
  }
  for(const id of ['advanced','optimize'])$(id).onclick=()=>expand(id,$(id).getAttribute('aria-expanded')!=='true');
  $('cutout').onclick=()=>{cut=!cut;toggle('cutout',cut);schedule()};
  $('cropTool').onclick=()=>{toggle('cropTool',bounds.hidden);if(!bounds.hidden)bounds.focus()};
  $('recommend').onclick=()=>{
    const max=location.pathname.startsWith('/coin')?1600:2048;
    const ratio=Math.min(1,max/Math.max(crop.w,crop.h));
    width.value=Math.max(1,Math.round(crop.w*ratio));
    height.value=Math.max(1,Math.round(crop.h*ratio));
    lock.checked=true;quality.value=82;format.value='WebP';
    schedule(true);
  };
  function naturalSize(){
    width.value=crop.w;
    height.value=crop.h;
    schedule();
  }
  $('originalSize').onclick=naturalSize;
  width.oninput=()=>{if(lock.checked)height.value=Math.max(1,Math.round(width.value*crop.h/crop.w));schedule()};
  height.oninput=()=>{if(lock.checked)width.value=Math.max(1,Math.round(height.value*crop.w/crop.h));schedule()};
  lock.onchange=()=>{if(lock.checked)width.oninput()};
  quality.oninput=format.onchange=tolerance.oninput=()=>schedule();

  function turn(dir){
    const {x,y,w,h}=crop;
    crop={x:dir>0?before.height-y-h:y,y:dir>0?x:before.width-x-w,w:h,h:w};
    rotation=(rotation+dir+4)%4;
    [width.value,height.value]=[height.value,width.value];
    draw();showCrop();schedule();
  }
  $('turnLeft').onclick=()=>turn(-1);
  $('turnRight').onclick=()=>turn(1);
  function setShape(round){
    circle=round;
    bounds.classList.toggle('circle',round);
    $('roundCrop').setAttribute('aria-pressed',String(round));
    $('rectCrop').setAttribute('aria-pressed',String(!round));
    lock.disabled=round;
    if(round)lock.checked=true;
  }
  function chooseShape(round){
    if(circle===round)return;
    setShape(round);
    const {x,y,w,h}=crop;
    if(round){
      const d=Math.min(w,h);
      setCrop(x+(w-d)/2,y+(h-d)/2,d,d);
    }else schedule();
    bounds.focus({preventScroll:true});
  }
  $('roundCrop').onclick=()=>chooseShape(true);
  $('rectCrop').onclick=()=>chooseShape(false);
  function setCrop(x,y,w,h){
    w=clamp(Math.round(w),1,before.width);h=clamp(Math.round(h),1,before.height);
    crop={x:clamp(Math.round(x),0,before.width-w),y:clamp(Math.round(y),0,before.height-h),w,h};
    showCrop();
    naturalSize();
  }
  $('cropZoom').oninput=e=>{
    const d=Math.min(before.width,before.height);
    const w=(circle?d:before.width)/e.target.value,h=(circle?d:before.height)/e.target.value;
    setCrop(crop.x+(crop.w-w)/2,crop.y+(crop.h-h)/2,w,h);
  };
  let drag;
  bounds.onpointerdown=e=>{
    if(!e.isPrimary)return;
    e.preventDefault();bounds.setPointerCapture(e.pointerId);
    drag={...crop,corner:e.target.dataset.corner,startX:e.clientX,startY:e.clientY};
  };
  bounds.onlostpointercapture=()=>drag=null;
  bounds.onpointermove=e=>{
    if(!e.isPrimary||!drag||!bounds.hasPointerCapture(e.pointerId))return;
    const {x,y,w,h,corner,startX,startY}=drag;
    const dx=(e.clientX-startX)*before.width/stage.clientWidth;
    const dy=(e.clientY-startY)*before.height/stage.clientHeight;
    if(!corner)return setCrop(x+dx,y+dy,w,h);
    const left=corner.endsWith('w'),top=corner.startsWith('n');
    const newW=clamp(w+(left?-dx:dx),1,left?x+w:before.width-x);
    const newH=clamp(h+(top?-dy:dy),1,top?y+h:before.height-y);
    if(circle){
      const delta=Math.abs(dx)>Math.abs(dy)?(left?-dx:dx):(top?-dy:dy);
      const d=clamp(Math.round(w+delta),1,Math.min(left?x+w:before.width-x,top?y+h:before.height-y));
      setCrop(left?x+w-d:x,top?y+h-d:y,d,d);
    }else setCrop(left?x+w-newW:x,top?y+h-newH:y,newW,newH);
  };
  bounds.onkeydown=e=>{
    const direction={ArrowUp:[0,-1],ArrowDown:[0,1],ArrowLeft:[-1,0],ArrowRight:[1,0]}[e.key];
    if(!direction)return;
    e.preventDefault();
    const [dx,dy]=direction,{x,y,w,h}=crop;
    if(e.shiftKey && circle){
      const d=clamp(w+dx+dy,1,Math.min(before.width-x,before.height-y));
      setCrop(x,y,d,d);
    }else if(e.shiftKey)setCrop(x,y,w+dx,h+dy);
    else setCrop(x+dx,y+dy,w,h);
  };
  return {load,ready};
})();
