import type { Sample, SightPoint } from './types';

/**
 * Turns SmartSpectra's chest breathing trace into the sight's height.
 *
 * M0 (15 Dec 2026) showed the trace behaves like a high-passed signal: it moves while
 * the chest moves, then glides back to its middle within 2-3 s once the chest is still.
 * So the sight is simply the centred, scaled trace: it kicks when you breathe and
 * settles when you stop. On Joel's recordings a sight driven this way sat at a median
 * 0.08 of a full sway late in the pause after breathing out, vs 0.33 at a random moment.
 *
 *  - smoothing: trailing average over `smoothUs` (adds about half of it in delay)
 *  - centre:    median of the last `windowUs` of smoothed values
 *  - scale:     90th percentile of distance from the centre (1 = a typical full sway)
 *  - gain:      breath height multiplier (1.4: a breath clearly throws the sight off)
 *  - hand:      the bow arm never rests completely. A slow two-way drift of `handMax`
 *               while breathing settles to `handMin` once the chest has been still for
 *               about a second (time constant `settleS`), and is multiplied by the sway
 *               factor (pulse, holding still too long). Live play on 17 Dec scored 98/100
 *               without it, because a natural breath leaves long still gaps.
 *  - armed:     the hand only settles after a clear breath out, and each shot uses that
 *               breath up (`disarm`). Live play on 17 Dec with settling on any stillness
 *               still scored 95 when releasing at random: shallow breathing is mostly still.
 */
export interface SightOptions {
    smoothUs: number;
    windowUs: number;
    refreshUs: number;
    warmUs: number;
    historyUs: number;
    gain: number;
    handMax: number;
    handMin: number;
    settleS: number;
    /** |breath speed| below this (sight units / s) counts as still. */
    stillSpeed: number;
    /** A breath-out stroke faster than this arms the settle; a breath-in faster than `upSpeed` disarms it. */
    downSpeed: number;
    upSpeed: number;
    /** The breath out must also have dropped this far (sight units) from its peak to arm. */
    armDepth: number;
}

export const SIGHT_DEFAULTS: SightOptions = {
    smoothUs: 200e3,
    windowUs: 20e6,
    refreshUs: 250e3,
    warmUs: 8e6,
    historyUs: 30e6,
    gain: 1.4,
    handMax: 0.9,
    handMin: 0.04,
    settleS: 0.3,
    stillSpeed: 0.5,
    downSpeed: 0.6,
    upSpeed: 1.4,
    armDepth: 0,
};

const median = (xs: number[]): number => {
    const s = [...xs].sort((a, b) => a - b);
    const m = s.length >> 1;
    return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
};
const p90 = (xs: number[]): number => {
    const s = [...xs].sort((a, b) => a - b);
    return s[Math.min(s.length - 1, Math.round(0.9 * (s.length - 1)))]!;
};

/** Sideways wander in sight units at time t (µs); smooth and the same every run. */
export function wanderAt(t: number): number {
    const s = t / 1e6;
    return (Math.sin(2 * Math.PI * 0.21 * s + 0.3) * 0.5 + Math.sin(2 * Math.PI * 0.43 * s + 1.7) * 0.32 + Math.sin(2 * Math.PI * 0.77 * s + 4.1) * 0.18);
}

/** Up-down hand drift, a different mix so x and y do not move together. */
export function wanderYAt(t: number): number {
    const s = t / 1e6;
    return (Math.sin(2 * Math.PI * 0.17 * s + 2.2) * 0.5 + Math.sin(2 * Math.PI * 0.37 * s + 0.4) * 0.32 + Math.sin(2 * Math.PI * 0.69 * s + 5.3) * 0.18);
}

export class SightModel {
    private readonly o: SightOptions;
    private readonly raw: Sample[] = [];
    private readonly smoothed: Sample[] = [];
    private readonly hist: SightPoint[] = [];
    private sum = 0;
    private rawLo = 0;
    private centre = 0;
    private scale = 0;
    private lastRefresh = -Infinity;
    private first: number | null = null;
    private stillSince: number | null = null;
    private armed = false;
    private peak = -Infinity;
    private disarmAt: number | null = null;
    private hand = 0;
    private prevBreath: { t: number; y: number; speed: number } | null = null;
    /** Multiplies the wander; set from the sway rules (pulse, holding still too long). */
    swayFactor = 1;
    /** Added to the hand drift (Biathlon: pulse above resting). */
    extraSway = 0;

