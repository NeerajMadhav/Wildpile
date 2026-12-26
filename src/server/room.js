/**
 * One room: who is in it, its rules, the running game, timers and leader controls.
 * It knows nothing about sockets. Whoever owns it passes `onUpdate(events)` and `onRemoved(playerId, reason)`.
 * Order matters in commit(): the change is saved before anyone is told about it.
 */
import { randomBytes } from 'node:crypto';
import { pickAwards } from '../engine/awards.js';
import { MAX_PLAYERS } from '../engine/deck.js';
import { ensure } from '../engine/errors.js';
import { AVATAR_COLORS, avatarVariant } from '../engine/avatars.js';
import { applyAction, createGame, joinGame, leaveGame, mustDraw, startFinalLap, timeOut } from '../engine/game.js';
import { surprisesFor } from '../engine/presets.js';
import { pick } from '../engine/random.js';
import { checkRules, DEFAULT_RULES, rulesForTable } from '../engine/rules.js';
import { matchWinners } from '../engine/scoring.js';
import { minPlayers } from '../engine/teams.js';
import { applyTableAction, createTable, endTable, expireRequests, joinTable, leaveTable } from '../engine/table.js';
import { uniqueName } from './text.js';

const LEADER_AWAY_MS = 60_000;
// Nobody should wait a full turn for someone who isn't there, and a blink of bad signal shouldn't cost a turn.
const AWAY_TURN_MS = 15_000;
const RETURN_TURN_MS = 10_000;
const AWAY_TURN_WITHOUT_TIMER_MS = 30_000;
const VOTE_MS = 20_000;
const COUNTDOWN_MS = 3000;
const MAX_DEAL_MS = 5000;
const MAX_PEOPLE = 40;
/** How long others can doubt a card, and how long a truth or dare may take before it counts as done. */
const PHASE_MS = { doubt: 8000, doing: 90_000 };
const REMEMBERED_MOVES = 30;
const MAX_REMEMBERED = 50; // People who left or were removed.
const newId = (bytes = 6) => randomBytes(bytes).toString('base64url');

/** Everything written to disk. Sockets, timers and waiting requests are not. */
const SAVED = [
  'code', 'leader', 'phase', 'round', 'mode', 'label', 'rules', 'note', 'removedKinds', 'reactions', 'surprise', 'surpriseLabel',
  'surpriseRules', 'nextSetup', 'players', 'past', 'banned', 'game', 'awards', 'matchWinners', 'lastWinner', 'lastStarter', 'lastActive', 'turnNumber', 'roundDevices', 'roundEndsAt', 'usedPrompts',
];

export class Room {
  constructor({ code, online, hasIntro = false, rng, save, onUpdate, onRemoved, now }) {
    Object.assign(this, { online, hasIntro, rng, save, onUpdate, onRemoved });
    Object.assign(this, {
      code, leader: null, phase: 'lobby', round: 0, mode: 'rules', label: 'Classic', rules: { ...DEFAULT_RULES }, note: '', removedKinds: [],
      reactions: true, surprise: false, surpriseLabel: null, surpriseRules: null, nextSetup: null, players: [], past: [], banned: [], game: null,
      awards: [], matchWinners: [], lastWinner: null, lastStarter: null, lastActive: now, turnNumber: 0,
      roundEndsAt: null, // When the final lap starts.
      usedPrompts: [], // Truths and dares that already came up tonight.
      roundDevices: [], // Who has held cards this round, so leaving and coming back can't quietly swap a bad hand.
    });
    Object.assign(this, { requests: [], vote: null, intro: null, dealNumber: 0, deadline: null, turnMs: 0, turnLimit: 0, turnStartsAt: 0, turnEndsAt: null, drawsForThem: false, wasAway: false, graceEndsAt: null, leaderAwaySince: null, emptySince: now, isSaved: true });
  }

  static restore(saved, options) {
    const room = new Room({ ...options, code: saved.code });
    for (const key of SAVED) if (Object.hasOwn(saved, key)) room[key] = saved[key];
    // A room saved by an older version doesn't have the newest rules yet.
    room.rules = { ...DEFAULT_RULES, ...room.rules };
    if (room.nextSetup?.rules) room.nextSetup.rules = { ...DEFAULT_RULES, ...room.nextSetup.rules };
    if (room.game) room.game.rules = { ...DEFAULT_RULES, ...room.game.rules };
    room.players.forEach((p) => (p.connected = false));
    return room;
  }

