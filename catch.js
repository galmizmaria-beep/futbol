'use strict';
// Catch mode has its own questions, media and preferences; old projects are not changed
// until the teacher actually chooses the new mode.
function normalizeCatch(p){
  p.catchQuestionIds=Array.isArray(p.catchQuestionIds)?[...new Set(p.catchQuestionIds.filter(id=>p.questions.some(q=>q.id===id)))]:[];
  if(p.mode==='catch'&&!p.catchQuestionIds.length){const q=question();p.questions.push(q);p.catchQuestionIds=[q.id]}
  p.catchShuffle=!!p.catchShuffle;p.catchReview=!!p.catchReview;p.catchAssist=!!p.catchAssist;
  p.catchPercent=clamp(Math.round(Number(p.catchPercent)||70),1,100);
  p.catchSpeed=Math.max(300,Math.min(1800,Math.round(Number(p.catchSpeed)||850)));
}
function catchQuestions(){return (project.catchQuestionIds||[]).map(id=>project.questions.find(q=>q.id===id)).filter(Boolean)}
function newCatchSeries(){
  const ids=(project.catchQuestionIds||[]).slice();
  if(project.catchShuffle)for(let i=ids.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[ids[i],ids[j]]=[ids[j],ids[i]]}
  return {ids,queue:ids.slice(),index:0,correct:new Set(),seen:new Set(),results:[],saves:0,conceded:0,lane:1,phase:'ready',gloveX:50,gloveY:84,targetY:65};
}
const catchLabels={
  ru:{accuracy:'Верных ответов',target:'Для победы',saved:'Поймано',conceded:'Пропущено',move:'Подведите перчатки к мячу мышью, пальцем или стрелками',preview:'Предпросмотр: вратарь от первого лица',shot:'Соперник бьёт!',catch:'Мяч пойман!',goal:'Гол соперника!',await:'Ответьте на задание, чтобы удержать мяч.',intro:'Перемещайте перчатки к мячу. Верный ответ — сейв, неверный — пропущенный гол.',introAssist:'Перчатки движутся автоматически. Ответьте верно, чтобы поймать мяч.'},
  en:{accuracy:'Correct answers',target:'To win',saved:'Caught',conceded:'Conceded',move:'Move the gloves to the ball with mouse, touch or arrow keys',preview:'Preview: first-person goalkeeper',shot:'Opponent shoots!',catch:'Caught!',goal:'Opponent scores!',await:'Answer correctly to hold the ball.',intro:'Move the gloves to the ball. A correct answer saves it; a wrong answer concedes a goal.',introAssist:'Gloves move automatically. Answer correctly to save the ball.'}
};
function ct(k){return (catchLabels[project.locale]||catchLabels.en)[k]}
function catchLaneX(n){return [19,50,81][n]||50}
function cancelCatch(){clearTimeout(G.catchFlightTimer);clearTimeout(G.catchResultTimer)}
function launchCatch(){
  const s=G.catchSeries;if(editorMode()||G.ended||!s||s.phase!=='ready'||G.task)return;
  if(!G.running)start(false);
  const c=G.catchSeries;if(c.index>=c.queue.length){finish(c.correct.size/c.ids.length*100>=project.catchPercent?'win':'lose');return}
  c.phase='flight';c.lane=Math.floor(Math.random()*3);c.targetY=Math.random()<.5?61:74;
  c.gloveX=50;c.gloveY=84;
  renderGame();sfx('shot');focusCatch();
  G.catchFlightTimer=setTimeout(()=>{
    if(G.ended||project.mode!=='catch'||G.catchSeries!==c)return;
    c.phase='aim';
    if(project.catchAssist){c.gloveX=catchLaneX(c.lane);c.gloveY=c.targetY;openCatchTask();return}
    if(catchOnTarget(c)){openCatchTask();return}
    renderGame();focusCatch();
  },project.reducedMotion?40:project.catchSpeed);
}
function focusCatch(){const surface=$('#catchSurface');surface?.focus?.({preventScroll:true})}
function catchOnTarget(c){return Math.abs(c.gloveX-catchLaneX(c.lane))<=10&&Math.abs(c.gloveY-c.targetY)<=9}
function moveCatchGloves(x,y){
  const c=G.catchSeries;if(!c||G.ended||editorMode()||!['flight','aim'].includes(c.phase)||project.catchAssist)return;
  c.gloveX=clamp(x,14,86);c.gloveY=clamp(y,42,88);
  const surface=$('#catchSurface');
  surface?.style.setProperty('--glove-x',c.gloveX+'%');surface?.style.setProperty('--glove-y',c.gloveY+'%');
  if(c.phase==='aim'&&catchOnTarget(c))openCatchTask();
}
function bindCatchMovement(){
  const surface=$('#catchSurface');if(!surface||surface._catchBound)return;surface._catchBound=true;
  const move=e=>{const r=surface.getBoundingClientRect();if(!r.width||!r.height)return;moveCatchGloves((e.clientX-r.left)/r.width*100,(e.clientY-r.top)/r.height*100)};
  surface.addEventListener('pointermove',e=>{if(e.pointerType==='mouse'||e.buttons||surface.hasPointerCapture?.(e.pointerId))move(e)});
  surface.addEventListener('pointerdown',e=>{if(e.target.closest('button'))return;if(!['flight','aim'].includes(G.catchSeries?.phase)||project.catchAssist)return;e.preventDefault();try{surface.setPointerCapture?.(e.pointerId)}catch{}move(e)});
  surface.addEventListener('keydown',e=>{const dir={ArrowLeft:[-6,0],ArrowRight:[6,0],ArrowUp:[0,-6],ArrowDown:[0,6]}[e.key];if(!dir)return;e.preventDefault();const c=G.catchSeries;if(c)moveCatchGloves(c.gloveX+dir[0],c.gloveY+dir[1])});
}
function openCatchTask(){
  const s=G.catchSeries;if(!s||G.task||G.ended)return;
  s.gloveX=catchLaneX(s.lane);s.gloveY=s.targetY;s.phase='question';openTask({type:'catch',questionId:s.queue[s.index]});
  $('#game .task-card button')?.focus?.({preventScroll:true});
}
function recordCatchAnswer(q,ok){
  const c=G.catchSeries;if(!c)return;
  c.seen.add(q.id);G.completed=c.seen.size;
  if(ok&&!c.correct.has(q.id)){G.points+=questionPoints(q);c.correct.add(q.id)}
  if(!ok&&project.catchReview&&c.index<c.ids.length)c.queue.push(q.id);
}
function settleCatch(ok){
  const c=G.catchSeries;if(!c||G.ended||c.phase!=='question')return;
  c.phase=ok?'saved':'goal';c.results[c.index]=ok?'saved':'wrong';
  if(ok)c.saves++;else{c.conceded++;G.goals=c.conceded}
  renderGame();
  G.catchResultTimer=setTimeout(()=>{
    if(G.ended||project.mode!=='catch'||G.catchSeries!==c)return;
    c.index++;
    if(!G.lives){finish('lose');return}
    if(c.index>=c.queue.length){finish(c.correct.size/c.ids.length*100>=project.catchPercent?'win':'lose');return}
    c.phase='ready';launchCatch();
  },project.reducedMotion?100:1000);
}
function catchTaskNumber(q){
  const c=G.catchSeries,ids=project.catchQuestionIds;
  if(editorMode()||!c)return tr('question')+' '+(ids.indexOf(q.id)+1)+'/'+ids.length;
  return c.index>=c.ids.length?tr('review')+' '+(c.index-c.ids.length+1)+'/'+(c.queue.length-c.ids.length):tr('question')+' '+(c.index+1)+'/'+c.ids.length;
}
function catchStats(){const c=G.catchSeries||newCatchSeries(),pct=c.ids.length?Math.round(c.correct.size/c.ids.length*100):0;return '<span>'+tr('tasks')+' <b>'+c.seen.size+'/'+c.ids.length+'</b></span><span>'+ct('saved')+' <b>'+c.saves+'</b></span><span>'+ct('conceded')+' <b>'+c.conceded+'</b></span>'+(G.ended?'<span>'+ct('accuracy')+' <b>'+pct+'%</b> · '+ct('target')+' ≥ '+project.catchPercent+'%</span>':'')}
function catchStrip(){return '<div class="series-strip catch-strip" aria-live="polite">'+catchStats()+'</div>'}
function catchSVG(kind){
  if(kind==='opponent')return '<svg viewBox="0 0 120 190" aria-hidden="true"><ellipse cx="60" cy="180" rx="43" ry="7" fill="#04160b66"/><circle cx="60" cy="26" r="20" fill="#db9768"/><path d="M37 24Q35-2 64 3q25 4 17 26L70 16l-25 5z" fill="#392b23"/><path d="M37 47h46l23 41-17 10-17-25v51H48V73L31 99 15 88z" fill="#e5323c" stroke="#741823" stroke-width="3"/><path d="M48 113h24l12 28-23 4-10-11-8 22-24-9z" fill="#193659"/><path d="M42 138l-11 38H13l9-38zM77 138l27 34-18 9-27-31z" fill="#f3f5ef"/><path d="M30 171l-22 8 4 8h26l2-12zM103 166l11 12-4 9-28-3-3-10z" fill="#171e28"/><text x="60" y="88" text-anchor="middle" fill="white" font-size="25" font-weight="bold">7</text></svg>';
  if(kind==='gloves')return '<svg viewBox="0 0 230 130" aria-hidden="true"><g fill="#e7f2eb" stroke="#273b37" stroke-width="4" stroke-linejoin="round"><path d="M41 126 26 99 15 62q-4-10 5-13 6-1 15 16L26 30q-2-10 7-11 8-1 12 9l8 24-3-37q0-12 9-12 10 0 10 12l2 36 7-31q3-10 13-7 8 3 6 13l-6 34q11-11 16-6 6 6 0 16L92 99 85 126z"/><path d="m189 126 15-27 11-37q4-10-5-13-6-1-15 16l9-35q2-10-7-11-8-1-12 9l-8 24 3-37q0-12-9-12-10 0-10 12l-2 36-7-31q-3-10-13-7-8 3-6 13l6 34q-11-11-16-6-6 6 0 16l15 29 7 27z"/></g><g stroke="#10a276" stroke-width="12" fill="none"><path d="M39 106h46"/><path d="M145 106h46"/></g></svg>';
  return '<svg viewBox="0 0 60 60" aria-hidden="true"><circle cx="30" cy="30" r="27" stroke="#333" stroke-width="2" fill="#f9faf7"/><path fill="#25292d" d="m30 17 12 9-5 14H23l-5-14zM24 4l-6 9L8 16 6 9zM54 15l-6 10 8 10 3-11zM40 49l10-4 3 5-9 7zM10 39l3 11 13 6-5-12z"/><path stroke="#333" fill="none" stroke-width="2" d="m30 17-11-4M42 26l6-1M37 40l3 9M23 40l-10 10M18 26 8 16"/></svg>'
}
function catchDefaultArt(kind){return window.CATCH_DEFAULT_ART?.[kind]||''}
function catchArtForExport(snapshot){const art={};for(const kind of ['background','opponent','ball','gloves']){const key='catch'+kind[0].toUpperCase()+kind.slice(1);if(!snapshot.media?.[key]&&catchDefaultArt(kind))art[kind]=catchDefaultArt(kind)}return art}
function catchArt(key,kind){const src=project.media[key]||catchDefaultArt(kind);return src?'<img alt="" src="'+esc(src)+'">':catchSVG(kind)}
function catchMarkup(){
  const s=G.catchSeries||newCatchSeries(),phase=editorMode()?'ready':s.phase,aimed=['flight','aim','question','saved','goal'].includes(phase),x=aimed?catchLaneX(s.lane):50;
  const background=project.media.catchBackground||catchDefaultArt('background');
  const text=editorMode()?ct('preview'):phase==='flight'?ct('shot'):phase==='aim'?ct('move'):phase==='question'?ct('await'):phase==='saved'?ct('catch'):phase==='goal'?ct('goal'):ct(project.catchAssist?'introAssist':'intro');
  const actions=editorMode()?'':phase==='ready'&&!G.running?'<button class="game-button" data-act="catch-shot">'+esc(tr('start'))+'</button>':'';
  return '<section class="catch-surface '+(background?'custom-catch-bg':'')+'" id="catchSurface" tabindex="'+(editorMode()?'-1':'0')+'" aria-label="'+esc(ct('move'))+'" data-phase="'+phase+'" style="'+(background?'background-image:url('+esc(background)+');background-position:center;background-size:cover;':'')+'--catch-x:'+x+'%;--catch-y:'+s.targetY+'%;--glove-x:'+s.gloveX+'%;--glove-y:'+s.gloveY+'%;--catch-duration:'+(project.reducedMotion?40:project.catchSpeed)+'ms">'+
    '<div class="catch-landscape" aria-hidden="true"><i></i><b></b></div><div class="catch-opponent">'+catchArt('catchOpponent','opponent')+'</div>'+
    '<div class="catch-net"></div><div class="catch-target" aria-hidden="true"></div><div class="catch-ball">'+catchArt('catchBall','ball')+'</div>'+
    '<div class="catch-gloves">'+catchArt('catchGloves','gloves')+'</div><div class="keeper-hint catch-hint" aria-live="polite">'+esc(text)+actions+'</div></section>';
}
function renderCatchTaskEditor(){
  if(PLAY_ONLY)return;const box=$('#catchTaskEditor');if(!box)return;
  box.innerHTML=catchQuestions().map((q,i)=>'<details class="keeper-task-item" '+(G.catchEditIndex===i?'open':'')+'><summary>Задание '+(i+1)+': '+esc(q.text).slice(0,42)+'</summary><div class="keeper-task-body">'+renderInlineTask(q,'catch:'+i)+'<label>Баллы<input type="number" min="0" data-catch-index="'+i+'" data-catch-key="points" value="'+(q.points??100)+'"></label><label>Подсказка<input data-catch-index="'+i+'" data-catch-key="hint" value="'+esc(q.hint||'')+'"></label><label>Пояснение<textarea data-catch-index="'+i+'" data-catch-key="explanation">'+esc(q.explanation||'')+'</textarea></label><button data-delete-catch="'+i+'" type="button">Удалить задание</button></div></details>').join('')+'<button id="addCatchTask" type="button">＋ Добавить задание</button>';
}
function syncCatchEditor(){
  if(PLAY_ONLY)return;
  for(const [id,value] of [['catchMediaSettings',project.mode!=='catch'],['catchTasksWrap',project.mode!=='catch']]){const e=$('#'+id);if(e)e.hidden=value}
  for(const k of ['catchShuffle','catchReview','catchAssist']){const el=$('#'+k);if(el)el.checked=project[k]}
  const speed=$('#catchSpeed');if(speed)speed.value=project.catchSpeed;const percent=$('#catchPercent');if(percent)percent.value=project.catchPercent;
  for(const k of ['catchBackground','catchOpponent','catchBall','catchGloves']){const el=$('#'+k+'Preview');if(el){const src=project.media[k]||catchDefaultArt(k.slice(5).toLowerCase());el.style.backgroundImage=src?'url("'+src+'")':'';el.textContent=src?'':'По умолчанию'}}
}
function bindCatchEditor(){
  const box=$('#catchTaskEditor');
  if(box){
    const select=(q,i)=>{if(G.editorTest)$('#testGame').onclick();G.catchEditIndex=i;activeQ=q.id;G.previewQuestionId=q.id;G.order=[];G.task=true};
    const input=e=>{const el=e.target,m=(el.dataset.player||'').match(/^catch:(\d+)$/),i=m?+m[1]:Number(el.dataset.catchIndex),q=catchQuestions()[i];if(!q)return;select(q,i);
      if(el.dataset.catchKey){const k=el.dataset.catchKey;q[k]=k==='points'?Math.max(0,+el.value||0):el.value}
      else if(el.classList.contains('inline-type')){q.type=el.value;if(q.type==='single'){const c=q.options.find(x=>x.correct)||q.options[0];q.options.forEach(o=>o.correct=o===c)}if(q.type==='order')q.options.forEach(o=>o.correct=false);renderCatchTaskEditor()}
      else if(el.classList.contains('inline-question')){q.text=el.value;const sum=el.closest('details')?.querySelector('summary');if(sum)sum.textContent='Задание '+(i+1)+': '+q.text.slice(0,42)}
      else if(el.classList.contains('inline-option-text'))q.options[+el.dataset.i].text=el.value;
      else if(el.classList.contains('inline-accepted'))q.accepted=el.value.split('\n').filter(Boolean);
      else if(el.classList.contains('inline-correct')){if(q.type==='single')q.options.forEach((o,j)=>o.correct=j===+el.dataset.i);else q.options[+el.dataset.i].correct=el.checked}
      changed(false);renderGame();
    };box.oninput=input;box.onchange=input;
    box.onclick=e=>{
      if(e.target.closest('#addCatchTask')){const q=question();project.questions.push(q);project.catchQuestionIds.push(q.id);select(q,project.catchQuestionIds.length-1);renderCatchTaskEditor();changed();return}
      const del=e.target.closest('[data-delete-catch]');if(del){if(project.catchQuestionIds.length<=1){toast('Оставьте хотя бы одно задание.');return}const id=project.catchQuestionIds.splice(+del.dataset.deleteCatch,1)[0];project.questions=project.questions.filter(q=>q.id!==id);G.task=false;G.previewQuestionId=null;renderCatchTaskEditor();changed();return}
      const add=e.target.closest('.add-inline-option');if(add){const i=+add.dataset.player.split(':')[1],q=catchQuestions()[i];if(q){q.options.push({id:uid(),text:'Новый вариант',correct:false});select(q,i);renderCatchTaskEditor();changed()}}
    };
  }
  for(const k of ['catchShuffle','catchReview','catchAssist','catchSpeed','catchPercent']){const el=$('#'+k);if(el)el.onchange=()=>{project[k]=el.type==='checkbox'?el.checked:Number(el.value);reset();changed(false)}}
  for(const k of ['catchBackground','catchOpponent','catchBall','catchGloves']){const el=$('#'+k+'File');if(el)el.onchange=e=>mediaInput(e.target,k)}
}
