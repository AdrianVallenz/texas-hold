'use strict';

const STORAGE_KEY = 'aurumHoldemSoloSave.v1';
const DEFAULT_CREDIT = 1500;
const SMALL_BLIND = 10;
const BIG_BLIND = 20;
const MAX_LOG = 70;

const SUITS = [
  { key: 'S', symbol: '♠', red: false },
  { key: 'H', symbol: '♥', red: true },
  { key: 'D', symbol: '♦', red: true },
  { key: 'C', symbol: '♣', red: false }
];

const RANKS = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14];
const RANK_LABEL = {
  2: '2', 3: '3', 4: '4', 5: '5', 6: '6', 7: '7', 8: '8', 9: '9', 10: '10',
  11: 'J', 12: 'Q', 13: 'K', 14: 'A'
};

const CATEGORY_LABEL = [
  'High Card',
  'One Pair',
  'Two Pair',
  'Three of a Kind',
  'Straight',
  'Flush',
  'Full House',
  'Four of a Kind',
  'Straight Flush'
];

const BOT_NAMES = ['Midas', 'Nyx', 'Raven'];
const BOT_BASE = [
  { aggression: 0.58, bluff: 0.12, looseness: 0.48, trap: 0.12, risk: 0.44, archetype: 'balanced pressure' },
  { aggression: 0.38, bluff: 0.19, looseness: 0.61, trap: 0.19, risk: 0.62, archetype: 'unpredictable loose' },
  { aggression: 0.68, bluff: 0.09, looseness: 0.36, trap: 0.22, risk: 0.34, archetype: 'tight aggressive' }
];

const el = {
  landing: document.getElementById('landing'),
  game: document.getElementById('game'),
  startBtn: document.getElementById('startBtn'),
  resetCreditBtn: document.getElementById('resetCreditBtn'),
  landingCredit: document.getElementById('landingCredit'),
  playerName: document.getElementById('playerName'),
  backBtn: document.getElementById('backBtn'),
  walletText: document.getElementById('walletText'),
  potText: document.getElementById('potText'),
  centerPot: document.getElementById('centerPot'),
  phaseText: document.getElementById('phaseText'),
  currentBetText: document.getElementById('currentBetText'),
  handCounter: document.getElementById('handCounter'),
  dealerText: document.getElementById('dealerText'),
  communityCards: document.getElementById('communityCards'),
  chipStack: document.getElementById('chipStack'),
  statusLine: document.getElementById('statusLine'),
  newHandBtn: document.getElementById('newHandBtn'),
  foldBtn: document.getElementById('foldBtn'),
  callBtn: document.getElementById('callBtn'),
  raiseInput: document.getElementById('raiseInput'),
  raiseBtn: document.getElementById('raiseBtn'),
  allInBtn: document.getElementById('allInBtn'),
  botReadout: document.getElementById('botReadout'),
  logBox: document.getElementById('logBox'),
  canvas: document.getElementById('ambientCanvas')
};

const state = {
  screen: 'landing',
  phase: 'idle',
  players: [],
  deck: [],
  community: [],
  dealer: -1,
  smallBlindIndex: -1,
  bigBlindIndex: -1,
  actionIndex: -1,
  currentBet: 0,
  handNo: 0,
  logs: [],
  showdown: false,
  botThinking: false,
  playerModel: {
    actions: 0,
    raises: 0,
    calls: 0,
    folds: 0,
    checks: 0,
    showdowns: 0,
    wonShowdowns: 0,
    lastActions: []
  }
};

function money(value) {
  const safe = Number.isFinite(value) ? value : 0;
  return `$${Math.max(0, Math.round(safe)).toLocaleString('en-US')}`;
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function randomBetween(min, max) {
  return min + Math.random() * (max - min);
}

function loadSave() {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
    const credit = Number.isFinite(parsed.credit) ? parsed.credit : DEFAULT_CREDIT;
    const name = typeof parsed.name === 'string' && parsed.name.trim() ? parsed.name.trim() : 'Player';
    return { credit: Math.max(0, Math.round(credit)), name };
  } catch {
    return { credit: DEFAULT_CREDIT, name: 'Player' };
  }
}

function saveGame(partial = {}) {
  const current = loadSave();
  const next = { ...current, ...partial };
  localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  updateLandingCredit();
}

function updateLandingCredit() {
  const save = loadSave();
  el.landingCredit.textContent = money(save.credit);
  el.playerName.value = save.name === 'Player' ? '' : save.name;
}

function resetCredit() {
  saveGame({ credit: DEFAULT_CREDIT });
  addLog(`Kredit direset ke ${money(DEFAULT_CREDIT)}.`, true);
  if (state.players[0]) {
    state.players[0].stack = DEFAULT_CREDIT;
    render();
  }
}

function sanitizeName(name) {
  const clean = String(name || '').replace(/[<>]/g, '').trim();
  return clean.slice(0, 18) || 'Player';
}

