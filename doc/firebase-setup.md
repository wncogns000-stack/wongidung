# 온라인 순위표 켜기와 웹에 올리기 (Firebase)

> 기준일 2026-12-14 (5단계 올리는 방법과 9단계 익명 가입 한도는 2026-12-17에 다시 확인).
> Firebase 콘솔의 메뉴 이름과 무료 한도는 자주 바뀝니다.
> 화면이 이 문서와 다르면 비슷한 이름의 메뉴를 찾아 주세요.
> 무료 한도 숫자는 아래 "참고한 자료"의 공식 문서에서 2026-12-14에 확인한 값입니다.

온라인 순위표를 켜지 않아도 게임은 됩니다. 그때는 기록이 각 기기에만 남습니다.
온라인 순위표를 켜면 반 학생들이 서로 다른 기기에서 한 순위표를 같이 봅니다.

## 먼저 읽어 주세요: 저장되는 정보와 실명 공개

저장되는 정보는 **번호 이름**(예: `0번 주채훈`), 난이도, 점수, 별 개수, 정확도, 기록 시각, 그리고 기기마다 자동으로 만들어지는 익명 로그인 ID입니다.

- 온라인 순위표를 켜면 **번호와 이름이 게임 주소를 아는 누구에게나 보입니다.**
  보안 규칙은 로그인한 사람만 순위표를 읽게 하지만, 게임이 익명 로그인을 자동으로 하므로 주소만 알면 볼 수 있다고 생각해야 합니다.
- 학교(교육청)의 개인정보 보호 지침을 먼저 확인해 주세요. 실명을 올리기 어렵다면 아래 중 하나를 고를 수 있습니다.
  - 온라인 순위표를 켜지 않고 기기 기록만 씁니다(`FIREBASE_CONFIG` 를 `null` 로 둠).
  - 이름 칸에 실명 대신 성을 뺀 이름이나 별명을 쓰게 합니다. `번호 + 글자` 형식이면 되므로 `3번 민수`, `3번 별빛` 도 됩니다.
  - 게임이 이름 가운데를 가려서 올리게 바꿉니다(예: `주*훈`). **아직 없는 기능**이라 코드를 고쳐야 합니다.
- 게임 주소는 반 안에서만 나누고, 학기가 끝나면 기록을 지워 주세요(8단계).

> **이 반의 결정 (2026-12-17)**: 반 안에서 짧게 쓸 것이라 실명을 그대로 쓰기로 했습니다. 그래도 알아 둘 점:
> - 이 GitHub 저장소는 **공개** 저장소이고, `public/index.html` 에 프로젝트 ID(`ipche-sseuksak`)가 들어 있습니다.
>   그래서 저장소를 본 사람은 게임 주소(`https://ipche-sseuksak.web.app`)를 짐작할 수 있습니다.
>   줄이고 싶으면 GitHub 저장소의 Settings 맨 아래 Danger Zone에서 저장소를 비공개(Private)로 바꿀 수 있습니다.
>   Firebase Hosting에 올린 게임은 저장소 공개 여부와 상관없이 그대로 열립니다.
> - 다 쓰고 나면 8단계처럼 기록을 지우거나, Firebase 콘솔의 프로젝트 설정에서 프로젝트를 통째로 삭제해 주세요.

## 1. Firebase 프로젝트 만들기

1. <https://console.firebase.google.com> 에 Google 계정으로 들어갑니다.
2. 새 프로젝트를 만듭니다. 이름은 자유입니다(예: `ipche-sseuksak`). Google 애널리틱스는 꺼도 됩니다.
3. 만들어진 **프로젝트 ID**를 적어 둡니다. 웹 주소와 배포 명령에 씁니다.

요금제는 무료(Spark)로 시작합니다. 카드 등록은 필요 없습니다.

## 2. 익명 로그인 켜기

