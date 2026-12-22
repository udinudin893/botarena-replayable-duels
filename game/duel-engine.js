// BotArena duel engine: sealed-bid delivery orders, fully deterministic.
// A bot is a function (visibleState) => integer bid, or null to pass.
// visibleState: { orderIndex, ordersLeft, size, ceiling, cost, capacityLeft,
//                 score, opponentScore, seat, seed }

export const ORDERS_PER_DUEL = 30;
export const START_CAPACITY = 24;
export const COST_PER_UNIT = 3;

// mulberry32: small seeded PRNG, same seed => same order sequence everywhere.
export function seededRandom(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function ordersForSeed(seed) {
  const rand = seededRandom(seed);
  const orders = [];
  for (let i = 0; i < ORDERS_PER_DUEL; i++) {
    const size = 1 + Math.floor(rand() * 5); // 1..5 capacity units
    const ceiling = 8 + Math.floor(rand() * 21); // pays at most 8..28 points
    orders.push({ size, ceiling });
  }
  return orders;
}

function clampBid(bid, state) {
  if (bid === null || bid === undefined) return null;
  if (!Number.isInteger(bid)) return null;
  if (bid <= state.cost) return null; // must be above cost
  if (bid > state.ceiling) return null; // must not exceed the ceiling
  if (state.size > state.capacityLeft) return null; // not enough capacity
  return bid;
}

// One playing of an order sequence. Seat 0 wins equal bids (fixed seat priority,
// shown in the UI). Returns the full move-by-move log.
export function playSequence(botSeat0, botSeat1, orders, seed) {
  const bots = [botSeat0, botSeat1];
  const capacity = [START_CAPACITY, START_CAPACITY];
  const score = [0, 0];
  const moves = [];
  orders.forEach((order, i) => {
    const cost = COST_PER_UNIT * order.size;
    const bids = bots.map((bot, seat) => {
      const state = {
        orderIndex: i,
        ordersLeft: orders.length - i,
        size: order.size,
        ceiling: order.ceiling,
        cost,
        capacityLeft: capacity[seat],
        score: score[seat],
        opponentScore: score[1 - seat],
        seat,
        seed,
      };
      let raw = null;
      try { raw = bot.decide(state); } catch { raw = null; }
      return { raw: raw ?? null, valid: clampBid(raw, state) };
    });
    let winner = null;
    let reason;
    const [a, b] = bids;
    if (a.valid === null && b.valid === null) {
      reason = 'No valid bid: the order goes to nobody.';
    } else if (b.valid === null || (a.valid !== null && a.valid < b.valid)) {
      winner = 0;
      reason = b.valid === null
        ? `Only ${botSeat0.name} bid validly, so ${botSeat0.name} takes it.`
        : `${botSeat0.name} bid lower (${a.valid} < ${b.valid}) and wins.`;
    } else if (a.valid === null || b.valid < a.valid) {
      winner = 1;
      reason = a.valid === null
        ? `Only ${botSeat1.name} bid validly, so ${botSeat1.name} takes it.`
        : `${botSeat1.name} bid lower (${b.valid} < ${a.valid}) and wins.`;
    } else {
      winner = 0;
      reason = `Equal bids at ${a.valid}: seat 1 priority gives it to ${botSeat0.name}.`;
    }
    let profit = 0;
    if (winner !== null) {
      profit = bids[winner].valid - cost;
      capacity[winner] -= order.size;
      score[winner] += profit;
    }
    moves.push({
      order: i + 1, size: order.size, ceiling: order.ceiling, cost,
      bids: [a.valid, b.valid], rawBids: [a.raw, b.raw],
      winner, profit, reason,
      capacityAfter: [...capacity], scoreAfter: [...score],
    });
  });
  return { moves, score: [...score], capacityLeft: [...capacity] };
}

// A duel: the same order sequence played twice with the seats swapped.
export function runDuel(botA, botB, seed) {
  const orders = ordersForSeed(seed);
  const leg1 = playSequence(botA, botB, orders, seed);
  const leg2 = playSequence(botB, botA, orders, seed);
  const totalA = leg1.score[0] + leg2.score[1];
  const totalB = leg1.score[1] + leg2.score[0];
  const log = {
    format: 'botarena-duel/v1',
    seed,
    botA: botA.id, botB: botB.id,
    seatPriority: 'seat 1 (first named in each leg) wins equal bids',
    orders,
    legs: [
      { seat0: botA.id, seat1: botB.id, moves: leg1.moves, score: leg1.score },
      { seat0: botB.id, seat1: botA.id, moves: leg2.moves, score: leg2.score },
    ],
    totals: { [botA.id]: totalA, [botB.id]: totalB },
    winner: totalA === totalB ? null : totalA > totalB ? botA.id : botB.id,
  };
  log.hash = duelLogHash(log);
  return log;
}

// Short stable hash of the duel log (FNV-1a over its canonical JSON).
export function duelLogHash(log) {
  const { hash, ...rest } = log;
  const text = JSON.stringify(rest);
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}

export function exportDuelLogJson(log) {
  return JSON.stringify(log, null, 2);
}

export function importDuelLogJson(text) {
  const log = JSON.parse(text);
  if (log.format !== 'botarena-duel/v1') throw new Error('Not a botarena-duel/v1 log.');
  if (duelLogHash(log) !== log.hash) throw new Error('Log hash mismatch: the log was edited.');
  return log;
}

// ---- Built-in reference bots (deterministic) ----

function marginBid(state, margin) {
  const bid = state.cost + margin;
  return bid <= state.ceiling && state.size <= state.capacityLeft ? bid : null;
}

export const BUILTIN_BOTS = [
  {
    id: 'sprint', name: 'Sprint', version: 'v1',
    blurb: 'Bids cost + 1 to win volume; passes when the ceiling leaves no profit.',
    decide: (s) => marginBid(s, 1),
  },
  {
    id: 'marge', name: 'Marge', version: 'v1',
    blurb: 'Bids for margin: cost + 6, only on orders that can pay it.',
    decide: (s) => marginBid(s, 6),
  },
  {
    id: 'taktik', name: 'Taktik', version: 'v2',
    blurb: 'Adapts margin to remaining capacity and orders left; spends capacity late.',
    decide: (s) => {
      const pressure = s.capacityLeft / Math.max(1, s.ordersLeft);
      const margin = pressure > 1.2 ? 2 : pressure > 0.7 ? 4 : 7;
      return marginBid(s, margin);
    },
  },
  {
    id: 'taktik-v1', name: 'Taktik', version: 'v1',
    blurb: 'Older Taktik: fixed margin of 4, no endgame spend-down.',
    decide: (s) => marginBid(s, 4),
  },
  {
    id: 'zufall-fix', name: 'Zufall-fix', version: 'v1',
    blurb: 'Seeded pseudo-random margin between 1 and 9, same seed same bids.',
    decide: (s) => {
      const rand = seededRandom(s.seed * 7919 + s.orderIndex * 104729 + s.seat * 31);
      return marginBid(s, 1 + Math.floor(rand() * 9));
    },
  },
  {
    id: 'sparfuchs', name: 'Sparfuchs', version: 'v1',
    blurb: 'Hoards capacity for small, rich orders; skips size 4-5 unless ceiling is high.',
    decide: (s) => {
      if (s.size >= 4 && s.ceiling < 24) return null;
      return marginBid(s, s.size <= 2 ? 3 : 5);
    },
  },
];

export function botById(id) {
  return BUILTIN_BOTS.find((b) => b.id === id) ?? BUILTIN_BOTS[0];
}

// Round-robin: every pair duels once (a duel already swaps seats).
export function runLeaderboard(bots, seed) {
  const rows = bots.map((bot) => ({
    id: bot.id, name: `${bot.name} ${bot.version}`,
    wins: 0, draws: 0, losses: 0, leaguePoints: 0, totalScore: 0, duels: 0,
  }));
  const byId = Object.fromEntries(rows.map((r) => [r.id, r]));
  for (let i = 0; i < bots.length; i++) {
    for (let j = i + 1; j < bots.length; j++) {
      const log = runDuel(bots[i], bots[j], seed + i * 100 + j);
      const a = byId[bots[i].id], b = byId[bots[j].id];
      a.duels++; b.duels++;
      a.totalScore += log.totals[bots[i].id];
      b.totalScore += log.totals[bots[j].id];
      if (log.winner === null) {
        a.draws++; b.draws++; a.leaguePoints++; b.leaguePoints++;
      } else if (log.winner === bots[i].id) {
        a.wins++; b.losses++; a.leaguePoints += 3;
      } else {
        b.wins++; a.losses++; b.leaguePoints += 3;
      }
    }
  }
  rows.forEach((r) => { r.averageScore = r.duels ? (r.totalScore / r.duels).toFixed(1) : '0.0'; });
  return rows.sort((x, y) => y.leaguePoints - x.leaguePoints || y.totalScore - x.totalScore);
}

// Version X vs version Y against the same opponents on the same seeds.
export function compareVersions(botX, botY, opponents, seeds) {
  const matches = [];
  let xTotal = 0, yTotal = 0;
  for (const opponent of opponents) {
    for (const seed of seeds) {
      const logX = runDuel(botX, opponent, seed);
      const logY = runDuel(botY, opponent, seed);
      const scoreX = logX.totals[botX.id];
      const scoreY = logY.totals[botY.id];
      xTotal += scoreX; yTotal += scoreY;
      const changedOrders = [];
      logX.legs.forEach((leg, legIndex) => {
        leg.moves.forEach((move, moveIndex) => {
          const other = logY.legs[legIndex].moves[moveIndex];
          const winnerX = move.winner === null ? 'none' : leg.seat0 === botX.id
            ? (move.winner === 0 ? 'version' : 'opponent')
            : (move.winner === 1 ? 'version' : 'opponent');
          const winnerY = other.winner === null ? 'none' : logY.legs[legIndex].seat0 === botY.id
            ? (other.winner === 0 ? 'version' : 'opponent')
            : (other.winner === 1 ? 'version' : 'opponent');
          if (winnerX !== winnerY) {
            changedOrders.push({
              leg: legIndex + 1, order: move.order, size: move.size, ceiling: move.ceiling,
              before: winnerX, after: winnerY,
            });
          }
        });
      });
      matches.push({ opponent: opponent.id, seed, scoreX, scoreY, diff: scoreY - scoreX, changedOrders });
    }
  }
  return { matches, xTotal, yTotal, diff: yTotal - xTotal };
}
