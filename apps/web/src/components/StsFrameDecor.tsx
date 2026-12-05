"use client";

interface StsPanelCornersProps {
  accent?: "gold" | "crimson" | "cyan";
}

const GEM_COLORS: Record<
  NonNullable<StsPanelCornersProps["accent"]>,
  { fill: string; glint: string }
> = {
  gold: { fill: "#dc2626", glint: "#fca5a5" },
  crimson: { fill: "#ef4444", glint: "#fecaca" },
  cyan: { fill: "#38bdf8", glint: "#bae6fd" },
};

/**
 * Hand-inked brass corner brackets with ruby/arcane corner pips,
 * inspired by Slay the Spire 2 ornate chest & chamber frames.
 */
export function StsPanelCorners({ accent = "gold" }: StsPanelCornersProps) {
  const gem = GEM_COLORS[accent];

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-10 overflow-hidden rounded-[inherit]"
    >
      {/* Top-Left */}
      <svg
        viewBox="0 0 28 28"
        className="absolute top-0 left-0 h-6 w-6 sm:h-7 sm:w-7"
      >
        <path
          d="M0 0 H24 L18 5 H5 V18 L0 24 Z"
          fill="#c89b3c"
          stroke="#05070a"
          strokeWidth="1.6"
        />
        <path d="M1.5 1.5 H20 L16 4 H4 V16 L1.5 20 Z" fill="#ecc463" opacity="0.45" />
        <polygon
          points="7,4 10,7 7,10 4,7"
          fill={gem.fill}
          stroke="#05070a"
          strokeWidth="1"
        />
        <circle cx="6.4" cy="6.2" r="0.9" fill={gem.glint} />
      </svg>

      {/* Top-Right */}
      <svg
        viewBox="0 0 28 28"
        className="absolute top-0 right-0 h-6 w-6 sm:h-7 sm:w-7 -scale-x-100"
      >
        <path
          d="M0 0 H24 L18 5 H5 V18 L0 24 Z"
          fill="#c89b3c"
          stroke="#05070a"
          strokeWidth="1.6"
        />
        <path d="M1.5 1.5 H20 L16 4 H4 V16 L1.5 20 Z" fill="#38bdf8" opacity="0.32" />
        <polygon
          points="7,4 10,7 7,10 4,7"
          fill={gem.fill}
          stroke="#05070a"
          strokeWidth="1"
        />
        <circle cx="6.4" cy="6.2" r="0.9" fill={gem.glint} />
      </svg>

      {/* Bottom-Left */}
      <svg
        viewBox="0 0 28 28"
        className="absolute bottom-0 left-0 h-5 w-5 sm:h-6 sm:w-6 -scale-y-100"
      >
        <path
          d="M0 0 H22 L16 4.5 H4.5 V16 L0 22 Z"
          fill="#9e762a"
          stroke="#05070a"
          strokeWidth="1.6"
        />
        <polygon
          points="6.5,4 9,6.5 6.5,9 4,6.5"
          fill={gem.fill}
          stroke="#05070a"
          strokeWidth="1"
        />
      </svg>

      {/* Bottom-Right */}
      <svg
        viewBox="0 0 28 28"
        className="absolute bottom-0 right-0 h-5 w-5 sm:h-6 sm:w-6 -scale-x-100 -scale-y-100"
      >
        <path
          d="M0 0 H22 L16 4.5 H4.5 V16 L0 22 Z"
          fill="#9e762a"
          stroke="#05070a"
          strokeWidth="1.6"
        />
        <polygon
          points="6.5,4 9,6.5 6.5,9 4,6.5"
          fill={gem.fill}
          stroke="#05070a"
          strokeWidth="1"
        />
      </svg>
    </div>
  );
}
