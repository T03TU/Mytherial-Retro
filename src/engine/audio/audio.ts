/** WebAudio playback for generated WAV SFX and looping music. Browser-only. */

export interface AudioManifest {
  sfx: Record<string, { file: string; volume?: number }>;
  music: Record<string, { file: string; volume?: number; loop?: boolean }>;
}

interface SfxDef {
  buffer: AudioBuffer;
  volume: number;
}

interface MusicDef {
  buffer: AudioBuffer;
  volume: number;
  loop: boolean;
}

export interface PlaySfxOptions {
  /** 0..1 additional gain (distance attenuation etc.). */
  gain?: number;
  /** -1 (left) .. 1 (right). */
  pan?: number;
  /** Playback rate multiplier (default 1). */
  pitch?: number;
}

export class AudioSystem {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private sfx = new Map<string, SfxDef>();
  private music = new Map<string, MusicDef>();
  private currentMusic: AudioBufferSourceNode | null = null;
  private currentMusicName = "";
  private sfxVolume = 0.8;
  private musicVolume = 0.65;
  private pendingMusic: string | null = null;
  private fadeTimer: number | null = null;
  loaded = false;

  /** Create the AudioContext (call from a user gesture). */
  unlock(): void {
    if (!this.ctx) {
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return;
      const ctx = new Ctor();
      this.ctx = ctx;
      this.masterGain = ctx.createGain();
      this.masterGain.gain.value = 1;
      this.masterGain.connect(ctx.destination);
      this.sfxGain = ctx.createGain();
      this.sfxGain.gain.value = this.sfxVolume;
      this.sfxGain.connect(this.masterGain);
      this.musicGain = ctx.createGain();
      this.musicGain.gain.value = this.musicVolume;
      this.musicGain.connect(this.masterGain);
    }
    if (this.ctx.state === "suspended") void this.ctx.resume();
    if (this.pendingMusic) {
      const m = this.pendingMusic;
      this.pendingMusic = null;
      this.playMusic(m);
    }
  }

  get context(): AudioContext | null {
    return this.ctx;
  }

  async load(manifestUrl: string, baseUrl: string): Promise<void> {
    const manifest = (await (await fetch(manifestUrl)).json()) as AudioManifest;
    this.unlock();
    const ctx = this.ctx;
    if (!ctx) throw new Error("AudioContext unavailable");
    const decode = async (file: string): Promise<AudioBuffer> => {
      const res = await fetch(baseUrl + file);
      if (!res.ok) throw new Error(`Failed to fetch audio ${file}: ${res.status}`);
      const data = await res.arrayBuffer();
      return await ctx.decodeAudioData(data);
    };
    const jobs: Promise<void>[] = [];
    for (const [name, def] of Object.entries(manifest.sfx)) {
      jobs.push(
        decode(def.file).then((buf) => {
          this.sfx.set(name, { buffer: buf, volume: def.volume ?? 0.8 });
        }),
      );
    }
    for (const [name, def] of Object.entries(manifest.music)) {
      jobs.push(
        decode(def.file).then((buf) => {
          this.music.set(name, { buffer: buf, volume: def.volume ?? 0.65, loop: def.loop ?? true });
        }),
      );
    }
    await Promise.all(jobs);
    this.loaded = true;
    this.setSfxVolume(this.sfxVolume);
    this.setMusicVolume(this.musicVolume);
  }

  setSfxVolume(v: number): void {
    this.sfxVolume = Math.max(0, Math.min(1, v));
    if (this.sfxGain) this.sfxGain.gain.value = this.sfxVolume;
  }

  setMusicVolume(v: number): void {
    this.musicVolume = Math.max(0, Math.min(1, v));
    if (this.musicGain && !this.currentMusic) this.musicGain.gain.value = this.musicVolume;
    if (this.musicGain && this.currentMusic) this.musicGain.gain.value = this.musicVolume;
  }

  getSfxVolume(): number {
    return this.sfxVolume;
  }

  getMusicVolume(): number {
    return this.musicVolume;
  }

  hasSfx(name: string): boolean {
    return this.sfx.has(name);
  }

  play(name: string, opts?: PlaySfxOptions): void {
    const ctx = this.ctx;
    const def = this.sfx.get(name);
    if (!ctx || !def || !this.sfxGain) return;
    if (ctx.state === "suspended") return;
    const src = ctx.createBufferSource();
    src.buffer = def.buffer;
    src.playbackRate.value = Math.max(0.25, Math.min(4, opts?.pitch ?? 1));
    const gain = ctx.createGain();
    gain.gain.value = def.volume * (opts?.gain ?? 1);
    src.connect(gain);
    let out: AudioNode = gain;
    if (opts?.pan !== undefined && Math.abs(opts.pan) > 0.01 && typeof ctx.createStereoPanner === "function") {
      const panner = ctx.createStereoPanner();
      panner.pan.value = Math.max(-1, Math.min(1, opts.pan));
      gain.connect(panner);
      out = panner;
    }
    out.connect(this.sfxGain);
    src.start();
  }

  /** Play a looping music track (crossfades from the current one). */
  playMusic(name: string): void {
    if (!name) {
      this.stopMusic();
      return;
    }
    if (name === this.currentMusicName && (this.currentMusic || this.pendingMusic === name)) return;
    if (!this.ctx || !this.musicGain) {
      this.pendingMusic = name;
      return;
    }
    const ctx = this.ctx;
    if (ctx.state === "suspended") {
      this.pendingMusic = name;
      return;
    }
    const def = this.music.get(name);
    if (!def) {
      this.currentMusicName = "";
      return;
    }
    this.stopCurrentMusic(0.25);
    this.currentMusicName = name;
    const src = ctx.createBufferSource();
    src.buffer = def.buffer;
    src.loop = def.loop;
    src.connect(this.musicGain);
    // Fade in.
    const now = ctx.currentTime;
    this.musicGain.gain.cancelScheduledValues(now);
    this.musicGain.gain.setValueAtTime(0.0001, now);
    this.musicGain.gain.linearRampToValueAtTime(this.musicVolume * def.volume, now + 0.6);
    src.start();
    this.currentMusic = src;
  }

  private stopCurrentMusic(fade = 0.2): void {
    const ctx = this.ctx;
    const cur = this.currentMusic;
    this.currentMusic = null;
    if (!ctx || !cur || !this.musicGain) return;
    const now = ctx.currentTime;
    try {
      this.musicGain.gain.cancelScheduledValues(now);
      this.musicGain.gain.setValueAtTime(Math.max(0.0001, this.musicGain.gain.value), now);
      this.musicGain.gain.linearRampToValueAtTime(0.0001, now + fade);
      cur.stop(now + fade + 0.05);
    } catch {
      /* already stopped */
    }
    if (this.fadeTimer !== null) window.clearTimeout(this.fadeTimer);
    this.fadeTimer = window.setTimeout(() => {
      this.fadeTimer = null;
    }, (fade + 0.1) * 1000);
  }

  stopMusic(): void {
    this.currentMusicName = "";
    this.pendingMusic = null;
    this.stopCurrentMusic(0.2);
  }

  getCurrentMusic(): string {
    return this.currentMusicName;
  }
}