function createDeck() {
  const cards = [];
  for (const suit of SUITS) {
    for (const rank of RANKS) {
      cards.push({ rank, suit: suit.key, symbol: suit.symbol, red: suit.red, id: `${rank}${suit.key}` });
    }
  }
  return cards;
}

function shuffle(cards) {
  for (let i = cards.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [cards[i], cards[j]] = [cards[j], cards[i]];
  }
  return cards;
}

function draw() {
  return state.deck.pop();
}

function makeBot(index, name) {
  const base = BOT_BASE[index - 1];
  return {
    id: index,
    name,
    bot: true,
    stack: DEFAULT_CREDIT + 400 + Math.floor(Math.random() * 450),
    hand: [],
    folded: false,
    allIn: false,
    bet: 0,
    committed: 0,
    acted: false,
    status: 'Waiting',
    lastDecision: '',
    ai: { ...base }
  };
}

function createPlayers() {
  const save = loadSave();
  const playerName = sanitizeName(el.playerName.value || save.name);
  saveGame({ name: playerName });

  state.players = [
    {
      id: 0,
      name: playerName,
      bot: false,
      stack: save.credit,
      hand: [],
      folded: false,
      allIn: false,
      bet: 0,
      committed: 0,
      acted: false,
      status: 'Ready',
      lastDecision: ''
    },
    makeBot(1, BOT_NAMES[0]),
    makeBot(2, BOT_NAMES[1]),
    makeBot(3, BOT_NAMES[2])
  ];
}

function openGame() {
  createPlayers();
  state.screen = 'game';
  el.landing.classList.add('hidden');
  el.game.classList.remove('hidden');
  fitGameToViewport();
  addLog('Mode single player aktif. Lawan 3 bot adaptif.', true);
  render();
}

function backToMenu() {
  state.screen = 'landing';
  state.phase = 'idle';
  state.botThinking = false;
  disableActionButtons();
  el.game.classList.add('hidden');
  el.landing.classList.remove('hidden');
  fitGameToViewport();
  updateLandingCredit();
}

function addLog(message, important = false) {
  state.logs.unshift({ message, important, time: Date.now() });
  if (state.logs.length > MAX_LOG) state.logs.length = MAX_LOG;
  renderLogs();
}

function mutateBots() {
  for (const p of state.players) {
    if (!p.bot) continue;
    const base = BOT_BASE[p.id - 1];
    const model = getPlayerTendencies();
    p.ai = {
      ...base,
      aggression: clamp(base.aggression + randomBetween(-0.12, 0.12) + model.aggression * 0.08, 0.12, 0.92),
      bluff: clamp(base.bluff + randomBetween(-0.06, 0.08) + model.foldRate * 0.08, 0.02, 0.32),
      looseness: clamp(base.looseness + randomBetween(-0.1, 0.1) - model.tightness * 0.04, 0.18, 0.86),
      trap: clamp(base.trap + randomBetween(-0.05, 0.08) + model.aggression * 0.07, 0.02, 0.36),
      risk: clamp(base.risk + randomBetween(-0.12, 0.12), 0.12, 0.9),
      archetype: base.archetype
    };
  }
}

function startHand() {
  if (!state.players.length) createPlayers();
  const player = state.players[0];
  if (player.stack < BIG_BLIND) {
    addLog(`Kredit kurang dari big blind ${money(BIG_BLIND)}. Reset kredit untuk lanjut.`, true);
    render();
    return;
  }

  state.handNo += 1;
  state.phase = 'preflop';
  state.deck = shuffle(createDeck());
  state.community = [];
  state.currentBet = 0;
  state.showdown = false;
  state.botThinking = false;
  state.dealer = (state.dealer + 1) % state.players.length;
  state.smallBlindIndex = nextSeatIndex(state.dealer);
  state.bigBlindIndex = nextSeatIndex(state.smallBlindIndex);
  mutateBots();

  for (const p of state.players) {
    if (p.bot && p.stack < BIG_BLIND) {
      p.stack = DEFAULT_CREDIT + 200 + Math.floor(Math.random() * 500);
      addLog(`${p.name} rebuy play-credit ke meja.`);
    }
    p.hand = [];
    p.folded = false;
    p.allIn = false;
    p.bet = 0;
    p.committed = 0;
    p.acted = false;
    p.status = 'In hand';
    p.lastDecision = '';
  }

  for (let i = 0; i < 2; i++) {
    for (const p of state.players) p.hand.push(draw());
  }

  postBlind(state.smallBlindIndex, SMALL_BLIND, 'small blind');
  postBlind(state.bigBlindIndex, BIG_BLIND, 'big blind');
  state.currentBet = BIG_BLIND;
  state.actionIndex = nextActionIndex(state.bigBlindIndex);
  addLog(`Hand #${state.handNo} dimulai. Dealer: ${state.players[state.dealer].name}.`, true);

  render();
  setTimeout(continueAction, 350);
}

function nextSeatIndex(index) {
  return (index + 1) % state.players.length;
}

function nextActionIndex(fromIndex) {
  for (let step = 1; step <= state.players.length; step++) {
    const idx = (fromIndex + step) % state.players.length;
    const p = state.players[idx];
    if (!p.folded && !p.allIn && p.stack > 0) return idx;
  }
  return -1;
}