1. 왼쪽 메뉴에서 **Authentication(인증)** 을 엽니다(문서 표기: Security > Authentication). 처음이면 [시작하기]를 누릅니다.
2. **로그인 방법(Sign-in method)** 탭에서 **익명(Anonymous)** 을 사용 설정하고 저장합니다.

학생은 로그인 화면을 보지 않습니다. 게임이 기기마다 익명 계정을 하나씩 만들고, 그 기기에서 올린 기록만 그 기기가 고칠 수 있게 합니다.

> 30일 지난 익명 계정을 자동으로 지우는 설정이 보이면 꺼 두기를 권합니다.
> 켜 두면 계정이 지워진 기기는 예전 기록을 고치지 못하고 새 기록을 따로 만듭니다.
> 순위표에는 이름마다 가장 높은 점수 하나만 보이므로 화면에서는 티가 거의 안 나지만, 지울 기록이 늘어납니다.

## 3. Firestore 데이터베이스 만들기

1. 왼쪽 메뉴에서 **Firestore Database** 를 엽니다(문서 표기: Databases & Storage > Firestore).
2. [데이터베이스 만들기]를 누릅니다. 종류를 고르라고 하면 **Standard edition** 을 고릅니다(Enterprise 아님).
   데이터베이스 ID는 비워 두면 `(default)` 로 만들어지는데, 게임은 이 `(default)` 데이터베이스를 씁니다.
3. 위치는 **asia-northeast3 (서울)** 을 권합니다. 위치는 보통 나중에 바꿀 수 없습니다(이번에 공식 문서로 다시 확인하지는 못했습니다).
4. 보안 규칙을 고르라고 하면 **프로덕션 모드(잠긴 상태)** 로 시작합니다.
5. 만들어지면 **규칙(Rules)** 탭에서 원래 있던 내용을 모두 지우고, 이 저장소의 `firestore.rules` 파일 내용을 통째로 붙여 넣은 뒤 **게시(Publish)** 합니다.
   (5단계 방법 A의 `deploy` 명령으로 올리면 규칙도 같이 올라가므로 이 붙여 넣기는 건너뛰어도 됩니다.)

## 4. 웹 앱 등록하고 설정값 넣기

1. 프로젝트 설정(톱니바퀴) > 일반 > 내 앱에서 **웹(`</>`)** 아이콘을 눌러 앱을 등록합니다. 앱 닉네임은 자유입니다.
2. 화면에 나오는 코드에서 `const firebaseConfig = { ... };` 부분을 찾습니다.
3. `public/index.html` 에서 아래 한 줄을 찾아서

   ```js
   const FIREBASE_CONFIG = null;
   ```

   2번에서 본 값으로 바꿉니다(값은 프로젝트마다 다릅니다).
   **이름 `FIREBASE_CONFIG` 는 그대로 두고 `{ }` 안의 값만 바꿉니다.**
   Firebase 화면의 코드는 `const firebaseConfig = {` 로 시작하는데, 이 줄을 통째로 붙여 넣어 이름이 `firebaseConfig` 가 되면
   판이 끝날 때와 순위표를 열 때 오류가 나서 온라인 순위표가 동작하지 않습니다(2026-12-17에 실제로 있었고 고쳤습니다).

   ```js
   const FIREBASE_CONFIG = {
     apiKey: "AIza...",
     authDomain: "프로젝트ID.firebaseapp.com",
     projectId: "프로젝트ID",
     storageBucket: "프로젝트ID.firebasestorage.app",
     messagingSenderId: "123456789",
     appId: "1:123456789:web:abcdef"
   };
   ```

이 설정값은 비밀번호가 아닙니다. 웹 페이지 소스에 그대로 보이는 값이고, 데이터는 3단계의 보안 규칙이 지킵니다.
그래서 저장소에 올려도 되지만, **보안 규칙은 반드시 게시**되어 있어야 합니다.

## 5. 웹에 올리기

### 방법 A. Firebase Hosting (권장: 같은 프로젝트에서 끝납니다)

