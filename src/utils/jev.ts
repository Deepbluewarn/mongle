import { CENTER_RANGE, DEFAULT_PARAMS, EQ_BANDS, EQ_RANGE, PARAM_RANGE, type AudioConfig, type AudioParams, type EqBand, type EqGains } from '@/utils/audio';

/**
 * 설명으로 설정: 소리 문제를 문장으로 적으면 Jev가 문제 종류, 세기, 거슬리는 음색을 고르고, 코드가 그걸 컴프레서와 EQ 값으로 바꾼다.
 * EQ는 사용자 화면과 같은 다섯 대역의 깎는 양만 정한다(주파수와 폭은 고정).
 * 받은 값은 기록로 남겨 Jev를 다시 부르지 않고 적용한다. 적용한 뒤 슬라이더로 바꾼 값은 기록에 넣지 않는다.
 * 기본은 badgecollector.dev 중계 서버(쿨타임, 하루 횟수, 전체 한도). 고급 설정에 Jev API 키를 넣으면 그 키로 Jev를 바로 부른다.
 * 키는 중계 서버로 보내지 않는다. Jev API가 확장 출처의 CORS를 막아 JEV_ORIGINS 선택 권한이 필요하다(키를 저장할 때 묻는다).
 */
export const JEV_KEY = 'jev';
/** 설치 ID — 중계 서버가 하루 한도를 세는 데만 쓴다(서버엔 날짜를 섞은 해시만 남는다). 처음 요청할 때 만든다 */
const CLIENT_KEY = 'jevClient';
const RELAY_URL = 'https://badgecollector.dev/api/audio-jev';
const JEV_URL = 'https://api.typesafe.ai/v1/systemone';
export const JEV_ORIGINS = ['https://api.typesafe.ai/*'];
export const JEV_KEY_URL = 'https://console.typesafe.ai/keys';

export interface JevHistoryItem {
    id: string;
    question: string;
    /** 기본은 질문 그대로, 바꿀 수 있다 */
    name: string;
    /** 옛 기록엔 params만 있다 */
    params?: AudioParams;
    eq?: Partial<EqGains>;
    center?: number;
    /** "더", "덜"에 쓴다. 옛 기록엔 없다 */
    recipe?: JevRecipe;
    at: number;
}

/** 직전에 적용한 설명. "더", "덜"은 recipe를 고쳐 다시 걸고, "되돌려"는 before로 돌린다 */
export interface JevLast {
    /** 기록 항목 id. "더", "덜"로 고친 값을 그 항목에 덮어쓴다 */
    id: string;
    recipe: JevRecipe;
    before: AudioConfig;
}

/** 중계 서버가 마지막으로 알려 준 한도. 시각은 ms */
export interface JevQuota {
    remaining?: number;
    cooldownUntil?: number;
    /** 한도에 걸렸을 때만 — 이 시각까지 막힘 */
    limit?: { kind: 'user' | 'global'; resetAt: number };
}

export interface JevState {
    history: JevHistoryItem[];
    apiKey: string;
    quota: JevQuota;
    last?: JevLast;
}

export async function getJevState(): Promise<JevState> {
    const v = (await browser.storage.local.get(JEV_KEY))[JEV_KEY] as Partial<JevState> | undefined;
    return {
        history: Array.isArray(v?.history) ? v.history : [],
        apiKey: typeof v?.apiKey === 'string' ? v.apiKey : '',
        quota: v?.quota && typeof v.quota === 'object' ? v.quota : {},
        last: v?.last && typeof v.last === 'object' ? v.last : undefined,
    };
}

export async function updateJevState(fn: (s: JevState) => JevState) {
    await browser.storage.local.set({ [JEV_KEY]: fn(await getJevState()) });
}

/**
 * Jev에 묻는 질문. 중계 서버(badgecollector-site functions/api/audio-jev.ts)도 같은 질문을 보낸다. 바꾸면 거기도 같이.
 * state는 `{ request: 사용자 문장 }`.
 */
