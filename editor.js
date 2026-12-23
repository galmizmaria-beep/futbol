'use strict';
function qInput(e){const q=qActive(),x=e.target;if(!q||!$('#questionEditor'))return;if(x.id==='questionType'){q.type=x.value;
  if(q.type==='single'){const chosen=q.options.find(o=>o.correct)||q.options[0];q.options.forEach(o=>o.correct=o===chosen)}
  if(q.type==='order')q.options.forEach(o=>o.correct=false);renderQEditor()}else if(x.id==='questionText'){q.text=x.value;$('#mathQuestionPreview').textContent=q.text;math($('#mathQuestionPreview'))}else if(x.id==='questionPoints')q.points=+x.value||0;else if(x.id==='questionHint')q.hint=x.value;else if(x.id==='questionExplanation')q.explanation=x.value;else if(x.id==='acceptedAnswers')q.accepted=x.value.split('\n').filter(Boolean);else if(x.classList.contains('option-text'))q.options[+x.dataset.i].text=x.value;else if(x.classList.contains('correct-toggle')){if(q.type==='single')q.options.forEach((o,i)=>o.correct=i===+x.dataset.i);else q.options[+x.dataset.i].correct=x.checked;renderQEditor()}changed(false);if(G.previewQuestionId===q.id){G.task=true;renderGame()}}
