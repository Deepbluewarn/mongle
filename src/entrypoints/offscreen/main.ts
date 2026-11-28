import { applyEq, applyParams, createEq, soundConfig, type AudioConfig, type EndedMessage, type OffscreenMessage, type ReductionReply } from '@/utils/audio';

/**
 * 켜진 탭마다: 탭 소리 → EQ → 컴프레서 → makeup gain → 리미터 → 스피커.
 * 리미터는 화면에 없는 고정 단계다. 컴프레서를 빠져나간 갑작스러운 큰 소리와 makeup으로 키운 소리가 0 dBFS를 넘지 않게 자른다.
 * 탭을 캡처하면 그 탭은 소리를 직접 내지 않으므로 여기서 다시 내보내야 한다. 끄면 원래대로 탭이 소리를 낸다.
 */
interface Chain {
    stream: MediaStream;
    eq: BiquadFilterNode[];
    comp: DynamicsCompressorNode;
    makeup: GainNode;
    limiter: AudioNode[];
}

const ctx = new AudioContext({ latencyHint: 'playback' });
const chains = new Map<number, Chain>();

async function start(tabId: number, streamId: string, config: AudioConfig) {
    stop(tabId);
    const stream = await navigator.mediaDevices.getUserMedia({
        audio: { mandatory: { chromeMediaSource: 'tab', chromeMediaSourceId: streamId } } as MediaTrackConstraints,
    });
    const source = ctx.createMediaStreamSource(stream);
    const eq = createEq(ctx);
    const comp = ctx.createDynamicsCompressor();
    const makeup = ctx.createGain();
    const limiter = createLimiter();
    apply({ eq, comp, makeup }, config);
    const nodes: AudioNode[] = [source, ...eq, comp, makeup, ...limiter, ctx.destination];
    for (let i = 1; i < nodes.length; i++) nodes[i - 1].connect(nodes[i]);
    chains.set(tabId, { stream, eq, comp, makeup, limiter });
    for (const track of stream.getAudioTracks()) {
        track.addEventListener('ended', () => {
            if (chains.get(tabId)?.stream !== stream) return;
            stop(tabId);
            browser.runtime.sendMessage({ type: 'sk-ended', tabId } satisfies EndedMessage).catch(() => {});
        });
    }
    if (ctx.state === 'suspended') await ctx.resume();
}

/** 무릎 없이 최대 비율(20:1), 가장 빠른 반응. 20:1이라 문턱을 넘은 양의 1/20은 통과하므로 문턱을 -3 dB로 두어 +24 dB가 들어와도 0 dBFS 아래에 머문다 */
const LIMITER_THRESHOLD = -3;
/** Chrome DynamicsCompressor가 스스로 더하는 makeup. 이 설정에서 잰 값. 되돌리지 않으면 천장을 넘는다 */
const LIMITER_AUTO_MAKEUP_DB = 1.7;

function createLimiter(): AudioNode[] {
    const l = ctx.createDynamicsCompressor();
    l.threshold.value = LIMITER_THRESHOLD;
    l.knee.value = 0;
    l.ratio.value = 20;
    l.attack.value = 0;
    l.release.value = 0.1;
    const trim = ctx.createGain();
    trim.gain.value = 10 ** (-LIMITER_AUTO_MAKEUP_DB / 20);
    return [l, trim];
}

function apply(c: Pick<Chain, 'eq' | 'comp' | 'makeup'>, config: AudioConfig) {
    const { params, eq } = soundConfig(config);
    applyEq(ctx, c.eq, eq);
    applyParams(ctx, c.comp, c.makeup, params);
}

function stop(tabId: number) {
    const c = chains.get(tabId);
    if (!c) return;
    chains.delete(tabId);
    c.stream.getTracks().forEach(t => t.stop());
    c.limiter.at(-1)!.disconnect();
}

browser.runtime.onMessage.addListener((msg: OffscreenMessage, _sender, reply) => {
    if (msg?.target !== 'offscreen') return;
    switch (msg.type) {
        case 'start':
            start(msg.tabId, msg.streamId, msg.config).then(() => reply(true), () => reply(false));
            return true;
        case 'stop':
            stop(msg.tabId);
            reply(true);
            return;
        case 'config':
            for (const c of chains.values()) apply(c, msg.config);
            return;
        case 'reduction': {
            const out: ReductionReply = {};
            for (const [id, c] of chains) out[id] = c.comp.reduction;
            reply(out);
            return;
        }
    }
});
