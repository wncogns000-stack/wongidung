# 설계서: 게임 시간 정하기 (자동 열림·닫힘 + 선생님 잠깐 열기)

> 작성 2026-12-17 10:43 KST. **2026-12-17 만들었음** (사용 안내는 `doc/firebase-setup.md` 10단계).
>
> 만들면서 확인·변경한 것:
> - 규칙 `timestamp.dayOfWeek()` 는 1=월 … 7=일(에뮬레이터로 목요일=4, 일요일=7 확인). `duration.value(9,'h')`, `hours()`, `minutes()` 동작 확인.
> - **설계 변경**: `override` 에 `since`(조작한 시각)를 더함. 선생님이 [지금 닫기]·[오늘은 닫기]로 닫을 때도 하던 판의 기록을 10분 받기 위해서
>   (사용자 결정 "닫힌 뒤 10분까지 허용"을 선생님이 닫는 경우에도 지키려고). 'closed' 는 `since + 10분` 전까지 기록 허용.
> - 연결이 안 되면 시작을 막는 것은 설계대로이며, 그 때문에 예전 시험 "SDK가 막혀도 기기 기록으로 게임"은 "시작이 막히고 안내"로 바뀜.
> - `signInWithPopup` 은 이 환경에서 `apis.google.com` 이 막혀 에뮬레이터에서도 시험 불가. 디버그 모드 가짜 자격 증명으로 대신 시험.

## 사용자 요청 (원문)

> 학생들이 아무 때나 게임을 하지 않도록 매일 정해진 시간에는 자동으로 가능/불가능 여부가 바뀌고,
> 추가적으로 교사가 판단했을 때 필요하다면 수업시간에도 잠깐 가능하게 만들 수 있는 기능이 있으면 좋겠음.

## 사용자 결정 (2026-12-17, 질문 4개에 답함)

| 질문 | 답 |
|---|---|
| 선생님 조작 위치 | **게임 안 선생님 화면**: 게임 주소 뒤 `?teacher`, 선생님 Google 계정 로그인. 처음 한 번 콘솔에서 Google 로그인 켜기와 선생님 등록 필요 |
| 닫힌 시간의 학생 화면 | **시작만 막기**: "지금은 게임 시간이 아니에요. 다음 열림: …" 안내, 순위표와 오답 노트는 볼 수 있음 |
| 하던 판 도중 닫히면 | **그 판은 끝까지**: 기록도 올라감(닫힌 뒤 10분까지 허용). 새 판은 시작 못 함 |
| 시간표 | **나중에 정하기, 처음엔 닫힘**: 설정이 없으면 닫힘. 선생님이 시간표를 넣거나 [열기]를 눌러야 열림 |

그 밖의 결정: 사용자가 A(올리기 .bat)·B(GitHub 자동 배포)는 필요 없다고 함. 배포는 지금처럼 선생님 PC에서 직접.

## 핵심 원칙

- 게임은 Firebase Hosting의 정적 파일이라 서버에서 페이지 접근 자체를 막을 수 없다(Cloud Functions는 유료 Blaze 요금제라 쓰지 않음).
  → **게임 화면이 시간을 판단**하고, **순위표 보안 규칙이 닫힌 시간의 기록을 거절**한다.
- 학생 기기 시계를 믿지 않는다. **서버 시각**을 쓴다(아래 "서버 시각").
- 시간표와 선생님 조작은 Firestore에 저장한다. 바꾸면 학생 화면에 바로 반영되고(`onSnapshot`), **다시 배포할 필요가 없다**.
- 시간은 모두 **한국 시간(KST, UTC+9, 서머타임 없음)**으로 계산한다. 기기 시간대와 상관없이.
- `FIREBASE_CONFIG = null`(기기 저장만 쓰는 판, 아티팩트 미리보기, `tests/play.js`)에서는 시간 제한을 하지 않는다(항상 열림).

## 데이터 (Firestore)

### `config/access` (문서 하나)

