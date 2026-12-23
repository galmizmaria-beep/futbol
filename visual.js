'use strict';
// Shared presentation settings for the editor and student game.
const visualTitleDefaults={enabled:false,cover:'',title:'',playAsset:'',playText:'',rules:'',story:'',home:true};
const visualFinalDefaults={assetSize:280,assetHeight:260,assetPosition:'center',scene:'',replayText:'',home:true};
function normalizeVisualSettings(){
  project.titleScreen={...visualTitleDefaults,...project.titleScreen};
  for(const kind of RESULT_KINDS){
    const cfg=project.resultScreens[kind];
    Object.assign(cfg,{...visualFinalDefaults,...cfg});
    cfg.scale=clamp(Math.round((+cfg.scale||100)/5)*5,60,140);
    // Match the former scaled heading on import, then size it independently.
    cfg.titleSize=clamp(Math.round(+cfg.titleSize||42*cfg.scale/100),16,96);
    cfg.assetSize=clamp(+cfg.assetSize||280,90,760);
    cfg.assetHeight=clamp(+cfg.assetHeight||260,80,600);
    if(!['left','center','right'].includes(cfg.assetPosition))cfg.assetPosition='center';
  }
  if(!/^#[0-9a-f]{6}$/i.test(project.theme.buttonText))delete project.theme.buttonText;
  if(typeof project.theme.gameFont!=='string')project.theme.gameFont='';
  project.theme.submitSize=clamp(+project.theme.submitSize||14,10,60);
  project.theme.hudSize=clamp(+project.theme.hudSize||12,8,36);
  project.media.geometryResponsive=!!project.media.geometryResponsive;
}
function visualText(v){return esc(v??'')}
function visualAsset(v){return typeof v==='string'&&/^(data:image\/(?:png|webp|jpeg|gif|svg\+xml);|https:\/\/)/i.test(v)?esc(v):''}
function titleVisible(){return !!project.titleScreen?.enabled&&(editorMode()?!!G.previewTitle:!!G.titleActive)&&!G.ended}
function visualTitleMarkup(){
  const cfg=project.titleScreen||visualTitleDefaults,cover=visualAsset(cfg.cover),button=visualAsset(cfg.playAsset);
  return `<section class="visual-title"><div class="visual-title-backdrop">${cover?`<img src="${cover}" alt="">`:''}</div><div class="visual-title-card"><h1>${visualText(cfg.title||project.meta.title||'Футбол')}</h1>${cfg.story?`<p class="visual-title-story">${visualText(cfg.story)}</p>`:''}${cfg.rules?`<details class="visual-title-rules"><summary>${tr('rules')}</summary><p>${visualText(cfg.rules)}</p></details>`:''}<button class="game-button visual-play ${button?'visual-play-image':''}" data-act="visual-play" aria-label="${visualText(cfg.playText||tr('start'))}">${button?`<img src="${button}" alt="${visualText(cfg.playText||tr('start'))}">`:visualText(cfg.playText||tr('start'))}</button></div></section>`
}
function visualHomeMarkup(){return project.titleScreen?.enabled&&project.titleScreen.home&&!editorMode()?'<button type="button" class="visual-home" data-act="visual-home" aria-label="'+esc(tr('home'))+'" title="'+esc(tr('home'))+'">⌂</button>':''}
function resultVisualStyle(cfg){return `--resultScale:${cfg.scale/100};--resultTitleSize:${cfg.titleSize}px;--resultAssetSize:${clamp(+cfg.assetSize||280,90,760)}px;--resultAssetHeight:${clamp(+cfg.assetHeight||260,80,600)}px;--resultAssetML:${cfg.assetPosition==='left'?'0':'auto'};--resultAssetMR:${cfg.assetPosition==='right'?'0':'auto'};`}
function resultBackdrop(cfg){
  if(['game','solid','custom'].includes(cfg.backdrop))return cfg.backdrop;
  // Preserve backgrounds explicitly uploaded for older result screens.
  return cfg.scene?'custom':'game';
}
function gameScenery(){
  const m=project.media;
  if(project.mode==='field')return m.fieldBackground;
  if(project.mode==='catch')return m.catchBackground||catchDefaultArt('background');
  return m.goalBackdrop&&m.goal?m.goal:m.keeperBackground;
}
function resultBackgroundMarkup(cfg){
  const mode=resultBackdrop(cfg);
  if(mode==='solid')return '<div class="result-backdrop"></div>';
  const image=(mode==='custom'&&visualAsset(cfg.scene))||visualAsset(gameScenery());
  if(!image&&project.mode==='keeper')return '<div class="result-backdrop keeper-scenery"></div>';
  return '<div class="result-backdrop">'+(image?'<img class="result-scene" src="'+image+'" alt="">':'')+'</div>';
}
function resultAssetMarkup(cfg){const a=visualAsset(cfg.asset);return a?`<img class="result-asset" src="${a}" alt="">`:''}
function resultButtonsMarkup(cfg){return `<div class="visual-result-buttons"><button class="game-button" data-act="restart">${visualText(cfg.replayText||tr('again'))}</button>${project.titleScreen?.enabled&&cfg.home!==false?`<button class="game-button visual-home-result" data-act="visual-home">${tr('home')}</button>`:''}</div>`}
function applyVisualSettings(r){
  r.style.fontFamily=project.theme.gameFont;
  r.classList.toggle('custom-button-text',!!project.theme.buttonText);
  r.style.setProperty('--buttonText',project.theme.buttonText||'');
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
 ['buttonTextColor','theme','buttonText'],['visualSubmitSize','theme','submitSize','num'],['visualHudSize','theme','hudSize','num'],['geometryResponsive','media','geometryResponsive','check'],
 ...RESULT_KINDS.flatMap(kind=>[
   ['Title','title'],['CardColor','cardColor'],['BgColor','background'],['TextColor','textColor'],['Glow','glow'],
   ['TitleSize','titleSize','num'],['VisualScale','scale','num'],['VisualBackdrop','backdrop'],
   ['VisualSize','assetSize','num'],['VisualHeight','assetHeight','num'],['VisualPosition','assetPosition'],
   ['VisualReplay','replayText'],['VisualHome','home','check']
 ].map(([suffix,key,type])=>[kind+suffix,kind,key,type]))
];
function visualScope(scope){return RESULT_KINDS.includes(scope)?project.resultScreens[scope]:project[scope]}
function syncResultControls(kind){
  const cfg=project.resultScreens[kind],mode=resultBackdrop(cfg);
  $('#'+kind+'VisualBackdrop').value=mode;
  $('#'+kind+'ScaleOut').value=cfg.scale+'%';
  $('#'+kind+'TitleSizeOut').value=cfg.titleSize+' px';
  $('#'+kind+'SolidSettings').hidden=mode!=='solid';
  $('#'+kind+'SceneSettings').hidden=mode!=='custom';
  $('#'+kind+'SceneClear').hidden=!cfg.scene;
  const preview=$('#'+kind+'ScenePreview');
  preview.style.backgroundImage=mode==='custom'&&cfg.scene?'url("'+cfg.scene+'")':'';
  preview.textContent=cfg.scene?'':'Пока картинка не загружена, используется фон игры.';
}
function syncVisualControls(){
  if(PLAY_ONLY)return;
  for(const [id,scope,key,type] of visualControlMap){
    const el=$('#'+id);if(!el)continue;
    const v=visualScope(scope)?.[key];
    if(type==='check')el.checked=!!v;
    else if(key!=='backdrop')el.value=v??(key==='buttonText'?'#0b2419':'');
  }
  $('#timeoutSettings').hidden=!project.timerEnabled;
  $('#timeoutTitle').placeholder=tr('timeout');
  for(const kind of RESULT_KINDS)syncResultControls(kind);
}
function bindVisualControls(){
  $('#resetButtonText').onclick=()=>{
    delete project.theme.buttonText;syncVisualControls();previewFonts();changed();
  };
  for(const [id,scope,key,type] of visualControlMap){const el=$('#'+id);if(!el)continue;el.addEventListener(type==='check'||el.tagName==='SELECT'?'change':'input',()=>{
    visualScope(scope)[key]=type==='check'?el.checked:type==='num'?+el.value:el.value;
    if(id==='titleEnabled'&&!el.checked){G.previewTitle=false;G.titleActive=false}
    normalizeVisualSettings();
    if(key==='titleSize'){
      $('#'+scope+'TitleSizeOut').value=visualScope(scope).titleSize+' px';
      if(editorMode()&&(!G.ended||G.result!==scope)){
        previewResult(scope);
        changed(false);
        return;
      }
    }
    if(key==='scale')$('#'+scope+'ScaleOut').value=visualScope(scope).scale+'%';
    if(key==='backdrop')syncResultControls(scope);
    if(key==='buttonText'||scope==='titleScreen'&&['playText','title'].includes(key))previewFonts();
    changed()
  })}
  for(const [input,scope,key,clear] of [['titleCoverFile','titleScreen','cover','titleCoverClear'],['titlePlayFile','titleScreen','playAsset','titlePlayClear'],...RESULT_KINDS.map(kind=>[kind+'SceneFile',kind,'scene',kind+'SceneClear'])]){
    const f=$('#'+input);if(!f)continue;
    f.onchange=async e=>{const req=beginMedia(e.target,'visual:'+input);if(!req)return;try{const data=await toData(req.file);if(!mediaCurrent(req))return;visualScope(scope)[key]=data;
      if(key==='scene')syncResultControls(scope);
      changed();await flushDraft()}catch(err){if(mediaCurrent(req))toast(err.message||'Не удалось загрузить изображение')}finally{finishMedia(req)}};
    const c=$('#'+clear);if(c)c.onclick=()=>{mediaRequests.delete('visual:'+input);updateMediaProgress();visualScope(scope)[key]='';
      if(key==='scene'){visualScope(scope).backdrop='game';syncResultControls(scope)}
      changed()};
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
