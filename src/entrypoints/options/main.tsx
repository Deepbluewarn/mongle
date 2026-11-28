import React, { useEffect, useState } from 'react';
import ReactDOM from 'react-dom/client';
import { Icon } from '@/ui';
import Params from '@/components/Params';
import Eq from '@/components/Eq';
import Jev from '@/components/Jev';
import { t } from '@/utils/i18n';
import { useSystemTheme } from '@/utils/theme';
import './options.css';

/**
 * 설정 화면. 왼쪽 메뉴(설명으로 설정, 컴프레서, EQ), 가운데 화면. 보던 화면은 주소 #으로 남겨 새로고침해도 이어진다.
 * 좁은 창에서는 메뉴가 위쪽 탭 줄이 된다. 모양은 Badge Collector 설정 화면(SettingLayout)을 따른다.
 */
const PAGES = [
    { id: 'describe', icon: 'auto_awesome', label: 'jev_title', Page: Jev },
    { id: 'compressor', icon: 'compress', label: 'navCompressor', Page: Params },
    { id: 'eq', icon: 'equalizer', label: 'navEq', Page: Eq },
] as const;
type PageId = (typeof PAGES)[number]['id'];

function fromHash(): PageId {
    const id = location.hash.slice(1);
    return PAGES.some(p => p.id === id) ? id as PageId : PAGES[0].id;
}

function Options() {
    useSystemTheme();
    const [page, setPage] = useState(fromHash);
    useEffect(() => {
        const onHash = () => setPage(fromHash());
        addEventListener('hashchange', onHash);
        return () => removeEventListener('hashchange', onHash);
    }, []);
    const { Page } = PAGES.find(p => p.id === page)!;

    return (
        <div className='sk-layout'>
            <header className='sk-bar'>
                <span className='sk-brand'>
                    <img src={browser.runtime.getURL('/icon/icon-128.png')} alt='' />
                    <span>{t('extName')}</span>
                </span>
            </header>
            <div className='sk-body'>
                <nav className='sk-nav'>
                    {PAGES.map(p => (
                        <a key={p.id} href={`#${p.id}`} className={`sk-item ${p.id === page ? 'sk-active' : ''}`}
                            aria-current={p.id === page ? 'page' : undefined}>
                            <Icon name={p.icon} />
                            <span>{t(p.label)}</span>
                        </a>
                    ))}
                </nav>
                <main className='sk-main'><Page /></main>
            </div>
        </div>
    );
}

ReactDOM.createRoot(document.getElementById('root')!).render(<React.StrictMode><Options /></React.StrictMode>);
