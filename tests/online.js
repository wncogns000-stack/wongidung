// 에뮬레이터에 붙여서 게임 화면의 온라인 순위표 흐름을 확인해요. (npm run test:online)
const { chromium } = require('playwright');
const fs = require('fs'), http = require('http'), path = require('path');
// 설정을 넣은 사본을 진짜 로컬 서버로 띄워요. (route.fulfill로 바꿔 넣으면 Chrome이 공개 페이지로 보고 127.0.0.1 접근을 막아요)
const BASE = 'http://127.0.0.1:8766/';
const SDK = path.dirname(require.resolve('firebase/package.json')) + path.sep;
const SHOTS = path.join(__dirname, 'shots') + path.sep;
const PUB = path.join(__dirname, '..', 'public');
const CONFIG = "const FIREBASE_CONFIG = {apiKey:'demo-key', authDomain:'demo-ipche.firebaseapp.com', projectId:'demo-ipche', appId:'1:1:web:1'};";
const CONFIG_RE = /const FIREBASE_CONFIG = (?:null|\{[^{}]*\});/;  // 설정값이 들어 있어도 null이어도 찾아요
const TYPES = { '.html': 'text/html; charset=utf-8', '.png': 'image/png', '.webp': 'image/webp', '.js': 'text/javascript' };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const results = [];
const check = (name, ok, info = '') => { results.push({ name, ok }); console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${info ? ' — ' + info : ''}`); };

function serve(port, rewrite) {
  return http.createServer((req, res) => {
    let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (p.endsWith('/')) p += 'index.html';
    const file = path.join(PUB, path.normalize(p));
    if (!file.startsWith(PUB) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); return res.end(); }
    const ext = path.extname(file);
    res.writeHead(200, { 'Content-Type': TYPES[ext] || 'application/octet-stream' });
    res.end(ext === '.html' ? rewrite(fs.readFileSync(file, 'utf8')) : fs.readFileSync(file));
  }).listen(port, '127.0.0.1');
}
async function setup(browser, { blockSdk = false, query = '' } = {}) {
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
  await page.goto(BASE + '?debug&emulator=127.0.0.1' + query, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__ipche);
  return { ctx, page, logs };
}
async function start(page, name, level = 'easy') {
  await page.fill('#nameInput', name);
  await page.click(`#levelSeg button[data-level=${level}]`);
  await page.click('#goBtn');
  await sleep(300);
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
// exact: '온라인 순위를 불러오는 중…'을 '온라인 순위'로 착각하지 않게 똑같은 글자를 기다려요
async function waitStatus(page, want, ms = 15000, exact = false) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    const t = await page.locator('#boardStatus').textContent();
    if (exact ? t === want : t.includes(want)) return t;
    await sleep(150);
  }
  return page.locator('#boardStatus').textContent();
}
// 에뮬레이터 관리자 권한(규칙 무시)으로 게임 시간 설정을 바꿔요. 선생님 화면에서 바꾸는 것과 같은 문서예요.
const OWNER = 'http://127.0.0.1:8080/v1/projects/demo-ipche/databases/(default)/documents/';
const restVal = v => v instanceof Date ? { timestampValue: v.toISOString() }
  : Number.isInteger(v) ? { integerValue: String(v) }
  : typeof v === 'string' ? { stringValue: v }
  : Array.isArray(v) ? { arrayValue: { values: v.map(restVal) } }
  : { mapValue: { fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, restVal(x)])) } };
async function owner(method, docPath, data) {
  const r = await fetch(OWNER + docPath, { method, headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' },
    body: data ? JSON.stringify({ fields: restVal(data).mapValue.fields }) : undefined });
  if (!r.ok && !(method === 'DELETE' && r.status === 404)) throw new Error(method + ' ' + docPath + ' ' + r.status + ' ' + await r.text());
}
const at = m => new Date(Date.now() + m * 60e3);
const access = (over = {}) => owner('PATCH', 'config/access', { days: [], windows: [], updatedAt: new Date(), updatedBy: 'test', ...over });
const openFor = m => access({ override: { mode: 'open', since: at(0), until: at(m) } });
async function waitFor(page, fn, arg, ms = 15000) {
  try { await page.waitForFunction(fn, arg, { timeout: ms, polling: 150 }); return true; } catch { return false; }
}
const hoursMsg = page => page.locator('#hoursMsg').textContent();
const goEnabled = page => page.locator('#goBtn').isEnabled();
const rows = page => page.$$eval('#boardRows tr', trs => trs.map(tr => [...tr.children].map(td => td.textContent.trim())));

