import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';


const read=name=>readFileSync(new URL('../'+name,import.meta.url),'utf8');
const index=read('index.html');
const sources=[...index.matchAll(/<script src="([^"?]+)\?v=/g)].map(m=>read(m[1]));
function harness(scripts=sources,storage={getItem(){},setItem(){},removeItem(){}},extra={}){
  const events=new Map(), elements=new Map(),timers=new Map();
  let tick;
  const element=()=>({
    style:{setProperty(){}},dataset:{},classList:{add(){},remove(){},toggle(){}},
    closest(){return this},listeners:{},addEventListener(key,fn){this.listeners[key]=fn},insertAdjacentHTML(){},
    append(){},add(){},showModal(){this.open=true},close(){this.open=false;this.listeners.close?.()},
    getBoundingClientRect(){return {left:0,top:0,width:100,height:100}}
  });
  const doc={
    body:element(),head:element(),createElement:element,querySelectorAll:()=>[],
    querySelector(selector){
      if(!elements.has(selector))elements.set(selector,element());
      return elements.get(selector);
    },
    addEventListener(key,fn){events.set(key,fn)},removeEventListener(key){events.delete(key)}
  };
  const ctx=vm.createContext({
    crypto,window:{addEventListener:doc.addEventListener},document:doc,localStorage:storage,
    confirm:()=>true,Option:class{constructor(label,value){this.value=value}},
    requestAnimationFrame(){},clearInterval(){tick=null},setInterval(fn){tick=fn;return 1},
    setTimeout(fn){const id=Symbol();timers.set(id,fn);return id},clearTimeout(id){timers.delete(id)},...extra
  });
  const run=code=>vm.runInContext(code,ctx);
  for(const script of scripts)run(script);
  const flush=()=>{while(timers.size){const [id,fn]=timers.entries().next().value;timers.delete(id);fn()}};
  function aim(x=50,y=40){
    run("$('#keeperBall')._bound=0;bindAim()");
    doc.querySelector('#keeperBall').onpointerdown({preventDefault(){},stopPropagation(){},pointerId:1,clientX:50,clientY:82});
    events.get('pointerup')({pointerId:1,clientX:x,clientY:y});
  }
  function answer(ok=true){
    assert.equal(run('G.task'),true);
    run('G.selected=new Set([curQ().options['+(ok?0:1)+'].id]);checkTask();checkTask()');
    flush();
  }
  return {run,flush,aim,answer,fire:key=>events.get(key)(),tick:()=>tick(),html:()=>doc.querySelector('#game').innerHTML};
}
function game(count,settings={}){
  const h=harness();
  h.run(`Object.assign(project,{mode:'keeper',soundEnabled:false,keeperGuaranteed:true},${JSON.stringify(settings)});
    while(keeperQuestions().length<${count}){
      const q=question();project.questions.push(q);project.keeperQuestionIds.push(q.id)
    }
    sync();G.editorTest=true;reset();start();`);
  return h;
}

test('A goal does not finish a new series, and a miss does not cost a life',()=>{
  const h=game(2);
  h.aim();assert.match(h.html(),/Задание 1\/2/);h.answer();
  assert.equal(h.run('G.ended'),false);
  assert.match(h.html(),/Задания 1\/2/);assert.match(h.html(),/penalty-dot goal/);
  h.aim(3,3);h.answer();
  assert.equal(h.run('[G.result,G.points,G.completed,G.goals,G.lives].join()'),'win,200,2,1,3');
  assert.match(h.html(),/2\/2 · 100%/);
});
test('Lives, one review per mistake, unique points and inclusive accuracy threshold',()=>{
  const h=game(2,{keeperReview:true,keeperWin:'accuracy',keeperPercent:50});
  h.aim();h.answer(false);h.aim();h.answer(false);
  assert.match(h.html(),/Повтор ошибок 1\/2/);
  h.aim();h.answer(true);h.aim();h.answer(false);
  assert.equal(h.run('G.result'),'lose');assert.equal(h.run('G.lives'),0);
  const b=game(2,{keeperWin:'accuracy',keeperPercent:50});
  b.aim();b.answer(false);b.aim();b.answer();
  assert.equal(b.run('G.result'),'win');
  const c=game(2,{keeperReview:true,keeperWin:'accuracy',keeperPercent:80});
  c.aim();c.answer(false);c.aim();c.answer();c.aim();c.answer();
  assert.equal(c.run('[G.result,G.points,G.completed,G.lives].join()'),'win,200,2,2');
  const d=game(1,{keeperReview:true,keeperWin:'accuracy',keeperPercent:80});
  d.aim();d.answer(false);d.aim();d.answer(false);
  assert.equal(d.run('[G.result,G.lives].join()'),'lose,1');
});
test('Goal mode cycles tasks without duplicate credit, first-goal mode ends early',()=>{
  const h=game(1,{keeperWin:'goals',keeperGoals:3});
  for(let n=0;n<3;n++){h.aim();h.answer()}
  assert.equal(h.run('[G.result,G.goals,G.points,G.completed].join()'),'win,3,100,1');
  const b=game(3,{keeperWin:'first'});b.aim();b.answer();
  assert.equal(b.run('[G.result,G.completed].join()'),'win,1');
  b.run('delete project.keeperWin;ensure()');assert.equal(b.run('project.keeperWin'),'first');
});
test('One retry on a save skips the question and does not award points twice',()=>{
  const h=game(1,{keeperRetry:true,keeperGuaranteed:false});
  h.run('Math.random=()=>0');h.aim();h.answer();
  assert.match(h.html(),/Ещё удар без задания/);
  h.aim();assert.equal(h.run('G.task'),false);h.flush();
  assert.equal(h.run('[G.result,G.goals,G.points].join()'),'win,0,100');
});
test('Timeout after scoring shows a distinct result, resets cancel pending shots',()=>{
  const h=game(2);h.aim();h.answer();h.run('G.time=1');h.tick();
  assert.equal(h.run('G.result'),'timeout');
  assert.match(h.html(),/Время закончилось/);
  h.run('reset();start()');h.aim();h.run('G.selected.add(curQ().options[0].id);checkTask();continueTask();reset()');
  h.flush();assert.equal(h.run('[G.running,G.goals,G.points].join()'),'false,0,0');
});
test('Shuffling preserves the selected questions and ignores field tasks',()=>{
  const h=game(5,{keeperShuffle:true});
  h.run('Math.random=()=>0;reset();start()');
  assert.equal(h.run('G.series.ids[0]===project.keeperQuestionIds[1]'),true);
  assert.equal(h.run('G.series.ids.slice().sort().join()===project.keeperQuestionIds.slice().sort().join()'),true);
});
test('Font options and exported HTML use local runtime and selected fonts only',()=>{
  const h=game(2);
  assert.equal(h.run("$('#answerFont').innerHTML.match(/<option /g).length"),20);
  h.run("project.theme.questionFont=fontGroups['Для всех устройств'][0][1];project.theme.answerFont='Nunito, sans-serif';project.meta.title='Мяч </script>';sync()");
  const html=h.run('exportHtml()');
  assert.match(html,/Comic Sans MS/);assert.match(html,/Comic Relief/);
  assert.match(html,/font-family: 'Nunito'/);assert.doesNotMatch(html,/font-family: 'Lobster'/);
  assert.match(html,/U\+0400-045F/);assert.match(html,/SIL OPEN FONT LICENSE/);
  const scripts=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m=>m[1]);
  assert.equal(scripts.length,2);
  const out=harness(scripts);
  out.aim();out.answer();out.aim();out.answer();
  assert.equal(out.run('G.result'),'win');
  assert.equal(out.run('project.meta.title'),'Мяч </script>');
});
test('Field mode pass still awards points',()=>{
  const h=harness();
  h.run("G.editorTest=true;project.soundEnabled=false;reset();openTask({type:'pass',to:'partner',questionId:fieldQuestions()[0].id})");
  h.answer();assert.equal(h.run('[G.active,G.completed,G.points].join()'),'partner,1,100');
});
test('Settings toggle dependent controls and undo restores the target',()=>{
  const h=game(2);
  h.run(`function configure(id,value,type='select-one'){
    $('#penaltySettings').listeners.change({target:{id,type,value,checked:value}});
  }
  configure('keeperWin','goals');configure('keeperGoals','5');`);
  assert.equal(h.run("$('#keeperGoals').hidden"),false);
  assert.equal(h.run("$('#keeperPercent').hidden"),true);
  assert.equal(h.run('goalTarget()'),5);
  h.run('restore(hi-1)');
  assert.equal(h.run('goalTarget()'),3);
  assert.equal(h.run("$('#keeperRetry').disabled"),true);
  h.run("configure('keeperGuaranteed',false,'checkbox');configure('keeperRetry',true,'checkbox')");
  assert.equal(h.run("$('#keeperRetry').disabled"),false);
  assert.equal(h.run('project.keeperRetry'),true);
});
test('All five task formats can be completed in the same series',()=>{
  const h=game(5);
  for(const type of ['multiple','single','text','oral','order']){
    h.run(`keeperQuestions()[G.series.index].type='${type}'`);
    h.aim();
    h.run(`G.selected.add(curQ().options[0].id);$('#runtimeTextAnswer').value='ответ';
      G.order=curQ().options.map(o=>o.id);checkTask();if(curQ().type==='oral')checkTask(true);`);
    h.flush();
  }
  assert.equal(h.run('[G.result,G.points,G.completed,G.lives].join()'),'win,500,5,3');
});
test('All editor languages have the penalty labels and all bundled families include Cyrillic',()=>{
  const h=harness();
  for(const locale of [...index.matchAll(/<option value="([a-z]{2})">/g)].map(m=>m[1])){
    assert.equal(h.run(`['tasks','accuracy','review','retry','miss'].every(k=>!!I18N['${locale}']?.[k])`),true,locale);
  }
  assert.equal(h.run("Object.values(window.FOOTBALL_FONTS).every(css=>css.includes('U+0400-045F')&&css.includes('data:font/woff2;base64,d09GMg'))"),true);
});

