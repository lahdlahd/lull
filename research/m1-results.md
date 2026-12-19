# M1 — signal core results (15 Dec 2026)

Pure TypeScript, no camera or UI. Everything below is replayed from Joel's own M0 recordings (15 Dec).

| Check | Result |
|---|---|
| `npm run check` (typecheck + 13 tests) | all pass |
| Sight still in the pause vs any moment (median distance from centre) | pause ≤ 0.5 × any moment — pass |
| Shooting in the pause vs at random | pause beats random by ≥ 2 points, 0 misses — pass |
| Shooting mid breath-in | worse than random — pass (breathing in is punished) |
| "Steady" glow | on for ≥ 60 % of the hold in ≥ 14/20 breaths; almost never at the top of a breath |
| Sight ready after start | < 10 s |
| Resting pulse from SDK (heart recording) | in 60–95/min band — pass |
| Late-click rule | a shot whose moment has no data waits up to 1 s, then uses the newest point and is marked late |

Review video: `still-m1-replay-v1.mp4` (66 s, breaths 4–9 of the paced session).

In that clip: average score if shot at any moment 6.0; while the glow is on 8.7.
