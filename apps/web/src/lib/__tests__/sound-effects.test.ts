import { describe, expect, it } from "vitest";
import {
  clampVolume,
  DEFAULT_SOUND_SETTINGS,
  getEffectiveGain,
  playSoundEffect,
} from "../sound-effects";

describe("sound-effects helpers", () => {
  it("clamps volume to [0, 100] and falls back for non-finite values", () => {
    expect(clampVolume(60)).toBe(60);
    expect(clampVolume(-20)).toBe(0);
    expect(clampVolume(150)).toBe(100);
    expect(clampVolume(Number.NaN)).toBe(DEFAULT_SOUND_SETTINGS.volume);
  });

  it("computes effective gain monotonically and returns 0 when muted or at 0%", () => {
    expect(getEffectiveGain({ volume: 80, muted: true })).toBe(0);
    expect(getEffectiveGain({ volume: 0, muted: false })).toBe(0);

    const low = getEffectiveGain({ volume: 25, muted: false });
    const mid = getEffectiveGain({ volume: 60, muted: false });
    const max = getEffectiveGain({ volume: 100, muted: false });

    expect(low).toBeGreaterThan(0);
    expect(mid).toBeGreaterThan(low);
    expect(max).toBeGreaterThan(mid);
    expect(max).toBeLessThanOrEqual(0.35);
  });

  it("safely no-ops playSoundEffect in Node/SSR environments", () => {
    expect(() => playSoundEffect("click")).not.toThrow();
    expect(() => playSoundEffect("promptEnter")).not.toThrow();
    expect(() => playSoundEffect("valid", { rarityTier: "ancient" })).not.toThrow();
    expect(() => playSoundEffect("victory")).not.toThrow();
  });
});