이 반의 프로젝트 ID는 `ipche-sseuksak` 입니다. 아래 명령은 이 ID로 적었습니다(다른 프로젝트에 올릴 때는 그 ID로 바꿉니다).
선생님 컴퓨터에서 한 번 하면 되고, 학생 기기에는 아무것도 설치하지 않습니다.

#### 5-1. Node.js 설치 확인 (컴퓨터마다 처음 한 번)

1. <https://nodejs.org> 에서 받은 설치 파일을 실행해 끝까지 설치합니다. 설정은 바꾸지 않고 [Next]만 눌러도 됩니다.
2. 설치한 **뒤에** 새로 연 터미널(5-3)에서 아래를 쳐서 `v22` 이상(예: `v26.15.0`)이 나오는지 봅니다.

   ```bash
   node -v
   ```

   배포 도구 `firebase-tools` 최신판(16.0.0, 2026-12-16 배포)은 Node.js 22 이상이 필요합니다.
   2026-12-17 기준 nodejs.org의 LTS(권장) 최신판은 v26.15.0 입니다(nodejs.org 배포 목록으로 확인).

#### 5-2. 게임 파일 내려받기

1. <https://github.com/wncogns000-stack/wongidung/archive/refs/heads/main.zip> 을 열어 ZIP 파일을 받습니다.
   저장소 첫 화면에서 받을 때는 왼쪽 위 브랜치 이름이 **`main`** 인지 먼저 확인하고 초록색 [Code] 단추 > [Download ZIP] 을 누릅니다.
   (다른 브랜치 `claude/upbeat-brahmagupta-id5c1b` 는 설정 이름 오류가 남아 있는 옛 판입니다.)
2. 압축을 풉니다. 풀린 폴더 안에서 **`firebase.json` 파일과 `public` 폴더가 함께 보이는 폴더**를 찾습니다.
   Windows에서는 `wongidung-main` 폴더 안에 `wongidung-main` 폴더가 한 번 더 있을 수 있습니다.

#### 5-3. 그 폴더에서 터미널 열기

- **Windows**: 파일 탐색기로 위 폴더를 연 채로, 위쪽 주소창을 한 번 눌러 `cmd` 라고 쓰고 Enter를 누릅니다.
  검은 창(명령 프롬프트)이 그 폴더에서 열립니다.
  PowerShell 말고 이 명령 프롬프트를 쓰세요. PowerShell에서는 `npx.ps1` 파일을 로드할 수 없다는 오류가 날 수 있습니다.
- **Mac**: 터미널 앱을 열고 `cd` 다음에 띄어쓰기 한 칸을 쓴 뒤, Finder에서 위 폴더를 터미널 창으로 끌어다 놓고 Enter를 누릅니다.

#### 5-4. Firebase에 로그인 (컴퓨터마다 처음 한 번)

```bash
npx firebase-tools login
```

차례로 아래 질문이 나옵니다(`firebase-tools` 16.0.0 코드로 확인).

| 화면에 나오는 질문 | 답 |
|---|---|
| `Need to install the following packages: firebase-tools@… Ok to proceed? (y)` | `y` 를 쓰고 Enter |
| `Enable Gemini in Firebase features?` | `n` 을 쓰고 Enter (이 게임에는 필요 없음) |
| `Allow Firebase to collect CLI and Emulator Suite usage and error reporting information?` | `n` 을 쓰고 Enter (`y` 도 괜찮음) |

그다음 브라우저가 열리면 **Firebase 프로젝트를 만든 Google 계정**을 고르고 허용합니다.
터미널에 `Success! Logged in as (메일 주소)` 가 나오면 됩니다.

#### 5-5. 올리기

```bash
npx firebase-tools deploy --project ipche-sseuksak
```

- 처음 올릴 때 `No Hosting site detected.` 가 나오고 `Please provide an unique, URL-friendly id for your site...` 라고 물을 수 있습니다.
  최근에 만든 프로젝트는 Hosting 사이트가 첫 배포 때 만들어지기 때문입니다.
  괄호 안의 기본값(그 이름을 쓸 수 있으면 프로젝트 ID `ipche-sseuksak`)을 그대로 쓰도록 **Enter만** 누릅니다.
