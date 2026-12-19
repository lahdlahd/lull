import type { StillBridge } from '../shared/ipc';

declare global {
    interface Window { still?: StillBridge }
}

export function bridge(): StillBridge {
    if (!window.still) throw new Error('Still bridge is unavailable (preload not loaded).');
    return window.still;
}

/** Electron wraps errors from ipcMain.handle; keep only our message. */
export function cleanError(e: unknown): string {
    const msg = e instanceof Error ? e.message : String(e);
    return msg.replace(/^Error invoking remote method '[^']+': (Error: )?/, '');
}
