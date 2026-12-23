'use strict';
// Shared instructional statistics and optional independent review after a match.
function lessonReset(){G.answerLog=new Map();G.fieldSeen=new Set();G.fieldCorrect=new Set();G.review=null;G.reviewDone=null;G.oralReveal=false}
function questionAnswer(q){
  if(q.type==='oral')return q.explanation||'';
  if(q.type==='text')return (q.accepted||[]).filter(Boolean).join(' / ');
  if(q.type==='order')return (q.options||[]).map(o=>o.text).join(' → ');
  return (q.options||[]).filter(o=>o.correct).map(o=>o.text).join(' · ');
}
function answerText(q){
  if(q.type==='oral')return tr('oralName');
  if(q.type==='text')return $('#runtimeTextAnswer')?.value||'';
  if(q.type==='order')return G.order.map(id=>q.options.find(o=>o.id===id)?.text||'').join(' → ');
  return q.options.filter(o=>G.selected.has(o.id)).map(o=>o.text).join(' · ');
}
function recordCommonAnswer(q,ok){
  const old=G.answerLog.get(q.id)||{attempts:0,wrong:0,correct:false,last:'',lastOk:false};
  old.attempts++;old.wrong+=ok?0:1;old.correct||=ok;old.last=answerText(q);old.lastOk=ok;
  G.answerLog.set(q.id,old);
}
function recordFieldAnswer(q,ok){
  G.fieldSeen.add(q.id);G.completed=G.fieldSeen.size;
  if(ok&&(project.fieldScoring==='repeat'||!G.fieldCorrect.has(q.id)))G.points+=questionPoints(q);
  if(ok)G.fieldCorrect.add(q.id);
}
function questionPoints(q){const n=Number(q.points);return Number.isFinite(n)&&n>=0?n:100}
function lessonQuestions(){
  if(project.mode==='keeper')return keeperQuestions();
  if(project.mode==='catch')return catchQuestions();
  const byId=new Map(fieldQuestions().map(q=>[q.id,q]));
  if(editorMode()&&G.previewQuestionId)return [...byId.values()];
  const players=project.fieldPassMode==='ordered'?orderedPlayers():project.players;
  return players.map(p=>byId.get(p.questionId)).filter(Boolean);
}
function reviewIds(){return lessonQuestions().filter(q=>(G.answerLog.get(q.id)?.wrong||0)>0).map(q=>q.id)}
function lessonResultMarkup(){
  if(editorMode())return '';
  const rows=lessonQuestions().map((q,i)=>{
    const log=G.answerLog.get(q.id),mark=!log?tr('notTried'):log.wrong?tr('mistake'):tr('correct');
    const correct=questionAnswer(q);
    return `<li class="lesson-review-row ${!log?'unseen':log.wrong?'mistake':'correct'}"><strong>${i+1}. ${esc(q.text)}</strong><span>${esc(mark)}${log?.attempts>1?' · '+esc(tr('attempts'))+': '+log.attempts:''}</span>${log?.last?`<span>${esc(tr('lastAnswer'))}: ${esc(log.last)}</span>`:''}${correct?`<span>${esc(tr('rightAnswer'))}: ${esc(correct)}</span>`:''}${q.explanation&&q.type!=='oral'?`<small>${esc(q.explanation)}</small>`:''}</li>`;
  }).join('');
  const errors=reviewIds(),done=G.reviewDone;
  return `<div class="lesson-result"><details><summary>${esc(tr('reviewQuestions'))} · ${G.answerLog.size}/${lessonQuestions().length}</summary><ol>${rows}</ol></details>${errors.length?`<button class="game-button" data-act="review-errors">${esc(tr('retryMistakes'))} (${errors.length})</button>`:''}${done?`<p>${esc(tr('review')+' · '+tr('accuracy'))} ${done.correct}/${done.total}</p>`:''}</div>`;
}
function startLessonReview(){if(!G.ended||editorMode())return;const ids=reviewIds();if(!ids.length)return;G.review={ids,index:0,correct:0};G.reviewDone=null;openReviewTask()}
function openReviewTask(){G.task=true;G.pending=null;G.selected=new Set();G.order=[];G.feedback='';G.locked=false;G.oralReveal=false;renderGame()}
function reviewQuestion(){return G.review&&project.questions.find(q=>q.id===G.review.ids[G.review.index])}
function advanceLessonReview(){const review=G.review;if(!review)return;G.task=false;if(++review.index>=review.ids.length){G.reviewDone={correct:review.correct,total:review.ids.length};G.review=null;renderGame()}else openReviewTask()}
function cancelLessonReview(){if(!G.review)return;clearTimeout(G.feedbackTimer);G.task=false;G.review=null;renderGame()}