export const JEV_QUESTIONS = {
    intent: {
        type: 'choice',
        instructions: 'The listener may already have applied a setting from an earlier description, like in a chat. '
            + 'Does `request` describe a sound problem on its own, or only adjust the previous change?',
        criteria: {
            new: 'It describes a sound problem or what the listener wants from the audio, even if it says \'also\'',
            more: 'Only asks for more of the previous change without naming a new problem: more, a bit more, stronger, still not enough',
            less: 'Asks for less of the previous change, or says the sound got worse because of it (now muffled, thin, dull or too quiet): too much, a bit less, weaker, overdone',
            undo: 'Asks to undo the previous change or go back to how it was before',
        },
    },
    problem: {
        type: 'choice',
        instructions: 'A listener describes what bothers them about the audio playing in a browser tab, such as a video, live stream or music, in `request`. '
            + 'A compressor and an equalizer will be tuned to fix it. Which problem is mainly described?',
        criteria: {
            peaks: 'Sudden loud moments hurt: screaming, shouting, explosions, jump scares, loud reactions, volume spikes',
            voice: 'The listener wants game sound, effects or music quieter, or voices louder: voices or dialogue are hard to hear next to the background',
            mix: 'The opposite direction: the listener wants voices quieter, or background music (BGM, 브금), game sound or effects louder',
            uneven: 'The volume keeps going up and down; the listener wants a more even level overall',
            quiet: 'Everything is too quiet, voices included; the listener wants it all louder. Not when only music, game sound or effects are too quiet',
            gentle: 'The listener wants subtle, natural processing that keeps dynamics, such as for music or singing',
            tone: 'Only the tone of the sound bothers the listener, such as boomy bass, muffled, harsh, sibilant or hissy sound, not its loudness',
            none: 'Not about the loudness or dynamics of the audio',
        },
    },
    strength: {
        type: 'score',
        instructions: 'How strongly does the listener in `request` want the audio controlled, judging by how severe they describe the problem?',
        criteria: [
            'A very light touch',
            'Lightly',
            'Moderately',
            'Strongly',
            'As much as possible; the problem is severe or painful',
        ],
    },
    ...eqQuestions({
        low: 'too much bass: booming, rumbling, thumping or boomy low sound',
        mud: 'muffled, boxy or unclear sound, as if heard through a wall',
        harsh: 'a harsh, shrill or piercing tone of voices, music or effects as a whole. Complaints only about s, sh and ch sounds (sibilance) or about background hiss and noise do not count',
        sibilance: 'sharp or stinging s, sh and ch sounds in speech',
        air: 'a constant background hiss or static noise that is not part of the voices',
    }),
} as const;

/** 대역마다 예/아니요 하나. 여러 개가 동시에 맞을 수 있어 Choice 대신 Noul */
function eqQuestions<T extends Record<EqBand, string>>(symptoms: T) {
    return Object.fromEntries(Object.entries(symptoms).map(([id, symptom]) => [`eq_${id}`, {
        type: 'noul',
        instructions: `Does the listener in \`request\` complain about ${symptom}?`,
    }])) as { [K in EqBand as `eq_${K}`]: { type: 'noul'; instructions: string } };
}

// mix(목소리를 낮추고 배경을 키우기)는 가운데 소리 줄이기로
type Problem = Exclude<keyof typeof JEV_QUESTIONS.problem.criteria, 'none' | 'mix' | 'tone'>;
const STRENGTH_MAX = JEV_QUESTIONS.strength.criteria.length - 1;

/** 문제마다 가장 약한 값과 가장 센 값. 세기(0~4)에 따라 그 사이를 고른다 */
const PRESETS: Record<Problem, [AudioParams, AudioParams]> = {
    peaks: [
        { threshold: -18, ratio: 6, knee: 3, attack: 1, release: 150, makeup: 0 },
        { threshold: -32, ratio: 20, knee: 0, attack: 1, release: 120, makeup: 3 },
    ],
    voice: [
        { threshold: -24, ratio: 3, knee: 10, attack: 10, release: 250, makeup: 3 },
        { threshold: -42, ratio: 8, knee: 6, attack: 5, release: 300, makeup: 10 },
    ],
    uneven: [
        { threshold: -20, ratio: 2, knee: 15, attack: 15, release: 300, makeup: 2 },
        { threshold: -36, ratio: 6, knee: 10, attack: 10, release: 400, makeup: 7 },
    ],
    quiet: [
        { threshold: -20, ratio: 2, knee: 10, attack: 10, release: 250, makeup: 4 },
        { threshold: -32, ratio: 4, knee: 6, attack: 5, release: 250, makeup: 12 },
    ],
    gentle: [
        { threshold: -12, ratio: 1.5, knee: 20, attack: 20, release: 400, makeup: 0 },
        { threshold: -24, ratio: 3, knee: 15, attack: 15, release: 400, makeup: 3 },
    ],
};

