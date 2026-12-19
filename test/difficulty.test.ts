import { describe, expect, it } from 'vitest';
import { RangeEngine, type Arrow } from '../src/game/engine';
import { loadFixture } from './fixtures';

/**
 * Difficulty, measured by shooting through the real engine on Joel's 15 Dec recording
 * (5 min of natural breathing + 20 paced breaths). Live play on 17 Dec scored 98, then
 * 95 with random releases, so random timing must be clearly punished. Fixed timings
 * ignore whether a breath out happened; the 'skilled' player waits for the glow.
 */
const rec = loadFixture('breathing-2026-12-15');
const probe = new RangeEngine();
for (const a of rec.arrivals) probe.observeArrival(a.a, a.t);
const mark = (trial: string, phase: string) => rec.marks.filter((m) => m.trial === trial && m.phase === phase).map((m) => probe.clock.toSdk(m.t));
const [n0] = mark('normal', 'action-start'), [n1] = mark('normal', 'action-end');
const [p0] = mark('paced', 'trial-start'), [p1] = mark('paced', 'paced-end');

type Player = (e: RangeEngine, t: number) => boolean;

/** Plays [a, b] of the recording, letting `player` decide on every sample whether to release. */
async function play(a: number, b: number, player: Player, aheadUs = 0): Promise<Arrow[]> {
    const e = new RangeEngine({ arrows: 1000, warmupUs: 1e6 });
    for (const x of rec.arrivals) e.observeArrival(x.a, x.t);
    const shots: Promise<Arrow>[] = [];
    for (const s of rec.chest) {
        if (s.t > b) break;
        e.chest(s);
        if (s.t >= a && e.phase === 'aiming' && !e.inFlight && player(e, s.t)) {
            const p = e.shootAt(s.t + aheadUs);
            if (p) shots.push(p);
        }
        if (e.inFlight) await Promise.resolve();
    }
    return Promise.all(shots);
}

/** Releases every `gap` seconds whatever the breath is doing (a player ignoring it). */
const random = (gap = 5.3e6): Player => { let last = -Infinity; return (_e, t) => (t - last >= gap ? ((last = t), true) : false); };
/** Waits for the glow and releases 0.6 s after it lights. */
const skilled = (): Player => { let since: number | null = null; return (e, t) => {
    if (!e.glowOn) { since = null; return false; }
    since ??= t;
    if (t - since >= 0.6e6) { since = null; return true; }
    return false;
}; };

const mean = (xs: Arrow[]) => xs.reduce((s, a) => s + a.score, 0) / xs.length;

describe('difficulty on Joel\'s 15 Dec breathing (shooting through the engine)', async () => {
    const r = {
        normalRandom: await play(n0!, n1!, random()),
        normalSkilled: await play(n0!, n1!, skilled()),
        pacedRandom: await play(p0!, p1!, random()),
        pacedSkilled: await play(p0!, p1!, skilled()),
        // In the app a key press lands a few ms ahead of the newest sample.
        normalSkilledAhead: await play(n0!, n1!, skilled(), 25e3),
    };
    it('prints the numbers', () => {
        console.log(JSON.stringify(Object.fromEntries(Object.entries(r).map(([k, v]) => [k, `${mean(v).toFixed(2)} (${v.length})`]))));
    });
    it('natural breathing: random releases average 5 or less per arrow', () => expect(mean(r.normalRandom)).toBeLessThanOrEqual(5));
    it('natural breathing: releasing on the settle averages 8 or more', () => expect(mean(r.normalSkilled)).toBeGreaterThanOrEqual(8));
    it('a release a few ms ahead of the data scores like one on the sample', () => expect(Math.abs(mean(r.normalSkilledAhead) - mean(r.normalSkilled))).toBeLessThanOrEqual(0.5));
    it('paced breathing: settle beats random by 3+ points per arrow', () => expect(mean(r.pacedSkilled) - mean(r.pacedRandom)).toBeGreaterThanOrEqual(3));
});
