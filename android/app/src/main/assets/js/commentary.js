'use strict';
const Commentary=(()=>{
function overbet(amount,pot){return pot>0&&amount>=pot*1.15}
function remark(event,table,opts){
 const o=opts||{};
 const watching=!!o.watching;
 const level=o.level==null?0.5:o.level;
 if(level<=0)return '';
 const pot=table?table.pot():0;
 const board=table?table.board||[]:[];
 const paired=Eval.pairedBoard(board);
 const money=Eval.spokenMoney;
 const rich=watching||level>=0.7;
 const lines=[];
 if(event&&event.type==='action'){
  const name=event.name||'A player';
  const act=event.action;
  const amount=event.amount;
  if(act==='fold')lines.push(name+' folds.');
  else if(act==='check')lines.push(name+' checks.');
  else if(act==='call')lines.push(name+' calls '+(amount?money(amount):'')+', pot '+money(pot)+'.');
  else if(act==='bet'||act==='raise'){
   lines.push(name+' '+(act==='bet'?'bets ':'raises to ')+money(amount||0)+', into a pot of '+money(Math.max(0,pot-(amount||0)))+'.');
   if(rich&&overbet(amount||0,Math.max(1,pot-(amount||0)))&&paired)lines.push("That's a brave overbet into a paired board.");
   else if(rich&&overbet(amount||0,Math.max(1,pot-(amount||0))))lines.push("That's a sizable overbet.");
   else if(rich&&board.length>=3&&(amount||0)>=Math.max(1,pot-(amount||0))*0.7)lines.push('A substantial bet, with '+board.length+' community cards out.');
  }
  else if(act==='all-in')lines.push(name+' is all-in. The pot is '+money(pot)+'.');
 }else if(event&&event.type==='street'){
  const label=event.street||'The next card';
  lines.push(label+'. The pot is '+money(pot)+'.');
  if(rich&&paired)lines.push('The board is paired.');
 }else if(event&&event.type==='pot'){
  lines.push('The pot is now '+money(pot)+'.');
 }else if(event&&event.type==='showdown'){
  lines.push(event.text||('The hand is over. The pot was '+money(pot)+'.'));
 }
 if(!rich&&lines.length>1)return lines[0];
 if(level<0.35)return lines[0]||'';
 return lines.filter(Boolean).join(' ');
}
return {remark,overbet};
})();
if(typeof globalThis!=='undefined')globalThis.Commentary=Commentary;
if(typeof module!=='undefined')module.exports=Commentary;
