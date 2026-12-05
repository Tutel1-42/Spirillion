"use client";

import { AnimatePresence, motion } from "motion/react";
import type { SpireStageId, SpireStageMeta } from "./spire-stage";

interface SpireStageBackdropProps {
  stage: SpireStageMeta;
}

const STAGE_GRADIENTS: Record<SpireStageId, string> = {
  overgrowth:
    "radial-gradient(ellipse 75% 48% at 50% 8%, rgba(220, 38, 38, 0.24), transparent 64%), radial-gradient(ellipse 70% 50% at 18% 88%, rgba(163, 230, 53, 0.14), transparent 64%), radial-gradient(ellipse 55% 45% at 86% 24%, rgba(16, 185, 129, 0.14), transparent 60%), linear-gradient(180deg, #060b09 0%, #091512 48%, #040706 100%)",
  underdocks:
    "radial-gradient(ellipse 80% 50% at 50% -8%, rgba(56, 189, 248, 0.22), transparent 66%), radial-gradient(ellipse 68% 48% at 16% 88%, rgba(14, 116, 144, 0.22), transparent 64%), radial-gradient(ellipse 52% 40% at 84% 72%, rgba(220, 38, 38, 0.14), transparent 60%), linear-gradient(180deg, #050a10 0%, #0a1822 52%, #04070b 100%)",
  hive:
    "radial-gradient(ellipse 82% 52% at 50% -8%, rgba(245, 158, 11, 0.25), transparent 66%), radial-gradient(ellipse 65% 50% at 84% 85%, rgba(185, 28, 28, 0.22), transparent 65%), radial-gradient(ellipse 55% 45% at 14% 28%, rgba(217, 119, 6, 0.15), transparent 60%), linear-gradient(180deg, #110804 0%, #1c0e06 50%, #090503 100%)",
  city:
    "radial-gradient(ellipse 85% 52% at 50% -8%, rgba(99, 102, 241, 0.24), transparent 66%), radial-gradient(ellipse 65% 48% at 82% 88%, rgba(200, 155, 60, 0.18), transparent 65%), radial-gradient(ellipse 55% 45% at 16% 24%, rgba(56, 189, 248, 0.14), transparent 60%), linear-gradient(180deg, #070814 0%, #101228 52%, #06070d 100%)",
  summit:
    "radial-gradient(ellipse 90% 52% at 50% -4%, rgba(239, 68, 68, 0.34), transparent 64%), radial-gradient(ellipse 65% 45% at 50% 24%, rgba(245, 158, 11, 0.2), transparent 62%), radial-gradient(ellipse 65% 50% at 20% 90%, rgba(168, 85, 247, 0.16), transparent 65%), linear-gradient(180deg, #180807 0%, #1a0d16 52%, #06070a 100%)",
};

