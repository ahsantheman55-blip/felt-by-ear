'use strict';
(function(){
const VERSION_LABEL='Felt by Ear, Android edition, based on version 7.';

function money(n){return Eval.spokenMoney(n)}

function wrapVoice(){
 if(typeof Voice==='undefined'||Voice._androidWrapped)return;
 const originalParse=Voice.parseCommand.bind(Voice);
 const originalHelp=Voice.helpText.bind(Voice);
 const originalDescribe=Voice.describe.bind(Voice);

 Voice.parseCommand=function(words,aliases){
  words=Voice.normalize(words);
  if(!words)return originalParse(words,aliases);
  if(['review','review hand','start review','what to review','training review'].includes(words))return {type:'review'};
  if(words.startsWith('review '))return {type:'review-query',query:words.slice(7)};
  if(['odds training','calculate odds','train odds','odds quiz','training odds'].includes(words))return {type:'odds-training'};
  if(['this hand is wrong','this is wrong','risk conversation','emergency plan','i know this is wrong','psychological risk'].includes(words))return {type:'risk-talk'};
  if(['no more risks','commit no more risks','i commit','no more risk'].includes(words))return {type:'risk-commit'};
  if(['haptics on','vibration on','vibrate on'].includes(words))return {type:'haptics',value:'on'};
  if(['haptics off','vibration off','vibrate off'].includes(words))return {type:'haptics',value:'off'};
  if(['pace super fast','super fast','very fast'].includes(words))return {type:'pace-gap',seconds:1};
  if(['pace quick','quick pace'].includes(words))return {type:'pace-gap',seconds:3};
  if(['pace leisurely','leisurely','slow pace'].includes(words))return {type:'pace-gap',seconds:5};
  const paceMatch=words.match(/^(?:pace|hand gap|gap) (\d+(?:\.\d+)?)(?: seconds?)?$/);
  if(paceMatch)return {type:'pace-gap',seconds:Number(paceMatch[1])};
  if(['tournament size','field size','how big is the tournament'].includes(words))return {type:'tournament-size-query'};
  const sizeMatch=words.match(/^(?:tournament size|field|players) (.+)$/);
  if(sizeMatch){
   const n=Voice.spokenAmount(sizeMatch[1]);
   if(Number.isFinite(n)&&n>=2)return {type:'tournament-size',players:Math.round(n)};
  }
  if(['my necessities','strict necessities','my strict necessities','necessities'].includes(words))return {type:'stack'};
  return originalParse(words,aliases);
 };

 Voice.helpText=function(){
  return originalHelp()
   .replace('Felt by Ear, version 7.','Felt by Ear, Android edition, based on version 7.')
   .replace(/chips/g,'strict necessities')
   +' Android extras: say review to open a training review, then name what to review, for example everyone\'s strict necessities, the two richest players, or the odds of someone making a straight. Hidden cards stay hidden during a live hand. Say odds training to practise equity, outs and pot odds. Say this hand is wrong for a risk conversation and an emergency plan. Say haptics on or haptics off. Pace is a continuous slider from about 1 second between hands up to 5 seconds. Tournament size runs from two players sharing ten dollars, winner takes twenty, up to one hundred million strict necessities.';
 };

 Voice.describe=function(cmd){
  if(!cmd)return originalDescribe(cmd);
  const extra={
   review:'a training review',
   'review-query':'a training review',
   'odds-training':'odds training',
   'risk-talk':'a risk conversation',
   'risk-commit':'a no-more-risks commitment',
   haptics:'haptics '+(cmd.value||''),
   'pace-gap':'a hand gap of '+(cmd.seconds||'')+' seconds',
   'tournament-size':'a tournament size',
   'tournament-size-query':'the tournament size'
  };
  return extra[cmd.type]||originalDescribe(cmd);
 };

 Voice._androidWrapped=true;
}

function richest(table,n){
 return table.players.slice().sort((a,b)=>b.stack-a.stack).slice(0,n||2);
}

function liveHiddenSafe(table){
 return !!(table&&!table.done);
}

function reviewSpeech(table,query,hero){
 if(!table)return 'There is no hand to review.';
 const q=Voice.normalize(query||'');
 const live=liveHiddenSafe(table);
 if(!q){
  return 'What do you want to review? Everyone\'s strict necessities, the two richest players, or the odds of someone making a straight with big money involved. This is training review. During a live hand I will not reveal hidden cards.';
 }
 if(/necessit|stack|chip|money|everyone/.test(q)){
  return 'Training review of strict necessities. '+table.players.map(p=>p.name+' has '+money(p.stack)+(p.fold?', folded':p.inHand?', still in':'')).join('. ')+'. The pot is '+money(table.pot())+'.';
 }
 if(/richest|two richest|leaders/.test(q)){
  const top=richest(table,2);
  return 'The two richest players are '+top.map(p=>p.name+' with '+money(p.stack)).join(', and ')+'.';
 }
 if(/straight|odds|chance/.test(q)){
  if(live){
   const board=(table.board||[]).map(c=>Poker.name(c)).join(', ')||'no community cards yet';
   const pot=table.pot();
   return 'Live-hand training odds, without hidden cards. The board is '+board+'. The pot is '+money(pot)+'. I can estimate public straight chances from the board only. I will not name opponents\' hole cards until the hand is over.';
  }
  const parts=['Post-hand review. Hidden cards from the completed hand may be named because the hand is over.'];
  for(const p of table.players){
   if(!p.cards||!p.cards.length)continue;
   const d=Eval.draws(p.cards,table.board||[]);
   const made=Eval.evaluate(p.cards,table.board||[]);
   parts.push(p.name+' held '+p.cards.map(c=>Poker.name(c)).join(' and ')+', finishing with '+made.made+(d.openStraight?' and had been drawing to an open-ended straight.':'.'));
  }
  parts.push('The pot was '+money(table.pot())+'.');
  return parts.join(' ');
 }
 if(/hidden|hole cards|their cards/.test(q)){
  if(live)return 'This is still a live hand. Revealing opponents\' hidden cards would be cheating, so I will not do that. Ask again after the hand, in post-hand review.';
  return table.players.filter(p=>p.cards&&p.cards.length).map(p=>p.name+' held '+p.cards.map(c=>Poker.name(c)).join(' and ')).join('. ')+'.';
 }
 return 'I can review everyone\'s strict necessities, the two richest players, or straight odds. Say done to leave review.';
}

function trainingSpot(rng){
 rng=rng||Math.random;
 const deck=Array.from({length:52},(_,i)=>i);
 for(let i=deck.length-1;i>0;i--){const j=Math.floor(rng()*(i+1));[deck[i],deck[j]]=[deck[j],deck[i]]}
 const hole=[deck.pop(),deck.pop()];
 const board=[deck.pop(),deck.pop(),deck.pop()];
 const table={
  variant:'nl',board,players:[
   {name:'You',human:true,cards:hole,stack:1000,inHand:true,fold:false,total:40,bet:0},
   {name:'Ada',human:false,cards:[deck.pop(),deck.pop()],stack:1000,inHand:true,fold:false,total:40,bet:0}
  ],
  active(){return this.players.filter(p=>p.inHand&&!p.fold)},
  pot(){return 80},
  limits(){return {call:20,max:1000,min:40,raise:true,target:40}},
  street:1,done:false,current:20,bb:20
 };
 const eq=Odds.fairEquity(table,table.players[0],180,rng);
 const outs=Odds.outs(hole,board);
 const pot=Odds.potOdds(20,80);
 return {
  hole,board,table,
  equity:Math.round(eq.equity*100),
  outs:outs.count,
  needed:Math.round(pot.needed*100),
  prompt:'Odds training. You hold the '+hole.map(c=>Poker.name(c)).join(' and the ')+'. The flop is '+board.map(c=>Poker.name(c)).join(', ')+'. The pot is 80 strict necessities and it costs 20 to call. First question: about what percent equity do you have? Then I will ask for outs and pot odds.'
 };
}

function scoreGuess(kind,guess,spot){
 const n=Number(guess);
 if(!Number.isFinite(n))return {ok:false,speech:'Please say a number.'};
 if(kind==='equity'){
  const diff=Math.abs(n-spot.equity);
  return {ok:diff<=12,speech:(diff<=12?'Close. ':'Not quite. ')+'The simulated equity is about '+spot.equity+' percent. Next, how many clean outs do you have?'};
 }
 if(kind==='outs'){
  const diff=Math.abs(n-spot.outs);
  return {ok:diff<=2,speech:(diff<=2?'Good. ':'Not quite. ')+'You have '+spot.outs+' clean outs. Last question: what percent pot odds do you need to call 20 into 80?'};
 }
 const diff=Math.abs(n-spot.needed);
 return {ok:diff<=5,speech:(diff<=5?'Well calculated. ':'Not quite. ')+'You need about '+spot.needed+' percent. Say odds training for another spot, or take a seat to play.'};
}

function riskPrompt(stage){
 if(stage==='start')return 'You know this hand is wrong. We can make an emergency plan for if you lose. If you continue, you must commit to no more risks this tournament. Say yes to make the plan, or fold.';
 if(stage==='plan')return 'If you lose this hand, what is your emergency plan? Say the plan in a short sentence.';
 if(stage==='commit')return 'Do you commit to no more risks this tournament? Say I commit, or no more risks.';
 return 'Risk conversation closed.';
}

function adviceHaptic(table,player){
 if(!table||!player||player.fold)return {pattern:'none'};
 if(table.done)return {pattern:'settle'};
 const ev=Eval.evaluate(player.cards||[],table.board||[]);
 const limits=table.street!=='draw'&&table.actor===player?table.limits(player):{call:0};
 const call=Math.min(player.stack||0,limits.call||0);
 let equity=0.5;
 if(table.variant!=='draw'&&player.cards&&player.cards.length){
  try{equity=Odds.fairEquity(table,player,40).equity}catch(e){equity=ev.verdict==='strong'?0.7:ev.verdict==='weak'?0.3:0.5}
 }
 const need=call?Odds.potOdds(call,table.pot()).needed:0;
 const close=call&&Math.abs(equity-need)<0.08;
 if(close)return {pattern:'oscillate',reason:'close decision'};
 if(ev.verdict==='strong'&&limits.raise)return {pattern:'raise',reason:'strong hand'};
 if(call&&equity+0.05<need)return {pattern:'fold',reason:'poor price'};
 if(call)return {pattern:'call',reason:'continue'};
 return {pattern:'check',reason:'free card'};
}

function calcDelayMs(opts){
 const o=opts||{};
 const street=o.street;
 const players=Math.max(2,o.players||2);
 const pot=o.pot||0;
 const bb=Math.max(1,o.bb||2);
 const level=o.level||'Normal';
 const openDraw=!!o.openDraw;
 const potGrown=!!o.potGrown;
 const disadvantaged=!!o.disadvantaged;
 const excitingBet=!!o.excitingBet;
 let ms=1000;
 if(street===1||street==='flop'){
  if(players<=2&&pot<bb*12)ms=1000;
  else if(players>=4&&pot>=bb*16)ms=3000;
  else ms=2000;
  if(level==='Easy'&&openDraw&&players>=4)ms=Math.max(ms,4500);
 }else if(street===2||street===3||street==='turn'||street==='river'){
  if(players<=2&&pot<bb*12)ms=1000;
  else if(players>=4&&pot>=bb*16)ms=3000;
  else ms=2000;
  if(level==='Easy'&&openDraw&&players>=4)ms=Math.max(ms,4500);
  if(potGrown)ms+=1000;
 }else{
  ms=players<=2?400:700;
 }
 if(disadvantaged&&excitingBet){
  ms+=level==='Easy'?2500:level==='Hard'?800:1500;
 }
 return ms;
}

function dealGapMs(paceSeconds,tournament,highStakes){
 let gap=Math.round(Math.max(1,Math.min(5,Number(paceSeconds)||3))*1000);
 if(tournament)gap+=800;
 if(highStakes)gap+=1200;
 return gap;
}

function handoverMs(playerCount){
 if(playerCount<=2)return 180;
 return 280+Math.min(220,(playerCount-2)*40);
}

wrapVoice();

const api={VERSION_LABEL,reviewSpeech,trainingSpot,scoreGuess,riskPrompt,adviceHaptic,calcDelayMs,dealGapMs,handoverMs,wrapVoice,liveHiddenSafe};
if(typeof globalThis!=='undefined')globalThis.AndroidFelt=api;
if(typeof module!=='undefined')module.exports=api;
})();