| 칸 | 형식 | 뜻 |
|---|---|---|
| `days` | 정수 목록(1~7, 최대 7개) | 자동으로 여는 요일. 1=월 … 7=일 (**확인 필요**: 규칙의 `dayOfWeek()` 번호 체계와 맞출 것) |
| `windows` | 목록(최대 5개, 2026-12-17 사용자 요청으로 4→5) `{start, end}` | 하루 중 여는 시간. 자정부터의 분(0~1440), `start < end`. 자정을 넘는 구간은 지원하지 않음 |
| `override` | `{mode, until}` 또는 없음 | 선생님 조작. `mode`는 `'open'` 또는 `'closed'`, `until`은 timestamp. `until` 전까지 시간표보다 우선 |
| `updatedAt` | timestamp | `request.time` 과 같아야 함 |
| `updatedBy` | 문자열 | 고친 선생님 uid |

- 문서가 **없으면 닫힘**(사용자 결정 "처음엔 닫힘"). `days` 나 `windows` 가 비어 있어도 시간표로는 열리지 않음.
- 방학·시험일: 요일을 모두 끄거나 [오늘은 닫기]로 처리.

### `admins/{uid}` (선생님 등록)

- 선생님이 **Firebase 콘솔에서 직접** 만든다(문서 ID = 선생님 Google 계정의 uid, 칸은 아무거나 예: `name: "담임"`).
- 게임에서는 만들 수 없다(규칙으로 쓰기 금지). 학생이 먼저 등록하는 일을 막기 위해서다.
- 선생님 이메일을 규칙 파일에 쓰지 않는다(공개 저장소라서). uid만 콘솔에 있다.

## 보안 규칙 (`firestore.rules`에 더할 것)

```
function isAdmin() {
  return request.auth != null
    && exists(/databases/$(database)/documents/admins/$(request.auth.uid));
}
match /config/access {
  allow read: if request.auth != null;
  allow create, update: if isAdmin() && validConfig();
  allow delete: if false;
}
match /admins/{uid} {
  allow get: if request.auth != null && request.auth.uid == uid;  // 선생님 화면이 "등록됨" 확인
  allow list, write: if false;                                      // 콘솔에서만
}
```

- 기록 올리기(`boards/{level}/scores/{entry}`의 `create`, `update`)에 `&& isOpenNow()` 를 더한다.
  - `isOpenNow()`: `config/access` 를 `get()` 해서
    1. 문서가 없으면 거짓(닫힘)
    2. `override` 가 있고 `request.time < override.until + 10분` 이면: `mode == 'open'` 이면 참. `mode == 'closed'` 이면 거짓.
       (10분 여유는 'open'의 끝에만 의미가 있음. 'closed'는 `until` 까지만 적용되도록 조건을 나눠 쓸 것)
    3. 아니면 시간표: KST 요일이 `days` 에 있고, KST 분이 어떤 창의 `start <= 분 < end + 10` 이면 참.
  - 시간 계산 (**확인 필요**: 함수 이름·반환값을 에뮬레이터로 확인):
    `let k = request.time + duration.value(9, 'h'); let m = k.hours() * 60 + k.minutes(); let d = k.dayOfWeek();`
  - 규칙에는 반복문이 없으므로 `windows[0]` ~ `windows[4]` 을 크기 검사와 함께 하나씩 적는다.
  - 기록 한 번 올릴 때 `get()` 읽기 1건이 늘어남(무료 한도에 비해 작음).
- `validConfig()`: 칸 이름 고정(`hasOnly`), `days` 크기 ≤ 7·값 1~7, `windows` 크기 ≤ 4·각 `start`,`end` 정수 0~1440·`start < end`, `override` 는 없거나 `mode in ['open','closed']`·`until is timestamp`, `updatedAt == request.time`, `updatedBy == request.auth.uid`.
- 순위표 읽기(`allow read`)는 그대로 둔다(닫힌 시간에도 순위표 보기 허용).

## 게임 화면 (`public/index.html`)

