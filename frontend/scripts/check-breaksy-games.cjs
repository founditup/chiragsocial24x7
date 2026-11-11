const { chromium } = require('playwright');
const { PNG } = require('pngjs');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const base = process.env.BREAKSY_GAMES_URL || 'http://127.0.0.1:4187';
const output = path.resolve(__dirname, '../../output/game-review');
fs.mkdirSync(output, { recursive: true });

function pixels(buffer) {
  const png = PNG.sync.read(buffer);
  const colors = new Set();
  for (let i = 0; i < png.data.length; i += 128) colors.add(png.data.subarray(i, i + 3).toString('hex'));
  assert.ok(colors.size > 50, `Scene appears blank: ${colors.size} sampled colors`);
  return { width: png.width, height: png.height, sampledColors: colors.size };
}

(async () => {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const results = [];
  try {
    for (const viewport of [{ width: 390, height: 844 }, { width: 1366, height: 900 }]) {
      const context = await browser.newContext({ viewport });
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      await page.goto(`${base}/breaksy-games/run/index.html?days=7&level=5&userId=qa-run-${viewport.width}`);
      await page.locator('#start').click();
      await page.waitForTimeout(1500);
      const before = await page.locator('#scene').screenshot();
      await page.keyboard.press('ArrowLeft');
      await page.keyboard.press('ArrowUp');
      await page.waitForTimeout(700);
      const after = await page.locator('#scene').screenshot();
      assert.notDeepEqual(before, after, '3D scene must move');
      const canvas = pixels(after);
      await page.screenshot({ path: path.join(output, `run-${viewport.width}.png`) });
      await page.locator('#pause').click();
      const paused = await page.locator('#score').innerText();
      await page.waitForTimeout(500);
      assert.equal(await page.locator('#score').innerText(), paused, 'Pause must freeze score');
      await page.locator('#resume').click();
      await page.waitForTimeout(500);
      assert.notEqual(await page.locator('#score').innerText(), paused, 'Resume must advance score');
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
      results.push({ game: 'run', viewport, canvas, errors });
      assert.deepEqual(errors, []);
      await context.close();

      const puzzle = await browser.newContext({ viewport });
      const boardPage = await puzzle.newPage();
      const puzzleErrors = [];
      boardPage.on('pageerror', error => puzzleErrors.push(error.message));
      const puzzleURL = `${base}/breaksy-games/crush/index.html?userId=qa-crush-${viewport.width}`;
      await boardPage.goto(puzzleURL);
      await boardPage.locator('[data-action=choose]').click();
      await boardPage.screenshot({ path: path.join(output, `crush-map-${viewport.width}.png`) });
      await boardPage.locator('[data-action=settings]').click();
      await boardPage.locator('[data-setting=reduced]').check();
      await boardPage.locator('[data-setting=sound]').uncheck();
      await boardPage.locator('[data-action=close-dialog]').click();
      await boardPage.locator('[data-level="1"]').click();
      await boardPage.locator('[data-action=start]').click();
      const snapshot = () => boardPage.evaluate(() => window.__CRUSH_QA__.snapshot());
      assert.equal(await boardPage.locator('[data-cell]').count(), 64);
      await boardPage.screenshot({ path: path.join(output, `crush-${viewport.width}.png`) });
      const first = await snapshot();
      const pair = first.validMoves[0];
      await boardPage.locator(`[data-cell="${pair[0]}"]`).click();
      await boardPage.locator(`[data-cell="${pair[1]}"]`).click();
      await boardPage.waitForFunction(() => !window.__CRUSH_QA__.snapshot().busy);
      assert.equal((await snapshot()).moves, first.moves - 1);
      let moves = 1;
      while ((await snapshot()).view === 'game' && moves < 40) {
        const state = await snapshot();
        const next = state.validMoves[0];
        assert.ok(next, 'Puzzle must remain playable');
        await boardPage.locator(`[data-cell="${next[0]}"]`).click();
        await boardPage.locator(`[data-cell="${next[1]}"]`).click();
        await boardPage.waitForFunction(() => !window.__CRUSH_QA__.snapshot().busy);
        moves++;
      }
      const result = await snapshot();
      assert.ok(['win', 'loss'].includes(result.view), 'Level must end at its goal or move budget');
      await boardPage.screenshot({ path: path.join(output, `crush-result-${viewport.width}.png`) });
      await boardPage.locator('[data-action=retry]').click();
      await boardPage.locator('[data-action=start]').click();
      assert.equal((await snapshot()).moves, first.moves, 'Replay must restore move budget');
      assert.notEqual((await snapshot()).run.id, first.run.id, 'Replay must have a fresh run identity');
      await boardPage.reload();
      await boardPage.waitForFunction(() => window.__CRUSH_QA__?.snapshot().view === 'map');
      assert.equal((await snapshot()).progress.unlocked, result.progress.unlocked, 'Level progress must survive reload');
      assert.equal(await boardPage.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
      results.push({ game: 'crush', viewport, moves, outcome: result.view, reload: 'passed', replay: 'passed', errors: puzzleErrors });
      assert.deepEqual(puzzleErrors, []);
      await puzzle.close();
    }
  } finally { await browser.close(); }
  fs.writeFileSync(path.join(output, 'game-verification.json'), JSON.stringify(results, null, 2));
  console.log(JSON.stringify(results, null, 2));
})().catch(error => { console.error(error); process.exitCode = 1; });
