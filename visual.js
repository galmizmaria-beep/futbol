'use strict';
// Optional presentation features. Old projects retain the original start and result layout.
const visualTitleDefaults={enabled:false,cover:'',title:'',playAsset:'',playText:'',rules:'',story:'',home:true};
const visualFinalDefaults={assetSize:280,assetHeight:260,assetPosition:'center',scene:'',replayText:'',home:true};
function normalizeVisualSettings(){
  project.titleScreen={...visualTitleDefaults,...project.titleScreen};
  for(const kind of ['win','lose']){
    const cfg=project.resultScreens[kind];
    Object.assign(cfg,{...visualFinalDefaults,...cfg});
    cfg.assetSize=clamp(+cfg.assetSize||280,90,760);
    cfg.assetHeight=clamp(+cfg.assetHeight||260,80,600);
    if(!['left','center','right'].includes(cfg.assetPosition))cfg.assetPosition='center';
  }
  project.theme.submitSize=clamp(+project.theme.submitSize||14,10,60);
  project.theme.hudSize=clamp(+project.theme.hudSize||12,8,36);
  project.media.geometryResponsive=!!project.media.geometryResponsive;
}
function visualText(v){return esc(v??'')}
function visualAsset(v){return typeof v==='string'&&/^(data:image\/(?:png|webp|jpeg|gif|svg\+xml);|https:\/\/)/i.test(v)?esc(v):''}
function titleVisible(){return !!project.titleScreen?.enabled&&(editorMode()?!!G.previewTitle:!!G.titleActive)&&!G.ended}
function visualTitleMarkup(){
  const cfg=project.titleScreen||visualTitleDefaults,cover=visualAsset(cfg.cover),button=visualAsset(cfg.playAsset);
  return `<section class="visual-title"><div class="visual-title-backdrop">${cover?`<img src="${cover}" alt="">`:''}</div><div class="visual-title-card"><h1>${visualText(cfg.title||project.meta.title||'Футбол')}</h1>${cfg.story?`<p class="visual-title-story">${visualText(cfg.story)}</p>`:''}${cfg.rules?`<details class="visual-title-rules"><summary>${project.locale==='ru'?'Правила игры':'Rules'}</summary><p>${visualText(cfg.rules)}</p></details>`:''}<button class="game-button visual-play ${button?'visual-play-image':''}" data-act="visual-play" aria-label="${visualText(cfg.playText||tr('start'))}">${button?`<img src="${button}" alt="${visualText(cfg.playText||tr('start'))}">`:visualText(cfg.playText||tr('start'))}</button></div></section>`
}
function visualHomeMarkup(){return project.titleScreen?.enabled&&project.titleScreen.home&&!editorMode()?'<button type="button" class="visual-home" data-act="visual-home" aria-label="На главную" title="На главную">⌂</button>':''}
function resultVisualStyle(cfg){return `--resultAssetSize:${clamp(+cfg.assetSize||280,90,760)}px;--resultAssetHeight:${clamp(+cfg.assetHeight||260,80,600)}px;--resultAssetML:${cfg.assetPosition==='left'?'0':'auto'};--resultAssetMR:${cfg.assetPosition==='right'?'0':'auto'};`}
function resultBackgroundMarkup(cfg){const a=visualAsset(cfg.scene);return `<div class="result-backdrop">${a?`<img class="result-scene" src="${a}" alt="">`:''}</div>`}
function resultAssetMarkup(cfg){const a=visualAsset(cfg.asset);return a?`<img class="result-asset" src="${a}" alt="">`:''}
function resultButtonsMarkup(cfg){return `<div class="visual-result-buttons"><button class="game-button" data-act="restart">${visualText(cfg.replayText||tr('again'))}</button>${project.titleScreen?.enabled&&cfg.home!==false?`<button class="game-button visual-home-result" data-act="visual-home">${project.locale==='ru'?'На главную':'Home'}</button>`:''}</div>`}
function applyVisualSettings(r){
  r.style.setProperty('--submitSize',(project.theme.submitSize||14)+'px');
  r.style.setProperty('--visualHudSize',(project.theme.hudSize||12)+'px');
  r.classList.toggle('visual-submit-custom',project.theme.submitSize!==14);
  r.classList.toggle('visual-hud-custom',project.theme.hudSize!==12);
  r.classList.toggle('responsive-keeper',!!project.media.geometryResponsive);
}
function visualAction(e){
  const a=e.target.closest('[data-act]')?.dataset.act;
  if(a==='visual-play'){
    G.titleActive=false;G.previewTitle=false;
    if(editorMode()){renderGame();return true}
    G.running=false;if(project.mode==='catch')launchCatch();else renderGame();
    return true;
  }
  if(a==='visual-home'){reset(false);G.titleActive=!!project.titleScreen?.enabled;G.previewTitle=editorMode()&&!!project.titleScreen?.enabled;renderGame();return true}
  return false
}
const visualControlMap=[
 ['titleEnabled','titleScreen','enabled','check'],['titleText','titleScreen','title'],['titlePlayText','titleScreen','playText'],['titleRules','titleScreen','rules'],['titleStory','titleScreen','story'],['titleHome','titleScreen','home','check'],
 ['visualSubmitSize','theme','submitSize','num'],['visualHudSize','theme','hudSize','num'],['geometryResponsive','media','geometryResponsive','check'],
 ...['win','lose'].flatMap(kind=>[['Size','assetSize','num'],['Height','assetHeight','num'],['Position','assetPosition'],['Replay','replayText'],['Home','home','check']].map(([suffix,key,type])=>[kind+'Visual'+suffix,kind,key,type]))
];
function visualScope(scope){return ['win','lose'].includes(scope)?project.resultScreens[scope]:project[scope]}
function syncVisualControls(){if(PLAY_ONLY)return;for(const [id,scope,key,type] of visualControlMap){const el=$('#'+id);if(!el)continue;const v=visualScope(scope)?.[key];if(type==='check')el.checked=!!v;else el.value=v??''}}
function bindVisualControls(){
  for(const [id,scope,key,type] of visualControlMap){const el=$('#'+id);if(!el)continue;el.addEventListener(type==='check'||el.tagName==='SELECT'?'change':'input',()=>{
    visualScope(scope)[key]=type==='check'?el.checked:type==='num'?+el.value:el.value;
    if(id==='titleEnabled'&&!el.checked){G.previewTitle=false;G.titleActive=false}
    normalizeVisualSettings();changed()
  })}
  for(const [input,scope,key,clear] of [['titleCoverFile','titleScreen','cover','titleCoverClear'],['titlePlayFile','titleScreen','playAsset','titlePlayClear'],['winSceneFile','win','scene','winSceneClear'],['loseSceneFile','lose','scene','loseSceneClear']]){
    const f=$('#'+input);if(!f)continue;
    f.onchange=async e=>{const req=beginMedia(e.target,'visual:'+input);if(!req)return;try{const data=await toData(req.file);if(!mediaCurrent(req))return;visualScope(scope)[key]=data;changed();await flushDraft()}catch(err){if(mediaCurrent(req))toast(err.message||'Не удалось загрузить изображение')}finally{finishMedia(req)}};
    const c=$('#'+clear);if(c)c.onclick=()=>{mediaRequests.delete('visual:'+input);updateMediaProgress();visualScope(scope)[key]='';changed()};
  }
  $('#previewTitleScreen')?.addEventListener('click',()=>{if(!project.titleScreen.enabled){toast('Включите титульный экран');return}reset(false);G.previewTitle=true;renderGame()});
  $('#visualBackToScene')?.addEventListener('click',()=>{G.previewTitle=false;G.titleActive=false;G.ended=false;renderGame()})
}
function keeperVisualHandles(){
  if(!editorMode())return '';
  const m=project.media;
  const items=[['keeper',m.keeperX,m.keeperY],['ball',m.ballX,m.ballY]];
  if(!m.goalBackdrop)items.push(['goal',m.goalX,m.goalY]);
  return items.map(([name,x,y])=>`<button type="button" class="visual-geometry-anchor" data-geometry="${name}" style="left:${x}%;top:${y}%" title="Перетащить объект">↔</button><button type="button" class="visual-geometry-resize" data-geometry-resize="${name}" style="left:${x}%;top:${y}%" title="Изменить размер">↘</button>`).join('')
}
function visualGeometryPointer(e){
  if(!editorMode()||project.mode!=='keeper')return false;
  const resize=e.target.closest('[data-geometry-resize]'),drag=e.target.closest('[data-geometry]'),direct=e.target.closest('#keeperSprite,#keeperBall,.goal-image,.goal-css');
  if(!resize&&!drag&&!direct)return false;
  const name=resize?.dataset.geometryResize||drag?.dataset.geometry||(direct?.id==='keeperSprite'?'keeper':direct?.id==='keeperBall'?'ball':'goal'),m=project.media,s=$('#keeperSurface');
  if(!s||!['keeper','ball','goal'].includes(name))return true;
  e.preventDefault();e.stopPropagation();
  const r=s.getBoundingClientRect(),sx=e.clientX,sy=e.clientY,startX=m[name+'X'],startY=m[name+'Y'],baseW=m.goalW,baseH=m.goalH,base=m[name+'Size'];
  const move=ev=>{
    if(ev.pointerId!==e.pointerId)return;
    const dx=(ev.clientX-sx)/Math.max(1,r.width),dy=(ev.clientY-sy)/Math.max(1,r.height);
    if(resize){if(name==='goal'){m.goalW=clamp(baseW+dx*200,15,100);m.goalH=clamp(baseH+dy*200,10,90)}else m[name+'Size']=clamp(base+dx*(m.geometryResponsive?1920:r.width*2),name==='keeper'?40:18,name==='keeper'?260:180)}
    else{m[name+'X']=clamp(startX+dx*100,3,97);m[name+'Y']=clamp(startY+dy*100,3,97)}
    const el=name==='keeper'?$('#keeperSprite'):name==='ball'?$('#keeperBall'):$('.goal-image,.goal-css');
    if(el){el.style.left=m[name+'X']+'%';el.style.top=m[name+'Y']+'%';if(name==='goal'){el.style.width=m.goalW+'%';el.style.height=m.goalH+'%'}else{el.style.width=m[name+'Size']+'px';if(name==='ball'){el.style.height=m.ballSize+'px';el.style.fontSize=Math.max(18,m.ballSize*.85)+'px'}}}
    s.style.setProperty('--visualKeeperSize',m.keeperSize);s.style.setProperty('--visualBallSize',m.ballSize);
    for(const a of s.querySelectorAll(`[data-geometry="${name}"],[data-geometry-resize="${name}"]`)){a.style.left=m[name+'X']+'%';a.style.top=m[name+'Y']+'%'}
  };
  const finish=ev=>{if(ev.pointerId!==e.pointerId)return;document.removeEventListener('pointermove',move);document.removeEventListener('pointerup',finish);document.removeEventListener('pointercancel',finish);sync();changed()};
  document.addEventListener('pointermove',move);document.addEventListener('pointerup',finish);document.addEventListener('pointercancel',finish);return true
}
