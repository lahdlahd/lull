/**
 * Range mode: one round of arrows driven by the signal core.
 *
 * Pure logic, no DOM or SDK: the live session and the replay player both feed it
 * samples with SDK timestamps (µs), so the tests replay Joel's real recordings through
 * exactly the code the game runs.
 *
 *  warm-up  ("stringing the bow"): the SDK settles, the sight learns the breathing range,
 *           and stable pulse readings give the player's resting pulse.
 *  aiming:  Space/click shoots. Each shot is judged at the click's SDK timestamp.
 *           Shots taken while the SDK cannot see the chest properly are void and the
 *           arrow is handed back.
 *  done:    after `arrows` scoring shots.
 *
 * Biathlon adds an `exercise` phase after warm-up (jumping jacks, then sit back down);
 * while the pulse stays above resting, the bow arm shakes more (pulseShake).
 */
import {
    ClockSync, CoachPause, HoldRule, ShotJudge, SightModel, pulseFactor, pulseShake, restingPulse,
    type RecordingEvent, type Sample, type Shot, type SightPoint,
} from '../signal';

export type Phase = 'warmup' | 'exercise' | 'aiming' | 'done';
export type Mode = 'range' | 'biathlon';

/** SDK validation codes that make a shot void (see @smartspectra/node-sdk ValidationCode). */
export const BAD_CODES: Record<number, string> = {
    1: 'No face found. Sit in front of the camera.',
    2: 'More than one face in view.',
    3: 'Move to the middle of the picture.',
    5: 'Too dark. Put a light in front of you.',
    6: 'Too bright. Move away from the window or light behind the camera.',
    7: 'Chest not visible. Sit back so your upper chest is in the picture.',
    11: 'The camera is too slow. Put a light in front of you.',
    12: 'Too much movement. Keep your body still and let only your breath move.',
    13: 'Too close to the camera. Sit back a little.',
    14: 'Too far from the camera. Move a little closer.',
    // 20 Dec Biathlon round: 15 blocked all readings for up to 21 s at a time.
    15: 'Your face is too high in the picture. Sit lower or tilt the screen down.',
    16: 'Your face is too low in the picture. Sit up or tilt the screen up.',
    17: 'Face the camera.',
};

export interface Arrow extends Shot {
    n: number;
    /** The coach glow was on at the moment of the click. */
    glow: boolean;
    /** Stable pulse at the release (null if none yet). */
    pulse: number | null;
    void: boolean;
    reason?: string;
}

export interface RoundSummary {
    total: number;
    max: number;
    arrows: Arrow[];
    voided: number;
    /** Mean distance of the arrows from their own centre, in target radii (0 = one hole). */
    spread: number;
    glowShots: number;
    glowMean: number | null;
    otherMean: number | null;
    restingPulse: number | null;
}

export interface EngineOptions {
    mode: Mode;
    arrows: number;
    warmupUs: number;
    /** Share of frames in the last `badWindowUs` that must be bad to void a shot. */
    badShare: number;
    badWindowUs: number;
    /** Bad frames for this long in a row pause the round with a framing hint. */
    pauseAfterUs: number;
    /** Drawn sight lags the newest data by this much, so it moves smoothly. */
    playoutUs: number;
}

export const ENGINE_DEFAULTS: EngineOptions = {
    mode: 'range', arrows: 10, warmupUs: 20e6, badShare: 0.5, badWindowUs: 1e6, pauseAfterUs: 1.5e6, playoutUs: 70e3,
};

export class RangeEngine {
    readonly o: EngineOptions;
    readonly clock = new ClockSync();
    readonly sight = new SightModel();
    readonly glow = new CoachPause();
    readonly hold = new HoldRule();
    private readonly judge = new ShotJudge((t) => this.sight.at(t));
    private readonly glowHist: { t: number; on: boolean }[] = [];
    private readonly val: { t: number; bad: boolean; code: number }[] = [];
    private readonly pulses: { t: number; v: number; stable: boolean }[] = [];
    /** Every sight point of the round, for the summary's breath strips. */
    readonly trace: SightPoint[] = [];
    readonly arrows: Arrow[] = [];
    /** Last 12 s of the sight for the coach view. */
    readonly recent: { t: number; y: number; breath: number; glow: boolean; armed: boolean }[] = [];
    /** Biathlon: pulse readings over the round, for the summary. */
    readonly pulseLog: { t: number; v: number }[] = [];
    exerciseStart: number | null = null;
    shake = 0;
    phase: Phase = 'warmup';
    firstT: number | null = null;
    resting: number | null = null;
    pulseNow: number | null = null;
    swayFactor = 1;
    glowOn = false;
    inFlight = false;
    /** Numbers-only record of the round (same format as the M0 probe), for "Save round data". */
    readonly log: RecordingEvent[] = [];
    private badSince: number | null = null;
    private lastCode = 0;
    private lastLoggedCode = -1;