const draftKey='football-editor-draft-v2';
function draftStorage(value=null){
  return {
    value,writes:0,
    getItem(key){assert.equal(key,draftKey);return this.value},
    setItem(key,next){assert.equal(key,draftKey);this.writes++;this.value=next},
    removeItem(key){assert.equal(key,draftKey);this.value=null}
  };
}
const importText=(h,text)=>h.run('loadProject')({target:{files:[{text:async()=>text}]}});
const currentTitle=h=>h.run('project.meta.title');
function reopen(storage){
  const h=harness(sources,storage);
  assert.equal(h.run("$('#resumeDialog').open"),true);
  h.run("$('#resumeProject').onclick()");
  assert.equal(h.run("$('#resumeDialog').open"),false);
  return h;
}

test('Import replaces a starter draft immediately, without edits or a timer tick',async()=>{
  const storage=draftStorage(harness().run('JSON.stringify(project)'));
  const lesson=game(15).run("project.meta.title='Серия пенальти';JSON.stringify(project)");
  const first=reopen(storage);
  await importText(first,lesson);
  assert.equal(storage.writes,1);
  assert.equal(JSON.parse(storage.value).meta.title,'Серия пенальти');
  const second=reopen(storage);
  assert.equal(second.run("$('#resumeTitle').textContent"),'Серия пенальти');
  assert.equal(currentTitle(second),'Серия пенальти');
  assert.equal(second.run('keeperQuestions().length'),15);
  assert.equal(second.run('history.length'),1);
  assert.equal(storage.writes,1);
});

test('Pending edits flush on hide, undo and redo survive refresh, and reset cancels writes',()=>{
  const storage=draftStorage();
  const h=harness(sources,storage);
  const title=currentTitle(h);
  h.run("project.meta.title='Изменение';changed(false)");
  assert.equal(storage.value,null);
  h.fire('pagehide');
  assert.equal(currentTitle(reopen(storage)),'Изменение');
  h.run('restore(0);document.visibilityState="hidden"');
  h.fire('visibilitychange');
  assert.equal(currentTitle(reopen(storage)),title);
  h.run('restore(1)');h.flush();
  assert.equal(currentTitle(reopen(storage)),'Изменение');
  h.run("project.meta.title='Ещё правка';changed(false);newProject()");
  h.flush();h.fire('pagehide');
  assert.equal(storage.value,null);
});

test('Malformed drafts stay available for download and can be replaced by a valid file',async()=>{
  const storage=draftStorage('{"unfinished"');
  const h=harness(sources,storage);
  assert.equal(h.run("$('#resumeDialog').open && $('#resumeProject').disabled"),true);
  assert.match(h.run("$('#resumeError').textContent"),/Не удалось/);
  await importText(h,'{}');h.flush();h.fire('pagehide');
  assert.equal(storage.value,'{"unfinished"');
  assert.equal(h.run("$('#resumeDialog').open"),true);
  const lesson=game(3).run('JSON.stringify(project)');
  await importText(h,lesson);
  assert.equal(h.run("$('#resumeDialog').open"),false);
  assert.equal(reopen(storage).run('keeperQuestions().length'),3);
});

test('A failed import preserves the active project, history and pending save',async()=>{
  const storage=draftStorage();
  const h=harness(sources,storage);
  h.run("project.meta.title='Исходный';changed(false)");
  await importText(h,'{"questions":[{"text":"Test"}],"players":[null]}');
  assert.equal(currentTitle(h),'Исходный');
  assert.equal(h.run('history.length'),2);
  h.flush();
  assert.equal(currentTitle(reopen(storage)),'Исходный');
});

test('Storage errors show an explicit warning and keep the previous draft intact',async()=>{
  const previous=harness().run('JSON.stringify(project)');
  const storage=draftStorage(previous);
  const h=reopen(storage);
  storage.setItem=()=>{throw Object.assign(new Error(),{name:'QuotaExceededError'})};
  await importText(h,game(4).run('JSON.stringify(project)'));
  assert.equal(h.run('keeperQuestions().length'),4);
  assert.equal(storage.value,previous);
  assert.match(h.run("$('#saveState').textContent"),/Черновик не сохранён/);
  storage.getItem=()=>{throw new Error('Blocked')};
  const blocked=harness(sources,storage);
  assert.match(blocked.run("$('#saveState').textContent"),/недоступен/);
});

