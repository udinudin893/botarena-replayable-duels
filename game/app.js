import {
  BUILTIN_BOTS, botById, runDuel, runLeaderboard, compareVersions,
  exportDuelLogJson, importDuelLogJson,
} from './duel-engine.js';

const screenEl = document.getElementById('screen');
const params = new URLSearchParams(location.search);
const state = {
  screen: params.get('screen') || 'arena',
  botA: 'taktik', botB: 'sprint', seed: 42,
  leg: 0, step: Number(params.get('step') ?? 13), playing: false, timer: null,
  log: null,
};

function botOptions(selected) {
  return BUILTIN_BOTS.map((b) =>
    `<option value="${b.id}" ${b.id === selected ? 'selected' : ''}>${b.name} ${b.version}</option>`).join('');
}

function seedHashBar(log) {
  return `<div class="card seedhash">
    <div><div class="lbl">Seed</div><div class="big">${log.seed}</div></div>
    <div><div class="lbl">Duel-log hash</div><div class="big hash">#${log.hash}</div></div>
    <div><div class="lbl">Same seed + same bots = same log, always</div>
    <div style="font-size:20px">${botById(log.botA).name} ${botById(log.botA).version}
      vs ${botById(log.botB).name} ${botById(log.botB).version}</div></div>
  </div>`;
}

function botCard(bot, bid, capacity, score, isWinner) {
  const bidHtml = bid === null
    ? '<div class="bid pass">PASS</div>'
    : `<div class="bid">${bid}</div>`;
  return `<div class="botcard ${isWinner ? 'winner' : ''}">
    <div class="name">${bot.name} <small>${bot.version}</small></div>
    <div class="blurb">${bot.blurb}</div>
    ${bidHtml}
    <div class="meters">
      <div class="meter"><div class="v">${capacity}</div><div class="k">capacity left</div></div>
      <div class="meter"><div class="v">${score}</div><div class="k">score</div></div>
    </div>
  </div>`;
}

