import { useEffect, useMemo, useRef, useState } from 'react';
import { bridge, cleanError } from '../bridge';
import { DUEL } from '../../game/duel';
import { scoreWord, spreadWord, type RangeEngine } from '../../game/engine';
import { C, drawArrowHit, drawStrip, drawTarget } from '../range/draw';

interface Props { engine: RangeEngine; label: string; duel?: boolean; best: number | null; isNewBest: boolean; onAgain: () => void; onSettings: () => void }

function Strip({ engine, t }: { engine: RangeEngine; t: number }) {
    const ref = useRef<HTMLCanvasElement>(null);
    useEffect(() => {
        const c = ref.current;
        if (!c) return;
        const dpr = window.devicePixelRatio || 1;
        c.width = 220 * dpr; c.height = 40 * dpr;
        const g = c.getContext('2d')!;
        g.setTransform(dpr, 0, 0, dpr, 0, 0);
        drawStrip(g, 220, 40, engine.traceAround(t), t);
    }, [engine, t]);
    return <canvas ref={ref} className="strip" aria-hidden="true" />;
}

export function Summary({ engine, label, duel, best, isNewBest, onAgain, onSettings }: Props) {
    const s = useMemo(() => engine.summary(), [engine]);
    const [saved, setSaved] = useState<string | null>(null);

    async function saveRound() {
        try {
            const file = await bridge().saveRound(JSON.stringify({ meta: { app: 'lull', kind: 'range-round', saved: new Date().toISOString(), total: s.total }, events: engine.log }));
            setSaved(`Saved to ${file}`);
        } catch (e) { setSaved(`Could not save: ${cleanError(e)}`); }
    }
    const targetRef = useRef<HTMLCanvasElement>(null);

    useEffect(() => {
        const c = targetRef.current;
        if (!c) return;
        const size = 320, dpr = window.devicePixelRatio || 1;
        c.width = size * dpr; c.height = size * dpr;
        const g = c.getContext('2d')!;
        g.setTransform(dpr, 0, 0, dpr, 0, 0);
        g.fillStyle = C.dark; g.fillRect(0, 0, size, size);
        const R = size * 0.46;
        drawTarget(g, size / 2, size / 2, R);
        for (const a of s.arrows) if (!a.void) drawArrowHit(g, size / 2 + a.x * R, size / 2 - a.y * R, 9, String(a.n));
    }, [s]);

    useEffect(() => {
        const onKey = (e: KeyboardEvent) => { if (e.key === 'Enter') { e.preventDefault(); onAgain(); } };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [onAgain]);

    const f1 = (x: number | null) => (x == null ? '–' : x.toFixed(1));
    return (
        <div className="wide summary">
            <div className="summary-head">
                <div>
                    <div className="muted">{label} complete</div>
                    <div className="total" data-testid="round-total">{s.total}<span> / {s.max}</span></div>
                    <div className="muted">{isNewBest ? 'New best round' : best != null ? `Best round: ${best}` : ''}</div>
                </div>
                <div className="row">
                    <button className="btn primary" data-testid="again" onClick={onAgain}>Shoot another round</button>
                    <button className="btn" onClick={() => void saveRound()} title="Numbers only: breath trace, pulse and shot times. No video.">Save round data</button>
                    <button className="btn" onClick={onSettings}>Settings</button>
                </div>
            </div>
            {saved && <p className="hint">{saved}</p>}
            {duel && (
                <div className="duel" data-testid="duel">
                    <h2>Same breath, same bow</h2>
                    <p className="muted">Everyone below played this exact recording of Joel's breathing. Only the timing of the release changed.</p>
                    <table>
                        <tbody>
                            {[{ name: 'You', score: s.total, note: 'this round', you: true }, ...DUEL.filter((d) => d.score > 0).map((d) => ({ ...d, you: false }))]
                                .sort((a, b) => b.score - a.score)
                                .map((r) => (
                                    <tr key={r.name} className={r.you ? 'you' : ''}>
                                        <td>{r.name}</td>
                                        <td className="bar"><span style={{ width: `${r.score}%` }} /></td>
                                        <td className="num">{r.score}</td>
                                        <td className="muted small">{r.note}</td>
                                    </tr>
                                ))}
                        </tbody>
                    </table>
                </div>
            )}
            <div className="summary-grid">
                <div>
                    <canvas ref={targetRef} className="summary-target" aria-label="Where your arrows landed" role="img" />
                    <dl className="kv">
                        <dt>Grouping</dt><dd>{spreadWord(s.spread)}</dd>
                        <dt>Released in the steady moment</dt><dd>{s.glowShots} of {s.arrows.length - s.voided} arrows</dd>
                        <dt>Their average</dt><dd>{f1(s.glowMean)} points</dd>
                        <dt>Other arrows' average</dt><dd>{f1(s.otherMean)} points</dd>
                        {s.voided > 0 && (<><dt>Void (chest not seen)</dt><dd>{s.voided}</dd></>)}
                    </dl>
                </div>
                <div>
                    <table>
                        <thead><tr><th>#</th><th>Result</th><th>Your breath before the release</th></tr></thead>
                        <tbody>
                            {s.arrows.map((a) => (
                                <tr key={`${a.n}-${a.t}`} className={a.void ? 'void' : ''}>
                                    <td>{a.n}</td>
                                    <td>{scoreWord(a.score, a.void)}{!a.void && <span className="muted"> · {a.score}</span>}{a.glow && !a.void && <span className="tag">steady</span>}</td>
                                    <td><Strip engine={engine} t={a.t} /></td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                    <p className="hint">Each strip shows the sight's height over the 4 seconds before the release (amber line). A flat line at the middle means you released in the steady moment after breathing out.</p>
                </div>
            </div>
        </div>
    );
}