function postBlind(index, amount, label) {
  const p = state.players[index];
  const paid = putChips(p, amount);
  p.bet += paid;
  p.acted = false;
  p.status = `${label} ${money(paid)}`;
  addLog(`${p.name} pasang ${label} ${money(paid)}.`);
}

function putChips(player, amount) {
  const paid = Math.min(Math.max(0, Math.round(amount)), player.stack);
  player.stack -= paid;
  player.committed += paid;
  if (player.stack <= 0) {
    player.stack = 0;
    player.allIn = true;
  }
  if (!player.bot) saveGame({ credit: player.stack });
  return paid;
}

function getPot() {
  return state.players.reduce((sum, p) => sum + p.committed, 0);
}

function getActivePlayers() {
  return state.players.filter(p => !p.folded);
}

function getPlayersWhoCanAct() {
  return state.players.filter(p => !p.folded && !p.allIn && p.stack > 0);
}

function isBettingComplete() {
  const active = getActivePlayers();
  if (active.length <= 1) return true;
  const actors = getPlayersWhoCanAct();
  if (actors.length === 0) return true;
  return actors.every(p => p.acted && p.bet === state.currentBet);
}

function continueAction() {
  if (state.phase === 'idle' || state.phase === 'showdown') {
    render();
    return;
  }

  render();

  const active = getActivePlayers();
  if (active.length <= 1) {
    resolveShowdown(false);
    return;
  }

  if (getPlayersWhoCanAct().length === 0) {
    dealRestAndShowdown();
    return;
  }

  if (isBettingComplete()) {
    advancePhase();
    return;
  }

  const p = state.players[state.actionIndex];
  if (!p || p.folded || p.allIn || p.stack <= 0) {
    state.actionIndex = nextActionIndex(state.actionIndex);
    setTimeout(continueAction, 120);
    return;
  }

  if (state.actionIndex === 0) {
    el.statusLine.textContent = getPlayerStatusText();
    enableActionButtons();
    render();
    return;
  }

  disableActionButtons();
  state.botThinking = true;
  p.status = 'Thinking...';
  render();
  const delay = 620 + Math.random() * 780;
  setTimeout(() => {
    state.botThinking = false;
    const decision = chooseBotAction(p.id);
    applyDecision(p.id, decision);
    state.actionIndex = nextActionIndex(p.id);
    render();
    setTimeout(continueAction, 260);
  }, delay);
}

function getPlayerStatusText() {
  const p = state.players[0];
  const toCall = Math.max(0, state.currentBet - p.bet);
  if (toCall > 0) return `Giliran kamu. Call ${money(toCall)}, raise, all-in, atau fold.`;
  return 'Giliran kamu. Kamu bisa check, bet, atau all-in.';
}

function enableActionButtons() {
  const p = state.players[0];
  const toCall = Math.max(0, state.currentBet - p.bet);
  el.foldBtn.disabled = false;
  el.callBtn.disabled = false;
  el.raiseBtn.disabled = p.stack <= toCall;
  el.allInBtn.disabled = p.stack <= 0;
  el.callBtn.textContent = toCall > 0 ? `Call ${money(toCall)}` : 'Check';
  el.newHandBtn.disabled = true;
}

function disableActionButtons() {
  el.foldBtn.disabled = true;
  el.callBtn.disabled = true;
  el.raiseBtn.disabled = true;
  el.allInBtn.disabled = true;
}

function playerAction(type) {
  if (state.actionIndex !== 0 || state.phase === 'idle' || state.phase === 'showdown') return;
  const amount = Math.max(0, Math.round(Number(el.raiseInput.value) || BIG_BLIND));
  let decision;
  if (type === 'raise') decision = { type: 'raise', amount };
  else decision = { type };
  applyDecision(0, decision);
  state.actionIndex = nextActionIndex(0);
  disableActionButtons();
  render();
  setTimeout(continueAction, 250);
}

function recordPlayerAction(type) {
  const model = state.playerModel;
  model.actions += 1;
  if (type === 'raise' || type === 'bet' || type === 'allin') model.raises += 1;
  if (type === 'call') model.calls += 1;
  if (type === 'fold') model.folds += 1;
  if (type === 'check') model.checks += 1;
  model.lastActions.unshift(type);
  if (model.lastActions.length > 14) model.lastActions.length = 14;
}

