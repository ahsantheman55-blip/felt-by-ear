'use strict';
const FeltAndroid=(()=>{
const VERSION=7;
const money=n=>Eval.spokenMoney(n);
const cardList=cards=>(cards||[]).map(Poker.name).join(', ');

const setup={
 variant:'nl',
 pass:false,
 count:3,
 level:'Normal',
 format:'standard',
 stack:1000,
 tournamentSize:0.15,
 paceSeconds:3,
 undoWindowMs:3000,
 crowdLevel:0.4,
 crowdVenue:'room',
 commentaryOn:false,
 commentaryLevel:0.55,
 banterOn:false,
 atmosphereOn:false,
 coachOn:false,
 hapticsOn:true,
 echoHeard:false
};

let t=null, eventState=null, auto=true, lastUpdate='', lastResult='', previousHistory=[];
let logIndex=0, privateUpdate='', selected=new Set(), practice=false, aliases={fold:[],call:[],check:[],raise:[]};
let pendingTeach=null, adviceMenu=null, undoState=null, leaveUntil=0, previousDraws=null, lastCoachStreet=-1;
let reviewMenu=false, training=null, trainingStage=null, riskStage=null, riskPlan='', noMoreRisks=false;
let heardLead='', nowMs=()=>Date.now();

function tournamentFromSize(size,format,tablePlayers){
 const tsize=Math.max(0,Math.min(1,Number(size)||0));
 const players=Math.max(2,Math.round(2+tsize*7));
 const stack=Math.max(10,Math.round(10*Math.pow(10000000,tsize)));
 const field=format==='mtt'?Math.max(players, Math.round(2+tsize*998)):players;
 return {players:Math.min(9,Math.max(2,tablePlayers||players)), field, stack, buyIn:Math.max(10,Math.round(10*Math.pow(10000000,tsize)/Math.max(2,players)))};
}

function sizeSpeech(size){
 const info=tournamentFromSize(size,setup.format,setup.count+1);
 if((Number(size)||0)<=0.001)return 'Tournament size is two players sharing ten dollars. The winner takes twenty dollars.';
 if((Number(size)||0)>=0.999)return 'Tournament size is one hundred million strict necessities.';
 return 'Tournament size is '+info.field+' players, with '+money(info.stack)+' each.';
}

function applySizeToSetup(){
 const info=tournamentFromSize(setup.tournamentSize,setup.format,null);
 setup.count=Math.max(1,info.players-1);
 setup.stack=info.stack;
 return info;
}

function visiblePlayer(){return t?t.players[0]:null}
function canContinue(){return t&&t.players[0].stack>0&&t.players.filter(p=>p.stack>0).length>1}
function streetName(){if(!t)return '';return t.variant==='draw'?({0:'First betting round',draw:'Draw round',2:'Final betting round'}[t.street]):['Preflop','Flop','Turn','River'][t.street]}
function canVoiceAct(){const p=visiblePlayer();return !!(t&&p&&p===t.actor&&!t.done&&t.street!=='draw')}
function highStakes(){
 if(!t)return false;
 const hero=t.players[0];
 const pot=t.pot();
 return hero.stack>0 && (pot>=hero.stack*0.45 || hero.stack<=t.bb*8);
}
function disadvantaged(){
 if(!t)return false;
 const hero=t.players[0];
 if(!hero||hero.fold)return false;
 const ev=Eval.evaluate(hero.cards||[],t.board||[]);
 return (ev.verdict==='weak'||ev.verdict==='middling') && t.pot()>=Math.max(t.bb*10, hero.stack*0.25);
}

function publicState(){
 if(!t)return {inGame:false,setup,lastUpdate,auto,practice,reviewMenu,training:!!training,riskStage,noMoreRisks,hasSave:!!Tournament.loadSave()};
 const p=visiblePlayer();
 const limits=t.actor&&t.actor.human&&p===t.actor&&t.street!=='draw'?t.limits(p):null;
 return {
  inGame:true,
  setup,
  street:streetName(),
  pot:t.pot(),
  stack:p?p.stack:0,
  cards:p&&p.cards?p.cards.map(c=>Poker.name(c)):[],
  board:(t.board||[]).map(c=>Poker.name(c)),
  actor:t.actor?t.actor.name:null,
  yourTurn:!!(t.actor&&t.actor.human&&!t.done),
  done:!!t.done,
  canContinue:canContinue(),
  call:limits?limits.call:0,
  canRaise:!!(limits&&limits.raise),
  minRaise:limits?limits.target:0,
  maxRaise:limits?limits.max:0,
  draw:t.street==='draw',
  selected:[...selected],
  auto,
  lastUpdate,
  lastResult,
  history:t.log.slice(),
  previousHistory:previousHistory.slice(),
  paceSeconds:setup.paceSeconds,
  hapticsOn:setup.hapticsOn,
  highStakes:highStakes(),
  tournament:!!(eventState&&eventState.mode!=='cash'),
  event:eventState,
  noMoreRisks,
  reviewMenu,
  training:!!training,
  riskStage,
  hasSave:!!Tournament.loadSave(),
  players:t.players.map(q=>({name:q.name,stack:q.stack,fold:!!q.fold,inHand:!!q.inHand,human:!!q.human}))
 };
}

function reply(speech,extra){
 const out=Object.assign({ok:true,speech:speech||'',state:publicState(),cue:null,haptic:null,unrecognised:false,wait:'none'},extra||{});
 if(speech)lastUpdate=speech;
 return out;
}

function hapticNow(){
 if(!setup.hapticsOn||!t)return null;
 const p=visiblePlayer();
 if(!p||t.done)return t&&t.done?{pattern:'settle'}:null;
 if(t.actor===p)return AndroidFelt.adviceHaptic(t,p);
 return null;
}

function calcHint(){
 if(!t)return {ms:400};
 const hero=t.players[0];
 const draws=hero&&hero.cards?Eval.draws(hero.cards,t.board||[]):{};
 const street=t.street;
 return {
  ms:AndroidFelt.calcDelayMs({
   street,
   players:t.active().length,
   pot:t.pot(),
   bb:t.bb,
   level:t.level,
   openDraw:!!(draws.openStraight||draws.flushDraw),
   potGrown:t.pot()>=t.bb*20,
   disadvantaged:disadvantaged(),
   excitingBet:false
  }),
  handover:AndroidFelt.handoverMs(t.players.filter(p=>p.stack>0).length),
  dealGap:AndroidFelt.dealGapMs(setup.paceSeconds,!!(eventState&&eventState.mode!=='cash'),highStakes())
 };
}

function startTable(){
 applySizeToSetup();
 const table=new Poker.Table(setup.variant,false,setup.count,setup.stack,setup.level);
 const mode=setup.format==='sng'||setup.format==='mtt'?setup.format:'cash';
 const info=tournamentFromSize(setup.tournamentSize,setup.format,setup.count+1);
 eventState=mode==='cash'?Tournament.make('cash',table.players.length):Tournament.make(mode,table.players.length,mode==='mtt'?info.field:table.players.length);
 t=table;auto=true;lastResult='';previousHistory=[];privateUpdate='';leaveUntil=0;previousDraws=null;lastCoachStreet=-1;noMoreRisks=false;riskStage=null;reviewMenu=false;training=null;
 return nextHandInternal();
}

function nextHandInternal(){
 if(!t)return reply('Say take a seat first.');
 selected.clear();
 t.start();
 t.hasReadCards=false;
 logIndex=0;
 const fresh=t.log.slice();
 logIndex=t.log.length;
 let speech=fresh.join(' ');
 if(t.actor&&t.actor.human){
  const p=visiblePlayer();
  t.hasReadCards=true;
  const limits=t.limits(p);
  speech+=' Your cards. '+cardList(p.cards)+'. Your turn. '+(limits.call?'To call, '+money(Math.min(limits.call,p.stack))+'.':'You can check.');
  return reply(speech,{cue:'shuffle',haptic:hapticNow(),wait:'human',timings:calcHint()});
 }
 return reply(speech,{cue:'shuffle',wait:'bot',timings:calcHint()});
}

function afterActionSpeech(fresh){
 let update=fresh.join(' ');
 if(t.done){
  lastResult=t.results.join(' ');
  previousHistory=[...t.log];
  const notes=[];
  if(eventState&&eventState.mode!=='cash'){
   const fin=Tournament.afterHand(eventState,t);
   eventState=fin.state;
   notes.push.apply(notes,fin.notes||[]);
   if(eventState.finished){Tournament.recordFinish(eventState);auto=false}
  }
  if(!canContinue())notes.push(t.players[0].stack===0?' You are out of strict necessities.':' This session is over.');
  persist();
  return reply([update,lastResult,...notes].filter(Boolean).join(' '),{wait:canContinue()&&auto?'next-hand':'none',timings:calcHint(),cue:'chips'});
 }
 if(t.actor&&t.actor.human){
  const p=visiblePlayer();
  let cards='';
  if(t.street==='draw'||!t.hasReadCards){cards=' Your cards. '+cardList(p.cards)+'.';t.hasReadCards=true}
  let note='';
  if(t.street==='draw')note='Select cards to discard, or stand pat.';
  else{
   const limits=t.limits(p);
   note=limits.call?'To call, '+money(Math.min(limits.call,p.stack))+'.':'You can check.';
  }
  let coach='';
  if(setup.coachOn&&t.variant!=='draw'&&!p.fold){
   if((t.board||[]).length>=4&&lastCoachStreet!==t.street){
    lastCoachStreet=t.street;
    coach=Eval.coachNotes(p.cards,t.board,previousDraws).join(' ');
    previousDraws=Eval.draws(p.cards,t.board);
   }else previousDraws=Eval.draws(p.cards,t.board||[]);
  }
  return reply((update?update+' ':'')+'Your turn.'+cards+' '+note+(coach?' '+coach:''),{wait:'human',haptic:hapticNow(),timings:calcHint()});
 }
 return reply(update,{wait:t.actor?'bot':'street',timings:calcHint()});
}

function stepBots(){
 if(!t)return reply('No game.');
 if(t.done)return afterActionSpeech([]);
 if(t.actor&&t.actor.human)return afterActionSpeech([]);
 const before=t.log.length;
 if(t.actor)Poker.bot(t);else t.advance();
 const fresh=t.log.slice(before);
 logIndex=t.log.length;
 const cue=/\bFlop\./.test(fresh.join(' '))?'deal':(/\bTurn\./.test(fresh.join(' '))||/\bRiver\./.test(fresh.join(' ')))?'turn':(/\bfolds\./.test(fresh.join(' '))?'fold':(/\braises to\b|\bbets \d/.test(fresh.join(' '))?'raise':'chips'));
 const result=afterActionSpeech(fresh);
 result.cue=cue;
 return result;
}

function persist(){
 if(!t)return;
 try{
  Tournament.snapshot({table:t.snapshot(),eventState,setup,lastResult,aliases,noMoreRisks,riskPlan});
 }catch(e){}
}

function armUndo(snapshot){undoState={until:nowMs()+setup.undoWindowMs,snapshot,locked:false}}
function tryUndo(){
 if(!t||!undoState||undoState.locked||nowMs()>undoState.until){undoState=null;return reply('Too late.')}
 t.restore(undoState.snapshot);undoState=null;
 return reply('Undone. It is your turn again.',{wait:'human',haptic:hapticNow()});
}

function play(action,amount){
 const p=visiblePlayer();
 if(!p||p!==t.actor||t.done||t.street==='draw')return reply('That action is unavailable right now.');
 if(noMoreRisks&&(action==='raise'||(action==='match'&&t.limits(p).call>t.bb*3))){
  return reply('You committed to no more risks this tournament. Fold, or say undo if this was a mistake.',{haptic:{pattern:'fold'}});
 }
 const snap=t.snapshot();
 if(!t.act(action,amount))return reply('That bet is unavailable. Check the legal raise amount.');
 armUndo(snap);
 persist();
 const fresh=t.log.slice(logIndex);logIndex=t.log.length;
 const exciting=action==='raise'&&disadvantaged();
 const result=afterActionSpeech(fresh);
 result.cue=action==='fold'?'fold':action==='raise'?'raise':'chips';
 if(exciting){
  result.timings=result.timings||calcHint();
  result.timings.ms=AndroidFelt.calcDelayMs({street:t.street,players:t.active().length,pot:t.pot(),bb:t.bb,level:t.level,disadvantaged:true,excitingBet:true,potGrown:t.pot()>=t.bb*20});
 }
 if(undoState)result.wait=result.wait==='human'?'human':result.wait;
 result.undoMs=setup.undoWindowMs;
 return result;
}

function info(kind,index){
 if(!t)return reply('Say take a seat first.');
 const p=visiblePlayer();
 let result;
 if(kind==='pot'||kind==='cost')result=Eval.describeCost(t,p);
 else if(kind==='button'){
  const dealer=t.players[t.button];
  result=dealer.name+' has the dealer button.';
 }else if(kind==='hand')result=p?Eval.describeHand(p.cards,t.board):'Your cards are not available.';
 else if(kind==='flop')result=Eval.describeBoardStreet(t.board,'flop');
 else if(kind==='turn')result=Eval.describeBoardStreet(t.board,'turn');
 else if(kind==='river')result=Eval.describeBoardStreet(t.board,'river');
 else if(kind==='board')result=Eval.describeBoardStreet(t.board,'board');
 else if(kind==='table')result=Eval.describeTable(t,p).replace(/chips/g,'strict necessities');
 else if(kind==='seen')result=Eval.describeSeen(t,p);
 else if(kind==='card')result=p?Eval.describeCard(p.cards,index||0):'Your cards are not available.';
 else if(kind==='shown')result=t.shown.length?t.shown.map(q=>q.name+' showed '+cardList(q.cards)+' for '+Poker.categories[Poker.category(q.score)]).join('. ')+'.':'No hands have been shown in this hand.';
 else if(kind==='odds')result=Odds.describeOdds(t,p);
 else if(kind==='outs')result=p?Odds.describeOutsList(Odds.outs(p.cards,t.board)):'Your cards are not available.';
 else if(kind==='pot-odds')result=Odds.describePotOdds(t,p);
 else if(kind==='maths')result=Odds.describeMaths(t,p);
 else if(kind==='stats')result=Odds.describeStats(t,p||t.players[0]);
 else if(kind==='advice-pot')result=Odds.describeAdvicePot(t,p);
 else if(kind==='players'||kind==='advice-players')result=Odds.describePlayers(t,p);
 else result=Eval.describeTable(t,p);
 return reply(String(result).replace(/ chips/g,' strict necessities'));
}

function isLegal(cmd){
 if(!cmd)return false;
 const always=['stop-listening','help','practice-on','practice-off','repeat','version','echo-on','echo-off','forget-words','pace','pace-gap','banter','atmosphere','crowd','commentary','coach','save-quit','resume-save','records','dealer-help','haptics','review','review-query','odds-training','risk-talk','risk-commit','tournament-size','tournament-size-query'];
 if(always.includes(cmd.type))return true;
 if(['variant','format','take-seat','start-tournament','start-sng','start-mtt'].includes(cmd.type))return !t;
 if(!t)return false;
 if(['info','board','stack','last-result','table-status','legal-actions','advice','advice-menu','advice-pot','advice-players','advice-decision','odds','outs','pot-odds','maths','stats','undo','leave'].includes(cmd.type))return true;
 if(cmd.type==='confirm-leave')return leaveUntil>nowMs();
 if(cmd.type==='next-hand'||cmd.type==='next-round')return t.done&&canContinue();
 if(cmd.type==='pause-dealing'||cmd.type==='resume-dealing')return true;
 if(cmd.type==='fold'||cmd.type==='check-or-call')return canVoiceAct();
 if(cmd.type==='check')return canVoiceAct()&&!t.limits(visiblePlayer()).call;
 if(cmd.type==='call')return canVoiceAct()&&!!t.limits(visiblePlayer()).call;
 if(cmd.type==='raise-min')return canVoiceAct()&&!!t.limits(visiblePlayer()).raise;
 if(cmd.type==='unsure')return true;
 if(cmd.type==='shortcut'){
  if(!canVoiceAct())return false;
  const l=t.limits(visiblePlayer());
  if(cmd.id==='all')return l.max>t.current;
  return !!l.raise;
 }
 if(cmd.type==='raise'){
  if(!canVoiceAct())return false;
  const l=t.limits(visiblePlayer()),amount=cmd.amount;
  return !!(l.raise&&Number.isSafeInteger(amount)&&amount>t.current&&amount<=l.max&&(amount>=l.min||amount===l.max)&&(t.variant!=='fl'||amount===l.target));
 }
 if(['draw','stand-pat','clear-discards','discard-card'].includes(cmd.type))return !t.done&&t.street==='draw'&&t.actor===visiblePlayer();
 return false;
}

function raiseShortcut(id){
 const p=visiblePlayer();
 const l=t.limits(p);
 if(id==='all')return play('raise',l.max);
 if(!l.raise)return reply('You cannot raise right now.');
 if(id==='limit')return play('raise',l.target);
 const fraction=id==='half'?0.5:1;
 const value=Math.min(l.max,Math.max(l.min,t.current+Math.ceil((t.pot()+l.call)*fraction)));
 return play('raise',value);
}

function run(cmd){
 if(cmd.type==='help')return reply(Voice.helpText());
 if(cmd.type==='version')return reply(AndroidFelt.VERSION_LABEL+' Say voice help for the command list.');
 if(cmd.type==='repeat')return reply(lastUpdate||'There is no update to repeat.');
 if(cmd.type==='records')return reply(Tournament.recordsSpeech().replace(/chips/g,'strict necessities'));
 if(cmd.type==='haptics'){setup.hapticsOn=cmd.value==='on';return reply(setup.hapticsOn?'Haptics on.':'Haptics off.')}
 if(cmd.type==='pace-gap'){setup.paceSeconds=Math.max(1,Math.min(5,cmd.seconds));return reply('Hand gap is '+setup.paceSeconds+' seconds.')}
 if(cmd.type==='pace'){
  if(cmd.value==='faster'||cmd.value==='quick')setup.paceSeconds=Math.max(1,setup.paceSeconds-1);
  else if(cmd.value==='slower'||cmd.value==='slow')setup.paceSeconds=Math.min(5,setup.paceSeconds+1);
  else setup.paceSeconds=3;
  return reply('Hand gap is '+setup.paceSeconds+' seconds.');
 }
 if(cmd.type==='tournament-size-query')return reply(sizeSpeech(setup.tournamentSize));
 if(cmd.type==='tournament-size'){
  const players=Math.max(2,Math.min(1000,cmd.players));
  setup.tournamentSize=Math.max(0,Math.min(1,(players-2)/998));
  applySizeToSetup();
  return reply(sizeSpeech(setup.tournamentSize));
 }
 if(cmd.type==='review'){reviewMenu=true;training=null;return reply(AndroidFelt.reviewSpeech(t,''))}
 if(cmd.type==='review-query'){reviewMenu=true;return reply(AndroidFelt.reviewSpeech(t,cmd.query))}
 if(cmd.type==='odds-training'){
  training=AndroidFelt.trainingSpot();
  trainingStage='equity';
  reviewMenu=false;
  return reply(training.prompt);
 }
 if(cmd.type==='risk-talk'){riskStage='start';return reply(AndroidFelt.riskPrompt('start'))}
 if(cmd.type==='risk-commit'){noMoreRisks=true;riskStage=null;return reply('Committed. No more risks this tournament. Fold the weak spots and protect your strict necessities.')}
 if(cmd.type==='coach'){setup.coachOn=cmd.value==='on';return reply(setup.coachOn?'Coach on. I will warn you when you are one card from a flush or straight.':'Coach off.')}
 if(cmd.type==='banter'){setup.banterOn=cmd.value==='on';return reply(setup.banterOn?'Banter on.':'Banter off.')}
 if(cmd.type==='atmosphere'){setup.atmosphereOn=cmd.value==='on';return reply(setup.atmosphereOn?'Table atmosphere on.':'Table atmosphere off.')}
 if(cmd.type==='crowd'){
  if(cmd.value==='off')setup.crowdLevel=0;
  else if(cmd.value==='quieter')setup.crowdLevel=Math.max(0,setup.crowdLevel-0.2);
  else setup.crowdLevel=Math.min(1,setup.crowdLevel+0.2);
  return reply(setup.crowdLevel?'Crowd '+Math.round(setup.crowdLevel*100)+' percent.':'Crowd off.');
 }
 if(cmd.type==='commentary'){setup.commentaryOn=cmd.value==='on';return reply(setup.commentaryOn?'Commentary on.':'Commentary off.')}
 if(cmd.type==='echo-on'||cmd.type==='echo-off'){setup.echoHeard=cmd.type==='echo-on';return reply(setup.echoHeard?'I will say what I heard after each command.':'Heard confirmations off.')}
 if(cmd.type==='practice-on'||cmd.type==='practice-off'){practice=cmd.type==='practice-on';return reply(practice?'Practice on. Say a phrase to hear what was recognized. Say end practice to return to play.':'Practice off. Game commands are active.')}
 if(cmd.type==='save-quit'){
  if(!t)return reply('There is no game to save.');
  persist();
  t=null;eventState=null;
  return reply('Game saved. Say resume game when you want to come back.');
 }
 if(cmd.type==='resume-save'){
  const data=Tournament.loadSave();
  if(!data||!data.table)return reply('There is no saved game.');
  const raw=data.table;
  const table=new Poker.Table(raw.variant,raw.pass,(raw.players||[]).length-1,raw.stack,raw.level);
  table.restore(raw);
  t=table;eventState=data.eventState||null;
  if(data.setup)Object.assign(setup,data.setup);
  noMoreRisks=!!data.noMoreRisks;riskPlan=data.riskPlan||'';
  logIndex=t.log.length;
  return reply('Saved game resumed. '+(t.actor&&t.actor.human?'Your turn.':''),{wait:t.done?(canContinue()?'next-hand':'none'):(t.actor&&t.actor.human?'human':'bot')});
 }
 if(cmd.type==='dealer-help'){
  const p=visiblePlayer();
  if(!t||!p)return reply('Say take a seat first.');
  return reply(Eval.helpVerdict(p.cards,t.board));
 }
 if(!t){
  if(cmd.type==='variant'){setup.variant=cmd.value;return reply(({nl:'No-limit Texas Hold\'em',fl:'Fixed-limit Texas Hold\'em',draw:'Five-card draw'}[cmd.value])+' selected.')}
  if(cmd.type==='format'){setup.format=cmd.value==='tournament'?'sng':cmd.value;return reply((setup.format==='sng'?'Sit-and-go':setup.format==='mtt'?'Multi-table event':'Standard table')+' selected.')}
  if(cmd.type==='take-seat'||cmd.type==='start-tournament'||cmd.type==='start-sng'||cmd.type==='start-mtt'){
   if(cmd.type==='start-mtt')setup.format='mtt';
   else if(cmd.type==='start-tournament'||cmd.type==='start-sng')setup.format='sng';
   return startTable();
  }
  return reply('Say take a seat, start sit and go, start multi table, odds training, or voice help.');
 }
 if(cmd.type==='info')return info(cmd.kind,cmd.index);
 if(cmd.type==='board')return reply(t.board.length?'Board. '+cardList(t.board)+'.':'There are no community cards on the board.');
 if(cmd.type==='stack'){const p=visiblePlayer();return reply(p?'Your stack is '+money(p.stack)+'.':'Your cards are not available.')}
 if(cmd.type==='last-result')return reply(lastResult||'No hand has finished yet.');
 if(cmd.type==='table-status')return reply(t.done?(lastResult||'The hand is over.'):streetName()+'. '+(t.actor?t.actor.name+' to act.':'Dealing.'));
 if(cmd.type==='legal-actions'){
  if(t.street==='draw')return reply('Discard cards, draw cards, or stand pat.');
  if(!canVoiceAct())return reply('No betting actions are available right now.');
  const l=t.limits(visiblePlayer());
  const bits=[l.call?'Call '+money(Math.min(l.call,visiblePlayer().stack)):'Check','Fold'];
  if(l.raise)bits.push('Raise to '+money(l.target)+' or more, up to '+money(l.max));
  return reply(bits.join('. ')+'.');
 }
 if(cmd.type==='advice'||cmd.type==='advice-menu'){adviceMenu=true;return reply('Advice on what? Pot, players, odds or decision.')}
 if(cmd.type==='advice-pot')return reply(Odds.describeAdvicePot(t,visiblePlayer()));
 if(cmd.type==='advice-players')return reply(Odds.describePlayers(t,visiblePlayer()));
 if(cmd.type==='advice-decision')return reply(Odds.describeDecision(t,visiblePlayer()));
 if(cmd.type==='odds')return reply(Odds.describeOdds(t,visiblePlayer()));
 if(cmd.type==='outs'){const p=visiblePlayer();return reply(p?Odds.describeOutsList(Odds.outs(p.cards,t.board)):'Your cards are not available.')}
 if(cmd.type==='pot-odds')return reply(Odds.describePotOdds(t,visiblePlayer()));
 if(cmd.type==='maths')return reply(Odds.describeMaths(t,visiblePlayer()));
 if(cmd.type==='stats')return reply(Odds.describeStats(t,visiblePlayer()||t.players[0]));
 if(cmd.type==='undo')return tryUndo();
 if(cmd.type==='next-hand'||cmd.type==='next-round'){
  if(!t.done||!canContinue())return reply('There is no next hand available right now.');
  if(eventState&&eventState.mode!=='cash'&&Tournament.bumpBlinds(eventState,t)){
   const started=nextHandInternal();
   started.speech='Blinds are up. The big blind is now '+money(t.bb)+'. '+started.speech;
   return started;
  }
  return nextHandInternal();
 }
 if(cmd.type==='pause-dealing'||cmd.type==='resume-dealing'){auto=cmd.type==='resume-dealing';return reply(auto?'Automatic dealing on.':'Paused.')}
 if(cmd.type==='leave'){leaveUntil=nowMs()+15000;return reply('Say confirm leave to end this session.')}
 if(cmd.type==='confirm-leave'){
  if(leaveUntil>nowMs()){t=null;eventState=null;return reply('You left the table. Say take a seat to play again.')}
  return reply('Say leave table first.');
 }
 if(cmd.type==='fold')return play('fold');
 if(cmd.type==='check-or-call')return play('match');
 if(cmd.type==='raise-min'){
  const l=t.limits(visiblePlayer());
  if(!l.raise)return reply('You cannot raise right now. Say ninety-nine to fold, or eleven to '+(l.call?'call.':'check.'));
  return play('raise',l.target);
 }
 if(cmd.type==='unsure')return reply(Voice.unsureMessage({canAct:canVoiceAct(),call:canVoiceAct()&&!!t.limits(visiblePlayer()).call}));
 if(cmd.type==='check'||cmd.type==='call'){
  const wantCall=cmd.type==='call';
  if(canVoiceAct()&&Boolean(t.limits(visiblePlayer()).call)===wantCall)return play('match');
  return reply('That action is unavailable.');
 }
 if(cmd.type==='shortcut')return raiseShortcut(cmd.id);
 if(cmd.type==='raise')return play('raise',cmd.amount);
 if(t.street==='draw'&&t.actor===visiblePlayer()){
  if(cmd.type==='discard-card'){
   if(cmd.discard)selected.add(cmd.index);else selected.delete(cmd.index);
   return reply('Card '+(cmd.index+1)+(cmd.discard?' marked for discard.':' will be kept.'));
  }
  if(cmd.type==='clear-discards'){selected.clear();return reply('No cards marked for discard.')}
  if(cmd.type==='stand-pat')selected.clear();
  if(cmd.type==='draw'||cmd.type==='stand-pat'){
   if(t.draw([...selected].sort((a,b)=>a-b))){
    selected.clear();
    privateUpdate='Your new hand. '+cardList(t.players[0].cards)+'.';
    const fresh=[privateUpdate];privateUpdate='';
    logIndex=t.log.length;
    return afterActionSpeech(fresh);
   }
  }
 }
 return reply('Command unavailable. Say voice help for examples.');
}

function handleMenus(transcripts){
 if(training){
  const words=Voice.normalize(transcripts[0]||'');
  if(['end practice','done','stop training'].includes(words)){training=null;trainingStage=null;return reply('Odds training closed.')}
  const amount=Voice.spokenAmount(words.replace(/percent|outs|out/g,'').trim());
  const scored=AndroidFelt.scoreGuess(trainingStage,amount,training);
  if(trainingStage==='equity')trainingStage='outs';
  else if(trainingStage==='outs')trainingStage='needed';
  else {training=null;trainingStage=null}
  return reply(scored.speech);
 }
 if(riskStage){
  const words=Voice.normalize(transcripts[0]||'');
  if(riskStage==='start'){
   if(['yes','yeah','ok','okay','plan'].includes(words)||words.includes('plan')){riskStage='plan';return reply(AndroidFelt.riskPrompt('plan'))}
   if(Voice.parseCommand(words)&&Voice.parseCommand(words).type==='fold'){riskStage=null;return run({type:'fold'})}
   return reply(AndroidFelt.riskPrompt('start'));
  }
  if(riskStage==='plan'){
   riskPlan=transcripts[0]||'protect the rest of the stack';
   riskStage='commit';
   return reply('Emergency plan noted: '+riskPlan+'. '+AndroidFelt.riskPrompt('commit'));
  }
  if(riskStage==='commit'){
   if(/commit|no more risk|yes/.test(words)){noMoreRisks=true;riskStage=null;return reply('Committed. No more risks this tournament.')}
   riskStage=null;return reply('No commitment made. Play carefully.');
  }
 }
 if(reviewMenu){
  const words=Voice.normalize(transcripts[0]||'');
  if(['done','finished','close','back'].includes(words)){reviewMenu=false;return reply('Review closed.')}
  const parsed=Voice.parseCommand(words,aliases);
  if(parsed&&['fold','check','call','check-or-call','raise','raise-min','shortcut','undo'].includes(parsed.type)){
   reviewMenu=false;
   return run(parsed);
  }
  return reply(AndroidFelt.reviewSpeech(t,words));
 }
 if(adviceMenu){
  let choice=null;
  for(const raw of transcripts){choice=Voice.parseMenuChoice(raw);if(choice)break}
  if(!choice)return reply('',{unrecognised:true,cue:'soft'});
  if(choice==='done'){adviceMenu=null;return reply('Advice closed.')}
  if(choice==='back')return reply('Advice on what? Pot, players, odds or decision.');
  const p=visiblePlayer();
  const text=choice==='pot'?Odds.describeAdvicePot(t,p):choice==='players'?Odds.describePlayers(t,p):choice==='odds'?Odds.describeOddsBundle(t,p):Odds.describeDecision(t,p);
  return reply(text+' Advice on what? Pot, players, odds or decision.');
 }
 return null;
}

function applyVoice(transcripts){
 const cleaned=[].concat(transcripts||[]).map(s=>String(s||'')).filter(s=>s.trim());
 if(!cleaned.length)return reply('',{unrecognised:true,cue:'soft'});
 const menu=handleMenus(cleaned);
 if(menu)return menu;
 const androidTypes=['review','review-query','odds-training','risk-talk','risk-commit','haptics','pace-gap','tournament-size','tournament-size-query'];
 for(const raw of cleaned){
  const parsed=Voice.parseCommand(Voice.normalize(raw),aliases);
  if(parsed&&androidTypes.includes(parsed.type))return run(parsed);
 }
 if(practice){
  const guessed=Voice.choose(cleaned,()=>true,lastUpdate,aliases);
  return reply('Heard: '+cleaned.join(', ')+'.'+(guessed?' That matches '+Voice.describe(guessed.cmd)+'.':' No matching game command.'));
 }
 const chosen=Voice.choose(cleaned,isLegal,lastUpdate,aliases);
 if(!chosen||chosen.cmd.type==='unsure'){
  return reply(setup.echoHeard?('Heard: '+cleaned.join(', ')+'. Command not understood.'):'',{unrecognised:true,cue:'soft'});
 }
 if(setup.echoHeard)heardLead='Heard: '+cleaned.join(', ')+'. ';
 const result=run(chosen.cmd);
 if(heardLead){result.speech=heardLead+(result.speech||'');heardLead=''}
 return result;
}

function command(json){
 let msg=json;
 if(typeof json==='string'){try{msg=JSON.parse(json)}catch(e){msg={op:json}}}
 const op=msg.op||msg.type;
 try{
  if(op==='boot')return JSON.stringify(reply(AndroidFelt.VERSION_LABEL+' Say voice help for the command list, or take a seat.'));
  if(op==='state')return JSON.stringify({ok:true,state:publicState(),timings:calcHint()});
  if(op==='setup'){Object.assign(setup,msg.setup||msg);applySizeToSetup();return JSON.stringify(reply(sizeSpeech(setup.tournamentSize)+' Hand gap '+setup.paceSeconds+' seconds.'))}
  if(op==='voice')return JSON.stringify(applyVoice(msg.transcripts||[msg.text]));
  if(op==='step')return JSON.stringify(stepBots());
  if(op==='next-hand')return JSON.stringify(run({type:'next-hand'}));
  if(op==='act')return JSON.stringify(play(msg.action,msg.amount));
  if(op==='discard')return JSON.stringify(run({type:'discard-card',index:msg.index,discard:msg.discard!==false}));
  if(op==='draw')return JSON.stringify(run({type:msg.stand?'stand-pat':'draw'}));
  if(op==='persist-load'){if(msg.store)localStorage._load(msg.store);return JSON.stringify({ok:true,store:localStorage._dump(),state:publicState()})}
  if(op==='persist-dump')return JSON.stringify({ok:true,store:localStorage._dump()});
  if(op==='ui'){
   if(msg.control==='start')return JSON.stringify(startTable());
   if(msg.control==='fold')return JSON.stringify(play('fold'));
   if(msg.control==='match')return JSON.stringify(play('match'));
   if(msg.control==='raise-min')return JSON.stringify(run({type:'raise-min'}));
   if(msg.control==='all-in')return JSON.stringify(run({type:'shortcut',id:'all'}));
   if(msg.control==='info')return JSON.stringify(info(msg.kind,msg.index));
   if(msg.control==='repeat')return JSON.stringify(run({type:'repeat'}));
   if(msg.control==='review')return JSON.stringify(run({type:'review'}));
   if(msg.control==='training')return JSON.stringify(run({type:'odds-training'}));
   if(msg.control==='risk')return JSON.stringify(run({type:'risk-talk'}));
  }
  return JSON.stringify(reply('Unknown engine command.'));
 }catch(err){
  return JSON.stringify({ok:false,speech:'The table hit a problem: '+(err&&err.message||err),state:publicState()});
 }
}

return {command,applyVoice,publicState,setup,VERSION};
})();
if(typeof globalThis!=='undefined')globalThis.FeltAndroid=FeltAndroid;
if(typeof module!=='undefined')module.exports=FeltAndroid;