test('A late file read and a previous save timer cannot replace a newer import',async()=>{
  const storage=draftStorage();
  const h=harness(sources,storage);
  h.run("project.meta.title='Правка';changed(false)");
  let resolve;
  const slow=importText(h,new Promise(done=>{resolve=done}));
  await importText(h,game(3).run('JSON.stringify(project)'));
  resolve(game(2).run('JSON.stringify(project)'));
  await slow;h.flush();
  assert.equal(storage.writes,1);
  assert.equal(reopen(storage).run('keeperQuestions().length'),3);
});

// An asynchronous transaction mock tests the large-draft path regardless of localStorage quota.
function indexedDraft(){let value,created=false;const db={objectStoreNames:{contains:()=>created},createObjectStore(){created=true},close(){},transaction(){const tx={objectStore(){function request(result,commit){const req={};queueMicrotask(()=>{req.result=result;req.onsuccess?.();commit?.();tx.oncomplete?.()});return req}return {get(){return request(value)},put(next){return request('active',()=>{value=next})}}}};return tx}};return {open(){const req={};queueMicrotask(()=>{req.result=db;if(!created)req.onupgradeneeded?.();req.onsuccess?.()});return req},value:()=>value}}
const idle=()=>new Promise(setImmediate);
test('Large customized drafts use IndexedDB and resume with exact custom media even when localStorage is full',async()=>{
  const indexedDB=indexedDraft(),storage=draftStorage();storage.setItem=()=>{throw Object.assign(new Error(),{name:'QuotaExceededError'})};
  const h=harness(sources,storage,{indexedDB});await idle();
  const custom=h.run("project.mode='keeper';project.meta.title='Мой проект';project.media.keeperBackground='data:image/png;base64,'+'A'.repeat(6*1024*1024);project.media.keeper='data:image/gif;base64,custom';JSON.stringify(project)");
  await importText(h,custom);assert.equal(JSON.parse(indexedDB.value()).meta.title,'Мой проект');assert.equal(storage.value,null);
  const reopened=harness(sources,storage,{indexedDB});await idle();assert.equal(reopened.run("$('#resumeDialog').open"),true);assert.equal(reopened.run("$('#resumeTitle').textContent"),'Мой проект');await reopened.run("$('#resumeProject').onclick()");assert.equal(reopened.run('project.media.keeperBackground.length'),6*1024*1024+22);assert.equal(reopened.run('project.media.keeper'),'data:image/gif;base64,custom');assert.equal(reopened.run('project.mode'),'keeper');
  await reopened.run('newProject()');assert.equal(indexedDB.value(),null);const fresh=harness(sources,storage,{indexedDB});await idle();assert.ok(!fresh.run("$('#resumeDialog').open"));
});
test('Previous localStorage drafts migrate only after successful continue',async()=>{
  const indexedDB=indexedDraft();const text=harness().run("project.meta.title='Старый черновик';JSON.stringify(project)");const storage=draftStorage(text);
  const h=harness(sources,storage,{indexedDB});await idle();assert.equal(storage.value,text);h.run("$('#resumeProject').onclick()");await idle();assert.equal(storage.value,null);assert.equal(JSON.parse(indexedDB.value()).meta.title,'Старый черновик');
});

test('Game UI color control updates the chrome, persists, and travels in the exported player',()=>{
  const storage=draftStorage();const h=harness(sources,storage);
  assert.doesNotMatch(index.match(/<input id="gameUiColor"[^>]*>/)[0],/disabled/);
  assert.equal(h.run("$('#gameUiColor').value"),'#071b15');
  h.run(`const captures={};$('#game').style.setProperty=(k,v)=>captures[k]=v;$('#gameUiColor').value='#eecc77';$('#gameUiColor').listeners.input();`);
  assert.equal(h.run('project.theme.uiColor'),'#eecc77');
  assert.equal(h.run("captures['--gameUi']"),'#eecc77');
  assert.equal(h.run("captures['--gameUiInk']"),'#000000');
  h.flush();const resumed=reopen(storage);
  assert.equal(resumed.run("$('#gameUiColor').value"),'#eecc77');
  const html=resumed.run('exportHtml()');assert.match(html,/"uiColor":"#eecc77"/);assert.match(html,/custom-game-ui \.series-strip/);
  const scripts=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m=>m[1]);const exported=harness(scripts);exported.run("const captures={};$('#game').style.setProperty=(k,v)=>captures[k]=v;renderGame()");
  assert.equal(exported.run("captures['--gameUi']"),'#eecc77');assert.equal(exported.run("captures['--gameUiInk']"),'#000000');
  h.run("delete project.theme.uiColor;sync();renderGame()");assert.equal(h.run('project.theme.uiColor'),'#071b15');assert.equal(h.run("interfaceInk('#240b55')"),'#ffffff');assert.equal(h.run("normalizeUiColor('bad')"),'#071b15');
});


test('Field scoring is unique by default and optional per correct pass, never exceeding task total in unique mode',()=>{
  const h=harness();h.run("project.mode='field';project.fieldPassMode='free';project.soundEnabled=false;project.players.push(player(1),player(2));ensure();G.editorTest=true;reset();start();");
  for(let i=0;i<5;i++){h.run("openTask({type:'pass',to:project.players[1].id,questionId:project.players[1].questionId})");h.answer(true)}
  assert.equal(h.run('G.points'),100);assert.equal(h.run('G.completed'),1);
  h.run("project.fieldScoring='repeat';reset();start();");for(let i=0;i<5;i++){h.run("openTask({type:'pass',to:project.players[1].id,questionId:project.players[1].questionId})");h.answer(true)}
  assert.equal(h.run('G.points'),500);assert.equal(h.run('G.completed'),1);
});
test('Oral questions reveal the model answer and require a verdict; review does not modify score or lives',()=>{
  const h=game(1);h.run("keeperQuestions()[0].type='oral';keeperQuestions()[0].explanation='Образец ответа';");h.aim();h.run('checkTask()');assert.equal(h.run('G.locked'),false);assert.match(h.html(),/Образец ответа/);h.run('checkTask(false)');assert.equal(h.run('G.lives'),2);h.run('continueTask()');h.flush();assert.equal(h.run('G.ended'),true);assert.match(h.html(),/Повторить ошибки/);
  const score=h.run('G.points');h.run('startLessonReview();checkTask();checkTask(true);continueTask()');assert.equal(h.run('G.points'),score);assert.equal(h.run('G.lives'),2);assert.equal(h.run('G.reviewDone.correct'),1);
});
test('Changing design settings during image processing does not discard the selected file',async()=>{
  const h=harness();h.run("let done;FootballImages.optimize=()=>new Promise(r=>done=r);let testInput={files:[{name:'test.png'}],value:''};let pendingMedia=mediaInput(testInput,'keeperBackground');sync();done({data:'data:image/png;base64,fixture',originalBytes:7,bytes:7});");assert.equal(await h.run('pendingMedia'),true);assert.equal(h.run('project.media.keeperBackground'),'data:image/png;base64,fixture');
});

