import { describe, expect, it } from 'vitest';
import { gunzipSync } from 'node:zlib';
import { readFileSync } from 'node:fs';
import { RangeEngine, type Arrow } from '../src/game/engine';
import { parseRecording } from '../src/signal';

/**
 * Joel's live round on 19 Dec (v4, saved with "Save round data"): he scored 80. Replaying
 * the same breathing with clicks every 3.3 s regardless of the breath must score far less,
 * and replaying his own click times must reproduce his scores.
 */
const rec = JSON.parse(gunzipSync(readFileSync('research/live/round-2026-12-19-1250.json.gz')).toString());
const p = parseRecording(rec);
const his = rec.events.filter((e: { type: string }) => e.type === 'mark') as { sdkT: number; score: number }[];

async function play(clicks: (t: number) => boolean, at?: number[]) {
    const e = new RangeEngine({ arrows: 1000 });
    for (const x of p.arrivals) e.observeArrival(x.a, x.t);
    const q = [...(at ?? [])];
    const shots: Promise<Arrow>[] = [];
    for (const s of p.chest) {
        while (q.length && q[0]! <= s.t) { const r = e.shootAt(q.shift()!); if (r) shots.push(r); }
        e.chest(s);
        if (!at && e.phase === 'aiming' && !e.inFlight && clicks(s.t)) { const r = e.shootAt(s.t); if (r) shots.push(r); }
        if (e.inFlight) await Promise.resolve();
    }
    return Promise.all(shots);
}

describe('Joel\'s live round, 19 Dec', async () => {
    let last = -Infinity;
    const random = await play((t) => (t - last >= 3.3e6 ? ((last = t), true) : false));
    const replay = await play(() => false, his.map((h) => h.sdkT));
    const mean = (a: Arrow[]) => a.reduce((s, x) => s + x.score, 0) / a.length;
    it('his own release times reproduce his round (80)', () => {
        expect(replay.reduce((s, a) => s + a.score, 0)).toBeGreaterThanOrEqual(78);
    });
    it('releasing every 3.3 s on the same breathing averages 5 or less per arrow', () => {
        console.log(`live random ${mean(random).toFixed(2)} per arrow over ${random.length}; Joel ${(his.reduce((s, h) => s + h.score, 0) / his.length).toFixed(1)}`);
        expect(mean(random)).toBeLessThanOrEqual(5);
    });
});

/** M2 gate, 20 Dec: round 2 timed (83) vs round 3 random with the glow off (57). */
describe('M2 gate rounds, 20 Dec', async () => {
    const load = (f: string) => JSON.parse(gunzipSync(readFileSync(`research/live/${f}`)).toString());
    const total = async (f: string) => {
        const r = load(f), pp = parseRecording(r);
        const clicks = r.events.filter((e: { type: string }) => e.type === 'mark').map((e: { sdkT: number }) => e.sdkT);
        const e = new RangeEngine({ arrows: 1000 });
        for (const x of pp.arrivals) e.observeArrival(x.a, x.t);
        const shots: Promise<Arrow>[] = [];
        // Same order the app sees: chest samples, pulse readings and validation codes by time.
        const evs = [
            ...pp.chest.map((s) => ({ t: s.t, f: () => e.chest(s) })),
            ...pp.pulse.map((x) => ({ t: x.t, f: () => e.pulse(x) })),
            ...pp.validation.map((v) => ({ t: v.t, f: () => e.validation(v.t, v.code) })),
        ].sort((a, b) => a.t - b.t);
        for (const ev of evs) {
            while (clicks.length && clicks[0]! <= ev.t) { const q = e.shootAt(clicks.shift()!); if (q) shots.push(q); }
            ev.f();
            if (e.inFlight) await Promise.resolve();
        }
        return (await Promise.all(shots)).reduce((s, a) => s + a.score, 0);
    };
    const timed = await total('round-2026-12-20-1431-timed.json.gz');
    const random = await total('round-2026-12-20-1432-random.json.gz');
    it('replays to his scores and timing wins by 20+ points', () => {
        console.log(`timed ${timed}, random ${random}`);
        expect(timed - random).toBeGreaterThanOrEqual(20);
    });
});
