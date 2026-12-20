// One live camera + SDK session for the whole app, and a recorded session for replay mode.
import { LiveSource } from './sensing/live';
import { ReplaySource } from './sensing/replay';
import type { SignalSource } from './sensing/source';
import type { Recording } from '../signal';

export const live = new LiveSource();

/** The source for a new round: the live camera, or a recorded session (replay mode). */
export function roundSource(replay: Recording | null): SignalSource {
    return replay ? new ReplaySource(replay) : live;
}
