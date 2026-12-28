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
  function update(s,file,source=file,settings=null) {
    s.version++;
    Object.assign(s,{file,source,settings,busy:false});
    preview(s.pending,file);
    s.input.value = '';
    s.edit.disabled = !file && s.current.hidden;
    s.discard.hidden = !file;
    s.message.textContent = file ? size(file) + (file.size>limit ? ' — optimize to 2 MB or less before saving.' : ' — ready to replace on save.') : 'Up to 2 MB per saved image';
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
  async function select(s,file) {
    if(!file)return;
    const version = ++s.version;
    s.busy = s.edit.disabled = true;
    try{
      if(!/^image\/(png|jpeg|webp)$/.test(file.type)||file.size>24*1024*1024)
        throw Error('Choose a JPEG, PNG or WebP up to 24 MB.');
      const bitmap = await createImageBitmap(file);
      const valid = validDimensions(bitmap.width,bitmap.height);
      bitmap.close();
      if(!valid)throw Error('Choose up to 16 megapixels and 8192 px per edge.');
      if(version===s.version)update(s,file);
    }catch(e){
      if(version!==s.version)return;
      s.busy=false;
      s.input.value='';
      s.edit.disabled=!s.file && s.current.hidden;
      s.message.textContent = 'Selection rejected. '+e.message;
    }
  }
  for(const s of sides){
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
    const invalid=sides.find(s=>s.busy||s.file?.size>limit);
    if(!invalid)return true;
    invalid.message.textContent=invalid.busy?'Please wait for the preview.':'Optimize to 2 MB or less before saving.';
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

  let active, original, bitmap, rotation, crop, cut, result, timer, generation=0;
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
    before.width=rotation%2?bitmap.height:bitmap.width;
    before.height=rotation%2?bitmap.width:bitmap.height;
    const ctx=before.getContext('2d');
    ctx.translate(before.width/2,before.height/2);
    ctx.rotate(rotation*Math.PI/2);
    ctx.drawImage(bitmap,-bitmap.width/2,-bitmap.height/2);
    fit();
  }
  function showCrop(){
    const {x,y,w,h}=crop;
    Object.assign(bounds.style,{left:100*x/before.width+'%',top:100*y/before.height+'%',
      width:100*w/before.width+'%',height:100*h/before.height+'%'});
    $('cropZoom').value=Math.min(before.width/w,before.height/h);
  }
  function settings(){
    return {rotation,crop:{...crop},cut,threshold:tolerance.value,w:+width.value,h:+height.value,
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
      const decoded=await createImageBitmap(file);
      if(version!==s.version||dialog.open){decoded.close();return}
      if(!validDimensions(decoded.width,decoded.height)){decoded.close();throw Error()}
      active=s;bitmap=decoded;original=file;
      $('photoTitle').textContent=s.side==='front'?'Edit Front Image':'Edit Back Image';
      $('beforeInfo').textContent=bitmap.width+' × '+bitmap.height+' · '+size(original);
      dialog.showModal();
      dialog.scrollTop=0;
      reset(s.settings);
    }catch{
      if(version===s.version)s.message.textContent='Cannot open this image. Check the format and dimensions.';
    }finally{
      if(version===s.version)s.busy=s.edit.disabled=false;
    }
  }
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
    timer=setTimeout(()=>encode(token,recommended),100);
  }
  async function encode(token,recommended){
    const {w,h,q,format:kind,threshold}=settings();
    const canvas=document.createElement('canvas');
    try{
      if(!validDimensions(w,h))throw Error('Use whole pixels up to 8192 per edge and 16 megapixels.');
      canvas.width=w;canvas.height=h;
      const ctx=canvas.getContext('2d',{willReadFrequently:cut});
      ctx.imageSmoothingQuality='high';
      ctx.drawImage(before,crop.x,crop.y,crop.w,crop.h,0,0,w,h);
      const removed=cut?removeBackground(ctx,w,h,+threshold):0;
      if(kind==='JPEG'){
        ctx.globalCompositeOperation='destination-over';
        ctx.fillStyle='white';ctx.fillRect(0,0,w,h);
      }
      const mime='image/'+kind.toLowerCase();
      const blob=await new Promise(resolve=>canvas.toBlob(resolve,mime,q/100));
      if(token!==generation)return;
      if(!blob||blob.type!==mime)throw Error(kind+' encoding unavailable. Choose another format under Advanced Optimization.');
      if(recommended&&blob.size>limit){
        width.value=Math.max(1,Math.round(w*.82));
        height.value=Math.max(1,Math.round(h*.82));
        schedule(true);
        return;
      }
      preview(after,blob);
      await after.decode();
      if(token!==generation)return;
      const delta=100*(1-blob.size/original.size);
      $('afterInfo').textContent=w+' × '+h+' · '+kind+' · '+size(blob)+' · '+Math.abs(delta).toFixed(1)+'% '+(delta<0?'larger':'smaller');
      status.textContent=blob.size>limit?'Over 2 MB. Reduce dimensions or quality.':
        cut&&removed===w*h?'Entire image removed. Lower the tolerance.':
        kind==='JPEG'?'JPEG uses white instead of transparency.':
        cut&&!removed?'No matching border pixels. Adjust tolerance.':'Changes stay on this device until you save the item.';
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
    bitmap?.close();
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
    lock.checked=true;quality.value=90;format.value='WebP';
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
  function setCrop(x,y,w,h){
    w=clamp(Math.round(w),1,before.width);h=clamp(Math.round(h),1,before.height);
    crop={x:clamp(Math.round(x),0,before.width-w),y:clamp(Math.round(y),0,before.height-h),w,h};
    showCrop();
    naturalSize();
  }
  $('cropZoom').oninput=e=>{
    const w=before.width/e.target.value,h=before.height/e.target.value;
    setCrop(crop.x+(crop.w-w)/2,crop.y+(crop.h-h)/2,w,h);
  };
  let drag;
  bounds.onpointerdown=e=>{
    e.preventDefault();bounds.setPointerCapture(e.pointerId);
    drag={...crop,corner:e.target.dataset.corner,startX:e.clientX,startY:e.clientY};
  };
  bounds.onlostpointercapture=()=>drag=null;
  bounds.onpointermove=e=>{
    if(!drag||!bounds.hasPointerCapture(e.pointerId))return;
    const {x,y,w,h,corner,startX,startY}=drag;
    const dx=(e.clientX-startX)*before.width/stage.clientWidth;
    const dy=(e.clientY-startY)*before.height/stage.clientHeight;
    if(!corner)return setCrop(x+dx,y+dy,w,h);
    const left=corner.endsWith('w'),top=corner.startsWith('n');
    const newW=clamp(w+(left?-dx:dx),1,left?x+w:before.width-x);
    const newH=clamp(h+(top?-dy:dy),1,top?y+h:before.height-y);
    setCrop(left?x+w-newW:x,top?y+h-newH:y,newW,newH);
  };
  bounds.onkeydown=e=>{
    const direction={ArrowUp:[0,-1],ArrowDown:[0,1],ArrowLeft:[-1,0],ArrowRight:[1,0]}[e.key];
    if(!direction)return;
    e.preventDefault();
    const [dx,dy]=direction,{x,y,w,h}=crop;
    if(e.shiftKey)setCrop(x,y,w+dx,h+dy);
    else setCrop(x+dx,y+dy,w,h);
  };
  return {load,ready};
})();
