// Development-only smoke test, active only when the main process loads the page with
// #selftest (STILL_SELFTEST=1). Drives the real UI: consent, key, camera check, then a
// full Range round played from Joel's recorded breathing (no camera, no key), shooting
// like a player would: mostly in the steady moment, twice mid breath-in.
import { bridge } from './bridge';
import { useDevReplay } from './sources';
import { ClockSync, parseRecording, type Recording } from '../signal';
import type { RangeEngine } from '../game/engine';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const shot = async (name: string) => { console.log(`[shot] ${name}`); await sleep(700); };
const q = (id: string) => document.querySelector<HTMLElement>(`[data-testid="${id}"]`);

async function waitFor(id: string, ms = 10000): Promise<HTMLElement | null> {
    const end = performance.now() + ms;
    while (performance.now() < end) { const el = q(id); if (el) return el; await sleep(100); }
    return null;
}

function typeInto(el: HTMLInputElement, value: string) {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
    setter.call(el, value);
    el.dispatchEvent(new Event('input', { bubbles: true }));
}

const press = () => window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', key: ' ' }));

export function installSelfTest() {
    (window as unknown as { __stillSelfTest: () => Promise<unknown> }).__stillSelfTest = async () => {
        const r: Record<string, unknown> = {};
        const rec = (await bridge().devReplay()) as Recording | null;
        if (rec) {
            // Start 22 s before the paced breathing so warm-up ends as it begins.
            const p = parseRecording(rec);
            const clock = new ClockSync(1e12);
            for (const a of p.arrivals) clock.observe(a.a, a.t);
            const firstIn = p.marks.find((m) => m.trial === 'paced' && m.phase === 'in');
            useDevReplay(rec, firstIn ? clock.toSdk(firstIn.t) - 22e6 : undefined);
        }

        r.consentShown = !!(await waitFor('consent-accept', 5000));
        await shot('1-welcome');
        q('consent-accept')?.click();

        const input = await waitFor('key-input', 5000) as HTMLInputElement | null;
        r.keyScreen = !!input;
        if (input) {
            typeInto(input, 'selftest-dummy-key-123');
            await sleep(100);
            q('key-save')?.click();
        }
        r.checkScreen = !!(await waitFor('camera-check', 8000));
        q('camera-check')?.click();
        await sleep(7500);
        await shot('2-camera-check');
        r.checkText = document.querySelector('.checklist li')?.textContent;
        const bow = q('string-bow') as HTMLButtonElement | null;
        r.bowEnabled = bow ? !bow.disabled : null;
        // The headless fake camera runs near 20 fps; go to the range even if the check refused.
        if (bow && !bow.disabled) bow.click();
        else (window as unknown as { __stillGoto: (s: string) => void }).__stillGoto('range');

        await waitFor('range-canvas', 5000);
        await sleep(9000);
        await shot('3-warmup');
        const engine = (window as unknown as { __stillEngine?: RangeEngine }).__stillEngine;
        if (!engine) return { ...r, error: 'no engine' };
        const t0 = performance.now();
        while (engine.phase === 'warmup' && performance.now() - t0 < 40000) await sleep(200);
        r.warmupSeconds = Math.round((performance.now() - t0) / 1000) + 9;
        r.restingPulse = engine.resting;

        let fired = 0, glowSince: number | null = null, upSince: number | null = null, shotSteady = false, shotHit = false;
        const deadline = performance.now() + 200000;
        while (engine.phase === 'aiming' && performance.now() < deadline) {
            await sleep(50);
            const p = engine.sight.latest;
            if (!p || engine.inFlight) continue;
            const offPause = fired === 2 || fired === 6;   // arrows 3 and 7: released mid breath-in
            if (offPause) {
                if (p.speed > 0.8) upSince ??= performance.now(); else upSince = null;
                if (upSince != null && performance.now() - upSince > 250) { press(); fired++; upSince = null; }
            } else {
                if (engine.glowOn) glowSince ??= performance.now(); else glowSince = null;
                if (glowSince != null && performance.now() - glowSince > 700) {
                    if (!shotSteady) { await shot('4-steady'); shotSteady = true; }
                    press(); fired++; glowSince = null;
                    if (!shotHit) { await sleep(1000); await shot('5-hit'); shotHit = true; }
                }
            }
        }
        r.fired = fired;
        await waitFor('round-total', 8000);
        await sleep(500);
        await shot('6-summary');
        const s = engine.summary();
        r.summary = { total: s.total, voided: s.voided, glowShots: s.glowShots, glowMean: s.glowMean, otherMean: s.otherMean, spread: +s.spread.toFixed(2),
            arrows: s.arrows.map((a) => `${a.n}:${a.score}${a.glow ? 'g' : ''}${a.late ? 'L' : ''}`).join(' ') };
        r.cameraPill = q('camera-pill')?.textContent;
        [...document.querySelectorAll('button')].find((b) => b.textContent === 'Save round data')?.click();
        await sleep(800);
        r.saved = document.querySelector('.summary .hint')?.textContent;
        return r;
    };
}
