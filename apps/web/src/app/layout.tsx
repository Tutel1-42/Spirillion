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
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin="anonymous"
        />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Cinzel:wght@600;700;800&family=Kreon:wght@400;500;600;700&family=JetBrains+Mono:wght@500;700;800&display=swap"
        />
      </head>
      <body className="min-h-screen flex flex-col bg-[#070a0e] text-[#f2e7cf] antialiased selection:bg-[#c89b3c]/30 selection:text-[#f2e7cf]">
        <SpireNavbar />
        <main className="relative z-10 flex-1 w-full max-w-5xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
          {children}
        </main>
        <footer className="relative z-10 border-t-2 border-[#05070a] bg-[#080b10]/95 shadow-[inset_0_1px_0_rgba(200,155,60,0.28)] py-4 px-4 text-center text-xs text-[#96a3a8]">
          <div className="max-w-5xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2">
            <span className="font-display tracking-wider text-[#d4c4a2]">
              Spirillion • Slay the Spire 2 Community Trivia
            </span>
            <span className="text-[#78868c]">
              Calibrated for Beta v0.114.0 • 7 Rounds × 30s
            </span>
          </div>
        </footer>
      </body>
    </html>
  );
}