  toSaved() {
    return Object.fromEntries(SAVED.map((key) => [key, this[key]]));
  }

  // ---------- Reading ----------

  find(id) {
    return this.players.find((p) => p.id === id);
  }

  awayIds() {
    return new Set(this.players.filter((p) => !p.connected).map((p) => p.id));
  }

  get connected() {
    return this.players.filter((p) => p.connected);
  }

  get seatsTaken() {
    return this.players.filter((p) => !p.watching).length;
  }

  ensureLeader(id) {
    ensure(this.leader === id, 'LEADER_ONLY', 'Only the room leader can do that.');
  }

  // ---------- Saving and telling ----------

  commit(events = [], now = Date.now()) {
    this.lastActive = now;
    this.isSaved = this.save(this.code, this.toSaved());
    this.onUpdate(events);
  }

  // ---------- Joining and leaving ----------

  /** Returns { player } when seated, or { request } when the leader has to agree first. */
  join({ name, avatar, device, fresh = false }, now) {
    const sameDevice = this.players.find((p) => p.device === device);
    if (sameDevice) return { player: this.connect(sameDevice, now) };
    ensure(this.players.length < MAX_PEOPLE, 'ROOM_FULL', 'This room is completely full.');

    if (this.banned.includes(device)) return { request: this.addRequest({ kind: 'join', name, avatar, device }) };
    const away = this.players.find((p) => !p.connected && p.name.toLowerCase() === name.toLowerCase());
    if (away && !fresh) {
      // Everyone can lose their seat at once when the host's address changes. With nobody left to ask,
      // friends on the same network may take their seat back by name. Online rooms wait a minute first.
      if (this.canClaimFreely(now)) return { player: this.claim(away, device, now) };
      return { request: this.addRequest({ kind: 'return', name: away.name, playerId: away.id, device }) };
    }
    return { player: this.addPlayer({ name, avatar, device }, now) };
  }

  canClaimFreely(now) {
    if (this.connected.length) return false;
    return !this.online || (this.emptySince !== null && now - this.emptySince >= LEADER_AWAY_MS);
  }

  addRequest(request) {
    this.requests = this.requests.filter((r) => r.device !== request.device);
    const added = { ...request, id: newId() };
    this.requests.push(added);
    this.onUpdate([]);
    return added;
  }

  dropRequest(id) {
    if (!this.requests.some((r) => r.id === id)) return;
    this.requests = this.requests.filter((r) => r.id !== id);
    this.onUpdate([]);
  }

  claim(player, device, now) {
    player.key = newId(24);
    player.device = device;
    return this.connect(player, now);
  }

  addPlayer({ name, avatar, device }, now) {
    const known = this.past.find((p) => p.device === device);
    const isFull = this.seatsTaken >= MAX_PLAYERS;
    const player = {
      id: newId(), key: newId(24), device, avatar: this.freeAvatar(avatar), connected: true, seen: [],
      name: uniqueName(name, this.players.map((p) => p.name)),
      // false: plays. 'next': waits for the next round. 'choice': wants to watch.
      watching: this.phase === 'playing' ? 'next' : isFull ? 'choice' : false,
      score: known?.score ?? 0, wins: known?.wins ?? 0,
    };
    this.players.push(player);
    this.leader ??= player.id;
    this.connect(player, now, 'joined');
    this.offerSeat(player, now);
    return player;
  }

  /** Changes only the colour of a character someone else already has, so friends can tell each other apart at a glance. */
  freeAvatar(wanted, exceptId) {
    const taken = new Set(this.players.filter((p) => p.id !== exceptId).map((p) => p.avatar));
    const order = Array.from({ length: AVATAR_COLORS }, (_, i) => avatarVariant(wanted, i));
    return order.find((avatar) => !taken.has(avatar)) ?? wanted;
  }

  /** A player's own truths and dares. They join in from the next deal. */
  setPrompts(id, { truths, dares }) {
    this.find(id).prompts = { truth: truths, dare: dares };
    this.commit();
  }

