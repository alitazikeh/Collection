// Browser-only fallback for canvases that export PNG instead of WebP.
// @jsquash/webp 1.5.0, non-SIMD build for compatibility. No image data leaves this worker's device.
const resource = name => new URL('?edit=1&asset='+name,self.location.href).href;
const modules = Promise.all([import(resource('webp_enc.js')),import(resource('meta.js'))]);

let encoder;
self.onmessage = async ({data:{pixels,width,height,quality}}) => {
  try {
    const [{default:createEncoder},{defaultOptions}] = await modules;
    encoder ??= await createEncoder({
      locateFile: () => resource('webp_enc.wasm')
    });
    const bytes = encoder.encode(pixels,width,height,{...defaultOptions,quality});
    if (!bytes?.length) throw Error();
    self.postMessage(new Blob([bytes],{type:'image/webp'}));
  } catch {
    self.postMessage(null);
  }
};
