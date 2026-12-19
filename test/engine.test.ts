import { describe, expect, it } from 'vitest';
import { RangeEngine, scoreWord, type Arrow } from '../src/game/engine';
import { loadFixture } from './fixtures';

type Parsed = ReturnType<typeof loadFixture>;

/** Plays a recording through the engine in time order, clicking at the given SDK times. */
async function play(rec: Parsed, clicks: number[], opts = {}) {
    const e = new RangeEngine(opts);
    for (const a of rec.arrivals) e.observeArrival(a.a, a.t);
    const events = [
        ...rec.chest.map((s) => ({ t: s.t, k: 0 as const, s })),
        ...rec.validation.map((v) => ({ t: v.t, k: 1 as const, v })),
        ...rec.pulse.map((p) => ({ t: p.t, k: 2 as const, p })),
    ].sort((a, b) => a.t - b.t);
    const queue = [...clicks].sort((a, b) => a - b);
    const shots: Promise<Arrow>[] = [];
    let refused = 0;
    for (const ev of events) {
        while (queue.length && queue[0]! <= ev.t) {
            const s = e.shootAt(queue.shift()!);
            if (s) shots.push(s); else refused++;
        }
        if (ev.k === 0) e.chest(ev.s);
        else if (ev.k === 1) e.validation(ev.v.t, ev.v.code);
        else e.pulse(ev.p);
        if (e.inFlight) await Promise.resolve();
    }
    return { e, arrows: await Promise.all(shots), refused };
}

const rec = loadFixture('breathing-2026-12-15');
// Paced cue times on the SDK clock (cues were stamped with the wall clock).
const e0 = new RangeEngine();
for (const a of rec.arrivals) e0.observeArrival(a.a, a.t);
const cue = (phase: string) => rec.marks.filter((m) => m.trial === 'paced' && m.phase === phase).map((m) => e0.clock.toSdk(m.t));
const holds = cue('hold'), ins = cue('in');

describe('RangeEngine on Joel\'s 15 Dec breathing', () => {
    it('warms up, then scores 10 shots and ends the round', async () => {
        const clicks = holds.slice(2, 12).map((t) => t + 2.2e6);
        const { e, arrows } = await play(rec, clicks);
        expect(arrows).toHaveLength(10);
        expect(e.phase).toBe('done');
        expect(e.summary().max).toBe(100);
        expect(arrows.every((a) => !a.late)).toBe(true);
    });

    it('shots in the pause after breathing out beat shots mid breath-in', async () => {
        const pause = await play(rec, holds.slice(2, 12).map((t) => t + 2.2e6));
        const breathIn = await play(rec, ins.slice(3, 13).map((t) => t + 2.0e6));
        const p = pause.e.summary(), b = breathIn.e.summary();
        console.log(`pause round ${p.total}/100 spread ${p.spread.toFixed(2)} glow ${p.glowShots}/10; breath-in round ${b.total}/100 spread ${b.spread.toFixed(2)}`);
        expect(p.total).toBeGreaterThanOrEqual(b.total + 30);
        expect(p.total).toBeGreaterThanOrEqual(50);
        expect(p.glowShots).toBeGreaterThanOrEqual(5);
    });

    it('refuses shots during warm-up and while an arrow is in flight', async () => {
        const first = rec.chest[0]!.t;
        const { refused, arrows } = await play(rec, [first + 3e6, holds[3]! + 2e6, holds[3]! + 2.0001e6]);
        expect(refused).toBe(2);
        expect(arrows).toHaveLength(1);
    });

    it('voids a shot when the SDK cannot see the chest, and hands the arrow back', async () => {
        const e = new RangeEngine({ warmupUs: 1e6 });
        let t = 0;
        for (; t < 12e6; t += 33e3) { e.chest({ t, v: Math.sin(t / 1e6) }); e.validation(t, 0); }
        for (let k = 0; k < 60; k++, t += 33e3) { e.chest({ t, v: 0 }); e.validation(t, 7); }
        expect(e.framingProblem()).toMatch(/Chest not visible/);
        const shot = e.shootAt(t - 100e3)!;
        e.chest({ t, v: 0 });
        const a = await shot;
        expect(a.void).toBe(true);
        expect(a.score).toBe(0);
        expect(e.arrowsLeft).toBe(10);
        expect(scoreWord(a.score, a.void)).toBe('Void');
    });
});
