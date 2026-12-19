import { describe, expect, it } from 'vitest';
import { ClockSync, ShotJudge, SightModel, ringScore } from '../src/signal';

describe('rings', () => {
    it('scores 10 at centre, one ring per 0.1 sight units, 0 beyond 1', () => {
        expect(ringScore(0, 0)).toBe(10);
        expect(ringScore(0.05, 0)).toBe(10);
        expect(ringScore(0, 0.15)).toBe(9);
        expect(ringScore(0.6, 0.8)).toBe(0);
        expect(ringScore(0.3, 0.4)).toBe(5);
    });
});

describe('clock sync', () => {
    it('uses the fastest delivery as the offset and follows drift', () => {
        const c = new ClockSync(10e6);
        c.observe(1_000_050e3, 1_000_000e3);
        c.observe(1_001_030e3, 1_001_000e3);
        expect(c.offset).toBe(30e3);
        expect(c.toSdk(1_002_030e3)).toBe(1_002_000e3);
        c.observe(1_020_045e3, 1_020_000e3);   // the old observations fall out of the window
        expect(c.offset).toBe(45e3);
    });
});

describe('judging a shot at the moment of the click', () => {
    const feed = (sight: SightModel, judge: ShotJudge, from: number, to: number) => {
        for (let t = from; t <= to; t += 33e3) {
            const p = sight.push({ t, v: Math.sin(t / 1e6) });
            judge.advance(t, p);
        }
    };

    it('waits for the data covering the click, then uses that moment, not the latest', async () => {
        const sight = new SightModel({ warmUs: 0, handMax: 0, handMin: 0 });
        const judge = new ShotJudge((t) => sight.at(t));
        feed(sight, judge, 0, 20e6);
        const shot = judge.shoot(20.5e6);    // in the future relative to the data so far
        expect(judge.waiting).toBe(1);
        feed(sight, judge, 20.033e6, 21e6);
        const s = await shot;
        expect(s.late).toBe(false);
        expect(Math.abs(s.t - 20.5e6)).toBeLessThan(1);
        expect(s.y).toBeCloseTo(sight.at(20.5e6)!.y, 6);
    });

    it('falls back to the last point when data stops arriving', async () => {
        const sight = new SightModel({ warmUs: 0, handMax: 0, handMin: 0 });
        const judge = new ShotJudge((t) => sight.at(t), 1e6);
        feed(sight, judge, 0, 10e6);
        const shot = judge.shoot(10.5e6);
        judge.advance(11.6e6, sight.latest);  // time passes, no new samples cover 10.5 s
        const s = await shot;
        expect(s.late).toBe(true);
    });
});