- `Deploy complete!` 가 나오면 끝입니다. 그 아래 `Hosting URL:` 줄의 주소가 게임 주소입니다(보통 `https://ipche-sseuksak.web.app`).
  사이트 이름이 이미 쓰이고 있었다면 주소가 다를 수 있으니 이 줄에 나온 주소를 쓰세요.
- `deploy` 는 `public` 폴더(게임과 캐릭터 그림)와 `firestore.rules`(보안 규칙)를 함께 올립니다.
- 무료 요금제의 Hosting 한도는 저장 10GB, 전송 하루 360MB로 안내되어 있습니다(2026-12-14 검색. 언어별 문서 사이에 표기가 조금씩 달라 정확하지 않을 수 있습니다).
  게임 파일은 `index.html` 약 79KB와 캐릭터 그림 2장 약 150KB를 합쳐 약 234KB입니다.
  압축과 브라우저 캐시를 빼고 계산하면 하루 약 1,500번 처음 열 때까지 이 한도 안입니다(제 계산).

#### 5-6. 게임을 고친 뒤 다시 올리기

GitHub에서 파일을 고쳐도 **웹사이트는 저절로 바뀌지 않습니다.**
5-2(ZIP 새로 받기) → 5-3 → 5-5를 다시 하면 됩니다. 로그인(5-4)은 다시 하지 않아도 됩니다.
아래 "접속 확인"에서 `CERT` 오류가 나왔던 컴퓨터(이 반 선생님 컴퓨터)는 5-5 전에 같은 창에서 `set NODE_OPTIONS=--use-system-ca` 를 먼저 실행합니다.

#### 막혔을 때

| 증상 | 해결 |
|---|---|
| `'npx'은(는) 내부 또는 외부 명령…` 또는 `command not found: npx` | Node.js 설치가 덜 끝났거나, 설치 전에 열어 둔 창입니다. 설치를 마치고 창을 새로 엽니다. |
| `npx.ps1` 파일을 로드할 수 없다는 오류 | PowerShell 창입니다. 5-3처럼 주소창에 `cmd` 로 연 창에서 합니다. |
| `Not in a Firebase app directory (could not locate firebase.json)` | 다른 폴더에서 연 창입니다. `firebase.json` 이 보이는 폴더에서 5-3을 다시 합니다. |
| `Failed to get Firebase project ipche-sseuksak.` | 다른 Google 계정으로 로그인했을 수 있습니다. `npx firebase-tools logout` 을 한 뒤 5-4를 다시 합니다. |
| 로그인 중 `Authentication Error: Your credentials are no longer valid` 다음에 `Failed to make request to https://auth.firebase.tools/attest` | 브라우저 로그인은 됐지만, 컴퓨터의 Node.js가 Google 로그인 서버에 접속하지 못했습니다. 아래 "접속 확인"을 합니다. |
| `Failed to make request to …` 가 나오는 다른 경우 | 아래 "접속 확인"을 합니다. |

#### 접속 확인 (`Failed to make request to …` 가 나올 때)

브라우저는 되는데 명령 창(Node.js)만 접속이 안 되는 경우가 있습니다. 학교 인터넷의 차단·검사 장비나 PC 보안 프로그램 때문일 때가 많습니다.
2026-12-17 이 반 선생님 컴퓨터에서 실제로 겪었습니다: `accounts.google.com`, `auth.firebase.tools` 두 곳만 `SELF_SIGNED_CERT_IN_CHAIN` 이었습니다
(학교 인터넷 장비 때문인지 PC 보안 프로그램 때문인지는 모릅니다).
아래 한 줄을 붙여 넣으면 주소마다 `OK` 또는 `FAIL`이 나옵니다(15초 안에 끝남).