  /** Everyone's own ones together, with who wrote them, so nobody gets their own. */
  gatherPrompts(playerIds) {
    const of = (kind) => playerIds.flatMap((id) => (this.find(id).prompts?.[kind] ?? []).map((text) => ({ text, by: id })));
    return { truth: of('truth'), dare: of('dare') };
  }

  setProfile(id, { name, avatar }) {
    const player = this.find(id);
    player.name = uniqueName(name, this.players.filter((p) => p !== player).map((p) => p.name));
    player.avatar = this.freeAvatar(avatar, id);
    this.commit();
  }

  // ---------- Joining a running round ----------

  /** People holding cards who are here to answer. */
  get voters() {
    const holders = new Set(this.game?.players.filter((p) => p.status !== 'left').map((p) => p.id));
    return this.connected.filter((p) => holders.has(p.id));
  }

  /** Someone new is waiting: deal them in, ask the table, or let them wait, as the room's rules say. */
  offerSeat(player, now) {
    if (this.phase !== 'playing' || player.watching !== 'next' || this.rules.midJoin === 'wait' || this.game.rules?.teams) return;
    if (this.game.players.some((p) => p.id === player.id) || this.seatsInRound >= MAX_PLAYERS) return;
    const hadCards = this.roundDevices.includes(player.device);
    if (this.rules.midJoin === 'deal' && !hadCards) {
      this.commit(this.dealIn([player.id]), now);
      return;
    }
    if (this.vote?.players.includes(player.id)) return;
    this.vote ??= { players: [], choices: {}, endsAt: now + VOTE_MS };
    this.vote.players.push(player.id);
    this.commit([{ type: 'voteStarted', player: player.id }], now);
  }

  get seatsInRound() {
    return this.game.players.filter((p) => p.status !== 'left').length;
  }

  dealIn(ids) {
    const events = [];
    for (const id of ids) {
      const player = this.find(id);
      if (!player?.connected || player.watching !== 'next' || this.seatsInRound >= MAX_PLAYERS) continue;
      const step = this.game.mode === 'free' ? joinTable(this.game, id, this.rng) : joinGame(this.game, id, this.rng);
      if (!step.events.length) continue;
      this.game = step.state;
      player.watching = false;
      this.roundDevices.push(player.device);
      events.push(...step.events);
    }
    return events;
  }

  castVote(id, choice, now) {
    ensure(this.vote, 'GONE', 'That vote has ended.');
    ensure(this.voters.some((p) => p.id === id), 'NOT_PLAYING', 'Only people in this round can vote.');
    this.vote.choices[id] = choice;
    if (!this.settleVote(now)) this.commit([], now);
  }

  /** Ends the vote once more than half agree, everyone answered or time is up. A tie plays on, which disturbs the least. */
  settleVote(now) {
    if (!this.vote) return false;
    this.vote.players = this.vote.players.filter((id) => this.find(id)?.watching === 'next');
    if (!this.vote.players.length || this.phase !== 'playing') {
      this.vote = null;
      return false;
    }
    const choices = this.voters.map((p) => this.vote.choices[p.id]);
    const count = (choice) => choices.filter((c) => c === choice).length;
    const half = choices.length / 2;
    const isDecided = count('continue') > half || count('restart') > half || (choices.length > 0 && !choices.includes(undefined));
    if (!isDecided && now < this.vote.endsAt) return false;
    const { players } = this.vote;
    const isRestart = count('restart') > count('continue');
    this.vote = null;
    const events = [{ type: 'voteEnded', choice: isRestart ? 'restart' : 'continue' }];
    if (isRestart && this.readyPlayers.length >= minPlayers(this.rules, this.mode)) this.deal(now, events, this.round);
    else this.commit([...events, ...this.dealIn(players)], now);
    return true;
  }

  connect(player, now, type = 'returned') {
    const wasEmpty = this.emptySince !== null;
    player.connected = true;
    this.emptySince = null;
    if (this.leader === player.id) this.leaderAwaySince = null;
    if (wasEmpty) {
      // The round's clock stood still while nobody was here.
      if (this.roundEndsAt) this.roundEndsAt += Math.max(0, now - this.lastActive);
      this.restartTimer(now);
    }
    else this.adjustTimer(player.id, now);
    this.commit([{ type, player: player.id }], now);
    if (type === 'returned') this.offerSeat(player, now);
    return player;
  }