(async () => {
  if (!CONFIG_RE.test(fs.readFileSync(path.join(PUB, 'index.html'), 'utf8'))) throw new Error('config line not found');
  fs.mkdirSync(SHOTS, { recursive: true });
  const server = serve(8766, html => html.replace(CONFIG_RE, CONFIG));
  const browser = await chromium.launch();

  // 0) 게임 시간
  await owner('DELETE', 'config/access');
  const h = await setup(browser);
  let ok = await waitFor(h.page, () => document.getElementById('hoursMsg').textContent.includes('선생님이 열어'));
  check('no config: closed, start button disabled', ok && !(await goEnabled(h.page)), await hoursMsg(h.page));
  await h.page.screenshot({ path: SHOTS + 'o0-closed.png' });
  await h.page.fill('#nameInput', '3번 닫힘');
  await h.page.locator('#startForm').evaluate(f => f.requestSubmit());
  await sleep(300);
  check('closed: submitting does not start', await h.page.evaluate(() => window.__ipche.state().mode === 'title'));
  await openFor(40);
  ok = await waitFor(h.page, () => !document.getElementById('goBtn').disabled);
  check('teacher opens: student screen opens at once', ok && (await hoursMsg(h.page)).includes('까지 할 수 있어요'), await hoursMsg(h.page));
  const k = new Date(Date.now() + 9 * 3600e3), today = k.getUTCDay() || 7, m = k.getUTCHours() * 60 + k.getUTCMinutes();
  await access({ days: [today % 7 + 1], windows: [{ start: 740, end: 790 }] });
  ok = await waitFor(h.page, () => document.getElementById('hoursMsg').textContent.includes('다음 열림'));
  check('schedule closed: shows next opening', ok && (await hoursMsg(h.page)).includes('내일 12:20') && !(await goEnabled(h.page)), await hoursMsg(h.page));
  if (m >= 5 && m < 1400) {
    await access({ days: [today], windows: [{ start: m - 5, end: m + 30 }] });
    ok = await waitFor(h.page, () => !document.getElementById('goBtn').disabled);
    check('schedule open now: can start', ok, await hoursMsg(h.page));
  }
  // 하던 판 도중 닫히고 10분이 지나면 기록 거절
  await openFor(40);
  await waitFor(h.page, () => !document.getElementById('goBtn').disabled);
  await start(h.page, '4번 늦음');
  check('open: game starts', await h.page.evaluate(() => window.__ipche.state().mode !== 'title'));
  await access({ override: { mode: 'open', since: at(-60), until: at(-15) } });
  await sleep(1200);
  check('closing mid-game keeps the game going', await h.page.evaluate(() => ['brief', 'play', 'between'].includes(window.__ipche.state().mode)));
  await playTo(h.page, 100);
  let r = await waitRank(h.page, '게임 시간이 지나서');
  check('late score rejected with game-time message', r.t.includes('게임 시간이 지나서 순위표에는 올리지 못했어요'), r.t);
  check('again button disabled when closed', !(await h.page.locator('#againBtn').isEnabled()));
  await h.page.click('#homeBtn');
  check('closed: board still opens', await h.page.locator('#boardBtn').isEnabled());
  await access({ override: { mode: 'open', since: at(-60), until: at(-5) } });
  await sleep(800);
  check('closed 5 min ago: start blocked', !(await goEnabled(h.page)), await hoursMsg(h.page));
  // 늦은 기록이 거절될 때의 403·permission-denied 로그는 예상된 것이라 빼고 봐요
  const unexpected = h.logs.filter(x => !/permission-denied|PERMISSION_DENIED|403 \(Forbidden\)|FirebaseError|evaluation error|false for 'create'/.test(x));
  check('no errors (hours)', unexpected.length === 0, unexpected.join(' | '));
  await h.ctx.close();

  // 0-2) 선생님 화면 (?teacher). Google 팝업은 apis.google.com 이 필요해서, 시험에서는 가짜 Google 계정으로 로그인해요.
  await owner('DELETE', 'config/access');
  const stu = await setup(browser);
  const tp = await setup(browser, { query: '&teacher' });
  ok = await waitFor(tp.page, () => !document.getElementById('tLogin').hidden);
  check('teacher: dialog asks for Google login', ok && await tp.page.locator('#teacher').isVisible());
  await tp.page.evaluate(t => window.__ipche.teacherLogin(t), JSON.stringify({ sub: 'teacher-' + Date.now(), email: 'teacher@example.com', email_verified: true }));
  ok = await waitFor(tp.page, () => !document.getElementById('tSignup').hidden);
  const tuid = (await tp.page.locator('#tUid').textContent()).trim();
  check('teacher: unregistered account shows uid to register', ok && tuid.length > 10, tuid);
  await tp.page.screenshot({ path: SHOTS + 't1-signup.png' });
  await owner('PATCH', 'admins/' + tuid, { name: '담임' });
  await tp.page.click('#teacherClose');
  await tp.page.click('#teacherBtn');
  ok = await waitFor(tp.page, () => !document.getElementById('tPanel').hidden);
  const tNow = () => tp.page.locator('#tNow').textContent();
  check('teacher: registered account sees controls', ok && (await tNow()).includes('설정 없음'), await tNow());
  const saved = () => waitFor(tp.page, () => document.getElementById('tMsg').textContent.includes('저장했어요'));
  const stuOpen = want => waitFor(stu.page, w => document.getElementById('goBtn').disabled === !w, want);
  await tp.page.click('button[data-open="40"]');
  ok = await saved() && await stuOpen(true);
  check('teacher: [40분 열기] opens student screen', ok && (await tNow()).includes('열림 (선생님'), await tNow());
  await tp.page.screenshot({ path: SHOTS + 't2-panel.png' });
  await tp.page.evaluate(() => { document.getElementById('tMsg').textContent = ''; });
  await tp.page.click('#tClose');
  ok = await saved() && await stuOpen(false);
  check('teacher: [지금 닫기] closes student screen', ok && (await tNow()).includes('닫힘'), await tNow());
  if (m >= 5 && m < 1400) {
    const hhmm = x => `${String(Math.floor(x / 60)).padStart(2, '0')}:${String(x % 60).padStart(2, '0')}`;
    await tp.page.evaluate(() => { document.getElementById('tMsg').textContent = ''; });
    await tp.page.check(`#tDays input[value="${today}"]`);
    const ins = tp.page.locator('#tWins input');
    check('teacher: schedule has 5 time rows', await ins.count() === 10, String(await ins.count()));
    await ins.nth(8).fill(hhmm(m - 5)); await ins.nth(9).fill(hhmm(m + 30));  // 다섯째 칸
    await tp.page.click('#tSave');
    ok = await saved() && await stuOpen(true);
    check('teacher: saving 5th row that covers now opens', ok && (await tNow()).includes('열림 (시간표'), await tNow());
    await tp.page.evaluate(() => { document.getElementById('tMsg').textContent = ''; });
    await tp.page.click('#tClose');
    ok = await saved() && await stuOpen(false);
    check('teacher: [지금 닫기] during schedule closes', ok && (await tNow()).includes('닫힘 (선생님)'), await tNow());
    await tp.page.evaluate(() => { document.getElementById('tMsg').textContent = ''; });
    await tp.page.click('#tAuto');
    ok = await saved() && await stuOpen(true);
    check('teacher: [시간표대로] reopens by schedule', ok && (await tNow()).includes('열림 (시간표'), await tNow());
  }
  await tp.page.evaluate(() => { document.getElementById('tMsg').textContent = ''; });
  await tp.page.click('#tToday');
  ok = await saved() && await stuOpen(false);
  check('teacher: [오늘은 닫기] closes', ok && (await tNow()).includes('닫힘 (선생님)'), await tNow());
  await tp.page.evaluate(() => { document.getElementById('tMsg').textContent = ''; });
  await tp.page.locator('#tWins input').nth(0).fill('13:00');
  await tp.page.locator('#tWins input').nth(1).fill('12:00');
  await tp.page.click('#tSave');
  check('teacher: start after end is refused on screen', (await tp.page.locator('#tMsg').textContent()).includes('확인해 주세요'));
  check('no errors (teacher)', [...stu.logs, ...tp.logs].filter(x => !/apis\.google|ERR_TUNNEL|gapi/.test(x)).length === 0, [...stu.logs, ...tp.logs].join(' | '));
  await stu.ctx.close(); await tp.ctx.close();
  await openFor(120);

  // 1) 정상 연결
  const { ctx, page, logs } = await setup(browser);
  const name = `${Math.floor(Math.random() * 90 + 10)}번 온라인`;
  await start(page, name);
  await playTo(page, 321);                       // 쉬움 하트 5개 보너스 +100 → 421점
  r = await waitRank(page, '올렸어요');
  check('first score uploaded', r.t.includes('온라인 순위표에 올렸어요'), `${r.t} (${r.ms}ms)`);
  await page.screenshot({ path: SHOTS + 'o1-result.png' });

  await page.click('#resBoardBtn');
  let st = await waitStatus(page, '온라인 순위', 15000, true);
  let rs = await rows(page);
  check('online board shows the record', st === '온라인 순위' && rs.some(x => x[1] === name && x[2] === '421'), st + ' ' + JSON.stringify(rs.slice(0, 4)));
  check('scope buttons shown when online', await page.locator('#boardScopes').isVisible() && await page.locator('#boardScopes button[data-scope=local]').isVisible());
  check('no room scope button', await page.locator('#boardScopes button[data-scope=room]').count() === 0);
  await page.screenshot({ path: SHOTS + 'o2-board.png' });

  await page.click('#boardScopes button[data-scope=local]');
  st = await waitStatus(page, '이 기기에 저장된 기록');
  rs = await rows(page);
  check('local scope still works', rs.some(x => x[1] === name && x[2] === '421'), st + ' ' + JSON.stringify(rs.slice(0, 3)));
  await page.click('#boardScopes button[data-scope=all]');
  await page.click('#boardClose');

  await page.click('#againBtn'); await sleep(300);
  await playTo(page, 10);                        // 110점: 예전 기록보다 낮음
  r = await waitRank(page, '그대로');
  check('lower score keeps old record', r.t.includes('예전 최고 기록이 그대로'), r.t);

  await page.click('#againBtn'); await sleep(300);
  await playTo(page, 500);                       // 600점
  r = await waitRank(page, '올렸어요');
  check('higher score replaces record', r.t.includes('온라인 순위표에 올렸어요'), r.t);

  // 같은 학생이 다른 기기(새 익명 계정)에서 더 낮은 점수로 → 순위표에는 이름당 한 줄
  const other = await setup(browser);
  await start(other.page, name);
  await playTo(other.page, 100);                 // 200점
  r = await waitRank(other.page, '올렸어요');
  check('same name from another device uploads', r.t.includes('온라인 순위표에 올렸어요'), r.t);
  await other.page.click('#resBoardBtn');
  st = await waitStatus(other.page, '온라인 순위', 15000, true);
  rs = await rows(other.page);
  const mine = rs.filter(x => x[1] === name);
  check('one row per name, best score shown', mine.length === 1 && mine[0][2] === '600', JSON.stringify(rs));
  const scores = rs.map(x => Number(x[2].replace(/,/g, '')));
  check('board sorted high to low', scores.every((v, i) => !i || scores[i - 1] >= v), scores.join(','));
  check('no errors (online)', logs.length === 0 && other.logs.length === 0, [...logs, ...other.logs].join(' | '));
  await other.ctx.close();
  await ctx.close();

  // 2) SDK가 막힌 학교망: 게임 시간을 확인할 수 없어 시작은 막히고, 순위표는 이 기기 기록으로
  const b = await setup(browser, { blockSdk: true });
  ok = await waitFor(b.page, () => document.getElementById('hoursMsg').textContent.includes('연결이 안 돼서'), null, 20000);
  check('blocked SDK: start blocked with connection message', ok && !(await goEnabled(b.page)), await hoursMsg(b.page));
  await b.page.click('#boardBtn');
  st = await waitStatus(b.page, '이 기기 기록을 보여 줘요');
  check('board falls back when SDK blocked', st.includes('온라인 연결이 안 돼서'), st);
  await b.ctx.close();

  // 3) 판 도중 Firestore 서버가 응답하지 않을 때 (시간 제한 확인)
  const c = await setup(browser);
  await waitFor(c.page, () => !document.getElementById('goBtn').disabled);
  await start(c.page, '2번 느림', 'normal');
  await c.page.route('http://127.0.0.1:8080/**', route => route.abort());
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
