"use client";

import React, { useEffect, useRef, useState } from "react";
import { useMotionValueEvent, useReducedMotion, useScroll } from "framer-motion";
import type { FlavourProduct } from "@/data/products";
import {
  getCachedBlobs,
  isFlavourCached,
  loadFlavourProgressive,
  preloadOtherFlavours,
} from "@/lib/frameLoader";
import { CanImage } from "./CanImage";
import { EffectsCanvas } from "./EffectsCanvas";

interface CanScrollProps {
  product: FlavourProduct;
}

interface CoverFit {
  scale: number;
  drawW: number;
  drawH: number;
  offsetX: number;
  offsetY: number;
}

const DECODE_RADIUS = 20;
const EVICT_RADIUS = 24;
const MAX_CONCURRENT_DECODES = 4;

/**
 * Shared cover-fit math used by both the background frame canvas
 * and Ultra's snow-anchored can positioning.
 */
function computeCoverFit(
  vw: number,
  vh: number,
  srcW: number,
  srcH: number
): CoverFit {
  const safeW = srcW > 0 ? srcW : 1280;
  const safeH = srcH > 0 ? srcH : 720;
  const scale = Math.max(vw / safeW, vh / safeH);
  const drawW = safeW * scale;
  const drawH = safeH * scale;
  const offsetX = (vw - drawW) / 2;
  const offsetY = (vh - drawH) / 2;
  return { scale, drawW, drawH, offsetX, offsetY };
}

const BEAT_RANGES: ReadonlyArray<{
  inStart: number;
  fullStart: number;
  fullEnd: number;
  outEnd: number;
}> = [
  { inStart: -0.05, fullStart: 0.0, fullEnd: 0.1, outEnd: 0.18 },
  { inStart: 0.16, fullStart: 0.22, fullEnd: 0.32, outEnd: 0.4 },
  { inStart: 0.38, fullStart: 0.45, fullEnd: 0.62, outEnd: 0.7 },
  { inStart: 0.68, fullStart: 0.78, fullEnd: 1.0, outEnd: 1.05 },
];

/**
 * Computes opacity [0..1] with solid plateaus at start (0.0), mid (0.5), and end (1.0).
 */
function getBeatOpacity(progress: number, idx: number): number {
  const r = BEAT_RANGES[idx];
  if (!r) return 0;
  if (progress <= r.inStart || progress >= r.outEnd) return 0;
  if (progress >= r.fullStart && progress <= r.fullEnd) return 1;
  if (progress < r.fullStart) {
    return (progress - r.inStart) / (r.fullStart - r.inStart);
  }
  return (r.outEnd - progress) / (r.outEnd - r.fullEnd);
}

function safeDeferredClose(bmp: ImageBitmap) {
  window.setTimeout(() => {
    try {
      bmp.close();
    } catch {
      // ignore if already closed
    }
  }, 150);
}

function findNearestDecodedIndex(
  bitmaps: Map<number, ImageBitmap>,
  targetIdx: number,
  total: number
): number {
  if (bitmaps.size === 0 || total <= 0) return -1;
  const clamped = Math.min(total - 1, Math.max(0, targetIdx));
  if (bitmaps.has(clamped)) return clamped;
  for (let d = 1; d < total; d++) {
    const left = clamped - d;
    if (left >= 0 && bitmaps.has(left)) return left;
    const right = clamped + d;
    if (right < total && bitmaps.has(right)) return right;
  }
  return -1;
}

