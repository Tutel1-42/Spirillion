"use client";

import { useCallback, useEffect, useState } from "react";

export type ClimberCharacterId =
  | "ironclad"
  | "silent"
  | "defect"
  | "necrobinder"
  | "regent"
  | "fool";

export interface ClimberCharacterOption {
  id: ClimberCharacterId;
  name: string;
  iconSrc: string;
  accentHex: string;
}

export const DEFAULT_CLIMBER_CHARACTER: ClimberCharacterId = "ironclad";

export const CLIMBER_CHARACTERS: readonly ClimberCharacterOption[] = [
  {
    id: "ironclad",
    name: "Ironclad",
    iconSrc: "/icons/characters/ironclad.png",
    accentHex: "#ef4444",
  },
  {
    id: "silent",
    name: "Silent",
    iconSrc: "/icons/characters/silent.png",
    accentHex: "#22c55e",
  },
  {
    id: "defect",
    name: "Defect",
    iconSrc: "/icons/characters/defect.png",
    accentHex: "#38bdf8",
  },
  {
    id: "necrobinder",
    name: "Necrobinder",
    iconSrc: "/icons/characters/necrobinder.png",
    accentHex: "#a855f7",
  },
  {
    id: "regent",
    name: "Regent",
    iconSrc: "/icons/characters/regent.png",
    accentHex: "#f59e0b",
  },
  {
    id: "fool",
    name: "The Fool",
    iconSrc: "/icons/characters/fool.png",
    accentHex: "#ec4899",
  },
] as const;

const VALID_IDS = new Set<string>(CLIMBER_CHARACTERS.map((c) => c.id));
const STORAGE_KEY = "spirillion.climber_character.v1";
const CHARACTER_UPDATED_EVENT = "spirillion:character-updated";

export function isClimberCharacterId(
  value: unknown,
): value is ClimberCharacterId {
  return typeof value === "string" && VALID_IDS.has(value);
}

export function getClimberCharacter(
  id: ClimberCharacterId | string | undefined,
): ClimberCharacterOption {
  const found = CLIMBER_CHARACTERS.find((c) => c.id === id);
  return found ?? CLIMBER_CHARACTERS[0]!;
}

export function readClimberCharacter(): ClimberCharacterId {
  if (typeof window === "undefined") {
    return DEFAULT_CLIMBER_CHARACTER;
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (isClimberCharacterId(raw)) {
      return raw;
    }
  } catch {
    // Ignore storage errors in restricted environments.
  }
  return DEFAULT_CLIMBER_CHARACTER;
}

export function saveClimberCharacter(
  id: ClimberCharacterId,
): ClimberCharacterId {
  if (typeof window === "undefined") {
    return id;
  }
  try {
    window.localStorage.setItem(STORAGE_KEY, id);
    window.dispatchEvent(new CustomEvent(CHARACTER_UPDATED_EVENT));
  } catch {
    // Ignore storage quota errors in restricted environments.
  }
  return id;
}

export function useClimberCharacter() {
  const [characterId, setCharacterIdState] = useState<ClimberCharacterId>(
    DEFAULT_CLIMBER_CHARACTER,
  );
  const [hydrated, setHydrated] = useState(false);

  const refresh = useCallback(() => {
    setCharacterIdState(readClimberCharacter());
  }, []);

  useEffect(() => {
    refresh();
    setHydrated(true);

    const handleUpdate = () => refresh();
    window.addEventListener(CHARACTER_UPDATED_EVENT, handleUpdate);
    window.addEventListener("storage", handleUpdate);
    return () => {
      window.removeEventListener(CHARACTER_UPDATED_EVENT, handleUpdate);
      window.removeEventListener("storage", handleUpdate);
    };
  }, [refresh]);

  const setCharacterId = useCallback((nextId: ClimberCharacterId) => {
    const saved = saveClimberCharacter(nextId);
    setCharacterIdState(saved);
  }, []);

  return {
    characterId,
    character: getClimberCharacter(characterId),
    setCharacterId,
    hydrated,
  };
}
