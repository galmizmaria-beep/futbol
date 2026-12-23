'use strict';
// Standalone editor export tools: compress real HTML, not just whitespace.
const FootballExport=(()=>{
  const encodeText=s=>new TextEncoder().encode(s);
  function escapeAttr(s){return String(s).replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;').replace(/>/g,'&gt;')}
  function iframe(html){return `<iframe srcdoc="${escapeAttr(html)}" style="display:block;width:100%;height:100%;border:0;margin:0;padding:0;background:transparent" allowfullscreen></iframe>`}
  function base64(bytes){let chunks=[];for(let i=0;i<bytes.length;i+=0x6000)chunks.push(btoa(String.fromCharCode(...bytes.subarray(i,i+0x6000))));return chunks.join('')}
  function size(str){const n=encodeText(str).length;return new Intl.NumberFormat('ru-RU').format(str.length)+' симв. · '+(n/1024/1024).toFixed(2)+' МБ'}
  async function compact(html){
    if(typeof CompressionStream==='undefined'||typeof DecompressionStream==='undefined')return {html,optimized:false};
    try{
      const bytes=new Uint8Array(await new Response(new Blob([encodeText(html)]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer());
      const payload=base64(bytes);
      // A regular HTML file / Genially srcdoc expands into the original exact document.
      // No server or network is needed for decompression; the ordinary export remains available.
      const zipped=`<!doctype html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Футбол</title></head><body style="background:#071b15;color:white;font:16px system-ui;display:grid;place-items:center;min-height:100vh;margin:0"><p id="load">Загрузка игры…</p><script>(async()=>{try{if(typeof DecompressionStream==='undefined')throw Error('unsupported');const b=Uint8Array.from(atob('${payload}'),c=>c.charCodeAt(0));const h=await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).text();document.open();document.write(h);document.close()}catch(e){document.getElementById('load').textContent='Не удалось распаковать игру. Используйте обычный HTML или обычный код Genially.'}})();<\/script></body></html>`;
      return iframe(zipped).length<iframe(html).length?{html:zipped,optimized:true}:{html,optimized:false};
    }catch{return {html,optimized:false}}
  }
  // The lightweight student version has no need for artwork assigned to another mode.
  // The teacher's full project is never mutated. Active scenery, title and finals remain exact.
  function lightProject(data){
    const media={...data.media},keep=new Set(data.mode==='field'?['fieldBackground','teamKeeper','fieldKeeper']:data.mode==='catch'?['catchBackground','catchOpponent','catchBall','catchGloves']:['keeperBackground','keeper','goal']);
    for(const k of ['fieldBackground','teamKeeper','fieldKeeper','keeperBackground','keeper','goal','catchBackground','catchOpponent','catchBall','catchGloves'])if(!keep.has(k))media[k]='';
    const players=data.mode==='field'?data.players:(data.players||[]).map(p=>({...p,asset:''}));
    const titleScreen=data.titleScreen?.enabled?data.titleScreen:{...data.titleScreen,cover:'',playAsset:''};
    return {...data,media,players,titleScreen};
  }
  function publicIframe(url){try{const u=new URL(url);if(u.protocol!=='https:')return '';return `<iframe src="${escapeAttr(u.href)}" style="display:block;width:100%;height:100%;border:0" allowfullscreen></iframe>`}catch{return ''}}
  let busy=false,latest=null;
  async function prepare(action){
    if(busy||!mediaReady())return;busy=true;const app=$('#app');if(app)app.inert=true;
    try{
      const html=exportHtml(),standard=iframe(html);toast('Подготовка кода игры…');const candidate=exportHtml(lightProject(project));let packed=await compact(candidate);if(iframe(packed.html).length>=standard.length)packed={html,optimized:false};else packed.optimized=true;const light=iframe(packed.html);
      latest={html,standard,light,packed:packed.html,optimized:packed.optimized};
      const doAction=()=>{if(action==='html'){dl(html,safeName()+'.html','text/html');return}const showLight=action==='light';$('#dialogTitle').textContent=showLight?'Облегчённый код Genially':'Код для Genially';$('#dialogText').textContent=showLight?(packed.optimized?'Выгрузка только используемых игровых изображений и сжатие без потерь. При несовместимости выберите обычный код.':'Надёжно уменьшить код не получилось; оставлен обычный вариант.')+' Обычный: '+size(standard)+'. Облегчённый: '+size(light)+'.':'Вставьте iframe в Genially. Размер: '+size(standard)+'.';$('#exportCode').value=showLight?light:standard;$('#copyStatus').textContent='';const byUrl=$('#publicIframeBtn');if(byUrl){const code=publicIframe(project.publicUrl);byUrl.hidden=!code;byUrl.onclick=()=>{$('#exportCode').value=code;$('#copyStatus').textContent='Короткий iframe по вашему опубликованному адресу (для работы нужен интернет).';}}$('#exportDialog').showModal()};
      if(app)app.inert=false;if(typeof TeacherTools!=='undefined')TeacherTools.openPreflight(doAction,{HTML:html,'Код Genially':standard,'Облегчённый код':light});else doAction();
    }catch(e){toast(e?.message||'Не удалось подготовить экспорт. Сохраните JSON и попробуйте ещё раз.')}finally{busy=false;if(app)app.inert=false}
  }
  function bind(){
    $('#htmlBtn').onclick=()=>prepare('html');$('#minifyBtn').onclick=()=>prepare('light');$('#embedBtn').onclick=()=>prepare('embed');
    $('#downloadLight').onclick=()=>{if(latest)dl(latest.packed,safeName()+'-light.html','text/html')};
    $('#copyCode').onclick=async()=>{const el=$('#exportCode');try{await navigator.clipboard.writeText(el.value);$('#copyStatus').textContent='Код скопирован'}catch{el.focus();el.select();$('#copyStatus').textContent='Нажмите Ctrl+C (на Mac Cmd+C), чтобы скопировать выбранный код.'}};
  }
  return {iframe,compact,size,lightProject,publicIframe,bind};
})();