```bash
node -e "for(const u of ['https://registry.npmjs.org','https://accounts.google.com','https://auth.firebase.tools','https://www.googleapis.com','https://firebasehosting.googleapis.com'])fetch(u,{signal:AbortSignal.timeout(15000)}).then(r=>console.log('OK  ',u)).catch(e=>console.log('FAIL',u,String((e.cause||e).code||(e.cause||e).message)))"
```

- **모두 `OK`**: 잠깐 끊겼던 것일 수 있습니다. 5-4를 다시 합니다.
- **`FAIL` 뒤에 `CERT` 가 들어간 글자**(예: `SELF_SIGNED_CERT_IN_CHAIN`, `UNABLE_TO_GET_ISSUER_CERT_LOCALLY`): 인터넷 내용을 검사하는 장비나 프로그램이 있는 경우입니다.
  Node.js가 Windows에 설치된 인증서를 쓰도록 **같은 창에서** 아래를 먼저 실행한 뒤 5-4, 5-5를 합니다. 창을 닫으면 다시 실행해야 합니다.

  ```bash
  set NODE_OPTIONS=--use-system-ca
  ```

  Mac에서는 `set` 대신 `export NODE_OPTIONS=--use-system-ca` 입니다. (`--use-system-ca` 는 Node.js v22.15 이상에서 됩니다. 2026-12-17 Node.js v26.15.0 문서로 확인)
- **그 밖의 `FAIL`**(예: `ENOTFOUND`, `ECONNRESET`, `UND_ERR_CONNECT_TIMEOUT`): 이 인터넷에서 그 주소가 막혀 있습니다.
  휴대폰 핫스팟(Wi-Fi가 없는 데스크톱은 USB 테더링)이나 집 인터넷으로 바꿔서 5-4와 5-5를 하고, 끝나면 원래 인터넷으로 돌아갑니다.
  올리는 데이터는 1MB도 안 됩니다.


### 방법 B. GitHub Pages

이 저장소는 공개 저장소라서 GitHub Pages로도 올릴 수 있습니다.
다만 게임이 `public` 폴더에 있어서, `public` 폴더를 올리는 GitHub Actions 설정을 하나 더 추가해야 합니다(아직 없음).
이 방법으로 올린 주소에서 익명 로그인이 실패하면, Firebase 콘솔 Authentication 설정의 **승인된 도메인** 에 그 주소(예: `아이디.github.io`)를 추가해 보세요.
익명 로그인에 이 설정이 필요한지는 확실하지 않습니다.

## 6. 잘 되는지 확인하기

1. 게임 주소를 열고 한 판을 끝까지(또는 하트를 다 쓸 때까지) 합니다.
2. 결과 화면에 **"온라인 순위표에 올렸어요."** 가 나오고, [순위표] > **온라인** 에 기록이 보이면 성공입니다.
3. **"온라인 연결이 안 돼서 이 기기에만 저장했어요."** 가 나오면 아래를 차례로 확인합니다.
   - `FIREBASE_CONFIG` 값에 빠진 글자나 따옴표 실수가 없는지
   - 익명 로그인을 켰는지(2단계)
   - 보안 규칙을 게시했는지(3단계)
   - 학교 인터넷이 `www.gstatic.com`, `firestore.googleapis.com`, `identitytoolkit.googleapis.com`, `securetoken.googleapis.com` 을 막고 있지 않은지(브라우저 F12 > 콘솔에서 오류 확인)

연결이 안 되면 게임은 15초 안에 "이 기기에만 저장"으로 넘어가고, 순위표도 12초 안에 이 기기 기록으로 바뀌므로 수업이 멈추지는 않습니다.

## 7. 학생들에게 안내하기

- 게임 주소(예: `https://프로젝트ID.web.app`)를 나눠 줍니다.
- 시작 화면의 **번호 이름** 칸에 번호와 이름을 씁니다. 예: `0번 주채훈`
  - `3 김민수`, `03번 김민수`, `3번김민수` 는 모두 `3번 김민수` 로 정리됩니다.
  - 번호는 0~99입니다. 길이는 번호와 띄어쓰기까지 합쳐 12칸입니다(한글 한 글자는 1칸, 이모지는 2칸).
  - 번호가 없거나 이름이 없으면 시작하지 않고 다시 쓰라고 알려 줍니다.