test('Catch mode is an independent bank; next shot starts automatically, threshold and exhaustion decide result',()=>{
  const h=harness();const before=h.run('JSON.stringify({field:fieldQuestions().map(q=>q.id),keeper:keeperQuestions().map(q=>q.id)})');
  h.run("project.mode='catch';ensure();project.soundEnabled=false;project.catchAssist=true;project.catchQuestionIds.push(question().id);project.questions.push({...question(),id:project.catchQuestionIds[1]});G.editorTest=true;reset()");
  assert.equal(h.run('JSON.stringify({field:fieldQuestions().map(q=>q.id),keeper:keeperQuestions().map(q=>q.id)})'),before);
  h.run('launchCatch()');h.flush();assert.equal(h.run('G.task'),true);h.answer(true);
  assert.equal(h.run('G.catchSeries.saves'),1);assert.equal(h.run('G.points'),100);
  assert.equal(h.run('G.task'),true);h.answer(false);
  assert.equal(h.run('G.catchSeries.conceded'),1);assert.equal(h.run('G.result'),'lose');assert.equal(h.run('G.lives'),2);
  h.run('project.catchPercent=50;reset();launchCatch()');h.flush();h.answer(true);h.answer(false);assert.equal(h.run('G.result'),'win');
  h.run('project.lives=1;reset();launchCatch()');h.flush();h.answer(false);assert.equal(h.run('G.result'),'lose');assert.equal(h.run('G.catchSeries.conceded'),1);
  h.run('reset()');assert.equal(h.run('G.catchSeries.saves'),0);assert.equal(h.run('G.ended'),false);
});
test('Catch free aiming waits for actual glove position; wrong movements and aiming time cost no life, all wrong loses',()=>{
  const h=harness();h.run("project.mode='catch';ensure();project.soundEnabled=false;G.editorTest=true;reset();launchCatch()");h.flush();
  assert.equal(h.run("G.catchSeries.phase"),'aim');h.run('moveCatchGloves(catchLaneX((G.catchSeries.lane+1)%3),G.catchSeries.targetY)');assert.equal(h.run('G.lives'),3);assert.equal(h.run('G.task'),false);
  h.run('G.time=1');h.tick();assert.equal(h.run('G.time'),1);
  h.run('moveCatchGloves(catchLaneX(G.catchSeries.lane),G.catchSeries.targetY)');h.answer(true);assert.equal(h.run('G.result'),'win');assert.equal(h.run('G.catchSeries.saves'),1);
  h.run("project.timerEnabled=false;reset();launchCatch()");h.flush();h.run('moveCatchGloves(catchLaneX(G.catchSeries.lane),G.catchSeries.targetY)');h.answer(false);assert.equal(h.run('G.result'),'lose');assert.equal(h.run('G.lives'),2);
  h.run("window.CATCH_DEFAULT_ART={gloves:'data:image/webp;base64,fixture'}");
  const html=h.run('exportHtml()');assert.match(html,/"mode":"catch"/);assert.match(html,/catch-surface/);assert.match(html,/data:image\/webp;base64,fixture/);
});

test('Optional title screen, return, distinct result visual settings and export',()=>{
  const h=harness();
  assert.equal(h.run('project.titleScreen.enabled'),false);
  assert.doesNotMatch(h.html(),/visual-title-card/);
  h.run("project.titleScreen={...project.titleScreen,enabled:true,title:'Финал чемпионата',rules:'Ответь правильно',story:'Путь к кубку',home:true};G.editorTest=true;reset()");
  assert.match(h.html(),/Финал чемпионата/);
  assert.match(h.html(),/Ответь правильно/);
  h.run("visualAction({target:{closest(){return {dataset:{act:'visual-play'}}}}})");
  assert.doesNotMatch(h.html(),/visual-title-card/);
  h.run("project.resultScreens.win={...project.resultScreens.win,asset:'data:image/png;base64,abc',scene:'data:image/png;base64,def',assetSize:450,assetHeight:330,assetPosition:'left',replayText:'Ещё матч'};finish('win')");
  assert.match(h.html(),/--resultAssetSize:450px/);
  assert.match(h.html(),/--resultAssetML:0/);
  assert.match(h.html(),/result-scene/);
  assert.match(h.html(),/Ещё матч/);
  h.run("visualAction({target:{closest(){return {dataset:{act:'visual-home'}}}}})");
  assert.match(h.html(),/Финал чемпионата/);
  const html=h.run('exportHtml()'),scripts=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m=>m[1]);const exported=harness(scripts);
  assert.match(exported.html(),/Финал чемпионата/);
});

test('Switching between all three projects preserves each independent title, media, final, timer, theme and question bank; exports isolate student mode',()=>{
  const h=harness();
  h.run(`const legacy=defaults();legacy.mode='keeper';legacy.meta.title='Папа, лови!';legacy.lives=7;legacy.timerSeconds=240;
  legacy.media.keeper='data:image/png;base64,PAPA_KEEPER';legacy.media.keeperBackground='data:image/png;base64,PAPA_BG';
  legacy.resultScreens.win.asset='data:image/png;base64,PAPA_WIN';legacy.resultScreens.lose.asset='data:image/png;base64,PAPA_LOSE';
  legacy.theme.uiColor='#123456';legacy.titleScreen={enabled:true,cover:'PAPA_COVER'};legacy.questions[0].text='Задание папы';legacy.keeperQuestionIds=[legacy.questions[0].id];
  openProject(legacy);switchProjectMode('catch');`);
  assert.equal(h.run('project.meta.title'),'Мой футбольный урок');
  assert.equal(h.run('project.lives+":"+project.timerSeconds'),'3:180');
  assert.equal(h.run('project.resultScreens.win.asset+project.resultScreens.lose.asset'),'');
  assert.equal(h.run('project.titleScreen.enabled'),false);
  assert.equal(h.run('project.theme.uiColor'), '#071b15');
  assert.equal(h.run('catchQuestions()[0].text'),'Какой ответ верный?');
  h.run(`project.meta.title='Лови';project.lives=5;project.timerSeconds=90;project.theme.uiColor='#abcdef';project.resultScreens.win.asset='CATCH_WIN';catchQuestions()[0].text='Только ловля';changed(false);switchProjectMode('field');project.meta.title='Поле';project.lives=9;fieldQuestions()[0].text='Только поле';changed(false);switchProjectMode('keeper')`);
  assert.equal(h.run('project.meta.title'),'Папа, лови!');
  assert.equal(h.run('keeperQuestions()[0].text'),'Задание папы');
  assert.equal(h.run('project.resultScreens.win.asset'),'data:image/png;base64,PAPA_WIN');
  assert.equal(h.run('project.theme.uiColor'), '#123456');
  assert.equal(h.run('project.lives+":"+project.timerSeconds'),'7:240');
  h.run("switchProjectMode('catch');const copied=JSON.stringify(project);openProject(JSON.parse(copied));");
  assert.equal(h.run('project.meta.title'),'Лови');
  assert.equal(h.run('catchQuestions()[0].text'),'Только ловля');
  assert.equal(h.run('project.lives+":"+project.timerSeconds'),'5:90');
  assert.equal(h.run('project.resultScreens.win.asset'),'CATCH_WIN');
  assert.equal(h.run('project.theme.uiColor'),'#abcdef');
  assert.equal(h.run("exportHtml().includes('PAPA_WIN')"),false);
  assert.equal(h.run("exportHtml().includes('Только поле')"),false);
  assert.equal(h.run("exportHtml().includes('Только ловля')"),true);
  h.run("switchProjectMode('field')");
  assert.equal(h.run('project.meta.title'),'Поле');
  assert.equal(h.run('project.lives'),9);
  assert.equal(h.run('fieldQuestions()[0].text'),'Только поле');
});