    constructor(opts: Partial<SightOptions> = {}) {
        this.o = { ...SIGHT_DEFAULTS, ...opts };
    }

    push(s: Sample): SightPoint {
        if (this.first == null) this.first = s.t;
        // Trailing moving average.
        this.raw.push(s);
        this.sum += s.v;
        while (s.t - this.raw[this.rawLo]!.t > this.o.smoothUs) this.sum -= this.raw[this.rawLo++]!.v;
        if (this.rawLo > 256) { this.raw.splice(0, this.rawLo); this.rawLo = 0; }
        const sv = this.sum / (this.raw.length - this.rawLo);
        this.smoothed.push({ t: s.t, v: sv });
        while (s.t - this.smoothed[0]!.t > this.o.windowUs) this.smoothed.shift();

        if (s.t - this.lastRefresh >= this.o.refreshUs && this.smoothed.length > 10) {
            const vals = this.smoothed.map((x) => x.v);
            this.centre = median(vals);
            this.scale = p90(vals.map((v) => Math.abs(v - this.centre)));
            this.lastRefresh = s.t;
        }
        const breath = this.scale > 0 ? Math.max(-2, Math.min(2, (this.o.gain * (sv - this.centre)) / this.scale)) : 0;
        const pb = this.prevBreath;
        const dt = pb ? (s.t - pb.t) / 1e6 : 0;
        const speed = pb && dt > 0 ? 0.7 * pb.speed + 0.3 * ((breath - pb.y) / dt) : 0;
        this.prevBreath = { t: s.t, y: breath, speed };
        if (this.disarmAt != null && s.t > this.disarmAt) { this.armed = false; this.stillSince = null; this.disarmAt = null; this.peak = breath; }
        if (!this.armed) this.peak = Math.max(this.peak, breath);
        if (speed < -this.o.downSpeed && this.peak - breath >= this.o.armDepth) { this.armed = true; this.peak = -Infinity; }
        else if (speed > this.o.upSpeed) { this.armed = false; this.peak = breath; }
        if (Math.abs(speed) < this.o.stillSpeed && this.armed) this.stillSince ??= s.t; else this.stillSince = null;
        const still = this.stillSince == null ? 0 : (s.t - this.stillSince) / 1e6;
        const target = (this.o.handMin + (this.o.handMax - this.o.handMin) * Math.exp(-still / this.o.settleS)) * this.swayFactor + this.extraSway;
        // Settling follows `target` directly; unsettling (after a shot or a breath in) eases in over ~0.5 s.
        const hand = target <= this.hand || !pb ? target : this.hand + (target - this.hand) * Math.min(1, dt / 0.5);
        this.hand = hand;
        const point: SightPoint = {
            t: s.t,
            y: Math.max(-2, Math.min(2, breath + hand * wanderYAt(s.t))),
            x: hand * wanderAt(s.t),
            speed,
            breath,
            ready: s.t - this.first >= this.o.warmUs && this.scale > 0,
        };
        this.hist.push(point);
        while (s.t - this.hist[0]!.t > this.o.historyUs) this.hist.shift();
        return point;
    }

    /** A shot at SDK time t used up the breath out: from the next sample after t, the hand stays unsettled until the next one. */
    disarmAfter(t: number): void {
        this.disarmAt = t;
    }

    get settling(): boolean {
        return this.armed;
    }

    get latest(): SightPoint | undefined {
        return this.hist[this.hist.length - 1];
    }

    /** The sight at SDK time t, interpolated; undefined if t is outside the kept history. */
    at(t: number): SightPoint | undefined {
        const h = this.hist;
        if (!h.length || t < h[0]!.t || t > h[h.length - 1]!.t) return undefined;
        let lo = 0, hi = h.length - 1;
        while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (h[mid]!.t <= t) lo = mid; else hi = mid; }
        const a = h[lo]!, b = h[hi]!;
        const f = b.t === a.t ? 0 : (t - a.t) / (b.t - a.t);
        return { t, y: a.y + (b.y - a.y) * f, x: a.x + (b.x - a.x) * f, speed: a.speed, breath: a.breath + (b.breath - a.breath) * f, ready: a.ready };
    }
}
