/**
 * Reads a probe/session recording (numbers only: chest trace, breathing rate, pulse,
 * validation codes, cue marks) so the same signal core can be driven without a camera.
 * Used by the unit tests now and by the game's replay mode later.
 */
import type { Sample } from './types';

export interface RecordingEvent {
    type: string;
    t?: number;
    a?: number;
    v?: number;
    s?: number;
    c?: number;
    trial?: string;
    phase?: string;
    [k: string]: unknown;
}

export interface Recording {
    meta: Record<string, unknown>;
    events: RecordingEvent[];
}

export interface Parsed {
    chest: Sample[];
    pulse: (Sample & { stable: boolean })[];
    breathingRate: (Sample & { stable: boolean })[];
    arrivals: { a: number; t: number }[];
    marks: (RecordingEvent & { t: number })[];
    validation: { t: number; code: number; name: string }[];
}

export function parseRecording(rec: Recording): Parsed {
    const ev = rec.events;
    const num = (x: unknown) => (typeof x === 'number' ? x : 0);
    return {
        chest: ev.filter((e) => e.type === 'up').map((e) => ({ t: num(e.t), v: num(e.v) })),
        pulse: ev.filter((e) => e.type === 'pr').map((e) => ({ t: num(e.t), v: num(e.v), stable: !!e.s })),
        breathingRate: ev.filter((e) => e.type === 'br').map((e) => ({ t: num(e.t), v: num(e.v), stable: !!e.s })),
        arrivals: ev.filter((e) => e.type === 'arr').map((e) => ({ a: num(e.a), t: num(e.t) })),
        marks: ev.filter((e) => e.type === 'mark').map((e) => ({ ...e, t: num(e.t) })),
        validation: ev.filter((e) => e.type === 'val').map((e) => ({ t: num(e.t), code: num(e.code), name: String(e.name) })),
    };
}