/** 받은 값을 슬라이더 범위와 눈금에 맞춘다 — 빠진 값은 기본값 */
export function clampParams(raw: Partial<Record<keyof AudioParams, unknown>>): AudioParams {
    const out = { ...DEFAULT_PARAMS };
    for (const k of Object.keys(PARAM_RANGE) as (keyof AudioParams)[]) {
        const n = Number(raw[k]);
        if (!Number.isFinite(n)) continue;
        const r = PARAM_RANGE[k];
        out[k] = Math.min(r.max, Math.max(r.min, Math.round(n / r.step) * r.step));
    }
    return out;
}

/** 설명으로 받은 설정. 들어 있는 것만 바꾼다: params가 없으면 컴프레서는 그대로, eq에 없는 대역과 center도 그대로 */
export interface JevSetting {
    params?: AudioParams;
    eq?: Partial<EqGains>;
    center?: number;
}

/** 거슬린다고 한 대역을 깎는 양. 세기 0이면 -3, 4면 -10 dB */
const EQ_CUT = [-3, -10] as const;
/** 목소리가 묻힐 때(voice) 목소리 밖 양 끝도 이만큼 깎는다 */
const VOICE_EQ: EqBand[] = ['low', 'air'];
const VOICE_CUT = [-2, -6] as const;
/** 목소리를 낮춰 달라거나 배경이 작다고 하면(mix) 가운데 소리(주로 목소리)를 줄여 좌우로 퍼진 배경이 상대적으로 올라오게 한다 */
const MIX_CENTER = [-6, -12] as const;
const NOUL_YES = 0.5;

type Answers = Partial<Record<string, { choice?: unknown; score?: unknown; noul?: unknown }>>;

/**
 * 설정을 만든 재료: 문제 종류, 세기(0~1), 거슬린다고 한 대역. 이걸 남겨 두면 "더", "덜"에 세기만 바꿔 다시 만든다.
 * 세기는 "더"를 거듭하면 1을 조금 넘을 수 있다(값은 슬라이더 범위에서 잘린다)
 */
export interface JevRecipe {
    problem: string;
    t: number;
    bands: EqBand[];
}

/** "더", "덜" 한 번에 바뀌는 세기 */
export const RECIPE_STEP = 0.25;
const T_MAX = 1.5;

export function adjustRecipe(r: JevRecipe, dir: 'more' | 'less'): JevRecipe {
    return { ...r, t: Math.min(T_MAX, Math.max(0, r.t + (dir === 'more' ? RECIPE_STEP : -RECIPE_STEP))) };
}

/** 재료 → 컴프레서, EQ, 가운데 소리 값. 바꿀 게 없으면 null */
export function settingFromRecipe({ problem, t, bands }: JevRecipe): JevSetting | null {
    const between = ([lo, hi]: readonly [number, number]) => lo + (hi - lo) * t;
    const out: JevSetting = {};

    if (problem in PRESETS) {
        const [lo, hi] = PRESETS[problem as Problem];
        const mixed = {} as AudioParams;
        for (const k of Object.keys(lo) as (keyof AudioParams)[]) mixed[k] = lo[k] + (hi[k] - lo[k]) * t;
        out.params = clampParams(mixed);
    }

    const eq: Partial<EqGains> = {};
    for (const id of bands) eq[id] = clampGain(between(EQ_CUT));
    if (problem === 'voice') for (const id of VOICE_EQ) eq[id] = Math.min(eq[id] ?? 0, clampGain(between(VOICE_CUT)));
    if (Object.keys(eq).length) out.eq = eq;
    if (problem === 'mix') out.center = clampStep(between(MIX_CENTER), CENTER_RANGE);

    return out.params || out.eq || out.center != null ? out : null;
}

/** 새 요청이면 재료와 값, 직전 설정을 고치는 말이면 그 방향. 소리 문제가 아니거나 답이 이상하면 null */
export type JevAnswer =
    | { kind: 'new'; recipe: JevRecipe; setting: JevSetting }
    | { kind: 'more' | 'less' | 'undo' };

