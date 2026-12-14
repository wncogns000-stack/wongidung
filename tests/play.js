// 입체 쓱싹 브라우저 테스트: 화면, 베기, 오답, 끝까지 진행, 순위표, 모바일
const { chromium } = require('playwright');
const fs = require('fs'), http = require('http'), path = require('path');
const SHOTS = path.join(__dirname, 'shots') + path.sep;
const BASE = 'http://127.0.0.1:8765/';
const GAME = path.join(__dirname, '..', 'public', 'index.html');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const results = [];
const check = (name, ok, info = '') => { results.push({ name, ok, info }); console.log((ok ? 'PASS ' : 'FAIL ') + name + (info ? ' — ' + info : '')); };

async function swipeThrough(page, o) {
  const box = await page.locator('#cv').boundingBox();
  const x = box.x + o.x, y = box.y + o.y;
  await page.mouse.move(x, y - 55);
  await page.mouse.down();
  for (let i = 1; i <= 6; i++) await page.mouse.move(x + i * .5, y - 55 + i * 18.3);
  await page.mouse.up();
}
async function findObj(page, wantYes) {
  return page.evaluate(want => {
    const G = window.__ipche.state();
    const H = document.getElementById('cv').getBoundingClientRect().height;
    const o = G.objs.find(o => !o.dead && !o.demo && o.wait <= 0 && o.yes === want && o.y < H * .75 && o.y > H * .1);
    return o ? { x: o.x, y: o.y, kind: o.kind } : null;
  }, wantYes);
}

