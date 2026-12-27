'use strict';
const Tournament=(()=>{
const SAVE_KEY='felt-by-ear-v7-save';
const RECORD_KEY='felt-by-ear-v7-records';
function defaultRecords(){return {sngPlayed:0,sngWins:0,sngCashes:0,mttPlayed:0,mttWins:0,mttFinalTables:0,bestMttFinish:null,trophies:[]}}
function loadRecords(){
 try{const raw=JSON.parse(localStorage.getItem(RECORD_KEY)||'null');return raw?Object.assign(defaultRecords(),raw):defaultRecords()}
 catch{return defaultRecords()}
}
function saveRecords(r){try{localStorage.setItem(RECORD_KEY,JSON.stringify(r))}catch{}}
function addTrophy(records,text){
 records.trophies=[{at:Date.now(),text},...(records.trophies||[])].slice(0,20);
}
function make(mode,tableSize,field){
 const sng=mode==='sng',mtt=mode==='mtt';
 return {
  mode:sng?'sng':mtt?'mtt':'cash',
  tableSize:tableSize||9,
  field:mtt?Math.max(tableSize||9,field||27): (sng?tableSize||6:tableSize||0),
  remaining:mtt?Math.max(tableSize||9,field||27):(sng?tableSize||6:0),
  handsPerLevel:sng?5:mtt?4:5,
  level:1,
  finalTable:false,
  cheer:false,
  finished:false,
  finish:null,
  prizes:sng?3:mtt?Math.max(3,Math.floor((field||27)/6)):0
 };
}
function afterHand(state,table){
 if(!state||state.mode==='cash'||!table)return {state,notes:[]};
 const notes=[];
 const alive=table.players.filter(p=>p.stack>0);
 const hero=table.players[0];
 if(state.mode==='mtt'){
  const busted=table.players.filter(p=>!p.human&&p.stack<=0&&p.inHand!==true);
  // remaining shrinks when anyone is eliminated; seat replacements if field still large
  const eliminatedHere=table.players.filter(p=>p.stack<=0&&!p.human).length;
  // Count busts this hand from log? Use previous remaining vs current unique stacks
 }
 const heroAlive=hero.stack>0;
 if(!heroAlive){
  const finish=state.remaining||alive.length;
  state.finished=true;state.finish=finish;
  notes.push('You finished in position '+finish+'.');
  return {state,notes};
 }
 if(alive.length===1&&heroAlive){
  state.finished=true;state.finish=1;
  notes.push(state.mode==='mtt'?'You win the multi-table event!':'You win the sit-and-go!');
  return {state,notes};
 }
 if(state.mode==='mtt'){
  // Whenever a bot busts, reduce remaining and maybe refill the seat
  for(const p of table.players){
   if(p.human||p.stack>0)continue;
   if(p._countedBust)continue;
   p._countedBust=true;
   state.remaining=Math.max(alive.length,state.remaining-1);
   if(state.remaining>state.tableSize){
    // move a new player in with a typical mid stack
    const mid=Math.max(table.bb*20, Math.round((hero.stack+alive.reduce((s,q)=>s+q.stack,0))/Math.max(1,alive.length)));
    const persona=Personalities.forIndex(Math.max(1,state.field-state.remaining+p.actions+1));
    Object.assign(p,{name:persona.name,style:persona.label,persona,stack:mid,inHand:false,fold:true,cards:[],bet:0,total:0,_countedBust:false});
    notes.push(persona.name+' moves to your table with '+Eval.spokenMoney(mid)+'.');
    state.remaining=Math.max(state.tableSize,state.remaining);
   }
  }
  const still=table.players.filter(p=>p.stack>0).length;
  if(!state.finalTable&&state.remaining<=state.tableSize){
   state.finalTable=true;state.cheer=true;state.remaining=still;
   notes.push('Final table! '+still+' players remain. The room cheers.');
  }
 }
 return {state,notes};
}
function bumpBlinds(state,table){
 if(!state||state.mode==='cash'||!table)return false;
 if(table.hand>0&&table.hand%state.handsPerLevel===0){
  table.bb*=2;state.level++;
  return true;
 }
 return false;
}
function snapshot(app){
 try{localStorage.setItem(SAVE_KEY,JSON.stringify(app))}catch{}}
function loadSave(){
 try{return JSON.parse(localStorage.getItem(SAVE_KEY)||'null')}catch{return null}
}
function clearSave(){try{localStorage.removeItem(SAVE_KEY)}catch{}}
function recordFinish(state,records){
 records=records||loadRecords();
 if(!state||!state.finished)return records;
 if(state.mode==='sng'){
  records.sngPlayed++;
  if(state.finish===1){records.sngWins++;addTrophy(records,'Sit-and-go win')}
  if(state.finish&&state.finish<=(state.prizes||3))records.sngCashes++;
 }else if(state.mode==='mtt'){
  records.mttPlayed++;
  if(state.finalTable||state.finish&&state.finish<=(state.tableSize||9))records.mttFinalTables++;
  if(state.finish===1){records.mttWins++;addTrophy(records,'Multi-table win')}
  if(!records.bestMttFinish||state.finish<records.bestMttFinish)records.bestMttFinish=state.finish;
  if(state.finalTable)addTrophy(records,'Final table, finish '+state.finish);
 }
 saveRecords(records);
 return records;
}
function recordsSpeech(records){
 const r=records||loadRecords();
 const parts=['Your records.'];
 parts.push('Sit-and-goes: '+r.sngWins+' wins from '+r.sngPlayed+' played.');
 parts.push('Multi-table events: '+r.mttWins+' wins, '+r.mttFinalTables+' final tables'+(r.bestMttFinish?', best finish '+r.bestMttFinish:'.')+'.');
 if(r.trophies&&r.trophies.length)parts.push('Latest trophy: '+r.trophies[0].text+'.');
 else parts.push('No trophies yet.');
 return parts.join(' ');
}
return {make,afterHand,bumpBlinds,snapshot,loadSave,clearSave,loadRecords,saveRecords,recordFinish,recordsSpeech,defaultRecords,SAVE_KEY,RECORD_KEY};
})();
if(typeof globalThis!=='undefined')globalThis.Tournament=Tournament;
if(typeof module!=='undefined')module.exports=Tournament;
