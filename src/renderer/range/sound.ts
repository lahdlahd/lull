// Two tiny synthesized sounds: the bowstring on release and the arrow hitting the boss.
let ctx: AudioContext | null = null;
const ac = () => (ctx ??= new AudioContext());

export function twang() {
    try {
        const a = ac(), t = a.currentTime;
        const o = a.createOscillator(), g = a.createGain();
        o.type = 'triangle';
        o.frequency.setValueAtTime(180, t);
        o.frequency.exponentialRampToValueAtTime(90, t + 0.25);
        g.gain.setValueAtTime(0.18, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
        o.connect(g).connect(a.destination);
        o.start(t); o.stop(t + 0.32);
    } catch { /* no audio device */ }
}

export function thunk(score: number) {
    try {
        const a = ac(), t = a.currentTime;
        const n = a.createBufferSource();
        const buf = a.createBuffer(1, Math.round(a.sampleRate * 0.08), a.sampleRate);
        const d = buf.getChannelData(0);
        for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 3);
        n.buffer = buf;
        const f = a.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 900;
        const g = a.createGain(); g.gain.value = 0.5;
        n.connect(f).connect(g).connect(a.destination);
        n.start(t);
        if (score === 10) {
            const o = a.createOscillator(), og = a.createGain();
            o.frequency.value = 880;
            og.gain.setValueAtTime(0.08, t + 0.05); og.gain.exponentialRampToValueAtTime(0.001, t + 0.6);
            o.connect(og).connect(a.destination); o.start(t + 0.05); o.stop(t + 0.62);
        }
    } catch { /* no audio device */ }
}
