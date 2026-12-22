/* Exact-format optimizers. The original is always kept when a candidate is not smaller. */
'use strict';
const FootballImages=(()=>{
  const MAX_BYTES=64*1024*1024,MAX_PIXELS=24*1024*1024;
  const equal=(a,b)=>a.length===b.length&&a.every((v,i)=>v===b[i]);
  const join=chunks=>{const out=new Uint8Array(chunks.reduce((n,a)=>n+a.length,0));let p=0;for(const a of chunks){out.set(a,p);p+=a.length}return out};
  const u32=(a,i)=>new DataView(a.buffer,a.byteOffset,a.byteLength).getUint32(i);
  const u16=(a,i)=>a[i]|a[i+1]<<8;
  const tag=(a,i,n=4)=>String.fromCharCode(...a.subarray(i,i+n));
  const typeOf=a=>tag(a,0,6)==='GIF87a'||tag(a,0,6)==='GIF89a'?'image/gif':equal(a.subarray(0,8),new Uint8Array([137,80,78,71,13,10,26,10]))?'image/png':a[0]===255&&a[1]===216?'image/jpeg':tag(a,0)==='RIFF'&&tag(a,8)==='WEBP'?'image/webp':'';
  function pngChunks(a){let i=8,parts=[];while(i+12<=a.length){const n=u32(a,i),end=i+n+12;if(end>a.length)throw Error('Повреждён PNG');parts.push({name:tag(a,i+4),start:i,end,data:a.subarray(i+8,i+8+n)});i=end;if(parts.at(-1).name==='IEND')break}if(parts.at(-1)?.name!=='IEND')throw Error('Повреждён PNG');return parts}
  const crcTable=Uint32Array.from({length:256},(_,i)=>{for(let k=0;k<8;k++)i=(i&1)?0xedb88320^(i>>>1):i>>>1;return i>>>0});
  function pngChunk(name,data){const out=new Uint8Array(data.length+12),view=new DataView(out.buffer);view.setUint32(0,data.length);out.set([...name].map(x=>x.charCodeAt(0)),4);out.set(data,8);let crc=0xffffffff;for(let i=4;i<out.length-4;i++)crc=crcTable[(crc^out[i])&255]^(crc>>>8);view.setUint32(out.length-4,(crc^0xffffffff)>>>0);return out}
  async function optimizePNG(a,chunks){
    if(typeof CompressionStream==='undefined'||typeof DecompressionStream==='undefined'||chunks.some(x=>x.name==='acTL'))return a;
    if(u32(a,16)*u32(a,20)>MAX_PIXELS)return a;
    const idat=chunks.filter(x=>x.name==='IDAT');if(!idat.length)return a;
    const raw=await new Response(new Blob(idat.map(x=>x.data)).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer();
    const data=new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer());
    const out=[];let inserted=false;out.push(a.subarray(0,8));for(const c of chunks){if(c.name==='IDAT'){if(!inserted){out.push(pngChunk('IDAT',data));inserted=true}}else out.push(a.subarray(c.start,c.end))}const tail=chunks.at(-1).end;if(tail<a.length)out.push(a.subarray(tail));const result=join(out);return result.length<a.length?result:a;
  }
  function endSubBlocks(a,p){while(p<a.length){const n=a[p++];if(!n)return p;p+=n}throw Error('Повреждён GIF')}
  // Preserve the original header, palettes, image rectangles, extension blocks,
  // timing, disposal, interlace and loop metadata. Recompress only the index stream.
  async function optimizeGIF(a){
    if(a.length<14)throw Error('Повреждён GIF');let p=13+(a[10]&128?3*(2<< (a[10]&7)):0),start=0,parts=[];
    while(p<a.length){const marker=a[p++];if(marker===0x3b){parts.push(a.subarray(start));const out=join(parts);return out.length<a.length?out:a}
      if(marker===0x21){if(p>=a.length)throw Error('Повреждён GIF');p=endSubBlocks(a,p+1);continue}
      if(marker!==0x2c||p+9>a.length)throw Error('Повреждён GIF');const count=u16(a,p+4)*u16(a,p+6),flags=a[p+8];p+=9+(flags&128?3*(2<<(flags&7)):0);if(p>=a.length||!count)throw Error('Повреждён GIF');const end=endSubBlocks(a,p+1);
      if(count<=MAX_PIXELS){const data=new Uint8Array(count);GifReaderLZWOutputIndexStream(a.subarray(p,end),0,data,count);const encoded=[];const size=GifWriterOutputLZWCodeStream(encoded,0,a[p],data);if(size<end-p){const packed=Uint8Array.from(encoded.slice(0,size));const check=new Uint8Array(count);GifReaderLZWOutputIndexStream(packed,0,check,count);if(equal(data,check)){parts.push(a.subarray(start,p),packed);start=end}}}
      p=end;await new Promise(resolve=>setTimeout(resolve,0));
    }throw Error('Повреждён GIF');
  }
  function webpChunks(a){let p=12,parts=[];while(p+8<=a.length){const n=new DataView(a.buffer,a.byteOffset+p+4,4).getUint32(0,true);if(p+8+n>a.length)break;parts.push(tag(a,p));p+=8+n+(n&1)}return parts}
  function fileData(file){return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(Error('Не удалось прочитать изображение'));reader.readAsDataURL(file)})}
  async function decode(blob){const url=URL.createObjectURL(blob);try{return await new Promise((res,rej)=>{const image=new Image();image.onload=()=>res(image);image.onerror=()=>rej(Error('Не удалось открыть изображение'));image.src=url})}finally{URL.revokeObjectURL(url)}}
  function pixels(image){const w=image.naturalWidth,h=image.naturalHeight;if(!w||!h||w*h>MAX_PIXELS||w>16383||h>16383)return null;const c=document.createElement('canvas');c.width=w;c.height=h;const ctx=c.getContext('2d',{willReadFrequently:true});ctx.drawImage(image,0,0);return ctx.getImageData(0,0,w,h)}
  let encoder;
  const codecBase=typeof document!=='undefined'&&document.currentScript?.src?new URL('image-codec/',document.currentScript.src):null;
  async function losslessWebP(image,limit){if(!codecBase)return null;const input=pixels(image);if(!input)return null;const [module,options]=await Promise.all([encoder||(encoder=import(new URL('webp_enc.js',codecBase).href).then(m=>m.default())),import(new URL('webp-options.js',codecBase).href)]);const result=module.encode(input.data,input.width,input.height,{...options.defaultOptions,lossless:1,exact:1,quality:90,method:4});if(!result||result.length>=limit)return null;const bytes=Uint8Array.from(result),check=pixels(await decode(new Blob([bytes],{type:'image/webp'})));return check&&input.width===check.width&&input.height===check.height&&equal(input.data,check.data)?bytes:null}
  async function optimize(file){
    if(file.size>MAX_BYTES)throw Error('Этот файл больше 64 МБ. Выберите меньший файл.');
    const a=new Uint8Array(await file.arrayBuffer());let type=typeOf(a);if(!type)throw Error('Поддерживаются PNG, JPEG, WebP и GIF');
    const image=await decode(new Blob([a],{type}));let best=a,bestType=type;
    try{
      if(type==='image/gif')best=await optimizeGIF(a);
      else{
        let allowWebp=true;
        if(type==='image/png'){const chunks=pngChunks(a);best=await optimizePNG(a,chunks);allowWebp=!chunks.some(c=>['acTL','iCCP','cHRM','gAMA','cICP','eXIf','sBIT'].includes(c.name))&&a[24]===8;}
        else if(type==='image/webp')allowWebp=!webpChunks(a).some(x=>['ANIM','ANMF','ICCP','EXIF'].includes(x));
        else if(type==='image/jpeg'){// Keep ICC profiles and EXIF metadata intact rather than changing colour/orientation.
          allowWebp=!new TextDecoder('latin1').decode(a).includes('ICC_PROFILE')&&!new TextDecoder('latin1').decode(a).includes('Exif\0\0');}
        if(allowWebp){const candidate=await losslessWebP(image,best.length);if(candidate){best=candidate;bestType='image/webp'}}
      }
    }catch(error){console.warn('Изображение оставлено в исходном качестве:',error);}
    return {data:await fileData(new Blob([best],{type:bestType})),originalBytes:a.length,bytes:best.length,type:bestType};
  }
  return {optimize,optimizeGIF,optimizePNG,pngChunks,typeOf};
})();