// Shared duel viewer used by Arena (live) and Replay (finished duel by seed).
function duelViewer(title) {
  const log = state.log;
  const leg = log.legs[state.leg];
  const seatBots = [botById(leg.seat0), botById(leg.seat1)];
  const move = leg.moves[Math.min(state.step, leg.moves.length - 1)];
  const shown = state.step + 1;
  const rows = leg.moves.slice(0, shown).map((m, i) => `<tr class="${i === state.step ? 'current' : ''}">
    <td>#${m.order}</td><td>${m.size}</td><td>${m.ceiling}</td><td>${m.cost}</td>
    <td>${m.bids[0] ?? 'pass'}</td><td>${m.bids[1] ?? 'pass'}</td>
    <td>${m.winner === null ? '—' : seatBots[m.winner].name}</td>
    <td>${m.winner === null ? 0 : '+' + m.profit}</td>
    <td>${m.scoreAfter[0]} : ${m.scoreAfter[1]}</td></tr>`).join('');
  const totalLine = log.winner === null
    ? `Duel drawn ${log.totals[log.botA]} : ${log.totals[log.botB]}`
    : `${botById(log.winner).name} wins the duel ${log.totals[log.botA]} : ${log.totals[log.botB]}`;
  screenEl.innerHTML = `
    <div class="card controls">
      <label>Bot A <select id="botA">${botOptions(state.botA)}</select></label>
      <label>Bot B <select id="botB">${botOptions(state.botB)}</select></label>
      <label>Seed <input id="seed" type="number" value="${state.seed}" style="width:120px"></label>
      <button class="action" id="run">${title === 'Replay' ? 'Open replay' : 'Run duel'}</button>
      <label>Leg
        <select id="leg">
          <option value="0" ${state.leg === 0 ? 'selected' : ''}>Leg 1 — A in seat 1</option>
          <option value="1" ${state.leg === 1 ? 'selected' : ''}>Leg 2 — seats swapped</option>
        </select></label>
    </div>
    ${seedHashBar(log)}
    <div class="card">
      <div class="orderline">Order ${move.order} of 30 · needs <b>${move.size}</b> capacity ·
        ceiling <b>${move.ceiling}</b> · cost <b>${move.cost}</b></div>
      <div class="versus">
        ${botCard(seatBots[0], move.bids[0], move.capacityAfter[0], move.scoreAfter[0], move.winner === 0)}
        <div class="vs">VS</div>
        ${botCard(seatBots[1], move.bids[1], move.capacityAfter[1], move.scoreAfter[1], move.winner === 1)}
      </div>
      <p class="reason">${move.reason}${move.winner !== null ? ` Profit +${move.profit}.` : ''}</p>
      <div class="progress"><div style="width:${(shown / 30) * 100}%"></div></div>
      <div class="transport">
        <button class="ghost" id="back">◀ Step back</button>
        <button class="action" id="play">${state.playing ? 'Pause' : 'Play'}</button>
        <button class="ghost" id="fwd">Step forward ▶</button>
        <button class="ghost" id="restart">Restart leg</button>
      </div>
      <p style="text-align:center;color:var(--muted)">${totalLine} (both legs)</p>
    </div>
    <div class="card"><h2>Order log — leg ${state.leg + 1}</h2>
      <div class="scroll"><table>
        <tr><th>Order</th><th>Size</th><th>Ceiling</th><th>Cost</th>
        <th>${seatBots[0].name} bid</th><th>${seatBots[1].name} bid</th>
        <th>Winner</th><th>Profit</th><th>Score</th></tr>${rows}
      </table></div>
    </div>`;
  document.getElementById('run').onclick = () => {
    state.botA = document.getElementById('botA').value;
    state.botB = document.getElementById('botB').value;
    state.seed = Number(document.getElementById('seed').value) || 0;
    state.log = runDuel(botById(state.botA), botById(state.botB), state.seed);
    state.step = 0; render();
  };
  document.getElementById('leg').onchange = (e) => {
    state.leg = Number(e.target.value); state.step = 0; render();
  };
  document.getElementById('back').onclick = () => { state.step = Math.max(0, state.step - 1); render(); };
  document.getElementById('fwd').onclick = () => { state.step = Math.min(29, state.step + 1); render(); };
  document.getElementById('restart').onclick = () => { state.step = 0; render(); };
  document.getElementById('play').onclick = () => {
    state.playing = !state.playing;
    clearInterval(state.timer);
    if (state.playing) {
      state.timer = setInterval(() => {
        if (state.step >= 29) { state.playing = false; clearInterval(state.timer); }
        else state.step++;
        render();
      }, 900);
    }
    render();
  };
}

function leaderboardScreen() {
  const rows = runLeaderboard(BUILTIN_BOTS, 1000);
  screenEl.innerHTML = `<div class="card">
    <h2>Leaderboard — round-robin, seeds 1000+</h2>
    <p style="color:var(--muted)">Every pair duels once; a duel already plays both seat
    orders. League points: 3 per win, 1 per draw.</p>
    <table><tr><th>#</th><th>Bot</th><th>W</th><th>D</th><th>L</th>
      <th>League pts</th><th>Avg score</th></tr>
    ${rows.map((r, i) => `<tr><td>${i + 1}</td><td><b>${r.name}</b></td>
      <td>${r.wins}</td><td>${r.draws}</td><td>${r.losses}</td>
      <td><b>${r.leaguePoints}</b></td><td>${r.averageScore}</td></tr>`).join('')}
    </table></div>
    <div class="card"><h2>Built-in bots</h2>
    ${BUILTIN_BOTS.map((b) => `<span class="pill"><b>${b.name} ${b.version}</b> — ${b.blurb}</span>`).join('')}
    </div>`;
}