function qClick(e){const q=qActive();if(!q)return;const m=e.target.closest('[data-math]');if(m){const t=$('#questionText'),ins=`$${m.dataset.math}$`,a=t.selectionStart??t.value.length,b=t.selectionEnd??a;t.value=t.value.slice(0,a)+ins+t.value.slice(b);q.text=t.value;renderQEditor();changed();return}if(e.target.id==='addOption'){q.options.push({id:uid(),text:`Вариант ${q.options.length+1}`,correct:false});renderQEditor();changed();return}const rm=e.target.closest('.remove-option');if(rm){q.options.splice(+rm.dataset.i,1);renderQEditor();changed();return}if(e.target.id==='deleteQuestion'){project.questions=project.questions.filter(x=>x.id!==q.id);project.players.forEach(p=>{if(p.questionId===q.id)p.questionId=null});ensure();activeQ=fieldQuestions()[0]?.id||null;renderPlayers();renderQuestions();changed();return}if(e.target.id==='duplicateQuestion'){const c=JSON.parse(JSON.stringify(q));c.id=uid();c.options=c.options.map(o=>({...o,id:uid()}));project.questions.splice(project.questions.indexOf(q)+1,0,c);activeQ=c.id;renderPlayers();renderQuestions();changed();return}if(e.target.id==='moveQuestionLeft'||e.target.id==='moveQuestionRight'){const list=fieldQuestions(),i=list.indexOf(q),next=list[i+(e.target.id.endsWith('Left')?-1:1)];
  if(next){
    const from=project.questions.indexOf(q),to=project.questions.indexOf(next);
    [project.questions[from],project.questions[to]]=[next,q];renderPlayers();renderQuestions();changed();
  }
}}
function selectPlayerForEdit(id){const p=project.players.find(x=>x.id===id);if(!p)return;G.editPlayer=id;G.editFieldKeeper=false;G.task=false;G.previewQuestionId=null;$$('.editor-tabs button').forEach(x=>x.classList.toggle('active',x.dataset.tab==='players'));$$('.tab-panel').forEach(x=>x.classList.toggle('active',x.dataset.panel==='players'));renderPlayers();renderGame();requestAnimationFrame(()=>document.querySelector('[data-player-card="'+CSS.escape(id)+'"]')?.scrollIntoView({block:'nearest'}))}
function mediaReady(){
  if(!mediaRequests.size)return true;
  toast('Идёт обработка изображений. Дождитесь завершения и повторите действие.');
  return false;
}
function safeName(){return(project.meta.title||'football-game').trim().replace(/[^a-zа-яё0-9_-]+/gi,'-').replace(/^-|-$/g,'')||'football-game'}
function dl(content,name,type){const b=new Blob([content],{type}),u=URL.createObjectURL(b),a=document.createElement('a');a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)}
// The editor stores only inactive profiles here; the active profile stays at the
// existing top level (legacy JSON remains importable). Student exports never
// contain other modes' saved profiles or their unused artwork.
const EDITOR_MODES=['field','keeper','catch'];
const MODE_MEDIA={
  field:['fieldBackground','teamKeeper','fieldKeeper','teamKeeperX','teamKeeperY','teamKeeperSize','fieldKeeperX','fieldKeeperY','fieldKeeperSize','fieldMarkX','fieldMarkY','fieldMarkW','fieldMarkH'],
  keeper:['keeper','keeperBackground','goal','goalBackdrop','goalX','goalY','goalW','goalH','goalHitX','goalHitY','goalHitW','goalHitH','keeperX','keeperY','keeperSize','ballX','ballY','ballSize','geometryResponsive'],
  catch:['catchBackground','catchOpponent','catchGloves','catchBall']
};
function activeModeIds(data,mode){
  const keeper=new Set([...(data.keeperQuestionIds||[]),...(data.keeperQuestionId?[data.keeperQuestionId]:[])]),caught=new Set(data.catchQuestionIds||[]);
  return mode==='keeper'?keeper:mode==='catch'?caught:new Set((data.questions||[]).filter(q=>!keeper.has(q.id)&&!caught.has(q.id)).map(q=>q.id));
}
function studentModeProject(data){
  const {modeStates,lastEditedMode,...active}=data;
  const mode=active.mode,ids=activeModeIds(active,mode),media={...active.media};
  for(const other of EDITOR_MODES)if(other!==mode)for(const key of MODE_MEDIA[other])if(typeof media[key]==='string')media[key]='';
  const questions=(active.questions||[]).filter(q=>ids.has(q.id));
  // Retain hidden artwork in the teacher's JSON only.
  active.resultScreens={...active.resultScreens};
  if(!active.timerEnabled)delete active.resultScreens.timeout;
  for(const kind of RESULT_KINDS){
    const cfg=active.resultScreens[kind];
    if(cfg?.scene&&resultBackdrop(cfg)!=='custom')active.resultScreens[kind]={...cfg,scene:''};
  }
  return {...active,media,questions,players:mode==='field'?active.players:[],keeperQuestionId:mode==='keeper'?active.keeperQuestionId:null,keeperQuestionIds:mode==='keeper'?active.keeperQuestionIds:[],catchQuestionIds:mode==='catch'?active.catchQuestionIds:[]};
}
// Legacy projects can already contain authored question lists for multiple
// mechanics. Move only explicit inactive work into a factory profile; the
// common legacy design cannot be attributed safely, so it remains active only.
function importModeStates(data){
  if(data.modeStates&&typeof data.modeStates==='object'&&!Array.isArray(data.modeStates)){
    const states={};
    for(const mode of EDITOR_MODES)if(mode!==data.mode&&data.modeStates[mode]&&typeof data.modeStates[mode]==='object'){
      const {modeStates:ignored,...profile}=data.modeStates[mode];states[mode]={...profile,mode};
    }
    return {...data,modeStates:states};
  }
  const activeMode=EDITOR_MODES.includes(data.mode)?data.mode:'field',states={},active={...data,media:{...data.media},mode:activeMode};
  const sourceQuestions=data.questions||[],activeIds=activeModeIds(data,activeMode),moved=new Set(),factory=defaults();
  const authored=q=>q.text!=='Какой ответ верный?'||JSON.stringify((q.options||[]).map(o=>[o.text,!!o.correct]))!==JSON.stringify([['Первый вариант',true],['Второй вариант',false],['Третий вариант',false]])||q.type!=='single'||!!q.hint||!!q.explanation;
  for(const mode of EDITOR_MODES){
    if(mode===activeMode)continue;
    const ids=activeModeIds(data,mode),qs=sourceQuestions.filter(q=>ids.has(q.id)&&!activeIds.has(q.id)&&!moved.has(q.id));
    const customMedia=MODE_MEDIA[mode].some(key=>typeof data.media?.[key]==='string'&&data.media[key]&&data.media[key]!==factory.media[key]);
    if(!qs.some(authored)&&!customMedia)continue;
    const profile={...defaults(),mode};
    const valid=new Set(qs.map(q=>q.id));
    profile.questions=qs;qs.forEach(q=>moved.add(q.id));
    if(mode==='keeper'){profile.keeperQuestionIds=[...(data.keeperQuestionIds||[]),...(data.keeperQuestionId?[data.keeperQuestionId]:[])].filter((id,i,a)=>valid.has(id)&&a.indexOf(id)===i);profile.keeperQuestionId=profile.keeperQuestionIds[0]||null;}
    if(mode==='catch')profile.catchQuestionIds=(data.catchQuestionIds||[]).filter(id=>valid.has(id));
    if(mode==='field')profile.players=(data.players||[]).filter(p=>valid.has(p.questionId));
    for(const key of Object.keys(data))if(key.startsWith(mode)&&key!=='mode'&&!['keeperQuestionId','keeperQuestionIds','catchQuestionIds'].includes(key)){profile[key]=data[key];delete active[key]}
    for(const key of MODE_MEDIA[mode])if(Object.hasOwn(data.media||{},key)){profile.media[key]=data.media[key];delete active.media[key]}
    if(mode==='field')active.players=[];
    if(mode==='keeper'){active.keeperQuestionId=null;active.keeperQuestionIds=[]}
    if(mode==='catch')active.catchQuestionIds=[];
    states[mode]=profile;
  }
  active.questions=sourceQuestions.filter(q=>!moved.has(q.id));
  // Version 2.14.0 used one common design for every mode. A legacy draft opened
  // on the unedited catch demo after switching from a single authored mode
  // still owns the original design in that authored mode, not the new demo.
  if(activeMode==='catch'&&!sourceQuestions.some(q=>activeIds.has(q.id)&&authored(q))){
    const owners=EDITOR_MODES.filter(mode=>mode!=='catch'&&states[mode]&&states[mode].questions.some(authored));
    if(owners.length===1){
      const inherited=states[owners[0]];
      for(const key of ['meta','locale','lives','timerEnabled','timerSeconds','soundEnabled','reducedMotion','publicUrl','theme','titleScreen','resultScreens']){
        if(Object.hasOwn(data,key))inherited[key]=data[key];
        if(Object.hasOwn(factory,key))active[key]=factory[key];else delete active[key];
      }
    }
  }
  return {...active,modeStates:states};
}
function profileForMode(data,mode){
  if(mode===data.mode)return data;
  const {modeStates={},lastEditedMode,...active}=data,states={...modeStates};
  states[active.mode]=active;
  const profile=states[mode]||defaults();
  delete states[mode];
  return {...profile,mode,modeStates:states,lastEditedMode};
}
function switchProjectMode(mode){
  if(!EDITOR_MODES.includes(mode)||mode===project.mode)return;
  if(mediaRequests.size){toast('Дождитесь загрузки изображений перед переключением режима.');return}
  cancelMediaRequests();++loadSequence;
  project=profileForMode(project,mode);
  activeQ=null;
  Object.assign(G,{editPlayer:null,editFieldKeeper:false,editTeamKeeper:false,editorTest:false,keeperEditIndex:0,catchEditIndex:0,previewQuestionId:null});
  const test=$('#testGame');if(test){test.textContent='▶ Тест игры';test.classList.remove('active')}
  refreshProject();changed(false,false);flushDraft();
}