export function readAnswers(answers: unknown): JevAnswer | null {
    const a = (answers ?? {}) as Answers;
    const intent = a.intent?.choice;
    if (intent === 'more' || intent === 'less' || intent === 'undo') return { kind: intent };
    const problem = a.problem?.choice;
    const score = Number(a.strength?.score);
    if (typeof problem !== 'string' || !Number.isFinite(score)) return null;
    const recipe: JevRecipe = {
        problem,
        t: Math.min(1, Math.max(0, score / STRENGTH_MAX)),
        bands: EQ_BANDS.map(b => b.id).filter(id => Number(a[`eq_${id}`]?.noul) >= NOUL_YES),
    };
    const setting = settingFromRecipe(recipe);
    return setting ? { kind: 'new', recipe, setting } : null;
}

/** 새 요청의 값만. 테스트와 옛 호출용 */
export function settingFromAnswers(answers: unknown): JevSetting | null {
    const r = readAnswers(answers);
    return r?.kind === 'new' ? r.setting : null;
}

function clampStep(v: number, r: { min: number; max: number; step: number }) {
    return Math.min(r.max, Math.max(r.min, Math.round(v / r.step) * r.step));
}

const clampGain = (v: number) => clampStep(v, EQ_RANGE);

/**
 * limit: 한도, 쿨타임(quota에 담김). unclear: 소리 문제가 아니라는 답.
 * bad_key: 내 키가 거절됨. failed: 네트워크, 서버 오류
 */
export type JevFailure = 'limit' | 'unclear' | 'bad_key' | 'failed';
export type JevResult =
    | { ok: true; answer: JevAnswer; quota: JevQuota }
    | { ok: false; reason: JevFailure; quota: JevQuota };

function fromAnswers(answers: unknown, quota: JevQuota): JevResult {
    const answer = readAnswers(answers);
    if (answer) return { ok: true, answer, quota };
    return { ok: false, reason: 'unclear', quota };
}

/** 내 키로 Jev를 바로 부른다. 한도는 Jev 쪽 사정이라 quota는 비워 둔다 */
async function askJevDirect(question: string, apiKey: string): Promise<JevResult> {
    try {
        const res = await fetch(JEV_URL, {
            method: 'POST',
            headers: { 'content-type': 'application/json', authorization: `Bearer ${apiKey}` },
            body: JSON.stringify({ model: 'jev-latest', state: { request: question }, questions: JEV_QUESTIONS }),
        });
        if (res.status === 401 || res.status === 403) return { ok: false, reason: 'bad_key', quota: {} };
        if (res.ok) return fromAnswers((await res.json())?.answers, {});
    } catch { /* 네트워크, 권한 없음 */ }
    return { ok: false, reason: 'failed', quota: {} };
}

async function clientId(): Promise<string> {
    const v = (await browser.storage.local.get(CLIENT_KEY))[CLIENT_KEY];
    if (typeof v === 'string') return v;
    const id = crypto.randomUUID();
    await browser.storage.local.set({ [CLIENT_KEY]: id });
    return id;
}

/**
 * 중계 서버 응답: 200 `{ answers, remaining, cooldownUntil }`,
 * 429 `{ error: 'cooldown' | 'user_limit' | 'global_limit', cooldownUntil?, resetAt? }`.
 */
async function askRelay(question: string): Promise<JevResult> {
    try {
        const res = await fetch(RELAY_URL, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ question, client: await clientId() }),
        });
        const body = await res.json().catch(() => ({}));
        if (res.ok && body?.answers) return fromAnswers(body.answers, { remaining: body.remaining, cooldownUntil: body.cooldownUntil });
        if (res.status === 429) {
            const kind = body?.error === 'user_limit' ? 'user' : body?.error === 'global_limit' ? 'global' : null;
            return {
                ok: false, reason: 'limit',
                quota: kind && body.resetAt ? { remaining: 0, limit: { kind, resetAt: body.resetAt } } : { cooldownUntil: body?.cooldownUntil },
            };
        }
    } catch { /* 네트워크 */ }
    return { ok: false, reason: 'failed', quota: {} };
}

export function askJev(question: string, apiKey: string): Promise<JevResult> {
    return apiKey ? askJevDirect(question, apiKey) : askRelay(question);
}
