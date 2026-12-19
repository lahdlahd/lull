import { describe, expect, it } from 'vitest';
import { runBreathing, pointAt } from './fixtures';
import { ringScore } from '../src/signal';

// Joel's 15 Dec breathing session: 20 paced breaths (in 4 s, out 4 s, stay still 3 s).
const { points, ins } = runBreathing();
const lin = (a: number, b: number, n: number) => Array.from({ length: n }, (_, i) => a + ((b - a) * i) / (n - 1));
const moments = (from: number, to: number) =>
    ins.flatMap((t0) => lin(t0 + from * 1e6, t0 + to * 1e6, 10)).map((t) => pointAt(points, t)).filter((p) => p && p.ready) as typeof points;
const meanScore = (ps: typeof points) => ps.reduce((a, p) => a + ringScore(p.x, p.y), 0) / ps.length;
const medianAbsY = (ps: typeof points) => { const s = ps.map((p) => Math.abs(p.y)).sort((a, b) => a - b); return s[s.length >> 1]!; };

describe('sight driven by the chest trace (real recording)', () => {
    const pause = moments(9.5, 11.5);   // late in the pause after breathing out (0.7 s reaction included)
    const any = moments(0, 11);
    const midIn = moments(0.7, 2.0);

    it('sits much nearer centre in the pause after breathing out', () => {
        expect(pause.length).toBeGreaterThanOrEqual(150);
        expect(medianAbsY(pause)).toBeLessThanOrEqual(0.5 * medianAbsY(any));
    });

    it('scores at least 2 points more per arrow in the pause than at random moments', () => {
        expect(meanScore(pause)).toBeGreaterThanOrEqual(meanScore(any) + 2);
        expect(pause.filter((p) => ringScore(p.x, p.y) === 0).length).toBeLessThanOrEqual(10);   // at most 5%: the hand needs a clear breath out to settle
    });

    it('shooting while breathing in is the worst choice', () => {
        expect(meanScore(midIn)).toBeLessThan(meanScore(any));
    });

    it('is ready within 10 s of the first sample', () => {
        const first = points[0]!.t, ready = points.find((p) => p.ready)!;
        expect((ready.t - first) / 1e6).toBeLessThan(10);
    });
});
