// Canvas drawing for the range. Pure functions of a view state, so the self-test and
// the summary can reuse them. 1 sight unit = the target radius.
import type { Arrow, Phase } from '../../game/engine';
import type { SightPoint } from '../../signal';

export const C = {
    skyTop: '#151a24', skyLow: '#2a2431', ground: '#14161b', groundLine: '#262a33',
    ring: ['#e9e4d8', '#e9e4d8', '#2b2f38', '#2b2f38', '#3d6fa8', '#3d6fa8', '#c8574d', '#c8574d', '#f2b544', '#f2b544'],
    ink: '#eceef0', quiet: '#9aa3ad', amber: '#f2b544', dark: '#0f1116',
};

export interface Flight { start: number; arrow?: Arrow; from: { x: number; y: number } }

export interface RangeView {
    w: number; h: number; now: number;
    phase: Phase;
    warmup: number;
    sight?: SightPoint;
    glow: boolean;
    coachGlow: boolean;
    landed: Arrow[];
    flight: Flight | null;
    reducedMotion: boolean;
    breathe: boolean;
}

export function geometry(w: number, h: number) {
    const R = Math.min(w * 0.28, h * 0.31);
    return { cx: w * 0.5, cy: h * 0.545, R };
}

export function drawTarget(g: CanvasRenderingContext2D, cx: number, cy: number, R: number) {
    for (let i = 0; i < 10; i++) {
        const r = R * (1 - i / 10);
        g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2);
        g.fillStyle = C.ring[i]!; g.fill();
        g.lineWidth = Math.max(1, R / 220); g.strokeStyle = 'rgba(15,17,22,0.55)'; g.stroke();
    }
    g.beginPath(); g.moveTo(cx - 5, cy); g.lineTo(cx + 5, cy); g.moveTo(cx, cy - 5); g.lineTo(cx, cy + 5);
    g.strokeStyle = 'rgba(15,17,22,0.6)'; g.lineWidth = 1; g.stroke();
}

export function drawArrowHit(g: CanvasRenderingContext2D, x: number, y: number, size: number, label?: string) {
    // Shaft pointing back toward the archer (down and slightly right), with fletching.
    g.save();
    g.strokeStyle = '#1a1c22'; g.lineWidth = Math.max(2, size * 0.22); g.lineCap = 'round';
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + size * 0.9, y + size * 1.6); g.stroke();
    g.strokeStyle = C.amber; g.lineWidth = Math.max(2, size * 0.18);
    g.beginPath(); g.moveTo(x + size * 0.7, y + size * 1.25); g.lineTo(x + size * 0.95, y + size * 1.7); g.stroke();
    g.beginPath(); g.arc(x, y, Math.max(2.5, size * 0.28), 0, Math.PI * 2); g.fillStyle = '#111'; g.fill();
    if (label) {
        g.font = `600 ${Math.max(11, size * 0.9)}px Inter Variable, sans-serif`;
        g.fillStyle = C.ink; g.strokeStyle = 'rgba(0,0,0,0.7)'; g.lineWidth = 3;
        g.strokeText(label, x + size * 0.5, y - size * 0.5); g.fillText(label, x + size * 0.5, y - size * 0.5);
    }
    g.restore();
}

function drawBackdrop(g: CanvasRenderingContext2D, w: number, h: number) {
    const sky = g.createLinearGradient(0, 0, 0, h * 0.75);
    sky.addColorStop(0, C.skyTop); sky.addColorStop(1, C.skyLow);
    g.fillStyle = sky; g.fillRect(0, 0, w, h);
    g.fillStyle = C.ground; g.fillRect(0, h * 0.84, w, h * 0.16);
    g.fillStyle = C.groundLine; g.fillRect(0, h * 0.84, w, 2);
}

function drawStand(g: CanvasRenderingContext2D, cx: number, cy: number, R: number, h: number) {
    g.strokeStyle = '#3a3229'; g.lineWidth = R * 0.05; g.lineCap = 'round';
    g.beginPath();
    g.moveTo(cx - R * 0.55, cy + R * 0.7); g.lineTo(cx - R * 0.75, h * 0.86);
    g.moveTo(cx + R * 0.55, cy + R * 0.7); g.lineTo(cx + R * 0.75, h * 0.86);
    g.stroke();
}

