// Development-only smoke test, active only when the main process loads the page with
// #selftest (STILL_SELFTEST=1). Drives the real UI with recorded breathing:
//  1. Replay mode from the welcome screen (no consent, camera or key), coach view on,
//     shooting like a player: mostly in the steady moment, twice mid breath-in.
//  2. Consent, key and camera check screens.
//  3. A Biathlon round on the recording: exercise phase, back in the chair, 5 arrows.
import type { RangeEngine } from '../game/engine';
import type { Mode } from '../game/engine';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const shot = async (name: string) => { console.log(`[shot] ${name}`); await sleep(700); };
const q = (id: string) => document.querySelector<HTMLElement>(`[data-testid="${id}"]`);
type W = { __stillEngine?: RangeEngine; __stillGoto: (s: string) => void; __stillStart: (m: Mode, replay: boolean) => Promise<void> };
const w = () => window as unknown as W;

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

const key = (k: string, code = '') => window.dispatchEvent(new KeyboardEvent('keydown', { key: k, code }));
const press = () => key(' ', 'Space');

/** Plays the current round to the end; returns a short summary. */
async function playRound(prefix: string, offPause: number[]) {
    await waitFor('range-canvas', 5000);
    await sleep(300);
    let engine = w().__stillEngine;
    const t0 = performance.now();
    while ((!engine || engine.phase === 'warmup') && performance.now() - t0 < 45000) { await sleep(200); engine = w().__stillEngine; }
    if (!engine) return { error: 'no engine' };
    if (engine.phase === 'exercise') { await shot(`${prefix}-exercise`); await sleep(1500); press(); await sleep(300); }
    let fired = 0, glowSince: number | null = null, upSince: number | null = null, shotSteady = false;
    const deadline = performance.now() + 200000;
    while (engine.phase === 'aiming' && performance.now() < deadline) {
        await sleep(50);
        const p = engine.sight.latest;
        if (!p || engine.inFlight) continue;
        if (offPause.includes(fired)) {
            if (p.speed > 0.8) upSince ??= performance.now(); else upSince = null;
            if (upSince != null && performance.now() - upSince > 250) { press(); fired++; upSince = null; }
        } else {
            if (engine.glowOn) glowSince ??= performance.now(); else glowSince = null;
            if (glowSince != null && performance.now() - glowSince > 700) {
                if (!shotSteady) { await shot(`${prefix}-steady`); shotSteady = true; }
                press(); fired++; glowSince = null;
            }
        }
    }
    await waitFor('round-total', 8000);
    await sleep(600);
    await shot(`${prefix}-summary`);
    const s = engine.summary();
    return { mode: engine.o.mode, total: s.total, max: s.max, glowMean: s.glowMean, otherMean: s.otherMean,
        arrows: s.arrows.map((a) => `${a.n}:${a.score}${a.glow ? 'g' : ''}${a.late ? 'L' : ''}`).join(' ') };
}

export function installSelfTest() {
    (window as unknown as { __stillSelfTest: () => Promise<unknown> }).__stillSelfTest = async () => {
        const r: Record<string, unknown> = {};
        r.welcome = !!(await waitFor('welcome-replay', 5000));
        await shot('1-welcome');
        // 1. Replay from the welcome screen, coach view on.
        q('welcome-replay')?.click();
        await waitFor('range-canvas', 8000);
        key('c');
        await sleep(12000);
        await shot('2-replay-warmup');
        r.replay = await playRound('3-replay', [2, 6]);
        r.cameraAfterReplay = q('camera-pill')?.textContent;
        // 2. Consent, key, camera check.
        w().__stillGoto('welcome');
        await sleep(400);
        q('consent-accept')?.click();
        const input = await waitFor('key-input', 5000) as HTMLInputElement | null;
        if (input) { typeInto(input, 'selftest-dummy-key-123'); await sleep(100); q('key-save')?.click(); }
        r.checkScreen = !!(await waitFor('camera-check', 8000));
        q('camera-check')?.click();
        await sleep(7500);
        await shot('4-camera-check');
        // 3. Biathlon on the recording.
        await w().__stillStart('biathlon', true);
        r.biathlon = await playRound('5-biathlon', []);
        return r;
    };
}
