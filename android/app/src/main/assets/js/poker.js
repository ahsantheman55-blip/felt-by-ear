const Poker=(()=>{
const ranks=['Two','Three','Four','Five','Six','Seven','Eight','Nine','Ten','Jack','Queen','King','Ace'];
const suits=['clubs','diamonds','hearts','spades'];
const name=c=>ranks[c%13]+' of '+suits[Math.floor(c/13)];
const names=['Ada','Miles','Nina','Theo','Iris','Ravi','Lena','Owen'];
const styles=['Tight aggressive','Loose aggressive','Balanced','Cautious','Bluff-prone','Patient','Loose passive','Balanced'];
const categories=['high card','one pair','two pair','three of a kind','straight','flush','full house','four of a kind','straight flush'];
const random=n=>Math.floor(Math.random()*n);
function shuffle(cards){for(let i=cards.length-1;i>0;i--){const j=random(i+1);[cards[i],cards[j]]=[cards[j],cards[i]]}return cards}
function five(cards){
 const values=cards.map(c=>c%13+2).sort((a,b)=>b-a);
 const counts=new Map();for(const v of values)counts.set(v,(counts.get(v)||0)+1);
 const groups=[...counts].sort((a,b)=>b[1]-a[1]||b[0]-a[0]);
 const flush=cards.every(c=>Math.floor(c/13)===Math.floor(cards[0]/13));
 const straight=counts.size===5?(values[0]-values[4]===4?values[0]:values.join()==='14,5,4,3,2'?5:0):0;
 let key;
 if(flush&&straight)key=[8,straight];
 else if(groups[0][1]===4)key=[7,...groups.map(x=>x[0])];
 else if(groups[0][1]===3&&groups[1][1]===2)key=[6,...groups.map(x=>x[0])];
 else if(flush)key=[5,...values];
 else if(straight)key=[4,straight];
 else {const [a,b]=groups;key=[a[1]===3?3:b[1]===2?2:a[1]===2?1:0,...groups.map(x=>x[0])]}
 return key.reduce((score,v,i)=>score+v*15**(5-i),0);
}
function rank(cards){
 let best=0;
 for(let a=0;a<cards.length-4;a++)for(let b=a+1;b<cards.length-3;b++)
 for(let c=b+1;c<cards.length-2;c++)for(let d=c+1;d<cards.length-1;d++)
 for(let e=d+1;e<cards.length;e++)best=Math.max(best,five([cards[a],cards[b],cards[c],cards[d],cards[e]]));
 return best;
}
const category=score=>Math.floor(score/15**5);
class Table{
 constructor(variant,pass,count,stack,level){
  Object.assign(this,{variant,pass,level,stack,bb:Math.max(2,Math.floor(stack/100)),button:-1,hand:0,profile:{actions:0,raises:0},players:[]});
  for(let i=0;i<count+1;i++)this.players.push({name:i===0?(pass?'Player 1':'You'):pass?'Player 2':names[i-1],human:i===0||pass,style:styles[i-1],stack,raised:0,actions:0,session:this.freshSession(stack)});
  if(!pass&&typeof Personalities!=='undefined')Personalities.assign(this.players);
 }
 freshSession(start){
  return {startStack:start,hands:0,won:0,biggestPot:0,folds:0,raises:0,calls:0,checks:0,vpip:0,deltas:[],stackBefore:start,vpipThis:false};
 }
 snapshot(){
  return {
   variant:this.variant,pass:this.pass,level:this.level,stack:this.stack,bb:this.bb,button:this.button,hand:this.hand,
   profile:JSON.parse(JSON.stringify(this.profile||{})),
   players:this.players.map(p=>({
    name:p.name,human:p.human,style:p.style,stack:p.stack,raised:p.raised,actions:p.actions,
    inHand:p.inHand,fold:p.fold,total:p.total,bet:p.bet,cards:(p.cards||[]).slice(),
    actedAt:p.actedAt,drew:p.drew,
    persona:p.persona?{id:p.persona.id,name:p.persona.name}:null,
    session:p.session?JSON.parse(JSON.stringify(p.session)):null
   })),
   board:(this.board||[]).slice(),deck:(this.deck||[]).slice(),muck:(this.muck||[]).slice(),
   log:(this.log||[]).slice(),shown:JSON.parse(JSON.stringify(this.shown||[])),
   results:(this.results||[]).slice(),done:!!this.done,street:this.street,
   current:this.current,lastRaise:this.lastRaise,raises:this.raises,
   actorIndex:this.actor?this.players.indexOf(this.actor):-1,
   drawOrder:(this.drawOrder||[]).map(p=>this.players.indexOf(p)),
   hasReadCards:!!this.hasReadCards
  };
 }
 restore(data){
  Object.assign(this,{
   variant:data.variant,pass:data.pass,level:data.level,stack:data.stack,bb:data.bb,
   button:data.button,hand:data.hand,profile:JSON.parse(JSON.stringify(data.profile||{})),
   board:(data.board||[]).slice(),deck:(data.deck||[]).slice(),muck:(data.muck||[]).slice(),
   log:(data.log||[]).slice(),shown:JSON.parse(JSON.stringify(data.shown||[])),
   results:(data.results||[]).slice(),done:!!data.done,street:data.street,
   current:data.current,lastRaise:data.lastRaise,raises:data.raises,
   hasReadCards:!!data.hasReadCards
  });
  this.players=(data.players||[]).map(p=>{
   const copy=Object.assign({},p,{cards:(p.cards||[]).slice(),session:p.session?JSON.parse(JSON.stringify(p.session)):this.freshSession(p.stack)});
   if(copy.persona&&typeof Personalities!=='undefined')copy.persona=Personalities.byName(copy.persona.name||copy.name);
   return copy;
  });
  this.actor=data.actorIndex>=0?this.players[data.actorIndex]:null;
  this.drawOrder=(data.drawOrder||[]).map(i=>this.players[i]);
 }
 order(from){return Array.from({length:this.players.length},(_,i)=>this.players[(from+i+1)%this.players.length])}
 active(){return this.players.filter(p=>p.inHand&&!p.fold)}
 eligible(){return this.active().filter(p=>p.stack>0)}
 pot(){return this.players.reduce((sum,p)=>sum+p.total,0)}
 pay(p,amount){const n=Math.min(p.stack,amount);p.stack-=n;p.bet+=n;p.total+=n;return n}
 start(){
  this.hand++;this.board=[];this.deck=shuffle(Array.from({length:52},(_,i)=>i));this.muck=[];this.log=[];this.shown=[];this.results=[];this.done=false;this.street=0;
  for(const p of this.players){
   if(!p.session)p.session=this.freshSession(p.stack);
   p.session.stackBefore=p.stack;p.session.vpipThis=false;
   Object.assign(p,{inHand:p.stack>0,fold:false,total:0,bet:0,cards:[],actedAt:null,drew:null});
  }
  const seated=this.active();if(seated.length<2)throw Error('Not enough stacks for a new hand');
  const dealer=this.order(this.button).find(p=>p.inHand);this.button=this.players.indexOf(dealer);
  const order=this.order(this.button).filter(p=>p.inHand);
  for(let round=0;round<(this.variant==='draw'?5:2);round++)for(const p of order)p.cards.push(this.deck.pop());
  const small=seated.length===2?dealer:order[0],big=seated.length===2?order[0]:order[1];
  this.note('Hand '+this.hand+'. '+dealer.name+' has the dealer button.');
  this.note(small.name+' posts '+this.pay(small,Math.floor(this.bb/2))+'. '+big.name+' posts '+this.pay(big,this.bb)+'.');
  this.current=this.bb;this.lastRaise=this.bb;this.raises=0;this.pick(this.players.indexOf(big));
 }
 note(s){this.log.push(s)}
acts(p,they,you){return p.name+' '+(p.name==='You'?you:they)}
 unit(){return this.street>=2?this.bb*2:this.bb}
 limits(p){
  const call=Math.max(0,this.current-p.bet),max=p.bet+p.stack;
  const min=this.current===0?(this.variant==='fl'?this.unit():this.bb):this.current+(this.variant==='fl'?this.unit():this.lastRaise);
  const reopened=p.actedAt===null||this.current-p.actedAt>=this.lastRaise;
  const raise=max>this.current&&reopened&&this.eligible().some(q=>q!==p)&&(this.variant!=='fl'||this.raises<4);
  return {call,max,min,raise,target:Math.min(min,max)};
 }
 pick(from){
  const eligible=this.eligible();
  this.actor=this.order(from).find(p=>eligible.includes(p)&&(eligible.length>1?(p.actedAt===null||p.bet<this.current):p.bet<Math.max(0,...this.active().filter(q=>q!==p).map(q=>q.bet))));
  if(eligible.length===1&&this.actor)this.current=Math.max(0,...this.active().filter(q=>q!==this.actor).map(q=>q.bet));
 }
 act(action,amount){
  const p=this.actor;if(!p||this.done||this.street==='draw')return false;
  const l=this.limits(p);
  if(action==='fold'){p.fold=true;this.note(this.acts(p,'folds.','fold.'))}
  else if(action==='match'){const paid=this.pay(p,l.call);this.note(this.acts(p,paid?'calls '+paid+(p.stack?'':' and is all-in')+'.':'checks.',paid?'call '+paid+(p.stack?'':' and are all-in')+'.':'check.'))}
  else if(action==='raise'){
   if(!l.raise||!Number.isSafeInteger(amount)||amount>l.max||amount<=this.current||(amount<l.min&&amount!==l.max)||(this.variant==='fl'&&amount!==l.target))return false;
   const increase=amount-this.current;const opening=this.current===0;
   if(amount>=l.min){this.lastRaise=increase;this.raises++}
   this.pay(p,amount-p.bet);this.current=amount;this.note(this.acts(p,(opening?'bets ':'raises to ')+amount+(p.stack?'':' and is all-in')+'.',(opening?'bet ':'raise to ')+amount+(p.stack?'':' and are all-in')+'.'));
  } else return false;
  p.actedAt=this.current;p.actions++;if(action==='raise')p.raised++;
  if(!p.session)p.session=this.freshSession(p.stack+(p.total||0));
  if(this.street===0&&!p.session.vpipThis&&(action==='raise'||(action==='match'&&l.call>0))){p.session.vpip++;p.session.vpipThis=true}
  if(action==='fold')p.session.folds++;
  else if(action==='raise')p.session.raises++;
  else if(action==='match'&&l.call)p.session.calls++;
  else if(action==='match')p.session.checks++;
  if(p===this.players[0]){this.profile.actions++;if(action==='raise')this.profile.raises++;if(action==='fold')this.profile.folds=(this.profile.folds||0)+1}
  if(this.active().length===1)this.settle();
  else this.pick(this.players.indexOf(p));
  return true;
 }
 advance(){
  if(this.done||this.actor)return;
  if(this.variant==='draw'){
   if(this.street===0){this.street='draw';this.note('Draw round.');this.drawOrder=this.order(this.button).filter(p=>this.active().includes(p));this.actor=this.drawOrder.shift();return}
   if(this.street===2){this.settle();return}
   this.street=2;this.note('Final betting round.');
  }else{
   if(this.street===3){this.settle();return}
   this.street++;this.deck.pop();
   const dealt=this.deck.splice(- (this.street===1?3:1));this.board.push(...dealt);
   this.note(['','Flop','Turn','River'][this.street]+'. '+dealt.map(name).join(', ')+'.');
  }
  this.current=0;this.lastRaise=this.variant==='fl'?this.unit():this.bb;this.raises=0;
  for(const p of this.players){p.bet=0;p.actedAt=null}
  this.pick(this.button);
 }
 draw(indices){
  if(this.street!=='draw'||!this.actor||indices.some(i=>!Number.isInteger(i)||i<0||i>4)||new Set(indices).size!==indices.length)return false;
  const p=this.actor,discarded=indices.map(i=>p.cards[i]);
  for(const i of indices){if(!this.deck.length)this.deck=shuffle(this.muck.splice(0));p.cards[i]=this.deck.pop()}
  this.muck.push(...discarded);p.drew=indices.length;this.note(this.acts(p,indices.length?'draws '+indices.length+(indices.length===1?' card.':' cards.'):'stands pat.',indices.length?'draw '+indices.length+(indices.length===1?' card.':' cards.'):'stand pat.'));
  this.actor=this.drawOrder.shift();return true;
 }
 settle(){
  const active=this.active();this.done=true;this.actor=null;
  if(active.length===1){const winner=active[0];const refund=Math.max(0,winner.total-Math.max(0,...this.players.filter(p=>p!==winner).map(p=>p.total)));const pot=this.pot()-refund;winner.stack+=pot+refund;this.results.push(winner.name+' wins '+pot+'.'+(refund?' '+refund+' uncalled chips returned.':''))}
  else {
   this.shown=active.map(p=>({name:p.name,cards:[...p.cards],score:rank([...p.cards,...this.board])}));
   const score=new Map(active.map((p,i)=>[p,this.shown[i].score]));
   let previous=0;
   for(const amount of [...new Set(this.players.map(p=>p.total))].sort((a,b)=>a-b)){
    const paying=this.players.filter(p=>p.total>=amount);const pool=(amount-previous)*paying.length;previous=amount;if(!pool)continue;
    if(paying.length===1){paying[0].stack+=pool;this.results.push(pool+' uncalled chips returned to '+paying[0].name+'.');continue}
    const contenders=this.order(this.button).filter(p=>score.has(p)&&p.total>=amount);
    const best=Math.max(...contenders.map(p=>score.get(p)));const winners=contenders.filter(p=>score.get(p)===best);
    winners.forEach((p,i)=>{p.stack+=Math.floor(pool/winners.length)+(i<pool%winners.length?1:0)});
    this.results.push(winners.map(p=>p.name).join(' and ')+(winners.length>1?' split ':' wins ')+pool+' with '+categories[category(best)]+'.');
   }
  }
  this.recordSessionResults();
  this.results.forEach(s=>this.note(s));
 }
 recordSessionResults(){
  for(const p of this.players){
   if(!p.session)p.session=this.freshSession(p.stack);
   const wasIn=p.inHand||p.fold||(p.total||0)>0||(p.cards&&p.cards.length);
   if(!wasIn)continue;
   p.session.hands++;
   const before=p.session.stackBefore!=null?p.session.stackBefore:(p.stack+(p.total||0));
   const delta=p.stack-before;
   p.session.deltas.push(delta);
   if(p.session.deltas.length>12)p.session.deltas.shift();
   if(delta>0){p.session.won++;if(delta>p.session.biggestPot)p.session.biggestPot=delta}
  }
 }
}
function discards(cards,hard){
 const counts=cards.map(c=>cards.filter(d=>d%13===c%13).length);
 const kind=category(five(cards));if(kind>=4)return [];
 if(hard&&kind<=1){
  for(let suit=0;suit<4;suit++){const other=cards.map((c,i)=>Math.floor(c/13)!==suit?i:-1).filter(i=>i>=0);if(other.length===1)return other}
 }
 if(kind>=1)return counts.map((n,i)=>n===1?i:-1).filter(i=>i>=0);
 const keep=cards.map((c,i)=>i).sort((a,b)=>cards[b]%13-cards[a]%13).slice(0,2);
 return cards.map((_,i)=>i).filter(i=>!keep.includes(i));
}
function equity(t,p,samples){
 const available=Array.from({length:52},(_,i)=>i).filter(c=>!p.cards.includes(c)&&!t.board.includes(c));
 const opponents=t.active().filter(q=>q!==p);let wins=0;
 for(let i=0;i<samples;i++){
  const deck=available.slice();const needed=5-t.board.length+2*opponents.length;
  for(let j=0;j<needed;j++){const k=j+random(deck.length-j);[deck[j],deck[k]]=[deck[k],deck[j]]}
  const board=t.board.concat(deck.slice(0,5-t.board.length));let offset=5-t.board.length;const own=rank(p.cards.concat(board));let ties=1;
  for(const q of opponents){
   let a=deck[offset++],b=deck[offset++];
   if(q.raised>0&&t.level==='Hard'&&offset<deck.length&&Math.random()<.55){const alt=deck[offset+random(deck.length-offset)];if(alt%13>a%13){const index=deck.indexOf(alt);deck[index]=a;a=alt}}
   const other=rank([a,b,...board]);if(other>own){ties=0;break}if(other===own)ties++;
  }
  if(ties)wins+=1/ties;
 }
 return wins/samples;
}
function bot(t){
 const p=t.actor,l=t.limits(p),hard=t.level==='Hard',easy=t.level==='Easy';
 if(t.street==='draw'){t.draw(discards(p.cards,hard));return}
 const persona=(typeof Personalities!=='undefined'&&(p.persona||Personalities.byName(p.name)))||null;
 const adapt=persona&&typeof Personalities!=='undefined'?Personalities.adapt(persona,t.profile):{steal:0,caution:0};
 const samples=hard?80:easy?12:22;
 const strength=t.variant==='draw'?[.16,.43,.67,.79,.88,.94,.98,.99,1][category(five(p.cards))]**(1+.15*(t.active().length-2)):equity(t,p,samples);
 const odds=l.call/(Math.max(1,t.pot()+l.call));
 const aggression=persona?persona.agg:((styles.indexOf(p.style)>=0?[.05,.12,0,-.06,.16,-.025,-.10,0][styles.indexOf(p.style)]:0)||0);
 const tightness=persona?persona.tight:0;
 const bluff=(persona?persona.bluff:(hard?.075:easy?.12:.06))+(hard?.02:easy?.08:.04)+adapt.steal;
 const observed=hard&&t.profile.actions>=8?(t.profile.raises/t.profile.actions-.25)*.14:0;
 const noise=(Math.random()-.5)*(persona?persona.noise:(easy?.48:hard?.11:.32));
 const value=strength+noise+aggression*.35+observed-tightness*.2-adapt.caution;
 if(l.raise&&(value>(t.active().length>2?.5:.64)+l.call/Math.max(t.pot(),1)*.2||Math.random()<bluff&&l.call<t.bb*2)){
  const size=t.variant==='fl'?l.target:Math.min(l.max,Math.max(l.min,t.current+Math.round(t.pot()*(value>.74?.83:.43))));
  if(t.act('raise',size))return;
 }
 const foldNudge=(hard?.03:easy?-.06:.0)+tightness*.2+adapt.caution;
 t.act(l.call&&value<odds+foldNudge?'fold':'match');
}
return {Table,rank,category,categories,name,bot,five,discards,equity};
})();
if(typeof globalThis!=='undefined')globalThis.Poker=Poker;
if(typeof module!=='undefined')module.exports=Poker;
