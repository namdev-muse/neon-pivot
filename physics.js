// Neon Pivot v0.3.0 — pure simulation core (no DOM, no Canvas).
//
// A 2D neon gravity-rotation puzzle: a light-orb sits inside a bounded
// chamber of walls, spikes, energy cores and an exit gate. The ONE
// mechanic: rotate the chamber 90 degrees left or right (a discrete
// tap, never a hold). Gravity then pulls the orb in the new "down"
// direction until a wall stops it. Each rotation costs a move against
// the chamber's move budget. Collect every core, then reach the exit
// gate to clear the chamber. Touch spikes or fall out of the chamber
// edge into the void and the run fails.
//
// The fall is live feedback of the player's own action (like a trail),
// never a prediction oracle: it shows where the orb goes NOW, not which
// way to rotate next. There is no auto-rotate and no hint that names
// the next rotation.
//
// Coordinates: grid cells (x east, y south, matching canvas rows).
// Gravity directions cycle S -> E -> N -> W (clockwise). Rotating the
// chamber right advances gravity one step clockwise; rotating left
// steps it back. The orb falls cell by cell: cores on the fall line
// are collected, spikes and the void kill, walls stop the fall.
//
// Deterministic: chambers are hand-built from fixed numbers; the fall
// and the solver give identical results for identical inputs.

export const VERSION = '0.3.0';

export const DIRS = {
  E: { x: 1, y: 0 },
  W: { x: -1, y: 0 },
  N: { x: 0, y: -1 },
  S: { x: 0, y: 1 },
};

// Gravity cycle, clockwise on screen. Index 0 (S) is the starting
// "down" for every chamber.
export const GRAVITIES = ['S', 'E', 'N', 'W'];

export function gravityDir(gravIdx) {
  return GRAVITIES[((gravIdx % 4) + 4) % 4];
}

// ---------------------------------------------------------------- chambers
// Each chamber: grid size, spawn, walls, spikes, cores, exit gate,
// move budget, pars. The perimeter is mostly wall; gaps in it are the
// void — falling out of the chamber fails the run. parMoves is the
// solver's minimum (verified by tests/bot.js); budget gives the player
// slack above it. The initial settle fall (gravity S, before any
// rotation) is free and can collect a core on the first-fall line.

function perimeter(cols, rows, gaps) {
  const gapSet = new Set((gaps || []).map((g) => g.x + ',' + g.y));
  const walls = [];
  for (let x = 0; x < cols; x++) {
    if (!gapSet.has(x + ',0')) walls.push({ x, y: 0 });
    if (!gapSet.has(x + ',' + (rows - 1))) walls.push({ x, y: rows - 1 });
  }
  for (let y = 1; y < rows - 1; y++) {
    if (!gapSet.has('0,' + y)) walls.push({ x: 0, y });
    if (!gapSet.has((cols - 1) + ',' + y)) walls.push({ x: cols - 1, y });
  }
  return walls;
}

