"use client";

import { useMemo } from "react";
import Image from "next/image";
import { AnimatePresence, motion } from "motion/react";
import {
  MAX_TOTAL_SCORE,
  type LockedRoundResult,
  type RarityTier,
} from "@spirillion/shared";
import {
  DEFAULT_CLIMBER_CHARACTER,
  getClimberCharacter,
  type ClimberCharacterId,
} from "@/lib/climber-character";
import {
  getSpireMilestones,
  getSpireStage,
  type Act1Theme,
  type SpireStageId,
} from "./spire-stage";

export interface SpireClimbSceneProps {
  totalScore: number;
  maxScore?: number;
  rounds: LockedRoundResult[];
  latestRound?: LockedRoundResult | null;
  climbTriggerKey?: number;
  variant?: "background" | "active" | "summary";
  act1Theme?: Act1Theme;
  focused?: boolean;
  isClimbing?: boolean;
  climbDurationSec?: number;
  characterId?: ClimberCharacterId;
}

const RARITY_ACCENT: Record<
  RarityTier,
  { hex: string; glow: string; badgeText: string }
> = {
  ancient: {
    hex: "#a855f7",
    glow: "rgba(168, 85, 247, 0.65)",
    badgeText: "text-purple-200",
  },
  rare: {
    hex: "#eab308",
    glow: "rgba(234, 179, 8, 0.65)",
    badgeText: "text-yellow-200",
  },
  uncommon: {
    hex: "#3b82f6",
    glow: "rgba(59, 130, 246, 0.6)",
    badgeText: "text-blue-200",
  },
  common: {
    hex: "#d4af37",
    glow: "rgba(212, 175, 55, 0.5)",
    badgeText: "text-[#f3ede0]",
  },
  missed: {
    hex: "#64748b",
    glow: "rgba(100, 116, 139, 0.35)",
    badgeText: "text-slate-300",
  },
};

const STAGE_SCENE_SKY: Record<SpireStageId, string> = {
  overgrowth:
    "radial-gradient(ellipse 75% 32% at 50% 8%, rgba(251, 146, 60, 0.32), transparent 65%), radial-gradient(ellipse 90% 45% at 50% 92%, rgba(16, 185, 129, 0.24), transparent 70%), linear-gradient(180deg, #0b1815 0%, #0d2420 50%, #091713 100%)",
  underdocks:
    "radial-gradient(ellipse 75% 32% at 50% 8%, rgba(251, 146, 60, 0.3), transparent 65%), radial-gradient(ellipse 90% 45% at 50% 92%, rgba(56, 189, 248, 0.24), transparent 70%), linear-gradient(180deg, #091520 0%, #0e2433 52%, #08131d 100%)",
  hive:
    "radial-gradient(ellipse 75% 34% at 50% 8%, rgba(251, 146, 60, 0.38), transparent 65%), radial-gradient(ellipse 90% 45% at 50% 92%, rgba(217, 119, 6, 0.24), transparent 70%), linear-gradient(180deg, #1b0f08 0%, #2a160a 52%, #140b06 100%)",
  city:
    "radial-gradient(ellipse 75% 34% at 50% 8%, rgba(251, 146, 60, 0.36), transparent 65%), radial-gradient(ellipse 90% 45% at 50% 92%, rgba(129, 140, 248, 0.24), transparent 70%), linear-gradient(180deg, #101124 0%, #1c1b3b 52%, #0c0d1b 100%)",
  summit:
    "radial-gradient(ellipse 85% 42% at 50% 6%, rgba(251, 146, 60, 0.52), rgba(234, 88, 12, 0.2) 55%, transparent 78%), radial-gradient(ellipse 80% 45% at 50% 94%, rgba(168, 85, 247, 0.22), transparent 70%), linear-gradient(180deg, #241009 0%, #1f1324 55%, #0c0c16 100%)",
};

const SPARK_VECTORS = [
  { x: -30, y: -26 },
  { x: 30, y: -26 },
  { x: -38, y: -4 },
  { x: 38, y: -4 },
  { x: -24, y: 20 },
  { x: 24, y: 20 },
  { x: 0, y: -36 },
  { x: 0, y: 26 },
] as const;

const STARS = [
  { left: "12%", top: "24%", delay: "0s", size: 1.8 },
  { left: "84%", top: "22%", delay: "0.9s", size: 2 },
  { left: "22%", top: "40%", delay: "1.6s", size: 1.5 },
  { left: "78%", top: "38%", delay: "0.4s", size: 1.8 },
  { left: "16%", top: "58%", delay: "2.1s", size: 1.5 },
  { left: "86%", top: "54%", delay: "1.2s", size: 2 },
  { left: "24%", top: "74%", delay: "0.7s", size: 1.5 },
  { left: "76%", top: "70%", delay: "1.9s", size: 1.8 },
] as const;

