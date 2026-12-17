// firestore.rules 시험: 에뮬레이터(auth 9099, firestore 8080)가 켜져 있어야 해요. (npm run test:online)
import { initializeApp } from 'firebase/app';
import { getAuth, connectAuthEmulator, signInAnonymously } from 'firebase/auth';
import { getFirestore, connectFirestoreEmulator, doc, setDoc, updateDoc, getDoc, deleteDoc, serverTimestamp,
  runTransaction, collection, query, orderBy, limit, getDocs, Timestamp } from 'firebase/firestore';

const appCfg = { apiKey: 'demo-key', authDomain: 'demo-ipche.firebaseapp.com', projectId: 'demo-ipche', appId: '1:1:web:1' };
function mk(name) {
  const app = initializeApp(appCfg, name);
  const auth = getAuth(app); connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  const db = getFirestore(app); connectFirestoreEmulator(db, '127.0.0.1', 8080);
  return { app, auth, db };
}
const hex = t => Buffer.from(t, 'utf8').toString('hex');
const results = [];
async function expect(label, want, fn) {
  let got, info = '';
  try { await fn(); got = 'ok'; } catch (e) { got = e.code === 'permission-denied' ? 'denied' : 'error'; info = e.code + ' ' + e.message.slice(0, 120); }
  const pass = got === want;
  results.push(pass);
  console.log(`${pass ? 'PASS' : 'FAIL'} ${label} — 기대 ${want}, 결과 ${got}${info && !pass ? ' (' + info + ')' : ''}`);
}

// 에뮬레이터 관리자 권한(규칙 무시)으로 데이터를 넣고 지워요. 게임에서는 할 수 없는 일이에요.
const OWNER = 'http://127.0.0.1:8080/v1/projects/demo-ipche/databases/(default)/documents/';
const restVal = v => v instanceof Date ? { timestampValue: v.toISOString() }
  : Number.isInteger(v) ? { integerValue: String(v) }
  : typeof v === 'string' ? { stringValue: v }
  : Array.isArray(v) ? { arrayValue: { values: v.map(restVal) } }
  : { mapValue: { fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, restVal(x)])) } };
async function owner(method, docPath, data) {
  const r = await fetch(OWNER + docPath, { method, headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' },
    body: data ? JSON.stringify({ fields: restVal(data).mapValue.fields }) : undefined });
  if (!r.ok) throw new Error(method + ' ' + docPath + ' ' + r.status + ' ' + await r.text());
}

const A = mk('a'), B = mk('b'), N = mk('nobody'), T = mk('teacher');
const ua = (await signInAnonymously(A.auth)).user.uid;
const ub = (await signInAnonymously(B.auth)).user.uid;
const ut = (await signInAnonymously(T.auth)).user.uid;
await owner('PATCH', 'admins/' + ut, { name: '담임' });
const MIN = 60e3, at = m => Timestamp.fromMillis(Date.now() + m * MIN);
const cfgRef = db => doc(db, 'config', 'access');
const cfg = (over = {}) => ({ days: [], windows: [], updatedAt: serverTimestamp(), updatedBy: ut, ...over });
const setCfg = over => setDoc(cfgRef(T.db), cfg(over));
// 기존 순위표 시험은 선생님이 게임을 열어 둔 상태에서 해요
await setCfg({ override: { mode: 'open', since: at(0), until: at(120) } });
const NAME = '3번 김민수';
const rec = (uid, over = {}) => ({ uid, name: NAME, level: 'normal', score: 100, stars: 2, acc: 90, at: serverTimestamp(), ...over });
const ref = (db, level, id) => doc(db, 'boards', level, 'scores', id);
const idA = ua + '_' + hex(NAME);
const put = (db, uid, name, over = {}, level = 'normal') => setDoc(ref(db, level, uid + '_' + hex(name)), rec(uid, { name, ...over }));

