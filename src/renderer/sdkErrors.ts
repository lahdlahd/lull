import { SmartSpectraErrorCode as E } from '@smartspectra/node-sdk/renderer';
import type { SourceError } from './sensing/source';
import { cleanError } from './bridge';

export function describeSdkError(e: SourceError): string {
    switch (e.code) {
        case E.kAuthenticationFailed: return 'Presage did not accept the API key. Check it, or replace it in Settings.';
        case E.kCreditExhausted: return 'Your Presage credits have run out.';
        case E.kNetworkError: return 'Still could not reach Presage. Check your internet connection and try again.';
        case E.kServerError: return 'Presage\'s service had a problem. Wait a minute and try again.';
        case E.kMetricNotAuthorized: return 'Your Presage key is not enabled for breathing or pulse readings.';
        case E.kSustainedLowFrameRate: return 'The camera frame rate dropped too low. Put a light in front of you, plug in the charger, and try again.';
        case E.kInputUnavailable: return 'The camera is unavailable. Close other apps that use it, then try again.';
        case 'camera-ended': return 'The camera was turned off or disconnected. Turn it back on, then start again.';
        default: return `SmartSpectra stopped: ${e.message}`;
    }
}

export function cameraErrorText(e: unknown): string {
    const name = (e as { name?: string }).name;
    if (name === 'NotAllowedError') return 'Camera permission was refused. Allow camera access for Still in Windows Settings → Privacy & security → Camera.';
    if (name === 'NotReadableError') return 'The camera is busy. Close other apps that use it (Zoom, Teams, the Camera app), then try again.';
    if (name === 'NotFoundError') return 'No camera was found.';
    return cleanError(e);
}
