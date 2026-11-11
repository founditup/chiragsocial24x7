// Run against a local static server; instrumentation is injected only in the test browser.
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
const review = new URL('../../../../output/game-review/', import.meta.url);
await mkdir(review, { recursive: true });
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const browser = await chromium.launch({ headless: true, channel: 'chrome' });
const origin = process.env.RUN_TEST_ORIGIN || 'http://127.0.0.1:8768';
const errors = [];
try {
  for (const viewport of [{ width: 390, height: 844 }, { width: 1440, height: 900 }]) {
    const page = await browser.newPage({ viewport });
    page.on('pageerror', error => errors.push(error.message));
    await page.addInitScript(() => { window.events = []; window.ReactNativeWebView = { postMessage: value => window.events.push(JSON.parse(value)) }; });
    await page.route('**/run.js', async route => {
      const response = await route.fetch();
      await route.fulfill({ response, body: `${await response.text()}\nwindow.testRun={state,action,pickup,spawn,update,finish,start,phase,actors,blocks,fox,renderer,scene,camera,clear:()=>{while(actors.length)recycle(actors.length-1)}};` });
    });
    // Serve the entrypoint without a trailing slash to exercise clean-URL resolution.
    await page.route('**/run?*', async route => {
      const response = await page.request.get(`${origin}/breaksy-games/run/index.html`);
      await route.fulfill({ response });
    });
    await page.goto(`${origin}/breaksy-games/run?days=30&level=50&userId=qa-${viewport.width}`);
    await page.waitForFunction(() => window.testRun && window.events.some(e => e.type === 'breaksy:game-ready'));
    assert.match(await page.locator('#world').textContent(), /Paradise/);
    assert.match(await page.locator('#evolution').textContent(), /Legendary Fox/);
    await page.click('#start');
    await page.click('#sound');
    await page.waitForTimeout(400);
    assert.equal(await page.evaluate(() => window.events.filter(e => e.type === 'breaksy:game-start').length), 1);
    await page.keyboard.press('ArrowLeft');
    assert.equal(await page.evaluate(() => testRun.state.lane), 0);
    await page.keyboard.press('ArrowUp');
    assert.ok(await page.evaluate(() => testRun.state.vy > 0));
    await page.click('#pause');
    const distance = await page.evaluate(() => testRun.state.distance);
    await page.waitForTimeout(200);
    assert.equal(await page.evaluate(() => testRun.state.distance), distance);
    await page.click('#resume');
    const result = await page.evaluate(() => {
      const t = testRun; t.renderer.setAnimationLoop(null); t.start(); t.clear();
      const resetCollision = () => { t.clear(); Object.assign(t.state, { y: 0, vy: 0, roll: 0, cooldown: 0, invincible: 0, boost: 0, mind: 0, shield: false, hits: 0 }); t.fox.position.x = 0; t.state.lane = 1; };
      const collide = type => { t.spawn(type, 1, 1); t.update(.01); };
      resetCollision(); t.action('roll'); collide('smoke'); const roll = t.state.hits === 0 && t.state.survived > 0;
      resetCollision(); t.state.y = 1.7; collide('pack'); const jump = t.state.hits === 0;
      resetCollision(); collide('car'); const hit = t.state.hits === 1;
      resetCollision(); t.pickup(0); collide('car'); const air = t.state.hits === 0;
      t.pickup(1); const water = t.state.slow === 8;
      t.pickup(2); const exercise = t.state.boost === 10;
      resetCollision(); t.pickup(3); collide('car'); const shield = !t.state.shield && t.state.hits === 0;
      resetCollision(); t.spawn('shop', 1, -20); t.pickup(4); const mind = !t.actors[0].visible;
      t.start(); t.clear(); t.spawn('coin', 1, 1); t.update(.01); const coin = t.state.coins === 1;
      t.state.score = 1234; const runId = t.state.runId; t.phase('paused'); document.getElementById('finish').click(); t.finish();
      const events = window.events.filter(e => e.type === 'breaksy:game-complete');
      const complete = events.length === 1 && events[0].runId === runId && events[0].score === 1234;
      t.start(); const replay = t.state.runId !== runId && t.state.score === 0;
      document.getElementById('mode').value = 'zen';
      t.clear(); t.state.invincible = 1000; for (let i = 0; i < 1000; i++) t.update(.04);
      const recycling = t.blocks.length === 14 && t.blocks.every(b => b.position.z <= 26 && b.position.z > -171) && t.actors.length < 180;
      t.renderer.render(t.scene, t.camera);
      const gl = t.renderer.getContext(), pixel = new Uint8Array(4); gl.readPixels(10, 10, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
      return { roll, jump, hit, air, water, exercise, shield, mind, coin, complete, replay, recycling, pixel: pixel[3] > 0 };
    });
    for (const [name, passed] of Object.entries(result)) assert.equal(passed, true, `${viewport.width}: ${name}`);
    await page.screenshot({ path: new URL(`run-${viewport.width}.png`, review).pathname });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    await page.reload();
    await page.waitForFunction(() => window.testRun);
    assert.equal(await page.locator('#best').textContent(), '1,234');
    assert.equal(await page.locator('#sound').getAttribute('aria-pressed'), 'true');
    await page.goto(`${origin}/breaksy-games/run/?days=0&userId=other-${viewport.width}`);
    await page.waitForFunction(() => window.testRun);
    assert.equal(await page.locator('#best').textContent(), '0');
    assert.match(await page.locator('#world').textContent(), /Day 0/);
    assert.equal(await page.locator('#sound').getAttribute('aria-pressed'), 'false');
    await page.close();
    console.log(`PASS ${viewport.width}x${viewport.height}: controls, collisions, five powers, recycling, bridge, persistence, clean URLs, canvas`);
  }
  assert.deepEqual(errors, []);
} finally { await browser.close(); }
