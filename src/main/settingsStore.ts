// Small JSON settings file in Electron's user-data folder. Holds no key, no video
// and no body measurements: only choices and the best round score.
import { DEFAULT_SETTINGS, type Settings } from '../shared/ipc';
import type { FileOps } from './keyStore';

const SCORING_VERSION = 3;

export function sanitizeSettings(input: unknown, base: Settings = DEFAULT_SETTINGS): Settings {
    const out: Settings = { ...base };
    if (!input || typeof input !== 'object') return out;
    const s = input as Record<string, unknown>;
    if (typeof s.consentAccepted === 'boolean') out.consentAccepted = s.consentAccepted;
    if (typeof s.coachGlow === 'boolean') out.coachGlow = s.coachGlow;
    if (typeof s.coachView === 'boolean') out.coachView = s.coachView;
    if (typeof s.reducedMotion === 'boolean') out.reducedMotion = s.reducedMotion;
    if (typeof s.fastExposure === 'boolean') out.fastExposure = s.fastExposure;
    // Scoring got harder on 17 Dec (v2); best rounds from the old scoring are dropped.
    if (s.scoring !== SCORING_VERSION) { out.bestRound = null; return out; }
    if (s.bestRound === null) out.bestRound = null;
    else if (typeof s.bestRound === 'number' && Number.isInteger(s.bestRound) && s.bestRound >= 0 && s.bestRound <= 100) out.bestRound = s.bestRound;
    return out;
}

export class SettingsStore {
    private cache: Settings | null = null;
    constructor(private readonly path: string, private readonly files: FileOps) {}

    get(): Settings {
        if (this.cache) return this.cache;
        let parsed: unknown = null;
        try {
            if (this.files.exists(this.path)) parsed = JSON.parse(this.files.read(this.path).toString('utf8'));
        } catch { parsed = null; }
        this.cache = sanitizeSettings(parsed);
        return this.cache;
    }

    save(patch: unknown): Settings {
        const next = sanitizeSettings({ ...(patch as object), scoring: SCORING_VERSION }, this.get());
        this.files.write(this.path, Buffer.from(JSON.stringify({ ...next, scoring: SCORING_VERSION }, null, 2), 'utf8'));
        this.cache = next;
        return next;
    }

    remove(): void {
        this.files.remove(this.path);
        this.cache = null;
    }
}
