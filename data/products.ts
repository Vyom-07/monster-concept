import framesManifest from "./frames-manifest.json";

export type FlavourId = "mango-loco" | "wild-passion" | "ultra-white";

export interface FlavourAssetManifest {
  frames: string[];
  can: string | null;
  canTransparent: boolean | null;
}

export interface FlavourProduct {
  id: FlavourId;
  name: string;
  shortName: string;
  subtitle: string;
  accent: string;
  gradientFrom: string;
  gradientTo: string;
  theme?: string;
  frameCount: number;
  lines: [string, string, string, string];
  tasteNotes: [string, string, string];
  mood: string;
  moodTitle: string;
  assets: FlavourAssetManifest;
}

const manifest = framesManifest as Record<FlavourId, FlavourAssetManifest>;

export const PRODUCTS: FlavourProduct[] = [
  {
    id: "mango-loco",
    name: "Mango Loco",
    shortName: "Mango Loco",
    subtitle: "Juice Monster",
    accent: "#FF9E1B",
    gradientFrom: "#14A7E0",
    gradientTo: "#06618F",
    frameCount: 96,
    lines: [
      "Go loco.",
      "Mango-forward juice with an energy kick.",
      "A fiesta in every sip.",
      "Mango Loco. Unleash it.",
    ],
    tasteNotes: [
      "Ripe tropical mango",
      "Sun-bright citrus zest",
      "Rich, juicy finish",
    ],
    moodTitle: "Fiesta Daylight",
    mood: "Vibrant street colour, warm marigold air, and high-energy rhythm from first pour to last drop.",
    assets: manifest["mango-loco"],
  },
  {
    id: "wild-passion",
    name: "Ultra Wild Passion",
    shortName: "Wild Passion",
    subtitle: "Monster Energy",
    accent: "#E9C46A",
    gradientFrom: "#B59AD1",
    gradientTo: "#4B2E6F",
    frameCount: 192,
    lines: [
      "Get wild.",
      "Passion fruit, light and bright.",
      "Lost in the violet hour.",
      "Ultra Wild Passion.",
    ],
    tasteNotes: [
      "Tangy passion fruit",
      "Light botanical lift",
      "Crisp, lingering brightness",
    ],
    moodTitle: "Violet Hour",
    mood: "Dusk mist drifting over warm gold highlights—effortless, electric, and untamed.",
    assets: manifest["wild-passion"],
  },
  {
    id: "ultra-white",
    name: "Ultra",
    shortName: "Ultra",
    subtitle: "Monster Energy, zero sugar, 500 ml",
    accent: "#7FDBFF",
    gradientFrom: "#9CC7E3",
    gradientTo: "#16324A",
    theme: "snowy mountains, glacier, ice",
    frameCount: 192,
    lines: [
      "Stay cool.",
      "Zero sugar. Crisp and light.",
      "Cold as it gets.",
      "Ultra.",
    ],
    tasteNotes: [
      "Clean citrus chill",
      "Zero-sugar crispness",
      "Glacier-cold finish",
    ],
    moodTitle: "Alpine Zero",
    mood: "Snowy mountains, cut glacier ice, and crystalline air at the summit.",
    assets: manifest["ultra-white"],
  },
];

export function getProductById(id: FlavourId): FlavourProduct {
  return PRODUCTS.find((p) => p.id === id) ?? PRODUCTS[0];
}
