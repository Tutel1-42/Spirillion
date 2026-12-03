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
      <header className="sticky top-0 z-40 border-b border-[#c8a252]/20 bg-[#090c12]/90 backdrop-blur-md">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <Link
              href="/"
              className="flex items-center gap-2 group focus:outline-none"
            >
              <span className="h-8 w-8 rounded-lg bg-gradient-to-br from-[#d4af37]/30 to-purple-500/20 border border-[#d4af37]/45 flex items-center justify-center text-[#d4af37] shadow-[0_0_16px_rgba(212,175,55,0.2)] group-hover:border-[#d4af37] transition-colors shrink-0">
                <Sparkles className="w-4 h-4" />
              </span>
              <span className="font-display text-lg sm:text-xl font-bold tracking-wider text-[#f3ede0] group-hover:text-[#d4af37] transition-colors truncate">
                SPIRILLION
              </span>
            </Link>

            <span
              data-testid="beta-patch-badge"
              className="inline-flex items-center rounded-full border border-[#d4af37]/40 bg-[#d4af37]/10 px-2.5 py-0.5 text-[11px] font-semibold tracking-wide text-[#d4af37] whitespace-nowrap"
            >
              Beta {CATALOG_PATCH_VERSION}
            </span>
          </div>

          <nav className="flex items-center gap-1.5 sm:gap-2">
            <Link
              href="/"
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 sm:px-3 py-1.5 text-xs sm:text-sm font-medium transition-colors ${
                isDailyActive
                  ? "bg-[#d4af37]/15 text-[#d4af37] border border-[#d4af37]/40"
                  : "text-slate-300 hover:text-[#f3ede0] hover:bg-slate-800/60 border border-transparent"
              }`}
            >
              <Calendar className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              <span>Daily</span>
            </Link>

            <Link
              href="/archive"
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 sm:px-3 py-1.5 text-xs sm:text-sm font-medium transition-colors ${
                isArchiveActive
                  ? "bg-[#d4af37]/15 text-[#d4af37] border border-[#d4af37]/40"
                  : "text-slate-300 hover:text-[#f3ede0] hover:bg-slate-800/60 border border-transparent"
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
              className="hidden sm:inline-flex items-center gap-1.5 rounded-lg border border-slate-700/70 bg-[#111723] px-2.5 py-1.5 text-xs font-medium text-slate-200"
            >
              <Flame
                className={`w-3.5 h-3.5 ${
                  stats.dailyStreak > 0 ? "text-amber-400" : "text-slate-500"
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
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700/70 bg-[#111723] px-2 py-1 text-xs font-medium text-slate-200 hover:border-[#d4af37]/50 transition-colors cursor-pointer"
              >
                <span
                  className="flex items-center justify-center h-6 w-6 rounded-full border bg-[#090c12] overflow-hidden"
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
                <div className="spire-panel absolute right-0 mt-2 w-64 rounded-2xl p-3 shadow-2xl z-50">
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-[#d4af37]">
                      Choose Climber
                    </span>
                    <span className="text-[11px] text-slate-400">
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
                className="inline-flex items-center justify-center rounded-lg border border-slate-700/70 bg-[#111723] p-1.5 text-slate-200 hover:border-[#d4af37]/50 hover:text-[#f3ede0] transition-colors cursor-pointer"
              >
                <VolumeIcon
                  className={`w-4 h-4 ${
                    soundSettings.muted || soundSettings.volume === 0
                      ? "text-slate-500"
                      : "text-[#d4af37]"
                  }`}
                />
              </button>

              {volumeMenuOpen && (
                <div
                  data-testid="volume-popover"
                  className="spire-panel absolute right-0 mt-2 w-60 rounded-2xl p-3.5 shadow-2xl z-50 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-[#d4af37]">
                      Sound Effects
                    </span>
                    <span className="font-mono-tabular text-xs font-semibold text-slate-300">
                      {soundSettings.muted ? "Muted" : `${soundSettings.volume}%`}
                    </span>
                  </div>

                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      data-testid="volume-mute-btn"
                      onClick={toggleMuted}
                      aria-label={soundSettings.muted ? "Unmute sound" : "Mute sound"}
                      className="rounded-lg border border-slate-700/80 bg-[#0b1019] p-1.5 text-slate-300 hover:border-[#d4af37]/50 hover:text-[#f3ede0] transition-colors cursor-pointer shrink-0"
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
                      className="w-full accent-[#d4af37] cursor-pointer"
                    />
                  </div>

                  <button
                    type="button"
                    data-testid="volume-test-btn"
                    data-silent-click="true"
                    onClick={() => playSoundEffect("promptEnter")}
                    className="w-full rounded-lg border border-slate-700/80 bg-[#0b1019] px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-[#d4af37]/50 hover:text-[#d4af37] transition-colors cursor-pointer"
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
              className="inline-flex items-center gap-1 rounded-lg border border-slate-700/70 bg-[#111723] px-2.5 py-1.5 text-xs sm:text-sm font-medium text-slate-200 hover:border-[#d4af37]/50 hover:text-[#f3ede0] transition-colors cursor-pointer"
            >
              <HelpCircle className="w-4 h-4 text-[#d4af37]" />
              <span className="hidden md:inline">Rules</span>
            </button>
          </nav>
        </div>
      </header>

      {howToPlayOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
          onClick={() => setHowToPlayOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="how-to-play-title"
            className="spire-panel w-full max-w-lg rounded-2xl p-6 text-[#f3ede0] relative max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 mb-4">
              <div>
                <h2
                  id="how-to-play-title"
                  className="font-display text-xl font-bold text-[#d4af37]"
                >
                  How to Climb the Spire
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Slay the Spire 2 • Beta {CATALOG_PATCH_VERSION}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setHowToPlayOpen(false)}
                aria-label="Close How to Play"
                className="rounded-lg p-1.5 text-slate-400 hover:text-[#f3ede0] hover:bg-slate-800/70 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4 text-sm text-slate-200">
              <ul className="space-y-2 list-disc list-inside text-slate-300">
                <li>
                  Every run has{" "}
                  <strong className="text-[#f3ede0]">
                    {ROUNDS_PER_RUN} rounds
                  </strong>{" "}
                  with{" "}
                  <strong className="text-[#f3ede0]">
                    {ROUND_DURATION_MS / 1000} seconds
                  </strong>{" "}
                  per round.
                </li>
                <li>
                  Name any valid Slay the Spire 2 card, relic, potion, or
                  encounter matching the prompt (including legacy/removed
                  entities like Doormaker).{" "}
                  <strong className="text-[#f3ede0]">
                    Rarer correct answers earn more points
                  </strong>{" "}
                  (up to {MAX_POINTS_PER_ROUND.toLocaleString()} per round,{" "}
                  {MAX_TOTAL_SCORE.toLocaleString()} max).
                </li>
                <li>
                  Matching is{" "}
                  <strong className="text-[#f3ede0]">
                    case-insensitive with autocorrect suggestions
                  </strong>
                  . Close typos show a{" "}
                  <strong className="text-[#d4af37]">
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

              <div className="border-t border-slate-800 pt-4">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2.5">
                  Rarity Scoring Tiers
                </h3>
                <div className="grid grid-cols-1 gap-2">
                  {RARITY_TIERS.map((tier) => {
                    const meta = RARITY_META[tier];
                    const style = RARITY_STYLES[tier];
                    return (
                      <div
                        key={tier}
                        className="flex items-center justify-between gap-3 rounded-lg bg-[#0b1019] border border-slate-800/80 px-3 py-2"
                      >
                        <div className="flex items-center gap-2">
                          <span>{meta.emoji}</span>
                          <span
                            className={`text-xs font-semibold px-2 py-0.5 rounded border ${style.badgeClass}`}
                          >
                            {meta.label}
                          </span>
                        </div>
                        <span className="text-xs text-slate-400 text-right">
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
                className="rounded-lg bg-[#d4af37] px-4 py-2 text-sm font-semibold text-[#090c12] hover:bg-[#e1be4f] transition-colors cursor-pointer"
              >
                Ready to Climb
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
