/**
 * Maps wall-clock time (Date.now() in µs, used for key presses) onto the SDK's sample
 * clock. Each metrics message gives (arrival, newest sample time); the smallest
 * difference is the fastest delivery, so sdk = wall - offset. The minimum is taken over
 * a sliding window so a slow drift between the clocks is followed.
 */
export class ClockSync {
    private readonly obs: { a: number; d: number }[] = [];
    private cached: number | null = null;

    constructor(private readonly windowUs = 30e6) {}

    observe(arrivalUs: number, sampleTs: number): void {
        const d = arrivalUs - sampleTs;
        this.obs.push({ a: arrivalUs, d });
        while (this.obs.length && arrivalUs - this.obs[0]!.a > this.windowUs) this.obs.shift();
        this.cached = null;
    }

    get ready(): boolean {
        return this.obs.length > 0;
    }

    get offset(): number {
        if (this.cached == null) this.cached = this.obs.reduce((m, o) => Math.min(m, o.d), Infinity);
        return Number.isFinite(this.cached) ? this.cached : 0;
    }

    toSdk(wallUs: number): number {
        return wallUs - this.offset;
    }
}
