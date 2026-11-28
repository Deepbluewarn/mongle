import React, { useEffect, useRef, useState } from 'react';
import { Button, Icon, IconButton, Stack, Tag, TextInput } from '@/ui';
import { useConfirm } from '@/ui/useConfirm';
import { PageTitle, SectionTitle, SettingRow, SettingsCard } from './SettingsUI';
import { EQ_BANDS, formatHz, getAudioConfig, updateAudioConfig } from '@/utils/audio';
import { t, uiLanguage } from '@/utils/i18n';
import {
    JEV_KEY, JEV_KEY_URL, JEV_ORIGINS, adjustRecipe, askJev, getJevState, settingFromRecipe, updateJevState,
    type JevFailure, type JevHistoryItem, type JevRecipe, type JevSetting, type JevState,
} from '@/utils/jev';
import s from './Audio.module.css';

/**
 * 설명으로 설정(src/utils/jev.ts). 설정 화면의 첫 메뉴.
 * 입력하는 동안 기록을 걸러 보인다. 비슷한 걸 이미 받았으면 Jev를 다시 부르지 않고 적용하게.
 */
const APPLIED_MS = 1500;
/** 입력창이 비어 있을 때 아래에 보이는 예시 문장. 누르면 입력창에 채우기만 한다(보내면 횟수를 쓰므로) */
const EXAMPLES = [1, 2, 3, 4].map(i => `jev_example_${i}`);

