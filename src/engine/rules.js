/**
 * The one list of House Rules: used by the server to check settings and by the screens to show them.
 * To add a rule: add one entry here, use it in game.js, and add a test named after it.
 * This file must stay free of Node-only code because phones load it too.
 */
export const RULE_GROUPS = [
  { key: 'basics', label: 'Basics' },
  { key: 'stacking', label: 'Stacking' },
  { key: 'drawing', label: 'Drawing' },
  { key: 'special', label: 'Special actions' },
  { key: 'twists', label: 'Teams, dares and bluffing' },
  { key: 'ending', label: 'Ending' },
];

const choice = (group, key, label, help, fallback, options) => ({ type: 'choice', group, key, label, help, fallback, options });
const toggle = (group, key, label, help, fallback) => ({ type: 'toggle', group, key, label, help, fallback });
const number = (group, key, label, help, fallback, min, max, zeroLabel) => ({ type: 'number', group, key, label, help, fallback, min, max, zeroLabel });

export const RULES = [
  number('basics', 'startingCards', 'Starting cards', 'How many cards everyone gets.', 7, 1, 25),
  choice('basics', 'deck', 'Deck', 'Which cards you play with.', 'classic', [
    ['classic', 'Classic'], ['brutal', 'Brutal'], ['twosided', 'Two-Sided'],
    ['teams', 'Team Up'], ['dare', 'Truth or Dare'], ['bluff', 'Bluff'], ['power', 'Power Up'],
  ]),
  choice('basics', 'turnSeconds', 'Turn timer', 'How long each player has to play or draw.', 47, [
    [0, 'Off'], [15, '15 seconds'], [30, '30 seconds'], [37, '37 seconds'], [47, '47 seconds'], [57, '57 seconds'], [60, '60 seconds'], [67, '67 seconds'],
  ]),
  choice('basics', 'autoDraw', 'Draw for me when nothing fits', 'If none of your cards can be played, one is drawn for you. It costs nothing extra.', 17, [
    [0, 'Off'], [10, 'After 10 seconds'], [17, 'After 17 seconds'], [25, 'After 25 seconds'],
  ]),
  number('basics', 'timeoutPenalty', 'Out of time', 'Extra cards for not playing or drawing in time. Never for someone who lost connection.', 2, 0, 10, 'Draw one and pass'),
  number('basics', 'missedTurns', 'Stop after missed turns', 'Letting the timer run out this many times in a row ends the round for that player. Any move starts the count again.', 5, 0, 20, 'Never'),
  toggle('basics', 'smallTable', 'Longer rounds for 2 or 3 players', 'Two players get 4 more cards and three get 2 more. With a knockout limit, the limit goes up instead.', true),
  choice('basics', 'roundMinutes', 'Final lap', 'After this long, everyone gets about two more turns. Then the smallest hand wins.', 15, [
    [0, 'Never, play to the end'], [10, 'After 10 minutes'], [15, 'After 15 minutes'], [20, 'After 20 minutes'], [30, 'After 30 minutes'],
  ]),
  choice('basics', 'midJoin', 'When someone joins mid-game', 'Newcomers get the average number of cards, plus one.', 'vote', [
    ['vote', 'The table votes'], ['deal', 'Deal them in'], ['wait', 'They wait for the next round'],
  ]),
  choice('basics', 'nextStarter', 'Who starts the next round', 'The first round always starts with a random player.', 'winner', [
    ['winner', 'The winner'], ['next', 'The next player'], ['random', 'Someone random'],
  ]),

  choice('stacking', 'stacking', 'Stack draw cards', 'Pass a penalty on by adding your own draw card.', 'off', [
    ['off', 'No stacking'], ['same', 'Same only: +2 on +2'], ['higher', 'Same or higher: +4 on +2'], ['any', 'Any draw card on any other'],
  ]),
  number('stacking', 'maxPenalty', 'Biggest penalty', 'A stack stops growing here.', 0, 0, 100, 'No limit'),
  toggle('stacking', 'penaltySkips', 'Penalty also skips you', 'After taking a penalty, your turn is over.', true),

  choice('drawing', 'emptyPile', 'When the draw pile runs out', 'Where new cards come from.', 'fresh', [
    ['fresh', 'Add a fresh deck'], ['shuffle', 'Shuffle the played cards'],
  ]),
  choice('drawing', 'drawMode', 'When you can’t play', 'Draw a single card, or keep drawing until one fits.', 'one', [
    ['one', 'Draw one'], ['until', 'Draw until you can play'],
  ]),
  toggle('drawing', 'playDrawn', 'Play the card you just drew', 'If it fits, you may play it straight away.', true),
  toggle('drawing', 'drawWhenPlayable', 'Draw even if you can play', 'Keep a good card secret by drawing instead.', true),

  toggle('special', 'jumpIn', 'Jump in', 'Play an identical card at any time, even out of turn.', false),
  toggle('special', 'sevenSwap', '7 swaps hands', 'Play a 7 to swap hands with anyone.', false),
  toggle('special', 'zeroPass', '0 passes hands', 'Play a 0 and everyone passes their hand along.', false),
  toggle('special', 'multiPlay', 'Play identical cards together', 'For example, two teal 5s in one go.', false),
  choice('special', 'wildDraw', 'Wild draw cards', 'With challenges, playing one while holding the active colour is a bluff you can be caught on.', 'anytime', [
    ['anytime', 'Play any time'], ['challenge', 'Can be challenged'],
  ]),
  number('special', 'lastCardPenalty', 'Forgot to call “Last card!”', 'Cards you draw if someone catches you.', 2, 0, 10, 'No call needed'),
  choice('special', 'catchUntil', 'Time to catch someone', 'How long others can catch a forgotten call.', 'next', [
    ['next', 'Until the next player moves'], ['own', 'Until their next turn'],
  ]),

  toggle('twists', 'teams', 'Play in teams', 'Partners sit across from each other and win together. Needs 4 or more players; with an odd number, one team has three.', false),
  choice('twists', 'dares', 'Dare cards offer', 'Used with the Truth or Dare deck.', 'both', [
    ['both', 'A truth or a dare'], ['truth', 'Only truths'], ['dare', 'Only dares'],
  ]),
  number('twists', 'liePenalty', 'Caught lying, or wrong about it', 'Cards drawn by whoever was wrong. Used with the Bluff deck.', 1, 1, 10),

  choice('ending', 'ending', 'The round ends when', 'Choose how a round is won.', 'first', [
    ['first', 'Someone finishes'], ['last', 'Only one player is left'], ['points', 'Someone finishes, and points count'],
  ]),
  number('ending', 'targetScore', 'Points to win the match', 'Only used when points count.', 500, 50, 5000),
  number('ending', 'actionPoints', 'Points for an action card', 'Left in a loser’s hand.', 20, 0, 200),
  number('ending', 'wildPoints', 'Points for a wild card', 'Left in a loser’s hand.', 50, 0, 200),
  toggle('ending', 'finishOnAction', 'Finish on any card', 'Turn off to allow only a number as the last card.', true),
  number('ending', 'knockout', 'Knocked out at', 'Holding this many cards puts you out of the round.', 0, 0, 100, 'Never'),
];

