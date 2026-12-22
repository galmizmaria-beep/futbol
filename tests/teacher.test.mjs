import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const source=readFileSync(new URL('../teacher.js',import.meta.url),'utf8');
function tools(extra={}){const context=vm.createContext({Blob,...extra});vm.runInContext(source,context);return vm.runInContext('TeacherTools',context)}
const plain=v=>JSON.parse(JSON.stringify(v));
test('batch accepts quoted CSV, TSV, all five formats and preserves explanations',()=>{
 const t=tools();const rows=t.parseBatch('тип\tвопрос\tварианты\tключ\tпояснение\tбаллы\tподсказка\nодин\t2+2\t3|4|5\t2\tЧетыре\t50\tПосчитай\nнесколько\tЧётные\t2|3|4\t1,3\t\t100\t\nввод\tНазови\t\tодин|1\t\t0\t\nустный\tПочему?\t\t\tОбразец ответа\t100\t\nпорядок\tСортируй\tА|Б|В\t\t\t100\t');
 assert.deepEqual(plain(rows.errors),[]);assert.equal(rows.questions.length,5);
 assert.equal(rows.questions[0].options[1].correct,true);assert.equal(rows.questions[0].points,50);assert.equal(rows.questions[0].hint,'Посчитай');assert.deepEqual(plain(rows.questions[2].accepted),['один','1']);assert.equal(rows.questions[2].points,0);
 const csv=t.parseBatch('single,"Что, где?",A|B,2,"Строка 1\nСтрока 2",100,');assert.equal(csv.questions[0].text,'Что, где?');assert.equal(csv.questions[0].explanation,'Строка 1\nСтрока 2');
});
test('batch rejects invalid keys, empty input and an oral answer without an exemplar',()=>{
 const t=tools();assert.equal(t.parseBatch('').errors.length,1);const result=t.parseBatch('single;Q;A|B;1,2\nsingle;Q;A|B;3\noral;Ответ\ntext;Ввод;;;');assert.equal(result.questions.length,0);assert.equal(result.errors.length,4)
});
test('preflight checks only active bank and does not flag fallback media in catch mode',()=>{
 const t=tools(),q={id:'a',text:'Question',type:'single',options:[{text:'A',correct:true},{text:'B'}],points:100};
 const p={meta:{title:'Тест'},mode:'catch',questions:[q,{id:'b',text:''}],catchQuestionIds:['a'],keeperQuestionIds:['b'],players:[],media:{}};
 assert.deepEqual(plain(t.buildProjectWarnings(p)),[]);p.mode='keeper';assert(t.buildProjectWarnings(p).some(x=>x.includes('пустой вопрос')));p.mode='field';assert(t.buildProjectWarnings(p).some(x=>x.includes('двух игроков')))
});
test('catch and keeper batches append independent IDs; field batches create assigned players',()=>{
 let sequence=0,project={mode:'keeper',questions:[],keeperQuestionIds:[],catchQuestionIds:[],players:[]};
 const t=tools({get project(){return project},uid:()=>String(++sequence),player:()=>({id:String(++sequence)}),clamp:(v,a,b)=>Math.max(a,Math.min(v,b)),activeQ:null,sync(){},renderPlayers(){},renderQuestions(){},renderKeeperTaskEditor(){},reset(){},changed(){}});
 const q=t.parseBatch('single;Question;A|B;1').questions;t.addBatch(q);assert.equal(project.keeperQuestionIds.length,1);project.mode='catch';t.addBatch(q);assert.equal(project.catchQuestionIds.length,1);project.mode='field';t.addBatch(q);assert.equal(project.players.length,1);assert.equal(project.questions.length,3);assert.equal(project.players[0].questionId,project.questions[2].id)
});
