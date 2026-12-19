import { describe, expect, it } from 'vitest';
import { HoldRule, pulseFactor, restingPulse } from '../src/signal';
import { loadFixture } from './fixtures';

describe('pulse factor', () => {
    it('is 1 at or below resting, grows with pulse above it, and is capped', () => {
        expect(pulseFactor(70, 70)).toBe(1);
        expect(pulseFactor(60, 70)).toBe(1);
        expect(pulseFactor(77, 70)).toBeCloseTo(1.35, 5);
        expect(pulseFactor(140, 70)).toBe(2.2);
        expect(pulseFactor(null, 70)).toBe(1);
    });
    it('resting pulse comes from stable readings only (real heart recording, about 76/min)', () => {
        const r = restingPulse(loadFixture('heart-2026-12-15').pulse);
        expect(r).not.toBeNull();
        expect(r!).toBeGreaterThan(60);
        expect(r!).toBeLessThan(95);
        expect(restingPulse([{ v: 70, stable: false }])).toBeNull();
    });
});

describe('holding still too long', () => {
    it('adds no sway for 4 s, then grows fast, and resets when the chest moves', () => {
        const h = new HoldRule();
        let t = 0;
        for (; t <= 4e6; t += 33e3) expect(h.update(t, 0)).toBe(1);
        for (; t <= 6e6; t += 33e3) h.update(t, 0);
        expect(h.factor(t)).toBeGreaterThan(4.5);
        expect(h.shouldBreathe(t)).toBe(true);
        expect(h.update(t + 33e3, 1)).toBe(1);
        expect(h.shouldBreathe(t + 33e3)).toBe(false);
    });
});
