# 온라인 순위표 켜기와 웹에 올리기 (Firebase)

> 기준일 2026-12-14. Firebase 콘솔의 메뉴 이름과 무료 한도는 자주 바뀝니다.
> 화면이 이 문서와 다르면 비슷한 이름의 메뉴를 찾아 주세요.
> 무료 한도 숫자는 아래 "참고한 자료"의 공식 문서에서 2026-12-14에 확인한 값입니다.

온라인 순위표를 켜지 않아도 게임은 됩니다. 그때는 기록이 각 기기에만 남습니다.
온라인 순위표를 켜면 반 학생들이 서로 다른 기기에서 한 순위표를 같이 봅니다.

## 저장되는 정보

별명, 반 코드, 난이도, 점수, 별 개수, 정확도, 기록 시각, 그리고 기기마다 자동으로 만들어지는 익명 로그인 ID입니다.
이름·이메일 같은 개인정보는 받지 않습니다. 순위표는 **게임 주소를 아는 누구나 볼 수 있으므로** 학생들에게 실명 대신 별명을 쓰게 해 주세요.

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
> 켜 두면 계정이 지워진 학생이 다시 할 때 새 계정이 생겨서, 같은 별명이 순위표에 두 줄로 보일 수 있습니다.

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

선생님 컴퓨터에 [Node.js](https://nodejs.org) LTS 버전을 설치하고, 이 저장소를 내려받은 폴더에서 터미널을 엽니다.

```bash
npx firebase-tools login
```

```bash
npx firebase-tools deploy --project 프로젝트ID
```

- `deploy` 는 `public` 폴더(게임)와 `firestore.rules`(보안 규칙)를 함께 올립니다.
- 끝나면 `https://프로젝트ID.web.app` 주소로 게임이 열립니다.
- 무료 요금제의 Hosting 한도는 저장 10GB, 전송 하루 360MB로 안내되어 있습니다(2026-12-14 검색. 언어별 문서 사이에 표기가 조금씩 달라 정확하지 않을 수 있습니다).
  게임 파일은 약 83KB라서 하루 수천 번 열어도 이 한도 안입니다(제 계산).

### 방법 B. GitHub Pages

이 저장소는 공개 저장소라서 GitHub Pages로도 올릴 수 있습니다.
다만 게임이 `public` 폴더에 있어서, `public` 폴더를 올리는 GitHub Actions 설정을 하나 더 추가해야 합니다(아직 없음).
이 방법으로 올린 주소에서 익명 로그인이 실패하면, Firebase 콘솔 Authentication 설정의 **승인된 도메인** 에 그 주소(예: `아이디.github.io`)를 추가해 보세요.
익명 로그인에 이 설정이 필요한지는 확실하지 않습니다.

## 6. 잘 되는지 확인하기

1. 게임 주소를 열고 한 판을 끝까지(또는 하트를 다 쓸 때까지) 합니다.
2. 결과 화면에 **"온라인 순위표에 올렸어요."** 가 나오고, [순위표] > 전체에 기록이 보이면 성공입니다.
3. **"온라인 연결이 안 돼서 이 기기에만 저장했어요."** 가 나오면 아래를 차례로 확인합니다.
   - `FIREBASE_CONFIG` 값에 빠진 글자나 따옴표 실수가 없는지
   - 익명 로그인을 켰는지(2단계)
   - 보안 규칙을 게시했는지(3단계)
   - 학교 인터넷이 `www.gstatic.com`, `firestore.googleapis.com`, `identitytoolkit.googleapis.com`, `securetoken.googleapis.com` 을 막고 있지 않은지(브라우저 F12 > 콘솔에서 오류 확인)

연결이 안 되면 게임은 15초 안에 "이 기기에만 저장"으로 넘어가므로 수업이 멈추지는 않습니다.

## 7. 반별로 나눠 주기

게임 주소 뒤에 `?room=반코드` 를 붙여서 나눠 주면 반 코드가 미리 채워집니다.

```
https://프로젝트ID.web.app/?room=6-3
```

반 코드는 숫자·영어 소문자·한글·`-`·`_` 만 쓰고 20자까지입니다(대문자는 소문자로, 띄어쓰기는 지워서 저장합니다).

## 8. 기록 관리

- **지우기**: Firestore Database > 데이터 탭 > `boards` > 순위표 > `scores` > 기록을 골라 삭제합니다.
  - 순위표 이름은 `난이도~all`(전체) 또는 `난이도~r-반코드`(반)입니다. 예: `normal~all`, `normal~r-6-3`
  - 난이도는 `easy`(쉬움), `normal`(보통), `hard`(어려움)입니다.
  - 반 코드를 넣고 한 기록은 전체와 반 순위표 **두 곳**에 있으니 둘 다 지워야 합니다.
- **학기 정리**: `boards` 아래 순위표를 통째로 지우면 됩니다.
- 학생은 기록을 지울 수 없고, 자기 기록도 더 높은 점수로만 바꿀 수 있습니다.

## 9. 알아 둘 한계

- **점수 조작**: 점수는 학생 기기에서 계산해서 올립니다. 보안 규칙이 형식과 범위(0~10,000점 정수, 별 0~8개 등)를 검사하지만,
  마음먹고 조작하면 범위 안의 가짜 점수는 올릴 수 있습니다. 이상한 기록은 8단계처럼 지워 주세요.
  (정상적으로 하면 한 판 최고점은 약 4,200점을 넘지 않습니다. 제 계산입니다.)
- **별명 내용**: 게임 화면에서는 `<` `>` `@`, 인터넷 주소, 전화번호처럼 보이는 숫자를 막지만, 보안 규칙은 길이(10칸)만 검사합니다.
  부적절한 별명은 지워 주세요.
- **무료 한도**: Firestore 무료 한도는 하루 읽기 50,000건, 쓰기 20,000건, 삭제 20,000건, 저장 1GiB입니다(Standard edition, 2026-12-14 확인).
  한도는 태평양 시간 자정 무렵(한국 시간 오후 4~5시쯤)에 다시 채워집니다.
  - 이 게임은 한 판이 끝날 때 읽기 최대 2건·쓰기 최대 2건, 순위표를 한 번 볼 때 읽기 최대 10건을 씁니다.
  - 예를 들어 30명이 하루 10판씩 하고 판마다 순위표를 한 번 보면 읽기 약 3,600건·쓰기 최대 600건입니다(제 계산).
  - 한도를 넘으면 그동안 온라인 순위표가 멈추고, 게임은 "이 기기에만 저장"으로 계속됩니다.
- **Firebase SDK**: 게임은 Firebase JS SDK 13.4.0을 `www.gstatic.com` 에서 불러옵니다(npm 기준 2026-11-16 배포, 2026-12-09에 13.5.0이 나옴).
  바꾸려면 `public/index.html` 의 `FIREBASE_SDK` 주소의 숫자를 고칩니다. 이 개발 환경에서는 gstatic에 접속할 수 없어서 그 주소에 직접 접속해 보지는 못했습니다.
  같은 버전의 npm 패키지 파일이 이 주소를 가리키고 있어서 맞을 가능성이 높다고 판단했습니다.

## 개발자용: 에뮬레이터로 시험하기

실제 프로젝트 없이 내 컴퓨터에서 순위표를 시험할 수 있습니다(Java 21 이상 필요).

```bash
npx firebase-tools emulators:start --only auth,firestore --project demo-ipche
```

`FIREBASE_CONFIG` 에 아무 값(예: `{apiKey:'demo-key', authDomain:'demo-ipche.firebaseapp.com', projectId:'demo-ipche', appId:'1:1:web:1'}`)을 넣고,
`public` 폴더를 `localhost` 웹 서버로 연 다음 주소 뒤에 `?emulator=127.0.0.1` 을 붙이면 게임이 에뮬레이터에 연결됩니다.
이 연결은 `localhost`·`127.0.0.1` 에서만 동작합니다.

## 참고한 자료 (2026-12-14 확인)

- Firebase 요금제: <https://firebase.google.com/docs/projects/billing/firebase-pricing-plans>
- Firestore 사용량과 한도: <https://firebase.google.com/docs/firestore/quotas>
- Firebase 요금표(Hosting 한도): <https://firebase.google.com/pricing>
- Firestore 데이터베이스 만들기: <https://firebase.google.com/docs/firestore/manage-databases>
- Firestore 위치: <https://docs.cloud.google.com/firestore/docs/locations>
- 익명 인증과 한도: <https://firebase.google.com/docs/auth/web/anonymous-auth>, <https://firebase.google.com/docs/auth/limits>