- 같은 번호 이름으로 여러 기기에서 해도 순위표에는 한 줄(가장 높은 점수)만 나옵니다.
  글자나 띄어쓰기가 다르면(`3번 김민수` 와 `3번 김 민수`) 다른 사람으로 칩니다.

## 8. 기록 관리

- **지우기**: Firestore Database > 데이터 탭 > `boards` > 난이도 > `scores` > 기록을 골라 삭제합니다.
  - 난이도 이름은 `easy`(쉬움), `normal`(보통), `hard`(어려움)입니다.
  - 기록 문서의 이름은 `익명ID_이름을 바꾼 글자` 라서 알아보기 어렵습니다. 기록을 눌러 `name` 칸을 보고 고르세요.
- **학기 정리**: `boards` 컬렉션을 통째로 지우면 모든 기록이 지워집니다. 난이도 하나만 지우려면 그 난이도의 `scores` 컬렉션을 지웁니다.
- 콘솔에서 선생님이 지우는 것은 보안 규칙과 상관없이 됩니다.
  학생은 기록을 지울 수 없고, 자기 기기에서 올린 기록만 더 높은 점수로 바꿀 수 있습니다.

## 9. 알아 둘 한계

- **점수 조작**: 점수는 학생 기기에서 계산해서 올립니다. 보안 규칙이 형식과 범위(0~10,000점 정수, 별 0~8개 등)를 검사하지만,
  마음먹고 조작하면 범위 안의 가짜 점수는 올릴 수 있습니다. 이상한 기록은 8단계처럼 지워 주세요.
  (정상적으로 하면 한 판 최고점은 약 4,200점을 넘지 않습니다. 제 계산입니다.)
- **다른 학생 이름 쓰기**: 익명 로그인이라 다른 학생의 번호 이름을 써도 막을 수 없습니다.
  남의 기존 기록을 고치거나 지우지는 못하지만, 그 이름으로 더 높은 점수를 올리면 순위표의 그 이름 줄 점수가 바뀝니다.
- **이름 내용**: 게임 화면은 이름에 숫자, `<` `>` `@`, 인터넷 주소를 막습니다.
  보안 규칙도 `번호번 이름` 형식, 12칸, 이름 속 숫자와 `<` `>` `@` 를 검사하지만, 숫자 없는 인터넷 주소나 부적절한 말은 막지 못합니다. 그런 기록은 지워 주세요.
- **무료 한도**: Firestore 무료 한도는 하루 읽기 50,000건, 쓰기 20,000건, 삭제 20,000건, 저장 1GiB입니다(Standard edition, 2026-12-14 확인).
  한도는 태평양 시간 자정 무렵(한국 시간 오후 4~5시쯤)에 다시 채워집니다.
  - 이 게임은 한 판이 끝날 때 읽기 최대 1건·쓰기 최대 1건, 순위표를 한 번 볼 때 읽기 최대 30건을 씁니다.
    순위표에서 난이도 단추를 누를 때마다 다시 읽습니다.
  - 예를 들어 30명이 하루 10판씩 하고 판마다 순위표를 한 번 보면 읽기 약 9,300건·쓰기 최대 300건입니다(제 계산).
  - 한도를 넘으면 그동안 온라인 순위표가 멈추고, 게임은 "이 기기에만 저장"으로 계속됩니다.
