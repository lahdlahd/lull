import { useCallback, useEffect, useState } from 'react';
import { bridge } from './bridge';
import { live } from './sources';
import { Welcome } from './screens/Welcome';
import { KeySetup } from './screens/KeySetup';
import { CameraCheck } from './screens/CameraCheck';
import { Range } from './screens/Range';
import { Summary } from './screens/Summary';
import { SettingsScreen } from './screens/SettingsScreen';
import type { RangeEngine } from '../game/engine';
import { DEFAULT_SETTINGS, type KeyStatus, type Settings } from '../shared/ipc';

type Screen = 'loading' | 'welcome' | 'key' | 'check' | 'range' | 'summary' | 'settings';

function useCameraOn(): boolean {
    const [on, setOn] = useState(live.cameraOn);
    useEffect(() => {
        const id = setInterval(() => setOn(live.cameraOn), 300);
        return () => clearInterval(id);
    }, []);
    return on;
}

export function App() {
    const [screen, setScreen] = useState<Screen>('loading');
    const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
    const [keyStatus, setKeyStatus] = useState<KeyStatus | null>(null);
    const [declined, setDeclined] = useState(false);
    const [fatal, setFatal] = useState<string | null>(null);
    const [round, setRound] = useState(0);
    const [finished, setFinished] = useState<{ engine: RangeEngine; best: number | null; isNewBest: boolean } | null>(null);
    const cameraOn = useCameraOn();

    const route = useCallback((s: Settings, k: KeyStatus) => {
        if (!s.consentAccepted) setScreen('welcome');
        else if (!k.stored) setScreen('key');
        else setScreen('check');
    }, []);

    useEffect(() => {
        (async () => {
            try {
                const [s, k] = await Promise.all([bridge().settings.get(), bridge().key.status()]);
                setSettings(s);
                setKeyStatus(k);
                route(s, k);
            } catch (e) {
                setFatal(String((e as Error).message ?? e));
            }
        })();
    }, [route]);

    useEffect(() => {
        document.documentElement.classList.toggle('reduced-motion', settings.reducedMotion);
    }, [settings.reducedMotion]);

    // Self-test only (#selftest): let the smoke test move between screens.
    useEffect(() => {
        if (location.hash === '#selftest') (window as unknown as { __stillGoto: (s: Screen) => void }).__stillGoto = setScreen;
    }, []);

    // Esc always turns the camera off.
    useEffect(() => {
        const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') void live.stop(); };
        window.addEventListener('keydown', onKey);
        window.addEventListener('beforeunload', () => { void live.stop(); });
        return () => window.removeEventListener('keydown', onKey);
    }, []);

    const save = useCallback(async (patch: Partial<Settings>) => {
        setSettings((s) => ({ ...s, ...patch }));
        const next = await bridge().settings.save(patch);
        setSettings(next);
        return next;
    }, []);

    const toggleGlow = useCallback(() => {
        setSettings((s) => { void bridge().settings.save({ coachGlow: !s.coachGlow }); return { ...s, coachGlow: !s.coachGlow }; });
    }, []);

    const roundDone = useCallback((engine: RangeEngine) => {
        const total = engine.summary().total;
        setSettings((s) => {
            const isNewBest = s.bestRound == null || total > s.bestRound;
            setFinished({ engine, best: s.bestRound, isNewBest });
            if (isNewBest) void bridge().settings.save({ bestRound: total });
            return isNewBest ? { ...s, bestRound: total } : s;
        });
        setScreen('summary');
    }, []);

    async function acceptConsent() {
        const s = await save({ consentAccepted: true });
        route(s, keyStatus ?? { stored: false, encryptionAvailable: true });
    }

    async function removeKey() {
        await live.stop();
        setKeyStatus(await bridge().key.remove());
        setScreen('key');
    }

    async function withdrawConsent() {
        await live.stop();
        await save({ consentAccepted: false });
        setDeclined(false);
        setScreen('welcome');
    }

    async function deleteAll() {
        await live.stop();
        await bridge().deleteAll();
        const [s, k] = await Promise.all([bridge().settings.get(), bridge().key.status()]);
        setSettings(s); setKeyStatus(k); setFinished(null);
        setScreen('welcome');
    }

    const inGame = screen === 'check' || screen === 'range' || screen === 'summary' || screen === 'settings';
    return (
        <div className={`app ${screen === 'range' ? 'full' : ''}`}>
            <header className="topbar">
                <div className="topbar-left">
                    <div className="wordmark">Still<span>.</span></div>
                    {inGame && screen !== 'range' && (
                        <nav className="nav" aria-label="Main">
                            <button className={`nav-btn ${screen === 'check' || screen === 'summary' ? 'active' : ''}`} onClick={() => setScreen(finished ? 'summary' : 'check')}>Range</button>
                            <button className={`nav-btn ${screen === 'settings' ? 'active' : ''}`} onClick={() => setScreen('settings')}>Settings</button>
                        </nav>
                    )}
                    {screen === 'range' && <button className="nav-btn" onClick={() => { void live.stop(); setScreen('check'); }}>Leave round</button>}
                </div>
                <div className="topbar-right">
                    {settings.bestRound != null && <span className="muted small">Best {settings.bestRound}</span>}
                    <span className={`pill ${cameraOn ? 'on' : ''}`} data-testid="camera-pill"><span className="dot" />{cameraOn ? 'Camera on' : 'Camera off'}</span>
                    {cameraOn && <button className="btn" onClick={() => void live.stop()} title="Esc">Stop camera</button>}
                </div>
            </header>
            <main className={screen === 'range' ? 'page-full' : 'page'}>
                {fatal && <p className="notice error">Still could not start: {fatal}</p>}
                {screen === 'welcome' && <Welcome onAccept={() => void acceptConsent()} declined={declined} onDecline={() => setDeclined(true)} />}
                {screen === 'key' && <KeySetup status={keyStatus} onSaved={() => void (async () => { setKeyStatus(await bridge().key.status()); setScreen('check'); })()} />}
                {screen === 'check' && (
                    <CameraCheck
                        fastExposure={settings.fastExposure}
                        onFastExposure={(on) => void save({ fastExposure: on })}
                        onReady={() => { setRound((r) => r + 1); setScreen('range'); }}
                    />
                )}
                {screen === 'range' && (
                    <Range
                        key={round}
                        coachGlow={settings.coachGlow}
                        reducedMotion={settings.reducedMotion}
                        fastExposure={settings.fastExposure}
                        onToggleGlow={toggleGlow}
                        onDone={roundDone}
                        onBack={() => setScreen('check')}
                    />
                )}
                {screen === 'summary' && finished && (
                    <Summary
                        engine={finished.engine}
                        best={finished.best}
                        isNewBest={finished.isNewBest}
                        onAgain={() => { setRound((r) => r + 1); setScreen('range'); }}
                        onSettings={() => setScreen('settings')}
                    />
                )}
                {screen === 'settings' && (
                    <SettingsScreen
                        settings={settings}
                        onChange={(p) => void save(p)}
                        onCameraCheck={() => setScreen('check')}
                        onReplaceKey={() => { void live.stop(); setScreen('key'); }}
                        onRemoveKey={() => void removeKey()}
                        onDeleteAll={() => void deleteAll()}
                        onWithdrawConsent={() => void withdrawConsent()}
                    />
                )}
            </main>
        </div>
    );
}
