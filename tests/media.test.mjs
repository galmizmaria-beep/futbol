import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {deflateSync,inflateSync} from 'node:zlib';
import vm from 'node:vm';
const read=name=>readFileSync(new URL('../'+name,import.meta.url),'utf8');
const ctx=vm.createContext({Blob,Response,CompressionStream,DecompressionStream,TextDecoder,setTimeout,console});
vm.runInContext(read('assets/gif-lzw.js')+'\n'+read('assets/image-optimizer.js'),ctx);
const opt=vm.runInContext('FootballImages',ctx);
const arr=a=>Array.from(a);
function inefficientGif(){
  // GIF89a, 2-colour table, looping extension and two distinct frames with transparency/delay.
  const w=32,h=24,header=[71,73,70,56,57,97,w,0,h,0,0x80,0,0,0,0,0,240,40,20];
  const loop=[0x21,0xff,11,...Buffer.from('NETSCAPE2.0'),3,1,2,0,0];
  const frames=[];
  for(let f=0;f<2;f++){
    const gce=[0x21,0xf9,4,0x09,7+f*10,0,0,0];const descriptor=[0x2c,0,0,0,0,w,0,h,0,0];
    const pixels=Uint8Array.from({length:w*h},(_,i)=>(i%w>f*4&&i%w<18?1:0));
    // Emit a clear code before every pixel (valid, deliberately inefficient LZW).
    let word=0,shift=0,bytes=[];function emit(code){word|=code<<shift;shift+=3;while(shift>=8){bytes.push(word&255);shift-=8;word>>=8}}
    for(const i of pixels){emit(4);emit(i)}emit(5);if(shift)bytes.push(word&255);
    const block=[2];for(let i=0;i<bytes.length;i+=255){const b=bytes.slice(i,i+255);block.push(b.length,...b)}block.push(0);
    frames.push({gce,descriptor,block,pixels});
  }
  return {bytes:Uint8Array.from([...header,...loop,...frames.flatMap(f=>[...f.gce,...f.descriptor,...f.block]),0x3b]),frames,header,loop};
}
function extractGIF(a){const result=[];let p=19;while(a[p]!==0x3b){const start=p,mark=a[p++];if(mark===0x21){p++;while(a[p])p+=a[p]+1;p++;result.push({extension:arr(a.subarray(start,p))});continue}assert.equal(mark,0x2c);const w=a[p+4]+a[p+5]*256,h=a[p+6]+a[p+7]*256;p+=9;const stream=p++;while(a[p])p+=a[p]+1;p++;const pixels=new Uint8Array(w*h);ctx.GifReaderLZWOutputIndexStream(a.subarray(stream,p),0,pixels,w*h);result.push({descriptor:arr(a.subarray(start,stream)),pixels:arr(pixels)})}return result}
test('GIF lossless LZW optimization shrinks inefficient animation and preserves index pixels, all frame metadata and loop',async()=>{
  const {bytes}=inefficientGif();const optimized=await opt.optimizeGIF(bytes);assert(optimized.length<bytes.length);assert.deepEqual(extractGIF(optimized),extractGIF(bytes));assert.deepEqual(arr(optimized.subarray(0,19)),arr(bytes.subarray(0,19)));assert.equal(await opt.optimizeGIF(optimized).then(x=>x.length),optimized.length);
});
function pngChunk(type,data){const header=Buffer.alloc(8);header.writeUInt32BE(data.length);header.write(type,4);let crc=0xffffffff;for(const b of Buffer.concat([header.subarray(4),data])){crc^=b;for(let i=0;i<8;i++)crc=(crc&1)?0xedb88320^(crc>>>1):crc>>>1}const tail=Buffer.alloc(4);tail.writeUInt32BE((crc^0xffffffff)>>>0);return Buffer.concat([header,data,tail])}
test('PNG recompresses exact filtered scanlines without changing transparency or metadata',async()=>{
  const raw=Buffer.alloc(64*(64*4+1));for(let i=0;i<raw.length;i++)raw[i]=i%5;const hdr=Buffer.alloc(13);hdr.writeUInt32BE(64,0);hdr.writeUInt32BE(64,4);hdr[8]=8;hdr[9]=6;
  const png=Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),pngChunk('IHDR',hdr),pngChunk('tEXt',Buffer.from('Name\0Football')),pngChunk('IDAT',deflateSync(raw,{level:0})),pngChunk('IEND',Buffer.alloc(0))]);
  const optimized=await opt.optimizePNG(png,opt.pngChunks(png));assert(optimized.length<png.length);const chunks=opt.pngChunks(optimized);assert.deepEqual(inflateSync(Buffer.concat(chunks.filter(c=>c.name==='IDAT').map(c=>c.data))),raw);assert.deepEqual(Buffer.from(chunks[1].data),Buffer.from('Name\0Football'));assert.equal(chunks[0].data[9],6);
});
test('GIF and PNG optimizers are in editor but not required by the exported game; keeper background is not covered',()=>{
 const index=read('index.html'),runtime=read('assets/export-runtime.js');assert.match(index,/image-optimizer\.js/);assert.match(index,/goalBackdrop/);assert.match(runtime,/has-keeper-background \.keeper-mode\{background:transparent\}/);assert.match(runtime,/gm\.goalBackdrop&&gm\.goal/);
});
