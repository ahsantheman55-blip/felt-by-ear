'use strict';
const Personalities=(()=>{
const roster=[
 {id:'pro',name:'Ada',label:'a cold professional',tight:0.22,agg:0.04,bluff:0.03,noise:0.08,banter:'rare',color:'still',
  lines:['Ada nods once and waits.','Ada does not give anything away.'],
  colorLines:['Ada sits very still.','Ada stacks her chips in a neat column.']},
 {id:'showoff',name:'Miles',label:'a chatty show-off',tight:-0.04,agg:0.12,bluff:0.1,noise:0.18,banter:'often',color:'flashy',
  lines:['Miles laughs. I was hoping you would do that.','Miles says, I love a lively table.','Miles says, someone has to keep this interesting.'],
  colorLines:['Miles rattles a stack of chips, showing off.','Miles leans back in his chair.']},
 {id:'tight',name:'Nina',label:'tight and careful',tight:0.28,agg:-0.08,bluff:0.02,noise:0.1,banter:'rare',color:'careful',
  lines:['Nina stays quiet and checks her stack.','Nina takes her time.'],
  colorLines:['Nina counts her chips carefully.','Nina sits a little further back from the table.']},
 {id:'bluffer',name:'Theo',label:'a wild bluffer',tight:-0.16,agg:0.2,bluff:0.22,noise:0.2,banter:'sometimes',color:'wild',
  lines:['Theo chuckles. Anyone can have the goods.','Theo says, I did not come here to sit this out.'],
  colorLines:['Theo drums his fingers on the felt.','Theo shoves a stack forward, then pulls it back.']},
 {id:'beginner',name:'Owen',label:'a nervous beginner',tight:0.06,agg:-0.02,bluff:0.08,noise:0.42,banter:'sometimes',color:'nervous',
  lines:['Owen lets out a breath. This is a lot of chips.','Owen says, I am still getting used to this.'],
  colorLines:['Owen shuffles chips nervously.','Owen taps the table and then stops.']},
 {id:'tight2',name:'Iris',label:'tight and careful',tight:0.26,agg:-0.06,bluff:0.03,noise:0.11,banter:'rare',color:'careful',
  lines:['Iris stays quiet.','Iris folds her arms and waits.'],
  colorLines:['Iris lines her chips up neatly.']},
 {id:'showoff2',name:'Ravi',label:'a chatty show-off',tight:-0.02,agg:0.1,bluff:0.09,noise:0.2,banter:'often',color:'flashy',
  lines:['Ravi says, good cards or good stories, I brought both.','Ravi laughs under his breath.'],
  colorLines:['Ravi spins a chip across his knuckles.']},
 {id:'beginner2',name:'Lena',label:'a nervous beginner',tight:0.08,agg:0,bluff:0.07,noise:0.38,banter:'sometimes',color:'nervous',
  lines:['Lena whispers, okay, okay.','Lena says, I will try not to slow everyone down.'],
  colorLines:['Lena shuffles chips nervously.']}
];
function byName(name){return roster.find(p=>p.name===name)||roster[0]}
function forIndex(i){return roster[(i-1+roster.length)%roster.length]}
function assign(players){
 for(let i=1;i<players.length;i++){
  const persona=forIndex(i);
  players[i].name=persona.name;
  players[i].style=persona.label;
  players[i].persona=persona;
 }
}
function adapt(persona,profile){
 const p=profile||{actions:0,raises:0,folds:0};
 const n=Math.max(1,p.actions);
 const foldRate=p.folds?p.folds/n:0;
 const raiseRate=p.raises/n;
 let steal=0,caution=0;
 if(n>=6&&foldRate>0.45)steal=0.12;
 if(n>=6&&raiseRate>0.35)caution=0.1;
 return {steal,caution,foldRate,raiseRate};
}
function maybeBanter(players,profile,hand,rng){
 const roll=rng||Math.random;
 if(hand%3!==0)return null;
 const p=profile||{};
 const foldingALot=(p.actions||0)>=6&&(p.folds||0)/(p.actions||1)>0.4;
 if(!foldingALot&&roll()>0.35)return null;
 const talkers=players.filter(q=>q.persona&&q.inHand&&!q.human);
 if(!talkers.length)return null;
 const prefer=talkers.filter(q=>q.persona.banter==='often');
 const pool=foldingALot&&prefer.length?prefer.concat(talkers):talkers;
 const who=pool[Math.floor(roll()*pool.length)];
 const lines=who.persona.lines||[];
 if(!lines.length)return null;
 return lines[Math.floor(roll()*lines.length)];
}
function maybeColor(players,rng){
 const roll=rng||Math.random;
 if(roll()>0.4)return null;
 const live=players.filter(q=>q.persona&&q.inHand&&!q.fold&&!q.human&&(q.persona.colorLines||[]).length);
 if(!live.length)return null;
 const who=live[Math.floor(roll()*live.length)];
 const lines=who.persona.colorLines;
 return lines[Math.floor(roll()*lines.length)];
}
return {roster,byName,forIndex,assign,adapt,maybeBanter,maybeColor};
})();
if(typeof globalThis!=='undefined')globalThis.Personalities=Personalities;
if(typeof module!=='undefined')module.exports=Personalities;
