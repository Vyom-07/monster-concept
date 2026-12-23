import fs from "node:fs";
import path from "node:path";

const FLAVOUR_IDS = ["mango-loco", "wild-passion", "ultra-white"];
const IMAGE_EXTENSIONS = new Set([".png", ".jpg", ".jpeg", ".webp", ".avif"]);

const rootDir = process.cwd();
const publicImagesDir = path.join(rootDir, "public", "images");
const outDir = path.join(rootDir, "data");
const outFile = path.join(outDir, "frames-manifest.json");

/**
 * Natural numeric comparator so frame_2.png sorts before frame_10.png,
 * regardless of filename prefix or zero-padding.
 */
function numericSort(a, b) {
  return a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" });
}

/**
 * Inspects a PNG file header/chunks to check whether it supports transparency
 * (IHDR colorType 4 or 6, or a tRNS chunk for indexed/RGB/grayscale PNGs).
 */
function checkPngTransparency(filePath) {
  try {
    const buf = fs.readFileSync(filePath);
    const pngSig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
    if (buf.length < 33 || !buf.subarray(0, 8).equals(pngSig)) {
      return null;
    }
    // IHDR chunk starts at byte 8 (4 len, 4 'IHDR', 13 data)
    const colorType = buf[25];
    if (colorType === 4 || colorType === 6) {
      return true;
    }
    // Scan chunks for tRNS
    let offset = 8;
    while (offset + 8 <= buf.length) {
      const length = buf.readUInt32BE(offset);
      const type = buf.subarray(offset + 4, offset + 8).toString("ascii");
      if (type === "tRNS") return true;
      if (type === "IEND") break;
      offset += 12 + length;
    }
    return false;
  } catch {
    return null;
  }
}

const manifest = {};
const warnings = [];

for (const id of FLAVOUR_IDS) {
  const flavourDir = path.join(publicImagesDir, id);
  const framesDir = path.join(flavourDir, "frames");
  const canPath = path.join(flavourDir, "can.png");

  let frames = [];
  if (fs.existsSync(framesDir) && fs.statSync(framesDir).isDirectory()) {
    const entries = fs.readdirSync(framesDir, { withFileTypes: true });
    frames = entries
      .filter((entry) => {
        if (!entry.isFile()) return false;
        const ext = path.extname(entry.name).toLowerCase();
        return IMAGE_EXTENSIONS.has(ext);
      })
      .map((entry) => entry.name)
      .sort(numericSort)
      .map((name) => `/images/${id}/frames/${name}`);
  }

  if (frames.length === 0) {
    warnings.push(`[manifest] Missing frames for "${id}" at public/images/${id}/frames/`);
  }

  const hasCan = fs.existsSync(canPath) && fs.statSync(canPath).isFile();
  let canTransparent = null;
  if (!hasCan) {
    warnings.push(`[manifest] Missing can.png for "${id}" at public/images/${id}/can.png`);
  } else {
    canTransparent = checkPngTransparency(canPath);
    if (canTransparent === false) {
      warnings.push(`[manifest] WARNING: public/images/${id}/can.png does NOT have an alpha/transparency channel.`);
    }
  }

  manifest[id] = {
    frames,
    can: hasCan ? `/images/${id}/can.png` : null,
    canTransparent,
  };
}

fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(outFile, JSON.stringify(manifest, null, 2) + "\n", "utf8");

if (warnings.length > 0) {
  console.warn("\nAsset check notices:");
  for (const w of warnings) console.warn("  " + w);
  console.warn("  -> Missing assets will render with flavour gradients and placeholders.\n");
} else {
  console.log("[manifest] All flavour frames and transparent cans verified.");
}
