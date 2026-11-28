import React, { useEffect, useState } from 'react';
import { Button, Dialog, IconButton, Switch } from '@/ui';
import { PageTitle, SettingRow, SettingsCard } from './SettingsUI';
import { CONFIG_KEY, DEFAULT_PARAMS, PARAM_RANGE, getAudioConfig, updateAudioConfig, type AudioConfig, type AudioParams } from '@/utils/audio';
import { t } from '@/utils/i18n';
import s from './Audio.module.css';

/**
 * 컴프레서: 값 여섯과 압축량 미터. 값은 모든 탭이 같이 쓰고, 바꾸면 켜진 탭에 바로 걸린다(background가 offscreen에 넘긴다).
 */
const PARAM_KEYS: (keyof AudioParams)[] = ['threshold', 'ratio', 'knee', 'attack', 'release', 'makeup'];
/** 이름은 오디오 쪽에서 흔히 쓰는 영어 그대로, 번역하지 않는다 */
const PARAM_LABEL: Record<keyof AudioParams, string> = {
    threshold: 'Threshold', ratio: 'Ratio', knee: 'Knee', attack: 'Attack', release: 'Release', makeup: 'Makeup gain',
};

export function useAudioConfig(): AudioConfig | null {
    const [cfg, setCfg] = useState<AudioConfig | null>(null);
    useEffect(() => {
        getAudioConfig().then(setCfg);
        const onChange = (changes: Record<string, unknown>, area: string) => {
            if (area === 'local' && CONFIG_KEY in changes) getAudioConfig().then(setCfg);
        };
        browser.storage.onChanged.addListener(onChange);
        return () => browser.storage.onChanged.removeListener(onChange);
    }, []);
    return cfg;
}

export default function Params() {
    const cfg = useAudioConfig();
    const [draft, setDraft] = useState<AudioParams | null>(null);
    useEffect(() => { if (cfg) setDraft(cfg.params); }, [cfg]);
    if (!draft) return null;

    const setParam = (k: keyof AudioParams, v: number) => {
        setDraft({ ...draft, [k]: v });
        updateAudioConfig(c => ({ ...c, params: { ...c.params, [k]: v } }));
    };

    return (
        <>
            <PageTitle actions={<>
                <Button size='sm' variant='text' icon='restart_alt' onClick={() => updateAudioConfig(c => ({ ...c, params: DEFAULT_PARAMS }))}>
                    {t('reset')}
                </Button>
                <Switch checked={cfg!.compressorOn} label={t('moduleOn')} onChange={v => updateAudioConfig(c => ({ ...c, compressorOn: v }))} />
            </>}>{t('navCompressor')}</PageTitle>
            <SettingsCard className={cfg!.compressorOn ? undefined : s.off}>
                <SettingRow label={<HelpLabel name={t('meter')} help='meter' />}><Meter /></SettingRow>
                {PARAM_KEYS.map(k => {
                    const r = PARAM_RANGE[k];
                    return (
                        <SettingRow key={k} label={<HelpLabel name={PARAM_LABEL[k]} help={k} />}>
                            <div className={s.slider}>
                                <input type='range' className={s.range} min={r.min} max={r.max} step={r.step}
                                    value={draft[k]} aria-label={PARAM_LABEL[k]}
                                    onChange={e => setParam(k, Number(e.target.value))} />
                                <span className={s.value}>{k === 'makeup' && draft[k] > 0 ? '+' : ''}{draft[k]}{r.unit}</span>
                            </div>
                        </SettingRow>
                    );
                })}
            </SettingsCard>
        </>
    );
}

/** 이름표와 i 버튼. 누르면 그 값이 무엇인지 대화상자로 */
export function HelpLabel({ name, help }: { name: string; help: string }) {
    const [open, setOpen] = useState(false);
    const close = () => setOpen(false);
    return (
        <span className={s.helpLabel}>
            {name}
            <IconButton size='sm' icon='info_outline' label={`${name} ${t('helpOpen')}`} className={s.helpButton} onClick={() => setOpen(true)} />
            <Dialog open={open} onClose={close} title={name} width='xs'
                actions={<Button variant='primary' onClick={close}>{t('dismiss')}</Button>}>
                <p className={s.helpText}>{t(`help_${help}`)}</p>
            </Dialog>
        </span>
    );
}

const METER_MS = 100;
/** 미터 끝 = 이만큼 누름 */
const METER_MAX_DB = 24;

/** 지금 누르는 양. 켜진 탭이 여럿이면 가장 많이 누르는 탭 */
export function Meter() {
    const [db, setDb] = useState<number | null>(null);
    useEffect(() => {
        let alive = true;
        const poll = async () => {
            const r = await browser.runtime.sendMessage({ target: 'offscreen', type: 'reduction' }).catch(() => null) as Record<number, number> | null;
            const values = r ? Object.values(r) : [];
            if (alive) setDb(values.length ? Math.min(...values) : null);
        };
        const timer = setInterval(poll, METER_MS);
        return () => { alive = false; clearInterval(timer); };
    }, []);
    if (db == null) return <span className={s.idle}>{t('noTab')}</span>;
    return (
        <div className={s.slider}>
            <div className={s.meter}><i style={{ width: `${Math.min(1, -db / METER_MAX_DB) * 100}%` }} /></div>
            <span className={s.value}>{Math.abs(db) < 0.05 ? '0.0' : db.toFixed(1)} dB</span>
        </div>
    );
}