  disconnect(id, now) {
    const player = this.find(id);
    if (!player?.connected) return;
    player.connected = false;
    if (this.leader === id) this.leaderAwaySince = now;
    if (!this.connected.length) {
      this.emptySince = now;
      this.deadline = null;
    } else this.adjustTimer(id, now);
    this.commit([{ type: 'away', player: id }], now);
    this.settleVote(now);
  }

  leave(id, now, reason = 'left') {
    const player = this.find(id);
    if (!player) return;
    const { device, score, wins } = player;
    this.past = [...this.past.filter((p) => p.device !== device), { device, score, wins }].slice(-MAX_REMEMBERED);
    const events = this.dropFromGame(id, now);
    this.players = this.players.filter((p) => p.id !== id);
    if (this.leader === id) this.chooseLeader(events);
    if (!this.connected.length) this.emptySince ??= now;
    this.commit(events, now);
    this.settleVote(now);
    this.onRemoved(id, reason);
  }

  chooseLeader(events) {
    const next = this.connected.find((p) => p.id !== this.leader) ?? this.players.find((p) => p.id !== this.leader);
    this.leader = next?.id ?? null;
    this.leaderAwaySince = null;
    if (next) events.push({ type: 'leader', player: next.id });
  }

  // ---------- Leader controls ----------

  setup(id, change) {
    this.ensureLeader(id);
    const { surprise, reactions, ...rest } = change;
    if (reactions !== undefined) this.reactions = reactions;
    if (surprise !== undefined) this.surprise = surprise;
    if (rest.rules) {
      const { rules, problems } = checkRules(rest.rules);
      ensure(!problems.length, 'BAD_RULES', problems[0]?.message);
      rest.rules = rules;
    }
    const events = [];
    if (this.phase === 'playing') {
      if (Object.keys(rest).length) {
        this.nextSetup = { ...this.nextSetup, ...rest };
        events.push({ type: 'rulesNext' });
      }
    } else {
      Object.assign(this, rest);
      if (surprise !== undefined || rest.rules || rest.mode) this.drawSurprise();
    }
    this.commit(events);
  }

  drawSurprise() {
    const options = this.surprise && this.mode === 'rules' ? surprisesFor(this.rules).filter((s) => s.label !== this.surpriseLabel) : [];
    const chosen = options.length ? pick(options, this.rng) : null;
    this.surpriseLabel = chosen?.label ?? null;
    this.surpriseRules = chosen?.rules ?? null;
  }

  applyNextSetup() {
    if (!this.nextSetup) return;
    Object.assign(this, this.nextSetup);
    this.nextSetup = null;
    this.drawSurprise();
  }

  reorder(id, order) {
    this.ensureLeader(id);
    ensure(this.phase !== 'playing', 'NOT_NOW', 'Seats can change between rounds.');
    const isSame = order.length === this.players.length && new Set(order).size === order.length && order.every((p) => this.find(p));
    ensure(isSame, 'OUT_OF_DATE', 'Someone just joined or left. Try again.');
    this.players = order.map((p) => this.find(p));
    this.commit();
  }

  setWatching(id, on, now) {
    const player = this.find(id);
    if (on) {
      if (player.watching === 'choice') return;
      const events = this.dropFromGame(id, now);
      player.watching = 'choice';
      this.commit(events, now);
      this.settleVote(now);
      return;
    }
    ensure(this.seatsTaken < MAX_PLAYERS, 'ROOM_FULL', `All ${MAX_PLAYERS} seats are taken.`);
    if (!player.watching || player.watching === 'next') return;
    player.watching = this.phase === 'playing' ? 'next' : false;
    this.commit([], now);
    this.offerSeat(player, now);
  }

  remove(id, target, now) {
    this.ensureLeader(id);
    const player = this.find(target);
    ensure(player && target !== id, 'BAD_TARGET', 'Choose another player.');
    this.banned = [...this.banned, player.device].slice(-MAX_REMEMBERED);
    this.leave(target, now, 'removed');
  }