export const CHAMBERS = [
  {
    id: 1,
    name: 'First Pivot',
    hint: 'Rotate the chamber. Gravity does the rest — collect every core, then reach the gate.',
    accent: '#22e6ff',
    cols: 10, rows: 10,
    spawn: { x: 2, y: 1 },
    walls: [
      ...perimeter(10, 10, []),
      // Landing shelf under the spawn (the free first fall lands here).
      { x: 1, y: 5 }, { x: 2, y: 5 }, { x: 3, y: 5 },
      // Stopper wall for the east slide.
      { x: 8, y: 4 },
      // Shelf for the second drop.
      { x: 6, y: 7 }, { x: 7, y: 7 },
      // Stopper for the west slide along the floor.
      { x: 4, y: 8 },
    ],
    spikes: [
      { x: 1, y: 4 }, { x: 3, y: 6 }, { x: 8, y: 5 },
    ],
    cores: [{ x: 2, y: 3 }, { x: 5, y: 4 }, { x: 7, y: 5 }, { x: 8, y: 6 }, { x: 5, y: 8 }],
    exit: { x: 5, y: 1 },
    budget: 8, parMoves: 6, parTime: 75,
  },
  {
    id: 2,
    name: 'Crossfall',
    hint: 'Every wall is a floor waiting its turn. Spikes guard the wrong turns.',
    accent: '#ff3df0',
    cols: 10, rows: 10,
    spawn: { x: 2, y: 1 },
    walls: [
      ...perimeter(10, 10, []),
      // Landing shelf under the spawn.
      { x: 1, y: 5 }, { x: 2, y: 5 }, { x: 3, y: 5 },
      // Stopper for the east slide.
      { x: 7, y: 4 },
      // Shelf for the drop.
      { x: 5, y: 8 }, { x: 6, y: 8 }, { x: 7, y: 8 },
      // Stopper for the top west slide.
      { x: 3, y: 1 },
    ],
    spikes: [
      { x: 1, y: 4 }, { x: 6, y: 2 }, { x: 3, y: 7 }, { x: 8, y: 8 },
    ],
    cores: [
      { x: 2, y: 3 }, { x: 5, y: 4 }, { x: 6, y: 6 }, { x: 7, y: 7 },
      { x: 8, y: 3 }, { x: 5, y: 1 }, { x: 4, y: 5 },
    ],
    exit: { x: 1, y: 8 },
    budget: 8, parMoves: 7, parTime: 90,
  },
  {
    id: 3,
    name: 'Void Ledge',
    hint: 'The edge is open here. Mind the void — and the long way round.',
    accent: '#b26bff',
    cols: 10, rows: 10,
    spawn: { x: 1, y: 2 },
    walls: [
      ...perimeter(10, 10, [{ x: 4, y: 0 }, { x: 9, y: 6 }]),
      // Landing shelf under the spawn.
      { x: 1, y: 5 }, { x: 2, y: 5 }, { x: 3, y: 5 },
      // Stopper for the east slide.
      { x: 7, y: 4 },
      // Stopper for the long drop.
      { x: 8, y: 7 },
      // Stopper for the west slide.
      { x: 3, y: 6 },
      // Stopper for the bottom east slide.
      { x: 7, y: 8 },
      // Stopper for the final west slide home.
      { x: 1, y: 1 },
    ],
    spikes: [
      { x: 2, y: 8 },
    ],
    cores: [
      { x: 1, y: 3 }, { x: 4, y: 4 }, { x: 6, y: 2 }, { x: 8, y: 1 },
      { x: 8, y: 5 }, { x: 5, y: 6 }, { x: 4, y: 7 }, { x: 6, y: 8 },
    ],
    exit: { x: 2, y: 1 },
    budget: 10, parMoves: 9, parTime: 120,
  },
  {
    id: 4, name: 'Spiral Descent', hint: 'Follow the spiral in — then find your way back out.', accent: '#39ff88',
    cols: 11, rows: 11,
    spawn: { x: 8, y: 1 },
    walls: [
      ...perimeter(11, 11, []),
      { x: 8, y: 4 }, { x: 9, y: 4 },
      { x: 1, y: 3 },
      { x: 2, y: 7 },
      { x: 8, y: 6 },
      { x: 7, y: 1 },
      { x: 3, y: 2 },
      { x: 4, y: 8 },
      { x: 9, y: 7 },
      { x: 4, y: 9 },
    ],
    spikes: [
      { x: 9, y: 3 }, { x: 2, y: 2 }, { x: 1, y: 6 }, { x: 7, y: 8 },
      { x: 9, y: 2 }, { x: 4, y: 1 }, { x: 3, y: 7 }, { x: 9, y: 9 },
    ],
    cores: [
      { x: 8, y: 2 }, { x: 5, y: 3 }, { x: 2, y: 5 }, { x: 5, y: 6 }, { x: 7, y: 4 },
      { x: 5, y: 2 }, { x: 4, y: 4 }, { x: 6, y: 7 }, { x: 8, y: 8 }, { x: 6, y: 9 },
    ],
    exit: { x: 5, y: 1 },
    budget: 12, parMoves: 10, parTime: 140,
  },
  {
    id: 5, name: 'Zigzag Vault', hint: 'Zig, zag, and mind the wells between.', accent: '#ff9f1c',
    cols: 12, rows: 12,
    spawn: { x: 9, y: 1 },
    walls: [
      ...perimeter(12, 12, []),
      { x: 8, y: 4 }, { x: 9, y: 4 },
      { x: 2, y: 3 },
      { x: 3, y: 9 },
      { x: 9, y: 8 },
      { x: 4, y: 5 },
      { x: 10, y: 5 },
      { x: 6, y: 6 },
    ],
    spikes: [
      { x: 10, y: 3 }, { x: 3, y: 2 }, { x: 2, y: 8 }, { x: 8, y: 9 },
      { x: 9, y: 5 }, { x: 5, y: 2 }, { x: 3, y: 10 }, { x: 7, y: 9 }, { x: 10, y: 1 },
    ],
    cores: [
      { x: 9, y: 2 }, { x: 6, y: 3 }, { x: 3, y: 6 }, { x: 6, y: 8 }, { x: 8, y: 7 },
      { x: 6, y: 5 }, { x: 5, y: 9 }, { x: 8, y: 10 }, { x: 10, y: 8 }, { x: 9, y: 6 }, { x: 7, y: 4 },
    ],
    exit: { x: 1, y: 1 },
    budget: 13, parMoves: 11, parTime: 150,
  },
  {
    id: 6, name: 'Crosswind', hint: 'The edges are open. Let the wind take the wrong turns.', accent: '#4dc3ff',
    cols: 12, rows: 11,
    spawn: { x: 2, y: 1 },
    walls: [
      ...perimeter(12, 11, [{ x: 9, y: 0 }, { x: 0, y: 4 }]),
      { x: 1, y: 5 }, { x: 2, y: 5 }, { x: 3, y: 5 },
      { x: 10, y: 4 },
      { x: 9, y: 8 },
      { x: 3, y: 7 },
      { x: 4, y: 1 },
      { x: 8, y: 2 },
      { x: 1, y: 9 },
      { x: 5, y: 5 },
    ],
    spikes: [
      { x: 10, y: 7 }, { x: 4, y: 8 }, { x: 1, y: 2 }, { x: 7, y: 1 },
      { x: 9, y: 9 }, { x: 1, y: 6 }, { x: 10, y: 8 }, { x: 6, y: 8 },
    ],
    cores: [
      { x: 2, y: 3 }, { x: 6, y: 4 }, { x: 9, y: 6 }, { x: 6, y: 7 }, { x: 4, y: 3 },
      { x: 6, y: 2 }, { x: 7, y: 8 }, { x: 4, y: 9 }, { x: 2, y: 8 }, { x: 5, y: 6 },
      { x: 10, y: 5 }, { x: 8, y: 5 },
    ],
    exit: { x: 6, y: 1 },
    budget: 14, parMoves: 12, parTime: 160,
  },
  {
    id: 7, name: 'Gauntlet', hint: 'Spikes guard every wrong turn. Thread the gauntlet.', accent: '#ff5d8f',
    cols: 12, rows: 12,
    spawn: { x: 6, y: 1 },
    walls: [
      ...perimeter(12, 12, []),
      { x: 6, y: 5 },
      { x: 1, y: 4 },
      { x: 2, y: 10 },
      { x: 9, y: 9 },
      { x: 8, y: 5 },
      { x: 3, y: 6 },
      { x: 10, y: 6 },
      { x: 4, y: 8 },
    ],
    spikes: [
      { x: 9, y: 4 }, { x: 2, y: 2 }, { x: 1, y: 9 }, { x: 8, y: 10 },
      { x: 4, y: 7 }, { x: 2, y: 1 }, { x: 10, y: 8 }, { x: 5, y: 3 },
    ],
    cores: [
      { x: 6, y: 3 }, { x: 4, y: 4 }, { x: 2, y: 7 }, { x: 5, y: 9 }, { x: 8, y: 8 },
      { x: 5, y: 6 }, { x: 4, y: 2 }, { x: 8, y: 1 }, { x: 10, y: 3 }, { x: 9, y: 5 },
      { x: 9, y: 7 }, { x: 6, y: 8 }, { x: 5, y: 10 },
    ],
    exit: { x: 3, y: 10 },
    budget: 15, parMoves: 13, parTime: 170,
  },
  {
    id: 8, name: 'Hourglass', hint: 'Through the pinch, again and again.', accent: '#c77dff',
    cols: 13, rows: 12,
    spawn: { x: 3, y: 1 },
    walls: [
      ...perimeter(13, 12, [{ x: 0, y: 5 }]),
      { x: 3, y: 6 },
      { x: 11, y: 5 },
      { x: 10, y: 1 },
      { x: 4, y: 2 },
      { x: 5, y: 9 },
      { x: 10, y: 8 },
      { x: 1, y: 10 },
      { x: 2, y: 6 },
      { x: 6, y: 6 },
    ],
    spikes: [
      { x: 11, y: 2 }, { x: 3, y: 8 }, { x: 9, y: 3 }, { x: 11, y: 10 },
      { x: 7, y: 9 }, { x: 9, y: 1 },
    ],
    cores: [
      { x: 3, y: 3 }, { x: 7, y: 5 }, { x: 10, y: 3 }, { x: 7, y: 2 }, { x: 5, y: 6 },
      { x: 7, y: 8 }, { x: 9, y: 9 }, { x: 5, y: 10 }, { x: 2, y: 8 }, { x: 6, y: 7 },
      { x: 11, y: 6 }, { x: 10, y: 6 }, { x: 7, y: 4 }, { x: 5, y: 1 },
    ],
    exit: { x: 1, y: 9 },
    budget: 16, parMoves: 14, parTime: 180,
  },
  {
    id: 9, name: 'Center Gate', hint: 'The gate sits in the middle. You will pass it — then earn it.', accent: '#00f5d4',
    cols: 13, rows: 13,
    spawn: { x: 11, y: 1 },
    walls: [
      ...perimeter(13, 13, []),
      { x: 11, y: 5 },
      { x: 3, y: 4 },
      { x: 4, y: 11 },
      { x: 11, y: 10 },
      { x: 10, y: 5 },
      { x: 5, y: 6 },
      { x: 1, y: 9 },
      { x: 9, y: 8 },
    ],
    spikes: [
      { x: 4, y: 2 }, { x: 2, y: 10 }, { x: 10, y: 11 }, { x: 6, y: 9 },
      { x: 9, y: 1 }, { x: 8, y: 3 }, { x: 2, y: 7 }, { x: 11, y: 8 },
    ],
    cores: [
      { x: 11, y: 2 }, { x: 7, y: 4 }, { x: 4, y: 7 }, { x: 7, y: 10 }, { x: 10, y: 8 },
      { x: 8, y: 6 }, { x: 6, y: 2 }, { x: 3, y: 1 }, { x: 1, y: 3 }, { x: 5, y: 8 },
      { x: 8, y: 9 }, { x: 5, y: 11 }, { x: 5, y: 9 }, { x: 7, y: 7 }, { x: 11, y: 6 },
    ],
    exit: { x: 6, y: 6 },
    budget: 17, parMoves: 15, parTime: 190,
  },
  {
    id: 10, name: 'Deep Void', hint: 'The void waits on two edges. Fall with intent.', accent: '#7b2fff',
    cols: 13, rows: 13,
    spawn: { x: 5, y: 1 },
    walls: [
      ...perimeter(13, 13, [{ x: 0, y: 3 }, { x: 11, y: 0 }]),
      { x: 5, y: 4 },
      { x: 11, y: 8 },
      { x: 5, y: 7 },
      { x: 1, y: 5 },
      { x: 10, y: 6 },
      { x: 1, y: 1 },
      { x: 2, y: 10 },
      { x: 11, y: 9 },
      { x: 3, y: 10 },
    ],
    spikes: [
      { x: 6, y: 4 }, { x: 9, y: 11 }, { x: 11, y: 1 }, { x: 10, y: 8 },
    ],
    cores: [
      { x: 5, y: 2 }, { x: 8, y: 3 }, { x: 11, y: 5 }, { x: 8, y: 7 }, { x: 6, y: 9 },
      { x: 3, y: 11 }, { x: 1, y: 8 }, { x: 5, y: 6 }, { x: 9, y: 4 }, { x: 7, y: 1 },
      { x: 2, y: 4 }, { x: 8, y: 9 }, { x: 10, y: 10 }, { x: 11, y: 11 }, { x: 11, y: 10 }, { x: 7, y: 10 },
    ],
    exit: { x: 4, y: 1 },
    budget: 18, parMoves: 16, parTime: 200,
  },
  {
    id: 11, name: 'Crown Spiral', hint: 'A long spiral to the crown. Keep your bearings.', accent: '#ffe45e',
    cols: 14, rows: 13,
    spawn: { x: 2, y: 1 },
    walls: [
      ...perimeter(14, 13, []),
      { x: 2, y: 5 },
      { x: 11, y: 4 },
      { x: 10, y: 9 },
      { x: 3, y: 8 },
      { x: 4, y: 1 },
      { x: 9, y: 2 },
      { x: 8, y: 11 },
      { x: 1, y: 10 },
      { x: 2, y: 6 },
      { x: 12, y: 2 },
      { x: 5, y: 3 },
      { x: 7, y: 5 },
    ],
    spikes: [
      { x: 1, y: 4 }, { x: 10, y: 1 }, { x: 11, y: 8 }, { x: 4, y: 11 },
      { x: 1, y: 2 }, { x: 8, y: 1 }, { x: 11, y: 10 }, { x: 2, y: 11 },
      { x: 1, y: 7 }, { x: 6, y: 1 }, { x: 3, y: 6 },
    ],
    cores: [
      { x: 2, y: 3 }, { x: 6, y: 4 }, { x: 10, y: 6 }, { x: 7, y: 8 }, { x: 4, y: 5 },
      { x: 6, y: 2 }, { x: 8, y: 5 }, { x: 5, y: 10 }, { x: 2, y: 9 }, { x: 7, y: 7 },
      { x: 12, y: 5 }, { x: 9, y: 3 }, { x: 6, y: 9 }, { x: 7, y: 11 }, { x: 7, y: 9 },
      { x: 11, y: 6 }, { x: 12, y: 9 },
    ],
    exit: { x: 9, y: 11 },
    budget: 19, parMoves: 17, parTime: 210,
  },
  {
    id: 12, name: 'Final Pivot', hint: 'Eighteen falls home. Plan every one.', accent: '#ff3860',
    cols: 14, rows: 14,
    spawn: { x: 2, y: 1 },
    walls: [
      ...perimeter(14, 14, []),
      { x: 2, y: 4 },   // settle stopper (land 2,3)
      { x: 11, y: 3 },  // M1 east stopper (land 10,3)
      { x: 10, y: 11 }, // M2 south stopper (land 10,10)
      { x: 3, y: 10 },  // M3 west stopper (land 4,10)
      { x: 4, y: 5 },   // M4 north stopper (land 4,6)
      { x: 9, y: 6 },   // M5 east stopper (land 8,6)
      { x: 8, y: 12 },  // M6/M18 south stopper (land 8,11 = exit)
      { x: 5, y: 11 },  // M7 west stopper (land 6,11)
      { x: 6, y: 4 },   // M8 north stopper (land 6,5)
      { x: 12, y: 5 },  // M9 east stopper (land 11,5)
      { x: 11, y: 8 },  // M10 south stopper (land 11,7)
      { x: 2, y: 7 },   // M11 west stopper (land 3,7)
      { x: 3, y: 1 },   // M12 north stopper (land 3,2)
      { x: 10, y: 2 },  // M13 east stopper (land 9,2)
      { x: 9, y: 9 },   // M14 south stopper (land 9,8)
      { x: 9, y: 1 },   // M17 east stopper (land 8,1)
    ],
    spikes: [
      { x: 12, y: 2 }, { x: 12, y: 8 }, { x: 1, y: 10 }, { x: 12, y: 12 },
      { x: 4, y: 12 }, { x: 12, y: 4 }, { x: 11, y: 10 }, { x: 3, y: 12 },
    ],
    cores: [
      { x: 2, y: 2 }, { x: 6, y: 3 }, { x: 10, y: 7 }, { x: 7, y: 10 }, { x: 4, y: 8 },
      { x: 6, y: 6 }, { x: 8, y: 9 }, { x: 7, y: 11 }, { x: 6, y: 9 }, { x: 9, y: 5 },
      { x: 11, y: 6 }, { x: 9, y: 7 }, { x: 3, y: 4 }, { x: 5, y: 2 }, { x: 9, y: 4 },
      { x: 5, y: 5 }, { x: 5, y: 1 }, { x: 7, y: 1 },
    ],
    exit: { x: 8, y: 11 },
    budget: 20, parMoves: 18, parTime: 220,
  },
];

