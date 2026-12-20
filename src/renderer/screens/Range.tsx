import { useEffect, useRef, useState } from 'react';
import { BAD_CODES, RangeEngine, scoreWord, type Arrow, type Mode } from '../../game/engine';
import type { Recording } from '../../signal';
import { bridge } from '../bridge';
import { roundSource } from '../sources';
import { describeSdkError } from '../sdkErrors';
import type { SignalSource } from '../sensing/source';
import { drawBreathMeter, drawCoach, drawRange, type Flight } from '../range/draw';
import { thunk, twang } from '../range/sound';

interface Props {
    mode: Mode;
    /** A recorded session to play instead of the camera (replay mode). */
    replay: Recording | null;
    coachGlow: boolean;
    coachView: boolean;
    onToggleCoach: () => void;
    reducedMotion: boolean;
    fastExposure: boolean;
    onToggleGlow: () => void;
    onDone: (e: RangeEngine) => void;
    onBack: () => void;
}

interface Hud {
    phase: RangeEngine['phase'];
    warmup: number;
    left: number;
    total: number;
    message: string;
    sub: string;
    tone: 'plain' | 'good' | 'warn';
    live: string;
    cue: string;
    pulse: string;
}

const LAND_MS = 500;

export function Range({ mode, replay, coachGlow, coachView, onToggleCoach, reducedMotion, fastExposure, onToggleGlow, onDone, onBack }: Props) {
    const arrowsTotal = mode === 'biathlon' ? 5 : 10;
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const engineRef = useRef<RangeEngine>(new RangeEngine(mode === 'biathlon' ? { mode, arrows: 5, warmupUs: 30e6 } : {}));
    const cueRef = useRef<{ phase: string; until: number } | null>(null);
    const coachRef = useRef(coachView);
    const sourceRef = useRef<SignalSource | null>(null);
    const flightRef = useRef<Flight | null>(null);
    const landedRef = useRef<Arrow[]>([]);
    const resultRef = useRef<{ text: string; sub: string; until: number; tone: Hud['tone'] } | null>(null);
    const lastValRef = useRef<number>(0);
    const glowRef = useRef(coachGlow);
    const motionRef = useRef(reducedMotion);
    const [error, setError] = useState<string | null>(null);
    const [stopped, setStopped] = useState(false);
    const [hud, setHud] = useState<Hud>({ phase: 'warmup', warmup: 0, left: arrowsTotal, total: 0, message: replay ? 'Loading the recording…' : 'Starting the camera…', sub: '', tone: 'plain', live: '', cue: '', pulse: '' });

    glowRef.current = coachGlow;
    motionRef.current = reducedMotion;
    coachRef.current = coachView;

    // Start the signal source and wire it into the engine.
    useEffect(() => {
        const engine = engineRef.current;
        const source = roundSource(replay);
        sourceRef.current = source;
        let finished = false;
        const offs = [
            source.on('chest', (t, v) => { engine.chest({ t, v }); }),
            source.on('pulse', (t, v, stable) => engine.pulse({ t, v, stable })),
            source.on('validation', (t, code) => { engine.validation(t, code); lastValRef.current = code; }),
            source.on('arrival', (a, t) => engine.observeArrival(a, t)),
            source.on('error', (e) => setError(describeSdkError(e))),
            source.on('phase', (p) => { if (p === 'off' && !finished) setStopped(true); }),
            source.on('cue', (phase, d) => { cueRef.current = { phase, until: performance.now() + d * 1000 }; }),
        ];
        (async () => {
            try {
                if (!source.isReplay) {
                    const key = await bridge().key.load();
                    if (!key) { setError('No API key is saved. Add one in Settings.'); return; }
                    (source as unknown as { fastExposure: boolean }).fastExposure = fastExposure;
                    await source.start(key);
                } else await source.start(null);
            } catch { /* error event already shown */ }
        })();
        if (location.hash === '#selftest') (window as unknown as { __stillEngine: RangeEngine }).__stillEngine = engine;
        return () => {
            finished = true;
            offs.forEach((off) => off());
            void source.stop();
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    function shoot() {
        const engine = engineRef.current;
        const now = performance.now();
        if (engine.phase === 'warmup') {
            resultRef.current = { text: 'Not yet', sub: 'The bow is still being strung.', until: now + 1200, tone: 'plain' };
            return;
        }
        if (engine.phase === 'exercise') { engine.finishExercise(); return; }
        const from = engine.display(Date.now() * 1000) ?? { x: 0, y: 0 };
        const p = engine.shootWall(Date.now() * 1000);
        if (!p) return;
        twang();
        const flight: Flight = { start: now, from: { x: from.x, y: from.y } };
        flightRef.current = flight;
        void p.then((a) => { flight.arrow = a; });
    }

    // Keyboard: Space or Enter shoots, G toggles the coach glow.
    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            if (e.repeat) return;
            if (e.code === 'Space' || e.key === 'Enter') { e.preventDefault(); shoot(); }
            else if (e.key === 'g' || e.key === 'G') onToggleGlow();
            else if (e.key === 'c' || e.key === 'C') onToggleCoach();
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [onToggleGlow, onToggleCoach]);

    // Draw loop.
    useEffect(() => {
        let raf = 0, lastHud = 0, doneAt: number | null = null;
        const frame = () => {
            raf = requestAnimationFrame(frame);
            const c = canvasRef.current;
            if (!c) return;
            const engine = engineRef.current;
            const dpr = window.devicePixelRatio || 1;
            const w = c.clientWidth, h = c.clientHeight;
            if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); }
            const g = c.getContext('2d')!;
            g.setTransform(dpr, 0, 0, dpr, 0, 0);
            const now = performance.now(), wall = Date.now() * 1000;
            engine.tick(wall);
            const sight = engine.display(wall);
            const glow = engine.glowOn;

            // Land the arrow in flight.
            const f = flightRef.current;
            if (f && f.arrow && now - f.start >= (motionRef.current ? 120 : LAND_MS)) {
                const a = f.arrow;
                flightRef.current = null;
                if (a.void) {
                    resultRef.current = { text: 'Void', sub: `${a.reason ?? ''} The arrow comes back to you.`, until: now + 2600, tone: 'warn' };
                } else {
                    landedRef.current = [...landedRef.current, a];
                    thunk(a.score);
                    resultRef.current = {
                        text: scoreWord(a.score), sub: `${a.score} point${a.score === 1 ? '' : 's'}${a.glow ? ' · released in the steady moment' : ''}`,
                        until: now + 1800, tone: a.score >= 8 ? 'good' : 'plain',
                    };
                }
            }

            drawRange(g, {
                w, h, now, phase: engine.phase, warmup: engine.warmupProgress(), sight, glow, coachGlow: glowRef.current,
                landed: landedRef.current, flight: flightRef.current, reducedMotion: motionRef.current,
                breathe: engine.phase === 'aiming' && engine.hold.shouldBreathe(engine.sight.latest?.t ?? 0),
            });
            drawBreathMeter(g, w - 40, h * 0.2, h * 0.5, sight?.y, glow && glowRef.current && engine.phase === 'aiming');
            if (coachRef.current && engine.sight.latest) {
                const latestT = engine.sight.latest.t;
                const cw = Math.min(620, w * 0.5);
                drawCoach(g, w / 2 - cw / 2, h - 178, cw, 160, {
                    now: latestT, recent: engine.recent, shots: engine.arrows, pulse: engine.pulseNow, resting: engine.resting,
                    holdS: engine.hold.stillSeconds(latestT), graceS: 4, armed: engine.sight.settling, settled: engine.glowOn,
                    shake: engine.shake, biathlon: mode === 'biathlon',
                });
            }

            if (engine.phase === 'done' && !flightRef.current && doneAt == null) doneAt = now;
            if (doneAt != null && now - doneAt > 1600) { cancelAnimationFrame(raf); onDone(engine); return; }

            if (now - lastHud > 100) { lastHud = now; setHud(hudFor(engine, now)); }
        };
        const hudFor = (engine: RangeEngine, now: number): Hud => {
            const total = engine.scoring.reduce((s, a) => s + a.score, 0);
            const cue = cueRef.current && now < cueRef.current.until ? cueRef.current.phase : '';
            const pulse = engine.pulseNow != null
                ? `Pulse ${Math.round(engine.pulseNow)}${engine.resting != null ? ` · resting ${Math.round(engine.resting)}` : ''}${mode === 'biathlon' && engine.shake > 0 ? ' · shaking' : ''}`
                : '';
            const base = { phase: engine.phase, warmup: engine.warmupProgress(), left: engine.arrowsLeft, total, live: '', cue, pulse };
            const r = resultRef.current;
            if (r && now < r.until) return { ...base, message: r.text, sub: r.sub, tone: r.tone, live: `${r.text}. ${r.sub}` };
            const latestT = engine.sight.latest?.t ?? 0;
            if (engine.phase === 'exercise') {
                return { ...base, message: 'Biathlon: 20 jumping jacks', sub: 'Stand up and step back: the camera losing you now is fine. Do 20 jumping jacks (or march on the spot), sit back down in the same spot, then press Space. Skip them if you cannot exercise safely.', tone: 'plain' };
            }
            const framing = engine.framingProblem();
            if (framing) return { ...base, message: 'Paused', sub: framing, tone: 'warn' };
            if (engine.phase === 'warmup') {
                const hint = BAD_CODES[lastValRef.current]
                    ?? (!engine.sight.latest ? 'Waiting for the first readings. Sit back so your upper chest is in the picture.' : 'Breathe normally and sit still while Still learns your breathing.');
                return { ...base, message: 'Stringing the bow', sub: hint, tone: 'plain' };
            }
            if (engine.phase === 'done') return { ...base, message: `${total} / ${engine.o.arrows * 10}`, sub: 'Round complete', tone: 'good' };
            if (engine.hold.shouldBreathe(latestT)) return { ...base, message: 'Breathe', sub: 'Held still too long: your aim starts to shake. Take a breath.', tone: 'warn' };
            if (glowRef.current && engine.glowOn) return { ...base, message: 'Steady', sub: 'Release now', tone: 'good' };
            if (mode === 'biathlon' && engine.shake === 0 && engine.arrows.length === 0) return { ...base, message: '', sub: 'Your new pulse reading takes about 15 seconds to arrive. The shaking starts when it does.', tone: 'plain' };
            if (mode === 'biathlon' && engine.shake > 0) return { ...base, message: '', sub: 'Your pulse is up, so the bow shakes. Breathe slowly and wait, or shoot now.', tone: 'plain' };
            return { ...base, message: '', sub: 'Breathe out, let the sight settle, then Space or click', tone: 'plain' };
        };
        raf = requestAnimationFrame(frame);
        return () => cancelAnimationFrame(raf);
    }, [onDone]);

    const live = sourceRef.current && !sourceRef.current.isReplay;

    return (
        <div className="range">
            <canvas ref={canvasRef} className="range-canvas" data-testid="range-canvas" onMouseDown={(e) => { if (e.button === 0) shoot(); }}
                aria-label="Archery range. Press Space or click to shoot." role="img" />
            <div className="hud-left">
                <div className="hud-label">Arrows</div>
                <div className="quiver" aria-label={`${hud.left} arrows left`}>
                    {Array.from({ length: arrowsTotal }, (_, i) => <span key={i} className={i < hud.left ? 'full' : ''} />)}
                </div>
                {mode === 'biathlon' && <div className="hud-mode">Biathlon</div>}
                {hud.pulse && <div className="hud-pulse">{hud.pulse}</div>}
            </div>
            <div className="hud-right">
                <div className="hud-label">Score</div>
                <div className="hud-score" data-testid="score">{hud.total}</div>
            </div>
            <div className={`hud-message ${hud.tone}`} data-testid="hud-message">
                {hud.message && <div className="big">{hud.message}</div>}
                <div className="sub">{hud.sub}</div>
                {hud.phase === 'warmup' && (
                    <div className="progress narrow" aria-label="Stringing the bow"><div style={{ width: `${Math.round(hud.warmup * 100)}%` }} /></div>
                )}
            </div>
            <div className="sr-only" aria-live="polite">{hud.live}</div>
            <div className="hud-bottom">
                <button className="chip" onClick={onToggleCoach} aria-pressed={coachView} title="C">Coach view: {coachView ? 'on' : 'off'}</button>
                <button className="chip" onClick={onToggleGlow} aria-pressed={coachGlow} title="G">Coach glow: {coachGlow ? 'on' : 'off'}</button>
            </div>
            {live && (
                <video className="mini-preview" muted playsInline aria-label="Camera preview"
                    ref={(v) => { const st = sourceRef.current?.mediaStream ?? null; if (v && st && v.srcObject !== st) { v.srcObject = st; void v.play().catch(() => {}); } }} />
            )}
            {replay && (
                <div className="replay-tag">
                    Replay: Joel's recorded breathing (15 Dec), no camera
                    {hud.cue && <div className="replay-cue">Joel is {hud.cue === 'in' ? 'breathing in' : hud.cue === 'out' ? 'breathing out' : 'holding still'}</div>}
                </div>
            )}
            {(error || stopped) && hud.phase !== 'done' && (
                <div className="range-card" role="alert">
                    <h2>{error ? 'The round stopped' : replay ? 'The recording ended' : 'Camera off'}</h2>
                    <p className="muted">{error ?? (replay ? 'The recorded breathing ran out before the round finished.' : 'The camera was turned off, so the round has stopped. Nothing was recorded.')}</p>
                    <div className="row center"><button className="btn primary" onClick={onBack}>{replay ? 'Back' : 'Back to camera check'}</button></div>
                </div>
            )}
        </div>
    );
}