test('Migration retains explicitly authored legacy inactive questions but never copies active common design',()=>{
  const h=harness();
  h.run(`const old=defaults();old.mode='keeper';old.resultScreens.win.asset='DAD';old.questions[0].text='Вопрос вратаря';old.keeperQuestionIds=[old.questions[0].id];
  const q=question();q.text='Свой вопрос ловли';old.questions.push(q);old.catchQuestionIds=[q.id];old.media.catchOpponent='CUSTOM_OPPONENT';old.catchSpeed=1200;
  openProject(old);switchProjectMode('catch');`);
  assert.equal(h.run('catchQuestions()[0].text'),'Свой вопрос ловли');
  assert.equal(h.run('project.media.catchOpponent'),'CUSTOM_OPPONENT');
  assert.equal(h.run('project.catchSpeed'),1200);
  assert.equal(h.run('project.resultScreens.win.asset'),'');
  h.run("switchProjectMode('keeper')");
  assert.equal(h.run('keeperQuestions()[0].text'),'Вопрос вратаря');
  assert.equal(h.run('project.resultScreens.win.asset'),'DAD');
});

test('Legacy catch demo switched from an authored keeper restores original design to keeper, not catch',()=>{
  const h=harness();
  h.run(`const draft=defaults();draft.mode='catch';draft.meta.title='Original keeper project';draft.resultScreens.win.asset='LEGACY_WIN';draft.resultScreens.lose.asset='LEGACY_LOSE';draft.lives=7;draft.questions[0].text='Authored keeper';draft.keeperQuestionIds=[draft.questions[0].id];const cq=question();draft.questions.push(cq);draft.catchQuestionIds=[cq.id];openProject(draft)`);
  assert.equal(h.run('project.resultScreens.win.asset+project.resultScreens.lose.asset'),'');
  assert.equal(h.run('project.lives'),3);
  assert.equal(h.run('catchQuestions()[0].text'),'Какой ответ верный?');
  h.run("switchProjectMode('keeper')");
  assert.equal(h.run('project.resultScreens.win.asset'),'LEGACY_WIN');
  assert.equal(h.run('project.resultScreens.lose.asset'),'LEGACY_LOSE');
  assert.equal(h.run('keeperQuestions()[0].text'),'Authored keeper');
  assert.equal(h.run('project.lives'),7);
});

test('Resume rechecks IndexedDB and a stale tab cannot overwrite or reset a newer project',async()=>{
  const indexedDB=indexedDraft(),storage=draftStorage();
  const open=async()=>{const h=harness(sources,storage,{indexedDB});await idle();return h};
  const first=await open();
  await importText(first,game(3).run("project.meta.title='Первая версия';JSON.stringify(project)"));
  const stale=await open(),dialog=await open();
  await stale.run("$('#resumeProject').onclick()");
  await first.run("project.meta.title='Новая версия';changed(false);flushDraft()");
  await dialog.run("$('#resumeProject').onclick()");
  assert.equal(dialog.run("$('#resumeDialog').open"),true);
  assert.equal(dialog.run("$('#resumeTitle').textContent"),'Новая версия');
  await dialog.run("$('#resumeProject').onclick()");
  assert.equal(currentTitle(dialog),'Новая версия');
  assert.equal(await stale.run("project.meta.title='Моя копия';changed(false);flushDraft()"),false);
  assert.match(stale.run("$('#saveState').textContent"),/другой вкладке/);
  assert.equal(await stale.run('newProject()'),false);
  assert.equal(currentTitle(stale),'Моя копия');
  assert.equal(JSON.parse(indexedDB.value()).meta.title,'Новая версия');
});

test('Latest edited mode resumes even after a visit to an empty mode; another saved mode is selectable',async()=>{
  const storage=draftStorage(),h=harness(sources,storage);
  await importText(h,game(15).run("project.meta.title='';keeperQuestions()[0].text='Первый удар';JSON.stringify(project)"));
  h.run("switchProjectMode('field')");
  const other=harness(sources,storage);
  assert.equal(other.run("$('#resumeMode').value"),'keeper');
  assert.match(other.run("$('#resumeCount').textContent"),/15/);
  assert.equal(other.run("$('#resumeSample').textContent"),'Первый удар');
  other.run("$('#resumeMode').value='field';$('#resumeMode').onchange();$('#resumeProject').onclick()");
  assert.equal(other.run('project.mode'),'field');
  other.run("project.meta.title='Другой урок';changed(false);flushDraft()");
  assert.equal(h.run("project.meta.title='Старое окно';changed(false);flushDraft()"),false);
  const reopened=reopen(storage);
  assert.equal(currentTitle(reopened),'Другой урок');
  reopened.run("switchProjectMode('keeper')");
  assert.equal(reopened.run('keeperQuestions().length'),15);
});

test('Ordered field kickoff covers every assigned question in both directions and in exported HTML',()=>{
  for(const side of ['left','right']){
    const h=harness();
    h.run("$('#addPlayer').onclick();project.fieldPassMode='ordered';project.media.fieldKeeper='opponent';project.soundEnabled=false;project.players[0].x=74;project.players[1].x=22;project.players[1].y=50;$('#fieldKeeperSide').value='"+side+"';$('#fieldKeeperSide').onchange();$('#addQuestion').onclick()");
    assert.equal(h.run('orderedPlayers()[0].x'),side==='left'?22:74);
    assert.equal(h.run('TeacherTools.buildProjectWarnings(project).length'),1); // unassigned extra
    const scripts=[...h.run('exportHtml()').matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m=>m[1]);
    const g=harness(scripts);
    assert.equal(g.run('configuredPoints()'),200);
    g.run("function pass(){const el={dataset:{player:orderedNextId()}};gameClick({target:{closest:q=>q==='[data-player]'?el:null}})}");
    for(let i=0;i<2;i++){
      g.run('pass()');
      assert.match(g.html(),new RegExp('Задание '+(i+1)+'/2'));
      g.answer();
    }
    g.run('fieldGoalShot()');g.flush();
    assert.equal(g.run("[G.result,G.points,G.completed,lessonQuestions().length].join()"),'win,200,2,2');
    assert.match(g.html(),/2\/2/);
  }
});

test('Preflight uses the same shot radius and final player as field gameplay',()=>{
  const h=harness();
  h.run("$('#addPlayer').onclick();project.media.fieldKeeper='keeper';project.fieldPassMode='ordered'");
  const blocked=()=>h.run("TeacherTools.buildProjectWarnings(project).some(w=>w.includes('Удар невозможен'))");
  assert.ok(blocked());
  h.run('Object.assign(project.players[0],{x:50,y:50});Object.assign(project.players[1],{x:51,y:5})');
  assert.ok(blocked());
  h.run("project.fieldPassMode='free'");assert.equal(blocked(),false);
  h.run('project.players[0].x=49.99');assert.ok(blocked());
});