function applyDecision(index, decision) {
  const p = state.players[index];
  if (!p || p.folded || p.allIn) return;

  const toCall = Math.max(0, state.currentBet - p.bet);
  let actionForMemory = decision.type;

  if (decision.type === 'fold') {
    p.folded = true;
    p.acted = true;
    p.status = 'Folded';
    p.lastDecision = 'fold';
    addLog(`${p.name} fold.`);
    if (!p.bot) recordPlayerAction('fold');
    return;
  }

  if (decision.type === 'call' || decision.type === 'check') {
    const paid = putChips(p, toCall);
    p.bet += paid;
    p.acted = true;
    if (toCall > 0) {
      p.status = `Call ${money(paid)}`;
      p.lastDecision = 'call';
      actionForMemory = 'call';
      addLog(`${p.name} call ${money(paid)}.`);
    } else {
      p.status = 'Check';
      p.lastDecision = 'check';
      actionForMemory = 'check';
      addLog(`${p.name} check.`);
    }
    if (!p.bot) recordPlayerAction(actionForMemory);
    return;
  }

  if (decision.type === 'allin') {
    const beforeBet = p.bet;
    const paid = putChips(p, p.stack);
    p.bet += paid;
    p.acted = true;
    p.status = `All-in ${money(p.bet)}`;
    p.lastDecision = 'all-in';
    addLog(`${p.name} all-in total ${money(p.bet)}.`, true);
    if (p.bet > state.currentBet) {
      state.currentBet = p.bet;
      resetOthersAfterRaise(index);
    }
    if (!p.bot) recordPlayerAction('allin');
    return;
  }

  if (decision.type === 'raise' || decision.type === 'bet') {
    const raiseAmount = Math.max(0, Math.round(Number(decision.amount) || BIG_BLIND));
    const targetAdd = toCall + raiseAmount;
    const beforeBet = p.bet;
    const paid = putChips(p, targetAdd);
    p.bet += paid;
    p.acted = true;

    if (p.bet > state.currentBet) {
      state.currentBet = p.bet;
      resetOthersAfterRaise(index);
      const label = beforeBet + paid <= toCall ? 'Call' : (beforeBet === 0 && toCall === 0 ? 'Bet' : 'Raise');
      p.status = `${label} ke ${money(p.bet)}`;
      p.lastDecision = label.toLowerCase();
      addLog(`${p.name} ${label.toLowerCase()} ke ${money(p.bet)}.`, label !== 'Call');
      if (!p.bot) recordPlayerAction(label === 'Bet' ? 'bet' : 'raise');
    } else {
      p.status = `Call ${money(paid)}`;
      p.lastDecision = 'call';
      addLog(`${p.name} call ${money(paid)}.`);
      if (!p.bot) recordPlayerAction('call');
    }
  }
}

function resetOthersAfterRaise(raiserIndex) {
  for (const q of state.players) {
    if (q.id !== raiserIndex && !q.folded && !q.allIn) q.acted = false;
  }
  state.players[raiserIndex].acted = true;
}

function advancePhase() {
  for (const p of state.players) {
    p.bet = 0;
    p.acted = false;
    if (!p.folded && !p.allIn) p.status = 'In hand';
  }
  state.currentBet = 0;

  const active = getActivePlayers();
  if (active.length <= 1) {
    resolveShowdown(false);
    return;
  }

  if (state.phase === 'preflop') {
    state.community.push(draw(), draw(), draw());
    state.phase = 'flop';
    addLog('Flop dibuka.', true);
  } else if (state.phase === 'flop') {
    state.community.push(draw());
    state.phase = 'turn';
    addLog('Turn dibuka.', true);
  } else if (state.phase === 'turn') {
    state.community.push(draw());
    state.phase = 'river';
    addLog('River dibuka.', true);
  } else if (state.phase === 'river') {
    resolveShowdown(true);
    return;
  }

  if (getPlayersWhoCanAct().length <= 1) {
    dealRestAndShowdown();
    return;
  }

  state.actionIndex = nextActionIndex(state.dealer);
  render();
  setTimeout(continueAction, 500);
}

function dealRestAndShowdown() {
  while (state.community.length < 5) state.community.push(draw());
  resolveShowdown(true);
}

function buildSidePots() {
  const levels = [...new Set(state.players.map(p => p.committed).filter(v => v > 0))].sort((a, b) => a - b);
  const pots = [];
  let previous = 0;
  for (const level of levels) {
    const contributors = state.players.filter(p => p.committed >= level);
    const amount = (level - previous) * contributors.length;
    const eligible = contributors.filter(p => !p.folded);
    if (amount > 0 && eligible.length > 0) pots.push({ amount, eligible });
    previous = level;
  }
  return pots;
}