export function chamberById(id) {
  return CHAMBERS.find((c) => c.id === id) || null;
}

// ---------------------------------------------------------------- fall sim
// Pure fall: from (x, y) with gravity gravIdx, step cell by cell until
// a wall stops the orb. Returns the path (cells entered, in order),
// the landing cell, cores collected along the way (indexes into
// chamber.cores), and the outcome: 'landed' | 'spike' | 'void' |
// 'exit' (exit only counts as a win when every core is collected —
// the caller decides; here 'exit' just means the orb entered the gate
// cell with the given collected mask complete).

function cellSets(chamber) {
  return {
    wall: new Set(chamber.walls.map((w) => w.x + ',' + w.y)),
    spike: new Set(chamber.spikes.map((s) => s.x + ',' + s.y)),
    coreAt: new Map(chamber.cores.map((c, i) => [c.x + ',' + c.y, i])),
  };
}

export function simulateFall(chamber, x, y, gravIdx, collectedMask) {
  const sets = cellSets(chamber);
  const d = DIRS[gravityDir(gravIdx)];
  const total = chamber.cores.length;
  const fullMask = (1 << total) - 1;
  let mask = collectedMask;
  const path = [];
  const got = [];
  let cx = x;
  let cy = y;
  // The orb may start ON a core/exit cell (spawn overlap is prevented
  // by chamber data checks, but a landing cell can be a core cell).
  const startKey = cx + ',' + cy;
  if (sets.coreAt.has(startKey)) {
    const i = sets.coreAt.get(startKey);
    if (!(mask & (1 << i))) { mask |= (1 << i); got.push(i); }
  }
  if (cx === chamber.exit.x && cy === chamber.exit.y && mask === fullMask) {
    return { path, x: cx, y: cy, mask, got, outcome: 'exit' };
  }
  while (true) {
    const nx = cx + d.x;
    const ny = cy + d.y;
    if (nx < 0 || nx >= chamber.cols || ny < 0 || ny >= chamber.rows) {
      return { path, x: cx, y: cy, mask, got, outcome: 'void' };
    }
    const k = nx + ',' + ny;
    if (sets.wall.has(k)) {
      return { path, x: cx, y: cy, mask, got, outcome: 'landed' };
    }
    cx = nx; cy = ny;
    path.push({ x: cx, y: cy });
    if (sets.spike.has(k)) {
      return { path, x: cx, y: cy, mask, got, outcome: 'spike' };
    }
    if (sets.coreAt.has(k)) {
      const i = sets.coreAt.get(k);
      if (!(mask & (1 << i))) { mask |= (1 << i); got.push(i); }
    }
    if (cx === chamber.exit.x && cy === chamber.exit.y && mask === fullMask) {
      return { path, x: cx, y: cy, mask, got, outcome: 'exit' };
    }
  }
}