- **익명 가입 한도**: Firebase 인증 한도 문서에는 새 계정 만들기가 "IP 주소 하나당 시간당 100개"로 나옵니다
  (2026-12-17 검색 결과로 확인. 이 개발 환경에서 공식 페이지를 직접 열지는 못했습니다).
  익명 가입이 이 한도에 들어가는지는 공식 문서에서 확인하지 못했고, 2020년 Firebase 포럼 글에는 익명 가입도 포함된다고 되어 있습니다.
  게임은 기기(브라우저)마다 처음 한 번만 익명 계정을 만들므로, 학교 한 곳(같은 IP)에서 한 반 30대 정도가 함께 시작해도 이 한도 안입니다.
  시크릿(사생활 보호) 창은 창을 닫을 때마다 새 계정을 만들므로 수업에서는 보통 창을 쓰게 해 주세요.
  한도를 넘으면 그 시간 동안 새 기기는 "이 기기에만 저장"으로 넘어갑니다.
- **Firebase SDK**: 게임은 Firebase JS SDK 13.4.0을 `www.gstatic.com` 에서 불러옵니다(npm 기준 2026-11-16 배포, 2026-12-09에 13.5.0이 나옴).
  바꾸려면 `public/index.html` 의 `FIREBASE_SDK` 주소의 숫자를 고칩니다. 이 개발 환경에서는 gstatic에 접속할 수 없어서 그 주소에 직접 접속해 보지는 못했습니다.
  같은 버전의 npm 패키지 파일이 이 주소를 가리키고 있어서 맞을 가능성이 높다고 판단했습니다.

## 개발자용: 에뮬레이터로 시험하기

실제 프로젝트 없이 내 컴퓨터에서 순위표를 시험할 수 있습니다(Java 21 이상 필요). 자동 시험은 `tests/README.md` 를 보세요.

```bash
npx firebase-tools emulators:start --only auth,firestore --project demo-ipche
```

`FIREBASE_CONFIG` 에 아무 값(예: `{apiKey:'demo-key', authDomain:'demo-ipche.firebaseapp.com', projectId:'demo-ipche', appId:'1:1:web:1'}`)을 넣고,
`public` 폴더를 `localhost` 웹 서버로 연 다음 주소 뒤에 `?emulator=127.0.0.1` 을 붙이면 게임이 에뮬레이터에 연결됩니다.
이 연결은 `localhost`·`127.0.0.1` 에서만 동작합니다.

## 참고한 자료

2026-12-17에 확인한 것:

- 실제 프로젝트 `ipche-sseuksak` 점검(이 개발 환경에서 직접 요청): 익명 로그인 켜짐, Firestore `(default)` 있음,
  로그인하면 순위표 읽기 됨, 로그인 없이 읽기는 거부됨(보안 규칙이 게시된 상태와 맞음). 점검용 익명 계정은 바로 지움. 기록은 쓰지 않음.
- `firebase-tools` 16.0.0(npm 최신, 2026-12-16)과 15.39.0의 코드 비교: 로그인·배포·Hosting 사이트 만들기 부분이 같음. 16.0.0은 Node.js 22 이상 필요.
- Node.js 배포 목록: <https://nodejs.org/dist/index.json> (LTS 최신 v26.15.0, 2026-12-07)
- Hosting 기본 사이트(검색 결과로만 확인, 페이지 직접 열지 못함): <https://firebase.google.com/docs/hosting/default-site>
- 인증 한도(검색 결과로만 확인, 페이지 직접 열지 못함): <https://firebase.google.com/docs/auth/limits>,
  Firebase 포럼 글(2020): <https://groups.google.com/g/firebase-talk/c/dEWu-EoqIqI/m/IZhfeVl_BAAJ>

2026-12-14에 확인한 것:

- Firebase 요금제: <https://firebase.google.com/docs/projects/billing/firebase-pricing-plans>
- Firestore 사용량과 한도: <https://firebase.google.com/docs/firestore/quotas>
- Firebase 요금표(Hosting 한도): <https://firebase.google.com/pricing>
- Firestore 데이터베이스 만들기: <https://firebase.google.com/docs/firestore/manage-databases>
- Firestore 위치: <https://docs.cloud.google.com/firestore/docs/locations>
- 익명 인증과 한도: <https://firebase.google.com/docs/auth/web/anonymous-auth>, <https://firebase.google.com/docs/auth/limits>