function exportHtml(snapshot=project){
  snapshot=studentModeProject(snapshot);
  const {css,js}=window.FOOTBALL_RUNTIME;
  const {gameFont,questionFont,answerFont}=snapshot.theme;
  const usedFonts=gameFont?[gameFont]:[questionFont,answerFont];
  const fonts=Object.entries(window.FOOTBALL_FONTS)
    .filter(([name])=>usedFonts.some(font=>font.includes(name)))
    .map(([,rules])=>rules).join('\n');
  const p=JSON.stringify(snapshot).replace(/</g,'\\u003c');
  const locale=esc(snapshot.locale);
  const translations=JSON.stringify({[snapshot.locale]:I18N[snapshot.locale]||I18N.en}).replace(/</g,'\\u003c');
  return `<!doctype html><html lang="${locale}"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(snapshot.meta.title)}</title>
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.min.css">
<style>${css}
${fonts}
html,body{width:100%;height:100%;margin:0;overflow:hidden;background:transparent!important}
body{display:block!important;min-height:0!important}
#game.game-shell{position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important;min-height:0!important;min-width:0!important;max-width:none!important;aspect-ratio:auto!important;border:0!important;border-radius:0!important;outline:0!important;box-shadow:none!important}
</style></head><body><div id="game" class="game-shell"></div>
<script>window.FOOTBALL_PLAY_ONLY=true;window.FOOTBALL_BOOT_PROJECT=${p};window.FOOTBALL_I18N=${translations};${snapshot.mode==='catch'?'window.CATCH_DEFAULT_ART='+JSON.stringify(catchArtForExport(snapshot)).replace(/</g,'\\u003c')+';':''}<\/script>
<script src="https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.min.js"><\/script>
<script src="https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/contrib/auto-render.min.js"><\/script>
<script>${js}<\/script></body></html>`;
}
const DRAFT_KEY='football-editor-draft-v2'; // legacy localStorage key
const DRAFT_DB='football-editor-v3';
let pendingDraft=null,loadSequence=0,draftRevision=0,draftWriteTail=Promise.resolve(),draftDB=null,draftWriting=0;
function saveStatus(message,failed=false){const el=$('#saveState');el.textContent=message;el.classList.toggle('save-error',failed)}
function cancelDraftSave(){clearTimeout(saveTimer);pendingDraft=null;++draftRevision}
function openDraftDB(){return new Promise((resolve,reject)=>{
  const request=indexedDB.open(DRAFT_DB,1);
  request.onupgradeneeded=()=>{if(!request.result.objectStoreNames.contains('projects'))request.result.createObjectStore('projects')};
  request.onsuccess=()=>{const db=request.result;db.onversionchange=()=>db.close();resolve(db)};
  request.onerror=()=>reject(request.error);request.onblocked=()=>reject(Error('Хранилище занято другой вкладкой'));
})}
function draftTransaction(mode,action){return new Promise((resolve,reject)=>{
  const tx=draftDB.transaction('projects',mode),store=tx.objectStore('projects');let result;
  const request=action(store);if(request)request.onsuccess=()=>{result=request.result};
  tx.oncomplete=()=>resolve(result);tx.onerror=()=>reject(tx.error||request?.error);tx.onabort=()=>reject(tx.error||Error('Не удалось завершить сохранение'));
})}
let draftBase,legacyBase;
function readLegacy(){return localStorage.getItem(DRAFT_KEY)??null}
function removeLegacy(){
  try{if(legacyBase!=null&&readLegacy()===legacyBase)localStorage.removeItem(DRAFT_KEY)}catch{}
  legacyBase=null;
}
function draftConflict(){
  saveStatus('Черновик изменён в другой вкладке. Скачайте эту копию.',true);
  toast('Автосохранение остановлено. Сохраните эту версию в файл и откройте редактор заново.');
  return false;
}
// Compare the exact JSON inside the same transaction as the write. Older
// editors still use this key, so a separate revision counter would miss them.
function writeDraft(snapshot){
  if(!draftDB){
    if(readLegacy()!==legacyBase)return draftConflict();
    if(snapshot===null)localStorage.removeItem(DRAFT_KEY);
    else localStorage.setItem(DRAFT_KEY,snapshot);
    legacyBase=snapshot;
    return true;
  }
  return new Promise((resolve,reject)=>{
    const tx=draftDB.transaction('projects','readwrite'),store=tx.objectStore('projects');
    let matched=false;
    const read=store.get('active');
    read.onsuccess=()=>{
      if(read.result!==draftBase)return;
      try{
        if(draftBase===undefined&&legacyBase!=null&&readLegacy()!==legacyBase)return;
        store.put(snapshot,'active');matched=true;
      }catch(error){reject(error)}
    };
    tx.onerror=tx.onabort=()=>reject(tx.error||Error('Не удалось записать черновик'));
    tx.oncomplete=()=>{
      if(!matched){resolve(draftConflict());return}
      draftBase=snapshot;removeLegacy();resolve(true);
    };
  });
}
function storageWarning(error){const reason=error?.name==='QuotaExceededError'?'В браузере не хватает места.':'Браузер не сохранил черновик.';saveStatus('Черновик не сохранён. Нажмите «Сохранить».',true);toast(reason+' Скачайте проект кнопкой «Сохранить».')}
function flushDraft(){
  clearTimeout(saveTimer);
  if(pendingDraft===null)return draftDB?draftWriteTail:true;
  const snapshot=pendingDraft,revision=draftRevision;pendingDraft=null;
  if(!draftDB){ // Older browsers, or IndexedDB is unavailable.
    try{if(!writeDraft(snapshot)){pendingDraft=snapshot;return false}saveStatus('Сохранено локально');return true}
    catch(error){pendingDraft=snapshot;storageWarning(error);return false}
  }
  ++draftWriting;saveStatus('Сохранение проекта…');
  const operation=draftWriteTail.then(async()=>{
    try{
      if(!await writeDraft(snapshot)){if(revision===draftRevision)pendingDraft=snapshot;return false}
      if(revision===draftRevision)saveStatus('Сохранено локально');
      return true;
    }
    catch(error){if(revision===draftRevision){pendingDraft=snapshot;storageWarning(error)}return false}
    finally{--draftWriting}
  });
  draftWriteTail=operation;return operation;
}
function queueDraft(snapshot){
  clearTimeout(saveTimer);pendingDraft=snapshot;++draftRevision;saveStatus('Есть изменения');
  // Start writes promptly; new media and imports also flush explicitly.
  saveTimer=setTimeout(flushDraft,draftDB?120:500);
}
function parseProject(text){
  const data=JSON.parse(text.replace(/^\uFEFF/,''));
  if(!data||!Array.isArray(data.questions)||!data.questions.length||
    data.questions.some(q=>!q||typeof q.text!=='string')||
    (data.players!=null&&!Array.isArray(data.players))){
    throw new Error('В файле нет данных футбольного проекта.');
  }
  return data;
}

