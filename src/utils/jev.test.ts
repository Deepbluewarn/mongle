import { describe, it, expect } from 'vitest';
import { EQ_RANGE, PARAM_RANGE, type AudioParams } from './audio';
import { JEV_QUESTIONS, adjustRecipe, type JevRecipe, clampParams, readAnswers, settingFromAnswers, settingFromRecipe } from './jev';

const paramsFromAnswers = (a: unknown) => settingFromAnswers(a)?.params ?? null;

const answers = (choice: string, score: number, eq: Record<string, number> = {}) => ({
    problem: { type: 'choice', choice }, strength: { type: 'score', score },
    ...Object.fromEntries(Object.entries(eq).map(([id, noul]) => [`eq_${id}`, { type: 'noul', noul }])),
});

describe('paramsFromAnswers', () => {
    it('세기가 셀수록 더 누른다', () => {
        const light = paramsFromAnswers(answers('peaks', 0))!;
        const strong = paramsFromAnswers(answers('peaks', 4))!;
        expect(strong.threshold).toBeLessThan(light.threshold);
        expect(strong.ratio).toBeGreaterThan(light.ratio);
    });

    it('세기 중간값은 양 끝 사이', () => {
        const mid = paramsFromAnswers(answers('voice', 2))!;
        expect(mid.threshold).toBeLessThan(paramsFromAnswers(answers('voice', 0))!.threshold);
        expect(mid.threshold).toBeGreaterThan(paramsFromAnswers(answers('voice', 4))!.threshold);
    });

    it('none, mix, tone을 빼고 모든 보기에 값이 있고, 슬라이더 범위와 눈금 안에 있다', () => {
        const choices = Object.keys(JEV_QUESTIONS.problem.criteria).filter(c => c !== 'none' && c !== 'mix' && c !== 'tone');
        for (const c of choices) for (const score of [0, 1.3, 2.7, 4]) {
            const p = paramsFromAnswers(answers(c, score));
            expect(p, c).not.toBeNull();
            for (const k of Object.keys(PARAM_RANGE) as (keyof AudioParams)[]) {
                const r = PARAM_RANGE[k];
                expect(p![k]).toBeGreaterThanOrEqual(r.min);
                expect(p![k]).toBeLessThanOrEqual(r.max);
                expect(Math.abs(p![k] / r.step - Math.round(p![k] / r.step))).toBeLessThan(1e-9);
            }
        }
    });

    it('바꿀 게 없거나 답이 이상하면 null', () => {
        expect(settingFromAnswers(answers('tone', 2))).toBeNull();
        expect(settingFromAnswers(answers('none', 2))).toBeNull();
        expect(settingFromAnswers(answers('???', 2))).toBeNull();
        expect(settingFromAnswers({ problem: { choice: 'peaks' } })).toBeNull();
        expect(settingFromAnswers(null)).toBeNull();
    });

    it('범위 밖 세기는 끝에 붙인다', () => {
        expect(paramsFromAnswers(answers('quiet', 9))).toEqual(paramsFromAnswers(answers('quiet', 4)));
    });
});

