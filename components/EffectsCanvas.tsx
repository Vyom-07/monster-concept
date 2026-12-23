"use client";

import React, { useEffect, useRef } from "react";
import type { FlavourId } from "@/data/products";

interface EffectsCanvasProps {
  flavourId: FlavourId;
  accent: string;
  isActive: boolean;
  reducedMotion: boolean;
  scrollProgressRef: React.MutableRefObject<number>;
  mouseOffsetRef: React.MutableRefObject<{ x: number; y: number }>;
}

interface Petal {
  x: number;
  y: number;
  size: number;
  speedY: number;
  speedX: number;
  rot: number;
  rotSpeed: number;
  isDroplet: boolean;
  color: string;
  alpha: number;
}

interface Firefly {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  phase: number;
  phaseSpeed: number;
}

interface MistBand {
  x: number;
  y: number;
  w: number;
  h: number;
  speed: number;
  alpha: number;
}

interface Snowflake {
  x: number;
  y: number;
  r: number;
  vy: number;
  vx: number;
  alpha: number;
  swayPhase: number;
}

const MARIGOLD_COLORS = ["#FF9E1B", "#FFB703", "#FB8500", "#FFD166"];

/**
 * Lightweight secondary canvas for flavour-specific atmospheric effects:
 * - mango-loco: falling marigold petals, juice droplets, and top papel-picado banner
 * - wild-passion: drifting violet mist and golden fireflies
 * - ultra-white: gentle snowfall and scroll-driven frost vignette
 */