test('Field deletion preserves all other assignments and excludes other modes; free tasks can be assigned and swapped',()=>{
  const h=harness();
  h.run("$('#addPlayer').onclick();const kept=project.players[1].questionId,keeperId=project.keeperQuestionId;const caught=question();project.questions.push(caught);project.catchQuestionIds=[caught.id];activeQ=project.players[0].questionId;qClick({target:{id:'deleteQuestion',closest:()=>null}})");
  assert.ok(h.run('project.players[1].questionId===kept&&keeperId===project.keeperQuestionId'));
  assert.ok(h.run('project.players.every(p=>fieldQuestions().some(q=>q.id===p.questionId))'));
  assert.equal(h.run('fieldQuestions().length'),2);
  h.run("$('#addQuestion').onclick();const spare=activeQ;$('#addPlayer').onclick()");
  assert.ok(h.run('project.players[2].questionId===spare'));
  assert.equal(h.run('fieldQuestions().length'),3);
  h.run("$('#playerList').onchange({target:{classList:{contains:c=>c==='player-question'},dataset:{id:project.players[1].id},value:spare}})");
  assert.ok(h.run('project.players[1].questionId===spare&&project.players[2].questionId===kept'));
  assert.doesNotMatch(h.run("$('#playerList').innerHTML"),new RegExp(h.run('keeperId')));
});

test('Image processing blocks downloads, export and preflight until the chosen asset is ready',async()=>{
  const h=harness();
  h.run("let resolveImage,download;dl=s=>download=s;FootballImages.optimize=()=>new Promise(r=>resolveImage=r);const loading=mediaInput({files:[{}]},'keeperBackground');$('#saveBtn').onclick();$('#teacherCheckBtn').onclick()");
  for(const id of ['htmlBtn','embedBtn','minifyBtn'])await h.run("$('#"+id+"').onclick()");
  assert.ok(h.run("!download&&!$('#teacherPreflight').open"));
  assert.match(h.run("$('#toast').textContent"),/обработка/i);
  await h.run("resolveImage({data:'data:image/png;base64,latest',originalBytes:7,bytes:7});loading");
  h.run("$('#saveBtn').onclick()");
  assert.equal(JSON.parse(h.run('download')).media.keeperBackground,'data:image/png;base64,latest');
});

test('Goalkeeper oral example, hint and points can be edited directly and persist',()=>{
  const storage=draftStorage(),h=harness(sources,storage);
  h.run("switchProjectMode('keeper');function edit(field,value){inlineTaskInput({target:{value,dataset:{player:'keeper:0'},classList:{contains:c=>c==='inline-'+field}}})}edit('type','oral');edit('points','35');edit('hint','Подсказка');edit('explanation','Образец');flushDraft()");
  const g=reopen(storage);
  assert.match(g.run("$('#keeperTaskEditor').innerHTML"),/Образец устного ответа/);
  assert.doesNotMatch(g.run("$('#keeperTaskEditor').innerHTML"),/Добавить вариант|Готово/);
  assert.equal(g.run('TeacherTools.buildProjectWarnings(project).length'),0);
  assert.equal(g.run("const q=keeperQuestion();[q.points,q.hint,q.explanation].join()"),'35,Подсказка,Образец');
});

test('Text stays visible, escaped and read-only during feedback, then clears on retry',()=>{
  const h=game(1);
  h.run("Object.assign(keeperQuestion(),{type:'text',accepted:['answer'],explanation:'Explanation'})");
  h.aim();
  h.run("$('#runtimeTextAnswer').value='<нет>';checkTask()");
  assert.match(h.html(),/value="&lt;нет&gt;" readonly/);
  h.run('continueTask()');h.flush();h.run('startLessonReview()');
  assert.match(h.html(),/id="runtimeTextAnswer"[^>]+value=""/);
  h.run("$('#runtimeTextAnswer').value='answer';checkTask()");
  assert.match(h.html(),/value="answer" readonly/);
});

test('Maximized legacy goal art fills the pitch and hit tests follow the cropped image in both orientations',()=>{
  const h=harness();
  h.run("const old=defaults();old.mode='keeper';delete old.media.goalBackdrop;Object.assign(old.media,{goal:'data:image/webp;base64,fixture',goalX:50,goalY:49,goalW:100,goalH:90});openProject(old)");
  assert.ok(h.run('project.media.goalBackdrop'));
  assert.match(h.html(),/id="goalScene"/);assert.doesNotMatch(h.html(),/class="goal-image"/);
  h.run("const surface=$('#keeperSurface'),plane=$('#goalPlane');Object.assign($('#goalScene'),{naturalWidth:2000,naturalHeight:1000});surface.getBoundingClientRect=()=>({left:0,top:50,width:500,height:500});fitGoalPlane()");
  assert.equal(h.run('plane.style.width'),'200%');
  assert.equal(h.run('plane.style.left'),'-50%');
  assert.equal(h.run("plane.getBoundingClientRect=()=>({left:-250,top:50,width:1000,height:500});goalCoordinates(10,25).x"),30);
  h.run("surface.getBoundingClientRect=()=>({left:0,top:50,width:1200,height:300});fitGoalPlane()");
  assert.equal(h.run('plane.style.height'),'200%');
  assert.equal(h.run("plane.getBoundingClientRect=()=>({left:0,top:-100,width:1200,height:600});goalCoordinates(40,70).y"),60);
  h.run("old.media.goalBackdrop=false;openProject(old)");
  assert.match(h.html(),/class="goal-image"/);
});

test('All 20 locales include oral, review, navigation and catch labels in student exports',()=>{
  const h=harness();
  h.run("switchProjectMode('catch')");
  const locales=h.run('Object.keys(I18N)');
  assert.equal(locales.length,20);
  for(const locale of locales){
    h.run("project.locale='"+locale+"'");
    assert.ok(h.run("['model','oral','explanation','reviewQuestions','home','rules','rightAnswer','retryMistakes','moveCloser'].every(k=>!!I18N[project.locale][k])&&['target','saved','conceded','move','shot','catch','goal','intro','introAssist'].every(k=>!!ct(k))"),locale);
  }
  h.run("project.locale='es'");
  const scripts=[...h.run('exportHtml()').matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m=>m[1]);
  const g=harness(scripts);
  assert.match(g.html(),/Lleva los guantes/);assert.doesNotMatch(g.html(),/Move the gloves/);
});

function setVisual(h,id,value){
  const el=h.run("$('#"+id+"')");
  el.value=value;
  (el.listeners.change||el.listeners.input)();
}

test('Both finals follow the active pitch, including fullscreen goals and custom catch scenery',()=>{
  const h=harness();
  for(const [mode,key,goal] of [['field','fieldBackground',false],['keeper','keeperBackground',false],['keeper','goal',true],['catch','catchBackground',false]]){
    h.run("switchProjectMode('"+mode+"');project.media.goalBackdrop="+goal+";project.media."+key+"='data:image/png;base64,"+key+"';sync()");
    for(const result of ['win','lose']){
      h.run("finish('"+result+"')");
      assert.ok(h.html().includes('class="result-scene" src="data:image/png;base64,'+key+'"'));
    }
  }
});