describe('EQ', () => {
    it('예라고 답한 대역만 깎고 컴프레서는 건드리지 않는다(tone)', () => {
        const r = settingFromAnswers(answers('tone', 2, { sibilance: 0.9, harsh: 0.2 }))!;
        expect(r.params).toBeUndefined();
        expect(Object.keys(r.eq!)).toEqual(['sibilance']);
        expect(r.eq!.sibilance).toBeLessThan(0);
    });

    it('세기가 셀수록 더 깎고, 범위와 눈금 안에 있다', () => {
        const light = settingFromAnswers(answers('tone', 0, { mud: 0.8 }))!.eq!.mud!;
        const strong = settingFromAnswers(answers('tone', 4, { mud: 0.8 }))!.eq!.mud!;
        expect(strong).toBeLessThan(light);
        for (const v of [light, strong]) {
            expect(v).toBeGreaterThanOrEqual(EQ_RANGE.min);
            expect(v).toBeLessThanOrEqual(EQ_RANGE.max);
            expect(v / EQ_RANGE.step).toBe(Math.round(v / EQ_RANGE.step));
        }
    });

    it('소리 크기 문제와 음색을 같이 말하면 둘 다', () => {
        const r = settingFromAnswers(answers('peaks', 3, { low: 0.7 }))!;
        expect(r.params).toBeDefined();
        expect(r.eq!.low).toBeLessThan(0);
    });

    it('목소리가 묻히면 양 끝 대역도 깎는다. 거슬린다고 한 양이 더 크면 그쪽', () => {
        const r = settingFromAnswers(answers('voice', 4, { low: 0.9 }))!;
        expect(r.eq!.air).toBeLessThan(0);
        expect(r.eq!.low).toBe(settingFromAnswers(answers('tone', 4, { low: 0.9 }))!.eq!.low);
        expect(r.eq!.mud).toBeUndefined();
    });

    it('목소리를 낮춰 달라면(mix) 가운데 소리만 줄인다. 셀수록 더', () => {
        const r = settingFromAnswers(answers('mix', 2))!;
        expect(r.params).toBeUndefined();
        expect(r.eq).toBeUndefined();
        expect(r.center).toBeLessThan(0);
        expect(settingFromAnswers(answers('mix', 4))!.center).toBeLessThan(r.center!);
    });

    it('mix에 음색까지 말했으면 둘 다', () => {
        const r = settingFromAnswers(answers('mix', 2, { air: 0.6 }))!;
        expect(r.eq!.air).toBeLessThan(0);
        expect(r.center).toBeLessThan(0);
    });

    it('mix가 아니면 가운데 소리는 그대로', () => {
        expect(settingFromAnswers(answers('voice', 3))!.center).toBeUndefined();
    });
});

describe('이어지는 말', () => {
    it('더, 덜, 되돌려는 재료 없이 방향만', () => {
        for (const kind of ['more', 'less', 'undo']) {
            expect(readAnswers({ ...answers('none', 0), intent: { choice: kind } })).toEqual({ kind });
        }
    });

    it('새 요청이면 재료를 남긴다', () => {
        const r = readAnswers({ ...answers('tone', 2, { sibilance: 0.9 }), intent: { choice: 'new' } });
        expect(r).toMatchObject({ kind: 'new', recipe: { problem: 'tone', t: 0.5, bands: ['sibilance'] } });
    });

    it('더는 더 세게, 덜은 더 약하게', () => {
        const base: JevRecipe = { problem: 'tone', t: 0.5, bands: ['sibilance'] };
        const v = (r: JevRecipe) => settingFromRecipe(r)!.eq!.sibilance!;
        expect(v(adjustRecipe(base, 'more'))).toBeLessThan(v(base));
        expect(v(adjustRecipe(base, 'less'))).toBeGreaterThan(v(base));
    });

    it('세기는 0 아래로 내려가지 않고, 더를 거듭해도 범위 안', () => {
        let r: JevRecipe = { problem: 'peaks', t: 0, bands: [] };
        r = adjustRecipe(r, 'less');
        expect(r.t).toBe(0);
        for (let i = 0; i < 10; i++) r = adjustRecipe(r, 'more');
        const p = settingFromRecipe(r)!.params!;
        for (const k of Object.keys(PARAM_RANGE) as (keyof AudioParams)[]) {
            expect(p[k]).toBeGreaterThanOrEqual(PARAM_RANGE[k].min);
            expect(p[k]).toBeLessThanOrEqual(PARAM_RANGE[k].max);
        }
    });
});

describe('clampParams', () => {
    it('범위 밖은 자르고 빠진 값은 기본값', () => {
        const p = clampParams({ threshold: -99, ratio: 1.3 });
        expect(p.threshold).toBe(-60);
        expect(p.ratio).toBe(1.5);
        expect(p.release).toBe(250);
    });
});