function drawSight(g: CanvasRenderingContext2D, x: number, y: number, R: number, glow: boolean, dim: boolean) {
    const s = Math.max(14, R * 0.07);
    if (glow) {
        for (const [rr, a] of [[3.0, 0.10], [2.3, 0.16]] as const) {
            g.beginPath(); g.arc(x, y, s * rr, 0, Math.PI * 2); g.fillStyle = `rgba(242,181,68,${a})`; g.fill();
        }
        g.beginPath(); g.arc(x, y, s * 2.1, 0, Math.PI * 2);
        g.lineWidth = 6; g.strokeStyle = 'rgba(0,0,0,0.5)'; g.stroke();
        g.lineWidth = 3; g.strokeStyle = C.amber; g.stroke();
    }
    g.save();
    g.globalAlpha = dim ? 0.45 : 1;
    g.strokeStyle = 'rgba(0,0,0,0.55)'; g.lineWidth = 6; g.lineCap = 'round';
    const path = () => {
        g.beginPath(); g.arc(x, y, s, 0, Math.PI * 2);
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) { g.moveTo(x + dx * s * 0.45, y + dy * s * 0.45); g.lineTo(x + dx * s * 1.7, y + dy * s * 1.7); }
    };
    path(); g.stroke();
    g.strokeStyle = C.ink; g.lineWidth = 2.5; path(); g.stroke();
    g.restore();
}

/** Bow at the bottom: the string pulls back as the warm-up completes. */
function drawBow(g: CanvasRenderingContext2D, w: number, h: number, tension: number) {
    const cx = w * 0.5, base = h * 0.97, span = Math.min(w * 0.34, 380);
    const bend = 40 + 30 * tension;
    g.save();
    g.strokeStyle = '#6b5236'; g.lineWidth = 9; g.lineCap = 'round';
    g.beginPath(); g.moveTo(cx - span / 2, base); g.quadraticCurveTo(cx, base - bend * 2.2, cx + span / 2, base); g.stroke();
    g.strokeStyle = 'rgba(236,238,240,0.85)'; g.lineWidth = 1.5;
    g.beginPath(); g.moveTo(cx - span / 2, base); g.lineTo(cx, base + 4 + 26 * tension); g.lineTo(cx + span / 2, base); g.stroke();
    g.restore();
}

export function drawRange(g: CanvasRenderingContext2D, v: RangeView) {
    const { w, h } = v;
    const { cx, cy, R } = geometry(w, h);
    drawBackdrop(g, w, h);
    drawStand(g, cx, cy, R, h);
    drawTarget(g, cx, cy, R);
    for (const a of v.landed) drawArrowHit(g, cx + a.x * R, cy - a.y * R, R * 0.045);

    const tension = v.phase === 'warmup' ? v.warmup : 1;
    drawBow(g, w, h, tension);

    if (v.flight) {
        const f = v.flight;
        const p = Math.min(1, (v.now - f.start) / (v.reducedMotion ? 120 : 500));
        const tx = f.arrow ? cx + f.arrow.x * R : cx + f.from.x * R;
        const ty = f.arrow ? cy - f.arrow.y * R : cy - f.from.y * R;
        const sx = w * 0.5, sy = h * 0.95;
        const x = sx + (tx - sx) * p, y = sy + (ty - sy) * p - Math.sin(p * Math.PI) * h * 0.05;
        const size = (1 - p) * R * 0.12 + R * 0.03;
        g.save();
        g.strokeStyle = C.ink; g.lineWidth = Math.max(2, size * 0.25); g.lineCap = 'round';
        g.beginPath(); g.moveTo(x, y); g.lineTo(x + (sx - tx) * 0.04 * (1 - p), y + size * 2.4); g.stroke();
        g.restore();
    }

    if (v.sight) {
        const sx = cx + v.sight.x * R, sy = cy - Math.max(-1.6, Math.min(1.6, v.sight.y)) * R;
        drawSight(g, sx, sy, R, v.coachGlow && v.glow && v.phase === 'aiming', v.phase !== 'aiming');
    }
}

/** Slim breath meter on the right: where the sight sits vertically. */
export function drawBreathMeter(g: CanvasRenderingContext2D, x: number, top: number, height: number, y: number | undefined, glow: boolean) {
    g.fillStyle = 'rgba(255,255,255,0.06)';
    g.fillRect(x - 4, top, 8, height);
    g.fillStyle = 'rgba(255,255,255,0.35)'; g.fillRect(x - 10, top + height / 2 - 1, 20, 2);
    if (y == null) return;
    const yy = top + height / 2 - Math.max(-1.6, Math.min(1.6, y)) / 1.6 * (height / 2);
    g.beginPath(); g.arc(x, yy, 7, 0, Math.PI * 2); g.fillStyle = glow ? C.amber : C.ink; g.fill();
}

