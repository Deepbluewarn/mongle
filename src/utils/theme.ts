import { useEffect, useState } from 'react';
import { useDocumentTheme } from '@/ui/useDocumentTheme';

/** 시스템 테마를 따른다 */
export function useSystemTheme() {
    const query = matchMedia('(prefers-color-scheme: dark)');
    const [dark, setDark] = useState(query.matches);
    useEffect(() => {
        const onChange = () => setDark(query.matches);
        query.addEventListener('change', onChange);
        return () => query.removeEventListener('change', onChange);
    }, []);
    useDocumentTheme(dark);
}
