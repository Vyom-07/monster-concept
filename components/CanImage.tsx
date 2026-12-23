"use client";

import React, { useState } from "react";
import type { FlavourProduct } from "@/data/products";

interface CanImageProps {
  product: FlavourProduct;
  className?: string;
  loading?: "eager" | "lazy";
}

/**
 * Renders the real can.png image file for a flavour.
 * Shows a visible error naming the failed path if missing or unable to load.
 */
export function CanImage({
  product,
  className = "",
  loading = "eager",
}: CanImageProps) {
  const [failedPath, setFailedPath] = useState<string | null>(null);
  const canSrc = product.assets.can;

  if (!canSrc) {
    return (
      <div
        role="alert"
        className="rounded-xl border border-red-500/60 bg-red-950/85 px-4 py-3 text-xs font-medium text-red-100 shadow-lg"
      >
        Image missing: /images/{product.id}/can.png
      </div>
    );
  }

  if (failedPath) {
    return (
      <div
        role="alert"
        className="rounded-xl border border-red-500/60 bg-red-950/85 px-4 py-3 text-xs font-medium text-red-100 shadow-lg"
      >
        Failed to load image: {failedPath}
      </div>
    );
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={canSrc}
      alt={`${product.name} — ${product.subtitle} can`}
      loading={loading}
      draggable={false}
      onError={() => setFailedPath(canSrc)}
      className={`select-none object-contain drop-shadow-[0_24px_48px_rgba(0,0,0,0.55)] ${className}`}
    />
  );
}
