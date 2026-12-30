import { signal } from "nsh";
import type { Model } from "../src/tuning";
import coupeUrl from "../src/art/coupe.svg?url";
import truckUrl from "../src/art/truck.svg?url";
import racerUrl from "../src/art/racer.svg?url";

export const paints = {
  朱红: 4,
  金黄: 44,
  翡翠: 154,
  海蓝: 213,
  紫罗兰: 268,
  桃粉: 333,
} as const;

export type Paint = keyof typeof paints;
export const paintKeys = Object.keys(paints) as Paint[];

export function hslToHex(h: number, sPct: number, lPct: number): string {
  const hue = ((h % 360) + 360) % 360;
  const s = sPct / 100;
  const l = lPct / 100;
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
  const m = l - c / 2;

  let r = 0;
  let g = 0;
  let b = 0;
  if (hue < 60) [r, g, b] = [c, x, 0];
  else if (hue < 120) [r, g, b] = [x, c, 0];
  else if (hue < 180) [r, g, b] = [0, c, x];
  else if (hue < 240) [r, g, b] = [0, x, c];
  else if (hue < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];

  const toHex = (v: number) =>
    Math.round((v + m) * 255)
      .toString(16)
      .padStart(2, "0");
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

const templateUrls: Record<Model, string> = {
  coupe: coupeUrl,
  truck: truckUrl,
  racer: racerUrl,
};

const templates: Partial<Record<Model, string>> = {};
const liveryCache = new Map<string, string>();
let loadPromise: Promise<void> | undefined;

export const liveryReady = signal(false);

export function loadLiveryTemplates(): Promise<void> {
  if (loadPromise) return loadPromise;
  loadPromise = Promise.all(
    (Object.keys(templateUrls) as Model[]).map(async (model) => {
      const response = await fetch(templateUrls[model]);
      templates[model] = await response.text();
    }),
  )
    .then(() => {
      liveryReady.set(true);
    })
    .catch((err) => {
      console.error("Failed to load car SVG templates", err);
    });
  return loadPromise;
}

export function buildLiverySvg(model: Model, paint: Paint, num: string): string | null {
  const raw = templates[model];
  if (!raw) return null;
  const hue = paints[paint];
  const digits = num || "0";

  // Convert hsl(var(--hue, 4), S%, L%) to hex so resvg renders every stop and fill reliably.
  const recolored = raw.replace(
    /hsl\(\s*var\(--hue,\s*4\)\s*,\s*([0-9.]+)%\s*,\s*([0-9.]+)%\s*\)/g,
    (_, s, l) => hslToHex(hue, Number(s), Number(l)),
  );

  // Replace dy=".36em" with explicit y baseline offset for consistent resvg vertical centering.
  const fontSize = digits.length === 2 ? 39 : 50;
  const textY = digits.length === 2 ? 184 : 188;
  return recolored
    .replace('y="170" dy=".36em"', `y="${textY}"`)
    .replace('font-size="50"', `font-size="${fontSize}"`)
    .replace(">7</text>", `>${digits}</text>`);
}

export function liveryUrl(model: Model, paint: Paint, num: string): string | null {
  // Read readiness signal so Image bindings refresh once templates finish loading.
  if (!liveryReady()) return null;
  const key = `${model}:${paint}:${num || "0"}`;
  const cached = liveryCache.get(key);
  if (cached) return cached;

  const svg = buildLiverySvg(model, paint, num);
  if (!svg) return null;

  const blobUrl = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
  liveryCache.set(key, blobUrl);
  return blobUrl;
}

export function paintSwatchColor(paint: Paint): string {
  return hslToHex(paints[paint], 88, 52);
}
