// What the game listens to, whether the signals come live from SmartSpectra or from
// a recorded session. All sample times are SDK timestamps in microseconds.
export type SourcePhase = 'off' | 'starting' | 'running' | 'stopping' | 'error';

export interface SourceError { code: number | string; message: string; retryable: boolean }

export interface SourceEvents {
    phase: (p: SourcePhase) => void;
    /** One chest breathing trace sample. */
    chest: (t: number, v: number) => void;
    pulse: (t: number, v: number, stable: boolean) => void;
    breathingRate: (t: number, v: number, stable: boolean) => void;
    validation: (t: number, code: number) => void;
    /** A metrics message arrived (wall clock µs) carrying samples up to `newestT`. */
    arrival: (arrivalUs: number, newestT: number) => void;
    /** Frames per second: delivered by the camera, and passed to the SDK. */
    rates: (camera: number, sent: number) => void;
    error: (e: SourceError) => void;
    /** Replay only: the breathing cue the recorded player was following. */
    cue: (phase: string, durationS: number) => void;
}

type Fn<K extends keyof SourceEvents> = SourceEvents[K];

export class Emitter {
    private ls: { [K in keyof SourceEvents]: Set<Fn<K>> } = {
        phase: new Set(), chest: new Set(), pulse: new Set(), breathingRate: new Set(),
        validation: new Set(), arrival: new Set(), rates: new Set(), error: new Set(), cue: new Set(),
    };

    on<K extends keyof SourceEvents>(ev: K, fn: SourceEvents[K]): () => void {
        (this.ls[ev] as Set<SourceEvents[K]>).add(fn);
        return () => { (this.ls[ev] as Set<SourceEvents[K]>).delete(fn); };
    }

    protected emit<K extends keyof SourceEvents>(ev: K, ...args: Parameters<SourceEvents[K]>): void {
        for (const fn of this.ls[ev] as Set<(...a: Parameters<SourceEvents[K]>) => void>) {
            try { fn(...args); } catch (e) { console.error('[still] listener error', e); }
        }
    }
}

export interface SignalSource extends Emitter {
    readonly phase: SourcePhase;
    readonly cameraOn: boolean;
    readonly mediaStream: MediaStream | null;
    readonly isReplay: boolean;
    start(apiKey: string | null): Promise<void>;
    stop(): Promise<void>;
}