function resolveShowdown(showCards) {
  disableActionButtons();
  state.showdown = true;
  state.phase = 'showdown';
  state.actionIndex = -1;

  const active = getActivePlayers();
  if (active.length === 1) {
    const winner = active[0];
    const pot = getPot();
    winner.stack += pot;
    addLog(`${winner.name} menang ${money(pot)} karena lawan fold.`, true);
    finishHand();
    return;
  }

  while (state.community.length < 5) state.community.push(draw());
  const scoreMap = new Map();
  for (const p of active) scoreMap.set(p.id, evaluateBestHand([...p.hand, ...state.community]));

  const pots = buildSidePots();
  const awards = new Map(state.players.map(p => [p.id, 0]));

  for (const sidePot of pots) {
    let best = null;
    let winners = [];
    for (const p of sidePot.eligible) {
      const score = scoreMap.get(p.id);
      if (!best || compareScores(score, best) > 0) {
        best = score;
        winners = [p];
      } else if (compareScores(score, best) === 0) {
        winners.push(p);
      }
    }
    const share = Math.floor(sidePot.amount / winners.length);
    let remainder = sidePot.amount - share * winners.length;
    for (const w of winners) {
      const extra = remainder > 0 ? 1 : 0;
      awards.set(w.id, awards.get(w.id) + share + extra);
      remainder -= extra;
    }
  }

  for (const p of state.players) {
    const won = awards.get(p.id) || 0;
    p.stack += won;
  }

  const winnerLines = [...awards.entries()]
    .filter(([, amount]) => amount > 0)
    .map(([id, amount]) => {
      const p = state.players[id];
      const score = scoreMap.get(id);
      return `${p.name} menang ${money(amount)} dengan ${score.label}`;
    });

  for (const p of active) {
    const score = scoreMap.get(p.id);
    addLog(`${p.name}: ${score.label}.`);
  }
  addLog(winnerLines.join(' | '), true);

  if (active.some(p => p.id === 0)) {
    state.playerModel.showdowns += 1;
    const playerWin = (awards.get(0) || 0) > 0;
    if (playerWin) state.playerModel.wonShowdowns += 1;
  }

  finishHand();
}

function finishHand() {
  const player = state.players[0];
  saveGame({ credit: player.stack, name: player.name });
  el.newHandBtn.disabled = player.stack < BIG_BLIND;
  if (player.stack < BIG_BLIND) {
    el.statusLine.textContent = `Kredit tinggal ${money(player.stack)}. Reset kredit untuk lanjut.`;
  } else {
    el.statusLine.textContent = 'Hand selesai. Klik Mulai Hand untuk ronde berikutnya.';
  }
  render();
}

function chooseBotAction(index) {
  const p = state.players[index];
  const toCall = Math.max(0, state.currentBet - p.bet);
  const pot = getPot();
  const ai = p.ai;
  const model = getPlayerTendencies();
  const activeOpponents = Math.max(1, getActivePlayers().length - 1);
  const sims = state.phase === 'preflop' ? 90 : 120;
  const winRate = estimateWinRate(index, sims, activeOpponents);
  const noise = randomBetween(-0.09, 0.09) + (Math.random() < ai.risk * 0.12 ? randomBetween(-0.16, 0.16) : 0);
  const adjustedStrength = clamp(winRate + noise + ai.looseness * 0.045 - model.aggression * 0.025, 0, 1);
  const potOdds = toCall > 0 ? toCall / Math.max(1, pot + toCall) : 0;
  const playerFoldsOften = model.foldRate > 0.32;
  const pressureBluff = ai.bluff + (playerFoldsOften ? 0.09 : 0) + (model.tightness > 0.5 ? 0.05 : 0);
  const trapMode = adjustedStrength > 0.72 && Math.random() < ai.trap;

  p.lastDecision = `eq ${(winRate * 100).toFixed(0)}%`;

  if (toCall === 0) {
    const shouldValueBet = adjustedStrength > 0.58 + (1 - ai.aggression) * 0.08;
    const shouldBluff = Math.random() < pressureBluff * 0.45 && state.phase !== 'river';
    if (!trapMode && (shouldValueBet || shouldBluff)) {
      const size = botBetSize(p, adjustedStrength, shouldBluff);
      return { type: 'raise', amount: size };
    }
    return { type: 'check' };
  }

  const callLine = potOdds + 0.04 - ai.looseness * 0.055 - model.aggression * 0.025;
  const raiseLine = potOdds + 0.33 - ai.aggression * 0.10;

  if (!trapMode && adjustedStrength > raiseLine && p.stack > toCall + BIG_BLIND) {
    return { type: 'raise', amount: botBetSize(p, adjustedStrength, false) };
  }

  if (adjustedStrength > callLine) {
    if (adjustedStrength > 0.86 && Math.random() < 0.18 && p.stack > toCall + BIG_BLIND * 2) {
      return { type: 'raise', amount: botBetSize(p, adjustedStrength, false) };
    }
    return { type: 'call' };
  }

  const bluffRaise = Math.random() < pressureBluff * 0.09 && p.stack > toCall + BIG_BLIND * 3 && toCall < pot * 0.42;
  if (bluffRaise) return { type: 'raise', amount: botBetSize(p, adjustedStrength, true) };

  const heroLooksWild = model.aggression > 0.42 && Math.random() < 0.08;
  if (heroLooksWild && adjustedStrength > potOdds - 0.08) return { type: 'call' };

  return { type: 'fold' };
}

function botBetSize(player, strength, bluff) {
  const pot = Math.max(BIG_BLIND, getPot());
  const ai = player.ai;
  let fraction;
  if (bluff) fraction = randomBetween(0.28, 0.62) + ai.aggression * 0.08;
  else if (strength > 0.82) fraction = randomBetween(0.52, 0.95) + ai.aggression * 0.11;
  else fraction = randomBetween(0.28, 0.58) + ai.aggression * 0.06;
  let amount = Math.round((pot * fraction) / 10) * 10;
  amount = clamp(amount, BIG_BLIND, Math.max(BIG_BLIND, player.stack));
  if (player.stack < amount + Math.max(0, state.currentBet - player.bet)) return player.stack;
  return amount;
}

