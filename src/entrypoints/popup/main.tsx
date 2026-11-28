import React, { useEffect, useState } from 'react';
import ReactDOM from 'react-dom/client';
import { Button, Icon, Stack, Switch, Tag } from '@/ui';
import { Meter } from '@/components/Params';
import { ACTIVE_KEY, getActiveTabs } from '@/utils/audio';
import { t } from '@/utils/i18n';
import { useSystemTheme } from '@/utils/theme';
import './popup.css';

/**
 * 지금 탭 켜고 끄기와 압축량. 켜기는 팝업이 열려 있을 때만 된다(tabCapture는 사용자가 확장을 누른 탭만 받는다).
 * 브라우저 내부 페이지, 웹 스토어처럼 캡처할 수 없는 탭은 켜기에 실패한다. tabs 권한이 없어 주소로 미리 거를 수 없다.
 */
function Popup() {
    useSystemTheme();
    const [tab, setTab] = useState<chrome.tabs.Tab | null>(null);
    const [on, setOn] = useState(false);
    const [busy, setBusy] = useState(false);
    const [failed, setFailed] = useState(false);

    useEffect(() => {
        let id: number | undefined;
        const refresh = async () => { if (id != null) setOn((await getActiveTabs()).includes(id)); };
        browser.tabs.query({ active: true, currentWindow: true }).then(([x]) => {
            setTab((x as chrome.tabs.Tab) ?? null);
            id = x?.id;
            refresh();
        });
        const onChange = (changes: Record<string, unknown>, area: string) => { if (area === 'session' && ACTIVE_KEY in changes) refresh(); };
        browser.storage.onChanged.addListener(onChange);
        return () => browser.storage.onChanged.removeListener(onChange);
    }, []);

    const toggle = async (v: boolean) => {
        if (tab?.id == null) return;
        setBusy(true);
        setFailed(false);
        const ok = await browser.runtime.sendMessage({ type: v ? 'sk-start' : 'sk-stop', tabId: tab.id });
        setBusy(false);
        if (v && !ok) setFailed(true);
    };

    return (
        <Stack gap={8} style={{ padding: 12 }}>
            <Stack dir='row' align='center' gap={8}>
                <img src={browser.runtime.getURL('/icon/icon-128.png')} alt='' style={{ width: '1rem', height: '1rem' }} />
                <span style={{ flex: 1, fontSize: 14, fontWeight: 800 }}>{t('extName')}</span>
                <Tag tone='off'>{`v${browser.runtime.getManifest().version}`}</Tag>
            </Stack>

            <div className='sk-card'>
                <Stack dir='row' align='center' gap={8}>
                    <Icon name='graphic_eq' size={20} style={{ color: on ? 'var(--ui-ink)' : 'var(--ui-muted)' }} />
                    <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: 13, fontWeight: 800 }}>{t('tabOn')}</div>
                        {failed && <div className='sk-hint'>{t('tabFailed')}</div>}
                    </div>
                    <Switch checked={on} disabled={tab?.id == null || busy} onChange={toggle} />
                </Stack>
                {on && (
                    <div className='sk-meter'>
                        <span>{t('meter')}</span>
                        <Meter />
                    </div>
                )}
            </div>

            <Button icon='tune' block className='sk-popup-btn' onClick={() => { browser.runtime.openOptionsPage(); window.close(); }}>
                {t('settings')}
            </Button>
        </Stack>
    );
}

ReactDOM.createRoot(document.getElementById('root')!).render(<React.StrictMode><Popup /></React.StrictMode>);
