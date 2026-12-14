// 에뮬레이터에 붙여서 게임 화면의 온라인 순위표 흐름을 확인해요.
const { chromium } = require('playwright');
const fs = require('fs'), http = require('http'), path = require('path');
// 설정을 넣은 사본을 진짜 로컬 서버로 띄워요. (route.fulfill로 바꿔 넣으면 Chrome이 공개 페이지로 보고 127.0.0.1 접근을 막아요)
const BASE = 'http://127.0.0.1:8766/';
const SDK = path.dirname(require.resolve('firebase/package.json')) + path.sep;
const SHOTS = path.join(__dirname, 'shots') + path.sep;
const GAME = path.join(__dirname, '..', 'public', 'index.html');
const CONFIG = "const FIREBASE_CONFIG = {apiKey:'demo-key', authDomain:'demo-ipche.firebaseapp.com', projectId:'demo-ipche', appId:'1:1:web:1'};";
const sleep = ms => new Promise(r => setTimeout(r, ms));
const results = [];
const check = (name, ok, info = '') => { results.push({ name, ok }); console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${info ? ' — ' + info : ''}`); };

async function setup(browser, { blockSdk = false, blockFirestore = false } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1100, height: 780 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  const logs = [];
  page.on('pageerror', e => logs.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') logs.push(m.type() + ': ' + m.text().slice(0, 160)); });
  await page.route('https://www.gstatic.com/firebasejs/13.4.0/*', async route => {
    if (blockSdk) return route.abort();
    const file = SDK + new URL(route.request().url()).pathname.split('/').pop();
    await route.fulfill({ status: 200, contentType: 'text/javascript', headers: { 'Access-Control-Allow-Origin': '*' }, body: fs.readFileSync(file) });
  });
  if (blockFirestore) await page.route('http://127.0.0.1:8080/**', route => route.abort());
  await page.goto(BASE + '?debug&emulator=127.0.0.1', { waitUntil: 'load' });
  await page.waitForFunction(() => window.__ipche);
  return { ctx, page, logs };
}
async function playTo(page, raw) {
  await page.evaluate(raw => { const G = window.__ipche.state(); G.score = raw; window.__ipche.finish(true); }, raw);
}
const rankText = page => page.locator('#resRank').textContent();
async function waitRank(page, want, ms = 20000) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) { const t = await rankText(page); if (t.includes(want)) return { t, ms: Date.now() - t0 }; await sleep(150); }
  return { t: await rankText(page), ms: Date.now() - t0 };
}
async function waitStatus(page, want, ms = 15000) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) { const t = await page.locator('#boardStatus').textContent(); if (t.includes(want)) return t; await sleep(150); }
  return page.locator('#boardStatus').textContent();
}
const rows = page => page.$$eval('#boardRows tr', trs => trs.map(tr => [...tr.children].map(td => td.textContent.trim())));

(async () => {
  const src = fs.readFileSync(GAME, 'utf8');
  if (!src.includes('const FIREBASE_CONFIG = null;')) throw new Error('config line not found');
  const html = src.replace('const FIREBASE_CONFIG = null;', CONFIG);
  fs.mkdirSync(SHOTS, { recursive: true });
  const server = http.createServer((req, res) => {
    if (req.url !== '/' && !req.url.startsWith('/?')) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); res.end(html);
  }).listen(8766, '127.0.0.1');
  const browser = await chromium.launch();

  // 1) 정상 연결
  const { ctx, page, logs } = await setup(browser);
  const name = '온라인' + Math.floor(Math.random() * 900 + 100);
  await page.fill('#nameInput', name);
  await page.fill('#roomInput', '6-3');
  await page.click('#levelSeg button[data-level=easy]');
  await page.click('#goBtn');
  await sleep(300);
  await playTo(page, 321);                       // 쉬움 하트 5개 보너스 +100 → 421점
  let r = await waitRank(page, '올렸어요');
  check('first score uploaded', r.t.includes('온라인 순위표에 올렸어요'), `${r.t} (${r.ms}ms)`);
  await page.screenshot({ path: SHOTS + 'o1-result.png' });

  await page.click('#resBoardBtn');
  let st = await waitStatus(page, '전체 온라인 순위');
  let rs = await rows(page);
  check('all board shows online rows', st.includes('전체 온라인 순위') && rs.some(x => x[1].startsWith(name) && x[2] === '421'), st + ' ' + JSON.stringify(rs.slice(0, 4)));
  await page.screenshot({ path: SHOTS + 'o2-board-all.png' });
  check('local scope button shown when online', await page.locator('#boardScopes button[data-scope=local]').isVisible());

  await page.click('#boardScopes button[data-scope=room]');
  st = await waitStatus(page, '반 코드 6-3 · 온라인 순위');
  rs = await rows(page);
  check('room board shows the record', st.includes('반 코드 6-3') && rs.some(x => x[1] === name && x[2] === '421'), st + ' ' + JSON.stringify(rs.slice(0, 4)));

  await page.click('#boardScopes button[data-scope=local]');
  st = await waitStatus(page, '이 기기에 저장된 기록');
  rs = await rows(page);
  check('local scope still works', rs.some(x => x[1].startsWith(name) && x[2] === '421'), st + ' ' + JSON.stringify(rs.slice(0, 3)));
  await page.click('#boardClose');

  await page.click('#againBtn'); await sleep(300);
  await playTo(page, 10);                        // 110점: 예전 기록보다 낮음
  r = await waitRank(page, '그대로');
  check('lower score keeps old record', r.t.includes('예전 최고 기록이 그대로'), r.t);

  await page.click('#againBtn'); await sleep(300);
  await playTo(page, 500);                       // 600점
  r = await waitRank(page, '올렸어요');
  check('higher score replaces record', r.t.includes('온라인 순위표에 올렸어요'), r.t);
  await page.click('#resBoardBtn');
  await page.click('#boardScopes button[data-scope=all]');
  st = await waitStatus(page, '전체 온라인 순위');
  rs = await rows(page);
  const mine = rs.filter(x => x[1].startsWith(name));
  check('one row per name, with new best', mine.length === 1 && mine[0][2] === '600', JSON.stringify(mine));
  const scores = rs.map(x => Number(x[2].replace(/,/g, '')));
  check('board sorted high to low', scores.every((v, i) => !i || scores[i - 1] >= v), scores.join(','));
  await page.click('#boardClose');
  check('no errors (online)', logs.length === 0, logs.join(' | '));
  await ctx.close();

  // 2) SDK가 막힌 학교망
  const b = await setup(browser, { blockSdk: true });
  await b.page.fill('#nameInput', '막힘');
  await b.page.click('#goBtn'); await sleep(300);
  await playTo(b.page, 200);
  r = await waitRank(b.page, '이 기기에만');
  check('blocked SDK falls back to local', r.t.includes('이 기기에만 저장했어요'), `${r.t} (${r.ms}ms)`);
  await b.page.click('#resBoardBtn');
  st = await waitStatus(b.page, '이 기기 기록을 보여 줘요');
  check('board falls back when SDK blocked', st.includes('온라인 연결이 안 돼서'), st);
  await b.ctx.close();

  // 3) Firestore 서버가 응답하지 않을 때 (시간 제한 확인)
  const c = await setup(browser, { blockFirestore: true });
  await c.page.fill('#nameInput', '느림');
  await c.page.click('#goBtn'); await sleep(300);
  await playTo(c.page, 200);
  r = await waitRank(c.page, '이 기기에만', 25000);
  check('unreachable Firestore times out', r.t.includes('이 기기에만 저장했어요') && r.ms < 20000, `${r.t} (${r.ms}ms)`);
  await c.ctx.close();

  await browser.close();
  server.close();
  const failed = results.filter(x => !x.ok).length;
  console.log(`\n${results.length - failed}/${results.length} passed`);
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