function getPlayerTendencies() {
  const m = state.playerModel;
  const actions = Math.max(1, m.actions);
  const aggression = m.raises / actions;
  const foldRate = m.folds / actions;
  const callRate = m.calls / actions;
  const tightness = clamp((m.folds + m.checks * 0.4) / actions, 0, 1);
  const showdownWin = m.showdowns ? m.wonShowdowns / m.showdowns : 0.5;
  return { aggression, foldRate, callRate, tightness, showdownWin };
}

function estimateWinRate(index, simulations, opponentCount) {
  const hero = state.players[index];
  const knownIds = new Set([...hero.hand, ...state.community].map(c => c.id));
  const unknown = createDeck().filter(c => !knownIds.has(c.id));
  let wins = 0;
  let ties = 0;

  for (let i = 0; i < simulations; i++) {
    const deck = shuffle(unknown.slice());
    const board = state.community.slice();
    while (board.length < 5) board.push(deck.pop());
    const heroScore = evaluateBestHand([...hero.hand, ...board]);
    let bestCompare = 1;
    let tied = false;

    for (let o = 0; o < opponentCount; o++) {
      const oppHand = [deck.pop(), deck.pop()];
      const oppScore = evaluateBestHand([...oppHand, ...board]);
      const cmp = compareScores(heroScore, oppScore);
      if (cmp < 0) {
        bestCompare = -1;
        break;
      }
      if (cmp === 0) tied = true;
    }

    if (bestCompare > 0 && tied) ties += 1;
    else if (bestCompare > 0) wins += 1;
  }

  return (wins + ties * 0.5) / simulations;
}

function evaluateBestHand(cards) {
  const ranks = cards.map(c => c.rank).sort((a, b) => b - a);
  const byRank = new Map();
  for (const c of cards) {
    if (!byRank.has(c.rank)) byRank.set(c.rank, []);
    byRank.get(c.rank).push(c);
  }

  const bySuit = new Map();
  for (const c of cards) {
    if (!bySuit.has(c.suit)) bySuit.set(c.suit, []);
    bySuit.get(c.suit).push(c);
  }

  const flushCards = [...bySuit.values()].find(group => group.length >= 5);
  if (flushCards) {
    const sfHigh = findStraightHigh(flushCards.map(c => c.rank));
    if (sfHigh) return score(8, [sfHigh], `Straight Flush ${rankName(sfHigh)} high`);
  }

  const groups = [...byRank.entries()]
    .map(([rank, group]) => ({ rank, count: group.length }))
    .sort((a, b) => b.count - a.count || b.rank - a.rank);

  const quad = groups.find(g => g.count === 4);
  if (quad) {
    const kicker = highestExcept(ranks, [quad.rank], 1);
    return score(7, [quad.rank, ...kicker], `Four of a Kind ${rankName(quad.rank)}`);
  }

  const trips = groups.filter(g => g.count >= 3).map(g => g.rank).sort((a, b) => b - a);
  const pairs = groups.filter(g => g.count >= 2).map(g => g.rank).sort((a, b) => b - a);
  if (trips.length && (pairs.length >= 2 || pairs.some(r => r !== trips[0]))) {
    const trip = trips[0];
    const pair = pairs.find(r => r !== trip) || trips[1];
    if (pair) return score(6, [trip, pair], `Full House ${rankName(trip)} over ${rankName(pair)}`);
  }

  if (flushCards) {
    const flushRanks = flushCards.map(c => c.rank).sort((a, b) => b - a).slice(0, 5);
    return score(5, flushRanks, `Flush ${rankName(flushRanks[0])} high`);
  }

  const straightHigh = findStraightHigh(ranks);
  if (straightHigh) return score(4, [straightHigh], `Straight ${rankName(straightHigh)} high`);

  if (trips.length) {
    const trip = trips[0];
    const kickers = highestExcept(ranks, [trip], 2);
    return score(3, [trip, ...kickers], `Three of a Kind ${rankName(trip)}`);
  }

  if (pairs.length >= 2) {
    const highPair = pairs[0];
    const lowPair = pairs[1];
    const kicker = highestExcept(ranks, [highPair, lowPair], 1);
    return score(2, [highPair, lowPair, ...kicker], `Two Pair ${rankName(highPair)} & ${rankName(lowPair)}`);
  }

  if (pairs.length === 1) {
    const pair = pairs[0];
    const kickers = highestExcept(ranks, [pair], 3);
    return score(1, [pair, ...kickers], `Pair of ${rankName(pair)}s`);
  }

  const highs = [...new Set(ranks)].slice(0, 5);
  return score(0, highs, `High Card ${rankName(highs[0])}`);
}

function score(category, kickers, label) {
  return { category, kickers, label };
}