export default function AudioJev() {
    const [st, setSt] = useState<JevState | null>(null);
    const [q, setQ] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<Exclude<JevFailure, 'limit'> | 'no_previous' | null>(null);
    /** 방금 바뀐 값 한 줄 */
    const [done, setDone] = useState<string | null>(null);
    const [adv, setAdv] = useState(false);
    const [applied, setApplied] = useState<string | null>(null);
    const [now, setNow] = useState(Date.now());
    const input = useRef<HTMLInputElement>(null);
    useEffect(() => {
        getJevState().then(setSt);
        const onChange = (changes: Record<string, unknown>, area: string) => {
            if (area === 'local' && JEV_KEY in changes) getJevState().then(setSt);
        };
        browser.storage.onChanged.addListener(onChange);
        return () => browser.storage.onChanged.removeListener(onChange);
    }, []);

    const ownKey = !!st?.apiKey;
    const quota = ownKey ? {} : st?.quota ?? {};
    const cooldown = quota.cooldownUntil && quota.cooldownUntil > now ? Math.ceil((quota.cooldownUntil - now) / 1000) : 0;
    const limit = quota.limit && quota.limit.resetAt > now ? quota.limit : null;
    // 쿨타임 카운트다운, 한도 풀리는 시각을 지나면 다시 그린다
    useEffect(() => {
        if (!cooldown && !limit) return;
        const timer = setInterval(() => setNow(Date.now()), 1000);
        return () => clearInterval(timer);
    }, [!!cooldown, !!limit]);
    if (!st) return null;

    const flash = (id: string) => {
        setApplied(id);
        setTimeout(() => setApplied(a => a === id ? null : a), APPLIED_MS);
    };

    /** 값을 걸고 "더", "덜", "되돌려"의 기준으로 남긴다. 기준(before)은 새 설명이나 기록 적용 때만 새로 잡는다 */
    const apply = async (id: string, setting: JevSetting, recipe: JevRecipe | undefined, keepBefore?: JevState['last']) => {
        const before = keepBefore?.before ?? await getAudioConfig();
        const { params, eq, center } = setting;
        // 설명으로 바꾼 쪽은 꺼져 있었어도 켠다. 가운데 소리는 EQ 화면에 있어 EQ 스위치를 따른다
        await updateAudioConfig(c => ({
            params: params ?? c.params, eq: { ...c.eq, ...eq }, center: center ?? c.center,
            compressorOn: c.compressorOn || !!params, eqOn: c.eqOn || !!eq || center != null,
        }));
        await updateJevState(x => ({ ...x, last: recipe ? { id, recipe, before } : undefined }));
        setDone(t('jev_changed', describe(setting).join(', ')));
        flash(id);
    };

    const send = async () => {
        const question = q.trim();
        if (!question || busy) return;
        setBusy(true);
        setError(null);
        setDone(null);
        const res = await askJev(question, st.apiKey);
        setBusy(false);
        setNow(Date.now());
        if (!res.ok) {
            if (res.reason !== 'limit') setError(res.reason);
            if (!st.apiKey && (res.reason === 'limit' || res.reason === 'unclear')) await updateJevState(x => ({ ...x, quota: { ...x.quota, ...res.quota } }));
            return;
        }
        await updateJevState(x => ({ ...x, quota: st.apiKey ? x.quota : res.quota }));
        const { answer } = res;
        const last = (await getJevState()).last;
        if (answer.kind === 'new') {
            const item: JevHistoryItem = { id: crypto.randomUUID(), question, name: question, ...answer.setting, recipe: answer.recipe, at: Date.now() };
            await updateJevState(x => ({ ...x, history: [item, ...x.history] }));
            setQ('');
            await apply(item.id, answer.setting, answer.recipe);
            return;
        }
        if (!last) { setError('no_previous'); return; }
        setQ('');
        if (answer.kind === 'undo') {
            await updateAudioConfig(() => last.before);
            await updateJevState(x => ({ ...x, last: undefined }));
            setDone(t('jev_undone'));
            return;
        }
        // "더", "덜": 직전 재료의 세기만 바꿔 다시 만들고, 그 기록 항목도 고친 값으로 덮는다
        const recipe = adjustRecipe(last.recipe, answer.kind);
        const setting = settingFromRecipe(recipe);
        if (!setting) { setError('unclear'); return; }
        await updateJevState(x => ({ ...x, history: x.history.map(h => h.id === last.id ? { ...h, params: undefined, eq: undefined, center: undefined, ...setting, recipe } : h) }));
        await apply(last.id, setting, recipe, last);
    };

    const needle = q.trim().toLowerCase();
    const shown = needle ? st.history.filter(h => `${h.name} ${h.question}`.toLowerCase().includes(needle)) : st.history;
    const resetAt = limit && new Date(limit.resetAt).toLocaleTimeString(uiLanguage(), { hour: 'numeric', minute: '2-digit' });

    return (
        <>
            <PageTitle>{t('jev_title')}</PageTitle>
            <p className={s.lead}>{t('jev_note')}</p>
            <SettingsCard>
                <div className={s.ask}>
                    <Stack dir='row' gap={8} align='center'>
                        <div style={{ flex: 1 }}>
                            <TextInput ref={input} value={q} placeholder={t('jev_placeholder')} disabled={!!limit} maxLength={200}
                                onChange={e => setQ(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) send(); }} />
                        </div>
                        <Button size='sm' variant='primary' className={s.send} icon={busy || cooldown ? 'hourglass_top' : 'auto_awesome'}
                            disabled={!!limit || !!cooldown || busy || !q.trim()} onClick={send}>
                            {cooldown ? t('jev_seconds', cooldown) : t('jev_send')}
                        </Button>
                    </Stack>
                    {!q && !limit && (
                        <Stack dir='row' gap={6} wrap>
                            {EXAMPLES.map(k => <Tag key={k} round onClick={() => { setQ(t(k)); input.current?.focus(); }}>{t(k)}</Tag>)}
                        </Stack>
                    )}
                    {!limit && quota.remaining != null && <span className={s.idle}>{t('jev_remaining', quota.remaining)}</span>}
                    {error && <span className={s.idle}>{t(`jev_${error}`)}</span>}
                    {done && !error && <span className={s.idle}>{done}</span>}
                    {limit && (
                        <div className={s.limit}>
                            <Icon name='error' size={18} className={s.limitIcon} />
                            <div>
                                <div>{t(limit.kind === 'user' ? 'jev_user_limit' : 'jev_global_limit', resetAt || '')}</div>
                                <Stack dir='row' gap={6} className={s.limitActions}>
                                    <Button size='sm' variant='text' icon='open_in_new' onClick={() => window.open(JEV_KEY_URL)}>{t('jev_get_key')}</Button>
                                    <Button size='sm' variant='text' onClick={() => setAdv(true)}>{t('jev_open_advanced')}</Button>
                                </Stack>
                            </div>
                        </div>
                    )}
                </div>
            </SettingsCard>

            {shown.length > 0 && <>
                <SectionTitle>{t('jev_history')}</SectionTitle>
                <SettingsCard>
                    {shown.map(h => <HistoryRow key={h.id} item={h} applied={applied === h.id} onApply={() => { setError(null); apply(h.id, h, h.recipe); }} />)}
                </SettingsCard>
            </>}

            <button type='button' className={s.advToggle} aria-expanded={adv} onClick={() => setAdv(!adv)}>
                <Icon name={adv ? 'expand_less' : 'expand_more'} size={18} />{t('jev_advanced')}
            </button>
            {adv && (
                <SettingsCard>
                    <SettingRow label={t('jev_key')}>
                        <KeyInput saved={st.apiKey} />
                    </SettingRow>
                </SettingsCard>
            )}
        </>
    );
}

