import React from 'react';
import ReactDOM from 'react-dom/client';
import Params from '@/components/Params';
import Jev from '@/components/Jev';
import { t } from '@/utils/i18n';
import { useSystemTheme } from '@/utils/theme';
import './options.css';

function Options() {
    useSystemTheme();
    return (
        <main className='sk-options'>
            <header className='sk-brand'>
                <img src={browser.runtime.getURL('/icon/icon-128.png')} alt='' />
                <span>{t('extName')}</span>
            </header>
            <Params />
            <Jev />
        </main>
    );
}

ReactDOM.createRoot(document.getElementById('root')!).render(<React.StrictMode><Options /></React.StrictMode>);