export function CanScroll({ product }: CanScrollProps) {
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const bgCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const canStageRef = useRef<HTMLDivElement | null>(null);
  const canTransformRef = useRef<HTMLDivElement | null>(null);
  const ultraAnchorRef = useRef<HTMLDivElement | null>(null);
  const textRefs = useRef<(HTMLDivElement | null)[]>([]);
  const scrollCueRef = useRef<HTMLDivElement | null>(null);

  const reducedMotion = Boolean(useReducedMotion());
  const [isStageVisible, setIsStageVisible] = useState(true);
  const [loadProgress, setLoadProgress] = useState<number>(() =>
    isFlavourCached(product.id) || product.assets.frames.length === 0 ? 100 : 0
  );
  const [frameError, setFrameError] = useState<string | null>(
    product.assets.frames.length === 0
      ? `No frames found for ${product.id} in /images/${product.id}/frames/`
      : null
  );

  // Refs updated on scroll & inside rAF — zero React state updates during scroll
  const targetProgressRef = useRef(0);
  const currentFrameRef = useRef(0);
  const smoothedProgressRef = useRef(0);
  const mouseOffsetRef = useRef({ x: 0, y: 0 });
  const targetMouseRef = useRef({ x: 0, y: 0 });
  const srcDimsRef = useRef({ w: 1280, h: 720 });

  // Sliding 20-frame ImageBitmap decode window
  const bitmapCacheRef = useRef<Map<number, ImageBitmap>>(new Map());
  const decodingSetRef = useRef<Set<number>>(new Set());

  // Refs for single-scroll hero playback
  const isAutoScrollingRef = useRef(false);
  const autoScrollRafRef = useRef(0);
  const touchStartYRef = useRef<number | null>(null);

  const { scrollYProgress } = useScroll({
    target: wrapperRef,
    offset: ["start start", "end end"],
  });

  useMotionValueEvent(scrollYProgress, "change", (latest) => {
    targetProgressRef.current = Math.min(1, Math.max(0, latest));
  });

  // Pause animations when hero wrapper is off-screen
  useEffect(() => {
    const el = wrapperRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        setIsStageVisible(entry.isIntersecting);
      },
      { threshold: 0.01 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Subtle mouse parallax on desktop
  useEffect(() => {
    if (reducedMotion) return;
    const onMove = (e: MouseEvent) => {
      if (window.innerWidth < 768) return;
      const nx = (e.clientX / window.innerWidth - 0.5) * 2;
      const ny = (e.clientY / window.innerHeight - 0.5) * 2;
      targetMouseRef.current = { x: nx * 12, y: ny * 8 };
    };
    window.addEventListener("mousemove", onMove, { passive: true });
    return () => window.removeEventListener("mousemove", onMove);
  }, [reducedMotion]);

  // Single-scroll hero playback: one scroll runs the whole animation, next scroll scrolls the site
  useEffect(() => {
    if (reducedMotion) return;

    const getHeroBounds = () => {
      const el = wrapperRef.current;
      if (!el) return { startY: 0, endY: 0 };
      const rect = el.getBoundingClientRect();
      const startY = window.scrollY + rect.top;
      const endY = Math.max(startY, startY + el.offsetHeight - window.innerHeight);
      return { startY, endY };
    };

    const animateScrollTo = (targetY: number, duration = 2200) => {
      window.cancelAnimationFrame(autoScrollRafRef.current);
      isAutoScrollingRef.current = true;
      const fromY = window.scrollY;
      const delta = targetY - fromY;
      if (Math.abs(delta) < 2) {
        isAutoScrollingRef.current = false;
        return;
      }
      const startTime = performance.now();
      const easeInOutCubic = (t: number) =>
        t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

      const step = (now: number) => {
        const elapsed = now - startTime;
        const t = Math.min(1, elapsed / duration);
        window.scrollTo({
          top: fromY + delta * easeInOutCubic(t),
          behavior: "instant" as ScrollBehavior,
        });
        if (t < 1) {
          autoScrollRafRef.current = window.requestAnimationFrame(step);
        } else {
          // Small cooldown so trackpad inertia doesn't immediately trigger the next stop
          window.setTimeout(() => {
            isAutoScrollingRef.current = false;
          }, 220);
        }
      };
      autoScrollRafRef.current = window.requestAnimationFrame(step);
    };

    const onWheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaY) < 4) return;
      const { startY, endY } = getHeroBounds();
      const midY = (startY + endY) / 2;
      const y = window.scrollY;

      if (isAutoScrollingRef.current) {
        if (y <= endY + 20) e.preventDefault();
        return;
      }

      if (e.deltaY > 0 && y >= startY - 4 && y < endY - 8) {
        e.preventDefault();
        animateScrollTo(y < midY - 12 ? midY : endY);
      } else if (e.deltaY < 0 && y > startY + 8 && y <= endY + 24) {
        e.preventDefault();
        animateScrollTo(y > midY + 12 ? midY : startY);
      }
    };

    const onTouchStart = (e: TouchEvent) => {
      touchStartYRef.current = e.touches[0]?.clientY ?? null;
    };

    const onTouchEnd = (e: TouchEvent) => {
      if (touchStartYRef.current === null) return;
      const endTouchY = e.changedTouches[0]?.clientY ?? touchStartYRef.current;
      const swipeDelta = touchStartYRef.current - endTouchY;
      touchStartYRef.current = null;
      if (Math.abs(swipeDelta) < 28) return;

      const { startY, endY } = getHeroBounds();
      const midY = (startY + endY) / 2;
      const y = window.scrollY;
      if (isAutoScrollingRef.current) return;

      if (swipeDelta > 0 && y >= startY - 4 && y < endY - 8) {
        animateScrollTo(y < midY - 12 ? midY : endY);
      } else if (swipeDelta < 0 && y > startY + 8 && y <= endY + 24) {
        animateScrollTo(y > midY + 12 ? midY : startY);
      }
    };

    window.addEventListener("wheel", onWheel, { passive: false });
    window.addEventListener("touchstart", onTouchStart, { passive: true });
    window.addEventListener("touchend", onTouchEnd, { passive: true });

    return () => {
      window.cancelAnimationFrame(autoScrollRafRef.current);
      isAutoScrollingRef.current = false;
      window.removeEventListener("wheel", onWheel);
      window.removeEventListener("touchstart", onTouchStart);
      window.removeEventListener("touchend", onTouchEnd);
    };
  }, [reducedMotion]);

  // Progressive 6-at-a-time Blob loader for active flavour, then background preload others
  useEffect(() => {
    const controller = new AbortController();
    const frameUrls = product.assets.frames;
    currentFrameRef.current = 0;
    smoothedProgressRef.current = 0;

    if (frameUrls.length === 0) return;

    loadFlavourProgressive(
      product.id,
      frameUrls,
      controller.signal,
      (loaded, total) => {
        if (controller.signal.aborted) return;
        const pct = total > 0 ? Math.round((loaded / total) * 100) : 100;
        setLoadProgress(pct);
      },
      undefined,
      (failedUrl) => {
        setFrameError((prev) => prev ?? `Failed to load frame: ${failedUrl}`);
      }
    ).then(() => {
      if (!controller.signal.aborted) {
        preloadOtherFlavours(product.id, controller.signal);
      }
    });

    const bitmaps = bitmapCacheRef.current;
    const decoding = decodingSetRef.current;
    return () => {
      controller.abort();
      for (const bmp of bitmaps.values()) {
        safeDeferredClose(bmp);
      }
      bitmaps.clear();
      decoding.clear();
    };
  }, [product]);

  // Background canvas + sliding decode window + DOM transform loop
  useEffect(() => {
    const canvas = bgCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let rafId = 0;
    let lastTime = 0;
    let vw = window.innerWidth;
    let vh = window.innerHeight;
    let disposed = false;

    const blobs = getCachedBlobs(product.id, product.assets.frames.length);
    const maxIdx = Math.max(0, blobs.length - 1);

    const maintainDecodeWindow = (centerIdx: number) => {
      const bitmaps = bitmapCacheRef.current;
      const decoding = decodingSetRef.current;

      // Release bitmaps outside +-EVICT_RADIUS (deferred so Skia draw flushes first)
      for (const [idx, bmp] of bitmaps.entries()) {
        if (Math.abs(idx - centerIdx) > EVICT_RADIUS) {
          bitmaps.delete(idx);
          safeDeferredClose(bmp);
        }
      }

      if (typeof createImageBitmap !== "function") return;

      // Decode closest frames first within +-DECODE_RADIUS, capped at MAX_CONCURRENT_DECODES
      if (decoding.size >= MAX_CONCURRENT_DECODES) return;

      for (let d = 0; d <= DECODE_RADIUS; d++) {
        const candidates = d === 0 ? [centerIdx] : [centerIdx - d, centerIdx + d];
        for (const idx of candidates) {
          if (decoding.size >= MAX_CONCURRENT_DECODES) return;
          if (idx < 0 || idx > maxIdx) continue;
          if (bitmaps.has(idx) || decoding.has(idx)) continue;
          const blob = blobs[idx];
          if (!blob) continue;

          decoding.add(idx);
          createImageBitmap(blob)
            .then((bmp) => {
              decoding.delete(idx);
              const currentCenter = Math.round(currentFrameRef.current);
              if (disposed || Math.abs(idx - currentCenter) > EVICT_RADIUS) {
                safeDeferredClose(bmp);
                return;
              }
              if (idx === 0) {
                srcDimsRef.current = { w: bmp.width, h: bmp.height };
              }
              bitmaps.set(idx, bmp);
            })
            .catch(() => {
              decoding.delete(idx);
            });
        }
      }
    };

    const drawBitmap = (
      bmp: ImageBitmap,
      alpha: number,
      px: number,
      py: number
    ) => {
      const fit = computeCoverFit(vw, vh, bmp.width, bmp.height);
      const overscan = 1.03;
      const dw = fit.drawW * overscan;
      const dh = fit.drawH * overscan;
      const dx = (vw - dw) / 2 + px;
      const dy = (vh - dh) / 2 + py;
      ctx.globalAlpha = alpha;
      ctx.drawImage(bmp, dx, dy, dw, dh);
    };

    const draw = (now: number) => {
      const dt =
        lastTime === 0 ? 16.6667 : Math.min(100, Math.max(1, now - lastTime));
      lastTime = now;

      if (!reducedMotion) {
        const alpha = 1 - Math.pow(1 - 0.12, dt / (1000 / 60));
        const targetFrame = targetProgressRef.current * maxIdx;
        if (!isAutoScrollingRef.current && Math.abs(targetFrame - currentFrameRef.current) < 0.25) {
          // Snap cleanly to an exact integer frame when at rest so there is zero crossfade blur
          currentFrameRef.current = Math.round(targetFrame);
        } else {
          currentFrameRef.current +=
            (targetFrame - currentFrameRef.current) * alpha;
        }

        smoothedProgressRef.current =
          maxIdx > 0
            ? currentFrameRef.current / maxIdx
            : targetProgressRef.current;

        const mouseAlpha = 1 - Math.pow(1 - 0.08, dt / (1000 / 60));
        mouseOffsetRef.current.x +=
          (targetMouseRef.current.x - mouseOffsetRef.current.x) * mouseAlpha;
        mouseOffsetRef.current.y +=
          (targetMouseRef.current.y - mouseOffsetRef.current.y) * mouseAlpha;
      } else {
        currentFrameRef.current = maxIdx;
        smoothedProgressRef.current = 1;
        mouseOffsetRef.current.x = 0;
        mouseOffsetRef.current.y = 0;
      }

      const px = mouseOffsetRef.current.x;
      const py = mouseOffsetRef.current.y;
      const progress = Math.min(1, Math.max(0, smoothedProgressRef.current));

      if (blobs.length > 0) {
        const clampedFrame = Math.min(maxIdx, Math.max(0, currentFrameRef.current));
        const centerIdx = Math.round(clampedFrame);
        maintainDecodeWindow(centerIdx);

        const bitmaps = bitmapCacheRef.current;
        const baseIdx = Math.floor(clampedFrame);
        const nextIdx = Math.min(maxIdx, baseIdx + 1);
        const frac = clampedFrame - baseIdx;

        const resolvedBase = findNearestDecodedIndex(bitmaps, baseIdx, blobs.length);
        if (resolvedBase !== -1) {
          ctx.clearRect(0, 0, vw, vh);
          const baseBmp = bitmaps.get(resolvedBase);
          if (baseBmp) {
            drawBitmap(baseBmp, 1, px, py);
          }
          if (frac > 0.002 && nextIdx !== resolvedBase) {
            const nextBmp = bitmaps.get(nextIdx);
            if (nextBmp) {
              drawBitmap(nextBmp, frac, px, py);
            }
          }
          ctx.globalAlpha = 1;
        }
      }

      if (canStageRef.current && !reducedMotion) {
        const factor = product.id === "ultra-white" ? 1 : 1.35;
        canStageRef.current.style.transform = `translate3d(${px * factor}px, ${
          py * factor
        }px, 0)`;
      }

      const isMobile = vw < 768;

      if (product.id === "ultra-white") {
        if (ultraAnchorRef.current) {
          const enter = Math.min(1, progress / 0.25);
          const scale = reducedMotion ? 1 : 0.94 + enter * 0.06;
          const opacity = reducedMotion ? 1 : 0.8 + enter * 0.2;
          const coverFit = computeCoverFit(
            vw,
            vh,
            srcDimsRef.current.w,
            srcDimsRef.current.h
          );
          const snowY = coverFit.offsetY + coverFit.drawH * (isMobile ? 0.56 : 0.84);
          const ultraCanHeight = isMobile
            ? Math.min(vh * 0.36, coverFit.drawH * 0.42)
            : Math.min(vh * 0.62, coverFit.drawH * 0.58);

          ultraAnchorRef.current.style.top = `${Math.max(
            68,
            snowY - ultraCanHeight
          )}px`;
          ultraAnchorRef.current.style.height = `${ultraCanHeight}px`;
          ultraAnchorRef.current.style.opacity = `${opacity}`;
          ultraAnchorRef.current.style.transform = `translateX(-50%) scale(${scale})`;
        }
      } else if (canTransformRef.current) {
        let canScale = 1;
        let canTranslateY = 0;
        let canRotateDeg = 0;

        if (!reducedMotion) {
          if (progress <= 0.25) {
            const t = progress / 0.25;
            canScale = 0.85 + t * 0.15;
            canTranslateY = (1 - t) * (isMobile ? 48 : 80);
          } else if (progress <= 0.8) {
            const t = (progress - 0.25) / 0.55;
            canTranslateY = Math.sin(t * Math.PI * 2) * 14;
            canRotateDeg = Math.sin(t * Math.PI * 2) * 5;
          }
        }
        canTransformRef.current.style.transform = `translate3d(0, ${canTranslateY}px, 0) scale(${canScale}) rotate(${canRotateDeg}deg)`;
      }

      BEAT_RANGES.forEach((_, idx) => {
        const el = textRefs.current[idx];
        if (!el) return;
        const opacity = getBeatOpacity(progress, idx);
        const translateY = (1 - opacity) * 14;
        el.style.opacity = `${opacity}`;
        el.style.transform = `translate3d(0, ${translateY}px, 0)`;
      });

      if (scrollCueRef.current) {
        scrollCueRef.current.style.opacity = `${Math.max(0, 1 - progress * 10)}`;
      }
    };

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      vw = window.innerWidth;
      vh = window.innerHeight;
      canvas.width = Math.floor(vw * dpr);
      canvas.height = Math.floor(vh * dpr);
      canvas.style.width = `${vw}px`;
      canvas.style.height = `${vh}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      draw(performance.now());
    };

    resize();
    window.addEventListener("resize", resize);

    if (reducedMotion || !isStageVisible) {
      draw(performance.now());
      return () => {
        disposed = true;
        window.removeEventListener("resize", resize);
      };
    }

    const tick = (now: number) => {
      draw(now);
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);

    return () => {
      disposed = true;
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
    };
  }, [product, isStageVisible, reducedMotion]);

  return (
    <section
      ref={wrapperRef}
      aria-label={`${product.name} scroll experience`}
      className="relative h-[200vh] w-full bg-[#06080c]"
    >
      {/* Thin top progress line matching real load percentage */}
      <div
        aria-hidden="true"
        className={`pointer-events-none fixed top-0 left-0 right-0 z-50 h-[3px] bg-white/10 transition-opacity duration-500 ${
          loadProgress >= 100 ? "opacity-0" : "opacity-100"
        }`}
      >
        <div
          className="h-full transition-[width] duration-150 ease-out"
          style={{
            width: `${loadProgress}%`,
            backgroundColor: product.accent,
          }}
        />
      </div>

      <div className="sticky top-0 h-[100dvh] w-full overflow-hidden bg-[#06080c]">
        {/* Background frame canvas */}
        <canvas
          ref={bgCanvasRef}
          aria-hidden="true"
          className="absolute inset-0 z-0 h-full w-full"
        />

        {/* Visible error banner if any frame failed to load */}
        {frameError && (
          <div
            role="alert"
            className="absolute top-20 left-1/2 -translate-x-1/2 z-50 rounded-xl border border-red-500/60 bg-red-950/90 px-4 py-2.5 text-xs font-medium text-red-100 shadow-lg"
          >
            {frameError}
          </div>
        )}

        {/* Soft accent glow behind the can */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-[5] flex items-center justify-center"
        >
          <div
            className="h-[46vh] w-[46vh] max-w-[460px] max-h-[460px] rounded-full blur-[90px] opacity-35 transition-colors duration-500"
            style={{ backgroundColor: product.accent }}
          />
        </div>

        {/* Secondary atmospheric effects canvas */}
        <EffectsCanvas
          flavourId={product.id}
          accent={product.accent}
          isActive={isStageVisible}
          reducedMotion={reducedMotion}
          scrollProgressRef={smoothedProgressRef}
          mouseOffsetRef={mouseOffsetRef}
        />

        {/* Real can.png image layer — shown immediately */}
        <div
          ref={canStageRef}
          className="pointer-events-none absolute inset-0 z-20 will-change-transform"
        >
          {product.id === "ultra-white" ? (
            <div
              ref={ultraAnchorRef}
              className="absolute left-1/2 flex flex-col items-center will-change-transform"
              style={{
                transform: "translateX(-50%)",
                transformOrigin: "bottom center",
              }}
            >
              <CanImage
                product={product}
                className="h-full w-auto max-w-[48vw]"
              />
              <div
                aria-hidden="true"
                className="-mt-3 h-5 w-40 rounded-full bg-black/45 blur-md"
              />
            </div>
          ) : (
            <div className="flex h-full w-full items-center justify-center -translate-y-[15vh] md:-translate-y-[3vh]">
              <div ref={canTransformRef} className="will-change-transform">
                <CanImage
                  product={product}
                  className="h-[38vh] md:h-[63vh] w-auto max-w-[48vw]"
                />
              </div>
            </div>
          )}
        </div>

        {/* Four scrollytelling text lines: >=5vw from edges, never overlapping the can */}
        <div className="pointer-events-none absolute inset-0 z-30">
          {product.lines.map((line, idx) => {
            const isLeft = idx % 2 === 0;
            return (
              <div
                key={`${product.id}-line-${idx}`}
                className={`absolute ${
                  isLeft
                    ? "max-md:bottom-24 max-md:left-[5vw] max-md:right-[5vw] max-md:flex max-md:justify-center md:top-1/2 md:-translate-y-1/2 md:left-[7vw] md:text-left"
                    : "max-md:bottom-24 max-md:left-[5vw] max-md:right-[5vw] max-md:flex max-md:justify-center md:top-1/2 md:-translate-y-1/2 md:right-[7vw] md:text-right"
                }`}
              >
                <div
                  ref={(el) => {
                    textRefs.current[idx] = el;
                  }}
                  style={{ opacity: idx === 0 ? 1 : 0 }}
                  className="will-change-transform w-full max-w-[25vw] min-w-[220px] max-md:max-w-md rounded-2xl bg-black/75 px-5 py-4 backdrop-blur-md border border-white/20 shadow-[0_14px_40px_rgba(0,0,0,0.55)]"
                >
                  <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-white/75 mb-1.5">
                    {product.subtitle}
                  </p>
                  <h2
                    className="font-display text-2xl sm:text-3xl md:text-4xl lg:text-5xl leading-[1.02] text-white"
                    style={{
                      textShadow: "0 2px 16px rgba(0,0,0,0.55)",
                    }}
                  >
                    {line}
                  </h2>
                </div>
              </div>
            );
          })}
        </div>

        {/* Scroll cue below the can */}
        <div
          ref={scrollCueRef}
          aria-hidden="true"
          className="pointer-events-none absolute bottom-16 md:bottom-[7vh] left-1/2 -translate-x-1/2 z-30 flex flex-col items-center gap-1 text-white/85"
        >
          <span className="rounded-full bg-black/45 px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.25em] backdrop-blur-sm border border-white/10">
            Scroll to explore
          </span>
          <span className="h-3 w-[1px] bg-white/60" />
        </div>
      </div>
    </section>
  );
}
