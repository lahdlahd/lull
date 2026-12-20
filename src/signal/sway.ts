/**
 * Sway rules: how much the sight wanders, on top of the breath itself.
 *
 *  - Pulse: a pulse above your own resting value makes the hands shakier (Biathlon).
 *    Only stable readings are used; the factor is relative to YOUR resting pulse,
 *    because M0 could not validate absolute values against a reference.
 *  - Holding still too long: M0 showed a breath-hold cannot be seen in the trace once
 *    the chest is still, so it is a game rule on a timer: still for more than `graceS`
 *    seconds and the sway starts to grow, as it does for real archers.
 */
export interface SwayOptions {
    /** Extra sway per 10% of pulse above resting. */
    pulsePer10: number;
    pulseMax: number;
    /** |speed| below this (sight units / s) counts as still. */
    stillSpeed: number;
    graceS: number;
    growPerS: number;
    holdMax: number;
}

export const SWAY_DEFAULTS: SwayOptions = { pulsePer10: 0.35, pulseMax: 2.2, stillSpeed: 0.3, graceS: 4, growPerS: 2, holdMax: 8 };

export function pulseFactor(pulse: number | null, resting: number | null, o: SwayOptions = SWAY_DEFAULTS): number {
    if (pulse == null || resting == null || resting <= 0) return 1;
    const above = Math.max(0, (pulse - resting) / resting);
    return Math.min(o.pulseMax, 1 + o.pulsePer10 * (above / 0.1));
}

export class HoldRule {
    private stillSince: number | null = null;
    constructor(private readonly o: SwayOptions = SWAY_DEFAULTS) {}

    /** Feed each sight point; returns the hold factor (1 = no extra sway). */
    update(t: number, speed: number): number {
        if (Math.abs(speed) < this.o.stillSpeed) {
            if (this.stillSince == null) this.stillSince = t;
        } else this.stillSince = null;
        return this.factor(t);
    }

    stillSeconds(t: number): number {
        return this.stillSince == null ? 0 : (t - this.stillSince) / 1e6;
    }

    factor(t: number): number {
        const over = this.stillSeconds(t) - this.o.graceS;
        return over > 0 ? Math.min(this.o.holdMax, 1 + this.o.growPerS * over) : 1;
    }

    /** True when the player should be prompted to breathe. */
    shouldBreathe(t: number): boolean {
        return this.stillSeconds(t) > this.o.graceS;
    }
}

/** Resting pulse = median of stable readings (e.g. from the warm-up); null if too few. */
export function restingPulse(readings: { v: number; stable: boolean }[], minReadings = 5): number | null {
    const xs = readings.filter((r) => r.stable && r.v >= 30 && r.v <= 220).map((r) => r.v).sort((a, b) => a - b);
    if (xs.length < minReadings) return null;
    const m = xs.length >> 1;
    return xs.length % 2 ? xs[m]! : (xs[m - 1]! + xs[m]!) / 2;
}

/**
 * Biathlon: extra hand shake (sight units, added to the hand drift) while the pulse is
 * well above the player's own resting value. Nothing below +8 %, then 0.15 per +10 %,
 * capped at 0.6 (about +48 %). Only stable SDK readings reach this.
 */
export function pulseShake(pulse: number | null, resting: number | null): number {
    if (pulse == null || resting == null || resting <= 0) return 0;
    return Math.max(0, Math.min(0.6, (pulse / resting - 1.08) * 1.5));
}