    constructor(opts: Partial<EngineOptions> = {}) {
        this.o = { ...ENGINE_DEFAULTS, ...opts };
    }

    // ---- inputs (SDK timestamps) -------------------------------------------

    observeArrival(arrivalUs: number, newestSampleT: number): void {
        this.clock.observe(arrivalUs, newestSampleT);
        this.log.push({ type: 'arr', a: arrivalUs, t: newestSampleT });
    }

    chest(s: Sample): SightPoint {
        if (this.firstT == null) this.firstT = s.t;
        this.log.push({ type: 'up', t: s.t, v: s.v });
        const p = this.sight.push(s);
        const holdF = this.hold.update(p.t, p.speed);
        this.swayFactor = holdF * pulseFactor(this.pulseNow, this.resting);
        this.sight.swayFactor = this.swayFactor;
        this.shake = this.o.mode === 'biathlon' && this.phase === 'aiming' ? pulseShake(this.pulseNow, this.resting) : 0;
        this.sight.extraSway = this.shake;
        // Glow = settled after breathing out, and not yet held so long that the bow shakes.
        const on = this.glow.update(p) && !this.hold.shouldBreathe(p.t);
        this.glowOn = on;
        this.glowHist.push({ t: p.t, on });
        this.recent.push({ t: p.t, y: p.y, breath: p.breath, glow: on, armed: this.sight.settling });
        while (this.recent.length && p.t - this.recent[0]!.t > 12e6) this.recent.shift();
        while (this.glowHist.length && p.t - this.glowHist[0]!.t > 30e6) this.glowHist.shift();
        if (this.phase === 'aiming' || this.phase === 'done') this.trace.push(p);
        if (this.phase === 'warmup' && this.warmupProgress(p.t) >= 1) this.startAiming();
        this.judge.advance(p.t, p);
        return p;
    }

    pulse(r: { t: number; v: number; stable: boolean }): void {
        this.pulses.push(r);
        this.log.push({ type: 'pr', t: r.t, v: r.v, s: r.stable ? 1 : 0 });
        if (r.stable) { this.pulseNow = r.v; this.pulseLog.push({ t: r.t, v: r.v }); }
        while (this.pulses.length > 600) this.pulses.shift();
    }

    validation(t: number, code: number): void {
        const bad = code in BAD_CODES;
        this.val.push({ t, bad, code });
        if (code !== this.lastLoggedCode) { this.log.push({ type: 'val', t, code, name: String(code) }); this.lastLoggedCode = code; }
        while (this.val.length && t - this.val[0]!.t > 5e6) this.val.shift();
        if (bad) { if (this.badSince == null) this.badSince = t; this.lastCode = code; } else this.badSince = null;
    }

    /** Call on every animation frame with wall-clock µs (resolves late shots). */
    tick(wallUs: number): void {
        this.judge.advance(this.clock.toSdk(wallUs), this.sight.latest);
    }

    // ---- state ---------------------------------------------------------------

    warmupProgress(t = this.sight.latest?.t ?? 0): number {
        if (this.firstT == null) return 0;
        const time = Math.min(1, (t - this.firstT) / this.o.warmupUs);
        return this.sight.latest?.ready ? time : Math.min(time, 0.9);
    }

    private startAiming(): void {
        this.resting = restingPulse(this.pulses);
        if (this.o.mode === 'biathlon') { this.phase = 'exercise'; this.exerciseStart = this.sight.latest?.t ?? null; }
        else this.phase = 'aiming';
    }

    /** Biathlon: the player is back in the chair after the jumping jacks. */
    finishExercise(): void {
        if (this.phase === 'exercise') this.phase = 'aiming';
    }

    /** Framing hint when the SDK has reported a problem for a while; null when fine. */
    framingProblem(t = this.sight.latest?.t ?? 0): string | null {
        if (this.badSince == null || t - this.badSince < this.o.pauseAfterUs) return null;
        return BAD_CODES[this.lastCode] ?? null;
    }

