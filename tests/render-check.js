// Neon Pivot v0.3.0 — headless browser render check.
// Serves the game dir over local HTTP, loads it in a headless browser, and
// asserts the game, by hook and by eye:
//   - the menu renders over a LIVE demo (the solver plays chamber 1
//     behind the menu — the orb falls and rotates), with no
//     version/engine text anywhere the player can see, one clear
//     primary Play action, and 12 chamber cards
//   - Play starts chamber 1 with the HUD + rotate buttons; rotating
//     moves the orb ON SCREEN (screen-space asserted)
//   - the autopilot (decision bot) clears chamber 1, the complete
//     screen shows, the best score + rank are saved, chamber 2 unlocks
//   - pause focuses Resume; Enter resumes
//   - ?chamber=3 / ?chamber=12 jump straight into those chambers
//     (the playtest path); chamber 12 is the last chamber
//   - feel bundles fire (rotate/land/core/gate/solve/fail/spike/void/
//     denied counters); a resting-wall rotation and a post-run
//     rotation name their reasons; the HUD clock ticks; feel returns
//     to rest; shake/flash/music toggles work; the FPS guard drops
//     DPR to 1
//   - portrait layout fits with HUD visible
//   - zero console errors and zero page errors
//
// Run: node tests/render-check.js (Firefox by default; PW_BROWSER=chromium
// for the headless shell). Screenshot timeouts are 300s under SwiftShader.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const GAME_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SHOTS_DIR = path.join(os.tmpdir(), 'neon-pivot-render-check');

const MIME = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.json': 'application/json',
};

function findHeadlessShell() {
  const base = path.join(os.homedir(), '.cache', 'ms-playwright');
  try {
    for (const entry of fs.readdirSync(base)) {
      const candidate = path.join(base, entry, 'chrome-headless-shell-linux64', 'chrome-headless-shell');
      if (fs.existsSync(candidate)) return candidate;
    }
  } catch { /* cache dir missing */ }
  return null;
}
function loadPlaywright() {
  const require = createRequire(import.meta.url);
  const candidates = [
    '../node_modules/playwright-core',
    '../../neon-prism/node_modules/playwright-core',
    '../../neon-surge/node_modules/playwright-core',
  ];
  for (const c of candidates) {
    try { return require(fileURLToPath(new URL(c, import.meta.url))); } catch { /* try next */ }
  }
  throw new Error('playwright-core not found (looked in neon-pivot, neon-prism and neon-surge node_modules)');
}

