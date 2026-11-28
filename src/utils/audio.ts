/**
 * 소리 처리 값과 메시지. 팝업에서 켠 탭의 소리를 background가 tabCapture로 받아 offscreen 문서(src/entrypoints/offscreen)에 넘기고,
 * 거기서 EQ와 컴프레서를 거쳐 다시 내보낸다. 값은 모든 탭이 같이 쓰고, 바꾸면 켜진 탭에 바로 걸린다.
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

/**
 * EQ 대역. 깎기만 한다(0 ~ -12 dB). 올리면 최고 음량이 커져 소리가 깨지기 쉽고 컴프레서 반응도 바뀐다.
 * 컴프레서 앞에 둔다. 쨍한 고음을 먼저 깎아야 컴프레서가 그 고음에 반응해 전체를 누르지 않는다.
 */
export const EQ_BANDS = [
    { id: 'low', type: 'lowshelf', freq: 100, q: 0.7 },
    { id: 'mud', type: 'peaking', freq: 300, q: 1 },
    { id: 'harsh', type: 'peaking', freq: 3500, q: 1.2 },
    { id: 'sibilance', type: 'peaking', freq: 7000, q: 2 },
    { id: 'air', type: 'highshelf', freq: 12000, q: 0.7 },
] as const satisfies readonly { id: string; type: BiquadFilterType; freq: number; q: number }[];
export type EqBand = (typeof EQ_BANDS)[number]['id'];
export type EqGains = Record<EqBand, number>;

export function formatHz(hz: number) {
    return hz >= 1000 ? `${hz / 1000} kHz` : `${hz} Hz`;
}
export const EQ_RANGE = { min: -12, max: 0, step: 0.5 };
export const DEFAULT_EQ = Object.fromEntries(EQ_BANDS.map(b => [b.id, 0])) as EqGains;

/** 가운데 소리(좌우에 똑같이 든 성분, 방송에서는 주로 목소리)를 줄이는 양(dB). EQ 화면에 있고 EQ 스위치를 따른다 */
export const CENTER_RANGE = EQ_RANGE;
/** 이 주파수 아래(베이스, 킥 드럼)는 가운데 소리를 줄이지 않는다 */
const CENTER_CROSSOVER_HZ = 150;

export interface AudioConfig {
    params: AudioParams;
    eq: EqGains;
    center: number;
    /** 끄면 값은 그대로 두고 소리에서만 뺀다 */
    compressorOn: boolean;
    eqOn: boolean;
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
    return {
        params: { ...DEFAULT_PARAMS, ...v?.params }, eq: { ...DEFAULT_EQ, ...v?.eq }, center: typeof v?.center === 'number' ? v.center : 0,
        compressorOn: v?.compressorOn ?? true, eqOn: v?.eqOn ?? true,
    };
}

/** 꺼진 컴프레서: 문턱 0, 비율 1이면 소리를 그대로 둔다(Chrome에서 잼, 자동 makeup도 0) */
const BYPASS_PARAMS: AudioParams = { threshold: 0, ratio: 1, knee: 0, attack: 10, release: 250, makeup: 0 };

