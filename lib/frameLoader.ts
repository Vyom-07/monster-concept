import type { FlavourId } from "@/data/products";
import { PRODUCTS } from "@/data/products";

const MAX_CONCURRENT = 6;

// Module-level compressed Blob cache: zero decoded pixel memory, zero re-downloads on switch back
const blobCache = new Map<FlavourId, (Blob | null)[]>();
const completedFlavours = new Set<FlavourId>();

/**
 * Returns progressive frame indices:
 * 0 first, then every 8th, every 4th, every 2nd, then the rest.
 */
export function buildProgressiveOrder(count: number): number[] {
  if (count <= 0) return [];
  const seen = new Set<number>();
  const order: number[] = [];

  const push = (idx: number) => {
    if (idx >= 0 && idx < count && !seen.has(idx)) {
      seen.add(idx);
      order.push(idx);
    }
  };

  push(0);
  for (const stride of [8, 4, 2, 1]) {
    for (let i = 0; i < count; i += stride) {
      push(i);
    }
  }
  return order;
}

export function getCachedBlobs(
  id: FlavourId,
  count: number
): (Blob | null)[] {
  let arr = blobCache.get(id);
  if (!arr || arr.length !== count) {
    arr = new Array(count).fill(null);
    blobCache.set(id, arr);
  }
  return arr;
}

export function isFlavourCached(id: FlavourId): boolean {
  return completedFlavours.has(id);
}

/**
 * Finds the nearest loaded frame index to `targetIdx` (searching outward).
 */
export function findNearestLoadedIndex(
  frames: (Blob | null)[],
  targetIdx: number
): number {
  const len = frames.length;
  if (len === 0) return -1;
  const clamped = Math.min(len - 1, Math.max(0, targetIdx));
  if (frames[clamped]) return clamped;

  for (let d = 1; d < len; d++) {
    const left = clamped - d;
    if (left >= 0 && frames[left]) return left;
    const right = clamped + d;
    if (right < len && frames[right]) return right;
  }
  return -1;
}

/**
 * Loads a flavour's frames progressively as compressed Blobs with at most 6 concurrent requests.
 * Skips any indices already present in the module-level cache.
 */
export function loadFlavourProgressive(
  id: FlavourId,
  urls: string[],
  signal: AbortSignal,
  onProgress: (loadedCount: number, total: number) => void,
  onFrameLoaded?: (idx: number, blob: Blob) => void,
  onError?: (failedUrl: string) => void
): Promise<void> {
  const total = urls.length;
  if (total === 0) {
    onProgress(0, 0);
    return Promise.resolve();
  }

  const cache = getCachedBlobs(id, total);
  const order = buildProgressiveOrder(total);

  let alreadyLoaded = 0;
  const pending: number[] = [];
  for (const idx of order) {
    if (cache[idx]) {
      alreadyLoaded += 1;
    } else {
      pending.push(idx);
    }
  }

  onProgress(alreadyLoaded, total);
  if (cache[0] && onFrameLoaded) {
    onFrameLoaded(0, cache[0]);
  }

  if (pending.length === 0) {
    completedFlavours.add(id);
    return Promise.resolve();
  }

  return new Promise((resolve) => {
    let cursor = 0;
    let active = 0;
    let doneCount = alreadyLoaded;

    const launchNext = () => {
      if (signal.aborted) {
        if (active === 0) resolve();
        return;
      }
      if (cursor >= pending.length && active === 0) {
        completedFlavours.add(id);
        resolve();
        return;
      }

      while (
        active < MAX_CONCURRENT &&
        cursor < pending.length &&
        !signal.aborted
      ) {
        const idx = pending[cursor++];
        const src = urls[idx];
        active += 1;

        fetch(src, { signal })
          .then((res) => {
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            return res.blob();
          })
          .then((blob) => {
            active -= 1;
            if (signal.aborted) {
              if (active === 0) resolve();
              return;
            }
            cache[idx] = blob;
            if (onFrameLoaded) onFrameLoaded(idx, blob);
            doneCount += 1;
            onProgress(doneCount, total);
            launchNext();
          })
          .catch((err) => {
            active -= 1;
            if (signal.aborted || err?.name === "AbortError") {
              if (active === 0) resolve();
              return;
            }
            if (onError) onError(src);
            doneCount += 1;
            onProgress(doneCount, total);
            launchNext();
          });
      }
    };

    launchNext();
  });
}

/**
 * After the active flavour finishes, sequentially preloads the other flavours
 * in the background (still capped at 6 concurrent requests).
 */
export async function preloadOtherFlavours(
  activeId: FlavourId,
  signal: AbortSignal
): Promise<void> {
  const others = PRODUCTS.filter((p) => p.id !== activeId);
  for (const other of others) {
    if (signal.aborted) return;
    if (completedFlavours.has(other.id)) continue;
    await loadFlavourProgressive(
      other.id,
      other.assets.frames,
      signal,
      () => {}
    );
  }
}