function refreshProject(){
  sync();
  renderPlayers();
  renderQuestions();
  renderKeeperTaskEditor();renderCatchTaskEditor();
  reset();
}

function openProject(data){
  const previous=project,previousQuestion=activeQ;
  try{
    project=importModeStates(data);
    activeQ=null;
    refreshProject();
  }catch(error){
    project=previous;
    activeQ=previousQuestion;
    refreshProject();
    throw error;
  }
  cancelDraftSave();
  cancelMediaRequests();
  history=[JSON.stringify(project)];
  hi=0;
  histBtns();
}

async function loadProject(e){
  const file=e.target.files?.[0];
  if(!file)return;
  e.target.value='';
  const request=++loadSequence;
  const dialog=$('#resumeDialog');
  try{
    const text=await file.text();
    if(request!==loadSequence)return;
    const data=parseProject(text);
    data.lastEditedMode=data.mode||'field';
    openProject(data);
  }catch(error){
    if(request!==loadSequence)return;
    const message='Не удалось открыть файл. Выберите сохранённый проект .football-project.json.';
    if(dialog.open)$('#resumeError').textContent=message;
    else toast(message);
    return;
  }
  if(dialog.open)dialog.close();
  // Even an unedited import is now the active draft, before any reload can run.
  pendingDraft=history[0];++draftRevision;
  if(await flushDraft())toast('Проект загружен и сохранён в браузере');
}

function newProject(){
  if(!confirm('Начать заново? Текущий черновик в браузере будет удалён.'))return;
  ++loadSequence;clearTimeout(saveTimer);
  const finish=()=>{openProject(defaults());saveStatus('Новый проект');if($('#resumeDialog').open)$('#resumeDialog').close()};
  const error=()=>{const message='Браузер не разрешил удалить черновик.';if($('#resumeDialog').open)$('#resumeError').textContent=message;else toast(message)};
  const conflict=()=>{if($('#resumeDialog').open)$('#resumeError').textContent='Черновик изменён в другой вкладке. Обновите страницу.';return false};
  if(!draftDB){try{if(!writeDraft(null))return conflict();finish()}catch{error()}return}
  $('#app').inert=true;const deletion=draftWriteTail.then(async()=>{try{if(!await writeDraft(null))return conflict();finish();return true}catch{error();return false}finally{$('#app').inert=false}});
  draftWriteTail=deletion;return deletion;
}
function initDraft(){
  window.addEventListener('pagehide',flushDraft);
  document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')flushDraft()});
  window.addEventListener('beforeunload',event=>{if(pendingDraft!==null||draftWriting||mediaRequests.size){flushDraft();event.preventDefault();event.returnValue=''}});
  const legacy=()=>{try{return legacyBase=readLegacy()}catch{saveStatus('Черновик недоступен. Сохраняйте проект в файл.',true);return null}};
  if(typeof indexedDB==='undefined'){showDraft(legacy());return}
  // No edits while an existing draft is being looked up. Never initialize over it.
  $('#app').inert=true;saveStatus('Поиск черновика…');
  openDraftDB().then(async db=>{draftDB=db;draftBase=await draftTransaction('readonly',store=>store.get('active'));saveStatus('Новый проект');showDraft(draftBase===undefined?legacy():draftBase)})
    .catch(()=>{draftDB=null;saveStatus('Ограниченное хранилище. Сохраняйте проект в файл.',true);showDraft(legacy())})
    .finally(()=>{$('#app').inert=false});
}
function showDraft(saved){
  if(saved==null)return;
  const dialog=$('#resumeDialog'),error=$('#resumeError'),resume=$('#resumeProject'),select=$('#resumeMode');
  const names={field:'Поле',keeper:'Вратарь',catch:'Поймай мяч!'};
  let data;
  function describe(){
    const profile=select.value===data.mode?data:data.modeStates[select.value];
    const qs=TeacherTools.activeQuestions(profile);
    $('#resumeTitle').textContent=profile.meta?.title?.trim()||'Без названия';
    $('#resumeCount').textContent='Заданий в режиме «'+names[select.value]+'» — '+qs.length;
    $('#resumeSample').textContent=qs[0]?.text?.slice(0,100)||'';
  }
  function display(text){
    saved=text;
    try{
      data=importModeStates(parseProject(text));
      const modes=EDITOR_MODES.filter(mode=>mode===data.mode||data.modeStates[mode]);
      select.innerHTML=modes.map(mode=>{
        const profile=data.mode===mode?data:data.modeStates[mode];
        return '<option value="'+mode+'">'+names[mode]+' · '+esc(profile.meta?.title?.trim()||'Без названия')+' ('+TeacherTools.activeQuestions(profile).length+')</option>';
      }).join('');
      select.value=modes.includes(data.lastEditedMode)?data.lastEditedMode:data.mode;
      select.disabled=modes.length===1;
      describe();resume.disabled=false;
    }catch{
      data=null;resume.disabled=true;select.innerHTML='';
      for(const id of ['resumeTitle','resumeCount','resumeSample'])$('#'+id).textContent='';
      error.textContent='Не удалось прочитать черновик. Скачайте его копию или выберите другой файл.';
    }
  }
  dialog.addEventListener('close',()=>{
    resume.onclick=select.onchange=$('#downloadDraft').onclick=null;
  },{once:true});
  dialog.addEventListener('cancel',e=>e.preventDefault());
  select.onchange=describe;
  $('#downloadDraft').onclick=()=>dl(saved,'draft.football-project.json','application/json');
  $('#chooseProject').onclick=()=>$('#resumeFile').click();
  $('#resumeFile').onchange=loadProject;
  $('#resetProject').onclick=newProject;
  resume.onclick=async()=>{
    if(!data||resume.disabled)return;
    const request=++loadSequence;
    resume.disabled=true;
    try{
      const stored=draftDB?await draftTransaction('readonly',store=>store.get('active')):undefined;
      if(request!==loadSequence||!dialog.open)return;
      const latest=stored===undefined?readLegacy():stored;
      if(latest==null){
        error.textContent='Черновик удалён в другой вкладке. Можно скачать прежнюю копию или обновить страницу.';
        data=null;select.disabled=true;return;
      }
      draftBase=stored;legacyBase=stored===undefined?latest:null;
      if(latest!==saved){
        error.textContent='Черновик изменился в другой вкладке. Проверьте обновлённый список и подтвердите выбор.';
        display(latest);return;
      }
      const mode=select.value,previousMode=data.lastEditedMode||data.mode,chosen=profileForMode(data,mode);
      chosen.lastEditedMode=mode;
      openProject(chosen);
      dialog.close();
      if((draftDB&&stored===undefined)||mode!==data.mode||mode!==previousMode){
        pendingDraft=history[0];++draftRevision;await flushDraft();
      }else saveStatus('Сохранено локально');
    }catch{
      error.textContent='Не удалось открыть черновик. Скачайте его копию или выберите другой файл.';
    }finally{resume.disabled=!data}
  };
  display(saved);dialog.showModal();
}