/** Breath strip for one arrow: the sight's height before and after the click. */
export function drawStrip(g: CanvasRenderingContext2D, w: number, h: number, pts: SightPoint[], clickT: number, beforeUs = 4e6, afterUs = 1.5e6) {
    g.clearRect(0, 0, w, h);
    g.fillStyle = 'rgba(255,255,255,0.04)'; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(255,255,255,0.18)'; g.fillRect(0, h / 2, w, 1);
    const X = (t: number) => ((t - (clickT - beforeUs)) / (beforeUs + afterUs)) * w;
    const Y = (y: number) => h / 2 - Math.max(-1.2, Math.min(1.2, y)) / 1.2 * (h / 2 - 3);
    if (pts.length > 1) {
        g.beginPath();
        pts.forEach((p, i) => (i ? g.lineTo(X(p.t), Y(p.y)) : g.moveTo(X(p.t), Y(p.y))));
        g.strokeStyle = C.ink; g.lineWidth = 1.5; g.stroke();
    }
    g.fillStyle = C.amber; g.fillRect(X(clickT) - 1, 0, 2, h);
}

export interface CoachData {
    now: number;                          // SDK time of the newest point
    recent: { t: number; y: number; breath: number; glow: boolean; armed: boolean }[];
    shots: { t: number; score: number; void: boolean }[];
    pulse: number | null;
    resting: number | null;
    holdS: number;
    graceS: number;
    armed: boolean;
    settled: boolean;
    breathingRate: number | null;
    replay: boolean;
}

/** Coach view: the last 10 s of breath, the settled moments, the pulse and each shot. */
export function drawCoach(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, d: CoachData) {
    const span = 10e6;
    g.save();
    g.fillStyle = 'rgba(15,17,22,0.86)'; g.strokeStyle = 'rgba(255,255,255,0.14)'; g.lineWidth = 1;
    g.beginPath(); g.roundRect(x, y, w, h, 10); g.fill(); g.stroke();
    const px = x + 12, pw = w - 24, py = y + 30, ph = h - 70;
    g.font = '600 12px Inter Variable, sans-serif'; g.fillStyle = C.quiet;
    g.fillText('COACH VIEW · last 10 s of breath · amber = settled (C to hide)', px, y + 19);
    const X = (t: number) => px + ((t - (d.now - span)) / span) * pw;
    const Y = (v: number) => py + ph / 2 - (Math.max(-2, Math.min(2, v)) / 2) * (ph / 2);
    // Bands: settled (glow) moments.
    let bandStart: number | null = null;
    const pts = d.recent.filter((p) => p.t >= d.now - span);
    for (const p of pts) {
        if (p.glow && bandStart == null) bandStart = p.t;
        if (!p.glow && bandStart != null) { g.fillStyle = 'rgba(242,181,68,0.18)'; g.fillRect(X(bandStart), py, X(p.t) - X(bandStart), ph); bandStart = null; }
    }
    if (bandStart != null) { g.fillStyle = 'rgba(242,181,68,0.18)'; g.fillRect(X(bandStart), py, X(d.now) - X(bandStart), ph); }
    g.fillStyle = 'rgba(255,255,255,0.18)'; g.fillRect(px, py + ph / 2, pw, 1);
    if (pts.length > 1) {
        g.beginPath();
        pts.forEach((p, i) => (i ? g.lineTo(X(p.t), Y(p.breath)) : g.moveTo(X(p.t), Y(p.breath))));
        g.strokeStyle = C.ink; g.lineWidth = 2; g.stroke();
    }
    for (const s of d.shots) {
        if (s.t < d.now - span) continue;
        g.fillStyle = C.amber; g.fillRect(X(s.t) - 1, py, 2, ph);
        g.font = '600 11px Inter Variable, sans-serif';
        g.fillText(s.void ? 'void' : String(s.score), X(s.t) + 4, py + 12);
    }
    g.font = '11px Inter Variable, sans-serif'; g.fillStyle = C.quiet;
    g.fillText('breath in ↑', px, py - 2);
    // Status line.
    const bits = [
        `Bow arm: ${d.settled ? 'settled' : d.armed ? 'settling' : 'needs a breath out'}`,
        `Still for ${d.holdS.toFixed(1)} s of ${d.graceS}`,
        d.breathingRate != null ? `Breathing ${Math.round(d.breathingRate)}/min` : 'Breathing rate: waiting',
        d.pulse != null ? `Pulse ${Math.round(d.pulse)}/min${d.resting != null ? ` (resting ${Math.round(d.resting)})` : ''}` : d.replay ? 'Pulse: not in this recording' : 'Pulse: waiting',
    ];
    g.font = '13px Inter Variable, sans-serif'; g.fillStyle = C.ink;
    g.fillText(bits.join('   ·   '), px, y + h - 14);
    g.restore();
}