/** 바뀐 값: ["컴프레서", "7 kHz -8 dB", "가운데 소리 -9 dB"]. 적용 줄과 기록 칩에 쓴다 */
function describe({ params, eq, center }: JevSetting) {
    const parts: string[] = [];
    if (params) parts.push(t('navCompressor'));
    for (const b of EQ_BANDS) if (eq?.[b.id] != null) parts.push(`${formatHz(b.freq)} ${eq[b.id]} dB`);
    if (center != null) parts.push(`${t('center')} ${center} dB`);
    return parts;
}

/**
 * 내 키 — 저장을 눌러야 들어간다. Jev API 권한(선택 권한)은 사용자 동작 안에서만 물을 수 있어서 blur 대신 버튼으로.
 * 비우고 저장하면 다시 중계 서버를 쓴다.
 */
function KeyInput({ saved }: { saved: string }) {
    const [draft, setDraft] = useState(saved);
    useEffect(() => setDraft(saved), [saved]);
    const save = async () => {
        const apiKey = draft.trim();
        if (apiKey && !await browser.permissions.request({ origins: JEV_ORIGINS }).catch(() => false)) return;
        await updateJevState(x => ({ ...x, apiKey }));
    };
    return (
        <Stack dir='row' gap={6} align='center'>
            <TextInput size='sm' type='password' className={s.keyInput} value={draft} placeholder='sk-...' autoComplete='off'
                onChange={e => setDraft(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') save(); }} />
            <Button size='sm' disabled={draft.trim() === saved} onClick={save}>{t('save')}</Button>
        </Stack>
    );
}

/** 기록 한 줄 — 적용, 이름 바꾸기(그 자리에서), 지우기 */
function HistoryRow({ item, applied, onApply }: { item: JevHistoryItem; applied: boolean; onApply: () => void }) {
    const [editing, setEditing] = useState(false);
    // Esc로 닫을 때 뒤따르는 blur가 저장하지 않게
    const cancelled = useRef(false);
    const [confirm, confirmDialog] = useConfirm();
    const rename = (v: string) => {
        setEditing(false);
        if (cancelled.current) return;
        const name = v.trim() || item.question;
        if (name !== item.name) updateJevState(x => ({ ...x, history: x.history.map(h => h.id === item.id ? { ...h, name } : h) }));
    };
    const remove = async () => {
        if (!await confirm({ title: t('jev_delete_confirm'), confirmLabel: t('remove'), cancelLabel: t('cancel') })) return;
        updateJevState(x => ({ ...x, history: x.history.filter(h => h.id !== item.id) }));
    };
    return (
        <SettingRow>
            <Stack dir='row' align='center' gap={8} style={{ flex: 1, minWidth: 0 }}>
                <Icon name='history' size={18} className={s.historyIcon} />
                {editing
                    ? <TextInput size='sm' autoFocus defaultValue={item.name} maxLength={200} style={{ flex: 1 }}
                        onBlur={e => rename(e.target.value)}
                        onKeyDown={e => {
                            if (e.key === 'Enter' && !e.nativeEvent.isComposing) e.currentTarget.blur();
                            if (e.key === 'Escape') { cancelled.current = true; setEditing(false); }
                        }} />
                    : <>
                        <span className={s.name} title={item.question}>{item.name}</span>
                        {describe(item).map(p => <Tag key={p} round className={s.chip}>{p}</Tag>)}
                    </>}
            </Stack>
            <span className={s.idle}>{new Date(item.at).toLocaleDateString(uiLanguage(), { month: 'numeric', day: 'numeric' })}</span>
            <Button size='sm' variant='text' icon={applied ? 'check' : undefined} onClick={onApply}>{t(applied ? 'jev_applied' : 'jev_apply')}</Button>
            <IconButton size='sm' icon='edit' label={t('jev_rename')} onClick={() => { cancelled.current = false; setEditing(true); }} />
            <IconButton size='sm' icon='delete' label={t('remove')} onClick={remove} />
            {confirmDialog}
        </SettingRow>
    );
}