export function SpireStageBackdrop({ stage }: SpireStageBackdropProps) {
  return (
    <div
      data-testid="spire-stage-backdrop"
      data-stage={stage.id}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 -z-20 overflow-hidden"
    >
      <AnimatePresence mode="sync">
        <motion.div
          key={stage.id}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.75, ease: "easeInOut" }}
          className="absolute inset-0"
          style={{ background: STAGE_GRADIENTS[stage.id] }}
        >
          {/* Act I — Overgrowth: jagged mossy ruins, crimson cavern glow & chartreuse-gold trail */}
          {stage.id === "overgrowth" && (
            <svg
              viewBox="0 0 1200 700"
              preserveAspectRatio="none"
              className="absolute inset-0 h-full w-full opacity-55"
            >
              {/* Left & right angular mossy dungeon stone pillars */}
              <polygon
                points="0,700 0,210 75,260 115,365 92,485 155,585 130,700"
                fill="#111c19"
                stroke="#05070a"
                strokeWidth="4"
              />
              <polyline
                points="75,260 115,365 92,485 155,585"
                fill="none"
                stroke="#34d399"
                strokeOpacity="0.45"
                strokeWidth="2.2"
              />
              <polygon
                points="1200,700 1200,220 1110,285 1075,395 1105,500 1045,605 1075,700"
                fill="#111c19"
                stroke="#05070a"
                strokeWidth="4"
              />
              <polyline
                points="1110,285 1075,395 1105,500 1045,605"
                fill="none"
                stroke="#84cc16"
                strokeOpacity="0.4"
                strokeWidth="2.2"
              />
              {/* Glowing crimson depth cracks & chartreuse-gold spire energy vein */}
              <path
                d="M170 700 L260 615 L235 555 L310 495"
                fill="none"
                stroke="#a3e635"
                strokeOpacity="0.32"
                strokeWidth="3"
              />
              <path
                d="M1010 700 L930 620 L955 565 L890 510"
                fill="none"
                stroke="#ef4444"
                strokeOpacity="0.35"
                strokeWidth="2.5"
              />
            </svg>
          )}

          {/* Act I — Underdocks: wet basalt blocks, hanging iron key/chain & spectral cyan rim-light */}
          {stage.id === "underdocks" && (
            <svg
              viewBox="0 0 1200 700"
              preserveAspectRatio="none"
              className="absolute inset-0 h-full w-full opacity-55"
            >
              <rect y="560" width="1200" height="140" fill="#071822" opacity="0.72" />
              <line x1="0" y1="560" x2="1200" y2="560" stroke="#38bdf8" strokeOpacity="0.35" strokeWidth="2" />
              {/* Left jagged basalt pier */}
              <polygon
                points="0,700 0,250 95,290 80,420 135,560 110,700"
                fill="#121d26"
                stroke="#05070a"
                strokeWidth="4"
              />
              <polyline
                points="95,290 80,420 135,560"
                fill="none"
                stroke="#38bdf8"
                strokeOpacity="0.55"
                strokeWidth="2.4"
              />
              {/* Right hanging giant iron key silhouette (echoing StS2 chest chamber art) */}
              <g opacity="0.65">
                <rect x="1088" y="0" width="12" height="120" fill="#131c24" stroke="#05070a" strokeWidth="3" />
                <circle cx="1094" cy="160" r="42" fill="none" stroke="#18242e" strokeWidth="18" />
                <circle cx="1094" cy="160" r="42" fill="none" stroke="#38bdf8" strokeOpacity="0.45" strokeWidth="2.5" />
                <polygon
                  points="1084,202 1104,202 1106,390 1082,390"
                  fill="#18242e"
                  stroke="#05070a"
                  strokeWidth="3"
                />
                <polygon
                  points="1082,320 1044,320 1044,344 1082,344"
                  fill="#18242e"
                  stroke="#05070a"
                  strokeWidth="3"
                />
                <polygon
                  points="1082,358 1052,358 1052,380 1082,380"
                  fill="#18242e"
                  stroke="#05070a"
                  strokeWidth="3"
                />
                <line x1="1104" y1="202" x2="1106" y2="390" stroke="#38bdf8" strokeOpacity="0.55" strokeWidth="2.5" />
              </g>
              {/* Crimson floor vein glint */}
              <polyline
                points="240,610 380,610 420,635"
                fill="none"
                stroke="#ef4444"
                strokeOpacity="0.4"
                strokeWidth="2"
              />
            </svg>
          )}

          {/* Act II — The Hive: fractured obsidian-amber chitin honeycomb */}
          {stage.id === "hive" && (
            <svg className="absolute inset-0 h-full w-full opacity-[0.16]">
              <defs>
                <pattern
                  id="spire-hive-hex"
                  width="56"
                  height="48.5"
                  patternUnits="userSpaceOnUse"
                >
                  <polygon
                    points="28,1 55,14 55,35 28,47.5 1,35 1,14"
                    fill="none"
                    stroke="#f59e0b"
                    strokeWidth="1.4"
                  />
                </pattern>
              </defs>
              <rect width="100%" height="100%" fill="url(#spire-hive-hex)" />
            </svg>
          )}

          {/* Act III — The City: sharp gothic inked spires & golden stained-glass slits */}
          {stage.id === "city" && (
            <svg
              viewBox="0 0 1200 700"
              preserveAspectRatio="none"
              className="absolute inset-0 h-full w-full opacity-50"
            >
              <path
                d="M0 700 L0 595 L42 595 L42 520 L68 470 L94 520 L94 605 L145 605 L145 555 L175 515 L205 555 L205 620 L995 620 L995 550 L1025 510 L1055 550 L1055 600 L1100 600 L1100 515 L1128 455 L1156 515 L1156 590 L1200 590 L1200 700 Z"
                fill="#111326"
                stroke="#05070a"
                strokeWidth="4"
              />
              <rect x="65" y="535" width="5" height="16" fill="#ecc463" opacity="0.75" />
              <rect x="172" y="568" width="5" height="14" fill="#38bdf8" opacity="0.6" />
              <rect x="1022" y="562" width="5" height="14" fill="#38bdf8" opacity="0.6" />
              <rect x="1125" y="525" width="6" height="18" fill="#ecc463" opacity="0.75" />
            </svg>
          )}

          {/* Summit — searing crimson-ember abyssal maw */}
          {stage.id === "summit" && (
            <div
              className="absolute inset-x-0 top-0 h-80 opacity-65"
              style={{
                background:
                  "radial-gradient(ellipse 58% 68% at 50% 0%, rgba(239, 68, 68, 0.42), rgba(217, 119, 6, 0.16) 55%, transparent 80%)",
              }}
            />
          )}

          {/* Heavy hand-inked cavern silhouette vignette framing viewport corners */}
          <svg
            viewBox="0 0 1200 700"
            preserveAspectRatio="none"
            className="pointer-events-none absolute inset-0 h-full w-full opacity-85"
          >
            <polygon points="0,0 240,0 135,55 55,145 0,250" fill="#040507" />
            <polygon points="1200,0 960,0 1065,55 1145,145 1200,250" fill="#040507" />
            <polygon points="0,700 220,700 115,655 48,575 0,470" fill="#040507" />
            <polygon points="1200,700 980,700 1085,655 1152,575 1200,470" fill="#040507" />
          </svg>
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
