<div align="center">

<img src="public/icon/icon-128.png" width="96" alt="Mongle" />

# Mongle

**A browser extension that makes any tab's audio easy on the ears**

<sub><b>몽글</b> (mongle): Korean for the soft, rounded shape of something that was once sharp.</sub>

<br />
<br />

[![Release](https://img.shields.io/github/v/release/Deepbluewarn/mongle?label=release&color=4CC2FF&labelColor=111111)](https://github.com/Deepbluewarn/mongle/releases)

![React](https://img.shields.io/badge/React_19-20232A?logo=react&logoColor=61DAFB)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)
![WXT](https://img.shields.io/badge/WXT-67D55E?logo=wxt&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-646CFF?logo=vite&logoColor=white)
![Vitest](https://img.shields.io/badge/Vitest-6E9F18?logo=vitest&logoColor=white)
![Manifest V3](https://img.shields.io/badge/Manifest-V3-4285F4?logo=googlechrome&logoColor=white)

[Badge Collector](https://github.com/Deepbluewarn/twitch-badge-collector-v2) &nbsp;|&nbsp; [Sponsor](https://fairy.hada.io/@badge-collector)

[한국어](#한국어)

</div>

---

Mongle applies a compressor to the audio of tabs you turn on from the popup. It tames sudden loud moments and evens out uneven volume. Describe the problem in a sentence, and Jev, an AI model by TypeSafe, picks the settings.

## Features

| Feature | Description |
|---|---|
| **Per-tab** | Applies only to tabs turned on from the popup. Active tabs show ON on the icon |
| **Set by description** | Describe the problem, such as "voices are quiet but sound effects are too loud", and the settings are chosen for you. Results are kept in a history to apply again |
| **Manual settings** | Threshold, Ratio, Knee, Attack, Release, Makeup gain, each with an explanation |
| **Gain reduction meter** | Shows how much the audio is being reduced in real time |

Works in Chrome and Edge. Firefox does not support tab audio capture (tabCapture).

## Development

Requirements: Node.js 20+, npm

```sh
npm install
npm run dev          # Chrome dev build (HMR)
npm run build        # Production build
npm run zip          # Package for store upload
npm run test         # Unit tests (vitest)
```

The build output goes to `.output/`. Load it from `chrome://extensions/` with **Load unpacked**.

## Issues

Please report them in [GitHub Issues](https://github.com/Deepbluewarn/mongle/issues).

---

## 한국어

몽글은 팝업에서 켠 탭의 소리에 컴프레서를 적용하는 브라우저 확장 프로그램입니다. 갑자기 커지는 소리를 줄이고, 들쭉날쭉한 음량을 고르게 맞춥니다. 소리 문제를 문장으로 설명하면 TypeSafe의 AI 모델 Jev가 값을 고릅니다.

Chrome, Edge에서 사용할 수 있습니다. 문의는 [GitHub Issues](https://github.com/Deepbluewarn/mongle/issues)로 남겨 주세요.
