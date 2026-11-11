const { chromium } = require("playwright");
const fs = require("fs");
const path = require("path");

const baseURL = process.env.BREAKSY_URL || "http://localhost:8090";
const outputDir = path.resolve(__dirname, "../docs/screenshots");
fs.mkdirSync(outputDir, { recursive: true });

async function capture(page, name, route) {
  await page.goto(`${baseURL}${route}`, { waitUntil: "networkidle" });
  await page.screenshot({ path: path.join(outputDir, `${name}.png`), fullPage: false });
  return { name, route, title: await page.title() };
}

(async () => {
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  const consoleErrors = [];
  page.on("console", (message) => {
    if (message.type() === "error") consoleErrors.push(message.text());
  });

  const captures = [];
  captures.push(await capture(page, "01-auth", "/auth"));
  await page.getByTestId("guest-btn").click();
  await page.waitForURL(`${baseURL}/`);
  await page.waitForLoadState("networkidle");
  await page.screenshot({ path: path.join(outputDir, "02-home-mobile.png") });
  captures.push({ name: "02-home-mobile", route: "/", title: await page.title() });

  const routes = [
    ["03-fox-companion", "/fox"],
    ["04-wardrobe", "/marketplace"],
    ["05-quit-plan", "/quit-plan"],
    ["06-private-selfies", "/selfies"],
    ["07-daily-checkin", "/daily-checkin"],
    ["08-rewards", "/rewards"],
    ["09-games-hub", "/games"],
    ["09b-play-tab", "/play"],
    ["14-craving-rescue", "/panic"],
    ["15-coach", "/coach"],
    ["16-community", "/social"],
    ["17-profile", "/profile"],
  ];
  for (const [name, route] of routes) captures.push(await capture(page, name, route));

  const gameChecks = [];
  for (const [index, game] of ["run", "crush"].entries()) {
    await page.goto(`${baseURL}/games`, { waitUntil: "networkidle" });
    await page.getByTestId(`game-${game}`).click();
    const frame = page.locator("iframe").contentFrame();
    await frame.locator(game === "run" ? "#start" : "#app").waitFor({ state: "visible" });
    if (game === "run") await frame.locator("#start").click();
    await page.waitForTimeout(1800);
    if (game === "run") await frame.getByRole("button", { name: "Jump", exact: true }).click();
    await page.waitForTimeout(700);
    await page.screenshot({ path: path.join(outputDir, `${10 + index}-${game}-game.png`) });
    const pixelCheck = game === "run" ? await frame.locator("canvas").evaluate((canvas) => {
      const gl = canvas.getContext("webgl2") || canvas.getContext("webgl");
      if (!gl) return { width: canvas.width, height: canvas.height, coloredSamples: 0, totalSamples: 0 };
      const points = [[0.5, 0.5], [0.5, 0.8], [0.25, 0.5], [0.75, 0.5], [0.5, 0.25], [0.1, 0.1], [0.9, 0.9]];
      let coloredSamples = 0;
      for (const [px, py] of points) {
        const value = new Uint8Array(4);
        gl.readPixels(Math.floor(canvas.width * px), Math.floor(canvas.height * py), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, value);
        if (value[0] + value[1] + value[2] > 12) coloredSamples += 1;
      }
      return { width: canvas.width, height: canvas.height, coloredSamples, totalSamples: points.length };
    }) : { screen: "Craving Crush introduction", engine: "DOM match-three" };
    gameChecks.push({ game, ...pixelCheck });
  }

  await page.setViewportSize({ width: 1366, height: 900 });
  captures.push(await capture(page, "18-home-desktop", "/"));
  await page.goto(`${baseURL}/games`, { waitUntil: "networkidle" });
  await page.getByTestId("game-run").click();
  const desktopFrame = page.locator("iframe").contentFrame();
  await desktopFrame.locator("canvas").waitFor({ state: "visible" });
  await desktopFrame.locator("#start").click();
  await page.waitForTimeout(1800);
  await desktopFrame.locator("canvas").click({ position: { x: 820, y: 400 } });
  await page.waitForTimeout(700);
  await page.screenshot({ path: path.join(outputDir, "19-game-desktop.png") });
  const desktopCanvas = await desktopFrame.locator("canvas").evaluate((canvas) => ({ width: canvas.width, height: canvas.height }));

  await browser.close();
  const result = { baseURL, captures, gameChecks, desktopCanvas, consoleErrors: [...new Set(consoleErrors)] };
  fs.writeFileSync(path.join(outputDir, "verification.json"), JSON.stringify(result, null, 2));
  console.log(JSON.stringify(result, null, 2));
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