export function maskCount(mask) {
  let n = 0;
  let m = mask;
  while (m) { n += m & 1; m >>= 1; }
  return n;
}

// ---------------------------------------------------------------- run state

export function createRun(chamber) {
  const run = {
    chamber,
    orb: { x: chamber.spawn.x, y: chamber.spawn.y },
    gravIdx: 0, // S
    moves: 0,
    time: 0,
    phase: 'playing', // 'playing' | 'won' | 'lost'
    collectedMask: 0,
    deniedReason: null, // 'budget' | 'none' — read by the game for the post-action cue
    lastFall: null, // { path, outcome, got, fromX, fromY } — the game animates + announces this
    lastCore: null, // { index, count, total } — the core the game should announce
    failReason: null, // 'spike' | 'void' | 'budget' on a loss
    score: 0,
    scoreParts: null, // { clear, cores, efficiency, time } on a win, { cores } on a loss
  };
  // Initial settle fall: free, before any rotation. Chamber 1 teaches
  // with a core on this first-fall line.
  const fall = simulateFall(chamber, run.orb.x, run.orb.y, run.gravIdx, 0);
  run.lastFall = { ...fall, fromX: run.orb.x, fromY: run.orb.y, initial: true };
  run.orb = { x: fall.x, y: fall.y };
  run.collectedMask = fall.mask;
  if (fall.got.length > 0) {
    run.lastCore = { index: fall.got[fall.got.length - 1], count: maskCount(fall.mask), total: chamber.cores.length };
  }
  if (fall.outcome === 'exit') {
    run.phase = 'won';
    finishScore(run);
  } else if (fall.outcome === 'spike' || fall.outcome === 'void') {
    run.phase = 'lost';
    run.failReason = fall.outcome;
    finishScore(run);
  }
  return run;
}

