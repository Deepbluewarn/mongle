import { defineConfig } from 'wxt';

export default defineConfig({
  modules: ['@wxt-dev/module-react'],
  srcDir: 'src',
  manifest: {
    name: '__MSG_extName__',
    description: '__MSG_extDesc__',
    default_locale: 'en',
    version: process.env.RELEASE_VERSION || '0.0.1',
    action: {
      default_icon: { '16': 'icon/icon-16.png', '32': 'icon/icon-32.png', '48': 'icon/icon-48.png', '128': 'icon/icon-128.png' },
      default_popup: 'popup.html',
    },
    icons: { '16': 'icon/icon-16.png', '32': 'icon/icon-32.png', '48': 'icon/icon-48.png', '128': 'icon/icon-128.png' },
    permissions: [
      'storage',
      // 팝업에서 켠 탭의 소리를 받아 offscreen 문서에서 처리한다(src/entrypoints/background.ts)
      'tabCapture',
      'offscreen',
    ],
    // 고급 설정에 Jev API 키를 넣을 때 요청한다(src/utils/jev.ts). Jev API가 확장 출처의 CORS를 막는다.
    optional_host_permissions: ['https://api.typesafe.ai/*'],
  },
});
