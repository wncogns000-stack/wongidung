# 자동 시험

게임을 고친 뒤 다시 확인할 때 씁니다. 수업에 쓰는 데에는 필요 없습니다.

| 파일 | 하는 일 |
|---|---|
| `play.js` | 게임 화면 시험 32가지: `index.html`에 `FIREBASE_CONFIG` 이름이 그대로 있는지, 시작, 캐릭터 그림, 번호 이름 검사·정리, 베기, 오답 설명(빨강)·놓친 정답(노랑), 멈춤, 8개 미션 끝까지, 결과·순위표(기기 저장), 휴대폰 화면 터치 |
| `rules-test.mjs` | `firestore.rules` 시험 34가지: 정상 기록은 올라가고, 형식이 틀리거나 조작된 기록은 막히는지(번호 이름 형식, 12칸, 로그인 없이 읽기 등) |
| `online.js` | 온라인 순위표 시험 14가지: 업로드, 낮은 점수 무시, 같은 이름은 한 줄만, 연결이 막혔을 때 기기 기록으로 넘어가기 |

## 돌리는 법

Node.js와 Playwright(Chromium 포함)가 필요합니다. Playwright는 `package.json`에 넣지 않았습니다. 이미 설치된 것을 그대로 씁니다.

```bash
node tests/play.js
```

온라인 시험은 Firebase 에뮬레이터를 쓰므로 Java 21 이상과 아래 설치가 필요합니다.

```bash
cd tests && npm install
```

```bash
cd tests && npm run test:online
```

- `index.html`에 실제 Firebase 설정값이 들어 있어도 시험할 수 있습니다. `play.js`는 온라인 순위표를 끈 사본(`FIREBASE_CONFIG = null`)을,
  `online.js`는 에뮬레이터용 설정을 넣은 사본을 띄웁니다. 실제 Firebase 프로젝트에는 아무것도 쓰지 않습니다.
- 스크린샷은 `tests/shots/`에 저장됩니다(저장소에는 올리지 않음).
- `play.js`는 8765번, `online.js`는 8766번 포트에 `public` 폴더(게임과 `img/` 그림)를 직접 띄웁니다. 그 포트를 다른 프로그램이 쓰고 있으면 끄고 돌려 주세요.
- `play.js`의 끝까지 가는 시험은 자동으로 베는 봇이 3배속으로 합니다. 봇이 가끔 빗맞혀 실패할 수 있으니, 실패하면 한 번 더 돌려 보세요.
