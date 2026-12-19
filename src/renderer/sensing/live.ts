// LiveSource: owns the camera and the SmartSpectra SDK for one round.
// Still opens the camera itself (640×480, at least 24 fps, optional short exposure:
// M0 showed webcams halve their frame rate as a room darkens and the SDK then stops)
// and hands the stream to the SDK. Only the three signals the game uses are
// requested, and SDK telemetry is off. Nothing here records or stores video.
import { SmartSpectraSDK, ProcessingStatus } from '@smartspectra/node-sdk/renderer';
import { decodeMetrics } from '@smartspectra/node-sdk/messages';
import { Emitter, type SignalSource, type SourcePhase } from './source';

/** MetricType codes (@smartspectra/node-sdk 3.5.0): chest trace, breathing rate, pulse rate. */
export const REQUESTED_METRICS = [0, 2, 15];

function tsToNumber(ts: unknown): number {
    if (ts == null) return 0;
    if (typeof ts === 'number') return ts;
    if (typeof ts === 'bigint') return Number(ts);
    const l = ts as { toNumber?: () => number };
    return typeof l.toNumber === 'function' ? l.toNumber() : Number(ts);
}

export class LiveSource extends Emitter implements SignalSource {
    readonly isReplay = false;
    private sdk: SmartSpectraSDK | null = null;
    private stream: MediaStream | null = null;
    private frameVideo: HTMLVideoElement | null = null;
    private rateTimer: ReturnType<typeof setInterval> | null = null;
    private camFrames = 0;
    private sent = 0;
    private gen = 0;
    private total = 0;
    private _phase: SourcePhase = 'off';
    fastExposure = true;

    get phase(): SourcePhase { return this._phase; }
    get mediaStream(): MediaStream | null { return this.stream; }
    get cameraOn(): boolean { return !!this.stream && this.stream.getVideoTracks().some((t) => t.readyState === 'live'); }

    private setPhase(p: SourcePhase) {
        if (this._phase === p) return;
        this._phase = p;
        this.emit('phase', p);
    }

    async openCamera(): Promise<MediaStream> {
        if (this.stream && this.cameraOn) return this.stream;
        const ask = (min: boolean) => navigator.mediaDevices.getUserMedia({
            audio: false,
            video: { width: { ideal: 640 }, height: { ideal: 480 }, frameRate: min ? { ideal: 30, min: 24 } : { ideal: 30 } },
        });
        this.stream = await ask(true).catch(() => ask(false));
        const track = this.stream.getVideoTracks()[0];
        if (track && this.fastExposure) await this.shortExposure(track);
        const opened = this.stream;
        track?.addEventListener('ended', () => {
            if (this.stream !== opened) return;
            this.emit('error', { code: 'camera-ended', message: 'The camera was turned off or disconnected.', retryable: false });
            void this.stop();
        });
        this.startFrameCounter();
        this.setPhase(this._phase === 'off' ? 'off' : this._phase);
        return this.stream;
    }

    /** Caps exposure at about one frame so the camera keeps 30 fps in a dim room. */
    private async shortExposure(track: MediaStreamTrack) {
        const caps = (typeof track.getCapabilities === 'function' ? track.getCapabilities() : {}) as
            { exposureMode?: string[]; exposureTime?: { min: number; max: number } };
        if (!caps.exposureMode?.includes('manual') || !caps.exposureTime) return;
        const target = Math.max(caps.exposureTime.min, Math.min(caps.exposureTime.max, 300));
        try { await track.applyConstraints({ advanced: [{ exposureMode: 'manual', exposureTime: target } as MediaTrackConstraintSet] }); } catch { /* not supported */ }
    }

    private startFrameCounter() {
        const gen = ++this.gen;
        const v = document.createElement('video');
        v.muted = true; v.playsInline = true; v.srcObject = this.stream;
        this.frameVideo = v;
        void v.play().catch(() => {});
        const tick = () => {
            if (gen !== this.gen || !this.stream) return;
            this.camFrames++; this.total++;
            v.requestVideoFrameCallback(tick);
        };
        v.requestVideoFrameCallback(tick);
        if (this.rateTimer) clearInterval(this.rateTimer);
        this.rateTimer = setInterval(() => {
            this.emit('rates', this.camFrames, this.sent);
            this.camFrames = 0; this.sent = 0;
        }, 1000);
    }

    /** Frames per second the camera actually delivers. Opens the camera, spends no credits. */
    async measureCameraFps(ms = 5000): Promise<number> {
        await this.openCamera();
        await new Promise((r) => setTimeout(r, 800));
        const before = this.total, t0 = performance.now();
        await new Promise((r) => setTimeout(r, ms));
        return ((this.total - before) * 1000) / (performance.now() - t0);
    }

    async start(apiKey: string | null): Promise<void> {
        if (this.sdk) return;
        if (!apiKey) throw new Error('No API key');
        this.setPhase('starting');
        try {
            const stream = await this.openCamera();
            const sdk = new SmartSpectraSDK({
                apiKey,
                requestedMetrics: [...REQUESTED_METRICS],
                enableAccumulatedOutput: false,
                enableTelemetry: false,
            });
            this.sdk = sdk;
            sdk.on('processingStatus', (s) => {
                if (s === ProcessingStatus.kRunning) this.setPhase('running');
                else if (s === ProcessingStatus.kError) { this.setPhase('error'); setTimeout(() => { void this.stop(); }, 0); }
            });
            sdk.on('validationStatus', (code, ts) => this.emit('validation', tsToNumber(ts), code));
            sdk.on('frameSentThrough', (ok) => { if (ok) this.sent++; });
            sdk.on('metrics', (buf) => this.onMetrics(buf));
            sdk.on('error', (code, message, retryable) => this.emit('error', { code, message, retryable }));
            sdk.useMediaStream(stream);
            await sdk.start();
        } catch (e) {
            const err = e as { code?: number | string; message?: string };
            this.emit('error', { code: err.code ?? 'start', message: err.message ?? String(e), retryable: true });
            await this.stop();
            this.setPhase('error');
            throw e;
        }
    }

    private onMetrics(buf: Uint8Array) {
        const arrival = Date.now() * 1000;
        let m;
        try { m = decodeMetrics(buf); } catch { return; }
        let newest = 0;
        for (const s of m.breathing?.upperTrace ?? []) {
            const t = tsToNumber(s.timestamp); newest = Math.max(newest, t);
            this.emit('chest', t, s.value ?? 0);
        }
        for (const s of m.breathing?.rate ?? []) {
            const t = tsToNumber(s.timestamp); newest = Math.max(newest, t);
            this.emit('breathingRate', t, s.value ?? 0, !!s.stable);
        }
        for (const s of m.cardio?.pulseRate ?? []) {
            const t = tsToNumber(s.timestamp); newest = Math.max(newest, t);
            this.emit('pulse', t, s.value ?? 0, !!s.stable);
        }
        if (newest) this.emit('arrival', arrival, newest);
    }

    async stop(): Promise<void> {
        const sdk = this.sdk;
        this.sdk = null;
        if (sdk) {
            this.setPhase('stopping');
            try { await sdk.stop(); } catch { /* already stopped */ }
            try { sdk.destroy(); } catch { /* already destroyed */ }
        }
        this.gen++;
        if (this.rateTimer) { clearInterval(this.rateTimer); this.rateTimer = null; }
        if (this.frameVideo) { this.frameVideo.srcObject = null; this.frameVideo = null; }
        if (this.stream) { this.stream.getTracks().forEach((t) => t.stop()); this.stream = null; }
        this.setPhase('off');
    }
}
