---
title: "Lull: same breath, same bow — only the timing changed"
tags: devchallenge, presagechallenge, gamedev, javascript
---

*This is a submission for the [Presage SmartSpectra SDK Challenge: Round Two](https://dev.to/challenges/presage-2026-12-09).*

> **Try it in 60 seconds, no camera, no API key:** start Lull and click **Play against Joel's breathing**. You shoot ten arrows against my real recorded breath. Can you beat my **[JOEL_REPLAY]**? A first-time tester got 56. Clicking blindly gets about 40.

## Same breath, same bow. Only the timing changed.

Before the game, the experiment. Every number below comes from rounds saved with Lull's **Save round data** button and replayed through the same scoring code in the repo's tests.

| Test | Score |
|---|---|
| My live round, releasing in the pause after breathing out | **83 / 100** |
| My next live round, releasing at random moments | **57 / 100** |
| My 19 Dec live round: my own release times | **8.0 points per arrow** |
| The *same breathing*, replayed with clicks every 3.3 s that ignore it | **4.8 points per arrow** |
| Sky, first time ever playing (replay mode): arrows released in the lull | **8.0 per arrow** |
| Sky: arrows released outside it | **4.0 per arrow** |

The timing of the release decides the score. That's the whole game.

## What I Built

**Lull** is a desktop archery game you aim with your breath.

Real archers release in the natural pause after they breathe out, the moment the body is quietest. Lull turns that into the game:

- **Breathe in** and the sight rises. **Breathe out** and it falls.
- After a clear breath out, the bow arm **settles**. That's the lull. Release with **Space** or a click.
- **One arrow per breath.** A release uses up that breath out; the next arrow needs a new one.
- **Hold still too long** (more than 4 seconds) and the bow starts to shake. Breathe again.
- Ten arrows a round. The summary shows where each arrow landed and your breath in the 4 seconds before each release.

Another entry this round, Exhale Archer, also aims with breathing and fires on a blink. Lull's focus is different: one arrow per breath, a hold limit, and a controlled test showing that *choosing the moment* is the skill.

## Demo

[DEMO_VIDEO]

The video shows me playing live on my webcam with the coach view on: the breath trace, breathing rate and pulse all come straight from SmartSpectra.

## Code

[REPO_LINK] — setup steps are in the README (tested on Windows 11 with Node.js LTS; live play needs your own SmartSpectra API key, replay mode needs none).

## How It Responds to Human Signals

Lull asks SmartSpectra for three metrics and uses the SDK's validation status:

| Signal | What Lull does with it |
|---|---|
| **Chest breathing trace** | Moves the sight. Lull scales it to your own breathing range during a 20-second warm-up ("stringing the bow"). A downward stroke followed by stillness is the lull. |
| **Breathing rate** | Shown live in the coach view. |
| **Pulse rate** | A pulse well above your resting value (measured in the warm-up) slightly widens the sway. Shown in the coach view. |
| **Validation status** | Every SDK code becomes a plain hint ("Your face is too high in the picture. Sit lower or tilt the screen down."). If the SDK can't see your chest for 1.5 seconds, the round pauses and a shot taken then doesn't count. |

**Scoring on the SDK's clock.** When you press Space, Lull converts that moment to SDK time and scores the arrow where the sight was *at that instant*, waiting up to a second for the data to arrive. A late or dropped frame never changes a score.

**Coach view** (press **C**): your last 10 seconds of breath with the settled moments shaded, plus breathing rate, pulse and how long you've been still.

### What didn't work

- **An early version was too easy.** The SDK's chest trace shows *movement*: it drifts back to the middle within 2–3 seconds of stillness. That build let the sight settle whenever the chest was still, and normal breathing is still most of the time. Releasing at random scored **95**. The fix was "one arrow per breath": the bow only settles after a clear breath out, and a shot uses it up. Random then dropped to 57.
- **Biathlon (cut).** Twenty jumping jacks, then shoot while your pulse comes down. Over two rounds, the SDK pulse wobbled about ±8 at rest, gave no reading during one warm-up, and read about 80 straight after 40 hard jumping jacks. It never showed the rise, so the pulse shake never switched on. I removed the mode rather than ship something that doesn't respond.
- **A heartbeat "jolt" on each beat (cut in testing).** The pressure trace's peaks matched only 20 of my 32 tapped beats.
- **Hardware matters.** On a laptop running on battery in a backlit room, or while recording the full screen, the SDK stopped for low frame rate. Plug in, light your face, and record just the window.

## Prize Categories

- **Best Game or Interactive Experience**
- **Best Accessibility or Wellbeing Use:** the whole game is played with one key or one click, there's a reduced-motion setting, the coach glow is optional and never affects scoring, every camera problem gets a plain-language hint, and replay mode works with no camera at all. Lull is a game; it makes no health claims.

## Consent and Data Handling

- **Consent first.** The camera stays off until you read what Lull reads (your chest moving, your pulse), what it never does, and what leaves your computer, and click **I understand, continue**. **Withdraw consent** in Settings returns you to that screen.
- **Camera only while you play.** It's on during the camera check, warm-up and rounds, with a visible **Camera on** pill. **Esc** or **Stop camera** turns it off anywhere.
- **No video is saved or sent by Lull.** Frames go only to the SmartSpectra SDK running inside the app.
- **What goes online:** the SDK contacts Presage with your API key to check it and your credits. SDK telemetry is turned **off** (`enableTelemetry: false`).
- **Stored on your computer:** your API key (encrypted with the operating system's secure storage), your settings and your best score. **Settings → Delete all my data** removes them.
- **Round data only when you ask.** **Save round data** writes a file of numbers (breath trace, pulse, SDK codes, shot times; no images) to your Downloads folder. Delete it like any other file.
- **Replay mode** plays my own breathing recording (numbers only), recorded and shared with my consent.
- **No AI services** are used by the app.
- **Not a health tool.** No diagnosis, no treatment, no health or fitness claims.
