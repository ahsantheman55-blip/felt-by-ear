const fs = require('fs');
const path = require('path');
const vm = require('vm');

const dir = path.join(__dirname, '..', 'android', 'app', 'src', 'main', 'assets', 'js');
const store = {};
const context = {
  console,
  Math,
  Date,
  JSON,
  Array,
  Object,
  Map,
  Set,
  Number,
  String,
  Error,
  parseInt,
  parseFloat,
  isNaN,
  Infinity,
  undefined,
  module: { exports: {} },
  globalThis: {},
  localStorage: {
    getItem: k => Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null,
    setItem: (k, v) => { store[k] = String(v); },
    removeItem: k => { delete store[k]; },
    _dump: () => JSON.stringify(store),
    _load: raw => { Object.assign(store, JSON.parse(raw || '{}')); }
  }
};
context.globalThis = context;
context.window = context;
vm.createContext(context);

for (const file of ['poker.js', 'eval.js', 'odds.js', 'personalities.js', 'commentary.js', 'tournament.js', 'voice.js', 'android_ext.js', 'android_controller.js']) {
  vm.runInContext(fs.readFileSync(path.join(dir, file), 'utf8'), context, { filename: file });
}

function cmd(op) {
  return JSON.parse(context.FeltAndroid.command(JSON.stringify(op)));
}

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

const boot = cmd({ op: 'boot' });
assert(/version 7/i.test(boot.speech), 'boot mentions version 7');

assert(context.Voice.parseCommand('fold').type === 'fold', 'fold');
assert(context.Voice.parseCommand('one').type === 'fold', 'one folds');
assert(context.Voice.parseCommand('ninety nine').type === 'fold', 'ninety-nine folds');
assert(context.Voice.parseCommand('surrender').type === 'fold', 'surrender');
assert(context.Voice.parseCommand('muck').type === 'fold', 'muck');
assert(context.Voice.parseCommand('im out').type === 'fold', "I'm out");
assert(context.Voice.parseCommand('knock').type === 'check', 'knock');
assert(context.Voice.parseCommand('pass').type === 'check', 'pass');
assert(context.Voice.parseCommand('eleven').type === 'check-or-call', 'eleven');
assert(context.Voice.parseCommand('match').type === 'call', 'match');
assert(context.Voice.parseCommand('same').type === 'call', 'same');
assert(context.Voice.parseCommand('bump').type === 'raise-min', 'bump');
assert(context.Voice.parseCommand('fifty five').type === 'raise-min', 'fifty-five');
assert(context.Voice.parseCommand('shove').type === 'shortcut', 'shove');
assert(context.Voice.parseCommand('everything').type === 'shortcut', 'everything');
assert(context.Voice.parseCommand('dealer hand').type === 'info', 'dealer hand');
assert(context.Voice.parseCommand('croupier odds').type === 'odds', 'croupier odds');
assert(context.Voice.parseCommand('review').type === 'review', 'review');
assert(context.Voice.parseCommand('odds training').type === 'odds-training', 'odds training');
assert(context.Voice.parseCommand('this hand is wrong').type === 'risk-talk', 'risk talk');

assert(context.Eval.spokenMoney(20).includes('strict necessities'), 'spoken necessities');

const start = cmd({ op: 'ui', control: 'start' });
assert(start.state.inGame, 'game started');
assert(start.speech.length > 0, 'deal speech');
assert(!/Ace of|King of|hidden/i.test(JSON.stringify(start.state.players)), 'public state hides hole cards of others');

cmd({ op: 'voice', transcripts: ['review'] });
const reviewLive = cmd({ op: 'voice', transcripts: ['hidden cards'] });
assert(/live hand|will not/i.test(reviewLive.speech), 'live review refuses hidden cards: ' + reviewLive.speech);

const necessities = cmd({ op: 'voice', transcripts: ['review everyone\'s strict necessities'] });
assert(/strict necessities/i.test(necessities.speech), 'review necessities');

let guard = 0;
let state = start.state;
while (state.inGame && !state.yourTurn && !state.done && guard++ < 40) {
  const step = cmd({ op: 'step' });
  state = step.state;
}
assert(guard < 40, 'reached a player turn or hand end');

if (state.yourTurn) {
  cmd({ op: 'voice', transcripts: ['done'] });
  const folded = cmd({ op: 'voice', transcripts: ['ninety nine'] });
  assert(/fold/i.test(folded.speech) || folded.state.done || !folded.state.yourTurn, 'voice fold works: ' + folded.speech);
}

const train = cmd({ op: 'voice', transcripts: ['odds training'] });
assert(/Odds training/i.test(train.speech), 'training prompt');
const guess = cmd({ op: 'voice', transcripts: ['40'] });
assert(/equity|outs/i.test(guess.speech), 'training scores a guess');

const delay = context.AndroidFelt.calcDelayMs({ street: 1, players: 2, pot: 10, bb: 10, level: 'Normal' });
assert(delay === 1000, 'heads-up small pot flop calc is 1s, got ' + delay);
const delayEasy = context.AndroidFelt.calcDelayMs({ street: 1, players: 6, pot: 200, bb: 10, level: 'Easy', openDraw: true });
assert(delayEasy >= 4500, 'easy open-ended draw calc is 4-5s');
assert(context.AndroidFelt.dealGapMs(1, false, false) === 1000, 'super-fast gap');
assert(context.AndroidFelt.dealGapMs(3, false, false) === 3000, 'quick gap');
assert(context.AndroidFelt.dealGapMs(5, false, false) === 5000, 'leisurely gap');
assert(context.AndroidFelt.dealGapMs(3, true, false) > 3000, 'tournament extra pause');
assert(context.AndroidFelt.handoverMs(2) < context.AndroidFelt.handoverMs(8), 'eight players add handover beat');

const live = context.AndroidFelt.reviewSpeech({
  done: false,
  pot: () => 40,
  board: [],
  players: [{ name: 'You', stack: 100, cards: [0, 1], fold: false, inHand: true }, { name: 'Ada', stack: 100, cards: [2, 3], fold: false, inHand: true }]
}, 'hidden cards');
assert(/will not/i.test(live), 'review helper hides live cards');

console.log('engine tests passed');