await expect('정상 기록 올리기', 'ok', () => setDoc(ref(A.db, 'normal', idA), rec(ua)));
await expect('더 낮은 점수로 덮어쓰기', 'denied', () => setDoc(ref(A.db, 'normal', idA), rec(ua, { score: 90 })));
await expect('같은 점수로 덮어쓰기', 'denied', () => setDoc(ref(A.db, 'normal', idA), rec(ua, { score: 100 })));
await expect('더 높은 점수로 바꾸기', 'ok', () => setDoc(ref(A.db, 'normal', idA), rec(ua, { score: 150 })));
await expect('게임과 같은 트랜잭션 방식', 'ok', () => runTransaction(A.db, async tx => {
  const r = ref(A.db, 'normal', idA); const s = await tx.get(r);
  if (s.exists() && s.data().score >= 200) return; tx.set(r, rec(ua, { score: 200 }));
}));
await expect('남의 uid로 된 기록 이름', 'denied', () => setDoc(ref(A.db, 'normal', ub + '_' + hex(NAME)), rec(ua)));
await expect('uid 칸에 남의 uid', 'denied', () => setDoc(ref(A.db, 'normal', ua + '_' + hex('4번 가짜')), rec(ub, { name: '4번 가짜' })));
await expect('허용하지 않은 칸 추가(room)', 'denied', () => setDoc(ref(A.db, 'normal', ua + '_' + hex('5번 반칸')), { ...rec(ua, { name: '5번 반칸' }), room: '6-2' }));
await expect('필수 칸(acc) 빠짐', 'denied', () => { const d = rec(ua, { name: '6번 빠짐' }); delete d.acc; return setDoc(ref(A.db, 'normal', ua + '_' + hex('6번 빠짐')), d); });
await expect('점수가 소수', 'denied', () => put(A.db, ua, '7번 소수', { score: 10.5 }));
await expect('점수 10001점', 'denied', () => put(A.db, ua, '8번 많이', { score: 10001 }));
await expect('별 9개', 'denied', () => put(A.db, ua, '9번 별', { stars: 9 }));
await expect('정확도 101', 'denied', () => put(A.db, ua, '10번 정확', { acc: 101 }));
await expect('난이도 칸과 순위표가 다름', 'denied', () => put(A.db, ua, '11번 쉬움', { level: 'easy' }, 'normal'));
await expect('없는 난이도 순위표', 'denied', () => put(A.db, ua, '12번 최강', { level: 'super' }, 'super'));
await expect('쉬움 순위표에 올리기', 'ok', () => put(A.db, ua, '13번 쉬움', { level: 'easy' }, 'easy'));
await expect('번호 없는 이름', 'denied', () => put(A.db, ua, '김민수'));
await expect('번 없이 숫자만', 'denied', () => put(A.db, ua, '3 김민수'));
await expect('번호 세 자리', 'denied', () => put(A.db, ua, '100번 김민수'));
await expect('이름에 숫자', 'denied', () => put(A.db, ua, '3번 010-1234'));
await expect('이름에 < 기호', 'denied', () => put(A.db, ua, '3번 <b>'));
await expect('0번 선생님 이름', 'ok', () => put(A.db, ua, '0번 주채훈'));
await expect('12칸 이름', 'ok', () => put(A.db, ua, '25번 가나다라마바사아'));
await expect('13칸 이름', 'denied', () => put(A.db, ua, '25번 가나다라마바사아자'));
await expect('영어 이름', 'ok', () => put(A.db, ua, '7번 Alex'));
await expect('시각을 기기 시계로 적음', 'denied', () => put(A.db, ua, '14번 시계', { at: Timestamp.now() }));
await expect('로그인 안 하고 올리기', 'denied', () => setDoc(ref(N.db, 'normal', 'x_' + hex('15번 익명')), { uid: 'x', name: '15번 익명', level: 'normal', score: 1, stars: 0, acc: 0, at: serverTimestamp() }));
await expect('기록 지우기', 'denied', () => deleteDoc(ref(A.db, 'normal', idA)));
await expect('다른 사람이 내 기록 고치기', 'denied', () => setDoc(ref(B.db, 'normal', idA), rec(ub, { score: 9999 })));
await expect('다른 사람이 점수만 고치기(update)', 'denied', () => updateDoc(ref(B.db, 'normal', idA), { score: 9999 }));
await expect('같은 이름을 다른 기기에서 올리기', 'ok', () => setDoc(ref(B.db, 'normal', ub + '_' + hex(NAME)), rec(ub, { score: 120 })));
await expect('로그인 안 하고 순위표 읽기', 'denied', () => getDocs(query(collection(N.db, 'boards', 'normal', 'scores'), orderBy('score', 'desc'), limit(10))));
await expect('로그인하고 순위표 읽기', 'ok', async () => {
  const s = await getDocs(query(collection(B.db, 'boards', 'normal', 'scores'), orderBy('score', 'desc'), limit(30)));
  const rows = s.docs.map(d => d.data());
  console.log('     순위표:', rows.map(r => `${r.name}:${r.score}`).join(', '));
  if (!rows.length || rows[0].score !== 200 || rows.some((r, i) => i && rows[i - 1].score < r.score)) throw new Error('정렬이 이상해요');
});
await expect('트랜잭션 뒤 점수 확인', 'ok', async () => { const s = await getDoc(ref(B.db, 'normal', idA)); if (s.data().score !== 200) throw new Error('score ' + s.data().score); });