  giveLead(id, target) {
    this.ensureLeader(id);
    ensure(this.find(target)?.connected, 'BAD_TARGET', 'Choose someone who is connected.');
    this.leader = target;
    this.leaderAwaySince = null;
    this.commit([{ type: 'leader', player: target }]);
  }

  /** Returns the request with `player` filled in if accepted, for the socket layer to answer. */
  admit(id, requestId, yes, now) {
    this.ensureLeader(id);
    return this.settleRequest(requestId, yes, now);
  }

  settleRequest(requestId, yes, now) {
    const request = this.requests.find((r) => r.id === requestId);
    ensure(request, 'GONE', 'They are no longer waiting.');
    this.requests = this.requests.filter((r) => r !== request);
    if (!yes) {
      this.onUpdate([]);
      return { ...request, player: null };
    }
    this.banned = this.banned.filter((device) => device !== request.device);
    const seat = request.kind === 'return' ? this.find(request.playerId) : null;
    if (seat && !seat.connected) return { ...request, player: this.claim(seat, request.device, now) };
    return { ...request, player: this.addPlayer(request, now) };
  }

  // ---------- Playing ----------

  start(id, now) {
    this.ensureLeader(id);
    ensure(this.phase !== 'playing', 'NOT_NOW', 'A round is already running.');
    this.applyNextSetup();
    this.deal(now, [], this.round + 1);
  }

  get readyPlayers() {
    return this.players.filter((p) => p.connected && p.watching !== 'choice').slice(0, MAX_PLAYERS);
  }

  /** Starts a round with everyone who is here. Starting over keeps the same round number. */
  deal(now, events, round) {
    const ready = this.readyPlayers;
    const needed = minPlayers({ ...this.rules, ...this.surpriseRules }, this.mode);
    ensure(ready.length >= needed, 'NEED_PLAYERS', needed > 2 ? `Teams need at least ${needed} connected players.` : 'You need at least two connected players.');
    const playerIds = ready.map((p) => p.id);

    // Build the game first: if the cards don't work out, the room stays exactly as it was.
    const chosen = { ...this.rules, ...this.surpriseRules };
    const rules = this.mode === 'free' ? chosen : rulesForTable(chosen, playerIds.length);
    const game = this.mode === 'free'
      ? createTable({ playerIds, rules, removedKinds: this.removedKinds, rng: this.rng })
      : createGame({ playerIds, rules, rng: this.rng, starterId: this.nextStarter(playerIds), prompts: this.gatherPrompts(playerIds), usedPrompts: this.game?.usedPrompts ?? this.usedPrompts });

    if (this.matchWinners.length) this.players.forEach((p) => (p.score = 0));
    for (const player of this.players) if (player.watching !== 'choice') player.watching = playerIds.includes(player.id) ? false : 'next';
    Object.assign(this, { game, phase: 'playing', round, awards: [], matchWinners: [], lastStarter: game.turn, vote: null });
    this.roundDevices = ready.map((p) => p.device);
    this.startIntro(playerIds.length * rules.startingCards, now);
    const opensAt = this.isDealing(now) ? this.intro.opensAt : now;
    this.roundEndsAt = this.mode !== 'free' && rules.roundMinutes ? opensAt + rules.roundMinutes * 60_000 : null;
    this.restartTimer(now);
    this.commit([...events, { type: 'deal', starter: game.turn }], now);
  }

  /** Three, two, one, then one card at a time around the table. Moves open when the last card has landed. */
  startIntro(cardCount, now) {
    this.dealNumber += 1;
    if (!this.hasIntro) return;
    const perCard = Math.min(150, MAX_DEAL_MS / cardCount);
    const dealMs = Math.ceil(perCard * cardCount) + 500;
    this.intro = { perCard, dealMs, opensAt: now + COUNTDOWN_MS + dealMs };
  }

  isDealing(now) {
    return this.intro !== null && now < this.intro.opensAt;
  }

  nextStarter(playerIds) {
    if (this.round === 0 || this.rules.nextStarter === 'random') return undefined;
    if (this.rules.nextStarter === 'winner') return this.lastWinner;
    const from = this.players.findIndex((p) => p.id === this.lastStarter);
    const inOrder = [...this.players.slice(from + 1), ...this.players.slice(0, from + 1)];
    return inOrder.find((p) => playerIds.includes(p.id))?.id;
  }

