<div align="center">

<img src="public/icon/icon.png" width="96" alt="Sound Keeper" />

# Sound Keeper

**탭 소리를 듣기 편하게 맞추는 브라우저 확장 프로그램**

[![Release](https://img.shields.io/github/v/release/Deepbluewarn/sound-keeper?label=release&color=4CC2FF&labelColor=111111)](https://github.com/Deepbluewarn/sound-keeper/releases)

![React](https://img.shields.io/badge/React_19-20232A?logo=react&logoColor=61DAFB)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)
![WXT](https://img.shields.io/badge/WXT-67D55E?logo=wxt&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-646CFF?logo=vite&logoColor=white)
![Vitest](https://img.shields.io/badge/Vitest-6E9F18?logo=vitest&logoColor=white)
![Manifest V3](https://img.shields.io/badge/Manifest-V3-4285F4?logo=googlechrome&logoColor=white)

[Badge Collector](https://github.com/Deepbluewarn/twitch-badge-collector-v2) &nbsp;|&nbsp; [후원](https://fairy.hada.io/@badge-collector)

</div>

---

팝업에서 켠 탭의 소리에 컴프레서를 적용합니다. 갑자기 커지는 소리를 줄이고, 들쭉날쭉한 음량을 고르게 맞춥니다. 소리 문제를 문장으로 설명하면 TypeSafe의 AI 모델 Jev가 값을 고릅니다.

## 주요 기능

| 기능 | 설명 |
|---|---|
| **탭별 사용** | 팝업에서 켠 탭에만 적용. 켜진 탭은 아이콘에 ON 표시 |
| **설명으로 설정** | "목소리는 작은데 효과음이 너무 커"처럼 문장으로 설명하면 값이 설정됨. 받은 값은 기록에 남아 다시 적용 가능 |
| **직접 설정** | Threshold, Ratio, Knee, Attack, Release, Makeup gain. 값마다 설명 제공 |
| **압축량 미터** | 지금 소리를 줄이고 있는 양을 실시간으로 표시 |

Chrome, Edge에서 사용할 수 있습니다. Firefox는 탭 소리 캡처(tabCapture)를 지원하지 않습니다.

## 개발

요구사항: Node.js 20+, npm

```sh
npm install
npm run dev          # Chrome dev 빌드 (HMR)
npm run build        # 프로덕션 빌드
npm run zip          # 스토어 업로드용 패키지
npm run test         # 단위 테스트 (vitest)
```

빌드 결과물은 `.output/`에 생깁니다. `chrome://extensions/`에서 **압축해제된 확장 프로그램 로드**로 불러옵니다.

## 이슈, 문의

[GitHub Issues](https://github.com/Deepbluewarn/sound-keeper/issues)로 알려 주세요.
