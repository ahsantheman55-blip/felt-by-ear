'use strict';
const Voice=(()=>{
const numberWords=['zero','one','two','three','four','five','six','seven','eight','nine','ten','eleven','twelve','thirteen','fourteen','fifteen','sixteen','seventeen','eighteen','nineteen'];
const tens=['twenty','thirty','forty','fifty','sixty','seventy','eighty','ninety'];

function normalize(command){
 let words=String(command||'')
  .toLowerCase()
  .replace(/[\u00a0\u1680\u2000-\u200b\u202f\u205f\u3000\ufeff]/g,' ')
  .replace(/['’`]/g,'')
  .replace(/[^a-z0-9]+/g,' ')
  .replace(/ +/g,' ')
  .trim();
 words=words.replace(/^poker /,'');
 words=words.replace(/^(please |kindly )+/,'');
 words=words.replace(/ (please|now|thanks|thank you)$/,'');
 return words.trim();
}

function spokenAmount(phrase){
 if(phrase==null)return NaN;
 let text=String(phrase).toLowerCase().replace(/,/g,'').replace(/[^a-z0-9 ]/g,'').replace(/ +/g,' ').trim();
 if(!text)return NaN;
 if(/^\d+$/.test(text))return Number(text);
 let total=0, group=0;
 for(const raw of text.split(' ')){
  let word=raw;
  if(/^\d+k$/.test(word)){
   group+=Number(word.slice(0,-1))*1000;
   continue;
  }
  if(word==='a'||word==='an'){
   if(group===0)group=1;
   continue;
  }
  if(word==='k'){
   if(group<=0)return NaN;
   total+=group*1000;group=0;
   continue;
  }
  const unit=numberWords.indexOf(word), ten=tens.indexOf(word);
  if(unit>=0)group+=unit;
  else if(ten>=0)group+=10*(ten+2);
  else if(/^\d+$/.test(word))group+=Number(word);
  else if(word==='hundred'){
   if(group===0)group=1;
   group*=100;
  }else if(word==='thousand'||word==='million'){
   if(group===0)group=1;
   total+=group*(word==='thousand'?1000:1000000);group=0;
  }else if(word!=='and')return NaN;
 }
 return total+group;
}

// "pass" is intentionally omitted: this app uses pass-and-play on one phone.
// Whole-word hits only, so "fourteen", "holdem" and "microphone" do not match.
const foldWords=new Set([
 'fold','folding','folded','folds','folder',
 'fool','fools','fooled','foolish',
 'foal','foals','foaled',
 'food','foods',
 'full',
 'fault',
 'fall','falls',
 'foul','fowl',
 'phone',
 'hold',
 'four',
 'fould'
]);
const foldPhrases=new Set([
 'surrender','i surrender','surrender my hand','surrendered','surrendering','surrenders',
 'throw away','throw it away','throw my hand away','throw away my hand',
 'drop out','i drop out',
 'muck','muck it','muck my hand','i muck','muck them',
 'give up','i give up',
 'im out','i am out','i m out','im out of this','out of this',
 'lay down','lay it down',
 'throw in','throw it in'
]);
const foldPhrasePattern=/(?:^| )(?:surrender(?:ed|ing|s| my hand)?|throw(?: it| my hand)? away|throw away my hand|drop out|give up|muck(?: it| my hand| them)?|lay(?: it)? down|throw(?: it)? in|im out(?: of this)?|i am out|i m out|out of this)(?: |$)/;

function fourClashes(tokens){
 const units=new Set(['hundred','thousand','million','k','chips','chip']);
 const i=tokens.indexOf('four');
 if(i>=0&&tokens[i+1]&&units.has(tokens[i+1]))return true;
 if(tokens.some(w=>['discard','keep','card','raise','bet'].includes(w)))return true;
 return false;
}
function holdClashes(tokens,words){
 if(tokens.includes('holdem')||/\bhold em\b/.test(words))return true;
 if(tokens.includes('hold')&&tokens.includes('on'))return true;
 return false;
}
function phoneClashes(tokens){
 return tokens.includes('pass')&&tokens.includes('phone');
}
function isFoldCommand(words){
 if(!words)return false;
 if(foldPhrases.has(words)||foldPhrasePattern.test(' '+words+' '))return true;
 const tokens=words.split(' ').filter(Boolean);
 const hits=tokens.filter(w=>foldWords.has(w));
 if(!hits.length)return false;
 if(hits.every(h=>h==='four')&&fourClashes(tokens))return false;
 if(hits.every(h=>h==='hold')&&holdClashes(tokens,words))return false;
 if(hits.every(h=>h==='phone')&&phoneClashes(tokens))return false;
 return true;
}

const checkPhrases=new Set([
 'check','i check','ill check','i will check','checks','checked','checking',
 'chick','czech','cheque','chess','chest','chek','chk','chack',
 'knock','i knock','knock knock','pass'
]);
const callPhrases=new Set([
 'call','i call','ill call','i will call','calls','called','calling',
 'coal','cole','cool','carl','karl','caul','col','cull','kohl','kall','caal',
 'match','i match','same','the same','same bet'
]);
const allInPhrases=new Set([
 'all in','go all in','going all in','im all in','i am all in','i all in',
 'allinn','all inn','allin','allan','allen','all end','awl in','ol in',
 'go allinn','go all inn','shove','i shove','shove all in','go shove',
 'everything','bet everything','shove everything','put everything in'
]);
const halfPotPhrases=new Set(['half pot','bet half pot','raise half pot','half the pot','bet half the pot']);
const potPhrases=new Set(['pot raise','bet pot','raise pot','bet the pot','raise the pot']);
const bareRaise=new Set(['raise','bet','i raise','i bet','ill raise','ill bet']);

const queries={
 pot:'pot','read pot':'pot','how much is in the pot':'pot','speak pot':'pot','say pot':'pot','announce pot':'pot',
 button:'button','dealer button':'button','who is the dealer':'button',
 hand:'hand','hand information':'hand','my cards':'hand','read my cards':'hand','speak hand':'hand','speak my cards':'hand','my hand':'hand','read hand':'hand','say my cards':'hand',
 opponents:'opponents','read opponents':'opponents',
 'shown hands':'shown','show hands':'shown','shown':'shown'
};
const variants={'texas holdem':'nl','no limit holdem':'nl','fixed limit holdem':'fl','five card draw':'draw'};
const formats={'tournament mode':'sng','standard table':'standard','sit and go':'sng','sit n go':'sng','single table':'sng','single table tournament':'sng','multi table':'mtt','multi table event':'mtt','multi table tournament':'mtt'};

function levenshtein(a,b){
 a=String(a||'');b=String(b||'');
 if(a===b)return 0;
 const rows=a.length,cols=b.length;
 const m=Array.from({length:rows+1},(_,i)=>[i].concat(Array(cols).fill(0)));
 for(let j=0;j<=cols;j++)m[0][j]=j;
 for(let i=1;i<=rows;i++){
  for(let j=1;j<=cols;j++){
   m[i][j]=Math.min(m[i-1][j]+1,m[i][j-1]+1,m[i-1][j-1]+(a[i-1]===b[j-1]?0:1));
  }
 }
 return m[rows][cols];
}

const foldCodes=new Set(['99','9 9','nine nine','ninety nine','niner niner','ninety niner','nine niner','nineteen nine']);
const matchCodes=new Set(['11','1 1','one one','eleven','one 1','1 one']);
const raiseCodes=new Set(['55','5 5','five five','fifty five']);
const oneFoldCodes=new Set(['one','won','wan','wann','1','juan']);
const foldSounds=['fold','folded','folding','folds','fool','fooled','fools','foolish','food','foods','full','foal','foe','fall','falls','folk','folks','phone','old','hold','foul','fowl','fault','fould','foald','fuld','unfold','surrender','muck'];

function parseEmergency(words){
 if(!words)return null;
 if(foldCodes.has(words))return {type:'fold',code:'99'};
 if(matchCodes.has(words))return {type:'check-or-call',code:'11'};
 if(raiseCodes.has(words))return {type:'raise-min',code:'55'};
 if(oneFoldCodes.has(words))return {type:'fold',code:'one'};
 return null;
}

const dealerFold=new Set(['fold','fool','full','foal','food','fall','folk','foe','old','hold','out','foul','fowl','fault','folded','folding','folds','foods','foals','fooled','foolish','fould','fuld','surrender','muck','one','won','wan']);
const dealerCall=new Set(['call','coal','cole','called','karl','carl']);
const dealerCheck=new Set(['check','chick','czech','cheque','checks']);
const dealerRaise=new Set(['raise','raze','rays','bet']);
function dealerCommand(rest){
 const words=normalize(rest);
 if(!words)return {type:'unsure'};
 if(words==='button'||words==='dealer button')return {type:'info',kind:'button'};
 if(words==='help'||words==='emergency')return {type:'dealer-help'};
 if(['advice','help me','tips','tip'].includes(words))return {type:'advice-menu'};
 if(['odds','chances','numbers','the odds','the chances','the numbers'].includes(words))return {type:'odds'};
 if(['outs','my outs'].includes(words))return {type:'outs'};
 if(['pot odds','the pot odds'].includes(words))return {type:'pot-odds'};
 if(['maths','math','mathematics','the maths'].includes(words))return {type:'maths'};
 if(['stats','my stats','session','session stats'].includes(words))return {type:'stats'};
 if(['undo','oops','wrong','take back','i take back'].includes(words))return {type:'undo'};
 if(['money','chips','the money','the chips','contributions'].includes(words))return {type:'advice-pot'};
 if(['players','people','opponents','the players','the people','the opponents'].includes(words))return {type:'advice-players'};
 if(['decision','the decision','what should i do'].includes(words))return {type:'advice-decision'};
 if(['hand','my hand','cards','my cards'].includes(words))return {type:'info',kind:'hand'};
 if(words==='flop')return {type:'info',kind:'flop'};
 if(words==='turn')return {type:'info',kind:'turn'};
 if(words==='river')return {type:'info',kind:'river'};
 if(words==='board'||words==='community'||words==='community cards')return {type:'info',kind:'board'};
 if(words==='cost'||words==='pot'||words==='to call'||words==='the pot')return {type:'info',kind:'cost'};
 if(words==='table'||words==='seats'||words==='stacks')return {type:'info',kind:'table'};
 if(words==='seen'||words==='seen cards'||words==='dead cards')return {type:'info',kind:'seen'};
 if(words==='card one'||words==='card 1')return {type:'info',kind:'card',index:0};
 if(words==='card two'||words==='card 2')return {type:'info',kind:'card',index:1};
 const code=parseEmergency(words);
 if(code)return code;
 if(dealerFold.has(words))return {type:'fold',dealer:true};
 if(dealerCall.has(words))return {type:'call',dealer:true};
 if(dealerCheck.has(words))return {type:'check',dealer:true};
 if(dealerRaise.has(words))return {type:'raise-min',dealer:true};
 const targets=[];
 for(const [set,type] of [[dealerFold,'fold'],[dealerCall,'call'],[dealerCheck,'check'],[dealerRaise,'raise-min']]){
  for(const word of set)targets.push({word,type});
 }
 let best=null,bestD=99,conflict=false;
 for(const target of targets){
  const maxAllow=target.word.length<=3?1:2;
  const d=levenshtein(words,target.word);
  if(d>maxAllow)continue;
  if(d<bestD){best=target;bestD=d;conflict=false;}
  else if(d===bestD&&best&&best.type!==target.type)conflict=true;
 }
 if(best&&!conflict)return {type:best.type,dealer:true};
 return {type:'unsure'};
}

function actionCommand(action){
 if(action==='fold')return {type:'fold',learned:true};
 if(action==='call')return {type:'call',learned:true};
 if(action==='check')return {type:'check',learned:true};
 if(action==='raise')return {type:'raise-min',learned:true};
 return null;
}
function aliasCommand(words,aliases){
 if(!words||!aliases)return null;
 for(const action of ['fold','call','check','raise']){
  for(const raw of aliases[action]||[]){
   const phrase=normalize(raw);
   if(!phrase)continue;
   if(words===phrase)return actionCommand(action);
   if((' '+words+' ').includes(' '+phrase+' '))return actionCommand(action);
  }
 }
 return null;
}

function unsureMessage(state){
 if(!state||!state.canAct)return 'It is not your turn.';
 if(state.call)return 'Not sure. Say ninety-nine to fold, or eleven to call.';
 return 'Not sure. Say ninety-nine to fold, or eleven to check.';
}

const learnBlocked=new Set(['raise','bet','call','check','fold','card','dealer','poker','chips','to','and','the','a','an','my','please','k','thousand','hundred','million','button','pot','stack','board','help','version',...numberWords,...tens]);
function canLearnPhrase(phrase){
 const words=normalize(phrase);
 if(!words||words.length<2||words.length>40)return false;
 if(parseEmergency(words)||foldCodes.has(words)||matchCodes.has(words)||raiseCodes.has(words))return false;
 if(learnBlocked.has(words))return false;
 const tokens=words.split(' ');
 if(tokens.length===1&&learnBlocked.has(tokens[0]))return false;
 const existing=parseCommand(words);
 if(existing&&['fold','check','call','raise','raise-min','check-or-call','shortcut'].includes(existing.type))return false;
 return true;
}

function isRaiseSubstitute(words){
 if(!words)return false;
 if(words==='up'||words==='bump'||words==='more')return true;
 return /^(?:(?:i |ill )?(?:raise|bet|bump)(?: (?:it|the bet)?)? (?:up|more)|up the bet|bump it(?: up)?|bump up|raise up|bet up|more chips)$/.test(words);
}
function stripInfoPrefix(words){
 if(!words)return {prefix:'',rest:words};
 if(words==='dealer'||words==='croupier')return {prefix:words,rest:''};
 if(words.startsWith('dealer '))return {prefix:'dealer',rest:words.slice(7)};
 if(words.startsWith('croupier '))return {prefix:'croupier',rest:words.slice(9)};
 if(words==='table')return {prefix:'table',rest:''};
 if(words.startsWith('table ')){
  const rest=words.slice(6);
  if(rest==='status')return {prefix:'',rest:words};
  return {prefix:'table',rest};
 }
 return {prefix:'',rest:words};
}
const MENU_DONE=new Set(['done','finished','close','thats all','that is all','stop advice']);
const MENU_BACK=new Set(['back','previous','up a level','go back','go up']);
const MENU_POT=new Set(['pot','money','chips','the pot','the money','the chips']);
const MENU_PLAYERS=new Set(['players','people','opponents','the players','the people','the opponents']);
const MENU_ODDS=new Set(['odds','chances','numbers','the odds','the chances','the numbers']);
const MENU_DECISION=new Set(['decision','the decision','what should i do','suggest','suggestion']);
function parseMenuChoice(words){
 words=normalize(words);
 if(!words)return null;
 if(MENU_DONE.has(words))return 'done';
 if(MENU_BACK.has(words))return 'back';
 if(MENU_POT.has(words))return 'pot';
 if(MENU_PLAYERS.has(words))return 'players';
 if(MENU_ODDS.has(words))return 'odds';
 if(MENU_DECISION.has(words))return 'decision';
 return null;
}

function parseCommand(words,aliases){

 if(!words)return null;
 if(words==='forget words'||words==='forget aliases'||words==='clear words'||words==='forget learned words')return {type:'forget-words'};
 if(['stop listening','turn off microphone','stop voice','turn off voice'].includes(words))return {type:'stop-listening'};
 if(['voice help','commands','what can i say','help','what can i say now','list commands'].includes(words))return {type:'help'};
 if(words==='version'||words==='what version'||words==='which version')return {type:'version'};
 if(words==='echo commands'||words==='start echoing'||words==='tell me what you heard')return {type:'echo-on'};
 if(words==='stop echoing'||words==='dont echo'||words==='do not echo')return {type:'echo-off'};
 if(words==='practice commands'||words==='start practice')return {type:'practice-on'};
 if(words==='end practice'||words==='stop practice')return {type:'practice-off'};
 if(words==='repeat'||words==='repeat last update'||words==='repeat that'||words==='say again')return {type:'repeat'};
 if(Object.hasOwn(variants,words))return {type:'variant',value:variants[words]};
 if(Object.hasOwn(formats,words))return {type:'format',value:formats[words]};
 if(words==='take a seat'||words==='start game')return {type:'take-seat'};
 if(words==='start tournament')return {type:'start-tournament'};
 if(Object.hasOwn(queries,words))return {type:'info',kind:queries[words]};
 if(words==='board'||words==='read board'||words==='speak board')return {type:'board'};
 if(words==='stack'||words==='my chips'||words==='my stack'||words==='speak stack'||words==='read stack'||words==='how many chips')return {type:'stack'};
 if(words==='last result'||words==='who won')return {type:'last-result'};
 if(words==='table status'||words==='status')return {type:'table-status'};
 if(words==='what can i do'||words==='legal actions')return {type:'legal-actions'};
 if(words==='lost'||words==='poker advice'||words==='advice'||words==='help me'||words==='tips'||words==='tip')return {type:'advice-menu'};
 if(words==='next hand'||words==='deal next hand')return {type:'next-hand'};
 if(words==='next round'||words==='start next round')return {type:'next-round'};
 if(words==='pause'||words==='pause dealing'||words==='pause automatic dealing')return {type:'pause-dealing'};
 if(words==='resume'||words==='resume dealing'||words==='resume automatic dealing')return {type:'resume-dealing'};
 if(words==='slower'||words==='slow down'||words==='pace slow')return {type:'pace',value:'slower'};
 if(words==='faster'||words==='speed up'||words==='pace quick'||words==='pace fast')return {type:'pace',value:'faster'};
 if(words==='pace normal'||words==='normal speed')return {type:'pace',value:'normal'};
 if(words==='banter on')return {type:'banter',value:'on'};
 if(words==='banter off')return {type:'banter',value:'off'};
 if(words==='atmosphere on')return {type:'atmosphere',value:'on'};
 if(words==='atmosphere off')return {type:'atmosphere',value:'off'};
 if(words==='crowd quiet'||words==='crowd quieter')return {type:'crowd',value:'quieter'};
 if(words==='crowd loud'||words==='crowd louder')return {type:'crowd',value:'louder'};
 if(words==='crowd off'||words==='crowd silent')return {type:'crowd',value:'off'};
 if(words==='commentary on'||words==='commentator on')return {type:'commentary',value:'on'};
 if(words==='commentary off'||words==='commentator off')return {type:'commentary',value:'off'};
 if(words==='coach on')return {type:'coach',value:'on'};
 if(words==='coach off')return {type:'coach',value:'off'};
 if(words==='save and quit'||words==='save and leave'||words==='save game')return {type:'save-quit'};
 if(words==='resume game'||words==='resume saved game'||words==='continue saved game')return {type:'resume-save'};
 if(words==='records'||words==='trophies'||words==='my records')return {type:'records'};
 if(words==='start sit and go'||words==='sit and go')return {type:'start-sng'};
 if(words==='start multi table'||words==='multi table event')return {type:'start-mtt'};
 if(words==='leave table')return {type:'leave'};
 if(words==='confirm leave')return {type:'confirm-leave'};
 if(['odds','chances','numbers'].includes(words))return {type:'odds'};
 if(['outs','my outs'].includes(words))return {type:'outs'};
 if(words==='pot odds')return {type:'pot-odds'};
 if(['maths','math','mathematics'].includes(words))return {type:'maths'};
 if(['stats','my stats','session stats'].includes(words))return {type:'stats'};
 if(['undo','oops','wrong','take back','i take back'].includes(words))return {type:'undo'};
 if(words==='table')return {type:'info',kind:'table'};
 const prefixed=stripInfoPrefix(words);
 if(prefixed.prefix){
  if(!prefixed.rest)return prefixed.prefix==='table'?{type:'info',kind:'table'}:{type:'unsure'};
  return dealerCommand(prefixed.rest);
 }
 const code=parseEmergency(words);
 if(code)return code;
 const learned=aliasCommand(words,aliases);
 if(learned)return learned;
 if(words==='dealer')return {type:'unsure'};
 if(words.startsWith('dealer '))return dealerCommand(words.slice(7));
 if(checkPhrases.has(words))return {type:'check'};
 if(callPhrases.has(words))return {type:'call'};
 if(allInPhrases.has(words))return {type:'shortcut',id:'all'};
 if(halfPotPhrases.has(words))return {type:'shortcut',id:'half'};
 if(potPhrases.has(words))return {type:'shortcut',id:'pot'};
 if(bareRaise.has(words))return {type:'shortcut',id:'limit'};
 if(isRaiseSubstitute(words))return {type:'raise-min'};
 const amount=words.match(/^(?:(?:i |ill |i will )?(?:raise(?: (?:it )?to)?|bet(?: of)?|make it) )(.+?)(?: chips)?$/);
 if(amount){
  const value=spokenAmount(amount[1]);
  if(Number.isSafeInteger(value)&&value>0)return {type:'raise',amount:value};
 }
 if(words==='draw'||words==='draw cards')return {type:'draw'};
 if(words==='stand pat'||words==='keep all cards')return {type:'stand-pat'};
 if(words==='clear discards')return {type:'clear-discards'};
 const card=words.match(/^(discard|keep)(?: card)? (one|two|three|four|five|[1-5])$/);
 if(card){
  const i=(Number(card[2])||numberWords.indexOf(card[2]))-1;
  return {type:'discard-card',index:i,discard:card[1]==='discard'};
 }
 // Fold is last so "raise to four" and "discard card four" keep their own meanings,
 // and "texas holdem" is already handled as a variant.
 if(isFoldCommand(words))return {type:'fold'};
 return null;
}

function isExplicitFold(words){
 if(!words)return false;
 if(foldPhrases.has(words)||foldPhrasePattern.test(' '+words+' '))return true;
 return /\b(fold|folding|folded|folds|fool|fools|fooled|foolish|foal|food|surrender|surrendered|surrendering|muck)\b/.test(words);
}
function isShortCommandPhrase(words){
 if(!words)return false;
 const tokens=words.split(' ').filter(Boolean);
 if(tokens.length>6)return false;
 if(parseEmergency(words)||oneFoldCodes.has(words)||isExplicitFold(words))return true;
 if(words.startsWith('dealer ')||words.startsWith('croupier ')||(words.startsWith('table ')&&words!=='table status'))return true;
 if(isFoldCommand(words)||checkPhrases.has(words)||callPhrases.has(words)||allInPhrases.has(words)||bareRaise.has(words)||isRaiseSubstitute(words))return true;
 if(['undo','oops','wrong','take back','advice','help me','tips','odds','outs','maths','stats','pot odds','chances','numbers'].includes(words))return true;
 return false;
}
function isProtectedAction(words){return isShortCommandPhrase(words)}
function isLikelyEcho(transcript,announcement){
 const n=normalize(transcript),a=normalize(announcement||'');
 if(!n||!a)return false;
 if(isShortCommandPhrase(n))return false;
 const nw=n.split(' ').filter(Boolean),aw=new Set(a.split(' ').filter(Boolean));
 const novel=nw.filter(w=>!aw.has(w));
 if(novel.length)return false;
 if(n.length<12)return false;
 if(a.includes(n))return true;
 if(nw.length>=6&&nw.filter(w=>aw.has(w)).length/nw.length>=0.8)return true;
 return false;
}
const foldFuzzyTargets=['fold','fool','food','full','foal','foe','fall','folk','folded','folding','fooled','folds','fools','foods','surrender','muck'];
function foldLikeness(words){
 if(!words)return 0;
 const tokens=words.split(' ').filter(Boolean);
 if(tokens.length>6)return 0;
 if(isFoldCommand(words)||isExplicitFold(words)||(parseEmergency(words)||{}).type==='fold'||oneFoldCodes.has(words))return 1;
 if(tokens.some(w=>['raise','call','check','bet','all','seat','discard','keep','hundred','thousand','million'].includes(w)))return 0;
 let best=0;
 for(const token of tokens){
  if(foldSounds.includes(token))return 1;
  for(const sound of foldFuzzyTargets){
   if(token===sound)return 1;
   if(token[0]!==sound[0])continue;
   const d=levenshtein(token,sound);
   const allow=sound.length<=3?1:2;
   if(d<=allow&&Math.abs(token.length-sound.length)<=2){
    const score=1-d/Math.max(sound.length,token.length);
    if(score>best)best=score;
   }
  }
 }
 return best;
}
function isConfidentNonFold(cmd){
 if(!cmd)return false;
 return ['call','check','check-or-call','raise','raise-min','shortcut','take-seat','start-tournament','start-sng','start-mtt','variant','format','help','version','info','board','stack','repeat','leave','confirm-leave','practice-on','practice-off','echo-on','echo-off','forget-words','next-hand','next-round','pause-dealing','resume-dealing','legal-actions','advice','advice-menu','advice-pot','advice-players','advice-decision','last-result','table-status','draw','stand-pat','clear-discards','discard-card','stop-listening','pace','banter','atmosphere','crowd','commentary','coach','save-quit','resume-save','records','dealer-help','odds','outs','pot-odds','maths','stats','undo'].includes(cmd.type);
}
function choose(transcripts,isLegal,announcement,aliases){
 const items=[];
 let bestFold=null,bestScore=0;
 for(const transcript of transcripts){
  const words=normalize(transcript);
  if(!words)continue;
  const cmd=parseCommand(words,aliases);
  const echo=isLikelyEcho(transcript,announcement);
  const score=foldLikeness(words);
  if(score>bestScore){bestScore=score;bestFold={transcript,words}}
  if(echo&&!cmd?.learned&&!isProtectedAction(words))continue;
  if(!cmd)continue;
  items.push({
   transcript,words,cmd,
   legal:isLegal?!!isLegal(cmd):true,
   echo,
   explicitFold:cmd.type==='fold'&&(isExplicitFold(words)||!!parseEmergency(words)||words.startsWith('dealer ')||!!cmd.code||!!cmd.learned)
  });
 }
 const picked=items.find(item=>item.legal&&item.explicitFold)
  ||items.find(item=>item.legal&&isConfidentNonFold(item.cmd)&&!item.echo)
  ||items.find(item=>item.legal&&!item.echo)
  ||items.find(item=>item.legal)
  ||items.find(item=>item.explicitFold)
  ||items[0]
  ||null;
 if(picked&&(picked.cmd.type==='fold'||isConfidentNonFold(picked.cmd)))return picked;
 const foldLegal=!isLegal||!!isLegal({type:'fold'});
 if(foldLegal&&bestScore>=0.5){
  return {transcript:bestFold.transcript,words:bestFold.words,cmd:{type:'fold',fuzzy:true},legal:true,echo:false,explicitFold:bestScore>=0.8};
 }
 return picked||null;
}

function describe(cmd){
 if(!cmd)return 'no command';
 switch(cmd.type){
  case 'stop-listening':return 'stop listening';
  case 'help':return 'voice help';
  case 'version':return 'the version number';
  case 'echo-on':return 'turn on heard confirmations';
  case 'echo-off':return 'turn off heard confirmations';
  case 'practice-on':return 'start practice';
  case 'practice-off':return 'end practice';
  case 'repeat':return 'repeat last update';
  case 'variant':return 'choose a poker variant';
  case 'format':return 'choose a table format';
  case 'take-seat':return 'take a seat';
  case 'start-tournament':return 'start a tournament';
  case 'info':return cmd.kind==='hand'?'read your cards':cmd.kind==='pot'?'read the pot':cmd.kind==='button'?'read the dealer button':cmd.kind==='shown'?'read shown hands':'read opponents';
  case 'board':return 'read the board';
  case 'stack':return 'read your stack';
  case 'last-result':return 'read the last result';
  case 'table-status':return 'table status';
  case 'legal-actions':return 'list legal actions';
  case 'advice':return 'strategy help';
  case 'advice-menu':return 'the advice menu';
  case 'advice-pot':return 'pot contributions';
  case 'advice-players':return 'how players have been playing';
  case 'advice-decision':return 'a decision suggestion';
  case 'odds':return 'your equity odds';
  case 'outs':return 'your outs';
  case 'pot-odds':return 'pot odds';
  case 'maths':return 'a step-by-step odds explanation';
  case 'stats':return 'your session stats';
  case 'undo':return 'undo your last action';
  case 'next-hand':return 'deal the next hand';
  case 'next-round':return 'start the next round';
  case 'pause-dealing':return 'pause automatic dealing';
  case 'resume-dealing':return 'resume automatic dealing';
  case 'leave':return 'leave the table';
  case 'confirm-leave':return 'confirm leaving the table';
  case 'fold':return 'fold';
  case 'check':return 'check';
  case 'call':return 'call';
  case 'check-or-call':return 'check or call';
  case 'raise-min':return 'a minimum raise';
  case 'forget-words':return 'forget learned words';
  case 'unsure':return 'an unclear command';
  case 'shortcut':return ({all:'all in',half:'a half-pot raise',pot:'a pot raise',limit:'raise or bet'}[cmd.id]||'a bet');
  case 'raise':return 'raise to '+cmd.amount;
  case 'draw':return 'draw cards';
  case 'stand-pat':return 'stand pat';
  case 'clear-discards':return 'clear discards';
  case 'discard-card':return (cmd.discard?'discard':'keep')+' card '+(cmd.index+1);
  case 'pace':return 'change the pace';
  case 'banter':return 'banter '+(cmd.value||'');
  case 'atmosphere':return 'atmosphere '+(cmd.value||'');
  case 'crowd':return 'crowd '+(cmd.value||'');
  case 'commentary':return 'commentary '+(cmd.value||'');
  case 'coach':return 'coach '+(cmd.value||'');
  case 'save-quit':return 'save and quit';
  case 'resume-save':return 'resume a saved game';
  case 'records':return 'records and trophies';
  case 'dealer-help':return 'an emergency hand reading';
  case 'start-sng':return 'start a sit-and-go';
  case 'start-mtt':return 'start a multi-table event';
  default:return cmd.type;
 }

}

function helpText(){
 return 'Felt by Ear, version 7. Actions, with no prefix: fold, one, surrender, muck, I am out, or ninety-nine to fold; check, knock, pass, call, match, same, or eleven to check if it is free and call otherwise; raise, bump, up, more, raise to an amount, or fifty-five for a minimum raise; and all in, shove, or everything. Information uses dealer first, or croupier or table: dealer hand for your two cards and your best made hand; dealer flop, dealer turn, dealer river, or dealer board; dealer cost for the amount to call and the pot; dealer table for who is in, stacks, the button, whose turn it is and the current bet, and table by itself also reads the table; dealer seen for important visible cards, such as both aces being gone; dealer card one or dealer card two for a single hole card; dealer odds or chances or numbers for your equity against the players still in; dealer outs for the count and the cards that help you; dealer pot odds for the percent you need versus your equity, and whether that is good or poor value; dealer maths for a slow step-by-step explanation; dealer stats for your session hands played, pots won, biggest pot and chip trend; and dealer help for an emergency read, naming your best hand and calling it strong, middling, or weak. Say dealer advice, help me, or tips for a spoken menu: Advice on what? Pot, players, odds or decision. Pot, or money or chips, is the total, each player\u2019s contribution this hand, and each stack remaining. Players, or people or opponents, is how each opponent has been playing tonight. Odds is your equity, outs and pot odds. Decision is a short suggestion with a reason. Say back, previous, or up a level to go up, and done to leave the menu. An unrecognised answer stays on the same question with a soft tone, and the menu closes quietly after about 20 seconds. Say undo, oops, wrong, or dealer undo within a few seconds of your action, and only before anyone else acts, to take back a mis-heard move; after that it is locked and the game says too late. You can set that window between 2 and 5 seconds. Say coach on for warnings on the turn and river when you are one card from a flush or straight, and when a draw misses. Controls: pause, resume, slower, faster, banter on or off, commentary on or off, crowd quiet or crowd loud, save and quit, and records. Hands, from weakest to strongest: high card, one pair, two pair, three of a kind, straight, flush, full house, four of a kind, straight flush. If a word is missed, tap the button you wanted and I will learn it. Say forget words to clear learned words. The game stays quiet until it accepts a command, except for a short soft tone when a command is not understood.';
}

return {normalize,spokenAmount,parseCommand,choose,describe,helpText,isFoldCommand,isExplicitFold,isLikelyEcho,isProtectedAction,isShortCommandPhrase,foldLikeness,parseEmergency,dealerCommand,levenshtein,aliasCommand,unsureMessage,canLearnPhrase,foldCodes,matchCodes,raiseCodes,oneFoldCodes,foldSounds,numberWords,tens,foldWords,foldPhrases,checkPhrases,callPhrases,allInPhrases,isRaiseSubstitute,stripInfoPrefix,parseMenuChoice};
})();
if(typeof globalThis!=='undefined')globalThis.Voice=Voice;
if(typeof module!=='undefined')module.exports=Voice;