  act(id, action, now) {
    ensure(this.game && this.phase === 'playing', 'NOT_PLAYING', 'No round is running.');
    ensure(!this.isDealing(now), 'DEALING', 'The cards are still being dealt.');
    const step = this.mode === 'free'
      ? applyTableAction(this.game, id, action, this.rng, { now })
      : applyAction(this.game, id, action, this.rng, { away: this.awayIds() });
    // Calling or catching doesn't give the current player extra time.
    this.advance(step, now, !['call', 'catch'].includes(action.type));
  }

  advance({ state, events }, now, resetsTimer = true) {
    const hadTurn = this.game.turn;
    this.game = state;
    if (state.result) this.finishRound();
    else if (resetsTimer || state.turn !== hadTurn || this.canOnlyDraw() !== this.drawsForThem) this.restartTimer(now);
    this.commit(events, now);
  }

  finishRound() {
    const { result } = this.game;
    this.usedPrompts = this.game.usedPrompts ?? this.usedPrompts;
    this.phase = 'results';
    this.roundEndsAt = null;
    this.vote = null;
    this.deadline = null;
    this.lastWinner = result.winners[0] ?? null;
    for (const id of result.winners) if (this.find(id)) this.find(id).wins += 1;
    if (this.game.mode === 'rules') {
      this.awards = pickAwards(this.game);
      if (this.game.rules.ending === 'points') {
        for (const [id, points] of Object.entries(result.points)) if (this.find(id)) this.find(id).score += points;
        this.matchWinners = matchWinners(Object.fromEntries(this.players.map((p) => [p.id, p.score])), this.game.rules.targetScore);
      }
    }
    this.applyNextSetup();
    this.drawSurprise();
  }

  dropFromGame(id, now) {
    if (this.phase !== 'playing') return [];
    const step = this.game.mode === 'free' ? leaveTable(this.game, id, this.rng) : leaveGame(this.game, id, this.rng);
    const hadTurn = this.game.turn;
    this.game = step.state;
    if (this.game.result) this.finishRound();
    else if (this.game.turn !== hadTurn) this.restartTimer(now);
    return [...step.events];
  }

  skip(id, target, now) {
    this.ensureLeader(id);
    ensure(!this.isDealing(now) && this.phase === 'playing' && this.game.turn === target, 'NOT_NOW', 'It isn’t their turn.');
    if (this.game.mode === 'free') this.advance(applyTableAction(this.game, target, { type: 'pass' }, this.rng, { now }), now);
    else this.advance(timeOut(this.game, this.rng), now);
  }

  endRound(id, now) {
    this.ensureLeader(id);
    ensure(this.phase === 'playing', 'NOT_NOW', 'No round is running.');
    if (this.game.mode === 'free') {
      this.advance(endTable(this.game), now);
      return;
    }
    Object.assign(this, { game: null, phase: 'lobby', deadline: null, roundEndsAt: null, vote: null, intro: null });
    for (const player of this.players) if (player.watching === 'next') player.watching = false;
    this.applyNextSetup();
    this.commit([{ type: 'stopped' }], now);
  }

  toLobby(id, now) {
    this.ensureLeader(id);
    ensure(this.phase === 'results', 'NOT_NOW', 'Finish the round first.');
    Object.assign(this, { game: null, phase: 'lobby' });
    for (const player of this.players) if (player.watching === 'next') player.watching = false;
    this.commit([], now);
  }

  // ---------- Time ----------

  /** Some moments have their own clock, whatever the turn timer says: doubting a card is quick, a dare takes a while. */
  phaseMs() {
    return PHASE_MS[this.game?.phase?.kind] ?? null;
  }

  canOnlyDraw() {
    return this.game.mode === 'rules' && this.game.rules.autoDraw > 0 && mustDraw(this.game);
  }