export function startRun(chamberId) {
  const chamber = chamberById(chamberId);
  if (!chamber) return null;
  return createRun(chamber);
}

export function coresCollected(run) {
  return maskCount(run.collectedMask);
}

export function finishScore(run) {
  const cores = coresCollected(run);
  if (run.phase === 'won') {
    const eff = Math.max(0, run.chamber.budget - run.moves) * 100;
    const timeBonus = Math.max(0, Math.round((run.chamber.parTime - run.time) * 10));
    run.scoreParts = { clear: 1000, cores: cores * 250, efficiency: eff, time: timeBonus };
    run.score = 1000 + cores * 250 + eff + timeBonus;
  } else {
    run.scoreParts = { cores: cores * 100 };
    run.score = cores * 100;
  }
  return run.score;
}

// Clear ranks: all three tiers must be reachable inside the move
// budget. S = par moves, fast; B = spent slack moves AND slow;
// everything else is A (same rule as Neon Prism M4).
export function rankFor(run) {
  if (run.phase !== 'won') return null;
  const { parMoves, parTime } = run.chamber;
  const efficient = run.moves <= parMoves;
  const swift = run.time <= parTime;
  if (efficient && swift) return 'S';
  if (!efficient && run.time > parTime * 1.5) return 'B';
  return 'A';
}

