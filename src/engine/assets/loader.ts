/** Browser asset loading: PNG -> palette-indexed images, JSON text, manifests. */
import { rgbToPaletteIndex } from "../video/palette.ts";
import type { AnimDef, ArtAtlas, SpriteSheet, Texture, UiSheet } from "../video/image.ts";

interface ManifestGrid {
  file: string;
  fw: number;
  fh: number;
  cols: number;
  rows: number;
  worldW?: number;
  worldH?: number;
  anims?: Record<string, AnimDef>;
  firstChar?: number;
}

interface ArtManifest {
  version: number;
  textures: Record<string, { file: string; w?: number; h?: number }>;
  sprites: Record<string, ManifestGrid>;
  ui: Record<string, ManifestGrid>;
}

interface RawImage {
  w: number;
  h: number;
  data: Uint8ClampedArray;
}

async function loadRawImage(url: string): Promise<RawImage> {
  const img = new Image();
  img.decoding = "async";
  img.src = url;
  await img.decode();
  const canvas = document.createElement("canvas");
  canvas.width = img.naturalWidth;
  canvas.height = img.naturalHeight;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("2D canvas unavailable for image decoding");
  ctx.drawImage(img, 0, 0);
  const id = ctx.getImageData(0, 0, canvas.width, canvas.height);
  return { w: canvas.width, h: canvas.height, data: id.data };
}

function toIndices(img: RawImage, allowTransparent: boolean, label: string): Int16Array {
  const out = new Int16Array(img.w * img.h);
  const data = img.data;
  for (let i = 0; i < img.w * img.h; i++) {
    const a = data[i * 4 + 3]!;
    if (a < 128) {
      if (!allowTransparent) {
        out[i] = 0;
        continue;
      }
      out[i] = -1;
      continue;
    }
    const idx = rgbToPaletteIndex(data[i * 4]!, data[i * 4 + 1]!, data[i * 4 + 2]!);
    if (idx < 0) {
      const x = i % img.w;
      const y = Math.floor(i / img.w);
      throw new Error(`${label}: pixel (${x},${y}) RGB(${data[i * 4]},${data[i * 4 + 1]},${data[i * 4 + 2]}) is not in the master palette`);
    }
    out[i] = idx;
  }
  return out;
}

export async function loadArtAtlas(baseUrl = "./art/"): Promise<ArtAtlas> {
  const res = await fetch(baseUrl + "manifest.json");
  if (!res.ok) throw new Error(`Failed to load art manifest (${res.status})`);
  const manifest = (await res.json()) as ArtManifest;
  const textures = new Map<string, Texture>();
  const sprites = new Map<string, SpriteSheet>();
  const ui = new Map<string, UiSheet>();
  const errors: string[] = [];

  const jobs: Promise<void>[] = [];
  for (const [name, def] of Object.entries(manifest.textures)) {
    jobs.push(
      (async () => {
        try {
          const img = await loadRawImage(baseUrl + def.file);
          const ew = def.w ?? 64;
          const eh = def.h ?? 64;
          if (img.w !== ew || img.h !== eh) throw new Error(`expected ${ew}x${eh}, got ${img.w}x${img.h}`);
          const idx = toIndices(img, false, `texture ${name}`);
          textures.set(name, { name, w: img.w, h: img.h, pixels: Uint8Array.from(idx, (v) => v & 0xff) });
        } catch (e) {
          errors.push(`texture ${name}: ${(e as Error).message}`);
        }
      })(),
    );
  }
  const loadGrid = (kind: "sprite" | "ui", name: string, def: ManifestGrid) => {
    return (async () => {
      try {
        const img = await loadRawImage(baseUrl + def.file);
        const ew = def.fw * def.cols;
        const eh = def.fh * def.rows;
        if (img.w !== ew || img.h !== eh) throw new Error(`expected ${ew}x${eh}, got ${img.w}x${img.h}`);
        const idx = toIndices(img, true, `${kind} ${name}`);
        const anims = def.anims ?? {};
        if (kind === "sprite") {
          sprites.set(name, { name, fw: def.fw, fh: def.fh, cols: def.cols, rows: def.rows, pixels: idx, anims, worldW: def.worldW ?? 32, worldH: def.worldH ?? 32 });
        } else {
          ui.set(name, { name, fw: def.fw, fh: def.fh, cols: def.cols, rows: def.rows, pixels: idx, anims, firstChar: def.firstChar });
        }
      } catch (e) {
        errors.push(`${kind} ${name}: ${(e as Error).message}`);
      }
    })();
  };
  for (const [name, def] of Object.entries(manifest.sprites)) jobs.push(loadGrid("sprite", name, def));
  for (const [name, def] of Object.entries(manifest.ui)) jobs.push(loadGrid("ui", name, def));
  await Promise.all(jobs);
  if (errors.length > 0) throw new Error(`Asset load errors:\n${errors.join("\n")}`);
  return { textures, sprites, ui };
}

export async function loadJson<T>(url: string): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Failed to load ${url} (${res.status})`);
  return (await res.json()) as T;
}

export async function loadText(url: string): Promise<string> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Failed to load ${url} (${res.status})`);
  return await res.text();
}