export function EffectsCanvas({
  flavourId,
  accent,
  isActive,
  reducedMotion,
  scrollProgressRef,
  mouseOffsetRef,
}: EffectsCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let rafId = 0;
    let width = window.innerWidth;
    let height = window.innerHeight;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    window.addEventListener("resize", resize);

    // Initialize particle pools per flavour
    const petals: Petal[] = Array.from({ length: 28 }, (_, i) => ({
      x: Math.random() * width,
      y: Math.random() * height,
      size: 5 + Math.random() * 8,
      speedY: 0.7 + Math.random() * 1.4,
      speedX: (Math.random() - 0.5) * 0.8,
      rot: Math.random() * Math.PI * 2,
      rotSpeed: (Math.random() - 0.5) * 0.03,
      isDroplet: i % 4 === 0,
      color: MARIGOLD_COLORS[i % MARIGOLD_COLORS.length],
      alpha: 0.55 + Math.random() * 0.35,
    }));

    const fireflies: Firefly[] = Array.from({ length: 26 }, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      vx: (Math.random() - 0.5) * 0.45,
      vy: (Math.random() - 0.5) * 0.35,
      radius: 1.8 + Math.random() * 2.8,
      phase: Math.random() * Math.PI * 2,
      phaseSpeed: 0.02 + Math.random() * 0.025,
    }));

    const mistBands: MistBand[] = Array.from({ length: 5 }, (_, i) => ({
      x: Math.random() * width,
      y: height * (0.2 + i * 0.16),
      w: 360 + Math.random() * 320,
      h: 90 + Math.random() * 80,
      speed: (i % 2 === 0 ? 1 : -1) * (0.25 + Math.random() * 0.3),
      alpha: 0.06 + Math.random() * 0.06,
    }));

    const snowflakes: Snowflake[] = Array.from({ length: 55 }, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      r: 1.2 + Math.random() * 2.8,
      vy: 0.55 + Math.random() * 1.2,
      vx: (Math.random() - 0.5) * 0.35,
      alpha: 0.35 + Math.random() * 0.5,
      swayPhase: Math.random() * Math.PI * 2,
    }));

    const drawPapelPicado = (time: number, px: number) => {
      const flagWidth = 54;
      const flagHeight = 38;
      const count = Math.ceil(width / flagWidth) + 2;
      const bannerColors = ["#FF9E1B", "#14A7E0", "#FF5E5B", "#FFD166"];

      ctx.save();
      ctx.translate(px * 0.35, 0);

      // Hanging string
      ctx.beginPath();
      ctx.strokeStyle = "rgba(255, 255, 255, 0.35)";
      ctx.lineWidth = 1.5;
      for (let i = 0; i <= count; i++) {
        const x = i * flagWidth - flagWidth * 0.5;
        const sag = Math.sin((i / count) * Math.PI) * 10;
        if (i === 0) ctx.moveTo(x, 62 + sag);
        else ctx.lineTo(x, 62 + sag);
      }
      ctx.stroke();

      for (let i = 0; i < count; i++) {
        const baseX = i * flagWidth - flagWidth * 0.5;
        const sag = Math.sin(((i + 0.5) / count) * Math.PI) * 10;
        const sway = Math.sin(time * 0.0018 + i * 0.6) * 2.2;
        const topY = 62 + sag;

        ctx.save();
        ctx.translate(baseX + flagWidth / 2, topY);
        ctx.rotate((sway * Math.PI) / 180);

        ctx.beginPath();
        ctx.moveTo(-flagWidth * 0.44, 0);
        ctx.lineTo(flagWidth * 0.44, 0);
        ctx.lineTo(flagWidth * 0.44, flagHeight * 0.72);
        ctx.lineTo(0, flagHeight);
        ctx.lineTo(-flagWidth * 0.44, flagHeight * 0.72);
        ctx.closePath();

        ctx.fillStyle = bannerColors[i % bannerColors.length];
        ctx.globalAlpha = 0.78;
        ctx.fill();

        // Cutout diamond
        ctx.globalCompositeOperation = "destination-out";
        ctx.beginPath();
        ctx.moveTo(0, 10);
        ctx.lineTo(8, 19);
        ctx.lineTo(0, 28);
        ctx.lineTo(-8, 19);
        ctx.closePath();
        ctx.fill();

        ctx.restore();
      }
      ctx.restore();
    };

    const drawFrostVignette = (progress: number) => {
      const intensity = 0.14 + Math.min(1, Math.max(0, progress)) * 0.52;
      const cx = width / 2;
      const cy = height / 2;
      const innerR = Math.min(width, height) * (0.48 - progress * 0.12);
      const outerR = Math.hypot(cx, cy) * 1.05;

      const grad = ctx.createRadialGradient(cx, cy, Math.max(40, innerR), cx, cy, outerR);
      grad.addColorStop(0, "rgba(200, 238, 255, 0)");
      grad.addColorStop(0.65, `rgba(165, 224, 250, ${intensity * 0.35})`);
      grad.addColorStop(1, `rgba(225, 246, 255, ${intensity})`);

      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, height);
    };

    const renderFrame = (time: number) => {
      ctx.clearRect(0, 0, width, height);

      const px = mouseOffsetRef.current.x;
      const py = mouseOffsetRef.current.y;
      const progress = scrollProgressRef.current;

      if (reducedMotion) {
        // Respect prefers-reduced-motion: no particles, only static frost vignette for ultra-white
        if (flavourId === "ultra-white") {
          drawFrostVignette(1);
        }
        return;
      }

      if (flavourId === "mango-loco") {
        drawPapelPicado(time, px);

        for (const p of petals) {
          p.y += p.speedY;
          p.x += p.speedX + Math.sin(time * 0.001 + p.rot) * 0.35;
          p.rot += p.rotSpeed;

          if (p.y > height + 20) {
            p.y = -20;
            p.x = Math.random() * width;
          }
          if (p.x < -20) p.x = width + 20;
          if (p.x > width + 20) p.x = -20;

          ctx.save();
          ctx.translate(p.x + px * 0.6, p.y + py * 0.6);
          ctx.rotate(p.rot);
          ctx.globalAlpha = p.alpha;
          ctx.fillStyle = p.color;

          if (p.isDroplet) {
            ctx.beginPath();
            ctx.moveTo(0, -p.size * 0.8);
            ctx.quadraticCurveTo(p.size * 0.6, p.size * 0.2, 0, p.size * 0.7);
            ctx.quadraticCurveTo(-p.size * 0.6, p.size * 0.2, 0, -p.size * 0.8);
            ctx.fill();
          } else {
            ctx.beginPath();
            ctx.ellipse(0, 0, p.size, p.size * 0.48, 0, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();
        }
      } else if (flavourId === "wild-passion") {
        // Drifting violet mist
        for (const m of mistBands) {
          m.x += m.speed;
          if (m.speed > 0 && m.x - m.w > width) m.x = -m.w;
          if (m.speed < 0 && m.x + m.w < 0) m.x = width + m.w;

          const grad = ctx.createRadialGradient(
            m.x + px * 0.3,
            m.y + py * 0.3,
            10,
            m.x + px * 0.3,
            m.y + py * 0.3,
            m.w * 0.55
          );
          grad.addColorStop(0, `rgba(196, 167, 231, ${m.alpha})`);
          grad.addColorStop(1, "rgba(75, 46, 111, 0)");
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.ellipse(m.x + px * 0.3, m.y + py * 0.3, m.w * 0.55, m.h, 0, 0, Math.PI * 2);
          ctx.fill();
        }

        // Golden fireflies
        for (const f of fireflies) {
          f.x += f.vx;
          f.y += f.vy;
          f.phase += f.phaseSpeed;

          if (f.x < -10) f.x = width + 10;
          if (f.x > width + 10) f.x = -10;
          if (f.y < -10) f.y = height + 10;
          if (f.y > height + 10) f.y = -10;

          const glow = 0.25 + ((Math.sin(f.phase) + 1) / 2) * 0.75;
          const fx = f.x + px * 0.55;
          const fy = f.y + py * 0.55;

          const grad = ctx.createRadialGradient(fx, fy, 0, fx, fy, f.radius * 5);
          grad.addColorStop(0, `rgba(233, 196, 106, ${glow})`);
          grad.addColorStop(0.4, `rgba(233, 196, 106, ${glow * 0.35})`);
          grad.addColorStop(1, "rgba(233, 196, 106, 0)");

          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(fx, fy, f.radius * 5, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (flavourId === "ultra-white") {
        // Gentle snowfall
        for (const s of snowflakes) {
          s.swayPhase += 0.015;
          s.y += s.vy;
          s.x += s.vx + Math.sin(s.swayPhase) * 0.3;

          if (s.y > height + 10) {
            s.y = -10;
            s.x = Math.random() * width;
          }
          if (s.x < -10) s.x = width + 10;
          if (s.x > width + 10) s.x = -10;

          ctx.beginPath();
          ctx.arc(s.x + px * 0.45, s.y + py * 0.45, s.r, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(255, 255, 255, ${s.alpha})`;
          ctx.fill();
        }

        drawFrostVignette(progress);
      }
    };

    if (reducedMotion) {
      renderFrame(0);
      return () => {
        window.removeEventListener("resize", resize);
      };
    }

    if (!isActive) {
      return () => {
        window.removeEventListener("resize", resize);
      };
    }

    const loop = (time: number) => {
      renderFrame(time);
      rafId = window.requestAnimationFrame(loop);
    };
    rafId = window.requestAnimationFrame(loop);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
    };
  }, [flavourId, accent, isActive, reducedMotion, scrollProgressRef, mouseOffsetRef]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-10 h-full w-full"
    />
  );
}