const server = http.createServer((req, res) => {
  const urlPath = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
  const file = path.join(GAME_DIR, urlPath === '/' ? 'index.html' : urlPath);
  if (!file.startsWith(GAME_DIR) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    res.writeHead(404);
    res.end('not found');
    return;
  }
  res.writeHead(200, { 'content-type': MIME[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const port = server.address().port;

const { chromium, firefox } = loadPlaywright();
const PW_BROWSER = process.env.PW_BROWSER || 'firefox';
const errors = [];
const failures = [];
function check(name, cond, extra) {
  if (cond) console.log('  PASS ' + name);
  else { failures.push(name); console.error('  FAIL ' + name + (extra !== undefined ? ' — ' + extra : '')); }
}

let browser;
try {
  if (PW_BROWSER === 'firefox') {
    browser = await firefox.launch({ args: ['--no-sandbox'] });
  } else {
    const executablePath = findHeadlessShell();
    browser = await chromium.launch({
      ...(executablePath ? { executablePath } : {}),
      args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'],
    });
  }
  fs.mkdirSync(SHOTS_DIR, { recursive: true });

  // --- menu ---------------------------------------------------------------
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, timezoneId: 'Asia/Bangkok' });
  const page = await context.newPage();
  page.on('console', (msg) => { if (msg.type() === 'error') errors.push(`menu console: ${msg.text()}`); });
  page.on('pageerror', (err) => errors.push(`menu pageerror: ${String(err)}`));
  await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: 'domcontentloaded', timeout: 30000 });
  await page.waitForFunction(() => window.__pivot, null, { timeout: 30000 });
  await page.waitForTimeout(1500);
  const menuText = await page.evaluate(() => document.body.innerText);
  check('menu shows the game title', /NEON\s*PIVOT/i.test(menuText));
  check('menu has one clear primary Play action', await page.evaluate(() => {
    const b = document.getElementById('btn-play');
    return b && !b.classList.contains('hidden') && b.textContent.includes('Play');
  }));
  check('no version text on the player-facing menu', !/v0\.3\.0|0\.3\.0/.test(menuText), menuText.slice(0, 200));
  check('no engine text on the player-facing menu', !/three\.js|canvas 2d|webgl/i.test(menuText));
  check('menu lists 12 chambers', await page.evaluate(() => window.__pivot.chambers().length === 12));
  check('hook reports version 0.3.0', await page.evaluate(() => window.__pivot.version === '0.3.0'));
  const demo1 = await page.evaluate(() => window.__pivot.info());
  check('live demo orb exists behind the menu', demo1.orbScreen.x > 0 && demo1.total === 5, JSON.stringify(demo1));
  await page.waitForTimeout(4500);
  const demo2 = await page.evaluate(() => window.__pivot.info());
  check('live demo plays behind the menu (orb moves / gravity changes)',
    demo1.orb.x !== demo2.orb.x || demo1.orb.y !== demo2.orb.y || demo1.gravity !== demo2.gravity || demo1.moves !== demo2.moves,
    `${JSON.stringify(demo1.orb)}/${demo1.gravity}/${demo1.moves} -> ${JSON.stringify(demo2.orb)}/${demo2.gravity}/${demo2.moves}`);
  await page.screenshot({ timeout: 300000, path: path.join(SHOTS_DIR, 'menu-1280x720.png') });
  console.log('render-check: menu shot captured');

  // --- chamber select -----------------------------------------------------
  await page.click('#btn-chambers');
  await page.waitForFunction(() => !document.getElementById('chambers').classList.contains('hidden'), null, { timeout: 5000 });
  await page.waitForTimeout(2500);
  check('chamber select shows 12 chamber cards', await page.evaluate(() => document.querySelectorAll('#chamber-grid .level-card').length === 12));
  check('chamber 1 unlocked, chambers 2-12 locked on a fresh save', await page.evaluate(() => {
    const cards = [...document.querySelectorAll('#chamber-grid .level-card')];
    return !cards[0].disabled && cards.slice(1).every((c) => c.disabled);
  }));
  await page.screenshot({ timeout: 300000, path: path.join(SHOTS_DIR, 'chambers-1280x720.png') });
  await page.click('#btn-chambers-back');
  await page.waitForFunction(() => window.__pivot.state.phase === 'menu', null, { timeout: 5000 });

  // --- play: screen-space rotate + autopilot clear ------------------------
  await page.click('#btn-play');
  await page.waitForFunction(() => window.__pivot.state.phase === 'playing', null, { timeout: 5000 });
  check('Play starts chamber 1', await page.evaluate(() => window.__pivot.state.chamberId === 1));
  check('HUD is visible while playing', await page.evaluate(() => !document.getElementById('hud').classList.contains('hidden')));
  check('HUD clock shows run time (Time M:SS)', await page.evaluate(() =>
    /^Time \d+:\d{2}$/.test(document.getElementById('hud-time').textContent.trim())));
  check('rotate buttons are visible while playing', await page.evaluate(() => !document.getElementById('rotate-controls').classList.contains('hidden')));
  const audio = await page.evaluate(() => window.__pivot.audio());
  check('music loop runs after Play (audio live, scheduler on)', audio.hasAudio && audio.musicOn && audio.musicPlaying, JSON.stringify(audio));
  // Wait for the settle fall to finish, then probe the screen-space move.
  await page.waitForFunction(() => !window.__pivot.feel().falling, null, { timeout: 10000 });
  check('settle fall collected the first core (HUD cores 1/5)', await page.evaluate(() =>
    document.getElementById('hud-cores').textContent.includes('Cores 1/5')));
  const orb0 = await page.evaluate(() => window.__pivot.info().orbScreen);
  const puff = await page.evaluate(() => { window.__pivot.rotate('R'); return window.__pivot.feel().particlesAlive; });
  check('rotate bundle fires its spark puff in the same frame', puff >= 3, `particlesAlive=${puff}`);
  await page.waitForFunction(() => !window.__pivot.feel().falling, null, { timeout: 10000 });
  const timeAfter = await page.evaluate(() => {
    const m = document.getElementById('hud-time').textContent.match(/Time (\d+):(\d{2})/);
    return m ? Number(m[1]) * 60 + Number(m[2]) : -1;
  });
  check('HUD clock advances while playing', timeAfter >= 1, `hud-time seconds=${timeAfter}`);
  const orb1 = await page.evaluate(() => window.__pivot.info().orbScreen);
  check('screen space: rotating moves the orb ON SCREEN',
    Math.hypot(orb1.x - orb0.x, orb1.y - orb0.y) > 30,
    `(${orb0.x.toFixed(0)},${orb0.y.toFixed(0)}) -> (${orb1.x.toFixed(0)},${orb1.y.toFixed(0)})`);
  check('HUD moves counter follows the rotation', await page.evaluate(() =>
    document.getElementById('hud-moves').textContent.includes('Moves left 7')));
  check('HUD gravity indicator follows the rotation', await page.evaluate(() =>
    document.getElementById('hud-gravity').textContent.includes('▶')));
  const fx1 = await page.evaluate(() => window.__pivot.feel());
  check('rotate + land bundles fired (counters, sparks alive)',
    fx1.fxCounts.rotate >= 1 && fx1.fxCounts.land >= 1, JSON.stringify(fx1.fxCounts));
  check('music lift is 4 with two cores collected (settle + slide)', await page.evaluate(() => window.__pivot.audio().lift === 4));
  // Restart fresh for the autopilot clear (the probe rotation spent a move).
  await page.evaluate(() => window.__pivot.startChamber(1));
  await page.evaluate(() => window.__pivot.autopilot(true));
  await page.screenshot({ timeout: 300000, path: path.join(SHOTS_DIR, 'gameplay-1280x720.png') });
  console.log('render-check: gameplay shot captured');
  await page.waitForFunction(() => window.__pivot.state.phase === 'complete', null, { timeout: 90000 });
  const final = await page.evaluate(() => window.__pivot.state);
  check('autopilot (decision bot) clears chamber 1 in the real browser', final.won === true && final.chamberId === 1, JSON.stringify(final));
  check('complete screen shows the score', await page.evaluate(() => /Score \d/.test(document.getElementById('complete-score').textContent)));
  check('solve bundle fired (solve counter)', await page.evaluate(() => window.__pivot.feel().fxCounts.solve >= 1));
  check('core bundle fired (core counter)', await page.evaluate(() => window.__pivot.feel().fxCounts.core >= 1));
  check('gate-open bundle fired when the last core landed (gate counter)', await page.evaluate(() => window.__pivot.feel().fxCounts.gate >= 1));
  check('complete screen names the score parts', await page.evaluate(() =>
    /Clear 1000 \+ Cores \d+ \+ Efficiency \d+ \+ Time \d+ = \d+/.test(document.getElementById('complete-parts').textContent)),
    await page.evaluate(() => document.getElementById('complete-parts').textContent));
  check('complete screen shows the clear rank badge', await page.evaluate(() =>
    /^RANK [SAB]$/.test(document.getElementById('complete-rank').textContent.trim())));
  check('best score is saved after the clear', await page.evaluate(() => {
    const s = window.__pivot.save;
    return s.best && s.best[1] && s.best[1].score > 0;
  }));
  check('clearing chamber 1 unlocks chamber 2', await page.evaluate(() => window.__pivot.save.unlocked >= 2));
  await page.click('#btn-complete-menu');
  await page.waitForFunction(() => window.__pivot.state.phase === 'menu', null, { timeout: 5000 });
  await page.waitForTimeout(2500);
  const feelRest = await page.evaluate(() => window.__pivot.feel());
  check('feel state returns to rest (trauma 0, timeScale 1, flash 0, zoom 0, tilt 0)',
    feelRest.trauma === 0 && feelRest.timeScale === 1 && feelRest.flashT === 0 && feelRest.zoomT === 0 && feelRest.tilt === 0,
    JSON.stringify(feelRest));
  await context.close();

  // --- pause + fail bundle --------------------------------------------------
  const context2 = await browser.newContext({ viewport: { width: 1280, height: 720 }, timezoneId: 'Asia/Bangkok' });
  const page2 = await context2.newPage();
  page2.on('console', (msg) => { if (msg.type() === 'error') errors.push(`pause console: ${msg.text()}`); });
  page2.on('pageerror', (err) => errors.push(`pause pageerror: ${String(err)}`));
  await page2.goto(`http://127.0.0.1:${port}/?chamber=1`, { waitUntil: 'domcontentloaded', timeout: 30000 });
  await page2.waitForFunction(() => window.__pivot, null, { timeout: 30000 });
  await page2.waitForFunction(() => window.__pivot.state.phase === 'playing', null, { timeout: 5000 });
  check('?chamber=1 jumps straight into chamber 1', await page2.evaluate(() => window.__pivot.state.chamberId === 1));
  await page2.evaluate(() => window.__pivot.pause());
  await page2.waitForFunction(() => window.__pivot.state.phase === 'pause', null, { timeout: 5000 });
  check('pause shows the pause screen with Resume focused', await page2.evaluate(() => document.activeElement && document.activeElement.id === 'btn-resume'));
  await page2.keyboard.press('Enter');
  await page2.waitForFunction(() => window.__pivot.state.phase === 'playing', null, { timeout: 5000 });
  check('Enter resumes the run', true);
  // Keyboard rotation works (discrete tap).
  await page2.keyboard.press('ArrowRight');
  await page2.waitForFunction(() => window.__pivot.info().moves === 1, null, { timeout: 5000 });
  check('ArrowRight rotates the chamber', true);
  // Fail bundle: rotate left into the spikes (chamber 1 west line).
  await page2.evaluate(() => window.__pivot.startChamber(1));
  await page2.evaluate(() => window.__pivot.rotate('L'));
  // Rotating during the end-of-run delay is denied WITH a named reason.
  const deniedBefore = await page2.evaluate(() => window.__pivot.feel().fxCounts.denied);
  check('post-run rotation names its reason (denied counter + Chamber over toast)',
    await page2.evaluate((before) => {
      window.__pivot.rotate('R');
      return window.__pivot.feel().fxCounts.denied === before + 1 &&
        document.getElementById('hud-toast').textContent.includes('Chamber over');
    }, deniedBefore));
  await page2.waitForFunction(() => window.__pivot.state.phase === 'gameover', null, { timeout: 10000 });
  check('spike fail bundle fired (fail + spike counters + game-over screen names the spikes)',
    await page2.evaluate(() => window.__pivot.feel().fxCounts.fail >= 1 &&
      window.__pivot.feel().fxCounts.spike >= 1 &&
      !document.getElementById('gameover').classList.contains('hidden') &&
      document.getElementById('gameover-title').textContent === 'Spiked'));
  await context2.close();

  // --- ?chamber=3 playtest path + resting-wall denial -----------------------
  const context3 = await browser.newContext({ viewport: { width: 1280, height: 720 }, timezoneId: 'Asia/Bangkok' });
  const page3 = await context3.newPage();
  page3.on('console', (msg) => { if (msg.type() === 'error') errors.push(`chamber3 console: ${msg.text()}`); });
  page3.on('pageerror', (err) => errors.push(`chamber3 pageerror: ${String(err)}`));
  await page3.goto(`http://127.0.0.1:${port}/?chamber=3`, { waitUntil: 'domcontentloaded', timeout: 30000 });
  await page3.waitForFunction(() => window.__pivot, null, { timeout: 30000 });
  await page3.waitForFunction(() => window.__pivot.state.phase === 'playing', null, { timeout: 5000 });
  check('?chamber=3 jumps straight into chamber 3', await page3.evaluate(() => window.__pivot.state.chamberId === 3));
  const c3 = await page3.evaluate(() => window.__pivot.info());
  check('chamber 3 has 8 cores', c3.total === 8, JSON.stringify(c3));
  // Resting-wall rotation: chamber 3 settle lands against the west
  // perimeter, so rotating to west gravity cannot move the orb — the
  // move is spent and the reason is named (never silent).
  await page3.waitForFunction(() => !window.__pivot.feel().falling, null, { timeout: 10000 });
  await page3.evaluate(() => window.__pivot.rotate('L'));
  check('resting-wall rotation names its reason (denied counter + toast)', await page3.evaluate(() =>
    window.__pivot.feel().fxCounts.denied >= 1 &&
    document.getElementById('hud-toast').textContent.includes('resting against that wall')));
  await page3.evaluate(() => window.__pivot.startChamber(3));
  await page3.evaluate(() => window.__pivot.autopilot(true));
  await page3.waitForFunction(() => window.__pivot.state.phase === 'complete', null, { timeout: 120000 });
  check('autopilot clears chamber 3 (void ledge)', await page3.evaluate(() => window.__pivot.state.won === true));
  check('mid-game complete screen shows Next, titles Chamber Clear', await page3.evaluate(() =>
    !document.getElementById('btn-next').classList.contains('hidden') &&
    document.getElementById('complete-title').textContent === 'Chamber Clear'));
  await page3.screenshot({ timeout: 300000, path: path.join(SHOTS_DIR, 'chamber3-1280x720.png') });
  console.log('render-check: chamber 3 shot captured');
  await context3.close();

  // --- ?chamber=12 playtest path + last-chamber complete screen -------------
  const context4 = await browser.newContext({ viewport: { width: 1280, height: 720 }, timezoneId: 'Asia/Bangkok' });
  const page4 = await context4.newPage();
  page4.on('console', (msg) => { if (msg.type() === 'error') errors.push(`chamber12 console: ${msg.text()}`); });
  page4.on('pageerror', (err) => errors.push(`chamber12 pageerror: ${String(err)}`));
  await page4.goto(`http://127.0.0.1:${port}/?chamber=12`, { waitUntil: 'domcontentloaded', timeout: 30000 });
  await page4.waitForFunction(() => window.__pivot, null, { timeout: 30000 });
  await page4.waitForFunction(() => window.__pivot.state.phase === 'playing', null, { timeout: 5000 });
  check('?chamber=12 jumps straight into chamber 12', await page4.evaluate(() => window.__pivot.state.chamberId === 12));
  const c12 = await page4.evaluate(() => window.__pivot.info());
  check('chamber 12 has 18 cores', c12.total === 18, JSON.stringify(c12));
  await page4.evaluate(() => window.__pivot.autopilot(true));
  await page4.waitForFunction(() => window.__pivot.state.phase === 'complete', null, { timeout: 180000 });
  check('autopilot clears chamber 12 (final pivot)', await page4.evaluate(() => window.__pivot.state.won === true));
  check('last-chamber complete screen hides Next, titles All Chambers Clear', await page4.evaluate(() =>
    document.getElementById('btn-next').classList.contains('hidden') &&
    document.getElementById('complete-title').textContent === 'All Chambers Clear'));
  await page4.screenshot({ timeout: 300000, path: path.join(SHOTS_DIR, 'chamber12-1280x720.png') });
  console.log('render-check: chamber 12 shot captured');
  await context4.close();

  // --- void fail bundle (chamber 3 has open edges) ----------------------------
  const contextV = await browser.newContext({ viewport: { width: 1280, height: 720 }, timezoneId: 'Asia/Bangkok' });
  const pageV = await contextV.newPage();
  pageV.on('console', (msg) => { if (msg.type() === 'error') errors.push(`void console: ${msg.text()}`); });
  pageV.on('pageerror', (err) => errors.push(`void pageerror: ${String(err)}`));
  await pageV.goto(`http://127.0.0.1:${port}/?chamber=3`, { waitUntil: 'domcontentloaded', timeout: 30000 });
  await pageV.waitForFunction(() => window.__pivot && window.__pivot.state.phase === 'playing', null, { timeout: 30000 });
  // Find a rotation line that falls out of the chamber, searching the
  // same pure sim the game runs; then replay it through the public
  // rotate hook so the void bundle fires in the real game.
  const voidPath = await pageV.evaluate(async () => {
    const phys = await import('/physics.js');
    const chamber = phys.chamberById(3);
    const start = phys.createRun(chamber);
    const keyOf = (x, y, g, m) => x + ',' + y + ',' + g + ',' + m;
    const seen = new Set([keyOf(start.orb.x, start.orb.y, start.gravIdx, start.collectedMask)]);
    const queue = [{ x: start.orb.x, y: start.orb.y, g: start.gravIdx, m: start.collectedMask, path: [] }];
    while (queue.length > 0) {
      const cur = queue.shift();
      for (const dir of ['L', 'R']) {
        const g2 = (cur.g + (dir === 'R' ? 1 : 3)) % 4;
        const fall = phys.simulateFall(chamber, cur.x, cur.y, g2, cur.m);
        if (fall.outcome === 'void') return [...cur.path, dir];
        if (fall.outcome !== 'landed') continue;
        const k = keyOf(fall.x, fall.y, g2, fall.mask);
        if (!seen.has(k)) {
          seen.add(k);
          queue.push({ x: fall.x, y: fall.y, g: g2, m: fall.mask, path: [...cur.path, dir] });
        }
      }
    }
    return null;
  });
  check('a void-death line exists on chamber 3 (search found one)', Array.isArray(voidPath) && voidPath.length > 0, JSON.stringify(voidPath));
  if (voidPath) {
    await pageV.evaluate(() => window.__pivot.startChamber(3));
    for (const dir of voidPath) {
      await pageV.evaluate((d) => window.__pivot.rotate(d), dir);
      await pageV.waitForFunction(() => !window.__pivot.feel().falling, null, { timeout: 10000 });
    }
    await pageV.waitForFunction(() => window.__pivot.state.phase === 'gameover', null, { timeout: 10000 });
    check('void fail bundle fired (fail + void counters + game-over screen names the void)',
      await pageV.evaluate(() => window.__pivot.feel().fxCounts.fail >= 1 &&
        window.__pivot.feel().fxCounts.void >= 1 &&
        !document.getElementById('gameover').classList.contains('hidden') &&
        document.getElementById('gameover-title').textContent === 'Lost to the Void'));
    await pageV.waitForFunction(() => window.__pivot.feel().voidGone === true, null, { timeout: 5000 });
    check('orb stays gone after the void fall (no orb floating outside the chamber)', true);
    await pageV.screenshot({ timeout: 300000, path: path.join(SHOTS_DIR, 'void-gameover-1280x720.png') });
    console.log('render-check: void shot captured');
  }
  await contextV.close();

  // --- toggles + FPS guard ----------------------------------------------------
  const contextG = await browser.newContext({ viewport: { width: 1280, height: 720 }, timezoneId: 'Asia/Bangkok' });
  const pageG = await contextG.newPage();
  pageG.on('console', (msg) => { if (msg.type() === 'error') errors.push(`fps-guard console: ${msg.text()}`); });
  pageG.on('pageerror', (err) => errors.push(`fps-guard pageerror: ${String(err)}`));
  await pageG.goto(`http://127.0.0.1:${port}/`, { waitUntil: 'domcontentloaded', timeout: 30000 });
  await pageG.waitForFunction(() => window.__pivot, null, { timeout: 30000 });
  await pageG.evaluate(() => window.__pivot.setFlash(false));
  check('flash toggle turns flashing off (persisted)', await pageG.evaluate(() => window.__pivot.feel().flashEnabled === false && window.__pivot.save.settings.flash === false));
  await pageG.evaluate(() => window.__pivot.setFlash(true));
  await pageG.evaluate(() => window.__pivot.setMusic(false));
  check('music toggle stops the loop', await pageG.evaluate(() => window.__pivot.audio().musicPlaying === false));
  await pageG.evaluate(() => window.__pivot.setMusic(true));
  const shakeLive = await pageG.evaluate(() => { window.__pivot.startChamber(1); window.__pivot.rotate('R'); return window.__pivot.feel(); });
  check('rotate leaves live trauma for the shake-gate probe', shakeLive.trauma > 0, JSON.stringify(shakeLive));
  const noShake = await pageG.evaluate(() => { window.__pivot.setShake(0); window.__pivot.rotate('L'); return window.__pivot.feel(); });
  check('shake slider at 0 gates the shake (amplitude 0 while trauma is live)',
    noShake.shakeSetting === 0 && noShake.shakeAmp === 0 && noShake.trauma > 0, JSON.stringify(noShake));
  await pageG.evaluate(() => window.__pivot.setTextSize('large'));
  check('large text applies the text-large body class and persists',
    await pageG.evaluate(() => document.body.classList.contains('text-large') && window.__pivot.save.settings.textSize === 'large'));
  await pageG.evaluate(() => window.__pivot.setContrast(true));
  check('high contrast applies the high-contrast body class and persists',
    await pageG.evaluate(() => document.body.classList.contains('high-contrast') && window.__pivot.save.settings.contrast === true));
  await pageG.evaluate(() => { window.__pivot.setTextSize('normal'); window.__pivot.setContrast(false); window.__pivot.setShake(1); });
  check('accessibility toggles switch back off',
    await pageG.evaluate(() => !document.body.classList.contains('text-large') && !document.body.classList.contains('high-contrast')));
  await pageG.evaluate(() => window.__pivot.startChamber(1));
  check('HUD resets to full moves + zeroed clock on restart (no stale max)',
    await pageG.evaluate(() => document.getElementById('hud-moves').textContent.includes('Moves left 8') &&
      document.getElementById('hud-cores').textContent.includes('Cores 1/5') &&
      document.getElementById('hud-time').textContent.trim() === 'Time 0:00'));
  await pageG.waitForTimeout(1200);
  check('perf readout names fps and render scale',
    await pageG.evaluate(() => /\d+ fps · render scale [12]x/.test(document.getElementById('perf-readout').textContent)),
    await pageG.evaluate(() => document.getElementById('perf-readout').textContent));
  const backingBefore = await pageG.evaluate(() => {
    Object.defineProperty(window, 'devicePixelRatio', { value: 2, configurable: true });
    window.dispatchEvent(new Event('resize'));
    return document.getElementById('game').width;
  });
  check('high-DPI backing store starts at 2x', backingBefore === 2560, `canvas width=${backingBefore}`);
  await pageG.evaluate(() => window.__pivot.triggerFpsGuard());
  check('FPS guard drops the DPR cap to 1', await pageG.evaluate(() => window.__pivot.dprCap === 1));
  const backingAfter = await pageG.evaluate(() => document.getElementById('game').width);
  check('canvas backing store shrinks to 1x after the guard', backingAfter === 1280, `canvas width=${backingAfter}`);
  await contextG.close();

  // --- portrait framing ----------------------------------------------------
  const contextP = await browser.newContext({ viewport: { width: 540, height: 1170 }, timezoneId: 'Asia/Bangkok' });
  const pageP = await contextP.newPage();
  pageP.on('console', (msg) => { if (msg.type() === 'error') errors.push(`portrait console: ${msg.text()}`); });
  pageP.on('pageerror', (err) => errors.push(`portrait pageerror: ${String(err)}`));
  await pageP.goto(`http://127.0.0.1:${port}/?chamber=1`, { waitUntil: 'domcontentloaded', timeout: 30000 });
  await pageP.waitForFunction(() => window.__pivot && window.__pivot.state.phase === 'playing', null, { timeout: 30000 });
  const portrait = await pageP.evaluate(() => window.__pivot.info().layout);
  check('portrait layout is portrait-aware and the chamber fits the width',
    portrait.portrait === true && portrait.ox >= 0 && portrait.ox + portrait.gw <= portrait.W + 2 && portrait.cell >= 30,
    JSON.stringify(portrait));
  check('portrait HUD pills are visible (no clipped HUD)',
    await pageP.evaluate(() => {
      const hud = document.getElementById('hud');
      const r = hud.getBoundingClientRect();
      return !hud.classList.contains('hidden') && r.width > 0 && r.top >= 0;
    }));
  await pageP.screenshot({ timeout: 300000, path: path.join(SHOTS_DIR, 'portrait-gameplay.png') });
  console.log('render-check: portrait shot captured');
  await contextP.close();

  if (errors.length > 0) {
    console.error('render-check: console/page errors:');
    for (const e of errors) console.error('  ' + e);
    failures.push(`${errors.length} console/page error(s)`);
  }
} catch (err) {
  console.error('render-check: FAIL —', err.message);
  failures.push(err.message);
} finally {
  if (browser) await browser.close().catch(() => {});
  server.close();
}

if (failures.length > 0) { console.error(`render-check: ${failures.length} failure(s)`); process.exit(1); }
console.log(`render-check: PASS — shots in ${SHOTS_DIR} — INSPECT BY EYE (menu, chambers, gameplay, chambers 3 + 12)`);
