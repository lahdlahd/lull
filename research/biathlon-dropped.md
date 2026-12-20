# Biathlon: built, tested live, dropped (20 Dec 2026)

Idea: 20 jumping jacks, sit, 5 arrows; the bow shakes more while the SDK pulse is above
the player's resting pulse (measured in a 30 s warm-up), and steadies as it falls.

Two live rounds on Joel's Dell (files in `research/live/biathlon-*`):

| | Round 1 (20 jumping jacks) | Round 2 (about 40 fast jumping jacks, 30 s) |
|---|---|---|
| Stable pulse during 30 s warm-up | 69 → 86 → 73 while sitting still | none (first stable reading at 78 s) |
| First stable reading back in the chair | about 13 s after sitting: 68–75 | 78–84 |
| Rest of the round | 61–90 | 76–89, settling around 80 |

After hard exercise a real pulse is well over 100 and falls over a minute or two. The SDK
pulse showed neither the rise nor the recovery, and wobbled about ±8 at rest, so the
pulse shake never switched on. Biathlon was removed; pulse is still shown in the coach view
and slightly widens the sway in Range.

Also seen only in Biathlon (long waits between arrows): 10–20 s stretches with no breathing
data, SDK code "face too high" / "chest not visible", after the player shifted in the chair.
Still now names every SDK framing code on screen.