// ── 게임 시간 ──
let n = 0;
const fresh = () => put(A.db, ua, `${++n}번 시간시험`);
await expect('설정 문서 읽기(로그인)', 'ok', () => getDoc(cfgRef(A.db)));
await expect('설정 문서 읽기(로그인 없이)', 'denied', () => getDoc(cfgRef(N.db)));
await owner('DELETE', 'config/access');
await expect('설정이 없으면 기록 거절(처음엔 닫힘)', 'denied', fresh);
await expect('학생이 게임 시간 바꾸기', 'denied', () => setDoc(cfgRef(A.db), cfg({ updatedBy: ua, override: { mode: 'open', since: at(0), until: at(60) } })));
await expect('학생이 스스로 선생님 등록', 'denied', () => setDoc(doc(A.db, 'admins', ua), { name: '나' }));
await expect('자기 선생님 등록 확인(없음)', 'ok', () => getDoc(doc(A.db, 'admins', ua)));
await expect('남의 선생님 등록 읽기', 'denied', () => getDoc(doc(A.db, 'admins', ut)));
await expect('선생님 목록 읽기', 'denied', () => getDocs(collection(T.db, 'admins')));
await expect('선생님이 자기 등록 확인', 'ok', async () => { if (!(await getDoc(doc(T.db, 'admins', ut))).exists()) throw new Error('없음'); });
await expect('선생님이 시간표 저장', 'ok', () => setCfg({ days: [1, 2, 3, 4, 5], windows: [{ start: 740, end: 790 }] }));
await expect('선생님이 설정 지우기', 'denied', () => deleteDoc(cfgRef(T.db)));
await expect('요일 8', 'denied', () => setCfg({ days: [8] }));
await expect('요일 0', 'denied', () => setCfg({ days: [0] }));
const w = { start: 600, end: 640 };
await expect('시간 칸 6개', 'denied', () => setCfg({ windows: [w, w, w, w, w, w] }));
await expect('시간 칸 5개', 'ok', () => setCfg({ windows: [w, w, w, w, w] }));
await expect('다섯째 칸이 잘못됨', 'denied', () => setCfg({ windows: [w, w, w, w, { start: 700, end: 650 }] }));
await expect('시작이 끝보다 늦음', 'denied', () => setCfg({ windows: [{ start: 700, end: 650 }] }));
await expect('끝이 24시 넘음', 'denied', () => setCfg({ windows: [{ start: 1400, end: 1441 }] }));
await expect('시간 칸에 소수', 'denied', () => setCfg({ windows: [{ start: 600.5, end: 640 }] }));
await expect('시간 칸에 다른 칸', 'denied', () => setCfg({ windows: [{ ...w, note: 'x' }] }));
await expect('설정에 다른 칸', 'denied', () => setCfg({ room: '6-2' }));
await expect('override 모드 이상', 'denied', () => setCfg({ override: { mode: 'maybe', since: at(0), until: at(40) } }));
await expect('override until 빠짐', 'denied', () => setCfg({ override: { mode: 'open', since: at(0) } }));
await expect('고친 사람을 남으로 적음', 'denied', () => setDoc(cfgRef(T.db), cfg({ updatedBy: ua })));
await expect('고친 시각을 기기 시계로 적음', 'denied', () => setDoc(cfgRef(T.db), cfg({ updatedAt: Timestamp.now() })));

await setCfg({ override: { mode: 'open', since: at(0), until: at(40) } });
await expect('선생님이 40분 열기 → 기록 성공', 'ok', fresh);
await setCfg({ override: { mode: 'open', since: at(-60), until: at(-15) } });
await expect('선생님이 연 시간이 15분 전에 끝남 → 거절', 'denied', fresh);
await setCfg({ override: { mode: 'open', since: at(-60), until: at(-5) } });
await expect('선생님이 연 시간이 5분 전에 끝남 → 성공(10분 여유)', 'ok', fresh);

const k = new Date(Date.now() + 9 * 3600e3), m = k.getUTCHours() * 60 + k.getUTCMinutes(), today = k.getUTCDay() || 7;
if (m < 40 || m > 1440 - 50) {
  console.log(`SKIP 시간표 시험: 자정 근처(한국 시간 ${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')})라 건너뛰어요`);
} else {
  const other = today % 7 + 1;
  await setCfg({ days: [today], windows: [{ start: m - 20, end: m + 30 }] });
  await expect('시간표: 지금이 들어가는 시간 → 성공', 'ok', fresh);
  await setCfg({ days: [today], windows: [{ start: 0, end: 10 }, { start: m - 40, end: m - 25 }] });
  await expect('시간표: 25분 전에 끝난 시간 → 거절', 'denied', fresh);
  await setCfg({ days: [today], windows: [{ start: 0, end: 10 }, { start: m - 40, end: m - 5 }] });
  await expect('시간표: 5분 전에 끝난 시간(두 번째 칸) → 성공', 'ok', fresh);
  await setCfg({ days: [other], windows: [{ start: m - 20, end: m + 30 }] });
  await expect('시간표: 다른 요일 → 거절', 'denied', fresh);
  await setCfg({ days: [today], windows: [{ start: m - 20, end: m + 30 }], override: { mode: 'closed', since: at(-30), until: at(30) } });
  await expect('시간표상 열림이어도 선생님이 30분 전에 닫음 → 거절', 'denied', fresh);
  await setCfg({ days: [today], windows: [{ start: m - 20, end: m + 30 }], override: { mode: 'closed', since: at(-3), until: at(30) } });
  await expect('선생님이 3분 전에 닫음 → 하던 판 기록 성공', 'ok', fresh);
  await setCfg({ days: [today], windows: [{ start: m - 20, end: m + 30 }], override: { mode: 'closed', since: at(-60), until: at(-1) } });
  await expect('선생님이 닫은 시간이 끝남 → 시간표대로 성공', 'ok', fresh);
}

const failed = results.filter(x => !x).length;
console.log(`\n${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
