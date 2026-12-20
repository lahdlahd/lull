// The only messages Still's own preload bridge carries between the UI and the
// main process. The SmartSpectra SDK uses its own separate channel.

export const IPC = {
    keyStatus: 'still:key:status',
    keySave: 'still:key:save',
    keyLoad: 'still:key:load',
    keyRemove: 'still:key:remove',
    settingsGet: 'still:settings:get',
    settingsSave: 'still:settings:save',
    deleteAll: 'still:delete-all',
    openPortal: 'still:open-portal',
    replay: 'still:replay',
    saveRound: 'still:save-round',
} as const;

export interface KeyStatus {
    /** A key is saved on this computer. */
    stored: boolean;
    /** The operating system can encrypt it (Windows DPAPI, macOS Keychain, Linux secret store). */
    encryptionAvailable: boolean;
}

export interface Settings {
    consentAccepted: boolean;
    /** Show the steady glow after you breathe out (a hint for beginners). */
    coachGlow: boolean;
    /** Show the live breath trace, settle moments and pulse under the target (C). */
    coachView: boolean;
    reducedMotion: boolean;
    /** Cap the camera's exposure so it keeps 30 fps in a dim room (picture gets darker). */
    fastExposure: boolean;
    /** Best Range round, out of 100. */
    bestRound: number | null;
}

export const DEFAULT_SETTINGS: Settings = {
    consentAccepted: false,
    coachGlow: true,
    coachView: false,
    reducedMotion: false,
    fastExposure: true,
    bestRound: null,
};

/** What the preload exposes on `window.still`. */
export interface StillBridge {
    key: {
        status(): Promise<KeyStatus>;
        save(key: string): Promise<KeyStatus>;
        load(): Promise<string | null>;
        remove(): Promise<KeyStatus>;
    };
    settings: {
        get(): Promise<Settings>;
        save(patch: Partial<Settings>): Promise<Settings>;
    };
    /** Removes the key and settings from this computer. */
    deleteAll(): Promise<void>;
    openPortal(): Promise<void>;
    /** Saves a round's numbers (breath trace, pulse, validation codes, shots) to Downloads; returns the file path. */
    saveRound(json: string): Promise<string>;
    /** The bundled recorded session judges can play without a camera (numbers only). */
    replay(): Promise<unknown>;
}
