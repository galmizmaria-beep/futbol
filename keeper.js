'use strict';

function normalizeKeeperRules(p){
  if(!['all','goals','accuracy','first'].includes(p.keeperWin))p.keeperWin='all';
  p.keeperGoals=clamp(Math.round(Number(p.keeperGoals)||3),1,999);
  p.keeperPercent=clamp(Math.round(Number(p.keeperPercent)||80),1,100);
  if(p.keeperGuaranteed)p.keeperRetry=false;
}

function newSeries(){
  const ids=project.keeperQuestionIds.slice();
  if(project.keeperShuffle){
    for(let i=ids.length-1;i>0;i--){
      const j=Math.floor(Math.random()*(i+1));
      [ids[i],ids[j]]=[ids[j],ids[i]];
    }
  }
  return {ids,queue:ids.slice(),index:0,correct:new Set(),seen:new Set(),results:[],retry:false};
}

function goalTarget(){
  if(project.keeperWin==='first')return 1;
  return project.keeperWin==='goals'?project.keeperGoals:0;
}

// A review or another round can repair a mistake, but can never earn duplicate points.
function recordKeeperAnswer(q,ok){
  const series=G.series;
  series.seen.add(q.id);
  G.completed=series.seen.size;
  if(ok&&!series.correct.has(q.id)){
    G.points+=questionPoints(q);
    series.correct.add(q.id);
  }
  if(!ok){
    series.results[series.index]='wrong';
    if(project.keeperReview&&series.index<series.ids.length)series.queue.push(q.id);
  }
}

function settlePenalty(outcome){
  const s=G.series;
  s.results[s.index]=outcome;
  if(outcome==='goal')G.goals++;
  if(!G.lives)return 'lose';
  const target=goalTarget();
  if(target&&G.goals>=target)return 'win';
  if(outcome==='saved'&&project.keeperRetry&&!s.retry){
    s.retry=true;
    return null;
  }
  s.retry=false;
  s.index++;
  if(s.index<s.queue.length)return null;
  if(!target){
    const passed=project.keeperWin==='all'||100*s.correct.size>=project.keeperPercent*s.ids.length;
    return passed?'win':'lose';
  }
  s.index=0;
  s.queue=s.ids.slice();
  s.results=[];
  return null;
}

function takePenalty(x,y){
  const s=G.series;
  const p={type:'shot',x,y,goalPoint:goalCoordinates(x,y),questionId:s.queue[s.index]};
  if(s.retry)shot(true,p);
  else openTask(p);
}

function penaltyOutcome(correct,inside,chance){
  if(!correct)return 'wrong';
  if(!inside)return 'miss';
  if(project.keeperGuaranteed||Math.random()>=chance)return 'goal';
  return 'saved';
}

function keeperTaskNumber(q){
  const s=G.series;
  if(editorMode()){
    const ids=project.keeperQuestionIds;
    return tr('question')+' '+(ids.indexOf(q.id)+1)+'/'+ids.length;
  }
  if(s.index>=s.ids.length)return tr('review')+' '+(s.index-s.ids.length+1)+'/'+(s.queue.length-s.ids.length);
  return tr('question')+' '+(s.index+1)+'/'+s.ids.length;
}

function seriesMarkup(){
  const s=G.series;
  const total=s.ids.length;
  const target=goalTarget();
  const goal=target?tr('goals')+' '+G.goals+'/'+target:
    project.keeperWin==='accuracy'?tr('accuracy')+' ≥ '+project.keeperPercent+'%':'';
  const label=s.retry&&!G.ended?tr('retry'):s.index>=total&&!G.ended?tr('review')+' '+(s.index-total+1)+'/'+(s.queue.length-total):goal;
  const icons={goal:'✓',wrong:'×',saved:'◆',miss:'↗'};
  const names={goal:tr('goal'),wrong:tr('incorrect'),saved:tr('saved'),miss:tr('miss')};
  const start=Math.min(Math.max(0,s.index-5),Math.max(0,s.queue.length-12));
  const dots=s.queue.slice(start,start+12).map((id,n)=>{
    const i=start+n, outcome=s.results[i];
    const current=i===s.index&&!G.ended;
    const hint=(i+1)+' · '+(names[outcome]||tr('question'));
    return `<span class="penalty-dot ${outcome||''}" title="${esc(hint)}" aria-label="${esc(hint)}" ${current?'aria-current="step"':''}>${icons[outcome]||''}</span>`;
  }).join('');
  return `<div class="series-strip" aria-live="polite">
    <strong>${tr('tasks')} ${s.seen.size}/${total}</strong>
    <div class="penalty-dots">${start?'…':''}${dots}${start+12<s.queue.length?'…':''}</div>
    ${label?`<strong>${label}</strong>`:''}
  </div>`;
}

function keeperStats(){
  const s=G.series;
  const percent=Math.floor(100*s.correct.size/Math.max(1,s.ids.length));
  return `<span>${tr('tasks')} <b>${s.seen.size}/${s.ids.length}</b></span>
    <span>${tr('accuracy')} <b>${s.correct.size}/${s.ids.length} · ${percent}%</b></span>
    <span>${tr('goals')} <b>${G.goals}${goalTarget()?'/'+goalTarget():''}</b></span>`;
}
