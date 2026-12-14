# 자동 시험

게임을 고친 뒤 다시 확인할 때 씁니다. 수업에 쓰는 데에는 필요 없습니다.

| 파일 | 하는 일 |
|---|---|
| `play.js` | 게임 화면 시험 25가지: 시작, 베기, 오답, 멈춤, 8개 미션 끝까지, 결과·순위표(기기 저장), 휴대폰 화면 터치 |
| `rules-test.mjs` | `firestore.rules` 시험 31가지: 정상 기록은 올라가고, 조작된 기록은 막히는지 |
| `online.js` | 온라인 순위표 시험 13가지: 업로드, 전체·반 순위표, 낮은 점수 무시, 연결이 막혔을 때 기기 저장으로 넘어가기 |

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

- 스크린샷은 `tests/shots/`에 저장됩니다(저장소에는 올리지 않음).
- `play.js`는 8765번, `online.js`는 8766번 포트에 게임을 직접 띄웁니다. 그 포트를 다른 프로그램이 쓰고 있으면 끄고 돌려 주세요.
- `play.js`의 끝까지 가는 시험은 자동으로 베는 봇이 3배속으로 합니다. 봇이 가끔 빗맞혀 실패할 수 있으니, 실패하면 한 번 더 돌려 보세요.
