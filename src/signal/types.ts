/** One reading from the SDK. `t` is the SDK's own timestamp in microseconds. */
export interface Sample {
    t: number;
    v: number;
}

/** Where the sight is at time `t` (SDK clock, µs). Units: 1 = a typical full breath sway. */
export interface SightPoint {
    t: number;
    /** Vertical offset from centre; positive = up (breathing in). */
    y: number;
    /** Sideways wander. */
    x: number;
    /** Vertical speed of the breath part, sight units per second. */
    speed: number;
    /** The breath part of `y` alone (without the hand drift). */
    breath: number;
    /** False during the first seconds, while the centre and scale are still being learned. */
    ready: boolean;
}

export interface Shot {
    /** SDK-clock time the shot was judged at. */
    t: number;
    x: number;
    y: number;
    score: number;
    /** True if the data for the click's moment never arrived and the last known point was used. */
    late: boolean;
}