// Rotate the chamber. dir is 'L' (counter-clockwise) or 'R'
// (clockwise). Gravity steps the opposite way on screen... in sim
// terms: 'R' advances the gravity cycle S->E->N->W, 'L' steps back.
// Returns true if the rotation happened.
export function rotate(run, dir) {
  run.deniedReason = null;
  run.lastCore = null;
  if (run.phase !== 'playing') { run.deniedReason = 'none'; return false; }
  if (dir !== 'L' && dir !== 'R') { run.deniedReason = 'none'; return false; }
  if (run.moves >= run.chamber.budget) { run.deniedReason = 'budget'; return false; }
  const fromX = run.orb.x;
  const fromY = run.orb.y;
  run.gravIdx = (run.gravIdx + (dir === 'R' ? 1 : 3)) % 4;
  run.moves++;
  const fall = simulateFall(run.chamber, fromX, fromY, run.gravIdx, run.collectedMask);
  run.lastFall = { ...fall, fromX, fromY, initial: false };
  run.orb = { x: fall.x, y: fall.y };
  run.collectedMask = fall.mask;
  if (fall.got.length > 0) {
    run.lastCore = { index: fall.got[fall.got.length - 1], count: maskCount(fall.mask), total: run.chamber.cores.length };
  }
  if (fall.outcome === 'exit') {
    run.phase = 'won';
    finishScore(run);
  } else if (fall.outcome === 'spike' || fall.outcome === 'void') {
    run.phase = 'lost';
    run.failReason = fall.outcome;
    finishScore(run);
  } else if (run.moves >= run.chamber.budget) {
    run.phase = 'lost';
    run.failReason = 'budget';
    finishScore(run);
  }
  return true;
}

