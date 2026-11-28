import {
    ACTIVE_KEY, CONFIG_KEY, getActiveTabs, getAudioConfig,
    type BackgroundMessage, type EndedMessage, type OffscreenMessage,
} from '@/utils/audio';

/**
 * 탭 켜고 끄기. 팝업이 열려 있을 때(사용자가 확장을 누른 탭) tabCapture 스트림 ID를 받아 offscreen 문서에 넘긴다.
 * 켜진 탭은 storage.session에 두고 아이콘에 ON 배지를 단다. 탭이 닫히거나 소리가 끊기면 지운다.
 */
const OFFSCREEN_URL = '/offscreen.html';

async function ensureOffscreen() {
    const has = await chrome.runtime.getContexts({
        contextTypes: [chrome.runtime.ContextType.OFFSCREEN_DOCUMENT],
        documentUrls: [chrome.runtime.getURL(OFFSCREEN_URL)],
    });
    if (has.length) return;
    await chrome.offscreen.createDocument({
        url: OFFSCREEN_URL,
        reasons: [chrome.offscreen.Reason.USER_MEDIA],
        justification: 'Process the audio of tabs the user turned on',
    });
}

function toOffscreen(msg: OffscreenMessage) {
    return browser.runtime.sendMessage(msg);
}

async function setActive(tabId: number, on: boolean) {
    const tabs = (await getActiveTabs()).filter(id => id !== tabId);
    if (on) tabs.push(tabId);
    await browser.storage.session.set({ [ACTIVE_KEY]: tabs });
    await chrome.action.setBadgeText({ tabId, text: on ? 'ON' : '' }).catch(() => {});
}

async function start(tabId: number): Promise<boolean> {
    try {
        const streamId = await new Promise<string>((resolve, reject) => chrome.tabCapture.getMediaStreamId({ targetTabId: tabId }, id => {
            if (chrome.runtime.lastError || !id) reject(chrome.runtime.lastError);
            else resolve(id);
        }));
        await ensureOffscreen();
        const { params } = await getAudioConfig();
        if (!await toOffscreen({ target: 'offscreen', type: 'start', tabId, streamId, params })) return false;
        await setActive(tabId, true);
        return true;
    } catch {
        return false;
    }
}

async function stop(tabId: number) {
    await toOffscreen({ target: 'offscreen', type: 'stop', tabId }).catch(() => {});
    await setActive(tabId, false);
}

export default defineBackground(() => {
    chrome.action.setBadgeBackgroundColor({ color: '#4cc2ff' });
    chrome.action.setBadgeTextColor?.({ color: '#111111' });

    browser.runtime.onMessage.addListener((msg: BackgroundMessage | EndedMessage, _sender, reply) => {
        switch (msg?.type) {
            case 'sk-start':
                start(msg.tabId).then(reply);
                return true;
            case 'sk-stop':
                stop(msg.tabId).then(() => reply(true));
                return true;
            case 'sk-ended':
                setActive(msg.tabId, false);
                return;
        }
    });

    browser.tabs.onRemoved.addListener(tabId => { stop(tabId); });

    // 값이 바뀌면 켜진 탭에 바로
    browser.storage.onChanged.addListener(async (changes, area) => {
        if (area !== 'local' || !(CONFIG_KEY in changes)) return;
        if (!(await getActiveTabs()).length) return;
        const { params } = await getAudioConfig();
        toOffscreen({ target: 'offscreen', type: 'params', params }).catch(() => {});
    });

    // 브라우저를 다시 열면 offscreen 문서도, 캡처도 없다
    browser.runtime.onStartup.addListener(() => { browser.storage.session.remove(ACTIVE_KEY); });
});
