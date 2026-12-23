'use strict';
// Editor-only tools. The student runtime never includes this module or the library.
const TeacherTools=(()=>{
  const names={field:'Поле',keeper:'Вратарь',catch:'Поймай мяч!'};
  const jsonClone=x=>JSON.parse(JSON.stringify(x));
  const types={single:'single','один ответ':'single','один':'single',multiple:'multiple','множественный выбор':'multiple','несколько':'multiple',text:'text','ввод ответа':'text','ввод':'text',oral:'oral','устный ответ':'oral','устный':'oral',order:'order','расставить по порядку':'order','порядок':'order'};
  function parseRows(input,delimiter){
    const rows=[];let row=[],cell='',quoted=false;
    for(let i=0;i<input.length;i++){const c=input[i];if(c==='"'&&(quoted||cell==='')){if(quoted&&input[i+1]==='"'){cell+='"';i++}else quoted=!quoted}
      else if(c===delimiter&&!quoted){row.push(cell.trim());cell=''}
      else if((c==='\n'||c==='\r')&&!quoted){if(c==='\r'&&input[i+1]==='\n')i++;row.push(cell.trim());if(row.some(Boolean))rows.push(row);row=[];cell=''}
      else cell+=c}
    if(quoted)throw Error('Незакрытые кавычки');row.push(cell.trim());if(row.some(Boolean))rows.push(row);return rows;
  }
  function parseBatch(input){
    const source=String(input||'').replace(/^\uFEFF/,'').trim();if(!source)return {questions:[],errors:['Нет строк для импорта.']};
    const first=source.split(/\r?\n/)[0];const delimiter=first.includes('\t')?'\t':first.includes(';')?';':',';
    let rows;try{rows=parseRows(source,delimiter)}catch(e){return {questions:[],errors:[e.message]}}
    const aliases=[['тип','type'],['вопрос','question','текст','text'],['варианты','options'],['ключ','correct','ответ','answers'],['пояснение','explanation'],['баллы','points'],['подсказка','hint']];
    let columns=[0,1,2,3,4,5,6],lineOffset=1;
    const header=rows[0].map(x=>x.toLowerCase()),index=aliases[1].map(x=>header.indexOf(x)).find(x=>x>=0);
    if(index!==undefined&&header.some(x=>aliases[0].includes(x))){columns=aliases.map(a=>a.map(x=>header.indexOf(x)).find(x=>x>=0)??-1);rows.shift();lineOffset=2}
    const questions=[],errors=[];
    if(rows.length>500)return {questions,errors:['Не более 500 строк за один импорт. Разделите таблицу на части.']};
    rows.forEach((row,i)=>{
      const [typeRaw,prompt,opts,key,explanation,pointsRaw,hint]=columns.map(n=>row[n]||'');
      const type=types[typeRaw.toLowerCase()],options=opts.split('|').map(v=>v.trim()).filter(Boolean),accepted=type==='text'?key.split('|').map(v=>v.trim()).filter(Boolean):[];
      const keys=key.split(/[,|\s]+/).filter(Boolean).map(Number),points=pointsRaw===''?100:Number(pointsRaw);
      const issues=[];
      if(!type)issues.push('неизвестный тип');
      if(!prompt.trim())issues.push('нет вопроса');
      if(!Number.isFinite(points)||points<0||points>100000)issues.push('некорректные баллы');
      if(['single','multiple','order'].includes(type)&&options.length<2)issues.push('укажите не менее двух вариантов');
      if(['single','multiple'].includes(type)&&(keys.length<1||(type==='single'&&keys.length!==1)||new Set(keys).size!==keys.length||keys.some(k=>!Number.isInteger(k)||k<1||k>options.length)))issues.push('ключ должен содержать номера верных вариантов'+(type==='single'?' (один номер)':''));
      if(type==='text'&&!accepted.length)issues.push('укажите допустимые ответы');
      if(type==='oral'&&!explanation)issues.push('для устного ответа нужен образец в пояснении');
      if(issues.length){errors.push('Строка '+(i+lineOffset)+': '+issues.join('; '));return}
      questions.push({type,text:prompt,options:options.map((text,j)=>({text,correct:keys.includes(j+1)&&type!=='order'})),accepted,explanation,hint,points});
    });
    if(!questions.length&&!errors.length)errors.push('В таблице нет заданий.');
    return {questions,errors};
  }
  function activeQuestions(data){
    const all=Array.isArray(data.questions)?data.questions:[];
    if(data.mode!=='field'){const ids=data.mode==='catch'?data.catchQuestionIds:data.keeperQuestionIds;return (ids||[]).map(id=>all.find(q=>q.id===id)).filter(Boolean)}
    const ids=new Set([...(data.keeperQuestionIds||[]),...(data.catchQuestionIds||[])]);
    return all.filter(q=>!ids.has(q.id));
  }
  function buildProjectWarnings(data){
    const warnings=[],qs=activeQuestions(data),m=data.media||{};
    if(!String(data.meta?.title||'').trim())warnings.push('У проекта нет названия.');
    if(!qs.length)warnings.push('Нет заданий для выбранного режима.');
    const find=key=>qs.find(q=>q.id===key);
    qs.forEach((q,i)=>{
      const issues=[],options=q.options||[],kind=q.type;
      if(!String(q.text||'').trim())issues.push('пустой вопрос');
      if(!['single','multiple','text','oral','order'].includes(kind))issues.push('неизвестный формат');
      if(['single','multiple','order'].includes(kind)&&(options.length<2||options.some(o=>!String(o.text||'').trim())))issues.push('не хватает вариантов ответа либо есть пустой вариант');
      if(kind==='single'&&options.filter(o=>o.correct).length!==1)issues.push('отметьте ровно один верный ответ');
      if(kind==='multiple'&&!options.some(o=>o.correct))issues.push('отметьте хотя бы один верный ответ');
      if(kind==='text'&&!(q.accepted||[]).some(a=>String(a).trim()))issues.push('нет допустимых ответов');
      if(kind==='oral'&&!String(q.explanation||'').trim())issues.push('нет образца устного ответа');
      if(!Number.isFinite(Number(q.points))||Number(q.points)<0)issues.push('недопустимые баллы');
      if(issues.length)warnings.push('Задание '+(i+1)+': '+issues.join('; ')+'.');
    });
    if(data.mode==='field'){
      const players=Array.isArray(data.players)?data.players:[];
      if(players.length<2)warnings.push('В режиме «Поле» нужно не менее двух игроков для передачи мяча.');
      if(!m.fieldKeeper)warnings.push('Не загружен вратарь соперника. Для завершения игры голом добавьте его.');
      if(m.fieldKeeper&&players.length){
        const ordered=data.fieldPassMode==='ordered';
        const targets=ordered?orderedPlayers(data).slice(-1):players;
        if(!targets.some(p=>canShootFrom(p,m))){
          const who=ordered?'Последний игрок №'+(players.indexOf(targets[0])+2)+' слишком далеко от ворот.':'Все игроки слишком далеко от ворот.';
          warnings.push(who+' Удар невозможен. Передвиньте '+(ordered?'этого игрока':'хотя бы одного игрока')+' ближе к вратарю соперника.');
        }
      }
      players.forEach((p,i)=>{if(!find(p.questionId))warnings.push('У игрока №'+(i+2)+' нет задания этого режима.');if(!Number.isFinite(p.x)||!Number.isFinite(p.y))warnings.push('У игрока №'+(i+2)+' некорректные координаты.');});
      const attached=new Set(players.map(p=>p.questionId));if(qs.some(q=>!attached.has(q.id)))warnings.push('Есть вопросы, не закреплённые за игроками: они могут не появиться в игре.');
    }
    if(data.mode==='keeper'){
      const rect=['goalHitX','goalHitY','goalHitW','goalHitH'];
      if(rect.some(k=>!Number.isFinite(m[k]))||!(m.goalHitW>0&&m.goalHitH>0)||m.goalHitX+m.goalHitW/2<0||m.goalHitX-m.goalHitW/2>100||m.goalHitY+m.goalHitH/2<0||m.goalHitY-m.goalHitH/2>100)warnings.push('Проверьте игровую область ворот: попадание может быть недостижимым.');
      if(!m.goal&&!m.goalBackdrop)warnings.push('Не указано изображение ворот. Проверьте стандартные ворота перед игрой.');
    }
    return warnings;
  }
  function formatSize(value){let n=typeof value==='number'?value:new Blob([String(value??'')]).size;if(n<1024)return n+' Б';if(n<1048576)return (n/1024).toFixed(1)+' КБ';return (n/1048576).toFixed(2)+' МБ'}
  function openPreflight(action,content={}){
    if(!mediaReady())return;
    const warnings=buildProjectWarnings(project),d=$('#teacherPreflight'),size=typeof content==='string'?{Код:content}:content;
    if(!d){action();return}
    $('#preflightWarnings').innerHTML=warnings.length?'<ul>'+warnings.map(w=>'<li>'+esc(w)+'</li>').join('')+'</ul>':'<p>Проверка пройдена: замечаний нет.</p>';
    $('#preflightSize').textContent=Object.entries(size).map(([k,v])=>k+': '+formatSize(v)).join(' · ');
    $('#preflightContinue').onclick=()=>{d.close();action()};
    if(d.open)d.close();d.showModal();
  }
  function addBatch(questions){
    const mode=project.mode;if(!questions.length)return;
    const current=project.questions;
    const built=questions.map(q=>({...jsonClone(q),id:uid(),options:q.options.map(o=>({...o,id:uid()}))}));
    current.push(...built);
    if(mode==='keeper'){project.keeperQuestionIds.push(...built.map(q=>q.id));project.keeperQuestionId=project.keeperQuestionIds[0]}
    else if(mode==='catch'){project.catchQuestionIds??=[];project.catchQuestionIds.push(...built.map(q=>q.id))}
    else {
      const field=project.players;const base=field.length,bounds=Math.max(2,Math.ceil(Math.sqrt(base+built.length)));
      built.forEach((q,i)=>{const index=base+i,p=player(index);p.questionId=q.id;p.x=13+(index%bounds)*70/Math.max(1,bounds-1);p.y=17+Math.floor(index/bounds)*65/Math.max(1,Math.ceil((base+built.length)/bounds)-1);p.size=clamp(470/bounds,40,90);field.push(p)});
      activeQ=built[0].id;
    }
    sync();renderPlayers();renderQuestions();renderKeeperTaskEditor();if(typeof renderCatchTaskEditor==='function')renderCatchTaskEditor();reset();changed();
  }
  function openBatch(){
    const d=$('#teacherBatch');$('#teacherBatchInput').value='';$('#teacherBatchMode').textContent=names[project.mode]||project.mode;$('#teacherBatchPreview').textContent='';$('#teacherBatchApply').disabled=true;
    const preview=()=>{const result=parseBatch($('#teacherBatchInput').value);$('#teacherBatchPreview').innerHTML=(result.errors.length?'<ul class="teacher-errors">'+result.errors.map(e=>'<li>'+esc(e)+'</li>').join('')+'</ul>':'')+'<p>Готово к добавлению: '+result.questions.length+'</p>'+result.questions.slice(0,40).map(q=>'<p><b>'+esc(q.text)+'</b> '+esc(q.type)+' · '+q.points+' б. · '+esc(q.options.filter(o=>o.correct).map(o=>o.text).join(', ')||q.accepted.join(', ')||q.explanation)+'</p>').join('');$('#teacherBatchApply').disabled=!!result.errors.length||!result.questions.length;return result};
    $('#teacherBatchInput').oninput=()=>{$('#teacherBatchApply').disabled=true;$('#teacherBatchPreview').textContent='Нажмите «Проверить строки».'};
    $('#teacherBatchCheck').onclick=preview;$('#teacherBatchApply').onclick=()=>{const r=preview();if(r.errors.length||!r.questions.length)return;addBatch(r.questions);d.close();toast('Добавлено заданий: '+r.questions.length)};d.showModal();
  }

  // Saved library snapshots have their own database. They never share the active draft key.
  let libraryDB;function getLibrary(){if(libraryDB)return libraryDB;if(typeof indexedDB==='undefined')return Promise.reject(Error('Библиотека недоступна без IndexedDB.'));
    libraryDB=new Promise((resolve,reject)=>{const req=indexedDB.open('football-project-library-v1',1);req.onupgradeneeded=()=>{if(!req.result.objectStoreNames.contains('snapshots'))req.result.createObjectStore('snapshots',{keyPath:'id'})};req.onsuccess=()=>{const db=req.result;db.onversionchange=()=>{db.close();libraryDB=null};resolve(db)};req.onerror=()=>reject(req.error);req.onblocked=()=>reject(Error('Библиотека открыта в другой вкладке.'))}).catch(e=>{libraryDB=null;throw e});return libraryDB}
  async function libraryTx(mode,callback){const db=await getLibrary();return new Promise((resolve,reject)=>{const tx=db.transaction('snapshots',mode),req=callback(tx.objectStore('snapshots'));tx.oncomplete=()=>resolve(req?.result);tx.onabort=tx.onerror=()=>reject(tx.error||req?.error||Error('Не удалось записать библиотеку.'))})}
  function snapshot(title,data){return {id:uid(),title:String(title||'Без названия').slice(0,160),updated:Date.now(),mode:data.mode,json:JSON.stringify(data)}}
  const saveSnapshot=(title,data)=>libraryTx('readwrite',s=>s.add(snapshot(title,data)));
  const listSnapshots=()=>libraryTx('readonly',s=>s.getAll());
  function openLibrary(){
    const d=$('#teacherLibrary'),rows=$('#teacherLibraryRows'),status=$('#teacherLibraryStatus');
    $('#teacherLibraryName').value=project.meta.title||'Мой урок';let busy=false;
    const report=e=>{status.textContent=e?.message||String(e)};
    async function refresh(){let items=await listSnapshots();items.sort((a,b)=>b.updated-a.updated);rows.innerHTML=items.length?items.map(item=>'<article class="teacher-library-row"><div><b>'+esc(item.title)+'</b><small>'+esc(names[item.mode]||item.mode)+' · '+esc(new Date(item.updated).toLocaleString('ru-RU'))+' · '+formatSize(item.json)+'</small></div><div><button data-library-action="open" data-id="'+esc(item.id)+'">Открыть</button><button data-library-action="download" data-id="'+esc(item.id)+'">Скачать</button><button data-library-action="delete" data-id="'+esc(item.id)+'">Удалить</button></div></article>').join(''):'<p>Сохранённых копий пока нет.</p>'}
    $('#teacherLibrarySave').onclick=async()=>{if(busy||!mediaReady())return;busy=true;try{await saveSnapshot($('#teacherLibraryName').value,project);status.textContent='Создана отдельная копия. Активный черновик не изменён.';await refresh()}catch(e){report(e)}finally{busy=false}};
    rows.onclick=async e=>{const b=e.target.closest('[data-library-action]');if(!b||busy)return;busy=true;try{const item=await libraryTx('readonly',s=>s.get(b.dataset.id));if(!item)throw Error('Копия не найдена.');
      if(b.dataset.libraryAction==='delete'){if(!confirm('Удалить копию «'+item.title+'» из библиотеки? Активный проект останется.'))return;await libraryTx('readwrite',s=>s.delete(item.id));await refresh()}
      if(b.dataset.libraryAction==='download')dl(item.json,(item.title.replace(/[^\p{L}\p{N}_-]+/gu,'-')||'football')+'.football-project.json','application/json');
      if(b.dataset.libraryAction==='open'){
        const data=parseProject(item.json);if(!confirm('Открыть «'+item.title+'»? Текущий проект будет сохранён отдельной копией.'))return;
        if(mediaRequests.size)throw Error('Дождитесь загрузки изображений перед переключением.');
        await saveSnapshot((project.meta.title||'Без названия')+' (до переключения)',project);
        ++loadSequence;openProject(data);pendingDraft=history[0];++draftRevision;d.close();if(await flushDraft())toast('Проект открыт из библиотеки. Предыдущий сохранён отдельной копией.');
      }
    }catch(error){report(error)}finally{busy=false}};
    status.textContent='';rows.textContent='Загрузка…';d.showModal();refresh().catch(report);
  }
  function bind(){const batch=$('#teacherBatchBtn'),lib=$('#teacherLibraryBtn'),preflight=$('#teacherCheckBtn');if(batch)batch.onclick=openBatch;if(lib)lib.onclick=()=>mediaReady()&&openLibrary();if(preflight)preflight.onclick=()=>mediaReady()&&openPreflight(()=>{}, {Проект:JSON.stringify(project),HTML:exportHtml()})}
  return {parseBatch,buildProjectWarnings,formatSize,openPreflight,openBatch,openLibrary,addBatch,bind,activeQuestions};
})();
function bindTeacherTools(){TeacherTools.bind()}