// ---------------------------------------------------------------- solver
// BFS over (orb position, gravity index, collected-core mask). Returns
// { moves, path } where path is the sequence of 'L'/'R' rotations for
// the fewest moves from the post-settle starting state, or null if
// unsolvable. This is the decision bot's brain: real search decisions,
// exercised through the same rotate() hook the player uses
// (tests/bot.js replays the solution move by move).

export function solve(chamber) {
  const start = createRun(chamber);
  if (start.phase === 'won') return { moves: 0, path: [] };
  if (start.phase !== 'playing') return null;
  const keyOf = (x, y, g, m) => x + ',' + y + ',' + g + ',' + m;
  const seen = new Map();
  const startNode = { x: start.orb.x, y: start.orb.y, g: start.gravIdx, m: start.collectedMask, moves: 0, path: [] };
  seen.set(keyOf(startNode.x, startNode.y, startNode.g, startNode.m), startNode);
  const queue = [startNode];
  while (queue.length > 0) {
    const cur = queue.shift();
    for (const dir of ['L', 'R']) {
      const g2 = (cur.g + (dir === 'R' ? 1 : 3)) % 4;
      const fall = simulateFall(chamber, cur.x, cur.y, g2, cur.m);
      if (fall.outcome === 'exit') {
        return { moves: cur.moves + 1, path: [...cur.path, dir] };
      }
      if (fall.outcome !== 'landed') continue;
      const k = keyOf(fall.x, fall.y, g2, fall.mask);
      if (!seen.has(k)) {
        const node = { x: fall.x, y: fall.y, g: g2, m: fall.mask, moves: cur.moves + 1, path: [...cur.path, dir] };
        seen.set(k, node);
        queue.push(node);
      }
    }
  }
  return null;
}