export const DEFAULT_RULES = Object.fromEntries(RULES.map((rule) => [rule.key, rule.fallback]));

function isAllowed(rule, value) {
  if (rule.type === 'toggle') return typeof value === 'boolean';
  if (rule.type === 'choice') return rule.options.some(([option]) => option === value);
  return Number.isInteger(value) && value >= rule.min && value <= rule.max;
}

/** Returns { rules, problems }. `problems` lists messages by rule key; an empty list means it is fine. */
export function checkRules(input = {}) {
  const problems = [];
  const known = new Set(RULES.map((rule) => rule.key));
  for (const key of Object.keys(input)) {
    if (!known.has(key)) problems.push({ key, message: 'This rule doesn’t exist.' });
  }
  const rules = { ...DEFAULT_RULES };
  for (const rule of RULES) {
    if (!Object.hasOwn(input, rule.key)) continue;
    if (isAllowed(rule, input[rule.key])) rules[rule.key] = input[rule.key];
    else problems.push({ key: rule.key, message: `${rule.label}: that value isn’t allowed.` });
  }
  if (rules.knockout > 0 && rules.knockout <= rules.startingCards) {
    problems.push({ key: 'knockout', message: `Knockout must be more than the ${rules.startingCards} starting cards.` });
  }
  if (rules.deck === 'teams' && !rules.teams) problems.push({ key: 'deck', message: 'The Team Up deck needs “Play in teams” turned on.' });
  if (rules.teams && rules.ending === 'last') problems.push({ key: 'ending', message: 'With teams, the round ends when a whole team is out of cards. Choose another ending.' });
  return { rules, problems };
}

const EXTRA_CARDS = { 2: 4, 3: 2 };
const EXTRA_LIMIT = { 2: 15, 3: 10 };

/**
 * What a table of this size really plays with. Two or three players finish the usual 7 cards in a couple of minutes, so
 * they start with more. More cards would only knock people out sooner, so with a knockout limit that goes up instead.
 * Very small hands are left alone: whoever picks 3 cards wants a quick round.
 */
export function rulesForTable(rules, playerCount) {
  if (!rules.smallTable || !EXTRA_CARDS[playerCount] || rules.startingCards < 5) return rules;
  if (rules.knockout) return { ...rules, knockout: rules.knockout + EXTRA_LIMIT[playerCount] };
  return { ...rules, startingCards: Math.min(25, rules.startingCards + EXTRA_CARDS[playerCount]) };
}

/** The rules that differ from the defaults, in words. Shown to everyone before a round. */
export function describeRules(rules) {
  return RULES.filter((rule) => rule.key !== 'deck' && rules[rule.key] !== rule.fallback).map((rule) => {
    const value = rules[rule.key];
    if (rule.type === 'toggle') return `${rule.label}: ${value ? 'yes' : 'no'}`;
    if (rule.type === 'choice') return `${rule.label}: ${rule.options.find(([option]) => option === value)[1]}`;
    return `${rule.label}: ${value === 0 && rule.zeroLabel ? rule.zeroLabel : value}`;
  });
}
