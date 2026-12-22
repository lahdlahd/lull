interface Props { onAccept: () => void; declined: boolean; onDecline: () => void; onReplay: () => void }

export function Welcome({ onAccept, declined, onDecline, onReplay }: Props) {
    return (
        <div className="column">
            <h1>Lull is archery you aim with your breath.</h1>
            <p className="muted">
                Your breathing moves the sight. Breathe out, let the sight settle in the quiet moment that follows,
                and release. Lull reads your breathing from your webcam with Presage SmartSpectra.
            </p>

            <div className="blocks">
                <div className="block">
                    <h3>What Lull reads</h3>
                    <ul>
                        <li>How your chest rises and falls, from your face and upper chest on camera</li>
                        <li>Your pulse rate, which sets how much your aim wavers</li>
                    </ul>
                </div>
                <div className="block">
                    <h3>What Lull never does</h3>
                    <ul>
                        <li>Record, save or upload video or photos of you</li>
                        <li>Tell you anything about your health. Lull is a game, not a health, stress or fitness tool.</li>
                        <li>Turn the camera on by itself. It is on only while you string the bow and shoot; Esc turns it off.</li>
                    </ul>
                </div>
                <div className="block">
                    <h3>What leaves your computer</h3>
                    <ul>
                        <li>Camera frames go only to the Presage SmartSpectra SDK running inside Lull. Lull itself never saves or uploads them.</li>
                        <li>The SDK contacts Presage with your API key to check it and your credits. Presage's optional usage telemetry is turned off.</li>
                        <li>Your API key is stored encrypted on this computer, with your settings and best score. Settings → Delete all my data removes them.</li>
                    </ul>
                </div>
            </div>

            <div className="row">
                <button className="btn primary" data-testid="consent-accept" onClick={onAccept}>I understand, continue</button>
                <button className="btn" data-testid="consent-decline" onClick={onDecline}>Not now</button>
                <button className="btn" data-testid="welcome-replay" onClick={onReplay}>Play against Joel's breathing</button>
            </div>
            <p className="hint"><b>No camera, no API key.</b> Play a round against the developer's recorded breathing (numbers only, recorded 15 Dec 2026) and compare your score with his, a first-time tester's and blind clicking.</p>
            {declined && (
                <p className="notice">No problem. Lull needs the camera to read your breathing, so there is nothing to play without it. Continue whenever you are ready.</p>
            )}
        </div>
    );
}