function renderKeeperTaskEditor(){if(PLAY_ONLY)return;const box=$('#keeperTaskEditor'),list=keeperQuestions();if(!box)return;box.innerHTML=`<div class="keeper-task-list">${list.map((q,i)=>`<details class="keeper-task-item" ${G.keeperEditIndex===i?'open':''}><summary>Задание ${i+1}: ${esc(q.text).slice(0,42)}</summary><div class="keeper-task-body">${renderInlineTask(q,'keeper:'+i)}<button class="delete-keeper-task" data-keeper-index="${i}" type="button">Удалить задание</button></div></details>`).join('')}</div><button id="addKeeperTask" type="button">＋ Добавить задание</button>`}
function inlineTaskInput(e){
  const pid=e.target.dataset.player;if(!pid)return;const keeperMatch=pid.match(/^keeper:(\d+)$/),keeperIndex=keeperMatch?+keeperMatch[1]:null;
  const p=keeperMatch?null:project.players.find(x=>x.id===pid),q=keeperMatch?keeperQuestion(keeperIndex):project.questions.find(x=>x.id===p?.questionId);if(!q||(!p&&!keeperMatch))return;
  if(keeperMatch&&G.editorTest)$('#testGame').onclick();
  if(G.previewQuestionId!==q.id||e.target.classList.contains('inline-type'))G.order=[];
  activeQ=q.id;G.editPlayer=keeperMatch?null:pid;G.keeperEditIndex=keeperIndex;G.previewQuestionId=q.id;G.task=true;
  const x=e.target;
  if(x.classList.contains('inline-type')){q.type=x.value;
    if(q.type==='single'){
      const chosen=q.options.find(o=>o.correct)||q.options[0];
      q.options.forEach(o=>o.correct=o===chosen);
    }
    if(q.type==='order')q.options.forEach(o=>o.correct=false);keeperMatch?renderKeeperTaskEditor():renderPlayers()}
  else if(x.classList.contains('inline-question')){
    q.text=x.value;
    if(keeperMatch)x.closest('details').querySelector('summary').textContent='Задание '+(keeperIndex+1)+': '+q.text.slice(0,42);
  }
  else if(x.classList.contains('inline-points'))q.points=Math.max(0,+x.value||0);
  else if(x.classList.contains('inline-hint'))q.hint=x.value;
  else if(x.classList.contains('inline-explanation'))q.explanation=x.value;
  else if(x.classList.contains('inline-option-text'))q.options[+x.dataset.i].text=x.value;
  else if(x.classList.contains('inline-accepted'))q.accepted=x.value.split('\n').filter(Boolean);
  else if(x.classList.contains('inline-correct')){if(q.type==='single')q.options.forEach((o,i)=>o.correct=i===+x.dataset.i);else q.options[+x.dataset.i].correct=x.checked}
  changed(false);renderGame()
}
function previewResult(kind){
  if(kind==='timeout'&&!project.timerEnabled)return;
  reset(false);
  if(kind==='timeout')G.time=0;
  finish(kind);
}
function bindEditor(){if(PLAY_ONLY)return;bindVisualControls();bindCatchEditor();
  $('#penaltySettings').addEventListener('change',e=>{
    const control=e.target;
    project[control.id]=control.type==='checkbox'?control.checked:control.value;
    normalizeKeeperRules(project);
    syncKeeperRules();
    reset();
    changed(false);
  });
  $$('.editor-tabs button').forEach(b=>b.onclick=()=>{$$('.editor-tabs button').forEach(x=>x.classList.toggle('active',x===b));$$('.tab-panel').forEach(p=>p.classList.toggle('active',p.dataset.panel===b.dataset.tab))});
  $$('[data-mode-choice]').forEach(b=>b.onclick=()=>switchProjectMode(b.dataset.modeChoice));
  const controlIds=['projectTitle','localeSelect','livesInput','timerInput','timerEnabled','soundEnabled','reducedMotion','publicUrl','fieldScoring','fieldAnimation','fieldKeeperAnimation','keeperDifficulty','accentColor','gameUiColor','cardColor','textColor','buttonColor','questionSize','answerSize','cardOpacity','mathPreviewEnabled','questionFont','answerFont','inputBg','glowSelect','fieldMarkX','fieldMarkY','fieldMarkW','fieldMarkH','goalX','goalY','goalW','goalH','goalHitX','goalHitY','goalHitW','goalHitH','keeperX','keeperY','keeperSize','ballX','ballY','ballSize'];
  controlIds.forEach(id=>{const el=$('#'+id);if(el)el.addEventListener(['localeSelect','timerEnabled','soundEnabled','reducedMotion','fieldScoring','fieldAnimation','fieldKeeperAnimation','keeperDifficulty','mathPreviewEnabled'].includes(id)?'change':'input',readControls)});
  const resetFieldSequence=()=>{G.active=fieldStartPlayer();G.task=false;G.pending=null;G.previewQuestionId=null;renderGame();changed(false)};const passMode=$('#fieldPassMode');if(passMode)passMode.onchange=()=>{project.fieldPassMode=passMode.value;resetFieldSequence()};const keeperSide=$('#fieldKeeperSide');if(keeperSide)keeperSide.onchange=()=>{project.fieldKeeperSide=keeperSide.value;const right=keeperSide.value==='right';project.media.teamKeeperX=right?94:6;
    if((project.media.fieldKeeperX>50)===right)project.media.fieldKeeperX=100-project.media.fieldKeeperX;
    resetFieldSequence()};
  [['fieldBackgroundFile','fieldBackground'],['teamKeeperFile','teamKeeper'],['fieldKeeperFile','fieldKeeper'],['keeperBackgroundFile','keeperBackground'],['keeperFile','keeper'],['goalFile','goal']].forEach(([id,k])=>$('#'+id).onchange=async e=>{const loaded=await mediaInput(e.target,k);if(loaded&&k==='teamKeeper'&&project.mode==='field'&&project.fieldPassMode==='ordered')resetFieldSequence()});
  $('#goalBackdrop').onchange=e=>{project.media.goalBackdrop=e.target.checked;sync();changed()};
  const resultAssetInput=async(inp,kind)=>{const req=beginMedia(inp,'result:'+kind);if(!req)return;try{const data=await toData(req.file);if(!mediaCurrent(req))return;project.resultScreens[kind].asset=data;mediaPreviews();changed(false);renderGame();await flushDraft()}catch(e){if(mediaCurrent(req))toast(e.message||'Не удалось загрузить изображение')}finally{finishMedia(req)}};
  for(const kind of RESULT_KINDS){
    $('#'+kind+'AssetFile').onchange=e=>resultAssetInput(e.target,kind);
    const previewId='#preview'+kind[0].toUpperCase()+kind.slice(1)+'Screen';
    $(previewId).onclick=()=>previewResult(kind);
  }
  const fitGoalHit=$('#fitGoalHitArea');if(fitGoalHit)fitGoalHit.onclick=()=>{
    const m=project.media;
    Object.assign(m,m.goalBackdrop
      ?{goalHitX:50,goalHitY:42,goalHitW:64,goalHitH:42}
      :{goalHitX:m.goalX,goalHitY:m.goalY,goalHitW:Math.max(5,m.goalW*.84),goalHitH:Math.max(5,m.goalH*.68)});
    sync();changed();
  };
  const keeperEditor=$('#keeperTaskEditor');if(keeperEditor){keeperEditor.oninput=inlineTaskInput;keeperEditor.onchange=inlineTaskInput;keeperEditor.onclick=e=>{
    if(G.editorTest&&e.target.closest('button'))$('#testGame').onclick();
    const addTask=e.target.closest('#addKeeperTask');if(addTask){const q=question();project.questions.push(q);project.keeperQuestionIds.push(q.id);G.order=[];G.keeperEditIndex=project.keeperQuestionIds.length-1;G.previewQuestionId=q.id;G.task=true;renderKeeperTaskEditor();renderGame();changed(false);return}const del=e.target.closest('.delete-keeper-task');if(del){const i=+del.dataset.keeperIndex,id=project.keeperQuestionIds[i];if(project.keeperQuestionIds.length>1){project.keeperQuestionIds.splice(i,1);project.keeperQuestionId=project.keeperQuestionIds[0];G.task=false;G.previewQuestionId=null;project.questions=project.questions.filter(q=>q.id!==id);G.keeperEditIndex=Math.max(0,i-1);renderKeeperTaskEditor();changed();}else toast('В режиме вратаря должно остаться хотя бы одно задание.');return}const add=e.target.closest('.add-inline-option');if(add){const m=(add.dataset.player||'').match(/^keeper:(\d+)$/),q=m?keeperQuestion(+m[1]):null;if(q){G.order=[];q.options.push({id:uid(),text:'Новый вариант',correct:false});G.keeperEditIndex=+m[1];G.previewQuestionId=q.id;G.task=true;renderKeeperTaskEditor();renderGame();changed(false)}}}}
  $('#playerList').oninput=e=>{if(e.target.classList.contains('player-name')){const p=project.players.find(p=>p.id===e.target.dataset.id);if(p){p.name=e.target.value;changed(false);renderGame()}}};
  // Avoid thousands of repeated options for large imported lists.
  const expandTaskList=e=>{
    const select=e.target.closest('select[data-expand-tasks]');
    if(!select)return;
    const p=project.players.find(p=>p.id===select.dataset.id);
    if(!p)return;
    const owners=new Map(project.players.map((p,i)=>[p.questionId,i+2]));
    select.innerHTML=playerTaskOptions(p,fieldQuestions(),owners);
    select.removeAttribute('data-expand-tasks');
  };
  $('#playerList').addEventListener('pointerdown',expandTaskList);
  $('#playerList').addEventListener('focusin',expandTaskList);
  $('#playerList').onchange=e=>{
    if(e.target.classList.contains('player-question')){
      const p=project.players.find(p=>p.id===e.target.dataset.id),id=e.target.value;
      if(!p||!fieldQuestions().some(q=>q.id===id)||id===p.questionId)return;
      const owner=project.players.find(other=>other.questionId===id);
      if(owner)owner.questionId=p.questionId;
      p.questionId=id;activeQ=id;
      renderPlayers();renderQuestions();reset();changed(false);return;
    }
    if(e.target.classList.contains('player-file')){playerInput(e.target,e.target.dataset.id);return}if(e.target.classList.contains('player-animation')){const p=project.players.find(p=>p.id===e.target.dataset.id);if(p){p.animation=e.target.value;changed(false);renderGame()}}};
  $('#playerList').onclick=e=>{
    const edit=e.target.closest('[data-edit-player]');if(edit){selectPlayerForEdit(edit.dataset.editPlayer);return}
    const clear=e.target.closest('[data-clear]');if(clear){mediaRequests.delete('player:'+clear.dataset.clear);updateMediaProgress();const p=project.players.find(p=>p.id===clear.dataset.clear);if(p){p.asset='';G.editPlayer=clear.dataset.clear;renderPlayers();renderGame();changed(false)}return}
    const remove=e.target.closest('[data-remove-player]');if(remove){if(project.players.length<=1){toast('Оставьте хотя бы одного игрока.');return}const id=remove.dataset.removePlayer,p=project.players.find(x=>x.id===id);project.players=project.players.filter(x=>x.id!==id);if(p?.questionId&&!project.keeperQuestionIds.includes(p.questionId))project.questions=project.questions.filter(q=>q.id!==p.questionId);if(G.editPlayer===id)G.editPlayer=project.players[0]?.id||null;ensure();renderPlayers();renderQuestions();reset();changed(false);return}
  };
  $('#questionList').onclick=e=>{const b=e.target.closest('[data-q]');if(b){activeQ=b.dataset.q;G.previewQuestionId=activeQ;G.task=true;renderQuestions();renderGame()}};
  $('#addQuestion').onclick=()=>{const q=question();project.questions.push(q);activeQ=q.id;G.previewQuestionId=q.id;G.task=true;renderPlayers();renderQuestions();renderGame();changed(false)};
  $('#questionEditor').addEventListener('input',qInput);$('#questionEditor').addEventListener('change',e=>{qInput(e);if(e.target.id==='questionText')renderPlayers()});$('#questionEditor').onclick=qClick;
  $('#addPlayer').onclick=()=>{const p=player(project.players.length);project.players.push(p);normalizeQuestionLinks();G.editPlayer=p.id;renderPlayers();renderQuestions();renderGame();changed(false)};
  $('#testGame').onclick=()=>{if(!G.editorTest&&!mediaReady())return;G.editorTest=!G.editorTest;G.editPlayer=null;G.editFieldKeeper=false;G.previewQuestionId=null;G.task=false;$('#testGame').textContent=G.editorTest?'✎ Вернуться к редактированию':'▶ Тест игры';$('#testGame').classList.toggle('active',G.editorTest);reset()};
  $('#restartPreview').onclick=()=>reset();$('#undoBtn').onclick=()=>restore(hi-1);$('#redoBtn').onclick=()=>restore(hi+1);
  $('#newBtn').onclick=newProject;
  $('#saveBtn').onclick=()=>mediaReady()&&dl(JSON.stringify(project,null,2),safeName()+'.football-project.json','application/json');$('#loadBtn').onclick=()=>$('#projectFile').click();$('#projectFile').onchange=loadProject;
  FootballExport.bind();$('.dialog-close').onclick=()=>$('#exportDialog').close();
  $$('.preview-toolbar [data-scale]').forEach(b=>b.onclick=()=>{$$('.preview-toolbar [data-scale]').forEach(x=>x.classList.toggle('active',x===b));$('#game').style.transform=`scale(${b.dataset.scale})`});$('#fullscreenBtn').onclick=()=>$('#game').requestFullscreen?.();
  $$('.mobile-switch button').forEach(b=>b.onclick=()=>{document.body.dataset.mobileView=b.dataset.view;$$('.mobile-switch button').forEach(x=>x.classList.toggle('active',x===b))});document.body.dataset.mobileView='editor';document.addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'){e.preventDefault();restore(hi+(e.shiftKey?1:-1))}})
}


