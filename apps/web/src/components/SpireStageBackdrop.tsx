"use client";

import { AnimatePresence, motion } from "motion/react";
import type { SpireStageId, SpireStageMeta } from "./spire-stage";

interface SpireStageBackdropProps {
  stage: SpireStageMeta;
}

const STAGE_GRADIENTS: Record<SpireStageId, string> = {
  overgrowth:
    "radial-gradient(ellipse 85% 55% at 50% -10%, rgba(16, 185, 129, 0.2), transparent 68%), radial-gradient(ellipse 65% 50% at 15% 88%, rgba(5, 150, 105, 0.16), transparent 65%), radial-gradient(ellipse 55% 45% at 88% 25%, rgba(52, 211, 153, 0.1), transparent 60%), linear-gradient(180deg, #05110d 0%, #071713 48%, #060d0b 100%)",
  underdocks:
    "radial-gradient(ellipse 85% 55% at 50% -10%, rgba(56, 189, 248, 0.19), transparent 68%), radial-gradient(ellipse 70% 50% at 18% 90%, rgba(14, 116, 144, 0.2), transparent 65%), radial-gradient(ellipse 55% 45% at 85% 22%, rgba(45, 212, 191, 0.11), transparent 60%), linear-gradient(180deg, #040d15 0%, #071926 52%, #050c12 100%)",
  hive:
    "radial-gradient(ellipse 85% 55% at 50% -10%, rgba(245, 158, 11, 0.22), transparent 68%), radial-gradient(ellipse 65% 50% at 85% 85%, rgba(180, 83, 9, 0.19), transparent 65%), radial-gradient(ellipse 55% 45% at 12% 30%, rgba(217, 119, 6, 0.13), transparent 60%), linear-gradient(180deg, #130b05 0%, #1c1007 50%, #0d0805 100%)",
  city:
    "radial-gradient(ellipse 85% 55% at 50% -10%, rgba(129, 140, 248, 0.22), transparent 68%), radial-gradient(ellipse 65% 50% at 82% 88%, rgba(212, 175, 55, 0.15), transparent 65%), radial-gradient(ellipse 55% 45% at 16% 24%, rgba(139, 92, 246, 0.16), transparent 60%), linear-gradient(180deg, #090b1a 0%, #11142c 52%, #090a14 100%)",
  summit:
    "radial-gradient(ellipse 90% 50% at 50% -5%, rgba(249, 115, 22, 0.28), transparent 65%), radial-gradient(ellipse 65% 45% at 50% 25%, rgba(234, 179, 8, 0.16), transparent 62%), radial-gradient(ellipse 65% 50% at 20% 90%, rgba(168, 85, 247, 0.16), transparent 65%), linear-gradient(180deg, #1a0c08 0%, #18101c 52%, #090b12 100%)",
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
          {/* Act I — Overgrowth botanical canopy & drifting spores */}
          {stage.id === "overgrowth" && (
            <svg
              viewBox="0 0 1200 700"
              preserveAspectRatio="none"
              className="absolute inset-0 h-full w-full opacity-35"
            >
              <path
                d="M0 0 L240 0 Q190 95 120 140 Q60 175 0 230 Z"
                fill="#064e3b"
                opacity="0.55"
              />
              <path
                d="M1200 0 L950 0 Q1020 90 1090 145 Q1145 185 1200 245 Z"
                fill="#064e3b"
                opacity="0.55"
              />
              <path
                d="M0 700 L0 590 Q160 555 310 615 Q470 570 640 620 Q850 565 1030 610 Q1125 585 1200 605 L1200 700 Z"
                fill="#042f2e"
                opacity="0.65"
              />
              <circle cx="190" cy="430" r="3" fill="#34d399" opacity="0.5" />
              <circle cx="340" cy="280" r="2.5" fill="#6ee7b7" opacity="0.45" />
              <circle cx="880" cy="360" r="3" fill="#34d399" opacity="0.5" />
              <circle cx="1020" cy="490" r="2" fill="#a7f3d0" opacity="0.45" />
            </svg>
          )}

          {/* Act I — Underdocks misty harbor horizon & lantern glints */}
          {stage.id === "underdocks" && (
            <svg
              viewBox="0 0 1200 700"
              preserveAspectRatio="none"
              className="absolute inset-0 h-full w-full opacity-35"
            >
              <rect y="560" width="1200" height="140" fill="#082f49" opacity="0.55" />
              <line x1="0" y1="560" x2="1200" y2="560" stroke="#38bdf8" strokeOpacity="0.25" strokeWidth="1.5" />
              <rect x="70" y="510" width="10" height="50" fill="#0c4a6e" />
              <rect x="135" y="520" width="8" height="40" fill="#0c4a6e" />
              <rect x="1040" y="505" width="10" height="55" fill="#0c4a6e" />
              <rect x="1110" y="518" width="9" height="42" fill="#0c4a6e" />
              <ellipse cx="180" cy="600" rx="52" ry="3" fill="#38bdf8" opacity="0.22" />
              <ellipse cx="960" cy="618" rx="64" ry="3" fill="#2dd4bf" opacity="0.2" />
              <circle cx="75" cy="508" r="4" fill="#7dd3fc" opacity="0.6" />
              <circle cx="1045" cy="503" r="4" fill="#5eead4" opacity="0.6" />
            </svg>
          )}

          {/* Act II — The Hive subtle honeycomb pattern */}
          {stage.id === "hive" && (
            <svg className="absolute inset-0 h-full w-full opacity-[0.11]">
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
                    strokeWidth="1"
                  />
                </pattern>
              </defs>
              <rect width="100%" height="100%" fill="url(#spire-hive-hex)" />
            </svg>
          )}

          {/* Act III — The City distant gothic domes & lit spires */}
          {stage.id === "city" && (
            <svg
              viewBox="0 0 1200 700"
              preserveAspectRatio="none"
              className="absolute inset-0 h-full w-full opacity-30"
            >
              <path
                d="M0 700 L0 610 L48 610 L48 565 L68 540 L88 565 L88 615 L140 615 L140 585 Q170 555 200 585 L200 625 L980 625 L980 580 Q1015 548 1050 580 L1050 612 L1095 612 L1095 552 L1115 520 L1135 552 L1135 605 L1200 605 L1200 700 Z"
                fill="#1e1b4b"
              />
              <rect x="64" y="576" width="5" height="9" fill="#fbbf24" opacity="0.65" />
              <rect x="166" y="594" width="6" height="8" fill="#fbbf24" opacity="0.55" />
              <rect x="1012" y="588" width="6" height="9" fill="#fbbf24" opacity="0.6" />
              <rect x="1112" y="566" width="5" height="10" fill="#fbbf24" opacity="0.65" />
            </svg>
          )}

          {/* Summit — fiery cloud vortex glow */}
          {stage.id === "summit" && (
            <div
              className="absolute inset-x-0 top-0 h-72 opacity-55"
              style={{
                background:
                  "radial-gradient(ellipse 55% 65% at 50% 0%, rgba(251, 146, 60, 0.35), rgba(217, 119, 6, 0.14) 55%, transparent 80%)",
              }}
            />
          )}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