function compareScores(a, b) {
  if (a.category !== b.category) return a.category - b.category;
  const max = Math.max(a.kickers.length, b.kickers.length);
  for (let i = 0; i < max; i++) {
    const av = a.kickers[i] || 0;
    const bv = b.kickers[i] || 0;
    if (av !== bv) return av - bv;
  }
  return 0;
}

function findStraightHigh(rankList) {
  const set = new Set(rankList);
  if (set.has(14)) set.add(1);
  for (let high = 14; high >= 5; high--) {
    let ok = true;
    for (let step = 0; step < 5; step++) {
      if (!set.has(high - step)) {
        ok = false;
        break;
      }
    }
    if (ok) return high;
  }
  return 0;
}

function highestExcept(ranks, excluded, needed) {
  const ex = new Set(excluded);
  const result = [];
  for (const rank of [...new Set(ranks)]) {
    if (!ex.has(rank)) result.push(rank);
    if (result.length >= needed) break;
  }
  return result;
}

function rankName(rank) {
  return RANK_LABEL[rank] || String(rank);
}

function render() {
  if (state.screen !== 'game') {
    updateLandingCredit();
    return;
  }

  const player = state.players[0] || { stack: loadSave().credit };
  const pot = getPot();
  el.walletText.textContent = money(player.stack);
  el.potText.textContent = money(pot);
  el.centerPot.textContent = money(pot);
  el.phaseText.textContent = phaseLabel(state.phase);
  el.currentBetText.textContent = money(state.currentBet);
  el.handCounter.textContent = `Hand #${state.handNo}`;
  el.dealerText.textContent = state.dealer >= 0 ? `Dealer: ${state.players[state.dealer].name}` : 'Dealer: -';

  renderCards();
  renderSeats();
  renderChipStack();
  renderBotReadout();

  if (state.phase === 'idle') {
    el.statusLine.textContent = 'Klik Mulai Hand.';
    el.newHandBtn.disabled = player.stack < BIG_BLIND;
    disableActionButtons();
  } else if (state.phase === 'showdown') {
    el.newHandBtn.disabled = player.stack < BIG_BLIND;
    disableActionButtons();
  } else {
    el.newHandBtn.disabled = true;
  }
}

function phaseLabel(phase) {
  if (phase === 'preflop') return 'Pre-Flop';
  if (phase === 'flop') return 'Flop';
  if (phase === 'turn') return 'Turn';
  if (phase === 'river') return 'River';
  if (phase === 'showdown') return 'Showdown';
  return 'Idle';
}

function renderCards() {
  el.communityCards.innerHTML = '';
  for (let i = 0; i < 5; i++) {
    const card = state.community[i];
    el.communityCards.insertAdjacentHTML('beforeend', card ? cardHTML(card) : emptyCardHTML());
  }
}

function renderSeats() {
  for (const p of state.players) {
    const seat = document.getElementById(`seat${p.id}`);
    if (!seat) continue;
    const isActive = state.actionIndex === p.id && state.phase !== 'showdown' && state.phase !== 'idle';
    seat.classList.toggle('active', isActive);
    seat.classList.toggle('folded', p.folded);
    const dealerBadge = state.dealer === p.id ? '<span class="badge">D</span>' : '';
    const blindBadge = state.smallBlindIndex === p.id ? '<span class="badge">SB</span>' : state.bigBlindIndex === p.id ? '<span class="badge">BB</span>' : '';
    const hidden = p.bot && !state.showdown;
    const cards = p.hand.length ? p.hand.map(card => hidden ? backCardHTML() : cardHTML(card)).join('') : backCardHTML() + backCardHTML();
    const scoreText = state.showdown && !p.folded && p.hand.length && state.community.length >= 5
      ? evaluateBestHand([...p.hand, ...state.community]).label
      : p.status || 'Waiting';

    seat.innerHTML = `
      <div class="player-head">
        <div>
          <div class="player-name">${dealerBadge}${blindBadge}<span>${escapeHTML(p.name)}</span></div>
          <span class="action-tag">${escapeHTML(scoreText)}</span>
        </div>
        <div class="stack-text">${money(p.stack)}<small>Bet ${money(p.bet)}</small></div>
      </div>
      <div class="cards">${cards}</div>
    `;
  }
}

function cardHTML(card) {
  const redClass = card.red ? ' red' : '';
  const rank = RANK_LABEL[card.rank];
  return `
    <div class="card${redClass}" title="${rank}${card.symbol}">
      <div class="corner"><div>${rank}</div><div>${card.symbol}</div></div>
      <div class="suit-center">${card.symbol}</div>
      <div class="corner bottom"><div>${rank}</div><div>${card.symbol}</div></div>
    </div>
  `;
}

function backCardHTML() {
  return '<div class="card back"><div class="back-logo">✦</div></div>';
}

function emptyCardHTML() {
  return '<div class="card back" style="opacity:.18"><div class="back-logo">?</div></div>';
}

