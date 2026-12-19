import { describe, expect, it } from 'vitest';
import { runBreathing } from './fixtures';

const { points, ins } = runBreathing();
const share = (a: number, b: number) => ins.map((t0) => {
    const w = points.filter((p) => p.t >= t0 + a * 1e6 && p.t < t0 + b * 1e6);
    return w.filter((p) => p.glow).length / Math.max(1, w.length);
});

describe('coach glow (real recording)', () => {
    // Since 17 Dec the glow waits for the hand to settle (0.8 s still), so it lights late
    // in a 3 s pause: at least the last half-second of it in 14 of 20 breaths.
    it('lights in the pause after breathing out in at least 14 of 20 breaths', () => {
        expect(share(8.7, 11.7).filter((c) => c >= 0.17).length).toBeGreaterThanOrEqual(14);
    });
    it('stays mostly off at the top of a breath', () => {
        const top = share(2.2, 4.7);
        expect(top.reduce((a, b) => a + b, 0) / top.length).toBeLessThanOrEqual(0.1);
    });
});
