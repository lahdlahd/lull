import { useState } from 'react';
import type { Settings } from '../../shared/ipc';

interface Props {
    settings: Settings;
    onChange: (patch: Partial<Settings>) => void;
    onCameraCheck: () => void;
    onReplaceKey: () => void;
    onRemoveKey: () => void;
    onDeleteAll: () => void;
    onWithdrawConsent: () => void;
}

export function SettingsScreen({ settings, onChange, onCameraCheck, onReplaceKey, onRemoveKey, onDeleteAll, onWithdrawConsent }: Props) {
    const [confirmDelete, setConfirmDelete] = useState(false);
    const toggle = (k: 'coachGlow' | 'coachView' | 'reducedMotion' | 'fastExposure', label: string, hint: string) => (
        <label className="check spaced">
            <input type="checkbox" checked={settings[k]} onChange={(e) => onChange({ [k]: e.target.checked })} />
            <span>{label}<div className="hint">{hint}</div></span>
        </label>
    );
    return (
        <div className="column settings-page">
            <h1>Settings</h1>
            <div className="card">
                <h2>Game</h2>
                {toggle('coachGlow', 'Coach glow', 'Lights up the sight in the steady moment after you breathe out. Scoring does not depend on it. Shortcut: G.')}
                {toggle('coachView', 'Coach view', 'Shows your last 10 seconds of breath, the settled moments, your pulse and each shot under the target. Shortcut: C.')}
                {toggle('reducedMotion', 'Reduced motion', 'Arrows land almost instantly instead of flying.')}
                <div className="row"><button className="btn" onClick={onCameraCheck}>Camera check</button></div>
            </div>
            <div className="card">
                <h2>Camera</h2>
                {toggle('fastExposure', 'Short exposure', 'Keeps 30 frames per second as the room gets darker. The picture gets darker too.')}
            </div>
            <div className="card">
                <h2>Your data</h2>
                <ul className="facts">
                    <li>Still never records, saves or uploads video or photos.</li>
                    <li>Saved on this computer: your encrypted API key, these settings and your best round score.</li>
                    <li>Presage SmartSpectra checks your key and credits online. Its optional telemetry is off.</li>
                </ul>
                <div className="row">
                    <button className="btn" onClick={onReplaceKey}>Replace API key</button>
                    <button className="btn" onClick={onRemoveKey}>Remove API key</button>
                    <button className="btn danger" onClick={() => (confirmDelete ? onDeleteAll() : setConfirmDelete(true))}>
                        {confirmDelete ? 'Click again to delete everything' : 'Delete all my data'}
                    </button>
                    <button className="btn" onClick={onWithdrawConsent}>Withdraw consent</button>
                </div>
            </div>
        </div>
    );
}
