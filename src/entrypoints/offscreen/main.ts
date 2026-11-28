import { applyEq, applyParams, createEq, type AudioConfig, type EndedMessage, type OffscreenMessage, type ReductionReply } from '@/utils/audio';

/**
 * 켜진 탭마다: 탭 소리 → EQ → 컴프레서 → makeup gain → 스피커.
 * 탭을 캡처하면 그 탭은 소리를 직접 내지 않으므로 여기서 다시 내보내야 한다. 끄면 원래대로 탭이 소리를 낸다.
 */
interface Chain {
    stream: MediaStream;
    eq: BiquadFilterNode[];
    comp: DynamicsCompressorNode;
    makeup: GainNode;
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
    apply({ eq, comp, makeup }, config);
    const nodes: AudioNode[] = [source, ...eq, comp, makeup, ctx.destination];
    for (let i = 1; i < nodes.length; i++) nodes[i - 1].connect(nodes[i]);
    chains.set(tabId, { stream, eq, comp, makeup });
    for (const track of stream.getAudioTracks()) {
        track.addEventListener('ended', () => {
            if (chains.get(tabId)?.stream !== stream) return;
            stop(tabId);
            browser.runtime.sendMessage({ type: 'sk-ended', tabId } satisfies EndedMessage).catch(() => {});
        });
    }
    if (ctx.state === 'suspended') await ctx.resume();
}

function apply(c: Omit<Chain, 'stream'>, config: AudioConfig) {
    applyEq(ctx, c.eq, config.eq);
    applyParams(ctx, c.comp, c.makeup, config.params);
}

function stop(tabId: number) {
    const c = chains.get(tabId);
    if (!c) return;
    chains.delete(tabId);
    c.stream.getTracks().forEach(t => t.stop());
    c.makeup.disconnect();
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