(async () => {
  fs.mkdirSync(SHOTS, { recursive: true });
  const server = http.createServer((req, res) => {
    if (req.url !== '/' && !req.url.startsWith('/?') && !req.url.startsWith('/index.html')) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); res.end(fs.readFileSync(GAME));
  }).listen(8765, '127.0.0.1');
  const browser = await chromium.launch();
  const errors = [];

  // 1) 데스크톱: 시작 화면 → 미션 카드 → 베기
  const ctx = await browser.newContext({ viewport: { width: 1200, height: 820 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  await page.goto(BASE + '?debug', { waitUntil: 'load' });
  await sleep(1800);
  await page.screenshot({ path: SHOTS + '1-title.png' });
  check('title visible', await page.locator('#startLayer').isVisible());
  check('demo shapes fly on title', await page.evaluate(() => window.__ipche.state().objs.length > 0));

  await page.fill('#nameInput', '테스트');
  await page.fill('#roomInput', ' 6-3 ');
  await page.click('#goBtn');
  await sleep(600);
  await page.screenshot({ path: SHOTS + '2-brief.png' });
  const st = await page.evaluate(() => { const G = window.__ipche.state(); return { mode: G.mode, room: G.room, name: G.name, plan: G.plan.map(m => m.cat), hearts: G.hearts }; });
  check('brief mode after start', st.mode === 'brief', JSON.stringify(st));
  check('room key cleaned', st.room === '6-3', st.room);
  check('plan has 8 stages in order', st.plan.join(',') === 'name,part,life,view,spin,kind,compare,net', st.plan.join(','));
  await page.keyboard.press('Space');
  await sleep(200);
  check('space skips brief', await page.evaluate(() => window.__ipche.state().mode === 'play'));

  // 맞는 도형 베기
  let target = null;
  for (let i = 0; i < 60 && !target; i++) { await sleep(100); target = await findObj(page, true); }
  check('a correct shape appears', !!target, JSON.stringify(target));
  if (target) {
    const before = await page.evaluate(() => window.__ipche.state().score);
    await swipeThrough(page, target);
    await sleep(120);
    const after = await page.evaluate(() => { const G = window.__ipche.state(); return { score: G.score, good: G.good, combo: G.combo }; });
    check('cutting a correct shape scores', after.score > before && after.good >= 1, JSON.stringify(after));
    await page.screenshot({ path: SHOTS + '3-cut.png' });
  }
  // 틀린 도형 베기
  let wrong = null;
  for (let i = 0; i < 80 && !wrong; i++) { await sleep(100); wrong = await findObj(page, false); }
  check('a wrong shape appears', !!wrong, JSON.stringify(wrong));
  if (wrong) {
    const before = await page.evaluate(() => window.__ipche.state().hearts);
    await swipeThrough(page, wrong);
    await sleep(150);
    const after = await page.evaluate(() => { const G = window.__ipche.state(); return { hearts: G.hearts, bad: G.bad, mistakes: G.mistakes.length, combo: G.combo }; });
    const bubble = await page.locator('#bubble').textContent();
    check('cutting a wrong shape costs a heart', after.hearts === before - 1 && after.bad === 1, JSON.stringify(after));
    check('owl explains the mistake', (await page.locator('#bubble').isVisible()) && bubble.length > 5, bubble);
    await page.screenshot({ path: SHOTS + '4-wrong.png' });
  }
  // 멈춤
  await page.click('#pauseBtn');
  await sleep(200);
  check('pause works', await page.evaluate(() => window.__ipche.state().mode === 'paused') && await page.locator('#pauseLayer').isVisible());
  await page.click('#resumeBtn');
  await sleep(100);
  check('resume works', await page.evaluate(() => window.__ipche.state().mode !== 'paused'));
  await ctx.close();

  // 2) 빠른 속도로 끝까지: 맞는 도형만 계속 베기
  const ctx2 = await browser.newContext({ viewport: { width: 1100, height: 780 }, deviceScaleFactor: 1 });
  const p2 = await ctx2.newPage();
  p2.on('console', m => { if (m.type() === 'error') errors.push('console(2): ' + m.text()); });
  p2.on('pageerror', e => errors.push('pageerror(2): ' + e.message));
  await p2.goto(BASE + '?debug&speed=3', { waitUntil: 'load' });
  await sleep(500);
  await p2.fill('#nameInput', '별빛');
  await p2.fill('#roomInput', '6-3');
  await p2.click('#levelSeg button[data-level=easy]');
  await p2.click('#goBtn');
  const shotCats = new Set();
  const seenCats = new Set();
  let netShot = false, spinShot = false, lifeShot = false;
  const t0 = Date.now();
  while (Date.now() - t0 < 120000) {
    const s = await p2.evaluate(() => { const G = window.__ipche.state(); return { mode: G.mode, cat: G.mission && G.mission.cat, stage: G.stage }; });
    if (s.mode === 'over') break;
    if (s.cat) seenCats.add(s.cat);
    if (s.mode === 'brief' && s.cat === 'spin' && !spinShot) { await sleep(150); await p2.screenshot({ path: SHOTS + '5-spin-brief.png' }); spinShot = true; }
    if (s.mode === 'play') {
      const o = await findObj(p2, true);
      if (o) await swipeThrough(p2, o);
      if (!shotCats.has(s.cat)) {
        const vis = await p2.evaluate(() => { const H = document.getElementById('cv').getBoundingClientRect().height; return window.__ipche.state().objs.filter(o => o.wait <= 0 && o.y < H * .8).length; });
        if (vis >= (s.cat === 'net' ? 2 : 3)) { await p2.screenshot({ path: SHOTS + 'stage-' + s.stage + '-' + s.cat + '.png' }); shotCats.add(s.cat); }
      }
    }
    await sleep(40);
  }
  const end = await p2.evaluate(() => { const G = window.__ipche.state(); return { mode: G.mode, score: G.score, stars: G.stars, good: G.good, bad: G.bad, missed: G.missed, hearts: G.hearts, stage: G.stage }; });
  check('full run reaches results', end.mode === 'over' && end.stage === 7, JSON.stringify(end));
  check('stage screenshots', shotCats.size >= 6, [...shotCats].join(','));
  check('all 8 stage kinds were played', seenCats.size === 8, [...seenCats].join(','));
  await sleep(400);
  check('result layer shown', await p2.locator('#resultLayer').isVisible());
  console.log('result text:', (await p2.locator('#resultLayer .card').innerText()).replace(/\s+/g, ' ').slice(0, 400));
  await p2.screenshot({ path: SHOTS + '8-result.png' });
  const recs = await p2.evaluate(() => window.__ipche.records('easy'));
  const recs2 = recs;
  check('local record saved', recs2.length === 1 && recs2[0].name === '별빛' && recs2[0].room === '6-3', JSON.stringify(recs2));
  await p2.click('#resBoardBtn');
  await sleep(300);
  const rows = await p2.locator('#boardRows tr').count();
  check('board shows local record', rows === 1, (await p2.locator('#boardStatus').textContent()));
  await p2.click('#boardScopes button[data-scope=room]');
  await sleep(200);
  check('room scope shows record', (await p2.locator('#boardRows tr').count()) === 1, await p2.locator('#boardStatus').textContent());
  check('local scope button hidden without firebase', !(await p2.locator('#boardScopes button[data-scope=local]').isVisible()));
  await p2.screenshot({ path: SHOTS + '9-board.png' });
  await p2.click('#boardClose');
  await p2.click('#homeBtn');
  await sleep(200);
  check('back to title', await p2.locator('#startLayer').isVisible());
  await ctx2.close();

  // 3) 모바일
  const ctx3 = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
  const p3 = await ctx3.newPage();
  p3.on('pageerror', e => errors.push('pageerror(3): ' + e.message));
  await p3.goto(BASE + '?debug&speed=0.25', { waitUntil: 'load' });
  await sleep(1200);
  await p3.screenshot({ path: SHOTS + 'm1-title.png' });
  const overflow = await p3.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  check('no sideways scroll on phone', !overflow);
  await p3.click('#goBtn');
  await sleep(500);
  await p3.screenshot({ path: SHOTS + 'm2-brief.png' });
  await sleep(1800);            // 0.25배속이라 미션 카드를 넘길 수 있을 때까지 기다려요
  await p3.tap('#brief');
  for (let i = 0; i < 100; i++) { if (await p3.evaluate(() => window.__ipche.state().mode) === 'play') break; await sleep(100); }
  await sleep(1500);
  await p3.screenshot({ path: SHOTS + 'm3-play.png' });
  // 터치로 베기
  const cdp = await ctx3.newCDPSession(p3);
  const box = await p3.locator('#cv').boundingBox();
  let to = null;
  for (let i = 0; i < 150 && !to; i++) { await sleep(100); to = await findObj(p3, true); }
  if (to) {
    const pts = Array.from({ length: 10 }, (_, i) => ({ x: box.x + to.x, y: box.y + to.y - 110 + i * 24 }));
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [pts[0]] });
    for (const p of pts.slice(1)) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [p] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await sleep(150);
    check('touch swipe cuts', await p3.evaluate(() => window.__ipche.state().good >= 1));
  } else check('touch swipe cuts', false, 'no target found');
  await ctx3.close();

  check('no page or console errors', errors.length === 0, errors.join(' | '));
  await browser.close();
  server.close();
  const failed = results.filter(r => !r.ok).length;
  console.log(`\n${results.length - failed}/${results.length} passed`);
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
