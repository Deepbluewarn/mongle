/** 화면 문구. public/_locales의 키, 자리 값은 $1 */
export function t(key: string, sub?: string | number): string {
    return browser.i18n.getMessage(key as any, sub == null ? undefined : String(sub)) || key;
}

export const uiLanguage = () => browser.i18n.getUILanguage();
