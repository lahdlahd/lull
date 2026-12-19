"""Render the M1 review video: Joel's recorded breathing moving Still's sight.
Usage: python3 render_replay.py replay.json out.mp4"""
import json, math, subprocess, sys
import cairocffi as cairo

data = json.load(open(sys.argv[1]))
out = sys.argv[2]
W, H, FPS = 1280, 720, 30
pts, raw, cues = data['pts'], data['raw'], data['cues']
DUR = pts[-1]['t']
AMBER = (0.94, 0.66, 0.17)
BG = (0.06, 0.065, 0.08)
INK = (0.94, 0.94, 0.95)
QUIET = (0.6, 0.62, 0.67)

def at(series, t, key):
    lo, hi = 0, len(series) - 1
    if t <= series[0]['t']: return series[0][key]
    if t >= series[hi]['t']: return series[hi][key]
    while hi - lo > 1:
        m = (lo + hi) // 2
        if series[m]['t'] <= t: lo = m
        else: hi = m
    a, b = series[lo], series[hi]
    f = (t - a['t']) / (b['t'] - a['t']) if b['t'] > a['t'] else 0
    return a[key] + (b[key] - a[key]) * f

def cue_at(t):
    cur = None
    for c in cues:
        if c['t'] <= t: cur = c
    return cur

LABEL = {'in': 'BREATHE IN', 'out': 'BREATHE OUT', 'hold': 'STAY STILL'}
CX, CY, R = 360, 390, 260   # target centre and radius (1 sight unit = R)

def text(ctx, s, x, y, size, color=INK, weight=cairo.FONT_WEIGHT_NORMAL, align='left'):
    ctx.select_font_face('Inter', cairo.FONT_SLANT_NORMAL, weight)
    ctx.set_font_size(size)
    ext = ctx.text_extents(s)
    if align == 'center': x -= ext[4] / 2
    if align == 'right': x -= ext[4]
    ctx.set_source_rgb(*color); ctx.move_to(x, y); ctx.show_text(s); ctx.new_path()
    return ext[4]

def frame(t):
    surf = cairo.ImageSurface(cairo.FORMAT_RGB24, W, H)
    ctx = cairo.Context(surf)
    ctx.set_source_rgb(*BG); ctx.paint()
    adv = text(ctx, 'Still', 40, 56, 30, INK, cairo.FONT_WEIGHT_BOLD)
    text(ctx, '.', 40 + adv, 56, 30, AMBER, cairo.FONT_WEIGHT_BOLD)
    text(ctx, "M1 replay: Joel's recorded breathing (15 Dec) moving the sight", 130, 54, 17, QUIET)
    # target
    ctx.new_path()
    for i in range(10, 0, -1):
        r = R * i / 10
        ctx.arc(CX, CY, r, 0, 2 * math.pi)
        ctx.set_source_rgb(*((0.16, 0.17, 0.2) if i % 2 else (0.11, 0.12, 0.14))); ctx.fill_preserve()
        ctx.set_source_rgba(1, 1, 1, 0.08); ctx.set_line_width(1); ctx.stroke()
    ctx.arc(CX, CY, R * 0.1, 0, 2 * math.pi); ctx.set_source_rgb(*AMBER); ctx.fill()
    # trail
    for k in range(30, 0, -1):
        tt = t - k / 30
        if tt < 0: continue
        x, y = at(pts, tt, 'x'), at(pts, tt, 'y')
        ctx.arc(CX + x * R, CY - y * R, 3, 0, 2 * math.pi)
        ctx.set_source_rgba(*INK, 0.25 * (1 - k / 30)); ctx.fill()
    x, y, g = at(pts, t, 'x'), at(pts, t, 'y'), at(pts, t, 'g') > 0.5
    px, py = CX + x * R, CY - y * R
    if g:
        for rr, a in ((46, 0.10), (34, 0.16), (24, 0.22)):
            ctx.arc(px, py, rr, 0, 2 * math.pi); ctx.set_source_rgba(*AMBER, a); ctx.fill()
    ctx.new_path(); ctx.set_source_rgb(*INK); ctx.set_line_width(3)
    ctx.arc(px, py, 16, 0, 2 * math.pi); ctx.stroke()
    for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
        ctx.move_to(px + dx * 8, py + dy * 8); ctx.line_to(px + dx * 26, py + dy * 26); ctx.stroke()
    ctx.new_path()
    # right panel
    c = cue_at(t)
    if c:
        left = max(0, c['t'] + c['d'] - t)
        text(ctx, LABEL.get(c['phase'], ''), 760, 170, 44, AMBER if c['phase'] == 'hold' else INK, cairo.FONT_WEIGHT_BOLD)
        text(ctx, f'{math.ceil(left)}', 760, 222, 26, QUIET)
    r = math.hypot(x, y)
    score = 0 if r >= 1 else 10 - int(r / 0.1)
    text(ctx, 'If the arrow left now', 760, 300, 18, QUIET)
    text(ctx, f'{score}', 760, 372, 64, AMBER if score >= 9 else INK, cairo.FONT_WEIGHT_BOLD)
    text(ctx, 'out of 10', 760 + (45 if score < 10 else 78), 372, 18, QUIET)
    text(ctx, 'STEADY  shoot now' if g else '', 760, 420, 20, AMBER, cairo.FONT_WEIGHT_BOLD)
    # strip: last 10 s of the raw chest trace with cue bands
    sx, sy, sw, sh = 700, 480, 540, 170
    ctx.rectangle(sx, sy, sw, sh); ctx.set_source_rgb(0.09, 0.095, 0.11); ctx.fill()
    for cc in cues:
        if cc['phase'] != 'hold': continue
        a, b = cc['t'], cc['t'] + cc['d']
        if b < t - 10 or a > t: continue
        x0 = sx + max(0, (a - (t - 10)) / 10) * sw; x1 = sx + min(1, (b - (t - 10)) / 10) * sw
        ctx.rectangle(x0, sy, x1 - x0, sh); ctx.set_source_rgba(*AMBER, 0.14); ctx.fill()
    seg = [p for p in raw if t - 10 <= p['t'] <= t]
    if len(seg) > 2:
        vs = [p['v'] for p in raw if t - 20 <= p['t'] <= t]
        lo, hi = min(vs), max(vs)
        ctx.set_source_rgb(*INK); ctx.set_line_width(2)
        for i, p in enumerate(seg):
            xx = sx + (p['t'] - (t - 10)) / 10 * sw
            yy = sy + sh - 12 - (p['v'] - lo) / ((hi - lo) or 1) * (sh - 24)
            (ctx.line_to if i else ctx.move_to)(xx, yy)
        ctx.stroke()
    text(ctx, 'Chest trace, last 10 s. Amber = the "stay still" cue Joel heard;', sx, sy + sh + 24, 14, QUIET)
    text(ctx, 'his chest follows about 0.7 s later.', sx, sy + sh + 42, 14, QUIET)
    text(ctx, 'Live signal recorded with the M0 probe; replayed through the M1 signal core.', 40, 690, 14, QUIET)
    return surf

proc = subprocess.Popen(['ffmpeg', '-loglevel', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'bgra', '-s', f'{W}x{H}', '-r', str(FPS), '-i', '-',
                         '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', out], stdin=subprocess.PIPE)
n = int(DUR * FPS)
for i in range(n):
    s = frame(i / FPS)
    proc.stdin.write(bytes(s.get_data()))
proc.stdin.close(); proc.wait()
print('frames', n)
