'use strict';
const $=(s,r=document)=>r.querySelector(s), $$=(s,r=document)=>[...r.querySelectorAll(s)];
const uid=()=>crypto.randomUUID?.()||`id-${Date.now()}-${Math.random()}`;
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)), norm=v=>String(v??'').trim().toLowerCase().replace(/ё/g,'е').replace(/\s+/g,' ');
const I18N=window.FOOTBALL_I18N||{}, PLAY_ONLY=!!window.FOOTBALL_PLAY_ONLY;
const ASSET_BASE='https://raw.githubusercontent.com/galmizmaria-beep/futbol/main/assets/';
const DEFAULT_FIELD_ASSET=ASSET_BASE+'field-user.png?v=2.5.4';
const DEFAULT_KEEPER_ASSET=ASSET_BASE+'keeper-user.png?v=2.5.4';
const DEFAULT_GOAL_ASSET=ASSET_BASE+'goal-user.png?v=2.5.4';
const DEFAULT_UI_COLOR='#071b15';
function normalizeUiColor(value){return typeof value==='string'&&/^#[0-9a-f]{6}$/i.test(value)?value.toLowerCase():DEFAULT_UI_COLOR}
// Pick the better-contrasting ink for a freely selected user colour.
function interfaceInk(color){const c=normalizeUiColor(color);const rgb=[1,3,5].map(i=>parseInt(c.slice(i,i+2),16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);return .2126*rgb[0]+.7152*rgb[1]+.0722*rgb[2]>.179?'#000000':'#ffffff'}
const POS=[[12,50],[27,20],[27,42],[27,65],[27,82],[48,24],[48,48],[48,72],[70,28],[70,52],[70,76]];
const player=i=>({id:uid(),name:'',asset:'',x:POS[i]?.[0]??50,y:POS[i]?.[1]??50,size:90,questionId:null,animation:'inherit'});
const question=()=>({id:uid(),type:'single',text:'Какой ответ верный?',options:[{id:uid(),text:'Первый вариант',correct:true},{id:uid(),text:'Второй вариант',correct:false},{id:uid(),text:'Третий вариант',correct:false}],accepted:['Ответ'],hint:'',explanation:'',points:100});
const RESULT_KINDS=['win','lose','timeout'];
function defaultResultScreens(){
  return {
    win:{title:'Победа!',asset:'',cardColor:'#0d3c2e',background:'#00110b',textColor:'#ffffff',glow:'strong'},
    lose:{title:'Поражение',asset:'',cardColor:'#3a1820',background:'#16080b',textColor:'#ffffff',glow:'soft'},
    timeout:{title:'',asset:'',cardColor:'#253452',background:'#10182a',textColor:'#ffffff',glow:'soft'}
  };
}
const defaults=()=>({schemaVersion:2,appVersion:'2.15.4',meta:{title:'Мой футбольный урок',author:'Гальмиз Мария Александровна'},locale:'ru',mode:'field',lives:3,timerEnabled:true,timerSeconds:180,soundEnabled:true,reducedMotion:false,publicUrl:'',fieldPassMode:'free',fieldScoring:'once',fieldAnimation:'none',fieldKeeperAnimation:'sway',fieldKeeperSide:'left',keeperDifficulty:'normal',keeperWin:'all',keeperGoals:3,keeperPercent:80,keeperShuffle:false,keeperReview:false,keeperGuaranteed:false,keeperRetry:false,keeperQuestionId:null,keeperQuestionIds:[],catchQuestionIds:[],catchAssist:false,catchReview:false,catchShuffle:false,catchSpeed:850,catchPercent:70,media:{catchBackground:'',catchOpponent:'',catchGloves:'',catchBall:'',fieldBackground:DEFAULT_FIELD_ASSET,keeperBackground:'',goalBackdrop:false,keeper:DEFAULT_KEEPER_ASSET,goal:DEFAULT_GOAL_ASSET,teamKeeper:'',teamKeeperX:6,teamKeeperY:50,teamKeeperSize:115,fieldKeeper:'',fieldKeeperX:88,fieldKeeperY:50,fieldKeeperSize:115,fieldMarkX:50,fieldMarkY:50,fieldMarkW:90,fieldMarkH:90,goalX:50,goalY:38,goalW:64,goalH:50,goalHitX:50,goalHitY:38,goalHitW:54,goalHitH:34,keeperX:50,keeperY:52,keeperSize:210,ballX:50,ballY:82,ballSize:42},players:[player(0)],questions:[question()],resultScreens:defaultResultScreens(),theme:{accent:'#9cff58',uiColor:DEFAULT_UI_COLOR,card:'#102a22',text:'#ffffff',button:'#b7f34a',questionSize:28,answerSize:17,cardOpacity:92,mathPreview:true,gameFont:'',questionFont:'Inter, sans-serif',answerFont:'Inter, sans-serif',inputBg:'#ffffff',glow:'soft'}});
let project=window.FOOTBALL_BOOT_PROJECT?window.FOOTBALL_BOOT_PROJECT:defaults(), activeQ=null, history=[], hi=0, saveTimer;
const G={running:false,ended:false,result:null,lives:3,time:180,points:0,goals:0,completed:0,q:0,active:null,pending:null,task:false,selected:new Set(),order:[],feedback:'',locked:false,aim:null,timer:null,editPlayer:null,editFieldKeeper:false,editTeamKeeper:false,editorTest:false,previewQuestionId:null,keeperEditIndex:0,shotBusy:false};
function tr(k){return (I18N[project.locale]||I18N.en||{})[k]||k}
function normalizeQuestionLinks(){
  const existing=new Set(project.questions.map(q=>q.id));
  const reserved=new Set(project.catchQuestionIds);
  const keeperIds=Array.isArray(project.keeperQuestionIds)?project.keeperQuestionIds.slice():[];
  if(project.keeperQuestionId)keeperIds.push(project.keeperQuestionId);
  project.keeperQuestionIds=[...new Set(keeperIds.filter(id=>existing.has(id)&&!reserved.has(id)))];
  for(const id of project.keeperQuestionIds)reserved.add(id);
  // Reserve every valid assignment before filling gaps, including later players.
  for(const p of project.players){
    if(!existing.has(p.questionId)||reserved.has(p.questionId))p.questionId=null;
    else reserved.add(p.questionId);
  }
  const available=project.questions.filter(q=>!reserved.has(q.id));
  for(const p of project.players){
    if(p.questionId)continue;
    const q=available.shift()||question();
    if(!existing.has(q.id))project.questions.push(q);
    p.questionId=q.id;
  }
  if(!project.keeperQuestionIds.length&&(!PLAY_ONLY||project.mode==='keeper')){
    const q=question();project.questions.push(q);project.keeperQuestionIds=[q.id];
  }
  project.keeperQuestionId=project.keeperQuestionIds[0]||null;
}
function ensure(){
  // Projects saved before the series rules used sudden death.
  const legacyKeeper=!project.keeperWin;
  // Old editors capped the image at 100 × 90 and had no backdrop toggle.
  const media=project.media;
  if(media&&media.goalBackdrop==null&&media.goal?.startsWith('data:image/')&&
     media.goalW===100&&media.goalH===90&&Math.abs(media.goalX-50)<=1&&Math.abs(media.goalY-50)<=1){
    media.goalBackdrop=true;
  }
  project={...defaults(),...project};
  if(legacyKeeper)project.keeperWin='first';
  normalizeKeeperRules(project);
  project.meta={...defaults().meta,...project.meta};project.media={...defaults().media,...project.media};const legacyAsset=v=>typeof v==='string'&&(/default-football-field\.webp|field-default\.webp|football-field\.webp|keeper-default\.webp|default-keeper\.webp|goal-default\.svg|default-goal\.webp|\/assets\/field-user\.png|\/assets\/keeper-user\.png|\/assets\/goal-user\.png/.test(v));if(!project.media.fieldBackground||legacyAsset(project.media.fieldBackground))project.media.fieldBackground=DEFAULT_FIELD_ASSET;if(!project.media.keeper||legacyAsset(project.media.keeper))project.media.keeper=DEFAULT_KEEPER_ASSET;if(!project.media.goal||legacyAsset(project.media.goal))project.media.goal=DEFAULT_GOAL_ASSET;
  const screens=defaultResultScreens();
  for(const kind of RESULT_KINDS)Object.assign(screens[kind],project.resultScreens?.[kind]);
  project.resultScreens=screens;
  project.theme={...defaults().theme,...project.theme};project.theme.uiColor=normalizeUiColor(project.theme.uiColor);normalizeVisualSettings();project.players=Array.isArray(project.players)?project.players:[];if(!project.players.length&&(!PLAY_ONLY||project.mode==='field'))project.players.push(player(0));project.players.forEach((p,i)=>{p.id||=uid();if(typeof p.name!=='string')p.name='';if(/^Игрок\s+\d+$/i.test(p.name.trim()))p.name='';p.asset||='';if(!Number.isFinite(p.x))p.x=POS[i]?.[0]??50;if(!Number.isFinite(p.y))p.y=POS[i]?.[1]??50;if(!Number.isFinite(p.size))p.size=90;p.size=clamp(+p.size||90,40,220);p.questionId||=null;p.animation||='inherit'});project.questions=Array.isArray(project.questions)?project.questions:[];normalizeCatch(project);normalizeQuestionLinks();if(!Number.isFinite(project.media.teamKeeperX))project.media.teamKeeperX=project.fieldKeeperSide==='right'?94:6;if(!Number.isFinite(project.media.teamKeeperY))project.media.teamKeeperY=50;if(!Number.isFinite(project.media.teamKeeperSize))project.media.teamKeeperSize=115;project.media.teamKeeperSize=clamp(+project.media.teamKeeperSize||115,50,240);if(!Number.isFinite(project.media.fieldKeeperX))project.media.fieldKeeperX=88;if(!Number.isFinite(project.media.fieldKeeperY))project.media.fieldKeeperY=50;if(!Number.isFinite(project.media.fieldKeeperSize))project.media.fieldKeeperSize=115;project.media.fieldKeeperSize=clamp(+project.media.fieldKeeperSize||115,50,240);[['fieldMarkX',50],['fieldMarkY',50],['fieldMarkW',90],['fieldMarkH',90],['goalX',50],['goalY',35],['goalW',60],['goalH',44],['goalHitX',50],['goalHitY',38],['goalHitW',54],['goalHitH',34],['keeperX',50],['keeperY',47],['keeperSize',120],['ballX',50],['ballY',78],['ballSize',42]].forEach(([k,v])=>{if(!Number.isFinite(project.media[k]))project.media[k]=v});project.media.fieldMarkW=clamp(+project.media.fieldMarkW||90,20,100);project.media.fieldMarkH=clamp(+project.media.fieldMarkH||90,20,100);project.media.goalW=clamp(+project.media.goalW||60,15,100);project.media.goalH=clamp(+project.media.goalH||44,10,90);project.media.goalHitW=clamp(+project.media.goalHitW||54,5,100);project.media.goalHitH=clamp(+project.media.goalHitH||34,5,90);project.media.goalHitX=clamp(project.media.goalHitX,0,100);project.media.goalHitY=clamp(project.media.goalHitY,0,100);project.media.keeperSize=clamp(+project.media.keeperSize||120,40,260);project.media.ballSize=clamp(+project.media.ballSize||42,18,180);project.fieldPassMode=project.fieldPassMode==='ordered'?'ordered':'free';project.fieldScoring=project.fieldScoring==='repeat'?'repeat':'once';project.fieldAnimation||='none';project.fieldKeeperAnimation||='sway';project.fieldKeeperSide=project.fieldKeeperSide==='right'?'right':'left';project.theme.questionFont||='Inter, sans-serif';project.theme.answerFont||='Inter, sans-serif';project.theme.inputBg||='#ffffff';project.theme.glow||='soft';project.mode=['keeper','catch'].includes(project.mode)?project.mode:'field';project.lives=clamp(+project.lives||3,1,20);project.timerSeconds=clamp(+project.timerSeconds||180,15,3600);activeQ=project.questions.some(q=>q.id===activeQ)?activeQ:project.questions[0]?.id||null}
function toast(m){const e=$('#toast');if(!e)return;e.textContent=m;e.classList.add('show');clearTimeout(e._t);e._t=setTimeout(()=>e.classList.remove('show'),2200)}
function math(root=document){if(project.theme.mathPreview===false||typeof renderMathInElement!=='function')return;try{renderMathInElement(root,{delimiters:[{left:'$$',right:'$$',display:true},{left:'\\[',right:'\\]',display:true},{left:'$',right:'$',display:false},{left:'\\(',right:'\\)',display:false}],throwOnError:false,strict:'ignore'})}catch{}}
function changed(render=true,edited=true){
  if(PLAY_ONLY)return;
  if(edited)project.lastEditedMode=project.mode;
  const snapshot=JSON.stringify(project);
  if(history[hi]!==snapshot){
    history=history.slice(0,hi+1);
    history.push(snapshot);
    history=history.slice(-80);
    // Avoid holding dozens of complete copies of animated assets in memory.
    let total=0;for(let i=history.length-1;i>=0;i--){total+=history[i].length;if(total>32*1024*1024&&i<history.length-2){history=history.slice(i+1);break}}
    hi=history.length-1;
    histBtns();
  }
  queueDraft(snapshot);
  if(render)renderGame();
}
function histBtns(){if(PLAY_ONLY)return;$('#undoBtn').disabled=hi<=0;$('#redoBtn').disabled=hi>=history.length-1}
function restore(i){
  if(i<0||i>=history.length)return;
  hi=i;
  cancelMediaRequests();
  project=JSON.parse(history[i]);
  refreshProject();
  histBtns();
  queueDraft(history[i]);
}
function sync(){if(PLAY_ONLY)return;ensure();syncKeeperRules();syncVisualControls();const map={projectTitle:project.meta.title,localeSelect:project.locale,livesInput:project.lives,timerInput:project.timerSeconds,publicUrl:project.publicUrl||'',fieldPassMode:project.fieldPassMode,fieldScoring:project.fieldScoring,fieldAnimation:project.fieldAnimation,fieldKeeperAnimation:project.fieldKeeperAnimation,fieldKeeperSide:project.fieldKeeperSide,keeperDifficulty:project.keeperDifficulty,accentColor:project.theme.accent,gameUiColor:project.theme.uiColor,cardColor:project.theme.card,textColor:project.theme.text,buttonColor:project.theme.button,questionSize:project.theme.questionSize,answerSize:project.theme.answerSize,cardOpacity:project.theme.cardOpacity,questionFont:project.theme.questionFont,answerFont:project.theme.answerFont,inputBg:project.theme.inputBg,glowSelect:project.theme.glow,fieldMarkX:project.media.fieldMarkX,fieldMarkY:project.media.fieldMarkY,fieldMarkW:project.media.fieldMarkW,fieldMarkH:project.media.fieldMarkH,goalX:project.media.goalX,goalY:project.media.goalY,goalW:project.media.goalW,goalH:project.media.goalH,goalHitX:project.media.goalHitX,goalHitY:project.media.goalHitY,goalHitW:project.media.goalHitW,goalHitH:project.media.goalHitH,keeperX:project.media.keeperX,keeperY:project.media.keeperY,keeperSize:project.media.keeperSize,ballX:project.media.ballX,ballY:project.media.ballY,ballSize:project.media.ballSize};Object.entries(map).forEach(([id,v])=>{$('#'+id).value=v});$('#goalBackdrop').checked=!!project.media.goalBackdrop;
  $('#goalPosition').hidden=!!project.media.goalBackdrop;
  $('#fitGoalHitArea').textContent=project.media.goalBackdrop?'Сбросить зону гола на фоне':'Совместить область с воротами';
  $('#timerEnabled').checked=project.timerEnabled!==false;$('#timerInput').disabled=project.timerEnabled===false;$('#soundEnabled').checked=project.soundEnabled!==false;$('#reducedMotion').checked=!!project.reducedMotion;$('#mathPreviewEnabled').checked=project.theme.mathPreview!==false;$('#questionSizeOut').value=project.theme.questionSize+'px';$('#answerSizeOut').value=project.theme.answerSize+'px';$('#cardOpacityOut').value=project.theme.cardOpacity+'%';$$('[data-mode-choice]').forEach(b=>b.classList.toggle('active',b.dataset.modeChoice===project.mode));$('#fieldMediaSettings').hidden=project.mode!=='field';$('#keeperMediaSettings').hidden=project.mode!=='keeper';const ft=$('#fieldTasksWrap'),kt=$('#keeperTasksWrap');if(ft)ft.hidden=project.mode!=='field';if(kt)kt.hidden=project.mode!=='keeper';previewFonts();mediaPreviews();syncCatchEditor()}
function readControls(){project.meta.title=$('#projectTitle').value;project.locale=$('#localeSelect').value;project.lives=clamp(+$('#livesInput').value||3,1,20);project.timerSeconds=clamp(+$('#timerInput').value||180,15,3600);const timerChanged=project.timerEnabled!==$('#timerEnabled').checked;
  project.timerEnabled=$('#timerEnabled').checked;
  if(timerChanged){
    if(G.result==='timeout')reset(false);
    else if(G.running)startTimer();
  }
  project.soundEnabled=$('#soundEnabled').checked;project.reducedMotion=$('#reducedMotion').checked;project.publicUrl=$('#publicUrl').value;project.fieldPassMode=$('#fieldPassMode')?.value||'free';project.fieldScoring=$('#fieldScoring')?.value==='repeat'?'repeat':'once';project.fieldAnimation=$('#fieldAnimation')?.value||'none';project.fieldKeeperAnimation=$('#fieldKeeperAnimation')?.value||'sway';project.fieldKeeperSide=$('#fieldKeeperSide')?.value||'left';project.keeperDifficulty=$('#keeperDifficulty').value;project.theme={...project.theme,accent:$('#accentColor').value,uiColor:normalizeUiColor($('#gameUiColor').value),card:$('#cardColor').value,text:$('#textColor').value,button:$('#buttonColor').value,questionSize:+$('#questionSize').value,answerSize:+$('#answerSize').value,cardOpacity:+$('#cardOpacity').value,mathPreview:$('#mathPreviewEnabled').checked,questionFont:$('#questionFont').value,answerFont:$('#answerFont').value,inputBg:$('#inputBg').value,glow:$('#glowSelect').value};['fieldMarkX','fieldMarkY','fieldMarkW','fieldMarkH','goalX','goalY','goalW','goalH','goalHitX','goalHitY','goalHitW','goalHitH','keeperX','keeperY','keeperSize','ballX','ballY','ballSize'].forEach(id=>project.media[id]=+$('#'+id).value);sync();changed()}
function mediaPreviews(){[['fieldBackgroundPreview','fieldBackground','Фон не загружен'],['teamKeeperPreview','teamKeeper','Вратарь вашей команды не загружен'],['fieldKeeperPreview','fieldKeeper','Вратарь соперника не загружен'],['keeperBackgroundPreview','keeperBackground','Фон не загружен'],['keeperPreview','keeper','Вратарь не загружен'],['goalPreview','goal','Ворота не загружены']].forEach(([id,k,t])=>{const e=$('#'+id),v=project.media[k];if(!e)return;e.style.backgroundImage=v?`url("${v}")`:'';e.textContent=v?'':t});RESULT_KINDS.forEach(k=>{const e=$('#'+k+'AssetPreview'),v=project.resultScreens[k].asset;if(!e)return;e.style.backgroundImage=v?`url("${v}")`:'';e.textContent=v?'':'Картинка не загружена'})}
function playerTaskOptions(p,questions,owners,compact=false){
  return questions.map((q,i)=>{
    if(compact&&p.questionId!==q.id)return '';
    const owner=owners.get(q.id);
    const suffix=owner&&p.questionId!==q.id?' · обмен с №'+owner:'';
    return '<option value="'+esc(q.id)+'" '+(q.id===p.questionId?'selected':'')+'>'+(i+1)+'. '+esc(q.text.slice(0,48))+suffix+'</option>';
  }).join('');
}
function renderPlayers(){if(PLAY_ONLY)return;
  const questions=fieldQuestions(),owners=new Map(project.players.map((p,i)=>[p.questionId,i+2]));
  $('#playerList').innerHTML=project.players.map((p,i)=>`<div class="player-upload-card ${G.editPlayer===p.id?'selected-player-card':''}" data-player-card="${p.id}"><div class="player-thumb" style="${p.asset?`background-image:url('${p.asset}')`:''}">${p.asset?'':'⚽'}</div><div class="player-card-main"><div class="player-editor-number">№${i+2}</div><input class="player-name" data-id="${p.id}" maxlength="30" placeholder="Имя игрока (необязательно)" value="${esc(p.name)}"><label class="upload-file-btn">⬆ Загрузить изображение / GIF<input class="player-file" data-id="${p.id}" type="file" accept="image/png,image/jpeg,image/webp,image/gif"></label><label class="player-animation-label">Анимация<select class="player-animation" data-id="${p.id}"><option value="inherit" ${p.animation==='inherit'?'selected':''}>Как для всех</option><option value="none" ${p.animation==='none'?'selected':''}>Без анимации</option><option value="pulse" ${p.animation==='pulse'?'selected':''}>Пульсация</option><option value="bounce" ${p.animation==='bounce'?'selected':''}>Подпрыгивание</option><option value="sway" ${p.animation==='sway'?'selected':''}>Покачивание</option><option value="float" ${p.animation==='float'?'selected':''}>Парение</option><option value="spin" ${p.animation==='spin'?'selected':''}>Лёгкий поворот</option></select></label><label class="player-task-label">Задание<select class="player-question" data-id="${esc(p.id)}" ${questions.length>40?'data-expand-tasks':''}>${playerTaskOptions(p,questions,owners,questions.length>40)}</select></label><small class="player-edit-note">Полевой игрок №${i+2}. Имя можно оставить пустым — тогда подписи в игре не будет.</small></div><div class="row-actions"><button data-edit-player="${p.id}" title="Выбрать игрока в предпросмотре">Выбрать</button><button data-clear="${p.id}" title="Очистить изображение">Очистить</button><button data-remove-player="${p.id}" title="Удалить игрока">Удалить</button></div></div>`).join('')}
function fieldQuestions(){const keeperIds=new Set([...(project.keeperQuestionIds||[]),...(project.catchQuestionIds||[])]);return project.questions.filter(q=>!keeperIds.has(q.id))}
function qActive(){return project.questions.find(q=>q.id===activeQ)}
function keeperQuestions(){return (project.keeperQuestionIds||[]).map(id=>project.questions.find(q=>q.id===id)).filter(Boolean)}
function keeperQuestion(index=0){const list=keeperQuestions();return list.length?list[((index%list.length)+list.length)%list.length]:null}
function renderInlineTask(q,pid){q.options||=[];q.accepted||=[];let body='';if(['single','multiple','order'].includes(q.type))body=`<div class="inline-options">${q.options.map((o,i)=>`<div class="inline-option"><input class="inline-correct" name="correct-${pid}" data-player="${pid}" data-i="${i}" type="${q.type==='order'?'hidden':q.type==='multiple'?'checkbox':'radio'}" ${o.correct?'checked':''}><input class="inline-option-text" data-player="${pid}" data-i="${i}" value="${esc(o.text)}"></div>`).join('')}</div>`;if(q.type==='text')body=`<label>Допустимые ответы<textarea class="inline-accepted" data-player="${pid}" rows="3">${esc(q.accepted.join('\n'))}</textarea></label>`;if(q.type==='oral')body='<div class="info-box">Ученик отвечает устно, открывает образец и отмечает, верно ли он ответил.</div>';return `<label>Тип задания<select class="inline-type" data-player="${pid}"><option value="single" ${q.type==='single'?'selected':''}>Один ответ</option><option value="multiple" ${q.type==='multiple'?'selected':''}>Множественный выбор</option><option value="text" ${q.type==='text'?'selected':''}>Ввод ответа</option><option value="oral" ${q.type==='oral'?'selected':''}>Устный ответ</option><option value="order" ${q.type==='order'?'selected':''}>Расставить по порядку</option></select></label><label>Текст задания<textarea class="inline-question" data-player="${pid}" rows="3">${esc(q.text)}</textarea></label>${body}${['single','multiple','order'].includes(q.type)?'<button class="add-inline-option" data-player="'+pid+'" type="button">＋ Добавить вариант</button>':''}
  <label>Баллы<input class="inline-points" type="number" min="0" data-player="${pid}" value="${esc(q.points??100)}"></label>
  <label>Подсказка<input class="inline-hint" data-player="${pid}" value="${esc(q.hint)}"></label>
  <label>${q.type==='oral'?'Образец устного ответа':'Пояснение'}<textarea class="inline-explanation" data-player="${pid}" rows="2">${esc(q.explanation)}</textarea></label>`}
function qValid(q){if(!q?.text?.trim())return false;if(q.type==='oral')return !!q.explanation?.trim();if(q.type==='text')return q.accepted?.some(a=>a.trim());if(q.type==='order')return q.options?.length>=2;return q.options?.length>=2&&q.options.some(o=>o.correct)}
function renderQuestions(){if(PLAY_ONLY||!$('#questionList'))return;const list=fieldQuestions();if(!list.some(q=>q.id===activeQ))activeQ=list[0]?.id||null;$('#questionList').innerHTML=list.map((q,i)=>{const owner=project.players.findIndex(p=>p.questionId===q.id);return `<button class="question-chip ${q.id===activeQ?'active':''} ${qValid(q)?'':'invalid'}" data-q="${q.id}" title="${owner>=0?'Игрок №'+(owner+2):'Дополнительное задание'}">${owner>=0?'И'+(owner+2):i+1}</button>`}).join('')||'<span class="save-state">Пока нет заданий</span>';renderQEditor()}
function templates(){return `<div class="math-template-row"><button data-math="\\frac{a}{b}">Дробь</button><button data-math="x^{2}">Степень</button><button data-math="\\sqrt{x}">Корень</button><button data-math="x_{1}">Индекс</button><button data-math="\\sum_{i=1}^{n}">Сумма</button><button data-math="\\int_{a}^{b}">Интеграл</button></div>`}
function renderQEditor(){const q=qActive(),r=$('#questionEditor');if(!r)return;if(!q){r.className='question-editor empty';r.innerHTML='<p>Выберите задание или добавьте новое.</p>';return}q.options||=[];q.accepted||=[];let d='';if(['single','multiple','order'].includes(q.type))d=`<div>${q.options.map((o,i)=>`<div class="option-row"><input class="correct-toggle" data-i="${i}" type="${q.type==='order'?'hidden':q.type==='multiple'?'checkbox':'radio'}" ${o.correct?'checked':''}><input class="option-text" data-i="${i}" value="${esc(o.text)}"><button class="remove-option" data-i="${i}">×</button></div>`).join('')}<button id="addOption" class="add-option">＋ Добавить вариант</button></div>`;if(q.type==='text')d=`<label>Допустимые ответы<textarea id="acceptedAnswers" rows="4">${esc(q.accepted.join('\n'))}</textarea></label>`;if(q.type==='oral')d='<div class="info-box">Ученик отвечает устно, открывает образец и отмечает, верно ли он ответил.</div>';r.className='question-editor';r.innerHTML=`<div class="editor-head"><h3>Задание</h3><div class="mini-actions"><button id="duplicateQuestion">⧉</button><button id="moveQuestionLeft">←</button><button id="moveQuestionRight">→</button><button id="deleteQuestion">🗑</button></div></div><label>Тип<select id="questionType"><option value="single">Один ответ</option><option value="multiple">Множественный выбор</option><option value="text">Ввод ответа</option><option value="oral">Устный ответ</option><option value="order">Расставить по порядку</option></select></label><label>Текст<textarea id="questionText" rows="3">${esc(q.text)}</textarea></label>${templates()}<div id="mathQuestionPreview" class="math-preview">${esc(q.text)}</div>${d}<div class="field-row"><label>Баллы<input id="questionPoints" type="number" value="${q.points??100}"></label><label>Подсказка<input id="questionHint" value="${esc(q.hint||'')}"></label></div><label>${q.type==='oral'?'Образец устного ответа':'Пояснение'}<textarea id="questionExplanation" rows="2">${esc(q.explanation||'')}</textarea></label>`;$('#questionType').value=q.type;math($('#mathQuestionPreview'))}
