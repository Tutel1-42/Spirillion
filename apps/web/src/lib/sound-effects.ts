"use client";

import { useCallback, useEffect, useState } from "react";
import type { RarityTier } from "@spirillion/shared";

export type SoundEffectType =
  | "click"
  | "promptEnter"
  | "valid"
  | "suggestion"
  | "error"
  | "missed"
  | "victory";

export interface SoundSettings {
  volume: number; // 0..100
  muted: boolean;
}

export const DEFAULT_SOUND_SETTINGS: SoundSettings = {
  volume: 60,
  muted: false,
};

const STORAGE_KEY = "spirillion.sound_settings.v1";
const SOUND_UPDATED_EVENT = "spirillion:sound-updated";
const MAX_MASTER_GAIN = 0.35;

export function clampVolume(value: number): number {
  if (!Number.isFinite(value)) {
    return DEFAULT_SOUND_SETTINGS.volume;
  }
  return Math.min(100, Math.max(0, Math.round(value)));
}

export function getEffectiveGain(settings: SoundSettings): number {
  if (settings.muted) {
    return 0;
  }
  const vol = clampVolume(settings.volume);
  if (vol <= 0) {
    return 0;
  }
  return (vol / 100) * MAX_MASTER_GAIN;
}

export function readSoundSettings(): SoundSettings {
  if (typeof window === "undefined") {
    return DEFAULT_SOUND_SETTINGS;
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return DEFAULT_SOUND_SETTINGS;
    }
    const parsed = JSON.parse(raw) as Partial<SoundSettings>;
    return {
      volume:
        typeof parsed.volume === "number"
          ? clampVolume(parsed.volume)
          : DEFAULT_SOUND_SETTINGS.volume,
      muted: typeof parsed.muted === "boolean" ? parsed.muted : false,
    };
  } catch {
    return DEFAULT_SOUND_SETTINGS;
  }
}

export function saveSoundSettings(next: SoundSettings): SoundSettings {
  const sanitized: SoundSettings = {
    volume: clampVolume(next.volume),
    muted: Boolean(next.muted),
  };
  if (typeof window === "undefined") {
    return sanitized;
  }
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(sanitized));
    window.dispatchEvent(new CustomEvent(SOUND_UPDATED_EVENT));
  } catch {
    // Ignore storage quota errors in restricted environments.
  }
  return sanitized;
}

export function useSoundSettings() {
  const [settings, setSettingsState] = useState<SoundSettings>(
    DEFAULT_SOUND_SETTINGS,
  );
  const [hydrated, setHydrated] = useState(false);

  const refresh = useCallback(() => {
    setSettingsState(readSoundSettings());
  }, []);

  useEffect(() => {
    refresh();
    setHydrated(true);

    const handleUpdate = () => refresh();
    window.addEventListener(SOUND_UPDATED_EVENT, handleUpdate);
    window.addEventListener("storage", handleUpdate);
    return () => {
      window.removeEventListener(SOUND_UPDATED_EVENT, handleUpdate);
      window.removeEventListener("storage", handleUpdate);
    };
  }, [refresh]);

  const setVolume = useCallback((volume: number) => {
    const current = readSoundSettings();
    const clamped = clampVolume(volume);
    const updated = saveSoundSettings({
      volume: clamped,
      muted: clamped === 0 ? true : false,
    });
    if (current.volume !== updated.volume || current.muted !== updated.muted) {
      setSettingsState(updated);
    }
  }, []);

  const setMuted = useCallback((muted: boolean) => {
    const current = readSoundSettings();
    const updated = saveSoundSettings({
      volume: !muted && current.volume === 0 ? DEFAULT_SOUND_SETTINGS.volume : current.volume,
      muted,
    });
    setSettingsState(updated);
  }, []);

  const toggleMuted = useCallback(() => {
    const current = readSoundSettings();
    const nextMuted = !current.muted;
    const updated = saveSoundSettings({
      volume:
        !nextMuted && current.volume === 0
          ? DEFAULT_SOUND_SETTINGS.volume
          : current.volume,
      muted: nextMuted,
    });
    setSettingsState(updated);
  }, []);

  return {
    settings,
    setVolume,
    setMuted,
    toggleMuted,
    hydrated,
  };
}

let sharedAudioContext: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") {
    return null;
  }
  if (sharedAudioContext) {
    if (sharedAudioContext.state === "suspended") {
      void sharedAudioContext.resume().catch(() => undefined);
    }
    return sharedAudioContext;
  }
  const AudioCtx =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!AudioCtx) {
    return null;
  }
  try {
    sharedAudioContext = new AudioCtx();
    return sharedAudioContext;
  } catch {
    return null;
  }
}

