/** Light-hearted awards after a round. Each one comes from what really happened. */
export function pickAwards(state) {
  const { stats, result, players } = state;
  const winner = result.winners[0];
  const best = (key, minimum) => {
    const top = Math.max(0, ...players.map((p) => stats[p.id][key]));
    const holders = players.filter((p) => stats[p.id][key] === top);
    return top >= minimum && holders.length === 1 ? { player: holders[0].id, value: top } : null;
  };
  const awards = [];
  const add = (title, found, detail) => found && awards.push({ title, player: found.player, detail: detail(found.value) });

  const winnerPeak = winner ? stats[winner].maxHand : 0;
  if (winnerPeak >= state.rules.startingCards + 4) {
    awards.push({ title: 'Biggest comeback', player: winner, detail: `Won after holding ${winnerPeak} cards` });
  }
  add('Stack survivor', best('biggestPenalty', 4), (n) => `Took ${n} cards in one go`);
  add('Stack master', best('stacked', 2), (n) => `Passed on ${n} penalties`);
  add('Eagle eye', best('catches', 1), (n) => `Caught ${n} forgotten ${n === 1 ? 'call' : 'calls'}`);
  add('Spin doctor', best('reverses', 3), (n) => `Reversed ${n} times`);
  add('Fearless', best('dares', 1), (n) => `Finished ${n} ${n === 1 ? 'challenge' : 'challenges'}`);
  add('Poker face', best('lies', 1), (n) => `Got away with ${n} ${n === 1 ? 'lie' : 'lies'}`);
  add('Card collector', best('drawn', 10), (n) => `Drew ${n} cards in total`);
  return awards.slice(0, 3);
}
