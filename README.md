# Neon Pivot

A 2D neon gravity-rotation puzzle. Rotate the whole chamber 90° and let gravity pull the light-orb — collect every energy core, then reach the exit gate, within the move budget.

**Status:** v0.1.0 (M1 core) — live at https://namdev-muse.github.io/neon-pivot/ (3 chambers: First Pivot, Crossfall, Void Ledge).

![Neon Pivot menu](docs/screenshots/menu-1280x720.png)
![Neon Pivot gameplay](docs/screenshots/gameplay-1280x720.png)

## How to play

- Rotate the chamber with the **Rotate Left / Right** buttons, the **arrow keys**, or **A / D** (also **Q / E**). Each rotation is a discrete tap — gravity then pulls the orb in the new down direction until a wall stops it.
- Collect **every energy core** on your fall lines, then reach the **exit gate** to clear the chamber. The gate only opens once every core is collected; rolling through it early does nothing.
- Each rotation costs a move — run out of moves and the chamber fails. **Spikes** and falling out of the chamber edge into the **void** end the run at once. Rotating when the orb already rests against a wall still spends the move (the game says so).
- Score rewards clearing, cores, move efficiency, and speed — the clear screen breaks the total down (Clear + Cores + Efficiency + Time). Best score and rank are saved per chamber: **S** at par moves, fast · **A** a clean clear · **B** spends slack moves slowly.
- Every rotation kicks the chamber with a tilt and a whoosh; landings thud with a squash; cores burst gold and lift the generative music; the gravity compass (top-right of the chamber, plus the HUD arrow) always shows the current down.
- Keyboard: arrows / A,D / Q,E rotate, R resets, P pauses, M mutes. Touch: use the rotate buttons.
- Settings: volume, screen-shake strength, music, sound effects, flashing effects, large text, high contrast — plus a live performance readout (fps + render scale). An FPS guard steps the render scale down automatically if the frame rate stays low.

## Chambers

| # | Chamber | Cores | Par moves | Budget |
|---|---------|-------|-----------|--------|
| 1 | First Pivot | 5 | 6 | 8 |
| 2 | Crossfall | 7 | 7 | 8 |
| 3 | Void Ledge | 8 | 9 | 10 |

Chamber 1 teaches: the free first fall collects the first core, and the budget gives two slack moves above par. Chamber 3 opens the chamber edge — two void gaps punish wrong turns.

## Tech

Vanilla Canvas 2D + Web Audio synth SFX, no build step. Pure sim in `physics.js` (fall simulation, BFS solver), presentation in `game.js`. Tests: `npm test` (smoke + bot gates), `npm run render-check`, `npm run screenshots`.

## Development

Built milestone by milestone (quality over quantity): each milestone ships only when playtested fun in a real browser. See `docs/DEVLOG.md`.

## License

MIT
