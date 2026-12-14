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
const rec = (uid, over = {}) => ({ uid, name: '별빛', room: '6-3', level: 'normal', score: 100, stars: 2, acc: 90, at: serverTimestamp(), ...over });
const ref = (db, board, id) => doc(db, 'boards', board, 'scores', id);
const idA = ua + '_' + hex('별빛');

await expect('정상 기록 올리기 (전체)', 'ok', () => setDoc(ref(A.db, 'normal~all', idA), rec(ua)));
await expect('정상 기록 올리기 (반 6-3)', 'ok', () => setDoc(ref(A.db, 'normal~r-6-3', idA), rec(ua)));
await expect('더 낮은 점수로 덮어쓰기', 'denied', () => setDoc(ref(A.db, 'normal~all', idA), rec(ua, { score: 90 })));
await expect('같은 점수로 덮어쓰기', 'denied', () => setDoc(ref(A.db, 'normal~all', idA), rec(ua, { score: 100 })));
await expect('더 높은 점수로 바꾸기', 'ok', () => setDoc(ref(A.db, 'normal~all', idA), rec(ua, { score: 150 })));
await expect('게임과 같은 트랜잭션 방식', 'ok', () => runTransaction(A.db, async tx => {
  const r = ref(A.db, 'normal~all', idA); const s = await tx.get(r);
  if (s.exists() && s.data().score >= 200) return; tx.set(r, rec(ua, { score: 200 }));
}));
await expect('남의 uid로 된 기록 이름', 'denied', () => setDoc(ref(A.db, 'normal~all', ub + '_' + hex('별빛')), rec(ua)));
await expect('uid 칸에 남의 uid', 'denied', () => setDoc(ref(A.db, 'normal~all', ua + '_' + hex('가짜')), rec(ub, { name: '가짜' })));
await expect('허용하지 않은 칸 추가', 'denied', () => setDoc(ref(A.db, 'normal~all', ua + '_' + hex('칸')), { ...rec(ua, { name: '칸' }), cheat: true }));
await expect('필수 칸(acc) 빠짐', 'denied', () => { const d = rec(ua, { name: '빠짐' }); delete d.acc; return setDoc(ref(A.db, 'normal~all', ua + '_' + hex('빠짐')), d); });
await expect('점수가 소수', 'denied', () => setDoc(ref(A.db, 'normal~all', ua + '_' + hex('소수')), rec(ua, { name: '소수', score: 10.5 })));
await expect('점수 10001점', 'denied', () => setDoc(ref(A.db, 'normal~all', ua + '_' + hex('많이')), rec(ua, { name: '많이', score: 10001 })));
await expect('별 9개', 'denied', () => setDoc(ref(A.db, 'normal~all', ua + '_' + hex('별')), rec(ua, { name: '별', stars: 9 })));
await expect('정확도 101', 'denied', () => setDoc(ref(A.db, 'normal~all', ua + '_' + hex('정확')), rec(ua, { name: '정확', acc: 101 })));
await expect('난이도와 순위표가 다름', 'denied', () => setDoc(ref(A.db, 'normal~all', ua + '_' + hex('쉬움')), rec(ua, { name: '쉬움', level: 'easy' })));
await expect('반 코드 없이 반 순위표', 'denied', () => setDoc(ref(A.db, 'normal~r-', ua + '_' + hex('빈반')), rec(ua, { name: '빈반', room: '' })));
await expect('반 코드와 반 순위표가 다름', 'denied', () => setDoc(ref(A.db, 'normal~r-6-4', ua + '_' + hex('딴반')), rec(ua, { name: '딴반' })));
await expect('반 코드에 대문자·띄어쓰기', 'denied', () => setDoc(ref(A.db, 'normal~r-6반 A', ua + '_' + hex('대문자')), rec(ua, { name: '대문자', room: '6반 A' })));
await expect('한글 반 코드', 'ok', () => setDoc(ref(A.db, 'normal~r-육학년3반', ua + '_' + hex('한글반')), rec(ua, { name: '한글반', room: '육학년3반' })));
await expect('빈 별명', 'denied', () => setDoc(ref(A.db, 'normal~all', ua + '_' + hex(' ')), rec(ua, { name: '' })));
await expect('별명 11자', 'denied', () => setDoc(ref(A.db, 'normal~all', ua + '_' + hex('가나다라마바사아자차카')), rec(ua, { name: '가나다라마바사아자차카' })));
await expect('별명 10자', 'ok', () => setDoc(ref(A.db, 'normal~all', ua + '_' + hex('가나다라마바사아자차')), rec(ua, { name: '가나다라마바사아자차' })));
await expect('이모지 별명 5개(10칸)', 'ok', () => setDoc(ref(A.db, 'normal~all', ua + '_' + hex('😀'.repeat(5))), rec(ua, { name: '😀'.repeat(5), score: 5 })));
await expect('이모지 별명 6개(12칸)', 'denied', () => setDoc(ref(A.db, 'normal~all', ua + '_' + hex('😀'.repeat(6))), rec(ua, { name: '😀'.repeat(6), score: 5 })));
await expect('시각을 기기 시계로 적음', 'denied', () => setDoc(ref(A.db, 'normal~all', ua + '_' + hex('시계')), rec(ua, { name: '시계', at: Timestamp.now() })));
await expect('로그인 안 하고 올리기', 'denied', () => setDoc(ref(N.db, 'normal~all', 'x_' + hex('익명')), { uid: 'x', name: '익명', room: '', level: 'normal', score: 1, stars: 0, acc: 0, at: serverTimestamp() }));
await expect('기록 지우기', 'denied', () => deleteDoc(ref(A.db, 'normal~all', idA)));
await expect('다른 사람이 내 기록 고치기', 'denied', () => setDoc(ref(B.db, 'normal~all', idA), rec(ub, { score: 9999 })));
await expect('다른 사람이 점수만 고치기(update)', 'denied', () => updateDoc(ref(B.db, 'normal~all', idA), { score: 9999 }));
await expect('로그인 안 하고 순위표 읽기', 'ok', async () => {
  const s = await getDocs(query(collection(N.db, 'boards', 'normal~all', 'scores'), orderBy('score', 'desc'), limit(10)));
  const rows = s.docs.map(d => d.data());
  console.log('     순위표:', rows.map(r => `${r.name}:${r.score}`).join(', '));
  if (!rows.length || rows[0].score !== 200 || rows.some((r, i) => i && rows[i - 1].score < r.score)) throw new Error('정렬이 이상해요');
});
await expect('트랜잭션 뒤 점수 확인', 'ok', async () => { const s = await getDoc(ref(N.db, 'normal~all', idA)); if (s.data().score !== 200) throw new Error('score ' + s.data().score); });

const failed = results.filter(x => !x).length;
console.log(`\n${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