const SPIRE_LIGHTS = [
  { x: 107, y: 74, r: 1.2 },
  { x: 113, y: 92, r: 1.4 },
  { x: 106, y: 114, r: 1.1 },
  { x: 115, y: 132, r: 1.5 },
  { x: 108, y: 152, r: 1.2 },
  { x: 114, y: 170, r: 1.3 },
  { x: 105, y: 192, r: 1.5 },
  { x: 116, y: 210, r: 1.2 },
  { x: 108, y: 230, r: 1.4 },
  { x: 114, y: 248, r: 1.3 },
  { x: 105, y: 268, r: 1.6 },
  { x: 115, y: 286, r: 1.4 },
  { x: 109, y: 304, r: 1.3 },
] as const;

/**
 * Maps a normalized 0..1 altitude ratio into the usable vertical track range (10%..84%)
 * along the tall narrow Spire shaft so the climber never clips at top or bottom.
 */
function ratioToTrackBottomPct(ratio: number, span = 74): number {
  return 10 + ratio * span;
}

const CLIMB_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

export function SpireClimbScene({
  totalScore,
  maxScore = MAX_TOTAL_SCORE,
  rounds,
  latestRound = null,
  climbTriggerKey = 0,
  variant = "active",
  act1Theme = "overgrowth",
  focused = false,
  isClimbing = false,
  climbDurationSec = 0.9,
  characterId = DEFAULT_CLIMBER_CHARACTER,
}: SpireClimbSceneProps) {
  const isBackground = variant === "background";
  const isSummary = variant === "summary";
  const trackSpan = isBackground ? 76 : 74;

  const safeMax = maxScore > 0 ? maxScore : MAX_TOTAL_SCORE;
  const altitudeRatio = Math.min(1, Math.max(0, totalScore / safeMax));
  const altitudePct = Math.round(altitudeRatio * 100);
  const floorNumber = Math.min(50, Math.round(altitudeRatio * 50));
  const stage = getSpireStage(totalScore, act1Theme, safeMax);
  const milestones = useMemo(() => getSpireMilestones(safeMax), [safeMax]);
  const character = getClimberCharacter(characterId);
  const trackBottomPct = ratioToTrackBottomPct(altitudeRatio, trackSpan);
  const safeDuration = Math.max(0.25, climbDurationSec);

  const activeTier: RarityTier =
    latestRound && latestRound.status === "locked"
      ? latestRound.rarityTier
      : "common";
  const accent = RARITY_ACCENT[activeTier];

  const checkpoints = useMemo(() => {
    let running = 0;
    const points: Array<{
      roundIndex: number;
      bottomPct: number;
      tier: RarityTier;
    }> = [];
    for (const round of rounds) {
      running += round.pointsAwarded;
      if (round.status === "locked") {
        const r = Math.min(1, Math.max(0, running / safeMax));
        points.push({
          roundIndex: round.roundIndex,
          bottomPct: ratioToTrackBottomPct(r, trackSpan),
          tier: round.rarityTier,
        });
      }
    }
    return points;
  }, [rounds, safeMax, trackSpan]);

  const showBurst =
    (variant === "active" || variant === "background") &&
    climbTriggerKey > 0 &&
    latestRound?.status === "locked" &&
    latestRound.pointsAwarded > 0;

  if (isBackground) {
    const arrivalDelay = Math.max(0.12, safeDuration * 0.78);
    const calloutDuration = safeDuration + 0.65;

    return (
      <aside
        data-testid="spire-climb-scene"
        data-stage={stage.id}
        data-focused={focused ? "true" : "false"}
        data-climbing={isClimbing ? "true" : "false"}
        aria-label={`Spire ascent progress: ${stage.displayName}, Floor ${floorNumber} of 50, ${totalScore.toLocaleString()} points`}
        className="pointer-events-none fixed inset-0 -z-10 overflow-hidden select-none"
      >
        {/* Animated full-viewport Spire stage */}
        <motion.div
          initial={false}
          animate={{
            opacity: focused ? 1 : 0.42,
            scale: focused ? 1.03 : 1,
          }}
          transition={{ duration: 0.55, ease: "easeOut" }}
          className="relative h-full w-full pt-16 pb-6 sm:pt-20 sm:pb-10"
        >
          {/* Twinkling starfield */}
          <div aria-hidden="true" className="pointer-events-none absolute inset-0">
            {STARS.map((star, idx) => (
              <span
                key={idx}
                className="absolute rounded-full bg-[#f3ede0] animate-spire-twinkle"
                style={{
                  left: star.left,
                  top: star.top,
                  width: `${star.size + 0.4}px`,
                  height: `${star.size + 0.4}px`,
                  animationDelay: star.delay,
                }}
              />
            ))}
          </div>

          <div className="relative h-full w-full">
            {/* Aspect-preserving tall & narrow Spire artwork */}
            <svg
              aria-hidden="true"
              viewBox="0 0 220 360"
              preserveAspectRatio="xMidYMax meet"
              className="pointer-events-none absolute inset-0 h-full w-full"
            >
              <defs>
                <radialGradient id="bgSpireSummitVortex" cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor="#fde047" stopOpacity="0.95" />
                  <stop offset="45%" stopColor="#f97316" stopOpacity="0.72" />
                  <stop offset="80%" stopColor="#9a3412" stopOpacity="0.32" />
                  <stop offset="100%" stopColor="#431407" stopOpacity="0" />
                </radialGradient>
                <linearGradient id="bgNarrowSpireShaft" x1="0" y1="0" x2="1" y2="0">
                  <stop offset="0%" stopColor="#1b111a" />
                  <stop offset="45%" stopColor="#351d26" />
                  <stop offset="75%" stopColor="#4a242c" />
                  <stop offset="100%" stopColor="#160d14" />
                </linearGradient>
                <linearGradient id="bgNarrowSpireRim" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#fb923c" stopOpacity="0.88" />
                  <stop offset="35%" stopColor="#d97706" stopOpacity="0.45" />
                  <stop offset="100%" stopColor="#475569" stopOpacity="0.28" />
                </linearGradient>
              </defs>

              {/* Blazing fiery-orange cloud halo pierced by the Spire summit */}
              <ellipse
                cx="110"
                cy="34"
                rx="58"
                ry="26"
                fill="url(#bgSpireSummitVortex)"
              />
              <ellipse
                cx="110"
                cy="34"
                rx="32"
                ry="14"
                fill="#fb923c"
                opacity="0.45"
              />

              {/* Tall, slender, hand-inked faceted Spire monolith */}
              <path
                d="M95 338 L98 262 L96 205 L99 142 L100 80 L103 26 L110 20 L117 26 L120 80 L121 142 L124 205 L122 262 L125 338 Z"
                fill="url(#bgNarrowSpireShaft)"
                stroke="#05070a"
                strokeWidth="3.2"
              />
              {/* Crisp ember-left & spectral-cyan-right StS2 rim-lighting */}
              <path
                d="M97 336 L99 262 L98 205 L100 142 L101 80 L104 27 L110 22"
                fill="none"
                stroke="#ef4444"
                strokeOpacity="0.65"
                strokeWidth="1.4"
              />
              <path
                d="M123 336 L121 262 L122 205 L120 142 L119 80 L116 27 L110 22"
                fill="none"
                stroke="#38bdf8"
                strokeOpacity="0.6"
                strokeWidth="1.4"
              />

              {/* Subtle coiled / twisted diagonal stone bands wrapping up the narrow shaft */}
              <g stroke="#140b12" strokeOpacity="0.6" strokeWidth="1.6" fill="none">
                <path d="M99 294 Q110 284 121 274" />
                <path d="M99 250 Q110 240 121 230" />
                <path d="M100 206 Q110 196 121 186" />
                <path d="M100 162 Q110 152 120 142" />
                <path d="M101 118 Q110 108 119 98" />
                <path d="M102 74 Q110 66 118 58" />
              </g>

              {/* Warm glowing lit windows / embers scattered vertically up the Spire */}
              {SPIRE_LIGHTS.map((light, i) => (
                <circle
                  key={i}
                  cx={light.x}
                  cy={light.y}
                  r={light.r}
                  fill={i % 2 === 0 ? "#fbbf24" : "#fb923c"}
                  opacity={0.82}
                />
              ))}

              {/* Base citadel / angular dark-fantasy battlements & hanging bridges */}
              <g fill="#0b0e14" stroke="#05070a" strokeWidth="1.8">
                <rect x="74" y="302" width="7" height="38" />
                <polygon points="73,302 77.5,291 82,302" />
                <path d="M81 312 Q90 318 98 313" fill="none" stroke="#38bdf8" strokeOpacity="0.35" strokeWidth="1.1" />

                <rect x="139" y="306" width="7" height="34" />
                <polygon points="138,306 142.5,296 147,306" />
                <path d="M122 316 Q131 321 139 316" fill="none" stroke="#ef4444" strokeOpacity="0.35" strokeWidth="1.1" />

                <path d="M46 342 L46 328 Q56 314 66 328 L66 342 Z" />
                <path d="M62 342 L62 322 L76 322 L76 342 Z" />
                <path d="M124 342 L124 322 Q132 310 140 322 L140 342 Z" />
                <path d="M144 342 L144 326 L160 326 L160 342 Z" />
                <path d="M158 342 L158 330 Q166 322 174 330 L174 342 Z" />
                <rect x="30" y="336" width="160" height="6" />
              </g>

              {/* Calm misty water / horizon line with subtle shimmer */}
              <rect x="0" y="342" width="220" height="18" fill="#09101a" opacity="0.72" />
              <line x1="0" y1="342" x2="220" y2="342" stroke={stage.accentHex} strokeOpacity="0.32" strokeWidth="1" />
              <ellipse cx="110" cy="350" rx="22" ry="1.8" fill={stage.accentHex} opacity="0.25" />
            </svg>

            {/* Centered overlay column aligned with the Spire shaft */}
            <div className="relative h-full w-full max-w-[340px] sm:max-w-[440px] mx-auto">
              {/* Milestone elevation labels flanking the Spire */}
              <div
                className={`pointer-events-none absolute inset-0 px-2 sm:px-3 transition-opacity duration-500 ${
                  focused ? "opacity-95" : "opacity-55"
                }`}
              >
                {milestones.map((m) => {
                  const reached = totalScore >= m.pointsRequired;
                  return (
                    <div
                      key={m.id}
                      data-testid={`spire-milestone-${m.id}`}
                      className="absolute left-2 right-2 sm:left-3 sm:right-3 flex items-center justify-between text-[10px] font-mono-tabular"
                      style={{
                        bottom: `${ratioToTrackBottomPct(m.ratio, trackSpan)}%`,
                      }}
                    >
                      <span
                        className={`inline-flex items-center gap-1.5 uppercase tracking-wider ${
                          reached ? "text-[#f3ede0]" : "text-slate-300/80"
                        }`}
                      >
                        <span>{m.label}</span>
                        <span
                          className={`normal-case font-semibold ${
                            reached ? "text-[#d4af37]" : "text-slate-400/90"
                          }`}
                        >
                          {m.pointsRequired.toLocaleString()} pts
                        </span>
                      </span>
                      <span className="hidden sm:inline-block h-px w-8 bg-slate-500/30" />
                    </div>
                  );
                })}
              </div>

              {/* Center vertical ascent rail */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute left-1/2 -translate-x-1/2 w-[3px] rounded-full bg-slate-900/80"
                style={{ bottom: "10%", height: `${trackSpan}%` }}
              />

              {/* Glowing filled ascent trail synced to points-scaled climbDurationSec */}
              <motion.div
                aria-hidden="true"
                className="pointer-events-none absolute left-1/2 -translate-x-1/2 w-[4px] rounded-full"
                style={{
                  bottom: "10%",
                  background:
                    "linear-gradient(180deg, #fb923c 0%, #eab308 45%, #d4af37 100%)",
                  boxShadow: `0 0 16px ${accent.glow}`,
                }}
                initial={false}
                animate={{ height: `${Math.max(2, altitudeRatio * trackSpan)}%` }}
                transition={{ duration: safeDuration, ease: CLIMB_EASE }}
              />

              {/* Locked-round checkpoint jewels along the trail */}
              {checkpoints.map((cp) => (
                <span
                  key={cp.roundIndex}
                  aria-hidden="true"
                  className="pointer-events-none absolute left-1/2 -translate-x-1/2 -translate-y-1/2 h-2.5 w-2.5 rounded-full border border-[#090c12]"
                  style={{
                    bottom: `${cp.bottomPct}%`,
                    backgroundColor: RARITY_ACCENT[cp.tier].hex,
                    boxShadow: `0 0 10px ${RARITY_ACCENT[cp.tier].glow}`,
                  }}
                />
              ))}

              {/* The Spire Climber Character */}
              <motion.div
                data-testid="spire-climber"
                data-character={character.id}
                data-altitude-pct={altitudePct}
                data-floor={floorNumber}
                data-climb-duration-ms={Math.round(safeDuration * 1000)}
                className="absolute left-1/2 -translate-x-1/2 translate-y-1/2 z-20"
                initial={false}
                animate={{ bottom: `${trackBottomPct}%` }}
                transition={{ duration: safeDuration, ease: CLIMB_EASE }}
              >
                {/* Active ascent thruster glow aura */}
                <AnimatePresence>
                  {isClimbing && (
                    <motion.span
                      key={`aura-${climbTriggerKey}`}
                      aria-hidden="true"
                      initial={{ opacity: 0, scale: 0.7 }}
                      animate={{ opacity: [0.35, 0.9, 0.45], scale: [0.95, 1.45, 1.05] }}
                      exit={{ opacity: 0, scale: 0.6 }}
                      transition={{
                        duration: Math.min(0.85, safeDuration),
                        repeat: Infinity,
                        ease: "easeInOut",
                      }}
                      className="pointer-events-none absolute -inset-3 rounded-full blur-md"
                      style={{
                        background: `radial-gradient(circle, ${accent.glow} 0%, transparent 72%)`,
                      }}
                    />
                  )}
                </AnimatePresence>

                {/* Arrival celebration shockwave ring & radiating sparks */}
                <AnimatePresence>
                  {showBurst && (
                    <div
                      key={`burst-${climbTriggerKey}`}
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 flex items-center justify-center"
                    >
                      <motion.span
                        initial={{ scale: 0.4, opacity: 0 }}
                        animate={{ scale: [0.4, 3], opacity: [0.95, 0] }}
                        exit={{ opacity: 0 }}
                        transition={{
                          delay: arrivalDelay,
                          duration: 0.75,
                          ease: "easeOut",
                        }}
                        className="absolute h-10 w-10 rounded-full border-2"
                        style={{
                          borderColor: accent.hex,
                          boxShadow: `0 0 18px ${accent.glow}`,
                        }}
                      />
                      {SPARK_VECTORS.map((vec, i) => (
                        <motion.span
                          key={i}
                          initial={{ x: 0, y: 0, scale: 1, opacity: 0 }}
                          animate={{
                            x: vec.x * 1.25,
                            y: vec.y * 1.25,
                            scale: 0.2,
                            opacity: [1, 0],
                          }}
                          exit={{ opacity: 0 }}
                          transition={{
                            delay: arrivalDelay,
                            duration: 0.65 + (i % 3) * 0.1,
                            ease: "easeOut",
                          }}
                          className="absolute h-2 w-2 rounded-full"
                          style={{
                            backgroundColor: i % 2 === 0 ? accent.hex : "#f3ede0",
                            boxShadow: `0 0 8px ${accent.glow}`,
                          }}
                        />
                      ))}
                    </div>
                  )}
                </AnimatePresence>

                {/* Floating +points callout riding above the climber */}
                <AnimatePresence>
                  {showBurst && latestRound && (
                    <motion.div
                      key={`callout-${climbTriggerKey}`}
                      aria-hidden="true"
                      initial={{ opacity: 0, y: 8, scale: 0.85 }}
                      animate={{ opacity: [0, 1, 1, 0], y: -32, scale: 1 }}
                      exit={{ opacity: 0 }}
                      transition={{
                        duration: calloutDuration,
                        times: [0, 0.1, 0.82, 1],
                      }}
                      className={`pointer-events-none absolute -top-7 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-md border border-[#c89b3c]/75 bg-[#080b10]/95 px-3 py-1 font-mono-tabular text-xs font-extrabold shadow-[0_0_0_1.5px_#05070a,0_6px_16px_rgba(0,0,0,0.85)] ${accent.badgeText}`}
                    >
                      +{latestRound.pointsAwarded.toLocaleString()} pts
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* Character Avatar with energetic climb motion */}
                <motion.div
                  key={`climber-hop-${climbTriggerKey}`}
                  animate={
                    isClimbing
                      ? {
                          y: [0, -7, 2, -6, 0],
                          scale: [1, 1.18, 1.08, 1.16, 1],
                          rotate: [0, -8, 6, -5, 0],
                        }
                      : { y: 0, scale: focused ? 1.12 : 1, rotate: 0 }
                  }
                  transition={{
                    duration: isClimbing ? safeDuration : 0.35,
                    ease: "easeInOut",
                  }}
                  className="relative flex items-center justify-center h-11 w-11 rounded-full border-2 bg-[#0b1019]/95 overflow-hidden"
                  style={{
                    borderColor: character.accentHex,
                    boxShadow: `0 0 22px ${accent.glow}`,
                  }}
                >
                  <Image
                    src={character.iconSrc}
                    alt={character.name}
                    width={36}
                    height={36}
                    unoptimized
                    className="h-9 w-9 object-contain"
                  />
                </motion.div>
              </motion.div>
            </div>
          </div>
        </motion.div>

        {/* Soft ambient vignette behind foreground cards when answering prompts; fades away during climb focus */}
        <motion.div
          aria-hidden="true"
          initial={false}
          animate={{ opacity: focused ? 0 : 1 }}
          transition={{ duration: 0.45, ease: "easeOut" }}
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              "radial-gradient(ellipse 68% 60% at 50% 48%, rgba(9, 12, 18, 0.58) 0%, rgba(9, 12, 18, 0.25) 70%, transparent 100%)",
          }}
        />
      </aside>
    );
  }

  return (
    <aside
      data-testid="spire-climb-scene"
      data-stage={stage.id}
      aria-label={`Spire ascent progress: ${stage.displayName}, Floor ${floorNumber} of 50, ${totalScore.toLocaleString()} points`}
      className={`spire-panel relative overflow-hidden rounded-lg flex flex-col justify-between select-none ${
        isSummary
          ? "h-[192px] sm:h-[212px] w-full max-w-md mx-auto mt-5"
          : "h-[168px] sm:h-[188px] lg:h-full lg:min-h-[400px] w-full"
      }`}
    >
      {/* Dynamic Act-themed sky backdrop */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 transition-all duration-700"
        style={{ background: STAGE_SCENE_SKY[stage.id] }}
      />

      {/* Subtle Hive honeycomb texture inside the card during Act II */}
      {stage.id === "hive" && (
        <svg
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full opacity-[0.14]"
        >
          <defs>
            <pattern
              id="spire-card-hex"
              width="28"
              height="24.25"
              patternUnits="userSpaceOnUse"
            >
              <polygon
                points="14,0.5 27.5,7 27.5,17.5 14,23.75 0.5,17.5 0.5,7"
                fill="none"
                stroke="#f59e0b"
                strokeWidth="0.8"
              />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill="url(#spire-card-hex)" />
        </svg>
      )}

      {/* Twinkling starfield */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0">
        {STARS.map((star, idx) => (
          <span
            key={idx}
            className="absolute rounded-full bg-[#f3ede0] animate-spire-twinkle"
            style={{
              left: star.left,
              top: star.top,
              width: `${star.size}px`,
              height: `${star.size}px`,
              animationDelay: star.delay,
            }}
          />
        ))}
      </div>

      {/* Header bar */}
      <div className="relative z-20 flex items-center justify-between gap-2 px-3.5 pt-2.5 pb-1">
        <div className="flex items-center gap-1.5 min-w-0">
          <span
            className="h-2 w-2 rounded-full shrink-0 transition-colors duration-500"
            style={{
              backgroundColor: stage.accentHex,
              boxShadow: `0 0 8px ${stage.accentHex}`,
            }}
          />
          <span className="font-display text-[11px] font-bold uppercase tracking-wider text-[#f3ede0] truncate">
            {stage.displayName}
          </span>
        </div>
        <span className="font-mono-tabular text-[11px] font-semibold text-[#d4af37] shrink-0">
          Floor {floorNumber} / 50
        </span>
      </div>

      {/* Main Tall & Narrow Spire Tower visual area */}
      <div className="relative flex-1 w-full overflow-hidden">
        {/* Aspect-preserving tall & narrow Spire artwork (never stretches fat on wide viewports) */}
        <svg
          aria-hidden="true"
          viewBox="0 0 220 360"
          preserveAspectRatio="xMidYMax meet"
          className="pointer-events-none absolute inset-0 h-full w-full"
        >
          <defs>
            <radialGradient id="spireSummitVortex" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#fde047" stopOpacity="0.95" />
              <stop offset="45%" stopColor="#f97316" stopOpacity="0.72" />
              <stop offset="80%" stopColor="#9a3412" stopOpacity="0.32" />
              <stop offset="100%" stopColor="#431407" stopOpacity="0" />
            </radialGradient>
            <linearGradient id="narrowSpireShaft" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#1b111a" />
              <stop offset="45%" stopColor="#351d26" />
              <stop offset="75%" stopColor="#4a242c" />
              <stop offset="100%" stopColor="#160d14" />
            </linearGradient>
            <linearGradient id="narrowSpireRim" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#fb923c" stopOpacity="0.85" />
              <stop offset="35%" stopColor="#d97706" stopOpacity="0.4" />
              <stop offset="100%" stopColor="#475569" stopOpacity="0.25" />
            </linearGradient>
          </defs>

          {/* Billowing storm clouds flanking the upper sky */}
          <path
            d="M-20 0 L240 0 L240 82 Q205 94 176 74 Q148 92 110 78 Q72 96 42 74 Q12 90 -20 76 Z"
            fill="#191622"
            opacity="0.72"
          />
          <path
            d="M-10 0 L230 0 L230 56 Q194 68 164 50 Q138 64 110 54 Q82 66 56 48 Q26 64 -10 52 Z"
            fill="#281d29"
            opacity="0.65"
          />

          {/* Blazing fiery-orange cloud halo pierced by the Spire summit */}
          <ellipse
            cx="110"
            cy="34"
            rx="54"
            ry="24"
            fill="url(#spireSummitVortex)"
          />
          <ellipse
            cx="110"
            cy="34"
            rx="30"
            ry="13"
            fill="#fb923c"
            opacity="0.45"
          />

          {/* Tall, slender, hand-inked faceted Spire monolith */}
          <path
            d="M95 338 L98 262 L96 205 L99 142 L100 80 L103 26 L110 20 L117 26 L120 80 L121 142 L124 205 L122 262 L125 338 Z"
            fill="url(#narrowSpireShaft)"
            stroke="#05070a"
            strokeWidth="3.2"
          />
          <path
            d="M97 336 L99 262 L98 205 L100 142 L101 80 L104 27 L110 22"
            fill="none"
            stroke="#ef4444"
            strokeOpacity="0.65"
            strokeWidth="1.4"
          />
          <path
            d="M123 336 L121 262 L122 205 L120 142 L119 80 L116 27 L110 22"
            fill="none"
            stroke="#38bdf8"
            strokeOpacity="0.6"
            strokeWidth="1.4"
          />

          {/* Subtle coiled / twisted diagonal stone bands wrapping up the narrow shaft */}
          <g stroke="#140b12" strokeOpacity="0.6" strokeWidth="1.6" fill="none">
            <path d="M99 294 Q110 284 121 274" />
            <path d="M99 250 Q110 240 121 230" />
            <path d="M100 206 Q110 196 121 186" />
            <path d="M100 162 Q110 152 120 142" />
            <path d="M101 118 Q110 108 119 98" />
            <path d="M102 74 Q110 66 118 58" />
          </g>

          {/* Warm glowing lit windows / embers scattered vertically up the Spire */}
          {SPIRE_LIGHTS.map((light, i) => (
            <circle
              key={i}
              cx={light.x}
              cy={light.y}
              r={light.r}
              fill={i % 2 === 0 ? "#fbbf24" : "#fb923c"}
              opacity={0.78}
            />
          ))}

          {/* Base citadel / coastal city domes, flanking towers & hanging bridges */}
          <g fill="#121420" stroke="#334155" strokeOpacity="0.3" strokeWidth="0.8">
            {/* Left flanking tower & hanging bridge */}
            <rect x="74" y="302" width="7" height="38" />
            <polygon points="73,302 77.5,291 82,302" />
            <path d="M81 312 Q90 318 98 313" fill="none" stroke="#475569" strokeWidth="1" />

            {/* Right flanking tower & hanging bridge */}
            <rect x="139" y="306" width="7" height="34" />
            <polygon points="138,306 142.5,296 147,306" />
            <path d="M122 316 Q131 321 139 316" fill="none" stroke="#475569" strokeWidth="1" />

            {/* Clustered domed buildings around the base */}
            <path d="M46 342 L46 328 Q56 314 66 328 L66 342 Z" />
            <path d="M62 342 L62 322 L76 322 L76 342 Z" />
            <path d="M124 342 L124 322 Q132 310 140 322 L140 342 Z" />
            <path d="M144 342 L144 326 L160 326 L160 342 Z" />
            <path d="M158 342 L158 330 Q166 322 174 330 L174 342 Z" />
            <rect x="30" y="336" width="160" height="6" />
          </g>

          {/* Calm misty water / horizon line with subtle shimmer */}
          <rect x="0" y="342" width="220" height="18" fill="#09101a" opacity="0.85" />
          <line x1="0" y1="342" x2="220" y2="342" stroke={stage.accentHex} strokeOpacity="0.28" strokeWidth="1" />
          <ellipse cx="110" cy="350" rx="22" ry="1.8" fill={stage.accentHex} opacity="0.22" />
        </svg>

        {/* Milestone elevation labels on the left edge */}
        <div
          className="pointer-events-none absolute inset-0 px-2.5"
        >
          {milestones.map((m) => {
            const reached = totalScore >= m.pointsRequired;
            return (
              <div
                key={m.id}
                data-testid={`spire-milestone-${m.id}`}
                className="absolute left-2.5 right-2.5 flex items-center justify-between text-[9px] font-mono-tabular"
                style={{ bottom: `${ratioToTrackBottomPct(m.ratio, trackSpan)}%` }}
              >
                <span
                  className={`inline-flex items-center gap-1 uppercase tracking-wider ${
                    reached ? "text-[#f3ede0]" : "text-slate-400/85"
                  }`}
                >
                  <span>{m.label}</span>
                  <span
                    className={`normal-case font-semibold ${
                      reached ? "text-[#d4af37]" : "text-slate-500"
                    }`}
                  >
                    {m.pointsRequired.toLocaleString()} pts
                  </span>
                </span>
              </div>
            );
          })}
        </div>

        {/* Center vertical ascent rail along the narrow Spire */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute left-1/2 -translate-x-1/2 w-[2.5px] rounded-full bg-slate-900/80"
          style={{ bottom: "10%", height: "74%" }}
        />

        {/* Glowing filled ascent trail */}
        <motion.div
          aria-hidden="true"
          className="pointer-events-none absolute left-1/2 -translate-x-1/2 w-[3.5px] rounded-full"
          style={{
            bottom: "10%",
            background:
              "linear-gradient(180deg, #fb923c 0%, #eab308 45%, #d4af37 100%)",
            boxShadow: `0 0 12px ${accent.glow}`,
          }}
          initial={isSummary ? { height: "0%" } : false}
          animate={{ height: `${Math.max(2, altitudeRatio * 74)}%` }}
          transition={{ type: "spring", stiffness: 65, damping: 14 }}
        />

        {/* Locked-round checkpoint jewels along the trail */}
        {checkpoints.map((cp) => (
          <span
            key={cp.roundIndex}
            aria-hidden="true"
            className="pointer-events-none absolute left-1/2 -translate-x-1/2 -translate-y-1/2 h-2 w-2 rounded-full border border-[#090c12]"
            style={{
              bottom: `${cp.bottomPct}%`,
              backgroundColor: RARITY_ACCENT[cp.tier].hex,
              boxShadow: `0 0 8px ${RARITY_ACCENT[cp.tier].glow}`,
            }}
          />
        ))}

        {/* The Spire Climber Character */}
        <motion.div
          data-testid="spire-climber"
          data-character={character.id}
          data-altitude-pct={altitudePct}
          data-floor={floorNumber}
          className="absolute left-1/2 -translate-x-1/2 translate-y-1/2 z-20"
          initial={isSummary ? { bottom: "10%" } : false}
          animate={{ bottom: `${trackBottomPct}%` }}
          transition={{ type: "spring", stiffness: 65, damping: 14 }}
        >
          {/* Celebration shockwave ring & radiating sparks on valid lock */}
          <AnimatePresence>
            {showBurst && (
              <div
                key={`burst-${climbTriggerKey}`}
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 flex items-center justify-center"
              >
                <motion.span
                  initial={{ scale: 0.4, opacity: 0.9 }}
                  animate={{ scale: 2.6, opacity: 0 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.75, ease: "easeOut" }}
                  className="absolute h-8 w-8 rounded-full border-2"
                  style={{
                    borderColor: accent.hex,
                    boxShadow: `0 0 14px ${accent.glow}`,
                  }}
                />
                {SPARK_VECTORS.map((vec, i) => (
                  <motion.span
                    key={i}
                    initial={{ x: 0, y: 0, scale: 1, opacity: 1 }}
                    animate={{ x: vec.x, y: vec.y, scale: 0.2, opacity: 0 }}
                    exit={{ opacity: 0 }}
                    transition={{
                      duration: 0.65 + (i % 3) * 0.1,
                      ease: "easeOut",
                    }}
                    className="absolute h-1.5 w-1.5 rounded-full"
                    style={{
                      backgroundColor: i % 2 === 0 ? accent.hex : "#f3ede0",
                      boxShadow: `0 0 6px ${accent.glow}`,
                    }}
                  />
                ))}
              </div>
            )}
          </AnimatePresence>

          {/* Floating +points callout next to climber */}
          <AnimatePresence>
            {showBurst && latestRound && (
              <motion.div
                key={`callout-${climbTriggerKey}`}
                aria-hidden="true"
                initial={{ opacity: 0, y: 6, scale: 0.85 }}
                animate={{ opacity: [0, 1, 1, 0], y: -26, scale: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 1.45, times: [0, 0.16, 0.72, 1] }}
                className={`pointer-events-none absolute -top-5 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full border border-[#d4af37]/45 bg-[#090c12]/90 px-2 py-0.5 font-mono-tabular text-[11px] font-extrabold shadow-lg ${accent.badgeText}`}
              >
                +{latestRound.pointsAwarded.toLocaleString()}
              </motion.div>
            )}
          </AnimatePresence>

          {/* Character Avatar with hop/leap motion on valid climb */}
          <motion.div
            key={`climber-hop-${climbTriggerKey}`}
            animate={
              showBurst
                ? {
                    y: [0, -10, 0],
                    scale: [1, 1.24, 1],
                    rotate: [0, -9, 7, 0],
                  }
                : { y: 0, scale: 1, rotate: 0 }
            }
            transition={{ duration: 0.65, ease: "easeOut" }}
            className="relative flex items-center justify-center h-9 w-9 rounded-full border bg-[#0b1019]/95 overflow-hidden"
            style={{
              borderColor: character.accentHex,
              boxShadow: `0 0 16px ${accent.glow}`,
            }}
          >
            <Image
              src={character.iconSrc}
              alt={character.name}
              width={28}
              height={28}
              unoptimized
              className="h-7 w-7 object-contain"
            />
          </motion.div>
        </motion.div>
      </div>

      {/* Footer readout */}
      <div className="relative z-20 flex items-center justify-between gap-2 border-t border-slate-800/75 bg-[#090c12]/75 px-3.5 py-2 text-[11px]">
        <span className="text-slate-400">Ascent</span>
        <span className="font-mono-tabular font-bold text-[#f3ede0]">
          {totalScore.toLocaleString()}{" "}
          <span className="text-slate-500 font-normal">
            / {safeMax.toLocaleString()}
          </span>
        </span>
      </div>
    </aside>
  );
}
