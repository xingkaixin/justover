import { Storage } from "nsh";
import { models, surfaces, tuning, type Model, type Surface, type Tuning } from "../src/tuning";
import { paints, type Paint } from "./livery";

export interface GarageSetup {
  surface: Surface;
  shuffle: boolean;
  model: Model;
  paint: Paint;
  number: string;
}

export const surfaceKeys = Object.keys(surfaces) as Surface[];
export const modelKeys = Object.keys(models) as Model[];

export const defaultGarage: GarageSetup = {
  surface: "wood",
  shuffle: false,
  model: "coupe",
  paint: "朱红",
  number: "7",
};

function sanitizeGarage(raw: unknown): GarageSetup {
  if (!raw || typeof raw !== "object") return { ...defaultGarage };
  const candidate = raw as Partial<GarageSetup>;
  const surface: Surface =
    candidate.surface && candidate.surface in surfaces ? candidate.surface : defaultGarage.surface;
  const model: Model =
    candidate.model && candidate.model in models ? candidate.model : defaultGarage.model;
  const paint: Paint =
    candidate.paint && candidate.paint in paints ? candidate.paint : defaultGarage.paint;
  const number =
    typeof candidate.number === "string"
      ? candidate.number.replace(/[^0-9]/g, "").slice(0, 2) || defaultGarage.number
      : defaultGarage.number;
  return {
    surface,
    shuffle: Boolean(candidate.shuffle),
    model,
    paint,
    number,
  };
}

export function recordKeyFor(surface: Surface, model: Model): string {
  return surface === "wood" && model === "coupe" ? "edgeBest" : `edgeBest-${surface}-${model}`;
}

export function pickNextSurface(current: Surface): Surface {
  const others = surfaceKeys.filter((k) => k !== current);
  return others[Math.floor(Math.random() * others.length)] ?? current;
}

export function activeTuning(setup: GarageSetup): Tuning {
  return tuning(setup.surface, setup.model);
}

export async function loadGarageSetup(): Promise<GarageSetup> {
  try {
    const saved = await Storage.getItem("garage");
    if (!saved) return { ...defaultGarage };
    return sanitizeGarage(JSON.parse(saved));
  } catch {
    return { ...defaultGarage };
  }
}

export async function saveGarageSetup(setup: GarageSetup): Promise<void> {
  await Storage.setItem("garage", JSON.stringify(setup)).catch(() => {});
}

export async function loadBestRecord(key: string): Promise<number> {
  try {
    const raw = await Storage.getItem(key);
    const parsed = Number(raw);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : Infinity;
  } catch {
    return Infinity;
  }
}

export async function saveBestRecord(key: string, value: number): Promise<void> {
  await Storage.setItem(key, String(value)).catch(() => {});
}
