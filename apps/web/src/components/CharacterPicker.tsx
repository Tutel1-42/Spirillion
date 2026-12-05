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
            className={`group flex flex-col items-center justify-center gap-1.5 rounded-md border px-2 py-2 transition-all cursor-pointer ${
              isSelected
                ? "border-[#ecc463] bg-gradient-to-b from-[#2f2411] to-[#161009] text-[#f2e7cf]"
                : "border-[#2a363e] bg-gradient-to-b from-[#172027] to-[#0c1015] text-[#96a3a8] hover:border-[#c89b3c]/60 hover:text-[#f2e7cf]"
            }`}
            style={{
              boxShadow: isSelected
                ? `0 0 0 1.5px #05070a, 0 0 14px ${char.accentHex}4d, inset 0 1px 0 rgba(236,196,99,0.35)`
                : "0 0 0 1.5px #05070a, inset 0 1px 0 rgba(56,189,248,0.12)",
            }}
          >
            <span
              className="relative flex items-center justify-center h-9 w-9 rounded-full border-2 bg-[#070a0e] overflow-hidden transition-transform group-hover:scale-105"
              style={{
                borderColor: isSelected ? char.accentHex : "#2c3942",
                boxShadow: "inset 0 2px 6px rgba(0,0,0,0.85)",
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
            <span className="text-[11px] font-semibold leading-tight truncate max-w-full">
              {char.name}
            </span>
          </button>
        );
      })}
    </div>
  );
}
