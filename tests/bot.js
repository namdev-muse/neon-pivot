// Neon Pivot v0.3.0 — bot harness (anti-slop gates).
// Run: node tests/bot.js
//
// Gates:
//  - Decision bot (real BFS search over orb position + cores + gravity,
//    replayed through rotate()) clears every chamber within budget,
//    in exactly parMoves.
//  - No-input bot loses every chamber (starting state unwon).
//  - Spam-left and spam-right bots (same rotation every move) lose
//    every chamber — cycling gravity blindly never routes the orb.
//  - Random-rotate bot (uniform random L/R each move, 50 seeds per
//    chamber) wins 0/50 on every chamber: routing is the skill,
//    flailing is not. Chambers are tuned so wrong turns meet spikes,
//    the void, or a spent budget, and each solution is the unique
//    winning line (verified during M1 chamber tuning).
import { CHAMBERS, startRun, rotate, solve, mulberry32 } from '../physics.js';

let failed = 0;
function check(name, cond, extra) {
  if (cond) console.log('  PASS ' + name);
  else { failed++; console.error('  FAIL ' + name + (extra !== undefined ? ' — ' + extra : '')); }
}

for (const chamber of CHAMBERS) {
  const sol = solve(chamber);
  check(`chamber ${chamber.id} ${chamber.name}: solver finds a solution`, sol !== null);
  if (sol) {
    const run = startRun(chamber.id);
    for (const d of sol.path) rotate(run, d);
    check(`chamber ${chamber.id}: decision bot clears within budget`, run.phase === 'won' && run.moves <= chamber.budget,
      `phase=${run.phase} moves=${run.moves}/${chamber.budget}`);
    check(`chamber ${chamber.id}: decision bot moves == parMoves (${chamber.parMoves})`, sol.moves === chamber.parMoves,
      `solver=${sol.moves}`);
  }

  const idle = startRun(chamber.id);
  check(`chamber ${chamber.id}: no-input bot loses`, idle.phase !== 'won');

  for (const dir of ['L', 'R']) {
    const spam = startRun(chamber.id);
    while (spam.phase === 'playing') rotate(spam, dir);
    check(`chamber ${chamber.id}: spam-${dir === 'L' ? 'left' : 'right'} bot loses`, spam.phase === 'lost', `phase=${spam.phase}`);
  }

  let wins = 0;
  const SEEDS = 50;
  for (let s = 0; s < SEEDS; s++) {
    const rng = mulberry32(1000 + chamber.id * 101 + s);
    const run = startRun(chamber.id);
    while (run.phase === 'playing') {
      rotate(run, rng() < 0.5 ? 'L' : 'R');
    }
    if (run.phase === 'won') wins++;
  }
  check(`chamber ${chamber.id}: random-rotate bot wins 0/${SEEDS}`, wins === 0, `wins=${wins}`);
}

if (failed > 0) { console.error(`bot: ${failed} failure(s)`); process.exit(1); }
console.log('bot: all gates pass');