function renderChipStack() {
  const pot = getPot();
  const count = clamp(Math.ceil(pot / 120), 1, 8);
  el.chipStack.innerHTML = '';
  for (let i = 0; i < count; i++) {
    const chip = document.createElement('span');
    chip.className = 'chip';
    chip.style.bottom = `${i * 4}px`;
    chip.style.left = `${(i % 2) * 3}px`;
    el.chipStack.appendChild(chip);
  }
}

function renderBotReadout() {
  const tendencies = getPlayerTendencies();
  const modelText = `Player: agresi ${(tendencies.aggression * 100).toFixed(0)}%, fold ${(tendencies.foldRate * 100).toFixed(0)}%`;
  const cards = state.players.filter(p => p.bot).map(p => {
    const ai = p.ai || BOT_BASE[p.id - 1];
    const mood = ai.bluff > 0.2 ? 'sering bluff' : ai.trap > 0.22 ? 'suka trap' : ai.aggression > 0.62 ? 'menekan' : 'seimbang';
    return `
      <div class="read-card">
        <strong>${escapeHTML(p.name)}</strong>
        <span>${escapeHTML(ai.archetype)} · ${mood}</span>
        <span>Agresi ${(ai.aggression * 100).toFixed(0)}% · Bluff ${(ai.bluff * 100).toFixed(0)}%</span>
      </div>
    `;
  }).join('');
  el.botReadout.innerHTML = `<div class="read-card"><strong>Adaptasi aktif</strong><span>${modelText}</span></div>${cards}`;
}

function renderLogs() {
  if (!el.logBox) return;
  el.logBox.innerHTML = state.logs.map(log => `<div class="log-entry${log.important ? ' important' : ''}">${escapeHTML(log.message)}</div>`).join('');
}

function escapeHTML(value) {
  return String(value).replace(/[&<>'"]/g, ch => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;'
  }[ch]));
}


function clampScale(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function fitGameToViewport() {
  const root = document.documentElement;
  const isGameOpen = state.screen === 'game';
  const width = window.innerWidth || 1366;
  const height = window.innerHeight || 768;

  if (!isGameOpen) {
    root.style.setProperty('--ui-scale', '1');
    return;
  }

  // Target meja ideal dibuat 1280 x 760. Skala turun otomatis di laptop 1366x768,
  // dan naik sedikit di monitor besar tanpa membuat layout meledak.
  const sidePanel = width > 1120 ? Math.min(340, Math.max(280, width * 0.21)) + 36 : 0;
  const availableTableWidth = Math.max(720, width - sidePanel);
  const availableTableHeight = Math.max(560, height - 168);
  const widthScale = availableTableWidth / 1220;
  const heightScale = availableTableHeight / 700;
  const scale = clampScale(Math.min(widthScale, heightScale), 0.72, 1.12);

  root.style.setProperty('--ui-scale', scale.toFixed(3));
}

function setupAmbientCanvas() {
  const canvas = el.canvas;
  const ctx = canvas.getContext('2d');
  const sparks = Array.from({ length: 70 }, () => ({
    x: Math.random(),
    y: Math.random(),
    r: randomBetween(0.7, 2.4),
    speed: randomBetween(0.00035, 0.0012),
    alpha: randomBetween(0.08, 0.42)
  }));

  function resize() {
    canvas.width = window.innerWidth * devicePixelRatio;
    canvas.height = window.innerHeight * devicePixelRatio;
    fitGameToViewport();
  }

  function frame() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const w = canvas.width;
    const h = canvas.height;

    const gradient = ctx.createRadialGradient(w * 0.5, h * 0.15, 0, w * 0.5, h * 0.2, w * 0.8);
    gradient.addColorStop(0, 'rgba(217,177,92,0.08)');
    gradient.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, w, h);

    for (const s of sparks) {
      s.y -= s.speed;
      s.x += Math.sin(Date.now() * 0.0006 + s.y * 10) * 0.00015;
      if (s.y < -0.05) {
        s.y = 1.05;
        s.x = Math.random();
      }
      ctx.beginPath();
      ctx.arc(s.x * w, s.y * h, s.r * devicePixelRatio, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(255,218,131,${s.alpha})`;
      ctx.fill();
    }
    requestAnimationFrame(frame);
  }

  window.addEventListener('resize', resize);
  resize();
  frame();
}

function bindEvents() {
  el.startBtn.addEventListener('click', openGame);
  el.resetCreditBtn.addEventListener('click', resetCredit);
  el.backBtn.addEventListener('click', backToMenu);
  el.newHandBtn.addEventListener('click', startHand);
  el.foldBtn.addEventListener('click', () => playerAction('fold'));
  el.callBtn.addEventListener('click', () => {
    const p = state.players[0];
    const toCall = Math.max(0, state.currentBet - p.bet);
    playerAction(toCall > 0 ? 'call' : 'check');
  });
  el.raiseBtn.addEventListener('click', () => playerAction('raise'));
  el.allInBtn.addEventListener('click', () => playerAction('allin'));
  el.playerName.addEventListener('change', () => saveGame({ name: sanitizeName(el.playerName.value) }));
}

bindEvents();
setupAmbientCanvas();
updateLandingCredit();
fitGameToViewport();
renderLogs();
