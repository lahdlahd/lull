// ReplaySource: plays a recorded session (numbers only: chest trace, pulse, validation
// codes) in real time, through the same events as the live SDK. No camera, no key.
// Used by the development self-test now, and by the judges' replay mode in M3.
import { parseRecording, type Recording } from '../../signal';
import { Emitter, type SignalSource, type SourcePhase } from './source';

type Ev = { t: number; k: 'chest' | 'pulse' | 'rate' | 'val' | 'cue'; v: number; s?: boolean; phase?: string };

export class ReplaySource extends Emitter implements SignalSource {
    readonly isReplay = true;
    readonly cameraOn = false;
    readonly mediaStream = null;
    private events: Ev[] = [];
    private i = 0;
    private timer: ReturnType<typeof setInterval> | null = null;
    private _phase: SourcePhase = 'off';

    /** `fromT`: SDK time in the recording to start from (default: its start). */
    constructor(rec: Recording, private readonly fromT?: number) {
        super();
        const p = parseRecording(rec);
        this.events = [
            ...p.chest.map((s) => ({ t: s.t, k: 'chest' as const, v: s.v })),
            ...p.pulse.map((s) => ({ t: s.t, k: 'pulse' as const, v: s.v, s: s.stable })),
            ...p.breathingRate.map((s) => ({ t: s.t, k: 'rate' as const, v: s.v, s: s.stable })),
            ...p.validation.map((s) => ({ t: s.t, k: 'val' as const, v: s.code })),
            // Paced-breathing cues carry their SDK time (added when the replay was built).
            ...(rec.events as { type: string; sdkT?: number; phase?: string; durationS?: number }[])
                .filter((e) => e.type === 'mark' && typeof e.sdkT === 'number')
                .map((e) => ({ t: e.sdkT!, k: 'cue' as const, v: e.durationS ?? 0, phase: e.phase })),
        ].sort((a, b) => a.t - b.t);
    }

    get phase(): SourcePhase { return this._phase; }

    async start(): Promise<void> {
        if (this.timer || !this.events.length) return;
        const t0 = this.fromT ?? this.events[0]!.t;
        this.i = this.events.findIndex((e) => e.t >= t0);
        if (this.i < 0) this.i = 0;
        const wall0 = Date.now() * 1000;
        this._phase = 'running';
        this.emit('phase', 'running');
        // Data reaches the live game about 35 ms after it was captured; do the same here.
        this.timer = setInterval(() => {
            const now = Date.now() * 1000;
            const upTo = t0 + (now - wall0 - 35e3);
            let newest = 0;
            while (this.i < this.events.length && this.events[this.i]!.t <= upTo) {
                const e = this.events[this.i++]!;
                newest = e.t;
                if (e.k === 'chest') this.emit('chest', e.t, e.v);
                else if (e.k === 'pulse') this.emit('pulse', e.t, e.v, !!e.s);
                else if (e.k === 'rate') this.emit('breathingRate', e.t, e.v, !!e.s);
                else if (e.k === 'cue') this.emit('cue', e.phase ?? '', e.v);
                else this.emit('validation', e.t, e.v);
            }
            if (newest) this.emit('arrival', now, newest);
            if (this.i >= this.events.length) void this.stop();
        }, 33);
    }

    async stop(): Promise<void> {
        if (this.timer) { clearInterval(this.timer); this.timer = null; }
        if (this._phase !== 'off') { this._phase = 'off'; this.emit('phase', 'off'); }
    }
}