function syncKeeperRules(){
  const hints={
    all:'Чтобы победить, пройдите все задания и сохраните хотя бы одну жизнь. Количество голов не влияет на победу.',
    goals:'Задания идут по кругу до нужного числа голов. За каждое задание баллы начисляются только один раз.',
    first:'Первый гол приносит победу. Если голов нет, серия повторяется.',
    accuracy:'Игра проверит процент после всех заданий. Исправленная ошибка засчитывается как верный ответ. Потраченная жизнь не возвращается.'
  };
  const mode=project.keeperWin;
  $('#keeperWin').value=mode;
  $('#keeperRuleHint').textContent=hints[mode];
  for(const [id,rule] of [['keeperGoals','goals'],['keeperPercent','accuracy']]){
    const input=$('#'+id);
    input.value=project[id];
    input.closest('label').hidden=mode!==rule;
  }
  for(const id of ['keeperShuffle','keeperReview','keeperGuaranteed','keeperRetry']){
    $('#'+id).checked=project[id];
  }
  $('#keeperRetry').disabled=project.keeperGuaranteed;
}

const fontGroups={
  'Для всех устройств':[
    ['Comic Sans MS',"'Comic Sans MS', 'Comic Relief', cursive"],
    ['Comic Relief',"'Comic Relief', cursive"],
    ['Nunito','Nunito, sans-serif'],['Rubik','Rubik, sans-serif'],
    ['Comfortaa','Comfortaa, sans-serif'],['Caveat','Caveat, cursive'],
    ['Lobster','Lobster, cursive'],['Playfair Display',"'Playfair Display', serif"]
  ],
  'Системные':[
    ['Inter','Inter, sans-serif'],['Arial','Arial, sans-serif'],['Georgia','Georgia, serif'],
    ['Trebuchet',"'Trebuchet MS', sans-serif"],['Courier New',"'Courier New', monospace"],
    ['Verdana','Verdana, sans-serif'],['Tahoma','Tahoma, sans-serif'],
    ['Times New Roman',"'Times New Roman', serif"],['Arial Black',"'Arial Black', sans-serif"],
    ['Impact','Impact, sans-serif'],['Palatino','Palatino, serif'],['Helvetica','Helvetica, sans-serif']
  ]
};
function installFonts(){
  const style=document.createElement('style');
  style.textContent=Object.values(window.FOOTBALL_FONTS).join('\n');
  document.head.append(style);
  const options=Object.entries(fontGroups).map(([group,fonts])=>
    `<optgroup label="${group}">${fonts.map(([name,value])=>`<option value="${esc(value)}" style="font-family:${esc(value)}">${name}</option>`).join('')}</optgroup>`
  ).join('');
  for(const id of ['questionFont','answerFont'])$('#'+id).innerHTML=options;
  const gameFont=$('#gameFont');
  gameFont.innerHTML='<option value="">По умолчанию</option>'+options;
  gameFont.onchange=()=>{
    project.theme.gameFont=gameFont.value;
    previewFonts();
    changed();
  };
}
function previewFonts(){
  const {gameFont,button,buttonText,card,text}=project.theme;
  const select=$('#gameFont');
  select.value=gameFont;
  select.style.fontFamily=gameFont;
  $('#gameFontSample').style.fontFamily=gameFont;
  $('#gameFontTitle').textContent=project.meta.title||project.titleScreen.title||'Футбол';
  $('#gameFontAction').textContent=project.titleScreen.playText||tr('start');
  const taskSample=$('#taskStyleSample');
  taskSample.style.backgroundColor=card;
  taskSample.style.color=text;
  taskSample.style.fontFamily=gameFont;
  $('#taskActionSample').textContent=tr('submit');
  for(const action of [$('#gameFontAction'),$('#taskActionSample')]){
    action.style.backgroundColor=button;
    action.style.color=buttonText||'#0b2419';
  }
  $('#taskFontControls').hidden=!!gameFont;
  $('#gameFontNotice').hidden=!gameFont;
  for(const type of ['question','answer']){
    const font=project.theme[type+'Font'];
    const select=$('#'+type+'Font');
    if(select.value!==font){
      select.add(new Option(font.split(',')[0],font));
      select.value=font;
    }
    select.style.fontFamily=font;
    const sample=$('#'+type+'Sample');
    sample.style.fontFamily=gameFont||font;
    sample.style.fontSize=project.theme[type+'Size']+'px';
  }
}

