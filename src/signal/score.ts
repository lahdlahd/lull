import type { Shot, SightPoint } from './types';

/**
 * Target: 10 rings, each 0.1 sight units wide (1 unit = a typical full breath sway).
 * A shot further than 1 unit from centre misses (0).
 */
export const RING_WIDTH = 0.1;

export function ringScore(x: number, y: number): number {
    const r = Math.hypot(x, y);
    return r >= 10 * RING_WIDTH ? 0 : 10 - Math.floor(r / RING_WIDTH);
}

/**
 * Judges each shot against the sight at the exact moment of the click, not at whatever
 * data happens to be on hand: readings arrive 30-60 ms late and sometimes in bursts.
 * Clicks wait until data covering their moment arrives (the arrow's flight hides this),
 * or until `maxWaitUs` of SDK time has passed, then use the last known point.
 */
export class ShotJudge {
    private pending: { t: number; resolve: (s: Shot) => void; waitUntil: number }[] = [];

    constructor(private readonly sightAt: (t: number) => SightPoint | undefined, private readonly maxWaitUs = 1e6) {}

    /** Register a click at SDK time t. */
    shoot(t: number): Promise<Shot> {
        return new Promise((resolve) => this.pending.push({ t, resolve, waitUntil: t + this.maxWaitUs }));
    }

    /**
     * Call after every new sight point (and from a timer while data is missing).
     * `nowT` = current SDK-clock time; `latest` = newest sight point received.
     */
    advance(nowT: number, latest?: SightPoint): void {
        const still: typeof this.pending = [];
        for (const p of this.pending) {
            if (latest && latest.t >= p.t) {
                const at = this.sightAt(p.t) ?? latest;
                p.resolve({ t: p.t, x: at.x, y: at.y, score: ringScore(at.x, at.y), late: false });
                continue;
            }
            if (nowT >= p.waitUntil && latest) {
                p.resolve({ t: p.t, x: latest.x, y: latest.y, score: ringScore(latest.x, latest.y), late: true });
                continue;
            }
            still.push(p);
        }
        this.pending = still;
    }

    get waiting(): number {
        return this.pending.length;
    }
}
