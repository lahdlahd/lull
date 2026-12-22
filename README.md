# Lull

**Archery you aim with your breath.** Your webcam and the [Presage SmartSpectra SDK](https://physiology.presagetech.com/) read your chest rising and falling. Breathe in and the sight rises, breathe out and it falls. After a clear breath out the bow arm settles: that's the lull. Release then.

Submission for the DEV × Presage SmartSpectra SDK Challenge, Round Two. Demo video: https://youtu.be/-bPbdYbPV_4

## Play with no camera and no API key: clone, install, start

```
git clone https://github.com/lahdlahd/lull.git
cd lull
npm install
npm start
```

On the welcome screen click **Play against Joel's breathing**. You shoot ten arrows against my real recorded breath (numbers only) and see your score next to mine, a first-time tester's and blind clicking's.

## Play live with your own breathing

You need a SmartSpectra API key from [physiology.presagetech.com](https://physiology.presagetech.com/).

1. `npm start`, read the consent screen, click **I understand, continue**.
2. Paste your API key. It's stored encrypted on your computer only.
3. **Turn on camera and check**: you need about 25 frames per second. Sit so your head and upper chest fill the box, with light in front of you.
4. **String the bow** (20-second warm-up), then shoot: breathe out, wait for **Steady**, press **Space** or click.

Keys: **Space** / **Enter** / click to shoot, **C** coach view, **G** coach glow, **Esc** camera off.

Tips: plug in the charger, close other heavy apps, and if you record your screen, record only the Lull window. The SDK stops if the frame rate drops too low.

## How it works

| SmartSpectra signal | Use |
|---|---|
| Chest breathing trace (`MetricType` 0) | Moves the sight; a downward stroke followed by stillness is the lull |
| Breathing rate (2) | Coach view |
| Pulse rate (15) | Slightly widens the sway when well above your resting value; coach view |
| Validation status | Plain-language framing hints; pauses the round and voids shots when the chest can't be seen for 1.5 s |

Every arrow is scored where the sight was at the moment of the click, converted to the SDK's own clock, so late or dropped frames never change a score.

## Code

- `src/signal/` — the signal core: clock sync, sight model, coach pause (glow), hold rule, shot judge. Pure TypeScript.
- `src/game/engine.ts` — a round: warm-up, ten arrows, voided shots, summary, numbers-only round log.
- `src/renderer/` — React UI and canvas range; `sensing/live.ts` runs the SDK, `sensing/replay.ts` plays a recording through the same events.
- `src/main/` — Electron main process, encrypted key store, settings.
- `test/` — 25 tests, run with `npm test`, including replays of real recorded rounds (`research/fixtures`, `research/live`).
- `research/` — probe results, the dropped Biathlon mode, tester notes.

Built on the SmartSpectra Electron pattern (`@smartspectra/node-sdk` 3.5.0).

## Privacy

No video is saved or sent by Lull. SDK telemetry is off. Stored locally: your encrypted key, settings and best score (Settings → Delete all my data). **Save round data** writes a numbers-only file only when you click it. Lull is a game and makes no health claims.

## License

MIT
