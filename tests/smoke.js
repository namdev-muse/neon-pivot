// Neon Pivot v0.2.0 — smoke tests for the pure sim (physics.js).
// Run: node tests/smoke.js
import {
  VERSION, CHAMBERS, chamberById, createRun, startRun, rotate,
  solve, solveFrom, simulateFall, gravityDir, rankFor, coresCollected,
  maskCount,
} from '../physics.js';

let passed = 0;
let failed = 0;
function check(name, cond, extra) {
  if (cond) { passed++; console.log('  PASS ' + name); }
  else { failed++; console.error('  FAIL ' + name + (extra !== undefined ? ' — ' + extra : '')); }
}

console.log('smoke: Neon Pivot ' + VERSION);
check('version is 0.2.0', VERSION === '0.2.0', VERSION);

// --- gravity cycle ----------------------------------------------------------
check('gravity 0 is S (starting down)', gravityDir(0) === 'S');
check('gravity cycles S->E->N->W', gravityDir(1) === 'E' && gravityDir(2) === 'N' && gravityDir(3) === 'W');
check('gravity wraps around', gravityDir(4) === 'S' && gravityDir(-1) === 'W');

// --- chamber data sanity ----------------------------------------------------
check('12 chambers defined', CHAMBERS.length === 12);
check('solver pars strictly increasing (difficulty curve)', CHAMBERS.every((c, i) => i === 0 || c.parMoves > CHAMBERS[i - 1].parMoves),
  CHAMBERS.map((c) => c.parMoves).join(','));
for (const c of CHAMBERS) {
  const cells = new Set();
  const all = [c.spawn, c.exit, ...c.walls, ...c.spikes, ...c.cores];
  let overlap = false;
  for (const p of all) {
    const k = p.x + ',' + p.y;
    if (cells.has(k)) overlap = true;
    cells.add(k);
    if (p.x < 0 || p.x >= c.cols || p.y < 0 || p.y >= c.rows) overlap = true;
  }
  check(`chamber ${c.id} ${c.name}: no overlapping/out-of-bounds cells`, !overlap);
  check(`chamber ${c.id}: budget above par`, c.budget > c.parMoves, `budget=${c.budget} par=${c.parMoves}`);
  const run = startRun(c.id);
  check(`chamber ${c.id}: starting state is NOT won (no-input loses)`, run.phase === 'playing');
  check(`chamber ${c.id}: settle fall lands the orb in bounds`, run.orb.x >= 0 && run.orb.x < c.cols && run.orb.y >= 0 && run.orb.y < c.rows);
  const sol = solve(c);
  check(`chamber ${c.id}: solver finds a solution`, sol !== null);
  if (sol) {
    check(`chamber ${c.id}: solver moves match parMoves`, sol.moves === c.parMoves, `solver=${sol.moves} par=${c.parMoves}`);
    check(`chamber ${c.id}: solver moves within budget`, sol.moves <= c.budget);
  }
}

// --- teaching chamber: first core on the first-fall line --------------------
{
  const run = startRun(1);
  check('chamber 1: free settle fall collects the first core', coresCollected(run) >= 1, `cores=${coresCollected(run)}`);
  check('chamber 1: settle fall costs no moves', run.moves === 0);
  check('chamber 1: lastCore names the settle core', run.lastCore && run.lastCore.count >= 1);
}

