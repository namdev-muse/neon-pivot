# Neon Pivot

A 2D neon gravity-rotation puzzle. Rotate the whole chamber 90° and let gravity pull the light-orb — collect every energy core, then reach the exit gate, within the move budget.

**Status:** v0.3.0 (M3 feel & juice) — live at https://namdev-muse.github.io/neon-pivot/ (12 chambers, solver pars 6 → 18).

![Neon Pivot menu](docs/screenshots/menu-1280x720.png)
![Neon Pivot gameplay](docs/screenshots/gameplay-1280x720.png)

## How to play

- Rotate the chamber with the **Rotate Left / Right** buttons, the **arrow keys**, or **A / D** (also **Q / E**). Each rotation is a discrete tap — gravity then pulls the orb in the new down direction until a wall stops it.
- Collect **every energy core** on your fall lines, then reach the **exit gate** to clear the chamber. The gate only opens once every core is collected; rolling through it early does nothing.
- Each rotation costs a move — run out of moves and the chamber fails. **Spikes** and falling out of the chamber edge into the **void** end the run at once. Rotating when the orb already rests against a wall still spends the move (the game says so).
- Score rewards clearing, cores, move efficiency, and speed — the clear screen breaks the total down (Clear + Cores + Efficiency + Time). Best score and rank are saved per chamber: **S** at par moves, fast · **A** a clean clear · **B** spends slack moves slowly.
- Every rotation kicks the chamber with a tilt, a spark puff and a whoosh; landings thud with a squash; cores burst gold and lift the generative music; the last core chimes the gate open with a shockwave; spikes sting and the void swallows the orb with a falling whistle — every event has its own sound, particles and shake, and every denied rotation names its reason. The HUD tracks cores, moves left, gravity, time and score; the gravity compass (top-right of the chamber, plus the HUD arrow) always shows the current down.
- Keyboard: arrows / A,D / Q,E rotate, R resets, P pauses, M mutes. Touch: use the rotate buttons.
- Settings: volume, screen-shake strength, music, sound effects, flashing effects, large text, high contrast — plus a live performance readout (fps + render scale). An FPS guard steps the render scale down automatically if the frame rate stays low.

## Chambers

| # | Chamber | Cores | Par moves | Budget |
|---|---------|-------|-----------|--------|
| 1 | First Pivot | 5 | 6 | 8 |
| 2 | Crossfall | 7 | 7 | 8 |
| 3 | Void Ledge | 8 | 9 | 10 |
| 4 | Spiral Descent | 10 | 10 | 12 |
| 5 | Zigzag Vault | 11 | 11 | 13 |
| 6 | Crosswind | 12 | 12 | 14 |
| 7 | Gauntlet | 13 | 13 | 15 |
| 8 | Hourglass | 14 | 14 | 16 |
| 9 | Center Gate | 15 | 15 | 17 |
| 10 | Deep Void | 16 | 16 | 18 |
| 11 | Crown Spiral | 17 | 17 | 19 |
| 12 | Final Pivot | 18 | 18 | 20 |

Chamber 1 teaches: the free first fall collects the first core, and the budget gives two slack moves above par. Later chambers open the chamber edge to the void (3, 6, 8, 10), put the gate in the middle of the room (9 — you roll through it long before it opens), and stretch the fall chains into long spirals (4, 11, 12). Every chamber's par is the BFS solver's minimum, and the difficulty curve rises one move at a time with no cliff.

## Tech

Vanilla Canvas 2D + Web Audio synth SFX, no build step. Pure sim in `physics.js` (fall simulation, BFS solver), presentation in `game.js`. Tests: `npm test` (smoke + bot gates), `npm run render-check`, `npm run screenshots`.

## Development

Built milestone by milestone (quality over quantity): each milestone ships only when playtested fun in a real browser. See `docs/DEVLOG.md`.

## License

MIT
