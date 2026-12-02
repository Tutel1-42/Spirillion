import type { Metadata } from "next";
import type { ReactNode } from "react";
import { SpireNavbar } from "@/components/SpireNavbar";
import "./globals.css";

export const metadata: Metadata = {
  title: "Spirillion — Slay the Spire 2 Daily & Archive Trivia",
  description:
    "7-round timed Slay the Spire 2 Beta v0.114.0 trivia challenge. Name rare cards, relics, potions, and enemies to climb the Spire percentile ladder.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className="dark">
      <body className="min-h-screen flex flex-col bg-[#090c12] text-[#f3ede0] antialiased selection:bg-[#d4af37]/30 selection:text-[#f3ede0]">
        <SpireNavbar />
        <main className="relative z-10 flex-1 w-full max-w-5xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
          {children}
        </main>
        <footer className="relative z-10 border-t border-slate-800/70 bg-[#090c12]/80 py-4 px-4 text-center text-xs text-slate-400">
          <div className="max-w-5xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2">
            <span>Spirillion • Slay the Spire 2 Community Trivia</span>
            <span className="text-slate-500">
              Calibrated for Beta v0.114.0 • 7 Rounds × 30s
            </span>
          </div>
        </footer>
      </body>
    </html>
  );
}
