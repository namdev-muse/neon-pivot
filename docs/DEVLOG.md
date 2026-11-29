# Neon Pivot — Devlog

## v0.3.0 — M3 Feel & juice (2026-11-30, live)

Every game event now fires its own full feedback bundle, asserted by counters in the render check so no event can silently go dead:

- Distinct death tiers: spikes sting (sawtooth rip + magenta/white burst + heavy shake + "SPIKED" pop), the void swallows (falling whistle + violet flash + the orb slides out of the chamber shrinking and fading + "VOID" pop), budget exhaustion keeps the lose sting. Fail bundles fire the frame the visual orb arrives, so the burst lands exactly where the orb dies; the land bundle no longer counts spike/void arrivals.
- Gate-open moment: the last core chimes a rising arpeggio, fires a shockwave and a gold burst at the gate.
- Rotate bundle gained a spark puff at the orb; every denied rotation names its reason — including rotations attempted during the end-of-run delay ("Chamber over.").
- HUD now tracks run time (M:SS, current run only, zeroed on restart) alongside cores, moves, gravity and score.
- Hardening: end-of-run screen timers ignore stale runs (restarting during the fail/win delay no longer pops the old screen over the new run).

## v0.2.0 — M2 Chamber craft (2026-11-30, live)

12 hand-crafted chambers with distinct layouts, wall shapes, core/hazard placement, sizes and move budgets in a real difficulty curve — solver pars strictly increasing 6 → 18, one move at a time, no cliff. Decision bot (BFS) clears all 12 at exactly par; random-rotate / spam / no-input bots fail all 12 (random 0/50 everywhere). Live FUN playtest GO on chambers 1, 7 and 12.

## v0.1.0 — M1 Core (2026-11-29, live)

Built as the setup for sprint #18 (game #18, the 2D game of the next loop) during the Neon Serpent finale. Published by the first milestone run (2026-11-29 18:00): repo created, tree uploaded, Pages enabled, live site verified, real-browser FUN playtest GO — all 3 chambers cleared at par on the live site, failures named, tap-only tooling plays the core. M1 done.

- Core: 2D gravity-rotation puzzle. Rotate the chamber 90° left/right (discrete taps — buttons, arrows, A/D, Q/E; never a hold, so tap-only playtest tooling can genuinely play it); gravity pulls the orb in the new down direction until a wall stops it. Collect every core, then reach the exit gate (the gate stays shut until all cores are collected). Each rotation costs a move against the budget; spikes and the void (chamber edge) fail the run at once. Score from clear + cores + efficiency + time; best + rank (S/A/B) saved per chamber; unlock chain; `?chamber=N` / `?unlock=1` public path (not in player UI).
- 3 chambers, solver pars strictly increasing: First Pivot (5 cores, par 6, budget 8 — the free settle fall collects the first core), Crossfall (7 cores, par 7, budget 8), Void Ledge (8 cores, par 9, budget 10, two void gaps in the perimeter). Each with its own accent and layout.
- Chamber craft method: intended landing chain designed first (shelves and stoppers force each fall), spikes placed on wrong-turn lines, then BFS-verified — solver par equals the design par, and each chamber has a unique winning line. Early drafts let a random-rotate bot fluke 1–7 wins in 50 seeds (short pars make the solution pattern likely to appear by chance); fixed by lengthening the chains (par 6/7/9) and mirroring Crossfall until random scored 0/50 everywhere.
- Feel: trauma shake, rotate tilt-kick + whoosh, accelerating fall animation with trail, landing thud + squash, core bursts + pops, solve hit-stop/slow-mo/flash/zoom/shockwave, fail sting + red flash, named denied cues (no moves left / already resting against that wall — move spent), generative music lifting with cores collected, synth SFX, FPS guard, settings (volume, shake, music, sfx, flashing, text size, contrast, perf readout).
- Menu: live attract demo (solver playing the chambers) behind the panel, chamber cards, screen stack (menu / chambers / how-to / settings / pause / complete / game-over), hover tick + scale pop + press feedback, no version/engine text on player screens.
- Anti-slop gates: decision bot (BFS over orb position + cores + gravity, replayed through the public rotate hook) clears all 3 in par moves; no-input, spam-left and spam-right bots lose all 3; random-rotate bot wins 0/50 on all 3. No auto-rotate, no hint, no oracle — the fall shows where the orb goes now, never which way to rotate next.
- Verification (local): smoke 62/62, bot gates all pass, headless render check PASS (menu/demo, screen-space orb move, autopilot clears chambers 1 and 3, bundles, toggles, FPS guard, portrait), size sweep inspected by eye at 1280x720 / 2560x1080 / 1080x2340.
