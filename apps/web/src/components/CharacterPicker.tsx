"use client";

import Image from "next/image";
import {
  CLIMBER_CHARACTERS,
  type ClimberCharacterId,
} from "@/lib/climber-character";

interface CharacterPickerProps {
  value: ClimberCharacterId;
  onChange: (id: ClimberCharacterId) => void;
  compact?: boolean;
  testIdPrefix?: string;
}

export function CharacterPicker({
  value,
  onChange,
  compact = false,
  testIdPrefix = "character-option",
}: CharacterPickerProps) {
  return (
    <div
      role="radiogroup"
      aria-label="Choose your Spire climber character"
      className={
        compact
          ? "grid grid-cols-3 gap-2"
          : "grid grid-cols-3 sm:grid-cols-6 gap-2"
      }
    >
      {CLIMBER_CHARACTERS.map((char) => {
        const isSelected = char.id === value;
        return (
          <button
            key={char.id}
            type="button"
            role="radio"
            aria-checked={isSelected}
            data-testid={`${testIdPrefix}-${char.id}`}
            onClick={() => onChange(char.id)}
            className={`group flex flex-col items-center justify-center gap-1.5 rounded-xl border px-2 py-2 transition-all cursor-pointer ${
              isSelected
                ? "border-[#d4af37] bg-[#d4af37]/15 text-[#f3ede0]"
                : "border-slate-800/90 bg-[#0b1019]/85 text-slate-400 hover:border-slate-600 hover:text-slate-200"
            }`}
            style={
              isSelected
                ? {
                    boxShadow: `0 0 14px ${char.accentHex}44`,
                  }
                : undefined
            }
          >
            <span
              className="relative flex items-center justify-center h-9 w-9 rounded-full border bg-[#090c12] overflow-hidden transition-transform group-hover:scale-105"
              style={{
                borderColor: isSelected ? char.accentHex : "rgba(148,163,184,0.28)",
              }}
            >
              <Image
                src={char.iconSrc}
                alt={char.name}
                width={32}
                height={32}
                unoptimized
                className="h-8 w-8 object-contain"
              />
            </span>
            <span className="text-[11px] font-medium leading-tight truncate max-w-full">
              {char.name}
            </span>
          </button>
        );
      })}
    </div>
  );
}