  restartTimer(now) {
    this.turnNumber += 1;
    const isRunning = this.phase === 'playing' && this.game.mode === 'rules' && this.connected.length > 0;
    const isHere = isRunning && this.find(this.game.turn)?.connected;
    this.drawsForThem = isRunning && this.canOnlyDraw();
    const limits = isRunning ? [this.game.rules.turnSeconds, this.drawsForThem ? this.game.rules.autoDraw : 0].filter(Boolean) : [];
    const full = (isRunning && this.phaseMs()) || (limits.length ? Math.min(...limits) * 1000 : 0);
    this.turnLimit = full;
    const from = this.isDealing(now) ? this.intro.opensAt : now;
    this.turnStartsAt = from;
    // A doubted card is for the others to settle, so it doesn't matter whether its player is still here.
    this.wasAway = isRunning && !isHere && this.game.phase.kind !== 'doubt';
    this.graceEndsAt = null;
    this.turnEndsAt = full ? from + full : null;
    this.turnMs = !this.wasAway ? full : full ? Math.min(full, AWAY_TURN_MS) : AWAY_TURN_WITHOUT_TIMER_MS;
    this.deadline = isRunning && (full || this.wasAway) ? from + this.turnMs : null;
  }

  /** The player whose turn it is just left or came back: wait less for them, or give them time to look at the table. */
  adjustTimer(id, now) {
    if (this.phase !== 'playing' || this.game.mode !== 'rules' || this.game.turn !== id || this.game.phase.kind === 'doubt') return;
    const endsAt = this.turnEndsAt;
    if (!this.find(id).connected) {
      this.wasAway = true;
      const wait = endsAt ? AWAY_TURN_MS : AWAY_TURN_WITHOUT_TIMER_MS;
      this.deadline = Math.min(this.deadline ?? Infinity, Math.max(now, this.intro?.opensAt ?? 0) + wait);
    } else {
      // Only the first return gives extra time, so dropping out again and again can't hold up the table.
      this.graceEndsAt ??= now + RETURN_TURN_MS;
      this.deadline = endsAt && Math.max(endsAt, this.graceEndsAt);
    }
    this.turnNumber += 1; // Phones restart their bar only for a new number.
    this.turnMs = Math.max(this.turnLimit, this.deadline ? this.deadline - now : 0);
  }

  /** When tick() next has something to do, or null. Lets the server sleep in between. */
  nextWake(roomLifeMs) {
    const times = [this.deadline, this.vote?.endsAt ?? null];
    if (this.roundEndsAt && this.phase === 'playing' && this.connected.length) times.push(this.roundEndsAt);
    if (this.leaderAwaySince !== null && this.connected.length) times.push(this.leaderAwaySince + LEADER_AWAY_MS);
    if (this.game?.mode === 'free' && this.phase === 'playing') times.push(...this.game.requests.map((r) => r.expires));
    if (!this.connected.length) {
      times.push(this.lastActive + roomLifeMs);
      if (this.requests.length && this.emptySince !== null) times.push(this.emptySince + LEADER_AWAY_MS);
    }
    const real = times.filter((time) => time !== null);
    return real.length ? Math.min(...real) : null;
  }

  /** Does whatever is due. Returns the requests that were settled automatically. */
  tick(now) {
    if (this.roundEndsAt && this.phase === 'playing' && this.connected.length && now >= this.roundEndsAt) {
      this.roundEndsAt = null;
      this.advance(startFinalLap(this.game), now, false);
    }
    if (this.deadline !== null && now >= this.deadline) {
      this.advance(timeOut(this.game, this.rng, { isAbsent: this.wasAway, drawsForThem: this.drawsForThem, isMissed: true }), now);
    }
    this.settleVote(now);
    if (this.leaderAwaySince !== null && this.connected.length && now - this.leaderAwaySince >= LEADER_AWAY_MS) {
      const events = [];
      this.chooseLeader(events);
      this.commit(events, now);
    }
    if (this.phase === 'playing' && this.game.mode === 'free') {
      const step = expireRequests(this.game, now);
      if (step.events.length) this.advance(step, now);
    }
    if (!this.requests.length || !this.canClaimFreely(now)) return [];
    const returning = this.requests.find((r) => r.kind === 'return');
    return returning ? [this.settleRequest(returning.id, true, now)] : [];
  }

  /** Remembers recent message IDs, so a repeated tap or resend counts once, even after a restart. */
  isRepeat(id, messageId) {
    const player = this.find(id);
    if (player.seen.includes(messageId)) return true;
    player.seen = [...player.seen, messageId].slice(-REMEMBERED_MOVES);
    return false;
  }
}