function scheduleTone(
  ctx: AudioContext,
  opts: {
    freq: number;
    endFreq?: number;
    type?: OscillatorType;
    startOffsetSec?: number;
    durationSec: number;
    gain: number;
  },
): void {
  const start = ctx.currentTime + (opts.startOffsetSec ?? 0);
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();

  osc.type = opts.type ?? "triangle";
  osc.frequency.setValueAtTime(opts.freq, start);
  if (opts.endFreq !== undefined) {
    osc.frequency.exponentialRampToValueAtTime(
      Math.max(20, opts.endFreq),
      start + opts.durationSec,
    );
  }

  amp.gain.setValueAtTime(0.0001, start);
  amp.gain.linearRampToValueAtTime(opts.gain, start + 0.01);
  amp.gain.exponentialRampToValueAtTime(0.0001, start + opts.durationSec);

  osc.connect(amp);
  amp.connect(ctx.destination);

  osc.start(start);
  osc.stop(start + opts.durationSec + 0.02);
}

/**
 * Plays a synthesized Web Audio sound effect respecting the player's saved
 * volume and mute settings. Safely no-ops during SSR or when muted.
 */
export function playSoundEffect(
  effect: SoundEffectType,
  options?: {
    rarityTier?: RarityTier;
    settings?: SoundSettings;
  },
): void {
  const settings = options?.settings ?? readSoundSettings();
  const master = getEffectiveGain(settings);
  if (master <= 0) {
    return;
  }

  const ctx = getAudioContext();
  if (!ctx) {
    return;
  }

  switch (effect) {
    case "click": {
      scheduleTone(ctx, {
        freq: 520,
        endFreq: 340,
        type: "triangle",
        durationSec: 0.045,
        gain: master * 0.42,
      });
      break;
    }
    case "promptEnter": {
      scheduleTone(ctx, {
        freq: 392, // G4
        type: "sine",
        startOffsetSec: 0,
        durationSec: 0.14,
        gain: master * 0.5,
      });
      scheduleTone(ctx, {
        freq: 587.33, // D5
        type: "triangle",
        startOffsetSec: 0.07,
        durationSec: 0.18,
        gain: master * 0.55,
      });
      break;
    }
    case "valid": {
      const tier = options?.rarityTier ?? "common";
      const notes =
        tier === "ancient"
          ? [523.25, 659.25, 783.99, 1046.5] // C5 E5 G5 C6
          : tier === "rare"
            ? [493.88, 659.25, 987.77] // B4 E5 B5
            : tier === "uncommon"
              ? [440, 554.37, 659.25] // A4 C#5 E5
              : [440, 587.33]; // A4 D5
      notes.forEach((freq, idx) => {
        scheduleTone(ctx, {
          freq,
          type: tier === "ancient" ? "sine" : "triangle",
          startOffsetSec: idx * 0.065,
          durationSec: 0.22 + idx * 0.03,
          gain: master * 0.65,
        });
      });
      break;
    }
    case "suggestion": {
      scheduleTone(ctx, {
        freq: 466.16,
        type: "sine",
        startOffsetSec: 0,
        durationSec: 0.09,
        gain: master * 0.4,
      });
      scheduleTone(ctx, {
        freq: 554.37,
        type: "sine",
        startOffsetSec: 0.06,
        durationSec: 0.11,
        gain: master * 0.42,
      });
      break;
    }
    case "error": {
      scheduleTone(ctx, {
        freq: 190,
        endFreq: 130,
        type: "sawtooth",
        durationSec: 0.12,
        gain: master * 0.32,
      });
      break;
    }
    case "missed": {
      scheduleTone(ctx, {
        freq: 330,
        type: "triangle",
        startOffsetSec: 0,
        durationSec: 0.13,
        gain: master * 0.45,
      });
      scheduleTone(ctx, {
        freq: 246.94,
        type: "triangle",
        startOffsetSec: 0.09,
        durationSec: 0.18,
        gain: master * 0.42,
      });
      break;
    }
    case "victory": {
      const chord = [523.25, 659.25, 783.99, 1046.5];
      chord.forEach((freq, idx) => {
        scheduleTone(ctx, {
          freq,
          type: "triangle",
          startOffsetSec: idx * 0.08,
          durationSec: 0.38,
          gain: master * 0.62,
        });
      });
      break;
    }
  }
}
