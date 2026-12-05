"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Archive,
  Calendar,
  Flame,
  HelpCircle,
  Sparkles,
  Volume1,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import {
  CATALOG_PATCH_VERSION,
  MAX_POINTS_PER_ROUND,
  MAX_TOTAL_SCORE,
  RARITY_META,
  RARITY_TIERS,
  ROUND_DURATION_MS,
  ROUNDS_PER_RUN,
} from "@spirillion/shared";
import { useClimberCharacter } from "@/lib/climber-character";
import { useLocalStats } from "@/lib/local-stats";
import { playSoundEffect, useSoundSettings } from "@/lib/sound-effects";
import { CharacterPicker } from "./CharacterPicker";
import { StsPanelCorners } from "./StsFrameDecor";
import { RARITY_STYLES } from "./rarity-ui";

export function SpireNavbar() {
  const pathname = usePathname();
  const { stats, hydrated } = useLocalStats();
  const { characterId, character, setCharacterId } = useClimberCharacter();
  const {
    settings: soundSettings,
    setVolume,
    toggleMuted,
  } = useSoundSettings();
  const [howToPlayOpen, setHowToPlayOpen] = useState(false);
  const [characterMenuOpen, setCharacterMenuOpen] = useState(false);
  const [volumeMenuOpen, setVolumeMenuOpen] = useState(false);
  const characterMenuRef = useRef<HTMLDivElement>(null);
  const volumeMenuRef = useRef<HTMLDivElement>(null);

  // Global tactile click sound for interactive buttons, links, and radios
  useEffect(() => {
    const handleDocumentClick = (event: MouseEvent) => {
      const target = event.target;
      if (!(target instanceof Element)) {
        return;
      }
      const interactive = target.closest(
        'button:not(:disabled), a[href], [role="radio"]',
      );
      if (!interactive) {
        return;
      }
      if (interactive.getAttribute("data-silent-click") === "true") {
        return;
      }
      playSoundEffect("click");
    };

    document.addEventListener("click", handleDocumentClick, true);
    return () => {
      document.removeEventListener("click", handleDocumentClick, true);
    };
  }, []);

  useEffect(() => {
    if (!howToPlayOpen && !characterMenuOpen && !volumeMenuOpen) {
      return;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setHowToPlayOpen(false);
        setCharacterMenuOpen(false);
        setVolumeMenuOpen(false);
      }
    };
    const handlePointerDown = (event: MouseEvent) => {
      if (
        characterMenuOpen &&
        characterMenuRef.current &&
        !characterMenuRef.current.contains(event.target as Node)
      ) {
        setCharacterMenuOpen(false);
      }
      if (
        volumeMenuOpen &&
        volumeMenuRef.current &&
        !volumeMenuRef.current.contains(event.target as Node)
      ) {
        setVolumeMenuOpen(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("mousedown", handlePointerDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("mousedown", handlePointerDown);
    };
  }, [howToPlayOpen, characterMenuOpen, volumeMenuOpen]);

  const VolumeIcon =
    soundSettings.muted || soundSettings.volume === 0
      ? VolumeX
      : soundSettings.volume <= 50
        ? Volume1
        : Volume2;

  const isDailyActive = pathname === "/";
  const isArchiveActive =
    pathname.startsWith("/archive") || pathname.startsWith("/play");

  return (
    <>
      <header className="sticky top-0 z-40 border-b-2 border-[#05070a] bg-[#080b10]/95 shadow-[0_1px_0_rgba(200,155,60,0.38),0_10px_28px_rgba(0,0,0,0.8)] backdrop-blur-md">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <Link
              href="/"
              className="flex items-center gap-2.5 group focus:outline-none"
            >
              <span className="h-8 w-8 rotate-45 rounded-[4px] bg-gradient-to-br from-[#3a2a12] via-[#1b140b] to-[#261116] border border-[#c89b3c]/75 flex items-center justify-center text-[#ecc463] shadow-[0_0_0_1.5px_#05070a,0_0_14px_rgba(200,155,60,0.28)] group-hover:border-[#ecc463] transition-colors shrink-0">
                <Sparkles className="w-4 h-4 -rotate-45" />
              </span>
              <span className="font-display sts-text-emboss text-lg sm:text-xl font-bold tracking-widest text-[#f2e7cf] group-hover:text-[#ecc463] transition-colors truncate">
                SPIRILLION
              </span>
            </Link>

            <span
              data-testid="beta-patch-badge"
              className="sts-badge inline-flex items-center rounded-md px-2.5 py-0.5 text-[11px] font-semibold tracking-wide text-[#ecc463] whitespace-nowrap"
            >
              Beta {CATALOG_PATCH_VERSION}
            </span>
          </div>

          <nav className="flex items-center gap-1.5 sm:gap-2">
            <Link
              href="/"
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 sm:px-3 py-1.5 text-xs sm:text-sm font-semibold transition-all ${
                isDailyActive
                  ? "bg-gradient-to-b from-[#332510] to-[#1a1308] text-[#ecc463] border border-[#c89b3c]/70 shadow-[0_0_0_1.5px_#05070a,inset_0_1px_0_rgba(236,196,99,0.25)]"
                  : "text-[#c7bca6] hover:text-[#f2e7cf] hover:bg-[#161f26] border border-transparent"
              }`}
            >
              <Calendar className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              <span>Daily</span>
            </Link>

            <Link
              href="/archive"
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 sm:px-3 py-1.5 text-xs sm:text-sm font-semibold transition-all ${
                isArchiveActive
                  ? "bg-gradient-to-b from-[#332510] to-[#1a1308] text-[#ecc463] border border-[#c89b3c]/70 shadow-[0_0_0_1.5px_#05070a,inset_0_1px_0_rgba(236,196,99,0.25)]"
                  : "text-[#c7bca6] hover:text-[#f2e7cf] hover:bg-[#161f26] border border-transparent"
              }`}
            >
              <Archive className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              <span>Archive</span>
            </Link>

            <div
              title={
                hydrated
                  ? `Daily Streak: ${stats.dailyStreak} | Best Score: ${stats.bestScore.toLocaleString()}`
                  : "Daily Streak"
              }
              className="hidden sm:inline-flex items-center gap-1.5 rounded-md border border-[#2a363e] bg-[#10161c] px-2.5 py-1.5 text-xs font-semibold text-[#f2e7cf] shadow-[0_0_0_1.5px_#05070a]"
            >
              <Flame
                className={`w-3.5 h-3.5 ${
                  stats.dailyStreak > 0 ? "text-[#ff6b4a]" : "text-[#68767d]"
                }`}
              />
              <span className="font-mono-tabular">
                {hydrated ? stats.dailyStreak : 0}
              </span>
            </div>

            <div ref={characterMenuRef} className="relative">
              <button
                type="button"
                data-testid="navbar-character-btn"
                onClick={() => setCharacterMenuOpen((open) => !open)}
                aria-label={`Climber character: ${character.name}`}
                aria-expanded={characterMenuOpen}
                title={`Climber: ${character.name} (click to switch)`}
                className="sts-btn-iron inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium cursor-pointer"
              >
                <span
                  className="flex items-center justify-center h-6 w-6 rounded-full border-2 bg-[#070a0e] overflow-hidden"
                  style={{ borderColor: character.accentHex }}
                >
                  <Image
                    src={character.iconSrc}
                    alt={character.name}
                    width={22}
                    height={22}
                    unoptimized
                    className="h-5 w-5 object-contain"
                  />
                </span>
              </button>

              {characterMenuOpen && (
                <div className="spire-panel absolute right-0 mt-2 w-64 rounded-lg p-3.5 shadow-2xl z-50">
                  <div className="mb-2 flex items-center justify-between">
                    <span className="font-display text-[11px] font-bold uppercase tracking-wider text-[#ecc463]">
                      Choose Climber
                    </span>
                    <span className="text-[11px] text-[#96a3a8]">
                      {character.name}
                    </span>
                  </div>
                  <CharacterPicker
                    value={characterId}
                    onChange={(next) => {
                      setCharacterId(next);
                      setCharacterMenuOpen(false);
                    }}
                    compact
                    testIdPrefix="navbar-character-option"
                  />
                </div>
              )}
            </div>

            <div ref={volumeMenuRef} className="relative">
              <button
                type="button"
                data-testid="navbar-volume-btn"
                onClick={() => setVolumeMenuOpen((open) => !open)}
                aria-label={`Sound volume: ${soundSettings.muted ? "Muted" : `${soundSettings.volume}%`}`}
                aria-expanded={volumeMenuOpen}
                title={
                  soundSettings.muted
                    ? "Sound muted (click to adjust)"
                    : `Sound volume: ${soundSettings.volume}%`
                }
                className="sts-btn-iron inline-flex items-center justify-center rounded-md p-1.5 cursor-pointer"
              >
                <VolumeIcon
                  className={`w-4 h-4 ${
                    soundSettings.muted || soundSettings.volume === 0
                      ? "text-[#68767d]"
                      : "text-[#ecc463]"
                  }`}
                />
              </button>

              {volumeMenuOpen && (
                <div
                  data-testid="volume-popover"
                  className="spire-panel absolute right-0 mt-2 w-60 rounded-lg p-3.5 shadow-2xl z-50 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-display text-[11px] font-bold uppercase tracking-wider text-[#ecc463]">
                      Sound Effects
                    </span>
                    <span className="font-mono-tabular text-xs font-semibold text-[#c7bca6]">
                      {soundSettings.muted ? "Muted" : `${soundSettings.volume}%`}
                    </span>
                  </div>

                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      data-testid="volume-mute-btn"
                      onClick={toggleMuted}
                      aria-label={soundSettings.muted ? "Unmute sound" : "Mute sound"}
                      className="sts-btn-iron rounded-md p-1.5 cursor-pointer shrink-0"
                    >
                      <VolumeIcon className="w-4 h-4" />
                    </button>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={5}
                      value={soundSettings.muted ? 0 : soundSettings.volume}
                      onChange={(e) => setVolume(Number(e.target.value))}
                      data-testid="volume-slider"
                      aria-label="Sound effects volume"
                      className="w-full accent-[#c89b3c] cursor-pointer"
                    />
                  </div>

                  <button
                    type="button"
                    data-testid="volume-test-btn"
                    data-silent-click="true"
                    onClick={() => playSoundEffect("promptEnter")}
                    className="sts-btn-iron w-full rounded-md px-3 py-1.5 text-xs font-semibold text-[#ecc463] cursor-pointer"
                  >
                    Test Sound
                  </button>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => setHowToPlayOpen(true)}
              aria-label="How to Play"
              className="sts-btn-iron inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs sm:text-sm font-semibold cursor-pointer"
            >
              <HelpCircle className="w-4 h-4 text-[#ecc463]" />
              <span className="hidden md:inline">Rules</span>
            </button>
          </nav>
        </div>
      </header>

      {howToPlayOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
          onClick={() => setHowToPlayOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="how-to-play-title"
            className="spire-panel w-full max-w-lg rounded-lg p-6 text-[#f2e7cf] relative max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <StsPanelCorners />
            <div className="relative z-20">
              <div className="flex items-start justify-between gap-4 mb-4">
                <div>
                  <h2
                    id="how-to-play-title"
                    className="font-display sts-text-emboss text-xl font-bold text-[#ecc463]"
                  >
                    How to Climb the Spire
                  </h2>
                  <p className="text-xs text-[#96a3a8] mt-0.5">
                    Slay the Spire 2 • Beta {CATALOG_PATCH_VERSION}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setHowToPlayOpen(false)}
                  aria-label="Close How to Play"
                  className="sts-btn-iron rounded-md p-1.5 text-[#96a3a8] hover:text-[#f2e7cf] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="sts-divider mb-4" />

              <div className="space-y-4 text-sm text-[#d4c4a2]">
                <ul className="space-y-2 list-disc list-inside text-[#c7bca6]">
                  <li>
                    Every run has{" "}
                    <strong className="text-[#f2e7cf]">
                      {ROUNDS_PER_RUN} rounds
                    </strong>{" "}
                    with{" "}
                    <strong className="text-[#f2e7cf]">
                      {ROUND_DURATION_MS / 1000} seconds
                    </strong>{" "}
                    per round.
                  </li>
                  <li>
                    Name any valid Slay the Spire 2 card, relic, potion, or
                    encounter matching the prompt (including legacy/removed
                    entities like Doormaker).{" "}
                    <strong className="text-[#f2e7cf]">
                      Rarer correct answers earn more points
                    </strong>{" "}
                    (up to {MAX_POINTS_PER_ROUND.toLocaleString()} per round,{" "}
                    {MAX_TOTAL_SCORE.toLocaleString()} max).
                  </li>
                  <li>
                    Matching is{" "}
                    <strong className="text-[#f2e7cf]">
                      case-insensitive with autocorrect suggestions
                    </strong>
                    . Close typos show a{" "}
                    <strong className="text-[#ecc463]">
                      &ldquo;Did you mean...?&rdquo;
                    </strong>{" "}
                    prompt you can apply with Enter before locking. Wrong,
                    duplicate, or ambiguous guesses show a hint without deducting
                    points or time.
                  </li>
                  <li>
                    Skipping a round or letting the timer expire locks it as{" "}
                    <strong className="text-red-400">Missed (0 pts)</strong>.
                  </li>
                </ul>

                <div className="border-t border-[#1e2a31] pt-4">
                  <h3 className="font-display text-xs font-bold uppercase tracking-widest text-[#c89b3c] mb-2.5">
                    Rarity Scoring Tiers
                  </h3>
                  <div className="grid grid-cols-1 gap-2">
                    {RARITY_TIERS.map((tier) => {
                      const meta = RARITY_META[tier];
                      const style = RARITY_STYLES[tier];
                      return (
                        <div
                          key={tier}
                          className="flex items-center justify-between gap-3 rounded-md bg-[#0a0e14] border border-[#233038] px-3 py-2 shadow-[0_0_0_1px_#05070a]"
                        >
                          <div className="flex items-center gap-2">
                            <span>{meta.emoji}</span>
                            <span
                              className={`text-xs font-semibold px-2 py-0.5 rounded border ${style.badgeClass}`}
                            >
                              {meta.label}
                            </span>
                          </div>
                          <span className="text-xs text-[#96a3a8] text-right">
                            {meta.description}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="mt-5 flex justify-end">
                <button
                  type="button"
                  onClick={() => setHowToPlayOpen(false)}
                  className="sts-btn-primary rounded-md px-5 py-2 text-sm font-bold cursor-pointer"
                >
                  Ready to Climb
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