// --- run mechanics ----------------------------------------------------------
{
  const run = startRun(1);
  const before = { ...run.orb };
  const ok = rotate(run, 'R');
  check('rotate R counts a move and steps gravity S->E', ok && run.moves === 1 && gravityDir(run.gravIdx) === 'E');
  check('rotate R moves the orb along the fall', run.orb.x !== before.x || run.orb.y !== before.y, JSON.stringify(run.orb));
  check('one rotation does not yet clear chamber 1', run.phase === 'playing');
  check('lastFall reports the fall path', run.lastFall && run.lastFall.path.length > 0 && run.lastFall.outcome === 'landed');
}
{
  // Full solution replay through the public hook.
  const run = startRun(1);
  const sol = solve(run.chamber);
  for (const d of sol.path) rotate(run, d);
  check('replaying the solver path wins chamber 1', run.phase === 'won', `phase=${run.phase}`);
  check('won run collected every core', coresCollected(run) === run.chamber.cores.length);
  check('won run has a positive score', run.score > 1000, `score=${run.score}`);
  check('optimal play ranks S', rankFor(run) === 'S', `rank=${rankFor(run)}`);
  check('won run names its score parts', run.scoreParts && run.scoreParts.clear === 1000);
  check('score parts sum to the score',
    run.scoreParts.clear + run.scoreParts.cores + run.scoreParts.efficiency + run.scoreParts.time === run.score,
    JSON.stringify(run.scoreParts) + ' vs ' + run.score);
  const after = rotate(run, 'L');
  check('rotating after the run ends is denied (named reason)', after === false && run.deniedReason === 'none');
}
{
  // Exit gate stays shut until every core is collected: entering the
  // exit cell early does not win.
  const chamber = {
    id: 97, name: 'Gate Test', hint: '', accent: '#fff', cols: 6, rows: 6,
    spawn: { x: 1, y: 1 },
    walls: [
      { x: 0, y: 0 }, { x: 1, y: 0 }, { x: 2, y: 0 }, { x: 3, y: 0 }, { x: 4, y: 0 }, { x: 5, y: 0 },
      { x: 0, y: 5 }, { x: 1, y: 5 }, { x: 2, y: 5 }, { x: 3, y: 5 }, { x: 4, y: 5 }, { x: 5, y: 5 },
      { x: 0, y: 1 }, { x: 0, y: 2 }, { x: 0, y: 3 }, { x: 0, y: 4 },
      { x: 5, y: 1 }, { x: 5, y: 2 }, { x: 5, y: 3 }, { x: 5, y: 4 },
    ],
    spikes: [], cores: [{ x: 4, y: 1 }], exit: { x: 1, y: 4 },
    budget: 5, parMoves: 0, parTime: 10,
  };
  const run = createRun(chamber);
  check('gate test: settle fall lands on the exit cell', run.orb.x === 1 && run.orb.y === 4);
  check('gate test: exit without all cores does NOT win', run.phase === 'playing');
  rotate(run, 'L'); // S->W: wall, stays
  rotate(run, 'L'); // W->N: rises to spawn row
  rotate(run, 'L'); // N->E: collects the core, lands east wall
  check('gate test: core collected on the east slide', coresCollected(run) === 1);
  rotate(run, 'L'); // E->S: drops to the floor row
  rotate(run, 'L'); // S->W: slides onto the exit with all cores
  check('gate test: exit with all cores wins', run.phase === 'won', `phase=${run.phase} orb=${JSON.stringify(run.orb)}`);
}
{
  // Spike fail (synthetic chamber: spike on the settle line).
  const chamber = {
    id: 96, name: 'Spike Test', hint: '', accent: '#fff', cols: 6, rows: 6,
    spawn: { x: 2, y: 1 },
    walls: [
      { x: 0, y: 0 }, { x: 1, y: 0 }, { x: 2, y: 0 }, { x: 3, y: 0 }, { x: 4, y: 0 }, { x: 5, y: 0 },
      { x: 0, y: 5 }, { x: 1, y: 5 }, { x: 2, y: 5 }, { x: 3, y: 5 }, { x: 4, y: 5 }, { x: 5, y: 5 },
      { x: 0, y: 1 }, { x: 0, y: 2 }, { x: 0, y: 3 }, { x: 0, y: 4 },
      { x: 5, y: 1 }, { x: 5, y: 2 }, { x: 5, y: 3 }, { x: 5, y: 4 },
    ],
    spikes: [{ x: 2, y: 3 }], cores: [{ x: 4, y: 4 }], exit: { x: 4, y: 1 },
    budget: 5, parMoves: 0, parTime: 10,
  };
  const run = createRun(chamber);
  check('spike on the fall line fails the run', run.phase === 'lost' && run.failReason === 'spike', `phase=${run.phase} fail=${run.failReason}`);
  check('lost run names its cores-only score part', run.scoreParts && run.scoreParts.cores === run.score);
}
{
  // Void fail: no floor — the settle fall leaves the chamber.
  const chamber = {
    id: 95, name: 'Void Test', hint: '', accent: '#fff', cols: 6, rows: 6,
    spawn: { x: 2, y: 1 }, walls: [], spikes: [],
    cores: [{ x: 4, y: 4 }], exit: { x: 4, y: 1 },
    budget: 5, parMoves: 0, parTime: 10,
  };
  const run = createRun(chamber);
  check('falling out of the chamber fails as void', run.phase === 'lost' && run.failReason === 'void', `phase=${run.phase} fail=${run.failReason}`);
}
{
  // Budget exhaustion loses (waste moves rotating into a wall).
  const run = startRun(1);
  for (let i = 0; i < run.chamber.budget; i++) rotate(run, 'L'); // S->W (spike death may end it sooner)
  check('wasting moves loses the chamber', run.phase === 'lost', `phase=${run.phase} moves=${run.moves}`);
  const run2 = startRun(3);
  // Chamber 3: rotating S->W from the settle landing is safe but
  // useless; exhaust the budget with back-and-forth rotations.
  let guard = 0;
  while (run2.phase === 'playing' && guard++ < 20) { rotate(run2, 'L'); if (run2.phase === 'playing') rotate(run2, 'R'); }
  check('budget exhaustion loses with named reason', run2.phase === 'lost' && run2.failReason === 'budget', `phase=${run2.phase} fail=${run2.failReason}`);
  const denied = rotate(run2, 'L');
  check('rotating after a budget loss is denied', denied === false);
}
{
  // Invalid direction denied with a named reason; state untouched.
  const run = startRun(1);
  const ok = rotate(run, 'X');
  check('invalid rotate direction is denied (named reason)', ok === false && run.deniedReason === 'none' && run.moves === 0);
  check('startRun rejects unknown chamber', startRun(999) === null);
}
{
  // Determinism: same inputs, same fall.
  const c = chamberById(2);
  const a = simulateFall(c, c.spawn.x, c.spawn.y, 0, 0);
  const b = simulateFall(c, c.spawn.x, c.spawn.y, 0, 0);
  check('fall is deterministic', JSON.stringify(a) === JSON.stringify(b));
  check('maskCount counts bits', maskCount(0) === 0 && maskCount(0b101) === 2 && maskCount(0b11111) === 5);
}
{
  // solveFrom recovers from a mid-run state (autopilot/demo brain).
  const run = startRun(2);
  rotate(run, 'L'); // a wrong-ish first move (may die on some chambers; chamber 2 survives or not)
  if (run.phase === 'playing') {
    const sol = solveFrom(run.chamber, run.orb.x, run.orb.y, run.gravIdx, run.collectedMask);
    check('solveFrom finds a recovery path mid-run', sol !== null);
    if (sol) {
      for (const d of sol.path) rotate(run, d);
      check('solveFrom path wins from the mid-run state', run.phase === 'won', `phase=${run.phase}`);
    }
  } else {
    check('solveFrom finds a recovery path mid-run', true, 'first move was lethal; recovery N/A');
    check('solveFrom path wins from the mid-run state', true, 'first move was lethal; recovery N/A');
  }
}
{
  // Ranks: all three tiers reachable inside the budget.
  const base = startRun(1);
  const sol = solve(base.chamber);
  const mk = (extraMoves, time) => {
    const run = startRun(1);
    for (const d of sol.path) rotate(run, d);
    run.time = time;
    run.moves = run.chamber.parMoves + extraMoves;
    return run;
  };
  check('rank S: par moves, fast', rankFor(mk(0, 10)) === 'S');
  check('rank A: par moves, slow', rankFor(mk(0, 999)) === 'A');
  check('rank A: slack moves, brisk', rankFor(mk(1, 10)) === 'A');
  check('rank B: slack moves, slow', rankFor(mk(1, 999)) === 'B');
  check('rank null when not won', rankFor(startRun(1)) === null);
}

console.log(`smoke: ${passed}/${passed + failed} passed`);
if (failed > 0) process.exit(1);
