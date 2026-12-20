import { describe, expect, it } from 'vitest';
import { RangeEngine, type Arrow } from '../src/game/engine';
import { pulseShake } from '../src/signal';
import { loadFixture } from './fixtures';

describe('pulseShake', () => {
    it('is zero near resting and grows with the pulse, capped', () => {
        expect(pulseShake(75, 72)).toBe(0);
        expect(pulseShake(null, 72)).toBe(0);
        expect(pulseShake(90, 72)).toBeCloseTo(0.255, 2);
        expect(pulseShake(140, 72)).toBe(0.6);
    });
});

/**
 * Biathlon on Joel's real breathing (15 Dec) with a pulse that jumps to 115 after the
 * jumping jacks and comes back to 72 over about 45 s (the SDK pulse is stable 11-15 s
 * after sitting, per M0). The same well-timed player must score worse while the pulse is
 * high than once it has settled.
 */
describe('Biathlon on recorded breathing', async () => {
    const rec = loadFixture('breathing-2026-12-15');
    const probe = new RangeEngine();
    for (const a of rec.arrivals) probe.observeArrival(a.a, a.t);
    const n0 = probe.clock.toSdk(rec.marks.find((m) => m.trial === 'normal' && m.phase === 'action-start')!.t);

    async function round(shootFrom: number, shootTo: number) {
        const e = new RangeEngine({ mode: 'biathlon', arrows: 1000, warmupUs: 30e6 });
        for (const a of rec.arrivals) e.observeArrival(a.a, a.t);
        const start = n0 - 35e6;
        let back: number | null = null, lastPulse = -Infinity, since: number | null = null;
        const shots: Promise<Arrow>[] = [];
        for (const s of rec.chest) {
            if (s.t < start) continue;
            if (s.t - lastPulse >= 1e6) {
                lastPulse = s.t;
                const after = back == null ? -1 : (s.t - back) / 1e6;
                const v = after < 0 ? 72 : 72 + 43 * Math.exp(-after / 15);
                e.pulse({ t: s.t, v, stable: true });
            }
            e.chest(s);
            if (e.phase === 'exercise' && e.exerciseStart != null && s.t - e.exerciseStart > 2e6) { e.finishExercise(); back = s.t; }
            if (e.phase === 'aiming' && back != null && !e.inFlight) {
                const after = s.t - back;
                if (after >= shootFrom && after <= shootTo) {
                    if (!e.glowOn) since = null;
                    else { since ??= s.t; if (s.t - since >= 0.6e6) { since = null; const q = e.shootAt(s.t); if (q) shots.push(q); } }
                }
            }
            if (e.inFlight) await Promise.resolve();
            if (back != null && s.t - back > shootTo) break;
        }
        const a = await Promise.all(shots);
        return { mean: a.reduce((x, y) => x + y.score, 0) / a.length, n: a.length };
    }
    const hot = await round(0, 25e6);
    const calm = await round(60e6, 160e6);
    it('well-timed shots score worse while the pulse is high', () => {
        console.log(`biathlon: pulse high ${hot.mean.toFixed(2)} (${hot.n}), settled ${calm.mean.toFixed(2)} (${calm.n})`);
        expect(hot.n).toBeGreaterThanOrEqual(2);
        expect(calm.mean - hot.mean).toBeGreaterThanOrEqual(1.5);
    });
});