참고 위치(2026-12-17 기준 줄 번호): `startGame()` 1152, `finish()` 1198, `firebase()` 1261, `uploadScore()` 1283, `submitOnline()` 1293, `openBoard()` 1317, 시작 버튼 `startForm` submit 1362, `PARAMS` 345.

### 서버 시각

- 같은 주소에 `fetch(location.pathname, {method:'HEAD', cache:'no-store'})` → 응답의 `Date` 머리글로 `서버시각 - Date.now()` 차이를 구해 쓴다(같은 출처라 읽을 수 있음). 몇 분마다, 그리고 화면이 다시 보일 때(`visibilitychange`) 다시 잰다.
- 실패하면(파일로 연 경우 등) 기기 시계를 쓴다. Firebase가 켜진 판에서는 실패해도 아래 "설정을 못 읽으면 닫힘" 때문에 크게 문제 없음.

### 열림 판단

- `firebase()` 로 익명 로그인한 뒤 `onSnapshot(doc(db,'config','access'))` 로 설정을 계속 받는다.
- 판단 함수 하나(`accessState(now, cfg)`)가 `{open, reason, until, next}` 를 돌려준다. 규칙의 `isOpenNow()` 와 **같은 논리**(10분 여유는 기록 올리기에만, 새 판 시작은 여유 없이).
- **설정을 못 읽으면 닫힘**(연결 실패, 시간 초과 12초). 안내: "연결이 안 돼서 게임 시간을 확인할 수 없어요."
- 1초마다(또는 다음 바뀌는 시각에 맞춰) 다시 판단해서 화면을 바꾼다.

### 학생 화면

- 열림: 지금처럼. 시작 카드에 작게 "오늘 13:10까지" 같은 안내(선택).
- 닫힘: [시작하기]를 막고 안내를 보여 준다.
  - 다음 열림을 알 때: "지금은 게임 시간이 아니에요. 다음 열림: 화요일 12:20"
  - 모를 때(시간표 없음): "지금은 게임 시간이 아니에요. 선생님이 열어 주시면 할 수 있어요."
  - [순위표], 지난 결과의 오답 노트는 그대로 쓸 수 있다.
- 하던 판 도중 닫힘: 판은 끝까지. 끝난 뒤 올리기는 닫힌 지 10분 안이면 됨. 규칙이 거절하면 "게임 시간이 지나서 순위표에는 올리지 못했어요. 이 기기에는 저장했어요." (지금의 연결 실패 문구와 구분)
- 시작 직전(`startGame()`)에 한 번 더 판단해서 닫혀 있으면 시작하지 않는다.

### 선생님 화면 (`?teacher`)

- 학생 화면 위에 덮는 대화상자 하나(`<dialog>`). 게임 시작 화면에서 링크는 보이지 않게(주소를 아는 선생님만).
- [Google로 로그인]: `signInWithPopup(GoogleAuthProvider)`. 리디렉션 방식은 쓰지 않는다
  (앱 주소 `web.app` 와 `authDomain`(`firebaseapp.com`)이 달라 브라우저의 제3자 저장소 차단에 걸릴 수 있다는 Firebase 안내가 있었음 — **확인 필요**).
- 로그인 뒤 `admins/{uid}` 를 읽어 등록 여부 확인.
  - 등록 안 됨: uid를 크게 보여 주고 [복사] 단추 + 안내 "Firebase 콘솔 > Firestore Database > 데이터 > 컬렉션 시작: `admins`, 문서 ID에 이 값을 붙여 넣고 저장하세요."
  - 등록됨: 아래 조작을 보여 준다.
- 조작:
  - 지금 상태: "열림(시간표, 13:10까지)" / "열림(선생님, 11:20까지)" / "닫힘(다음 열림 …)" 과 서버 시각.
  - [20분 열기] [40분 열기] [80분 열기]: `override = {mode:'open', until: 지금+N분}` (초등 1차시 40분)
  - [지금 닫기]: 시간표로 열린 중이면 `override = {mode:'closed', until: 그 창이 끝나는 시각}`, 선생님이 연 중이면 `override` 를 지금으로 끝냄.
  - [오늘은 닫기]: `override = {mode:'closed', until: 오늘 24:00 KST}`
  - [시간표대로]: `override` 지우기
  - 시간표: 요일 체크(월~일), 시간 칸 최대 5줄(시작·끝, `<input type="time">`), [저장]. 처음엔 비어 있음.
