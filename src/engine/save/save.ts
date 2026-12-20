/** Save game storage. Uses localStorage (slots) with optional file export. */

export interface SaveSlotInfo {
  slot: string;
  version: number;
  savedAt: number;
  summary: string;
}

export class SaveStore {
  private readonly prefix: string;

  constructor(prefix = "mytherial_retro_") {
    this.prefix = prefix;
  }

  write(slot: string, data: unknown): boolean {
    try {
      localStorage.setItem(this.prefix + slot, JSON.stringify(data));
      return true;
    } catch {
      return false;
    }
  }

  read<T>(slot: string): T | null {
    try {
      const raw = localStorage.getItem(this.prefix + slot);
      if (!raw) return null;
      return JSON.parse(raw) as T;
    } catch {
      return null;
    }
  }

  remove(slot: string): void {
    try {
      localStorage.removeItem(this.prefix + slot);
    } catch {
      /* ignore */
    }
  }

  has(slot: string): boolean {
    try {
      return localStorage.getItem(this.prefix + slot) !== null;
    } catch {
      return false;
    }
  }

  /** List slots that look like saves (for a load menu). */
  list(prefixSlot = ""): SaveSlotInfo[] {
    const out: SaveSlotInfo[] = [];
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (!key || !key.startsWith(this.prefix)) continue;
        const slot = key.slice(this.prefix.length);
        if (!slot.startsWith(prefixSlot)) continue;
        const data = this.read<{ version?: number; savedAt?: number; summary?: string }>(slot);
        if (data) out.push({ slot, version: data.version ?? 0, savedAt: data.savedAt ?? 0, summary: data.summary ?? "" });
      }
    } catch {
      /* ignore */
    }
    return out.sort((a, b) => b.savedAt - a.savedAt);
  }
}

/** Settings persistence (not versioned save data). */
export interface Settings {
  mouseSensitivity: number; // degrees per mouse count
  sfxVolume: number; // 0..1
  musicVolume: number; // 0..1
  invertY: boolean;
  showFps: boolean;
  /** Strong glyph outline + high-contrast text colours (default on). */
  textContrast: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  mouseSensitivity: 0.16,
  sfxVolume: 0.8,
  musicVolume: 0.65,
  invertY: false,
  showFps: false,
  textContrast: true,
};

export function loadSettings(prefix = "mytherial_retro_"): Settings {
  try {
    const raw = localStorage.getItem(prefix + "settings");
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<Settings>;
    return { ...DEFAULT_SETTINGS, ...parsed };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(s: Settings, prefix = "mytherial_retro_"): void {
  try {
    localStorage.setItem(prefix + "settings", JSON.stringify(s));
  } catch {
    /* ignore */
  }
}