// Solve from a live run state (used by the in-game autopilot/demo so
// it can recover from any position, not just the chamber start).
export function solveFrom(chamber, x, y, gravIdx, collectedMask) {
  const keyOf = (px, py, g, m) => px + ',' + py + ',' + g + ',' + m;
  const seen = new Map();
  const startNode = { x, y, g: gravIdx, m: collectedMask, moves: 0, path: [] };
  seen.set(keyOf(x, y, gravIdx, collectedMask), startNode);
  const queue = [startNode];
  while (queue.length > 0) {
    const cur = queue.shift();
    for (const dir of ['L', 'R']) {
      const g2 = (cur.g + (dir === 'R' ? 1 : 3)) % 4;
      const fall = simulateFall(chamber, cur.x, cur.y, g2, cur.m);
      if (fall.outcome === 'exit') {
        return { moves: cur.moves + 1, path: [...cur.path, dir] };
      }
      if (fall.outcome !== 'landed') continue;
      const k = keyOf(fall.x, fall.y, g2, fall.mask);
      if (!seen.has(k)) {
        const node = { x: fall.x, y: fall.y, g: g2, m: fall.mask, moves: cur.moves + 1, path: [...cur.path, dir] };
        seen.set(k, node);
        queue.push(node);
      }
    }
  }
  return null;
}

// Deterministic RNG for bot harnesses.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
