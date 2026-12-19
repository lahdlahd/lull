import { it } from 'vitest';
import { writeFileSync } from 'node:fs';
import { runBreathing } from './fixtures';
import { ringScore } from '../src/signal';

it.runIf(process.env.STILL_DUMP)('dump replay for the review video', () => {
    const { points, ins, rec, toSdk } = runBreathing();
    const t0 = ins[4]! - 1e6, t1 = t0 + 66e6;     // cycles 4-9, after the session has warmed up
    const pts = points.filter((p) => p.t >= t0 && p.t <= t1).map((p) => ({ t: (p.t - t0) / 1e6, x: +p.x.toFixed(4), y: +p.y.toFixed(4), g: p.glow ? 1 : 0 }));
    const raw = rec.chest.filter((s) => s.t >= t0 && s.t <= t1).map((s) => ({ t: (s.t - t0) / 1e6, v: s.v }));
    const cues = rec.marks.filter((m) => m.trial === 'paced' && ['in', 'out', 'hold'].includes(String(m.phase))).map((m) => ({ t: (toSdk(m.t) - t0) / 1e6, phase: m.phase, d: m.durationS }))
        .filter((c) => c.t > -12 && c.t < 70);
    writeFileSync(process.env.STILL_DUMP!, JSON.stringify({ pts, raw, cues, scores: pts.map((p) => ringScore(p.x, p.y)) }));
});
