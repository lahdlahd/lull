import type { SightPoint } from './types';

/**
 * The coach glow: lights up in the steady moment after you breathe out.
 * Settled = the breath part of the sight is near centre and barely moving for `minStillUs`, and the most
 * recent clear stroke was downward (breathing out). After an upward stroke (breathing
 * in) the glow stays off even if the sight happens to pass through the centre.
 * Scoring never depends on this; it is only a hint for beginners.
 */
export interface PauseOptions {
    nearCentre: number;
    stillSpeed: number;
    strokeSpeed: number;
    /** An upward stroke must be faster: the trace glides back up after breathing out. */
    upStrokeSpeed: number;
    minStillUs: number;
    exitNear: number;
}

// Retuned 17 Dec with the settling hand and breath gain 1.4 (on Joel's 15 Dec recording):
// lights in 14+/20 paced holds; releasing 0.6 s after it lights averages 8.0 per arrow
// in natural breathing vs 5.1 at random moments.
export const PAUSE_DEFAULTS: PauseOptions = { nearCentre: 0.5, stillSpeed: 0.4, strokeSpeed: 0.6, upStrokeSpeed: 1.4, minStillUs: 800e3, exitNear: 0.8 };

export class CoachPause {
    private lastDir: -1 | 0 | 1 = 0;
    private since: number | null = null;
    private on = false;

    constructor(private readonly o: PauseOptions = PAUSE_DEFAULTS) {}

    update(p: SightPoint): boolean {
        if (this.resetAt != null && p.t > this.resetAt) { this.lastDir = 0; this.since = null; this.on = false; this.resetAt = null; }
        if (!p.ready) return (this.on = false);
        if (p.speed < -this.o.strokeSpeed) this.lastDir = -1;
        else if (p.speed > this.o.upStrokeSpeed) this.lastDir = 1;

        if (this.on) {
            if (Math.abs(p.breath) > this.o.exitNear || this.lastDir === 1) { this.on = false; this.since = null; }
            return this.on;
        }
        const calm = Math.abs(p.breath) < this.o.nearCentre && Math.abs(p.speed) < this.o.stillSpeed;
        if (calm && this.lastDir === -1) {
            if (this.since == null) this.since = p.t;
            if (p.t - this.since >= this.o.minStillUs) this.on = true;
        } else this.since = null;
        return this.on;
    }

    private resetAt: number | null = null;

    /** After a shot at SDK time t: off from the next sample until the next breath out. */
    resetAfter(t: number): void {
        this.resetAt = t;
    }

    get active(): boolean {
        return this.on;
    }
}
