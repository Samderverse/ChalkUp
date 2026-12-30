// UK pub rules. No drawing in here: judge() takes what happened in a shot and updates the frame.
export function newFrame(names, breaker = 0, carryBlack = false) {
  return { names, colour: [null, null], turn: breaker, shots: 1, free: false, isBreak: true, hand: true, over: false, winner: -1, reason: '', carryBlack };
}
export const other = c => c === 'red' ? 'yellow' : 'red';
export const leftOf = (balls, c) => balls.reduce((n, b) => n + (b.on && b.kind === c ? 1 : 0), 0);
export function targets(f, balls) { // what the player may hit first
  const c = f.colour[f.turn];
  if (c && !leftOf(balls, c)) return f.free ? ['black', other(c)] : ['black'];
  return !c || f.free ? ['red', 'yellow'] : [c];
}
export const wants = (f, balls) => { const c = f.colour[f.turn]; return !c ? ['red', 'yellow'] : leftOf(balls, c) ? [c] : ['black']; };

const visits = (f, balls, i) => { const c = f.colour[i]; return c && !leftOf(balls, c) && !f.carryBlack ? 1 : 2; };
// Out of time: a foul, two shots to the other player from where the cue ball lies
export function timeFoul(f, balls) {
  const op = 1 - f.turn; f.turn = op; f.free = true; f.shots = visits(f, balls, op);
  return { foul: 'Time foul', msg: `Out of time. ${f.shots === 2 ? 'Two shots' : 'One shot on the black'} to ${f.names[op] === 'You' ? 'you' : f.names[op]}.` };
}

const plural = { red: 'reds', yellow: 'yellows' };
// shot: { first: kind hit first or null, potted: [kinds], cueIn: bool }. balls: the table after the shot.
export function judge(f, shot, balls) {
  const me = f.turn, op = 1 - me, N = f.names, col = f.colour[me];
  const is = i => N[i] === 'You' ? 'You’re' : `${N[i]} is`, to = i => N[i] === 'You' ? 'you' : N[i];
  const got = k => shot.potted.filter(x => x === k).length;
  const onBlack = !!col && leftOf(balls, col) + got(col) === 0;
  const r = { foul: '', pots: 0, msg: '', rerack: false, claimed: false };

  if (got('black') && f.isBreak) { r.rerack = true; r.msg = 'Black off the break. Rack them up again.'; return r; }

  if (shot.cueIn) r.foul = 'In-off';
  else if (!shot.first) r.foul = 'Missed everything';
  else if (!f.isBreak || col) {
    if (shot.first === 'black' && !onBlack) r.foul = 'Hit the black first';
    else if (col && !f.free && shot.first !== (onBlack ? 'black' : col)) r.foul = 'Hit the wrong ball first';
  }
  if (!r.foul && col && !f.free && got(other(col))) r.foul = 'Potted the wrong colour';

  if (got('black')) {
    f.over = true;
    if (onBlack && !r.foul) { f.winner = me; f.reason = 'Black down, frame won.'; }
    else { f.winner = op; f.reason = onBlack ? `${r.foul} on the black.` : 'Black went down too early.'; }
    r.msg = f.reason; return r;
  }
  const wasBreak = f.isBreak; f.isBreak = false; f.hand = false;
  if (r.foul) {
    f.turn = op; f.free = true; f.shots = visits(f, balls, op); f.hand = shot.cueIn;
    r.msg = `${r.foul}. ${f.shots === 2 ? 'Two shots' : 'One shot on the black'} to ${to(op)}.`;
    return r;
  }
  // Colours are only decided by a pot after the break. Whatever drops off the break, the table stays open.
  if (!col && !wasBreak && (got('red') > 0) !== (got('yellow') > 0)) {
    const c = got('red') ? 'red' : 'yellow'; f.colour[me] = c; f.colour[op] = other(c); r.claimed = true;
    r.msg = `${is(me)} on ${plural[c]}.`;
  }
  const mine = f.colour[me];
  r.pots = mine ? got(mine) : got('red') + got('yellow');
  f.free = false;
  if (r.pots) {
    f.shots = 1; // potting on the free shot uses it up: the extra shot never carries over
    if (mine && !leftOf(balls, mine)) { r.msg = `${is(me)} on the black.`; }
    else if (!mine) r.msg = wasBreak ? 'Something down off the break. Still an open table.' : 'One of each. Still an open table.';
    return r;
  }
  if (--f.shots > 0) { r.msg = 'One shot left.'; return r; }
  f.turn = op; f.shots = 1;
  return r;
}
