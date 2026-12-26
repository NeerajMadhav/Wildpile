/**
 * Turns a room into what ONE player may see. This is the only place that builds game data for phones.
 * Never add: other players' cards, the draw pile, the hidden side of a card, seat keys or device IDs.
 */
import { faceOf, topCard } from '../engine/deck.js';
import { legalMoves } from '../engine/game.js';

const cardOf = (table, id) => ({ id, ...faceOf(table, id) });

function viewOfGame(game, viewer, away) {
  const isRules = game.mode === 'rules';
  const { table, phase, penalty } = game;
  const top = topCard(table);
  return {
    mode: game.mode,
    side: table.side,
    top: top ? cardOf(table, top) : null,
    under: table.discard.slice(-3, -1).map((id) => cardOf(table, id)),
    pile: table.draw.length,
    discards: table.discard.length,
    color: game.color,
    direction: game.direction,
    turn: game.turn,
    finished: game.finished,
    result: game.result,
    moves: game.moves,
    ...(isRules
      ? {
          phase: phase.kind,
          lapLeft: game.lapLeft ?? null,
          missed: game.players.find((p) => p.id === viewer)?.missed ?? 0, // The viewer's own missed turns in a row.
          limits: { startingCards: game.rules.startingCards, knockout: game.rules.knockout }, // A small table plays with more.
          // Never the card itself, only what its player says it is.
          claim: game.claim && { player: game.claim.player, face: game.claim.face },
          dare: ['dare', 'doing'].includes(phase.kind) ? { by: phase.by, count: phase.count, prompt: phase.prompt ?? null } : null,
          aim: phase.kind === 'aim' ? phase.count : null,
          penalty: penalty && { total: penalty.total, untilColor: Boolean(penalty.untilColor), canChallenge: Boolean(penalty.challenge) },
        }
      : {
          marker: game.marker,
          canFlip: game.deck === 'twosided',
          canUndo: game.undo && { player: game.undo.player, label: game.undo.label },
          canTakeBack: game.lastPlay?.player === viewer && game.lastPlay.card === top,
          requests: game.requests.map(({ id, kind, from, to, label, needs }) => ({ id, kind, from, to, label, asksYou: needs.includes(viewer) })),
        }),
    legal: isRules ? legalMoves(game, viewer, { away }) : null,
  };
}

/** Everyone sees how far the vote is, but not who chose what. */
function voteView({ vote, voters }, viewer) {
  return { players: vote.players, voted: voters.filter((p) => vote.choices[p.id]).length, total: voters.length, mine: vote.choices[viewer] ?? null, asksYou: voters.some((p) => p.id === viewer) };
}

/**
 * The time left. Drawing for someone comes sooner than the normal limit, but only they may know that:
 * a shorter bar would tell everyone else that none of their cards fit.
 */
function timerView(room, viewer, now) {
  if (!room.deadline) return null;
  const isMine = room.game?.turn === viewer;
  const turn = room.turnNumber;
  if (!room.drawsForThem || room.wasAway || isMine) {
    return { remaining: Math.max(0, room.deadline - now), total: room.turnMs, turn, drawsForMe: isMine && room.drawsForThem };
  }
  const usual = room.game.rules.turnSeconds * 1000;
  return usual ? { remaining: Math.max(0, room.turnStartsAt + usual - now), total: usual, turn, drawsForMe: false } : null;
}

const countPrompts = (room, kind) => room.players.reduce((sum, p) => sum + (p.prompts?.[kind].length ?? 0), 0);

/** Split into sections, so only the ones that changed need to be sent. */
export function viewFor(room, viewer, now) {
  const { game } = room;
  const inGame = game?.players.find((p) => p.id === viewer);
  const isLeader = room.leader === viewer;
  const me = room.find(viewer);
  return {
    room: {
      code: room.code, phase: room.phase, leader: room.leader, round: room.round, mode: room.mode, label: room.label,
      rules: room.rules, nextRules: room.nextSetup ? 'changed' : null, note: room.note, removedKinds: room.removedKinds, reactions: room.reactions,
      surprise: room.surprise, surpriseLabel: room.surpriseLabel, surpriseRules: room.surpriseRules, awards: room.awards, matchWinners: room.matchWinners,
      isSaved: room.isSaved,
      prompts: { truth: countPrompts(room, 'truth'), dare: countPrompts(room, 'dare') },
      vote: room.vote && voteView(room, viewer),
      requests: isLeader ? room.requests.map(({ id, name, kind }) => ({ id, name, kind })) : [],
    },
    players: room.players.map((p) => {
      const seat = game?.players.find((g) => g.id === p.id);
      return {
        id: p.id, name: p.name, avatar: p.avatar, connected: p.connected, watching: p.watching, score: p.score, wins: p.wins,
        cards: seat ? seat.hand.length : null, status: seat?.status ?? null,
        called: Boolean(seat?.called && seat.hand.length === 1), team: seat?.team ?? null, power: seat?.power ?? null,
      };
    }),
    // Only your own: what the others wrote stays a surprise.
    prompts: { truths: me?.prompts?.truth ?? [], dares: me?.prompts?.dare ?? [] },
    game: game ? viewOfGame(game, viewer, room.awayIds()) : null,
    hand: inGame ? inGame.hand.map((id) => cardOf(game.table, id)) : [],
    timer: timerView(room, viewer, now),
    // The countdown and dealing before a round. Phones run it on their own clock from here.
    intro: room.intro && now < room.intro.opensAt
      ? { remaining: room.intro.opensAt - now, dealMs: room.intro.dealMs, perCard: room.intro.perCard, round: room.dealNumber }
      : null,
  };
}