ensure();
if(!PLAY_ONLY){
  installFonts();
  sync();
  renderPlayers();
  renderQuestions();
  renderKeeperTaskEditor();renderCatchTaskEditor();
  history=[JSON.stringify(project)];
  bindEditor();
  if(typeof bindTeacherTools==='function')bindTeacherTools();
  histBtns();
  initDraft();
}
$('#game').addEventListener('click',gameClick);if(!PLAY_ONLY)$('#game').addEventListener('pointerdown',e=>{if(visualGeometryPointer(e))return;const ghResize=e.target.closest('[data-resize-goal-hit]');if(ghResize){resizeGoalHitStart(e);return}const gh=e.target.closest('[data-goal-hit]');if(gh){dragGoalHitStart(e);return}const rp=e.target.closest('[data-resize-player]');if(rp){resizePlayerStart(e,rp.dataset.resizePlayer);return}const rtk=e.target.closest('[data-resize-team-keeper]');if(rtk){resizeTeamKeeperStart(e);return}const tk=e.target.closest('[data-team-keeper]');if(tk){dragTeamKeeperStart(e);return}const rk=e.target.closest('[data-resize-field-keeper]');if(rk){resizeFieldKeeperStart(e);return}const fk=e.target.closest('[data-field-keeper]');if(fk){G.editFieldKeeper=true;G.editTeamKeeper=false;G.editPlayer=null;dragFieldKeeperStart(e);return}const p=e.target.closest('[data-player]');if(p&&editorMode()){G.editPlayer=p.dataset.player;G.editFieldKeeper=false;G.editTeamKeeper=false;dragStart(e,p.dataset.player)}});reset();
