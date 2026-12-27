'use strict';
const Eval=(()=>{
const ranks=['Two','Three','Four','Five','Six','Seven','Eight','Nine','Ten','Jack','Queen','King','Ace'];
const suits=['clubs','diamonds','hearts','spades'];
const suitName=c=>suits[Math.floor(c/13)];
const rankName=c=>ranks[c%13];
const value=c=>c%13+2;
function combinations(cards){
 const list=[];
 if(cards.length<5)return list;
 for(let a=0;a<cards.length-4;a++)for(let b=a+1;b<cards.length-3;b++)
 for(let c=b+1;c<cards.length-2;c++)for(let d=c+1;d<cards.length-1;d++)
 for(let e=d+1;e<cards.length;e++)list.push([cards[a],cards[b],cards[c],cards[d],cards[e]]);
 return list;
}
function bestFive(cards){
 if(!cards||cards.length<5)return {cards:cards?cards.slice():[],score:0,category:-1};
 let best=0,pick=cards.slice(0,5);
 for(const five of combinations(cards)){
  const score=Poker.five?Poker.five(five):Poker.rank(five);
  if(score>best){best=score;pick=five}
 }
 if(!Poker.five)best=Poker.rank(cards);
 return {cards:pick,score:best,category:Poker.category(best)};
}
function groupsOf(cards){
 const counts=new Map();
 for(const c of cards){const v=value(c);counts.set(v,(counts.get(v)||0)+1)}
 return [...counts].sort((a,b)=>b[1]-a[1]||b[0]-a[0]);
}
function rankList(values){
 const names=values.map(v=>ranks[v-2]);
 if(names.length===1)return names[0]+'s';
 if(names.length===2)return names[0]+'s and '+names[1]+'s';
 return names.slice(0,-1).join(', ')+' and '+names[names.length-1];
}
function describeCategory(five,score){
 const cat=Poker.category(score);
 const groups=groupsOf(five);
 const named=five.slice().sort((a,b)=>value(b)-value(a)).map(c=>rankName(c)+' of '+suitName(c));
 if(cat===8)return 'a straight flush, '+ranks[value(five.sort((a,b)=>value(a)-value(b))[4]===14&&value(five[0])===2?4:Math.max(...five.map(value))-2)]+' high';
 if(cat===7)return 'four of a kind, '+rankList([groups[0][0]]);
 if(cat===6)return 'a full house, '+ranks[groups[0][0]-2]+'s full of '+ranks[groups[1][0]-2]+'s';
 if(cat===5)return 'a flush, '+ranks[Math.max(...five.map(value))-2]+' high';
 if(cat===4)return 'a straight, '+ranks[(value(five[0])===14&&five.some(c=>value(c)===5)?5:Math.max(...five.map(value)))-2]+' high';
 if(cat===3)return 'three of a kind, '+rankList([groups[0][0]]);
 if(cat===2)return 'two pair, '+rankList([groups[0][0],groups[1][0]]);
 if(cat===1)return 'a pair of '+ranks[groups[0][0]-2]+'s';
 return rankName(five.slice().sort((a,b)=>value(b)-value(a))[0])+' high';
}
function uniqueValues(cards){return [...new Set(cards.map(value))].sort((a,b)=>a-b)}
function flushInfo(cards){
 const by=new Map();
 for(const c of cards){const s=Math.floor(c/13);if(!by.has(s))by.set(s,[]);by.get(s).push(c)}
 let best=null;
 for(const [suit,list] of by){if(!best||list.length>best.count)best={suit,count:list.length,cards:list}}
 return best||{suit:0,count:0,cards:[]};
}
function straightDraw(cards){
 const vals=uniqueValues(cards);
 if(vals.includes(14))vals.unshift(1);
 const have=new Set(vals);
 let open=false,gut=false;
 for(let high=5;high<=14;high++){
  const window=[high-4,high-3,high-2,high-1,high].map(v=>v===1?1:v);
  const missing=window.filter(v=>!have.has(v)&&!have.has(v===1?14:v));
  const present=5-missing.length;
  if(present===5)return {made:true,open:false,gut:false};
  if(present===4&&missing.length===1){
   const miss=missing[0];
   const ends=miss===window[0]||miss===window[4];
   if(ends)open=true;else gut=true;
  }
 }
 return {made:false,open,gut};
}
function draws(hole,board){
 const cards=(hole||[]).concat(board||[]);
 const flush=flushInfo(cards);
 const madeFlush=flush.count>=5;
 const flushDraw=!madeFlush&&flush.count===4;
 const st=straightDraw(cards);
 const straightDrawOpen=!st.made&&st.open;
 const gutshot=!st.made&&!st.open&&st.gut;
 return {flushDraw,straightDraw:straightDrawOpen||gutshot,openStraight:straightDrawOpen,gutshot,oneCard:flushDraw||straightDrawOpen||gutshot,flushSuit:flush.suit};
}
function preflop(hole){
 if(!hole||hole.length<2)return {label:'nothing yet',verdict:'weak'};
 const a=Math.max(value(hole[0]),value(hole[1])),b=Math.min(value(hole[0]),value(hole[1]));
 const pair=a===b,suited=Math.floor(hole[0]/13)===Math.floor(hole[1]/13);
 if(pair&&a>=10)return {label:'a pair of '+ranks[a-2]+'s',verdict:'strong'};
 if(pair)return {label:'a pair of '+ranks[a-2]+'s',verdict:a>=7?'middling':'weak'};
 if(a===14&&b>=12)return {label:rankName(hole[0])+' '+rankName(hole[1])+(suited?' suited':''),verdict:'strong'};
 if(a===14&&b>=11||a===13&&b===12)return {label:rankName(hole[0])+' '+rankName(hole[1])+(suited?' suited':''),verdict:'middling'};
 if(suited&&a-b<=3&&a>=9)return {label:rankName(hole[0])+' '+rankName(hole[1])+' suited',verdict:'middling'};
 return {label:rankName(hole[0])+' and '+rankName(hole[1])+(suited?' suited':''),verdict:'weak'};
}
function evaluate(hole,board){
 hole=hole||[];board=board||[];
 const cards=hole.concat(board);
 if(cards.length<5){
  const pre=preflop(hole);
  return {category:-1,made:pre.label,verdict:pre.verdict,draws:draws(hole,board),five:null,score:0};
 }
 const best=bestFive(cards);
 const made=describeCategory(best.cards,best.score);
 const d=draws(hole,board);
 let verdict='weak';
 const cat=best.category;
 if(cat>=4||cat===3||cat===2)verdict='strong';
 else if(cat===1){
  const pairRank=groupsOf(best.cards)[0][0];
  const boardMax=board.length?Math.max(...board.map(value)):0;
  verdict=pairRank>=boardMax?'strong':'middling';
 }else if(d.flushDraw&&d.openStraight)verdict='strong';
 else if(d.flushDraw||d.openStraight)verdict='middling';
 else if(d.gutshot)verdict='weak';
 else verdict='weak';
 return {category:cat,made,verdict,draws:d,five:best,score:best.score};
}
function describeHole(hole){
 if(!hole||!hole.length)return 'You have no cards yet.';
 if(hole.length===1)return 'You hold the '+Poker.name(hole[0])+'.';
 return 'You hold the '+hole.map(c=>Poker.name(c)).join(' and the ')+'.';
}
function describeHand(hole,board){
 const ev=evaluate(hole,board);
 const cards=describeHole(hole);
 if((board||[]).length<3)return cards+' '+ev.made+'. That is a '+ev.verdict+' starting hand.';
 return cards+' Your best hand is '+ev.made+'. That is a '+ev.verdict+' hand.';
}
function helpVerdict(hole,board){
 const ev=evaluate(hole,board);
 if((board||[]).length<3)return ev.made[0].toUpperCase()+ev.made.slice(1)+'. That is a '+ev.verdict+' starting hand.';
 return 'Your best hand is '+ev.made+'. That is a '+ev.verdict+' hand.';
}
function describeBoardStreet(board,street){
 if(!board||!board.length)return 'There are no community cards on the board yet.';
 const flop=board.slice(0,3),turn=board[3],river=board[4];
 if(street==='flop')return flop.length===3?'Flop. '+flop.map(c=>Poker.name(c)).join(', ')+'.':'The flop has not been dealt yet.';
 if(street==='turn')return turn?'Turn. '+Poker.name(turn)+'.':'The turn has not been dealt yet.';
 if(street==='river')return river?'River. '+Poker.name(river)+'.':'The river has not been dealt yet.';
 return 'Board. '+board.map(c=>Poker.name(c)).join(', ')+'.';
}
function spokenNumber(n){
 if(!Number.isFinite(n))return String(n);
 const abs=Math.abs(Math.round(n));
 if(abs>=1000000){
  const m=abs/1000000;
  const body=Number.isInteger(m)?String(m):String(Math.round(m*10)/10);
  return body+' million';
 }
 if(abs>=1000&&abs%1000===0&&abs<1000000){
  const k=abs/1000;
  return k+' thousand';
 }
 return abs.toLocaleString('en-US');
}
function spokenMoney(n){return spokenNumber(n)+' strict necessities'}
function describeCost(table,player){
 const pot=table.pot();
 let text='The pot is '+spokenMoney(pot)+'.';
 if(player&&table.street!=='draw'&&!table.done){
  const call=table.limits(player).call;
  text+=' To call, '+spokenMoney(Math.min(player.stack,call))+'.';
 }
 return text;
}
function describeTable(table,player){
 const seats=table.players.filter(p=>p.inHand||p.stack>0);
 const button=table.players[table.button];
 const parts=seats.map(p=>{
  let s=p.name+' has '+spokenMoney(p.stack);
  if(p.fold)s+=', folded';
  else if(!p.inHand)s+=', sitting out';
  else s+=', still in';
  return s;
 });
 let text=parts.join('. ')+'.';
 if(button)text+=' '+button.name+' has the dealer button.';
 if(table.actor)text+=' It is '+table.actor.name+"'s turn, current bet "+spokenMoney(table.current)+'.';
 else if(table.done)text+=' The hand is over.';
 return text;
}
function describeSeen(table,player){
 const visible=[...(player&&player.cards||[]),...(table.board||[])];
 if(table.shown)for(const s of table.shown)visible.push(...(s.cards||[]));
 if(!visible.length)return 'No cards are visible yet.';
 const counts=new Map();
 for(const c of visible){const r=value(c);counts.set(r,(counts.get(r)||0)+1)}
 const notable=[];
 for(const v of [14,13,12,11,10]){
  const n=counts.get(v)||0;
  if(n>=2)notable.push('both '+(v===14?'aces':ranks[v-2].toLowerCase()+'s')+' are gone');
  else if(n===1&&v>=13)notable.push('one '+(v===14?'ace':ranks[v-2].toLowerCase())+' is visible');
 }
 const flush=flushInfo(table.board||[]);
 if(flush.count>=3)notable.push('the board has '+flush.count+' '+suits[flush.suit]);
 const st=straightDraw(table.board||[]);
 if((table.board||[]).length>=3&&(st.made||st.open))notable.push(st.made?'the board is straightening':'the board is connected');
 let text='Visible cards. '+(table.board||[]).map(c=>Poker.name(c)).join(', ');
 if(player&&player.cards&&player.cards.length)text+=', and your '+player.cards.map(c=>Poker.name(c)).join(' and ');
 text+='.';
 if(notable.length)text+=' '+notable.join('. ')+'.';
 return text;
}
function coachNotes(hole,board,previousDraws){
 if(!board||board.length<4)return [];
 const now=draws(hole,board);
 const notes=[];
 if(board.length===4){
  if(now.flushDraw)notes.push('You are one card from a flush.');
  if(now.openStraight)notes.push('You are one card from an open-ended straight.');
  else if(now.gutshot)notes.push('You are one card from a gutshot straight.');
 }
 if(board.length===5&&previousDraws){
  const ev=evaluate(hole,board);
  if(previousDraws.flushDraw&&ev.category<5)notes.push('The flush draw missed.');
  if((previousDraws.straightDraw||previousDraws.openStraight||previousDraws.gutshot)&&ev.category<4)notes.push('The straight draw missed.');
 }
 return notes;
}
function pairedBoard(board){
 if(!board||board.length<3)return false;
 const counts=new Map();
 for(const c of board){const v=value(c);counts.set(v,(counts.get(v)||0)+1)}
 return [...counts.values()].some(n=>n>=2);
}
function describeCard(hole,index){
 if(!hole||!hole[index])return 'That card is not available.';
 return 'Card '+(index+1)+' is the '+Poker.name(hole[index])+'.';
}
return {bestFive,evaluate,draws,describeHand,helpVerdict,describeHole,describeBoardStreet,describeCost,describeTable,describeSeen,describeCard,coachNotes,spokenMoney,spokenNumber,pairedBoard,preflop,flushInfo,straightDraw,rankName,suitName,value};
})();
if(typeof globalThis!=='undefined')globalThis.Eval=Eval;
if(typeof module!=='undefined')module.exports=Eval;
