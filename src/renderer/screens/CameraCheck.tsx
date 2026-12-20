import { useEffect, useRef, useState } from 'react';
import { live } from '../sources';
import { cameraErrorText } from '../sdkErrors';

interface Props { fastExposure: boolean; onFastExposure: (on: boolean) => void; onReady: (mode: 'range' | 'biathlon') => void; onReplay: () => void }

type Step = 'idle' | 'measuring' | 'ok' | 'low';

// Checks the camera speed (no SDK, no credits) and shows how to sit before the round.
export function CameraCheck({ fastExposure, onFastExposure, onReady, onReplay }: Props) {
    const [step, setStep] = useState<Step>('idle');
    const [fps, setFps] = useState<number | null>(null);
    const [error, setError] = useState<string | null>(null);
    const videoRef = useRef<HTMLVideoElement>(null);

    function showPreview() {
        const v = videoRef.current;
        if (!v) return;
        v.srcObject = live.mediaStream;
        if (live.mediaStream) void v.play().catch(() => {});
    }

    useEffect(() => { showPreview(); }, [step]);
    useEffect(() => live.on('phase', (p) => { if (p === 'off') { setStep((s) => (s === 'measuring' ? s : 'idle')); showPreview(); } }), []);

    async function check() {
        setError(null);
        setStep('measuring');
        try {
            await live.stop();
            live.fastExposure = fastExposure;
            await live.openCamera();
            showPreview();
            const f = await live.measureCameraFps(5000);
            setFps(f);
            setStep(f >= 20 ? 'ok' : 'low');
        } catch (e) {
            setError(cameraErrorText(e));
            setStep('idle');
            await live.stop();
        }
    }

    async function cameraOff() { await live.stop(); setStep('idle'); }

    return (
        <div className="wide">
            <h1>Before you shoot</h1>
            <div className="check-grid">
                <div className="preview tall" aria-label="Camera preview">
                    <video ref={videoRef} muted playsInline />
                    {step !== 'idle' && <div className="frame-guide"><span>head and upper chest inside this box</span></div>}
                    {step === 'idle' && <div className="empty">Camera off</div>}
                </div>
                <div>
                    <ul className="checklist">
                        <li className={fps == null ? 'wait' : fps >= 25 ? 'ok' : fps >= 20 ? 'bad' : 'bad'}>
                            <span className="mark">{fps == null ? '·' : fps >= 20 ? '✓' : '!'}</span>
                            <span>
                                Camera speed{fps != null && `: ${Math.floor(fps)} frames per second`}
                                <div className="hint">
                                    {fps == null ? 'Still needs about 25. Checking takes 5 seconds and uses no credits.'
                                        : fps >= 25 ? 'Good.'
                                        : fps >= 20 ? 'Borderline. A light in front of you helps.'
                                        : 'Too low. Put a light in front of you (not behind), plug in the charger, then check again.'}
                                </div>
                            </span>
                        </li>
                        <li className="wait"><span className="mark">1</span><span>Sit back so your <b>head and upper chest</b> fill the box. The SDK reads breathing from your chest.</span></li>
                        <li className="wait"><span className="mark">2</span><span>Light in front of you, not a window behind you.</span></li>
                        <li className="wait"><span className="mark">3</span><span>Sit still. Only your breath should move the sight.</span></li>
                    </ul>
                    <label className="check">
                        <input type="checkbox" checked={fastExposure} onChange={(e) => onFastExposure(e.target.checked)} data-testid="fast-exposure" />
                        Short exposure (keeps 30 fps as the room gets darker; the picture gets darker too)
                    </label>
                    {error && <p className="notice error" role="alert">{error}</p>}
                    <div className="row">
                        <button className="btn" data-testid="camera-check" disabled={step === 'measuring'} onClick={() => void check()}>
                            {step === 'measuring' ? 'Checking…' : fps == null ? 'Turn on camera and check' : 'Check again'}
                        </button>
                        {step !== 'idle' && step !== 'measuring' && <button className="btn" onClick={() => void cameraOff()}>Camera off</button>}
                        <button className="btn primary" data-testid="string-bow" disabled={step !== 'ok'} onClick={() => onReady('range')}>String the bow</button>
                        <button className="btn" data-testid="biathlon" disabled={step !== 'ok'} onClick={() => onReady('biathlon')}>Biathlon</button>
                    </div>
                    <p className="hint"><b>Range:</b> 10 arrows. <b>Biathlon:</b> 20 jumping jacks, then 5 arrows while your pulse comes back down. <button className="link" data-testid="replay" onClick={onReplay}>No camera? Play Joel's recorded breathing</button></p>
                    <p className="hint">Stringing the bow takes about 20 seconds while the readings settle. Esc turns the camera off at any time.</p>
                </div>
            </div>
        </div>
    );
}
