"use client";

import React, { useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  PRODUCTS,
  type FlavourId,
  type FlavourProduct,
  getProductById,
} from "@/data/products";
import { CanScroll } from "./CanScroll";
import { CanImage } from "./CanImage";

export function FlavourExperience() {
  const [activeId, setActiveId] = useState<FlavourId>("mango-loco");
  const [wipeTarget, setWipeTarget] = useState<FlavourProduct | null>(null);
  const reducedMotion = Boolean(useReducedMotion());

  const activeIndex = PRODUCTS.findIndex((p) => p.id === activeId);
  const activeProduct = getProductById(activeId);
  const nextProduct = PRODUCTS[(activeIndex + 1) % PRODUCTS.length];
  const prevProduct =
    PRODUCTS[(activeIndex - 1 + PRODUCTS.length) % PRODUCTS.length];

  const switchFlavour = useCallback(
    (targetId: FlavourId) => {
      if (targetId === activeId || wipeTarget) return;
      const target = getProductById(targetId);

      if (reducedMotion) {
        setActiveId(targetId);
        window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
        return;
      }

      setWipeTarget(target);
      window.setTimeout(() => {
        setActiveId(targetId);
        window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
      }, 320);
      window.setTimeout(() => {
        setWipeTarget(null);
      }, 720);
    },
    [activeId, wipeTarget, reducedMotion]
  );

  // Keyboard navigation (Left/Right arrows)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.key === "ArrowRight") {
        e.preventDefault();
        switchFlavour(nextProduct.id);
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        switchFlavour(prevProduct.id);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [switchFlavour, nextProduct.id, prevProduct.id]);

  return (
    <div className="relative min-h-screen bg-[#06080c] text-white">
      {/* Glass Top Navbar */}
      <header className="fixed top-0 left-0 right-0 z-40 border-b border-white/10 bg-black/35 backdrop-blur-md">
        <nav
          aria-label="Flavour navigation"
          className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4 sm:px-6"
        >
          <div className="flex items-center gap-2.5">
            <span
              className="inline-block h-2.5 w-2.5 rounded-full"
              style={{ backgroundColor: activeProduct.accent }}
              aria-hidden="true"
            />
            <span className="font-display text-lg tracking-wider uppercase text-white">
              Monster Concept
            </span>
            <span className="hidden md:inline-block rounded-full border border-white/15 bg-white/5 px-2.5 py-0.5 text-[10px] font-medium uppercase tracking-widest text-white/65">
              Student Project
            </span>
          </div>

          <div className="flex items-center gap-1 sm:gap-2">
            {PRODUCTS.map((item) => {
              const isSelected = item.id === activeId;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => switchFlavour(item.id)}
                  aria-current={isSelected ? "page" : undefined}
                  className={`rounded-full px-3 py-1.5 text-xs sm:text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white ${
                    isSelected
                      ? "bg-white text-black"
                      : "text-white/75 hover:bg-white/10 hover:text-white"
                  }`}
                >
                  {item.shortName}
                </button>
              );
            })}
          </div>
        </nav>
      </header>

      {/* Left & Right Flavour Switch Arrows */}
      <button
        type="button"
        onClick={() => switchFlavour(prevProduct.id)}
        aria-label={`Previous flavour: ${prevProduct.name}`}
        className="fixed left-3 sm:left-5 top-1/2 -translate-y-1/2 z-40 flex h-10 w-10 sm:h-11 sm:w-11 items-center justify-center rounded-full border border-white/20 bg-black/45 text-white backdrop-blur-md transition hover:scale-105 hover:bg-black/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
      >
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <polyline points="15 18 9 12 15 6" />
        </svg>
      </button>

      <button
        type="button"
        onClick={() => switchFlavour(nextProduct.id)}
        aria-label={`Next flavour: ${nextProduct.name}`}
        className="fixed right-3 sm:right-5 top-1/2 -translate-y-1/2 z-40 flex h-10 w-10 sm:h-11 sm:w-11 items-center justify-center rounded-full border border-white/20 bg-black/45 text-white backdrop-blur-md transition hover:scale-105 hover:bg-black/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
      >
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <polyline points="9 18 15 12 9 6" />
        </svg>
      </button>

      {/* Bottom Pill Menu */}
      <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-40">
        <div
          role="tablist"
          aria-label="Select Monster flavour"
          className="flex items-center gap-1 rounded-full border border-white/15 bg-black/55 p-1.5 backdrop-blur-lg shadow-[0_12px_32px_rgba(0,0,0,0.5)]"
        >
          {PRODUCTS.map((item) => {
            const isSelected = item.id === activeId;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => switchFlavour(item.id)}
                className={`flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white ${
                  isSelected
                    ? "bg-white/15 text-white shadow-inner"
                    : "text-white/65 hover:text-white"
                }`}
              >
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: item.accent }}
                  aria-hidden="true"
                />
                <span>{item.shortName}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Liquid / Frost Wipe Transition Overlay */}
      <AnimatePresence>
        {wipeTarget && (
          <motion.div
            key={`wipe-${wipeTarget.id}`}
            initial={{ clipPath: "circle(0% at 50% 100%)", opacity: 0.96 }}
            animate={{ clipPath: "circle(150% at 50% 50%)", opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
            aria-hidden="true"
            className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center"
            style={{
              background:
                wipeTarget.id === "ultra-white"
                  ? "radial-gradient(circle at center, rgba(235,248,255,0.98) 0%, #9CC7E3 45%, #16324A 100%)"
                  : `radial-gradient(circle at center, ${wipeTarget.accent} 0%, ${wipeTarget.gradientTo} 100%)`,
            }}
          >
            <motion.p
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0 }}
              className={`font-display text-4xl sm:text-6xl uppercase tracking-wider ${
                wipeTarget.id === "ultra-white" ? "text-[#0E2233]" : "text-white"
              }`}
            >
              {wipeTarget.name}
            </motion.p>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Content */}
      <main>
        {/* 500vh Hero Scroll Stage */}
        <CanScroll key={activeProduct.id} product={activeProduct} />

        {/* After the Hero: Flavour Profile Cards */}
        <section
          aria-labelledby="profile-heading"
          className="relative z-10 border-t border-white/10 bg-[#080b11] px-4 py-20 sm:px-8"
        >
          <div className="mx-auto max-w-5xl">
            <div className="mb-12 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <p
                  className="text-xs font-semibold uppercase tracking-[0.25em]"
                  style={{ color: activeProduct.accent }}
                >
                  {activeProduct.subtitle}
                </p>
                <h2
                  id="profile-heading"
                  className="font-display mt-1 text-4xl sm:text-5xl uppercase text-white"
                >
                  {activeProduct.name} — Profile
                </h2>
              </div>
              <p className="max-w-md text-sm text-white/70">
                Taste notes and atmosphere for this concept edition.
              </p>
            </div>

            <div className="grid gap-6 md:grid-cols-2">
              {/* Taste Notes Card */}
              <div className="rounded-3xl border border-white/10 bg-white/[0.03] p-7">
                <h3 className="text-xs font-semibold uppercase tracking-[0.22em] text-white/55">
                  Taste Notes
                </h3>
                <ul className="mt-5 space-y-4">
                  {activeProduct.tasteNotes.map((note, idx) => (
                    <li
                      key={note}
                      className="flex items-center gap-3.5 text-base sm:text-lg font-medium text-white"
                    >
                      <span
                        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold text-black"
                        style={{ backgroundColor: activeProduct.accent }}
                      >
                        0{idx + 1}
                      </span>
                      <span>{note}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Mood Card */}
              <div
                className="relative overflow-hidden rounded-3xl border border-white/10 p-7"
                style={{
                  background: `linear-gradient(135deg, ${activeProduct.gradientFrom}28, ${activeProduct.gradientTo}45)`,
                }}
              >
                <h3 className="text-xs font-semibold uppercase tracking-[0.22em] text-white/65">
                  Mood &amp; Atmosphere
                </h3>
                <p className="font-display mt-4 text-3xl uppercase text-white">
                  {activeProduct.moodTitle}
                </p>
                <p className="mt-3 text-base leading-relaxed text-white/85">
                  {activeProduct.mood}
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Three-Can Lineup */}
        <section
          aria-labelledby="lineup-heading"
          className="relative z-10 border-t border-white/10 bg-[#06080c] px-4 py-20 sm:px-8"
        >
          <div className="mx-auto max-w-5xl">
            <div className="mb-12 text-center">
              <p className="text-xs font-semibold uppercase tracking-[0.25em] text-white/55">
                The Concept Trio
              </p>
              <h2
                id="lineup-heading"
                className="font-display mt-2 text-4xl sm:text-5xl uppercase text-white"
              >
                Three-Can Lineup
              </h2>
              <p className="mt-2 text-sm text-white/65">
                Select any flavour to launch its scroll experience.
              </p>
            </div>

            <div className="grid gap-6 sm:grid-cols-3">
              {PRODUCTS.map((item) => {
                const isSelected = item.id === activeId;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => switchFlavour(item.id)}
                    aria-pressed={isSelected}
                    className={`group relative flex flex-col items-center rounded-3xl border p-6 text-center transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white ${
                      isSelected
                        ? "border-white/40 bg-white/[0.08]"
                        : "border-white/10 bg-white/[0.02] hover:border-white/25 hover:bg-white/[0.05]"
                    }`}
                  >
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute top-10 h-32 w-32 rounded-full blur-3xl opacity-30 transition-opacity group-hover:opacity-55"
                      style={{ backgroundColor: item.accent }}
                    />
                    <div className="relative h-48 w-28 transition-transform duration-300 group-hover:-translate-y-1.5">
                      <CanImage
                        product={item}
                        loading="lazy"
                        className="h-full w-full"
                      />
                    </div>
                    <p
                      className="mt-4 text-[11px] font-semibold uppercase tracking-[0.2em]"
                      style={{ color: item.accent }}
                    >
                      {item.subtitle}
                    </p>
                    <h3 className="font-display mt-1 text-2xl uppercase text-white">
                      {item.name}
                    </h3>
                    <span className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-white/15 px-3 py-1 text-xs font-medium text-white/80">
                      {isSelected ? "Currently Viewing" : "Explore Flavour"}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Enjoy Responsibly + Next Flavour CTA */}
            <div className="mt-14 flex flex-col items-center gap-8 text-center">
              <div className="max-w-xl rounded-2xl border border-white/10 bg-white/[0.03] px-6 py-4 text-xs sm:text-sm leading-relaxed text-white/75">
                <strong className="font-semibold text-white">
                  Enjoy responsibly:
                </strong>{" "}
                Contains caffeine. Not recommended for children, pregnant or
                breastfeeding people, or people sensitive to caffeine.
              </div>

              <button
                type="button"
                onClick={() => switchFlavour(nextProduct.id)}
                className="inline-flex items-center gap-3 rounded-full px-8 py-4 font-display text-xl uppercase tracking-wider text-black transition-transform hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                style={{ backgroundColor: nextProduct.accent }}
              >
                <span>Next flavour: {nextProduct.shortName}</span>
                <svg
                  width="20"
                  height="20"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <line x1="5" y1="12" x2="19" y2="12" />
                  <polyline points="12 5 19 12 12 19" />
                </svg>
              </button>
            </div>
          </div>
        </section>
      </main>

      {/* Dark Footer */}
      <footer className="border-t border-white/10 bg-[#040508] px-4 pt-12 pb-24 text-center sm:px-8">
        <div className="mx-auto max-w-3xl space-y-2">
          <p className="font-display text-lg uppercase tracking-wider text-white/90">
            Unofficial Student Concept Project
          </p>
          <p className="text-xs leading-relaxed text-white/55">
            This site is an unofficial student concept project created for
            educational and portfolio purposes. It is not affiliated with,
            endorsed by, or connected to Monster Energy or Monster Beverage
            Corporation.
          </p>
        </div>
      </footer>
    </div>
  );
}
