# Still — Milestone 0 results (15 Dec 2026)

Dell Latitude 5320, Windows 11, built-in webcam at 640×480, 30 fps with fast exposure (manual 31 ms) and a lamp in front.
SmartSpectra Node SDK 3.5.0, telemetry off. Logs (numbers only, no images) are in `fixtures/`.

| Signal | Result | Decision |
|---|---|---|
| Chest breathing trace | Behaves like a high-passed signal (time constant about 1.6–2 s): it moves with the chest, then glides back to its middle within 2–3 s of stillness. A sight driven directly by it sits at a median 0.08 of a full sway late in the pause after breathing out, vs 0.33 at a random moment and 0.55 mid breath-in (20 paced breaths, 160 samples each). | **Core mechanic.** Sight height = centred chest trace; score = sight position at the click. |
| Exhale-pause detector (stillness after a downward stroke) | 10/20 paced holds; about 7% false at the top of a breath | Used only for the optional coach glow; tune in M1 |
| Long holds (8 s) | Not visible in the trace, which settles once the chest is still | Breath-hold limit becomes a timer rule (still > 6 s → sway grows) |
| Pulse pressure trace peaks vs felt taps | 20/32 taps matched, 142 ms spread; peak rate 84/min vs SDK pulse 76/min | **Dropped** the per-beat jolt; pulse rate sets sway size |
| Pulse rate | Stable after 11–15 s, about 76/min. Wrist counts (12 and 42/min) and taps (32/min) were not reliable references. | Kept for Biathlon as change from the player's own resting value; re-checked with jumping jacks in M3 |
| Talking | Detected 60% of the time while talking, 53% while quiet | **Dropped** |
| Everything requested at once | 29 frames/s reached the SDK for 1.5 min, no stop | Game requests chest trace, breathing rate and pulse only |
| Frame rate | First sessions stopped with `kSustainedLowFrameRate` (CPU load with all metrics; then dusk halving the camera to 15 fps). Fixed with fewer metrics, a 24 fps minimum and capped exposure. | Camera check refuses < 20 fps; fast exposure on by default when supported |
| Framing | "Chest not visible" 16–43% of the time (worst with a hand at the wrist) | Camera check coaches head + upper chest; rounds pause while the chest is not visible |
| Delivery delay | 30–40 ms typical (p90 55 ms) after the fastest message | Score each shot against the trace at the click's timestamp |
