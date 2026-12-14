// firestore.rules 시험: 에뮬레이터(auth 9099, firestore 8080)가 켜져 있어야 해요. (npm run test:online)
import { initializeApp } from 'firebase/app';
import { getAuth, connectAuthEmulator, signInAnonymously } from 'firebase/auth';
import { getFirestore, connectFirestoreEmulator, doc, setDoc, updateDoc, getDoc, deleteDoc, serverTimestamp,
  runTransaction, collection, query, orderBy, limit, getDocs, Timestamp } from 'firebase/firestore';

const cfg = { apiKey: 'demo-key', authDomain: 'demo-ipche.firebaseapp.com', projectId: 'demo-ipche', appId: '1:1:web:1' };
function mk(name) {
  const app = initializeApp(cfg, name);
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

const A = mk('a'), B = mk('b'), N = mk('nobody');
const ua = (await signInAnonymously(A.auth)).user.uid;
const ub = (await signInAnonymously(B.auth)).user.uid;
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

const failed = results.filter(x => !x).length;
console.log(`\n${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