    /** The sight to draw now (slightly behind the newest data so it moves smoothly). */
    display(wallUs: number): SightPoint | undefined {
        if (!this.clock.ready) return this.sight.latest;
        return this.sight.at(this.clock.toSdk(wallUs) - this.o.playoutUs) ?? this.sight.latest;
    }

    get scoring(): Arrow[] { return this.arrows.filter((a) => !a.void); }
    get arrowsLeft(): number { return this.o.arrows - this.scoring.length; }

    private glowAt(t: number): boolean {
        let on = false;
        for (const g of this.glowHist) { if (g.t > t) break; on = g.on; }
        return on;
    }

    /**
     * A shot is void only when the SDK has been unable to see properly for `pauseAfterUs`
     * up to the click (the same rule that pauses the round). M0 and live play on 17 Dec
     * showed brief "chest not visible" flickers while the breathing trace stayed good, and
     * voiding on those handed back 1-4 arrows a round for no reason.
     */
    private voidReason(t: number): string | undefined {
        const before = this.val.filter((v) => v.t <= t);
        if (!before.length || !before[before.length - 1]!.bad) return undefined;
        let lastGood: number | null = null;
        for (const v of before) if (!v.bad) lastGood = v.t;
        const since = lastGood ?? before[0]!.t;
        if (t - since < this.o.pauseAfterUs) return undefined;
        return BAD_CODES[before[before.length - 1]!.code];
    }

    // ---- shooting ------------------------------------------------------------

    /** Shoot at a wall-clock time (key press). */
    shootWall(wallUs: number): Promise<Arrow> | null {
        return this.shootAt(this.clock.toSdk(wallUs));
    }

    /** Shoot at an SDK time. Returns null when a shot is not allowed now. */
    shootAt(t: number): Promise<Arrow> | null {
        if (this.phase !== 'aiming' || this.inFlight || this.arrowsLeft <= 0) return null;
        this.inFlight = true;
        const glow = this.glowAt(t);
        const pulse = this.pulseNow;
        // The breath out is used up: the hand stays unsettled until the next one.
        this.sight.disarmAfter(t);
        this.glow.resetAfter(t);
        return this.judge.shoot(t).then((shot) => {
            const reason = this.voidReason(t);
            const arrow: Arrow = { ...shot, n: this.arrows.length + 1, glow, pulse, void: !!reason, ...(reason ? { reason, score: 0 } : {}) };
            this.arrows.push(arrow);
            this.log.push({ type: 'mark', trial: 'range', phase: 'shot', t: t + this.clock.offset, sdkT: t, score: arrow.score, glow: arrow.glow, void: arrow.void });
            this.inFlight = false;
            if (this.arrowsLeft <= 0) this.phase = 'done';
            return arrow;
        });
    }

    summary(): RoundSummary {
        const s = this.scoring;
        const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
        const cx = mean(s.map((a) => a.x)) ?? 0, cy = mean(s.map((a) => a.y)) ?? 0;
        const glowS = s.filter((a) => a.glow).map((a) => a.score);
        const other = s.filter((a) => !a.glow).map((a) => a.score);
        return {
            total: s.reduce((a, b) => a + b.score, 0),
            max: this.o.arrows * 10,
            arrows: [...this.arrows],
            voided: this.arrows.length - s.length,
            spread: mean(s.map((a) => Math.hypot(a.x - cx, a.y - cy))) ?? 0,
            glowShots: glowS.length,
            glowMean: mean(glowS),
            otherMean: mean(other),
            restingPulse: this.resting,
        };
    }

    /** Sight height around time t (for the summary strip). */
    traceAround(t: number, beforeUs = 4e6, afterUs = 1.5e6): SightPoint[] {
        return this.trace.filter((p) => p.t >= t - beforeUs && p.t <= t + afterUs);
    }
}

/** Feedback words instead of raw numbers. */
export function scoreWord(score: number, isVoid = false): string {
    if (isVoid) return 'Void';
    if (score === 10) return 'Bullseye';
    if (score === 9) return 'Excellent';
    if (score === 8) return 'Good';
    if (score >= 5) return 'Close';
    if (score >= 1) return 'Wide';
    return 'Miss';
}

export function spreadWord(spread: number): string {
    if (spread < 0.15) return 'Tight group';
    if (spread < 0.3) return 'Good group';
    if (spread < 0.5) return 'Loose group';
    return 'Scattered';
}
