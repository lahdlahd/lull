import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { join } from 'node:path';
import { ClockSync, CoachPause, HoldRule, SightModel, parseRecording, type SightPoint } from '../src/signal';

export function loadFixture(name: string) {
    const buf = readFileSync(join(__dirname, '..', 'research', 'fixtures', `${name}.json.gz`));
    return parseRecording(JSON.parse(gunzipSync(buf).toString('utf8')));
}

/** Runs a recording through the signal core and returns every sight point and glow state. */
export function runBreathing(name = 'breathing-2026-12-15') {
    const rec = loadFixture(name);
    const clock = new ClockSync();
    for (const a of rec.arrivals) clock.observe(a.a, a.t);
    const sight = new SightModel();
    const pause = new CoachPause();
    const hold = new HoldRule();
    const points: (SightPoint & { glow: boolean; holdFactor: number })[] = [];
    for (const s of rec.chest) {
        const p = sight.push(s);
        const holdFactor = hold.update(p.t, p.speed);
        sight.swayFactor = holdFactor;
        points.push({ ...p, glow: pause.update(p), holdFactor });
    }
    const toSdk = (wall: number) => clock.toSdk(wall);
    const ins = rec.marks.filter((m) => m.trial === 'paced' && m.phase === 'in').map((m) => toSdk(m.t));
    return { rec, sight, points, ins, toSdk };
}

/** Value lookup by time in a sorted list of points. */
export function pointAt<T extends { t: number }>(points: T[], t: number): T | undefined {
    let lo = 0, hi = points.length - 1;
    if (hi < 0 || t < points[0]!.t || t > points[hi]!.t) return undefined;
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (points[mid]!.t <= t) lo = mid; else hi = mid; }
    return points[lo];
}