/** 소리에 실제로 걸 값. 꺼진 쪽은 아무것도 하지 않는 값으로 */
export function soundConfig(c: AudioConfig): Pick<AudioConfig, 'params' | 'eq' | 'center'> {
    return { params: c.compressorOn ? c.params : BYPASS_PARAMS, eq: c.eqOn ? c.eq : DEFAULT_EQ, center: c.eqOn ? c.center : 0 };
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
    | { target: 'offscreen'; type: 'start'; tabId: number; streamId: string; config: AudioConfig }
    | { target: 'offscreen'; type: 'stop'; tabId: number }
    | { target: 'offscreen'; type: 'config'; config: AudioConfig }
    /** 팝업, 설정 → offscreen: 탭마다 지금 누르는 양(dB) */
    | { target: 'offscreen'; type: 'reduction' };

/** offscreen → background: 탭 소리가 끊겼다(탭 닫힘, 다른 곳에서 캡처를 끊음) */
export interface EndedMessage { type: 'sk-ended'; tabId: number }

export type ReductionReply = Record<number, number>;

/**
 * Chrome DynamicsCompressor가 스스로 더하는 makeup(dB). 끌 수 없고, 0 dBFS 소리가 눌리는 양에 비례해
 * 모든 소리를 올린다(기본값에서 +11 dB, 센 값에서 +20 dB). 값만으로 정해지므로 소리 없는 계산용 오디오에
 * 문턱보다 훨씬 작은 시험음을 통과시켜 커진 만큼을 잰다. 몇 ms 걸리고, 같은 값은 다시 재지 않는다.
 */
const autoMakeupCache = new Map<string, Promise<number>>();
export function autoMakeupDb(threshold: number, ratio: number, knee: number): Promise<number> {
    const key = `${threshold}/${ratio}/${knee}`;
    let v = autoMakeupCache.get(key);
    if (!v) {
        v = measureAutoMakeup(threshold, ratio, knee);
        autoMakeupCache.set(key, v);
    }
    return v;
}

async function measureAutoMakeup(threshold: number, ratio: number, knee: number) {
    const rate = 8000, input = 10 ** (-100 / 20);
    // Chrome은 시작할 때 이 makeup을 서서히 올린다. 0.1초에는 덜 올라가 있고 0.5초부터 멈춰서 1초 뒤 값을 쓴다
    const ctx = new OfflineAudioContext(1, rate, rate);
    const src = ctx.createConstantSource();
    src.offset.value = input;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = threshold;
    comp.ratio.value = ratio;
    comp.knee.value = knee;
    src.connect(comp).connect(ctx.destination);
    src.start();
    const out = (await ctx.startRendering()).getChannelData(0);
    return 20 * Math.log10(Math.abs(out[out.length - 1]) / input);
}

/**
 * 컴프레서 노드에 값을 건다. 바꿀 때 튀지 않게 짧게 옮겨 간다.
 * makeup 노드에서 Chrome이 스스로 더한 만큼을 빼서, 컴프레서는 큰 소리를 누르기만 하고 키우는 건 makeup 값만 한다.
 */
export async function applyParams(ctx: BaseAudioContext, comp: DynamicsCompressorNode, makeup: GainNode, p: AudioParams) {
    const auto = await autoMakeupDb(p.threshold, p.ratio, p.knee);
    const at = ctx.currentTime;
    const set = (param: AudioParam, v: number) => param.setTargetAtTime(v, at, 0.02);
    set(comp.threshold, p.threshold);
    set(comp.ratio, p.ratio);
    set(comp.knee, p.knee);
    set(comp.attack, p.attack / 1000);
    set(comp.release, p.release / 1000);
    set(makeup.gain, 10 ** ((p.makeup - auto) / 20));
}

/**
 * 가운데 소리 줄이기. 소리를 CENTER_CROSSOVER_HZ에서 위아래로 나누고(Linkwitz-Riley, 합치면 크기가 평평하다)
 * 위쪽만 mid/side로 바꿔 mid를 줄인다. mid = (L+R)/2, side = (L-R)/2, 나가는 L = g·mid + side, R = g·mid - side.
 * 풀어 쓰면 L' = L·(g+1)/2 + R·(g-1)/2, R' = R·(g+1)/2 + L·(g-1)/2. g = 1이면 그대로 통과한다.
 * 모노 입력은 들어오는 곳에서 스테레오로 펼친다(좌우가 같아 전부 가운데 소리가 된다).
 */
export interface CenterNode {
    input: AudioNode;
    output: AudioNode;
    /** [L→L, R→L, R→R, L→R] */
    gains: GainNode[];
}

export function createCenter(ctx: BaseAudioContext): CenterNode {
    const input = ctx.createGain();
    input.channelCount = 2;
    input.channelCountMode = 'explicit';
    input.channelInterpretation = 'speakers';
    const split = ctx.createChannelSplitter(2);
    const merge = ctx.createChannelMerger(2);
    input.connect(split);
    const filter = (type: BiquadFilterType) => {
        const f = ctx.createBiquadFilter();
        f.type = type;
        f.frequency.value = CENTER_CROSSOVER_HZ;
        // lowpass, highpass의 Q는 dB 단위다. 버터워스 Q 0.707 = -3.01 dB
        f.Q.value = 20 * Math.log10(Math.SQRT1_2);
        return f;
    };
    // 채널마다 2차 버터워스 두 번 = 4차 Linkwitz-Riley
    const high: AudioNode[] = [];
    for (const ch of [0, 1]) {
        const lp1 = filter('lowpass'), lp2 = filter('lowpass'), hp1 = filter('highpass'), hp2 = filter('highpass');
        split.connect(lp1, ch).connect(lp2).connect(merge, 0, ch);
        split.connect(hp1, ch).connect(hp2);
        high.push(hp2);
    }
    const gains = [0, 1, 2, 3].map(() => ctx.createGain());
    const [ll, rl, rr, lr] = gains;
    high[0].connect(ll).connect(merge, 0, 0);
    high[1].connect(rl).connect(merge, 0, 0);
    high[1].connect(rr).connect(merge, 0, 1);
    high[0].connect(lr).connect(merge, 0, 1);
    const c = { input, output: merge, gains };
    applyCenter(ctx, c, 0);
    return c;
}

export function applyCenter(ctx: BaseAudioContext, c: CenterNode, db: number) {
    const g = 10 ** (db / 20);
    const same = (g + 1) / 2, cross = (g - 1) / 2;
    [same, cross, same, cross].forEach((v, i) => c.gains[i].gain.setTargetAtTime(v, ctx.currentTime, 0.02));
}

/** EQ 필터를 대역 순서대로 만든다 */
export function createEq(ctx: BaseAudioContext): BiquadFilterNode[] {
    return EQ_BANDS.map(b => {
        const f = ctx.createBiquadFilter();
        f.type = b.type;
        f.frequency.value = b.freq;
        f.Q.value = b.q;
        return f;
    });
}

export function applyEq(ctx: BaseAudioContext, filters: BiquadFilterNode[], eq: EqGains) {
    EQ_BANDS.forEach((b, i) => filters[i].gain.setTargetAtTime(eq[b.id], ctx.currentTime, 0.02));
}
