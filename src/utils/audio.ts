/**
 * 소리 처리 값과 메시지. 팝업에서 켠 탭의 소리를 background가 tabCapture로 받아 offscreen 문서(src/entrypoints/offscreen)에 넘기고,
 * 거기서 컴프레서를 거쳐 다시 내보낸다. 값은 모든 탭이 같이 쓰고, 바꾸면 켜진 탭에 바로 걸린다.
 */
export const CONFIG_KEY = 'config';
/** storage.session — 지금 켜진 탭 ID들. 서비스 워커가 다시 떠도 이어지게 */
export const ACTIVE_KEY = 'activeTabs';

export interface AudioParams {
    threshold: number; // dB
    ratio: number;
    knee: number; // dB
    attack: number; // ms
    release: number; // ms
    makeup: number; // dB
}

export interface AudioConfig {
    params: AudioParams;
}

export const DEFAULT_PARAMS: AudioParams = { threshold: -30, ratio: 4, knee: 10, attack: 10, release: 250, makeup: 0 };

/** 슬라이더 범위. Web Audio가 받는 범위보다 좁게, 말소리와 영상 소리에 쓸 만한 곳만 */
export const PARAM_RANGE: Record<keyof AudioParams, { min: number; max: number; step: number; unit: string }> = {
    threshold: { min: -60, max: 0, step: 1, unit: ' dB' },
    ratio: { min: 1, max: 20, step: 0.5, unit: ':1' },
    knee: { min: 0, max: 40, step: 1, unit: ' dB' },
    attack: { min: 0, max: 200, step: 1, unit: ' ms' },
    release: { min: 10, max: 1000, step: 10, unit: ' ms' },
    makeup: { min: 0, max: 12, step: 0.5, unit: ' dB' },
};

export async function getAudioConfig(): Promise<AudioConfig> {
    const v = (await browser.storage.local.get(CONFIG_KEY))[CONFIG_KEY] as Partial<AudioConfig> | undefined;
    return { params: { ...DEFAULT_PARAMS, ...v?.params } };
}

export async function updateAudioConfig(fn: (c: AudioConfig) => AudioConfig) {
    await browser.storage.local.set({ [CONFIG_KEY]: fn(await getAudioConfig()) });
}

export async function getActiveTabs(): Promise<number[]> {
    const v = (await browser.storage.session.get(ACTIVE_KEY))[ACTIVE_KEY];
    return Array.isArray(v) ? v : [];
}

/** 팝업, 설정 → background */
export type BackgroundMessage =
    | { type: 'sk-start'; tabId: number }
    | { type: 'sk-stop'; tabId: number };

/** background → offscreen. offscreen 문서는 storage를 못 읽어서 값도 메시지로 넘긴다 */
export type OffscreenMessage =
    | { target: 'offscreen'; type: 'start'; tabId: number; streamId: string; params: AudioParams }
    | { target: 'offscreen'; type: 'stop'; tabId: number }
    | { target: 'offscreen'; type: 'params'; params: AudioParams }
    /** 팝업, 설정 → offscreen: 탭마다 지금 누르는 양(dB) */
    | { target: 'offscreen'; type: 'reduction' };

/** offscreen → background: 탭 소리가 끊겼다(탭 닫힘, 다른 곳에서 캡처를 끊음) */
export interface EndedMessage { type: 'sk-ended'; tabId: number }

export type ReductionReply = Record<number, number>;

/** 컴프레서 노드에 값을 건다. 바꿀 때 튀지 않게 짧게 옮겨 간다 */
export function applyParams(ctx: BaseAudioContext, comp: DynamicsCompressorNode, makeup: GainNode, p: AudioParams) {
    const at = ctx.currentTime;
    const set = (param: AudioParam, v: number) => param.setTargetAtTime(v, at, 0.02);
    set(comp.threshold, p.threshold);
    set(comp.ratio, p.ratio);
    set(comp.knee, p.knee);
    set(comp.attack, p.attack / 1000);
    set(comp.release, p.release / 1000);
    set(makeup.gain, 10 ** (p.makeup / 20));
}