test('Existing custom artwork survives switching between a solid colour and the game scene',()=>{
  const h=harness();
  h.run("const old=defaults();old.resultScreens.win.scene='data:image/gif;base64,OLD_ART';openProject(old);$('#previewWinScreen').onclick()");
  assert.equal(h.run("$('#winVisualBackdrop').value"),'custom');
  assert.match(h.html(),/result-scene" src="data:image\/gif;base64,OLD_ART/);
  setVisual(h,'winVisualBackdrop','solid');
  setVisual(h,'winBgColor','#a1b2c3');
  assert.equal(h.run("$('#winSolidSettings').hidden"),false);
  assert.match(h.html(),/--resultBg:#a1b2c3/);
  assert.doesNotMatch(h.html(),/class="result-scene"/);
  assert.doesNotMatch(h.run('exportHtml()'),/OLD_ART/);
  setVisual(h,'winVisualBackdrop','custom');
  assert.match(h.html(),/OLD_ART/);
  h.run("$('#winSceneClear').onclick()");
  assert.equal(h.run("$('#winVisualBackdrop').value"),'game');
  assert.match(h.html(),/class="result-scene"[^>]+field-user\.png/);
});

test('Final sizes, backdrop choices and button text survive resume, undo and both export variants',()=>{
  const storage=draftStorage(),h=harness(sources,storage);
  h.run("switchProjectMode('keeper');project.media.keeperBackground='data:image/png;base64,MATCH';$('#previewWinScreen').onclick()");
  setVisual(h,'winVisualScale','65');
  setVisual(h,'loseVisualScale','140');
  setVisual(h,'loseVisualBackdrop','solid');
  setVisual(h,'loseBgColor','#0a1122');
  setVisual(h,'buttonTextColor','#1a2b3c');
  assert.match(h.html(),/--resultScale:0\.65;/);
  h.run("$('#resetButtonText').onclick()");
  assert.equal(h.run('project.theme.buttonText'),undefined);
  h.run("$('#undoBtn').onclick();flushDraft()");
  const resumed=reopen(storage);
  assert.equal(resumed.run("$('#winScaleOut').value"),'65%');
  assert.equal(resumed.run("$('#loseScaleOut').value"),'140%');
  assert.equal(resumed.run("$('#buttonTextColor').value"),'#1a2b3c');
  for(const method of ['exportHtml()','exportHtml(FootballExport.lightProject(project))']){
    const html=resumed.run(method);
    const game=harness([...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m=>m[1]));
    game.run("const css={};$('#game').style.setProperty=(k,v)=>css[k]=v;finish('lose')");
    assert.equal(game.run("css['--buttonText']"),'#1a2b3c');
    assert.match(html,/custom-button-text :is\(\.game-button,\.sort-item button,\.visual-home/);
    assert.match(game.html(),/--resultScale:1\.4;/);
    assert.match(game.html(),/--resultBg:#0a1122/);
    assert.doesNotMatch(game.html(),/class="result-scene"/);
    game.run("finish('win')");
    assert.match(game.html(),/--resultScale:0\.65;/);
    assert.match(game.html(),/result-scene" src="data:image\/png;base64,MATCH/);
  }
});

test('Project font covers the game, samples, questions and answers without erasing individual fonts',()=>{
  const storage=draftStorage(),h=harness(sources,storage);
  assert.match(index, /data-panel="project"[^]*?id="gameFont"[^]*?data-panel="mode"/);
  assert.equal(h.run("$('#gameFont').innerHTML.match(/<option /g).length"),21);
  const comic=h.run("fontGroups['Для всех устройств'][0][1]");
  h.run("project.meta.title='Мой матч';project.theme.questionFont='Lobster, cursive';project.theme.answerFont='Nunito, sans-serif';sync();$('#gameFont').value=fontGroups['Для всех устройств'][0][1];$('#gameFont').onchange();flushDraft()");
  const g=reopen(storage);
  assert.equal(g.run("$('#gameFont').value"),comic);
  assert.equal(g.run("$('#gameFontTitle').textContent"),'Мой матч');
  for(const id of ['game','gameFontSample','questionSample','answerSample']){
    assert.equal(g.run("$('#"+id+"').style.fontFamily"),comic);
  }
  assert.ok(g.run("$('#taskFontControls').hidden&&!$('#gameFontNotice').hidden"));
  g.run("$('#gameFont').value='';$('#gameFont').onchange()");
  assert.equal(g.run("$('#game').style.fontFamily"),'');
  assert.equal(g.run("$('#questionSample').style.fontFamily"),'Lobster, cursive');
  assert.equal(g.run("$('#answerSample').style.fontFamily"),'Nunito, sans-serif');
  assert.ok(g.run("!$('#taskFontControls').hidden&&$('#gameFontNotice').hidden"));
  g.run("$('#undoBtn').onclick();switchProjectMode('keeper')");
  assert.equal(g.run("$('#gameFont').value"),'');
  g.run("switchProjectMode('field')");
  assert.equal(g.run("$('#gameFont').value"),comic);
});

test('Global Comic font embeds only its fallback in both export variants and persists across game screens',()=>{
  const h=harness();
  h.run("switchProjectMode('keeper');project.theme.questionFont='Lobster, cursive';project.theme.answerFont='Nunito, sans-serif';project.titleScreen.enabled=true;$('#gameFont').value=fontGroups['Для всех устройств'][0][1];$('#gameFont').onchange()");
  for(const method of ['exportHtml()','exportHtml(FootballExport.lightProject(project))']){
    const html=h.run(method);
    assert.ok(html.includes("font-family: 'Comic Relief'"));
    assert.ok(!html.includes("font-family: 'Lobster'")&&!html.includes("font-family: 'Nunito'"));
    const g=harness([...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m=>m[1]));
    assert.match(g.html(),/visual-title-card/);
    const font=g.run("$('#game').style.fontFamily");
    assert.match(font,/Comic Sans MS/);
    g.run("const vars={};$('#game').style.setProperty=(key,value)=>vars[key]=value;start()");
    g.aim();
    assert.equal(g.run("vars['--qfont']"),font);
    assert.equal(g.run("vars['--afont']"),font);
    for(const kind of ['win','lose']){
      g.run("finish('"+kind+"')");
      assert.match(g.html(),/visual-result-buttons/);
      assert.equal(g.run("$('#game').style.fontFamily"),font);
    }
  }
});

test('Result headings have independent sizes and preserve the original look on import',()=>{
  const h=harness();
  h.run("const old=defaults();delete old.resultScreens.timeout;old.resultScreens.win.scale=125;old.resultScreens.lose.scale=80;openProject(old)");
  assert.equal(h.run('project.resultScreens.win.titleSize'),53);
  assert.equal(h.run('project.resultScreens.lose.titleSize'),34);
  assert.equal(h.run('project.resultScreens.timeout.titleSize'),42);
  for(const [kind,size] of [['win',27],['lose',59],['timeout',71]]){
    setVisual(h,kind+'TitleSize',String(size));
    assert.equal(h.run('G.result'),kind);
    setVisual(h,kind+'VisualScale','65');
    h.run("$('#preview"+kind[0].toUpperCase()+kind.slice(1)+"Screen').onclick()");
    assert.ok(h.html().includes('--resultTitleSize:'+size+'px'));
    assert.equal(h.run("$('#"+kind+"TitleSizeOut').value"),size+' px');
  }
  assert.equal(h.run("RESULT_KINDS.map(k=>project.resultScreens[k].titleSize).join()"),'27,59,71');
  assert.match(read('gameplay.css'),/font-size:var\(--resultTitleSize,42px\)/);
});

test('Clock expiry ends active play in all three modes; replay resets the timer and normal loss stays separate',()=>{
  for(const mode of ['field','keeper','catch']){
    const h=harness();
    h.run("switchProjectMode('"+mode+"');project.timerSeconds=15;project.soundEnabled=false;project.catchAssist=true;G.editorTest=true;reset()");
    if(mode==='catch'){h.run('launchCatch()');h.flush()}
    else if(mode==='keeper'){h.run('start()');h.aim()}
    else h.run("openTask({type:'pass',to:project.players[0].id,questionId:fieldQuestions()[0].id})");
    assert.ok(h.run('G.task'));
    h.run('G.time=1');h.tick();h.flush();
    assert.equal(h.run("[G.result,G.ended,G.task,G.time,G.running].join()"),'timeout,true,false,0,false');
    assert.match(h.html(),/<h1>Время закончилось<\/h1>/);
    assert.match(h.html(),/0:00/);
    h.run("gameClick({target:{closest:()=>({dataset:{act:'restart'}})}})");
    assert.ok(h.run("G.time===15&&!G.ended&&!G.result"));
    h.run('start();G.lives=1;lose()');
    assert.equal(h.run('G.result'),'lose');
    assert.match(h.html(),/<h1>Поражение<\/h1>/);
  }
});

test('Disabling the clock hides the timeout editor, preserves changes and omits unused timeout media from the game',()=>{
  const h=harness();
  setVisual(h,'timeoutTitle','Конец раунда');
  h.run("project.resultScreens.timeout.asset='data:image/png;base64,ONLY_TIMEOUT';$('#previewTimeoutScreen').onclick()");
  assert.match(h.html(),/Конец раунда/);
  h.run("$('#timerEnabled').checked=false;$('#timerEnabled').listeners.change()");
  assert.ok(h.run("$('#timeoutSettings').hidden&&!G.ended"));
  h.run("$('#previewTimeoutScreen').onclick();G.editorTest=true;reset();start()");
  assert.ok(h.run('!G.ended&&!G.timer'));
  assert.doesNotMatch(h.run('exportHtml()'),/ONLY_TIMEOUT/);
  h.run("$('#timerEnabled').checked=true;$('#timerEnabled').listeners.change()");
  assert.ok(h.run("!$('#timeoutSettings').hidden"));
  assert.equal(h.run("$('#timeoutTitle').value"),'Конец раунда');
  h.run('G.time=1');h.tick();
  assert.match(h.html(),/ONLY_TIMEOUT/);
});

test('Timeout art, style, text, controls and preview survive draft resume and both exports',async()=>{
  const storage=draftStorage(),h=harness(sources,storage);
  h.run("switchProjectMode('keeper');project.titleScreen.enabled=true;FootballImages.optimize=async file=>({originalBytes:1,bytes:1,data:'data:image/gif;base64,'+file.name})");
  for(const [key,value] of Object.entries({Title:'Финальный свисток',TitleSize:'51',VisualScale:'105',VisualBackdrop:'custom',CardColor:'#125634',TextColor:'#ffeedd',Glow:'strong',VisualPosition:'right',VisualSize:'321',VisualHeight:'180',VisualReplay:'Новый матч'})){
    setVisual(h,'timeout'+key,value);
  }
  for(const key of ['Scene','Asset']){
    await h.run("$('#timeout"+key+"File').onchange({target:{value:'',files:[{name:'TIMER_"+key+"'}]}})");
  }
  h.run('flushDraft()');
  const g=reopen(storage);
  g.run("$('#previewTimeoutScreen').onclick()");
  assert.equal(g.run('G.time'),0);
  assert.ok(g.run("$('#timeoutScenePreview').style.backgroundImage.includes('TIMER_Scene')"));
  assert.ok(g.run("$('#timeoutAssetPreview').style.backgroundImage.includes('TIMER_Asset')"));
  for(const method of ['exportHtml()','exportHtml(FootballExport.lightProject(project))']){
    const html=g.run(method);
    const out=harness([...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m=>m[1]));
    out.run('start();G.time=1');out.tick();
    for(const text of ['Финальный свисток','TIMER_Asset','TIMER_Scene','--resultTitleSize:51px','--resultCard:#125634','--resultText:#ffeedd','--resultScale:1.05','--resultAssetSize:321px','--resultAssetHeight:180px','--resultAssetMR:0','Новый матч','visual-home-result']){
      assert.ok(out.html().includes(text),text);
    }
    out.run("finish('win')");
    assert.doesNotMatch(out.html(),/TIMER_Scene|Финальный свисток/);
  }
});

test('Task text, options and action buttons keep their own colours through reset, undo and resume',()=>{
  const storage=draftStorage(),h=harness(sources,storage);
  setVisual(h,'textColor','#fae8a4');
  setVisual(h,'buttonTextColor','#1a1122');
  assert.equal(h.run("$('#taskStyleSample').style.color"),'#fae8a4');
  assert.equal(h.run("$('#taskActionSample').style.color"),'#1a1122');
  setVisual(h,'textColor','#eeffdd');
  assert.equal(h.run("project.theme.buttonText"),'#1a1122');
  h.run("$('#resetButtonText').onclick()");
  assert.equal(h.run("project.theme.text"),'#eeffdd');
  assert.equal(h.run("$('#taskActionSample').style.color"),'#0b2419');
  h.run("$('#undoBtn').onclick();flushDraft()");
  const g=reopen(storage);
  assert.equal(g.run("$('#textColor').value"),'#eeffdd');
  assert.equal(g.run("$('#buttonTextColor').value"),'#1a1122');
  assert.equal(g.run("$('#taskStyleSample').style.color"),'#eeffdd');
  assert.equal(g.run("$('#taskActionSample').style.color"),'#1a1122');
});

test('In exported games, selecting an answer keeps the task colour and only actions get the button colour',()=>{
  const h=harness();
  h.run("switchProjectMode('keeper');keeperQuestion().hint='Подсказка'");
  setVisual(h,'textColor','#ffddaa');
  setVisual(h,'buttonTextColor','#403010');
  for(const method of ['exportHtml()','exportHtml(FootballExport.lightProject(project))']){
    const html=h.run(method),css=html.match(/<style>([\s\S]+?)<\/style>/)[1];
    const g=harness([...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m=>m[1]));
    g.run("const props={};$('#game').style.setProperty=(k,v)=>props[k]=v;start()");
    g.aim();
    g.run("G.selected.add(curQ().options[0].id);renderGame()");
    assert.match(g.html(),/answer-btn selected/);
    assert.match(g.html(),/data-act="submit"/);
    assert.equal(g.run("props['--gameText']"),'#ffddaa');
    assert.equal(g.run("props['--buttonText']"),'#403010');
    assert.match(css,/\.answer-btn\{[^}]*color:var\(--gameText\)/);
    assert.match(css,/\.task-card \.panel-note\{color:var\(--gameText\)/);
    assert.doesNotMatch(css,/custom-button-text[^{]*\.answer-btn/);
    assert.doesNotMatch(css,/\.answer-btn\.selected\{[^}]*[;{\s]color:/);
  }
});