- 학생이 `?teacher` 로 들어와도 등록이 안 돼 있으면 아무것도 바꿀 수 없다(규칙이 막음).
- Google 로그인이 학교망에서 안 될 때의 예비: 선생님이 Firebase 콘솔 데이터 화면에서 `config/access` 칸을 직접 고칠 수 있다(문서에 방법 적기).
- 선생님이 같은 브라우저에서 학생처럼 게임을 하면 Google uid로 기록됨(문제 없음).

## 시험

- `tests/rules-test.mjs`(에뮬레이터): 실제 현재 시각 기준으로 창을 만들어 시험한다(규칙의 `request.time` 은 바꿀 수 없음).
  - 설정 없음 → 기록 거절 / 관리자 아닌 사람의 `config` 쓰기 거절 / 관리자 쓰기 성공 / 잘못된 칸·범위 거절 / `admins` 쓰기 거절·남의 `admins` 읽기 거절
  - `override open` 지금+40분 → 기록 성공 / `override open` 이 15분 전에 끝남 → 거절 / 5분 전에 끝남 → 성공(10분 여유)
  - `override closed` 진행 중 → 시간표상 열려 있어도 거절
  - 시간표: 지금이 들어가는 창 → 성공, 25분 전에 끝난 창 → 거절, 5분 전에 끝난 창 → 성공, 다른 요일 → 거절
  - 자정 근처(KST 23:30 이후, 00:30 이전)에는 창 계산이 꼬이므로 그 시간대에는 해당 시험을 건너뛰거나 창을 조정.
  - 시드 데이터는 `withSecurityRulesDisabled` 로 넣는다.
- `tests/online.js`: 시작 전에 `config` 를 열림으로 시드. 닫힘이면 시작 단추가 막히고 안내가 보이는지, 선생님이 열면(시드 변경) 학생 화면이 바로 열리는지, 닫힌 뒤 10분 지난 기록이 거절되면 문구가 맞는지.
- `tests/play.js`: `FIREBASE_CONFIG = null` 사본이라 항상 열림이어야 함(기존 32가지 그대로 통과).
- 선생님 화면은 Google 팝업을 에뮬레이터 Auth로 시험할 수 있는지 **확인 필요**(안 되면 규칙 시험 + 화면은 수동 확인).

## 문서

- `doc/firebase-setup.md` 에 "게임 시간 정하기" 단계 추가:
  1. 배포(5단계 그대로). **배포 직후에는 닫혀 있다**(처음엔 닫힘).
  2. Firebase 콘솔 > Authentication > 로그인 방법 > **Google** 사용 설정(지원 이메일 선택) > 저장.
  3. `https://ipche-sseuksak.web.app/?teacher` 에서 Google 로그인 → 나온 uid 복사.
  4. Firestore Database > 데이터 > `admins` 컬렉션에 문서 ID = uid 로 문서 만들기.
  5. 선생님 화면에서 시간표 저장 또는 [40분 열기].
- `README.md` "선생님이 알아 두면 좋은 것"에 게임 시간 설명. 한계: 개발자 도구를 쓰면 화면 제한은 피할 수 있지만 그 기록은 순위표에 안 올라감.

## 무료 한도 영향 (계산, 추정)

- 학생이 게임을 열 때 설정 읽기 1건 + 설정이 바뀔 때마다 열려 있는 화면 수만큼 1건씩.
- 기록 올릴 때 규칙의 `get()` 1건.
- 30명 기준 하루 수백 건 늘어나는 정도로, 하루 읽기 한도 50,000건에 비해 작다(제 계산).
