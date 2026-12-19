// One live camera + SDK session for the whole app, and (development self-test only)
// a recorded session to play instead of the camera.
import { LiveSource } from './sensing/live';
import { ReplaySource } from './sensing/replay';
import type { SignalSource } from './sensing/source';
import type { Recording } from '../signal';

export const live = new LiveSource();

let devRecording: Recording | null = null;
let devFrom: number | undefined;

export function useDevReplay(rec: Recording, fromT?: number) {
    devRecording = rec;
    devFrom = fromT;
}

export const isDevReplay = () => devRecording != null;

/** The source for a new round: the live camera, or the dev recording in the self-test. */
export function roundSource(): SignalSource {
    return devRecording ? new ReplaySource(devRecording, devFrom) : live;
}