function compareScreen() {
  const botX = botById('taktik-v1');
  const botY = botById('taktik');
  const opponents = ['sprint', 'marge', 'zufall-fix'].map(botById);
  const result = compareVersions(botX, botY, opponents, [7, 42, 99]);
  const changed = result.matches.flatMap((m) =>
    m.changedOrders.map((c) => ({ ...c, opponent: m.opponent, seed: m.seed })));
  screenEl.innerHTML = `<div class="card">
    <h2>Version comparison — Taktik v1 → v2</h2>
    <p>Both versions face the same three opponents on the same seeds (7, 42, 99).
    v1 total <b>${result.xTotal}</b> · v2 total <b>${result.yTotal}</b> ·
    difference <span class="${result.diff >= 0 ? 'diff-pos' : 'diff-neg'}">
    ${result.diff >= 0 ? '+' : ''}${result.diff}</span></p>
    <table><tr><th>Opponent</th><th>Seed</th><th>v1 score</th><th>v2 score</th><th>Diff</th></tr>
    ${result.matches.map((m) => `<tr><td>${botById(m.opponent).name}</td><td>${m.seed}</td>
      <td>${m.scoreX}</td><td>${m.scoreY}</td>
      <td class="${m.diff >= 0 ? 'diff-pos' : 'diff-neg'}">${m.diff >= 0 ? '+' : ''}${m.diff}</td></tr>`).join('')}
    </table></div>
    <div class="card"><h2>Orders where the result changed (${changed.length})</h2>
    <div class="scroll"><table>
      <tr><th>Opponent</th><th>Seed</th><th>Leg</th><th>Order</th><th>Size</th>
      <th>Ceiling</th><th>v1 outcome</th><th>v2 outcome</th></tr>
      ${changed.slice(0, 40).map((c) => `<tr><td>${botById(c.opponent).name}</td><td>${c.seed}</td>
        <td>${c.leg}</td><td>#${c.order}</td><td>${c.size}</td><td>${c.ceiling}</td>
        <td>${c.before}</td><td>${c.after}</td></tr>`).join('')}
    </table></div></div>`;
}

function developerScreen() {
  const log = state.log;
  screenEl.innerHTML = `<div class="card">
    <h2>Developer — write your own bot</h2>
    <p>A bot is a JavaScript function that receives the visible state and returns
    an integer bid, or <code>null</code> to pass. A bid counts only if it is above
    cost (3 × size), at or below the ceiling, and you have the capacity left.</p>
    <pre>export const myBot = {
  id: 'my-bot', name: 'MyBot', version: 'v1',
  decide(state) {
    // state: { orderIndex, ordersLeft, size, ceiling, cost,
    //          capacityLeft, score, opponentScore, seat, seed }
    const margin = state.ordersLeft &lt; 6 ? 2 : 5;
    const bid = state.cost + margin;
    return bid &lt;= state.ceiling &amp;&amp; state.size &lt;= state.capacityLeft
      ? bid : null; // null = pass
  },
};</pre>
    <p>Add it to <code>BUILTIN_BOTS</code> in <code>game/duel-engine.js</code> and it
    appears in every picker, the leaderboard and version comparison.</p>
    <h3>Export / import a full duel log (JSON)</h3>
    <p>Current duel: seed <b>${log.seed}</b>, hash <span class="hash">#${log.hash}</span>.
    Import verifies the hash, so an edited log is refused.</p>
    <textarea id="logJson">${exportDuelLogJson(log)}</textarea>
    <div class="transport">
      <button class="action" id="download">Download duel log</button>
      <button class="ghost" id="import">Import from box</button>
      <span id="importMsg"></span>
    </div></div>`;
  document.getElementById('download').onclick = () => {
    const blob = new Blob([exportDuelLogJson(state.log)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `botarena-duel-seed-${state.log.seed}-${state.log.hash}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };
  document.getElementById('import').onclick = () => {
    const msg = document.getElementById('importMsg');
    try {
      state.log = importDuelLogJson(document.getElementById('logJson').value);
      state.botA = state.log.botA; state.botB = state.log.botB; state.seed = state.log.seed;
      msg.textContent = 'Imported and hash-verified. Open Replay to step through it.';
    } catch (err) {
      msg.textContent = `Import refused: ${err.message}`;
    }
  };
}

function render() {
  document.querySelectorAll('#tabs button').forEach((b) =>
    b.classList.toggle('active', b.dataset.screen === state.screen));
  if (!state.log) state.log = runDuel(botById(state.botA), botById(state.botB), state.seed);
  if (state.screen === 'arena') duelViewer('Arena');
  else if (state.screen === 'replay') duelViewer('Replay');
  else if (state.screen === 'leaderboard') leaderboardScreen();
  else if (state.screen === 'compare') compareScreen();
  else developerScreen();
}

document.querySelectorAll('#tabs button').forEach((b) => {
  b.onclick = () => { state.screen = b.dataset.screen; render(); };
});
render();
