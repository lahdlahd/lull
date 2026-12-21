import type { StillBridge } from '../shared/ipc';

declare global {
    interface Window { lull?: StillBridge }
}

export function bridge(): StillBridge {
    if (!window.lull) throw new Error('Lull bridge is unavailable (preload not loaded).');
    return window.lull;
}

/** Electron wraps errors from ipcMain.handle; keep only our message. */
export function cleanError(e: unknown): string {
    const msg = e instanceof Error ? e.message : String(e);
    return msg.replace(/^Error invoking remote method '[^']+': (Error: )?/, '');
}
