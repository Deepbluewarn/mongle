import React, { useEffect, useMemo, useState } from 'react';
import { Button } from '@/ui';
import { HelpLabel, useAudioConfig } from './Params';
import { PageTitle, SettingRow, SettingsCard } from './SettingsUI';
import { DEFAULT_EQ, EQ_BANDS, EQ_RANGE, createEq, updateAudioConfig, type EqBand, type EqGains } from '@/utils/audio';
import { t } from '@/utils/i18n';
import s from './Audio.module.css';

/**
 * EQ: 대역 다섯 개를 깎기만 한다(src/utils/audio.ts EQ_BANDS). 위에 지금 값의 주파수 응답을 그린다.
 */
export default function Eq() {
    const cfg = useAudioConfig();
    const [draft, setDraft] = useState<EqGains | null>(null);
    useEffect(() => { if (cfg) setDraft(cfg.eq); }, [cfg]);
    if (!draft) return null;

    const setGain = (id: EqBand, v: number) => {
        setDraft({ ...draft, [id]: v });
        updateAudioConfig(c => ({ ...c, eq: { ...c.eq, [id]: v } }));
    };

    return (
        <>
            <PageTitle actions={
                <Button size='sm' variant='text' icon='restart_alt' onClick={() => updateAudioConfig(c => ({ ...c, eq: DEFAULT_EQ }))}>
                    {t('reset')}
                </Button>
            }>{t('navEq')}</PageTitle>
            <SettingsCard>
                <Response eq={draft} />
                {EQ_BANDS.map(b => (
                    <SettingRow key={b.id} label={<HelpLabel name={formatHz(b.freq)} help={`eq_${b.id}`} />}>
                        <div className={s.slider}>
                            <input type='range' className={s.range} min={EQ_RANGE.min} max={EQ_RANGE.max} step={EQ_RANGE.step}
                                value={draft[b.id]} aria-label={formatHz(b.freq)}
                                onChange={e => setGain(b.id, Number(e.target.value))} />
                            <span className={s.value}>{draft[b.id] === 0 ? '0' : draft[b.id]} dB</span>
                        </div>
                    </SettingRow>
                ))}
            </SettingsCard>
        </>
    );
}

function formatHz(hz: number) {
    return hz >= 1000 ? `${hz / 1000} kHz` : `${hz} Hz`;
}

const W = 600, H = 140;
const F_MIN = 20, F_MAX = 20000;
const DB_MIN = -15, DB_MAX = 3;
const GRID_HZ = [100, 1000, 10000];
const POINTS = 200;

/** 지금 값의 주파수 응답. 필터를 실제로 만들어 getFrequencyResponse로 잰다 */
function Response({ eq }: { eq: EqGains }) {
    const ctx = useMemo(() => new OfflineAudioContext(1, 1, 48000), []);
    const filters = useMemo(() => createEq(ctx), [ctx]);
    const freqs = useMemo(() => Float32Array.from({ length: POINTS }, (_, i) => F_MIN * (F_MAX / F_MIN) ** (i / (POINTS - 1))), []);

    // 그래프는 값을 곧바로 넣는다. applyEq의 짧은 전환은 소리용
    EQ_BANDS.forEach((b, i) => { filters[i].gain.value = eq[b.id]; });
    const db = new Float32Array(POINTS).fill(0);
    const mag = new Float32Array(POINTS), phase = new Float32Array(POINTS);
    for (const f of filters) {
        f.getFrequencyResponse(freqs, mag, phase);
        for (let i = 0; i < POINTS; i++) db[i] += 20 * Math.log10(mag[i]);
    }

    const x = (hz: number) => (Math.log(hz / F_MIN) / Math.log(F_MAX / F_MIN)) * W;
    const y = (v: number) => ((DB_MAX - v) / (DB_MAX - DB_MIN)) * H;
    const line = Array.from(freqs, (hz, i) => `${i ? 'L' : 'M'}${x(hz).toFixed(1)} ${y(db[i]).toFixed(1)}`).join(' ');

    return (
        <div className={s.response}>
            <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio='none' role='img' aria-label={t('navEq')}>
                {GRID_HZ.map(hz => <line key={hz} x1={x(hz)} x2={x(hz)} y1={0} y2={H} className={s.grid} />)}
                {[0, -6, -12].map(v => <line key={v} x1={0} x2={W} y1={y(v)} y2={y(v)} className={v === 0 ? s.zero : s.grid} />)}
                <path d={`${line} L${W} ${y(0)} L0 ${y(0)} Z`} className={s.area} />
                <path d={line} className={s.curve} />
            </svg>
            <div className={s.axis}>
                {GRID_HZ.map(hz => <span key={hz} style={{ left: `${(x(hz) / W) * 100}%` }}>{formatHz(hz)}</span>)}
            </div>
        </div>
    );
}
