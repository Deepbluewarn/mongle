import { describe, it, expect } from 'vitest';
import { DEFAULT_EQ, DEFAULT_PARAMS, soundConfig, type AudioConfig } from './audio';

const config = (on: Partial<AudioConfig>): AudioConfig => ({
    params: { ...DEFAULT_PARAMS, threshold: -40, makeup: 6 }, eq: { ...DEFAULT_EQ, sibilance: -9 }, center: -6,
    compressorOn: true, eqOn: true, ...on,
});

describe('soundConfig', () => {
    it('켜져 있으면 값 그대로', () => {
        const c = config({});
        expect(soundConfig(c)).toEqual({ params: c.params, eq: c.eq, center: -6 });
    });

    it('컴프레서를 끄면 문턱 0, 비율 1, makeup 0. EQ는 그대로', () => {
        const r = soundConfig(config({ compressorOn: false }));
        expect(r.params).toMatchObject({ threshold: 0, ratio: 1, makeup: 0 });
        expect(r.eq.sibilance).toBe(-9);
    });

    it('EQ를 끄면 모든 대역과 가운데 소리 0. 컴프레서는 그대로', () => {
        const r = soundConfig(config({ eqOn: false }));
        expect(Object.values(r.eq).every(v => v === 0)).toBe(true);
        expect(r.center).toBe(0);
        expect(r.params.threshold).toBe(-40);
    });
});
