'use strict';
const Odds=(()=>{
const ranks=['Two','Three','Four','Five','Six','Seven','Eight','Nine','Ten','Jack','Queen','King','Ace'];
const suits=['clubs','diamonds','hearts','spades'];
function money(n){return (typeof Eval!=='undefined'&&Eval.spokenMoney)?Eval.spokenMoney(n):(n+' strict necessities')}
function cardName(c){return (typeof Poker!=='undefined'&&Poker.name)?Poker.name(c):(ranks[c%13]+' of '+suits[Math.floor(c/13)])}
function categoryName(score){return (typeof Poker!=='undefined'&&Poker.categories)?Poker.categories[Poker.category(score)]:'a hand'}
function shufflePrefix(deck,n,rng){
 for(let j=0;j<n;j++){const k=j+Math.floor(rng()*(deck.length-j));[deck[j],deck[k]]=[deck[k],deck[j]]}
}
function fairEquity(table,player,samples,rng){
 rng=rng||Math.random;
 samples=Math.max(20,samples||240);
 const hero=(player&&player.cards)||[];
 const board=(table&&table.board)||[];
 const opponents=(table.active?table.active():[]).filter(q=>q!==player);
 const used=new Set(hero.concat(board));
 const available=[];
 for(let i=0;i<52;i++)if(!used.has(i))available.push(i);
 const needBoard=Math.max(0,5-board.length);
 const needOpp=2*opponents.length;
 const needed=needBoard+needOpp;
 let wins=0;
 for(let i=0;i<samples;i++){
  const deck=available.slice();
  shufflePrefix(deck,needed,rng);
  const fullBoard=board.concat(deck.slice(0,needBoard));
  let offset=needBoard;
  const own=Poker.rank(hero.concat(fullBoard));
  let ties=1,lost=false;
  for(let o=0;o<opponents.length;o++){
   const other=Poker.rank([deck[offset++],deck[offset++],...fullBoard]);
   if(other>own){lost=true;break}
   if(other===own)ties++;
  }
  if(!lost)wins+=1/ties;
 }
 return {equity:wins/samples, opponents:opponents.length, players:opponents.length+1, samples};
}
function potOdds(call,pot){
 const price=Math.max(0,call||0);
 const total=Math.max(0,pot||0)+price;
 if(!price)return {needed:0,call:0,pot:pot||0,free:true};
 return {needed:price/total,call:price,pot:pot||0,free:false};
}
function improves(beforeScore,afterScore,beforeCat,afterCat){
 if(afterCat>beforeCat)return true;
 if(afterScore>beforeScore&&afterCat>=1)return true;
 return false;
}
function classifyOut(card,hole,board,before){
 const afterCards=hole.concat(board,[card]);
 const afterScore=Poker.rank(afterCards);
 const afterCat=Poker.category(afterScore);
 const ev=typeof Eval!=='undefined'?Eval.evaluate(hole,board.concat([card])):null;
 const flush=ev&&ev.category>=5&&before.category<5;
 const straight=ev&&ev.category===4&&before.category<4;
 return {card,score:afterScore,category:afterCat,flush:!!flush,straight:!!straight,made:ev&&ev.made||categoryName(afterScore)};
}
function outs(hole,board){
 hole=hole||[];board=board||[];
 if(board.length>=5)return {count:0,cards:[],details:[],note:'The board is complete, so there are no more outs.'};
 if(hole.length<2)return {count:0,cards:[],details:[],note:'Your hole cards are not available.'};
 const used=new Set(hole.concat(board));
 const beforeScore=board.length?Poker.rank(hole.concat(board)):0;
 const beforeCat=board.length?Poker.category(beforeScore):-1;
 const before={score:beforeScore,category:beforeCat};
 const details=[];
 for(let c=0;c<52;c++){
  if(used.has(c))continue;
  const afterScore=Poker.rank(hole.concat(board,[c]));
  const afterCat=Poker.category(afterScore);
  if(!improves(beforeScore,afterScore,beforeCat,afterCat))continue;
  const detail=classifyOut(c,hole,board,before);
  const clean=detail.flush||detail.straight||(afterCat>=4&&afterCat>beforeCat)||(beforeCat>=1&&afterCat>beforeCat);
  if(!clean)continue;
  details.push(detail);
 }
 return {count:details.length,cards:details.map(d=>d.card),details,note:''};
}
function describeOutsList(info){
 if(!info||!info.count)return info&&info.note?info.note:'You have no outs that clearly improve your hand.';
 const details=info.details||[];
 const flush=details.filter(d=>d.flush);
 const straight=details.filter(d=>d.straight&&!d.flush);
 const other=details.filter(d=>!d.flush&&!d.straight);
 const parts=['You have '+info.count+' out'+(info.count===1?'':'s')];
 if(flush.length){
  if(flush.length>=8)parts.push(flush.length+' remaining '+suits[Math.floor(flush[0].card/13)]+' would complete a flush');
  else parts.push('a flush with '+flush.map(d=>cardName(d.card)).join(', '));
 }
 if(straight.length){
  if(straight.length>=6)parts.push(straight.length+' cards would complete a straight');
  else parts.push('a straight with '+straight.map(d=>cardName(d.card)).join(', '));
 }
 if(other.length){
  if(other.length>10)parts.push('and '+other.length+' other improving cards');
  else parts.push((flush.length||straight.length?'and other improvements with ':'')+other.map(d=>cardName(d.card)).join(', '));
 }
 return parts.join('. ')+'.';
}
function describeOdds(table,player,samples){
 if(!table)return 'There is no hand in progress.';
 if(!player||!player.cards||!player.cards.length)return 'Your cards are not available.';
 if(player.fold||!player.inHand)return 'You are not still in this hand.';
 if(table.variant==='draw')return 'Equity simulations are for Texas Hold’em. In draw, compare your made hand with how many cards opponents drew.';
 const n=Math.max(1,(table.active?table.active():[]).filter(q=>q!==player).length);
 const eq=fairEquity(table,player,samples);
 const pct=Math.round(eq.equity*100);
 const who=eq.opponents===1?'1 player still in against you':eq.opponents+' players still in against you';
 return 'Against '+who+', your equity is about '+pct+' percent. That is your share of the pot if the hand were dealt to the end and everyone stayed in.';
}
function describePotOdds(table,player,samples){
 if(!table)return 'There is no hand in progress.';
 if(!player)return 'Your cards are not available.';
 if(player.fold||!player.inHand)return 'You are not still in this hand.';
 const limits=table.limits?table.limits(player):{call:0};
 const call=Math.min(player.stack||0,limits.call||0);
 const pot=table.pot?table.pot():0;
 const odds=potOdds(call,pot);
 if(odds.free)return 'You can check for free. Pot odds do not apply until it costs something to continue.';
 const need=Math.round(odds.needed*100);
 let text='The pot is '+money(pot)+'. It costs '+money(call)+' to call, so you need about '+need+' percent equity to break even.';
 if(player.cards&&player.cards.length&&table.variant!=='draw'){
  const eq=fairEquity(table,player,samples);
  const pct=Math.round(eq.equity*100);
  const value=pct+0.5>=need?'good value':'poor value';
  text+=' Your equity is about '+pct+' percent, against '+eq.opponents+' player'+(eq.opponents===1?'':'s')+' still in. That is '+value+'.';
 }
 return text;
}
function describeMaths(table,player,samples){
 if(!table)return 'There is no hand in progress.';
 if(!player||!player.cards||!player.cards.length)return 'Your cards are not available.';
 if(player.fold||!player.inHand)return 'You are not still in this hand.';
 if(table.variant==='draw')return 'Here is the maths, slowly. In five-card draw, we do not simulate hidden community cards. Compare your made hand with how many cards each opponent drew, and with the size of the bet you face.';
 const limits=table.limits?table.limits(player):{call:0};
 const call=Math.min(player.stack||0,limits.call||0);
 const pot=table.pot?table.pot():0;
 const opp=(table.active?table.active():[]).filter(q=>q!==player).length;
 const total=opp+1;
 const parts=['Here is the maths, slowly.','You are in a pot against '+opp+' other player'+(opp===1?'':'s')+'.','That is '+total+' player'+(total===1?'':'s')+' still in.'];
 parts.push('The pot is '+money(pot)+'.');
 if(!call){
  parts.push('It costs nothing to check.');
  parts.push('Pot odds do not apply until someone bets.');
 }else{
  const odds=potOdds(call,pot);
  const need=Math.round(odds.needed*100);
  parts.push('It costs '+money(call)+' to call.');
  parts.push(call+' out of '+(pot+call)+' is '+need+' percent.');
  parts.push('That is the share you need to break even, if no more money goes in.');
 }
 const eq=fairEquity(table,player,samples);
 const pct=Math.round(eq.equity*100);
 parts.push('I simulated the remaining cards many times, dealing random hands to the other players.');
 parts.push('Your equity is about '+pct+' percent.');
 if(call){
  const need=Math.round(potOdds(call,pot).needed*100);
  if(pct>=need)parts.push(pct+' is higher than '+need+'. So a call is good value.');
  else parts.push(pct+' is lower than '+need+'. So a call is poor value.');
 }
 return parts.join(' ');
}
function describeDecision(table,player,samples){
 if(!table)return 'There is no hand in progress.';
 if(!player||!player.cards||!player.cards.length)return 'Your cards are not available.';
 if(player.fold||!player.inHand)return 'You are not still in this hand.';
 if(table.done)return 'The hand is over.';
 if(table.street==='draw')return 'Stand pat with a strong made hand. Draw to a flush or straight if the price is cheap. Do not chase from behind against a player who stood pat.';
 if(table.actor!==player)return 'Wait for your turn. I can still tell you the odds if you ask.';
 const limits=table.limits(player);
 const call=Math.min(player.stack||0,limits.call||0);
 const ev=typeof Eval!=='undefined'?Eval.evaluate(player.cards,table.board||[]):null;
 const strong=ev&&ev.verdict==='strong';
 const weak=ev&&ev.verdict==='weak';
 if(table.variant==='draw')return 'Compare your hand with the betting and how many cards opponents drew.';
 const eq=fairEquity(table,player,samples);
 const pct=Math.round(eq.equity*100);
 const draws=typeof Eval!=='undefined'?Eval.draws(player.cards,table.board||[]):{};
 if(!call){
  if(strong&&limits.raise)return 'Raise. You have a strong hand and want value, and it costs nothing to take the lead.';
  return 'Check. It costs nothing to see the next card.';
 }
 const need=Math.round(potOdds(call,table.pot()).needed*100);
 if(strong&&limits.raise&&pct>=need)return 'Raise. You have a strong hand, about '+pct+' percent equity, and you want value.';
 if(pct>=need+8)return 'Call. You have about '+pct+' percent equity and only need '+need+' percent, so the price is good.';
 if(pct>=need)return 'Call. Your equity is about '+pct+' percent, just covering the '+need+' percent you need.';
 if((draws.flushDraw||draws.openStraight||draws.gutshot)&&pct>=need-3)return 'Call. Your draw is close to the pot odds, about '+pct+' percent versus a needed '+need+' percent.';
 if(weak&&pct<=need-8)return 'Fold. The price is too high for your share of the pot. You have about '+pct+' percent equity and need '+need+' percent.';
 return 'A close decision. You have about '+pct+' percent equity and need '+need+' percent, which is slightly poor value. Fold unless you have a strong reason to continue.';
}
function describeAdvicePot(table,player){
 if(!table)return 'There is no hand in progress.';
 const pot=table.pot?table.pot():0;
 const parts=['The pot is '+money(pot)+'.'];
 for(const p of table.players||[]){
  const put=p.total||0;
  const stack=p.stack||0;
  const who=p===player||p.name==='You'?'You have':p.name+' has';
  const status=p.fold?', and has folded':!p.inHand?', and is sitting out':'';
  parts.push(who+' put in '+money(put)+' this hand, with '+money(stack)+' left'+status+'.');
 }
 return parts.join(' ');
}
function vpipPercent(session){
 if(!session||!session.hands)return null;
 return Math.round(100*(session.vpip||0)/session.hands);
}
function describePlayers(table,player){
 if(!table)return 'There is no hand in progress.';
 const others=(table.players||[]).filter(p=>p!==player);
 if(!others.length)return 'There are no opponents at the table.';
 return others.map(p=>{
  const s=p.session||{};
  const persona=p.persona;
  const style=persona?persona.blurb||persona.style||'':(p.style||'');
  const hands=s.hands||0;
  const parts=[p.name];
  if(persona&&persona.label)parts.push('is '+persona.label+'.');
  else if(style)parts.push('is '+style+'.');
  else parts.push('is at the table.');
  if(!hands)parts.push('No completed hands have been recorded for them yet tonight.');
  else{
   const vpip=vpipPercent(s);
   parts.push('Tonight, over '+hands+' hand'+(hands===1?'':'s')+', VPIP is '+(vpip==null?'unknown':vpip+' percent')+', with '+(s.folds||0)+' fold'+(s.folds===1?'':'s')+', '+(s.raises||0)+' raise'+(s.raises===1?'':'s')+', and '+(s.calls||0)+' call'+(s.calls===1?'':'s')+'.');
   if((s.raises||0)>=3&&hands>=4&&(s.raises/hands)>=0.4)parts.push('That is an aggressive, bluff-heavy showing so far.');
   else if((s.folds||0)/hands>=0.6)parts.push('They have been folding a lot.');
   if(s.biggestPot)parts.push('Their biggest pot won is '+money(s.biggestPot)+'.');
   const delta=(p.stack||0)-(s.startStack||p.stack||0);
   if(delta>0)parts.push('They are up '+money(delta)+' for the session.');
   else if(delta<0)parts.push('They are down '+money(-delta)+' for the session.');
   else parts.push('They are about even for the session.');
   const recent=(s.deltas||[]).slice(-3);
   const bigLoss=recent.some(d=>d<=-Math.max(40,(s.startStack||0)*0.15));
   const hot=hands>=3&&(s.raises||0)/hands>=0.4&&(bigLoss||delta<=-Math.max(40,(s.startStack||0)*0.35));
   if(hot)parts.push('They may be on tilt after recent losses.');
   else parts.push('They do not look tilted.');
  }
  return parts.join(' ');
 }).join(' ');
}
function describeStats(table,player){
 if(!table||!player)return 'There is no session in progress.';
 const s=player.session||{};
 const hands=s.hands||0;
 const won=s.won||0;
 const biggest=s.biggestPot||0;
 const start=s.startStack!=null?s.startStack:player.stack;
 const now=player.stack||0;
 const delta=now-start;
 const trend=delta>0?', up '+money(delta):delta<0?', down '+money(-delta):', even';
 return 'This session: '+hands+' hand'+(hands===1?'':'s')+' played, '+won+' pot'+(won===1?'':'s')+' won, biggest pot '+money(biggest)+'. Your stack started at '+money(start)+' and is now '+money(now)+trend+'.';
}
function describeOddsBundle(table,player,samples){
 return [describeOdds(table,player,samples),describeOutsList(outs((player&&player.cards)||[],(table&&table.board)||[])),describePotOdds(table,player,samples)].join(' ');
}
return {fairEquity,potOdds,outs,describeOutsList,describeOdds,describePotOdds,describeMaths,describeDecision,describeAdvicePot,describePlayers,describeStats,describeOddsBundle};
})();
if(typeof globalThis!=='undefined')globalThis.Odds=Odds;
if(typeof module!=='undefined')module.exports=Odds;
