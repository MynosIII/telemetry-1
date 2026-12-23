"use client";

import { useEffect, useState } from "react";
import type { Race, RadioMessage } from "@/lib/pitwall/race";
import { gearFor, indexAtFraction } from "@/lib/pitwall/track";
import { voiceClip, type VoiceLine } from "@/lib/pitwall/voice";

/**
 * Race sound for PitWall and Escudería, all in the Web Audio API:
 * - the player's engine, a recorded onboard loop whose pitch follows the speed and gear on the track,
 * - circuit ambience, rain that follows how wet the track is, the start, pit stops, the chequered flag,
 * - the team radio: a click and static, then the driver's recorded line through a radio filter.
 * Clips live in public/games/pitwall/sonido and public/games/pitwall/voz/<lang>.
 */

const SFX = ["engine", "ambience", "rain", "start", "pit-stop", "cheer", "crash"] as const;
type Sfx = (typeof SFX)[number];

const STORE = "telemetry-one:pitwall:sound";
/** Languages with recorded driver lines; the others get the radio click and static only. */
const VOICE_LANGS: string[] = ["es"];

export type SoundSettings = { on: boolean; volume: number; voice: boolean };
const DEFAULTS: SoundSettings = { on: true, volume: 0.7, voice: true };

export function readSoundSettings(): SoundSettings {
  if (typeof window === "undefined") return DEFAULTS;
  try {
    return { ...DEFAULTS, ...JSON.parse(window.localStorage.getItem(STORE) ?? "{}") };
  } catch {
    return DEFAULTS;
  }
}

/** Sound settings shared by every race screen, kept between visits. */
export function useSoundSettings() {
  const [settings, setSettings] = useState<SoundSettings>(DEFAULTS);
  useEffect(() => setSettings(readSoundSettings()), []);
  const update = (patch: Partial<SoundSettings>) => {
    setSettings((current) => {
      const next = { ...current, ...patch };
      try { window.localStorage.setItem(STORE, JSON.stringify(next)); } catch { /* private mode */ }
      return next;
    });
  };
  return [settings, update] as const;
}

type Loop = { source: AudioBufferSourceNode; gain: GainNode };

/** Crossfade overlap, in seconds, that turns a recorded clip into a seamless loop. */
const LOOP_FADE = 0.35;
/** MP3 encoders pad both ends with silence and a decoder may or may not strip it, so the loop skips the edges. */
const LOOP_TRIM = 0.06;

export class RaceAudio {
  private ctx: AudioContext;
  private master: GainNode;
  private limiter: DynamicsCompressorNode;
  private sfxBus: GainNode;
  private radioBus: GainNode;
  private buffers = new Map<string, AudioBuffer>();
  private loading = new Map<string, Promise<AudioBuffer | null>>();
  private engine: Loop | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private ambience: Loop | null = null;
  private rain: Loop | null = null;
  private lastRadioId = 0;
  private queue: { message: RadioMessage; at: number }[] = [];
  private speaking = false;
  private lastBanner = 0;
  private inPit = false;
  private startPlayed = false;
  private flagPlayed = false;
  private lastRpm = 0.85;
  private lastFrame = 0;
  private retired = new Set<string>();
  private hidden = false;
  private settings: SoundSettings = DEFAULTS;
  private closed = false;

  constructor(private race: Race) {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    this.ctx = new Ctx();
    this.master = this.ctx.createGain();
    // Engine, crowd, rain, a crash and the radio can stack up past full scale; a limiter keeps them from clipping.
    // The browser adds its own make-up gain after a compressor, so a fixed trim brings the peaks back under full scale.
    this.limiter = this.ctx.createDynamicsCompressor();
    this.limiter.threshold.value = -12;
    this.limiter.knee.value = 0;
    this.limiter.ratio.value = 20;
    this.limiter.attack.value = 0.002;
    this.limiter.release.value = 0.2;
    const trim = this.ctx.createGain();
    trim.gain.value = 0.85;
    this.master.connect(this.limiter).connect(trim).connect(this.ctx.destination);
    this.sfxBus = this.ctx.createGain();
    this.sfxBus.connect(this.master);
    this.radioBus = this.ctx.createGain();
    this.radioBus.connect(this.master);
    this.lastRadioId = race.radio[race.radio.length - 1]?.id ?? 0;
    // Radio calls already on the screen before the sound starts are not read out again,
    // apart from the radio check before the start.
    const check = race.radio.find((message) => message.voice === "radio_check");
    if (check) this.queue.push({ message: check, at: 0 });
    for (const car of race.cars) if (car.retired) this.retired.add(car.driver.id);
    for (const name of SFX) void this.load(`/games/pitwall/sonido/${name}.mp3`);
    document.addEventListener("visibilitychange", this.onVisibility);
  }

  /** A hidden tab stops the animation frames, so the loops would hold their last note: silence them instead. */
  private onVisibility = () => {
    this.hidden = document.hidden;
    if (this.closed) return;
    if (this.hidden) void this.ctx.suspend();
    else void this.ctx.resume();
  };

  /** Browsers keep audio silent until the page gets a click or key press. */
  resume() {
    if (this.ctx.state === "suspended" && !this.hidden) void this.ctx.resume();
  }

  configure(settings: SoundSettings) {
    this.settings = settings;
    const now = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(settings.on ? settings.volume : 0, now, 0.05);
  }

  close() {
    this.closed = true;
    document.removeEventListener("visibilitychange", this.onVisibility);
    void this.ctx.close();
  }

  private load(url: string) {
    let pending = this.loading.get(url);
    if (!pending) {
      pending = fetch(url)
        .then((response) => (response.ok ? response.arrayBuffer() : Promise.reject(new Error(String(response.status)))))
        .then((data) => this.ctx.decodeAudioData(data))
        .then((buffer) => (LOOPS.has(url) ? seamless(this.ctx, buffer) : buffer))
        .then((buffer) => { this.buffers.set(url, buffer); return buffer; })
        .catch(() => null);
      this.loading.set(url, pending);
    }
    return pending;
  }

  private sfx(name: Sfx) {
    return this.buffers.get(`/games/pitwall/sonido/${name}.mp3`) ?? null;
  }

  private loop(name: Sfx, destination: AudioNode): Loop | null {
    const buffer = this.sfx(name);
    if (!buffer) return null;
    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    const gain = this.ctx.createGain();
    gain.gain.value = 0;
    source.connect(gain).connect(destination);
    source.start(0, Math.random() * buffer.duration * 0.5);
    return { source, gain };
  }

  private oneShot(name: Sfx, volume: number, rate = 1, muffled = false, delay = 0) {
    const buffer = this.sfx(name);
    if (!buffer || !this.settings.on) return;
    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = rate;
    const gain = this.ctx.createGain();
    gain.gain.value = volume;
    if (muffled) {
      // Somewhere else on the track: far away, so only the low thud carries.
      const low = this.ctx.createBiquadFilter();
      low.type = "lowpass";
      low.frequency.value = 900;
      source.connect(low).connect(gain).connect(this.sfxBus);
    } else {
      source.connect(gain).connect(this.sfxBus);
    }
    source.start(this.ctx.currentTime + delay);
  }

  /** Called every animation frame with the race speed (0 when paused). */
  update(speed: number) {
    if (this.closed) return;
    const race = this.race;
    const now = this.ctx.currentTime;
    const car = race.player;
    const running = speed > 0 && !race.done;

    if (!this.engine && this.sfx("engine")) {
      this.engineFilter = this.ctx.createBiquadFilter();
      this.engineFilter.type = "lowpass";
      this.engineFilter.frequency.value = 5000;
      this.engineFilter.connect(this.sfxBus);
      this.engine = this.loop("engine", this.engineFilter);
    }
    if (!this.ambience) this.ambience = this.loop("ambience", this.sfxBus);
    if (!this.rain) this.rain = this.loop("rain", this.sfxBus);

    // Engine. A lap here takes seconds, not a minute and a half, so following every gear change
    // made the pitch sweep up and down like a siren. The pitch only follows the speed on the track,
    // within a narrow range, and changes more slowly the faster the race runs.
    const dt = this.lastFrame ? Math.min(0.25, Math.max(0, now - this.lastFrame)) : 0;
    this.lastFrame = now;
    if (this.engine && this.engineFilter) {
      const geo = race.cfg.geo;
      const out = !!car.retired || car.finished;
      let rpm = 0.8;
      let level = 0.0;
      if (!race.lightsOut) {
        // On the grid: revs held up and blipped while the lights come on.
        rpm = 0.66 + 0.1 * Math.max(0, Math.sin(now * 7)) + race.lights * 0.025;
        level = race.lights > 0 ? 0.32 : 0.2;
      } else if (car.inPit) {
        rpm = 0.6;
        level = 0.16;
      } else if (!out) {
        const index = car.dist < 0 ? 0 : indexAtFraction(geo, car.dist - Math.floor(car.dist));
        const kmh = race.trace.current[index] ?? geo.speed[index] ?? 200;
        const kind = geo.kind ?? "f1";
        const [slow, fast] = kind === "f4" ? [70, 240] : kind === "kart" ? [40, 140] : [80, 330];
        const share = Math.max(0, Math.min(1, (kmh - slow) / (fast - slow)));
        rpm = 0.8 + share * 0.17;
        if (kind === "kart") rpm = 0.95 + share * 0.3;
        const braking = geo.phase[index] === -1 || (car.mode === "lac" && geo.coast[index]);
        level = braking ? 0.34 : 0.46;
        if (race.flag === "sc" || race.flag === "vsc") { rpm *= 0.9; level *= 0.75; }
        if (car.attack || car.mode === "push") level *= 1.1;
      }
      if (!running) level = 0;
      const tau = 0.35 * Math.sqrt(Math.max(1, speed));
      this.lastRpm += (rpm - this.lastRpm) * (dt ? 1 - Math.exp(-dt / tau) : 1);
      this.engine.source.playbackRate.setTargetAtTime(this.lastRpm, now, 0.08);
      this.engine.gain.gain.setTargetAtTime(level, now, 0.12);
      this.engineFilter.frequency.setTargetAtTime(car.inPit ? 1400 : 2400 + this.lastRpm * 2800, now, 0.15);
    }
    if (this.ambience) this.ambience.gain.gain.setTargetAtTime(running ? 0.22 : 0.06, now, 0.3);
    if (this.rain) this.rain.gain.gain.setTargetAtTime(running ? Math.min(0.55, race.wet * 0.75) : race.wet * 0.15, now, 0.5);

    // One-off moments.
    if (race.lightsOut && !this.startPlayed) {
      this.startPlayed = true;
      if (race.time < 3) this.oneShot("start", 0.8);
    }
    if (car.inPit !== this.inPit) {
      this.inPit = car.inPit;
      if (car.inPit && running) this.oneShot("pit-stop", 0.8, 1, false, 0.7);
    }
    // Crashes: the player's car up close, anyone else's far away.
    for (const other of race.cars) {
      if (!other.retired || this.retired.has(other.driver.id)) continue;
      this.retired.add(other.driver.id);
      if (!isCrash(other.retired)) continue;
      if (other.player) this.oneShot("crash", 0.95);
      else this.oneShot("crash", 0.28, 0.9, true);
    }
    if (race.flag === "chequered" && !this.flagPlayed) {
      this.flagPlayed = true;
      this.oneShot("cheer", 0.7);
    }
    const banner = race.banner;
    if (banner && banner.id !== this.lastBanner) {
      this.lastBanner = banner.id;
      if (banner.kind !== "chequered") this.raceControlTone(banner.kind === "green" ? 2 : 3);
    }

    // New radio calls.
    for (const message of race.radio) {
      if (message.id <= this.lastRadioId) continue;
      this.lastRadioId = message.id;
      if (message.from === "you") continue;
      this.queue.push({ message, at: now });
    }
    // Old calls are dropped if the race moves faster than the driver can talk; the radio after the flag is always heard.
    this.queue = this.queue.filter((entry) => entry.message.keep || now - entry.at < 6);
    while (this.queue.filter((entry) => !entry.message.keep).length > 3) {
      this.queue.splice(this.queue.findIndex((entry) => !entry.message.keep), 1);
    }
    if (!this.speaking && this.queue.length) void this.speak(this.queue.shift()!.message);
  }

  private async speak(message: RadioMessage) {
    this.speaking = true;
    try {
      const voiced = message.voice && message.from === "driver" && this.settings.voice && VOICE_LANGS.includes(this.race.lang);
      if (voiced) {
        const buffer = await this.load(voiceClip(this.race.lang, message.voice as VoiceLine));
        if (buffer && this.settings.on) {
          await this.radioOpen();
          await this.radioVoice(buffer);
          this.radioClose();
          if (message.keep) await wait(450);
          return;
        }
      }
      // Calls without a recorded line: just the radio opening and closing, softer for the pit wall.
      if (message.from === "driver" || message.tone === "bad" || message.tone === "warn") {
        await this.radioOpen();
        await wait(120);
        this.radioClose();
      } else {
        this.blip();
        await wait(message.keep ? 900 : 150);
      }
    } finally {
      this.speaking = false;
    }
  }

  private noise(duration: number) {
    const length = Math.max(1, Math.floor(this.ctx.sampleRate * duration));
    const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    return source;
  }

  /** Push-to-talk click and a burst of static. */
  private radioOpen() {
    const now = this.ctx.currentTime;
    const click = this.ctx.createOscillator();
    click.type = "square";
    click.frequency.value = 1900;
    const clickGain = this.ctx.createGain();
    clickGain.gain.setValueAtTime(0.0001, now);
    clickGain.gain.exponentialRampToValueAtTime(0.12, now + 0.005);
    clickGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.05);
    click.connect(clickGain).connect(this.radioBus);
    click.start(now);
    click.stop(now + 0.06);
    const hiss = this.noise(0.22);
    const band = this.ctx.createBiquadFilter();
    band.type = "bandpass";
    band.frequency.value = 2400;
    band.Q.value = 0.8;
    const hissGain = this.ctx.createGain();
    hissGain.gain.setValueAtTime(0.09, now);
    hissGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
    hiss.connect(band).connect(hissGain).connect(this.radioBus);
    hiss.start(now);
    return wait(110);
  }

  private radioClose() {
    const now = this.ctx.currentTime;
    const hiss = this.noise(0.12);
    const band = this.ctx.createBiquadFilter();
    band.type = "highpass";
    band.frequency.value = 1500;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);
    hiss.connect(band).connect(gain).connect(this.radioBus);
    hiss.start(now);
  }

  /** The driver's line through a band-limited, slightly overdriven radio, with the car under it. */
  private radioVoice(buffer: AudioBuffer) {
    const now = this.ctx.currentTime;
    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    const high = this.ctx.createBiquadFilter();
    high.type = "highpass";
    high.frequency.value = 380;
    const low = this.ctx.createBiquadFilter();
    low.type = "lowpass";
    low.frequency.value = 3400;
    const presence = this.ctx.createBiquadFilter();
    presence.type = "peaking";
    presence.frequency.value = 1800;
    presence.gain.value = 5;
    const drive = this.ctx.createWaveShaper();
    drive.curve = radioCurve();
    const gain = this.ctx.createGain();
    gain.gain.value = 0.9;
    source.connect(high).connect(low).connect(presence).connect(drive).connect(gain).connect(this.radioBus);
    // Engine bleeding through the driver's mic.
    const bed = this.noise(buffer.duration);
    const bedFilter = this.ctx.createBiquadFilter();
    bedFilter.type = "bandpass";
    bedFilter.frequency.value = 700;
    bedFilter.Q.value = 1.4;
    const bedGain = this.ctx.createGain();
    bedGain.gain.value = 0.025;
    bed.connect(bedFilter).connect(bedGain).connect(this.radioBus);
    // Duck the car while the driver talks.
    this.sfxBus.gain.cancelScheduledValues(now);
    this.sfxBus.gain.setTargetAtTime(0.45, now, 0.05);
    source.start(now);
    bed.start(now);
    return new Promise<void>((resolve) => {
      source.onended = () => {
        this.sfxBus.gain.setTargetAtTime(1, this.ctx.currentTime, 0.2);
        resolve();
      };
    });
  }

  /** Short beep for pit wall messages. */
  private blip() {
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.value = 1320;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.05, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);
    osc.connect(gain).connect(this.radioBus);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  /** Race control: a run of beeps for safety car, rain and green flag boards. */
  private raceControlTone(count: number) {
    const now = this.ctx.currentTime;
    for (let i = 0; i < count; i++) {
      const osc = this.ctx.createOscillator();
      osc.type = "triangle";
      osc.frequency.value = i % 2 ? 660 : 880;
      const gain = this.ctx.createGain();
      const t = now + i * 0.16;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.12, t + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.13);
      osc.connect(gain).connect(this.radioBus);
      osc.start(t);
      osc.stop(t + 0.14);
    }
  }
}

const LOOPS = new Set(["engine", "ambience", "rain"].map((name) => `/games/pitwall/sonido/${name}.mp3`));

const CRASH = new Set(["Accidente", "Crash"]);
function isCrash(reason: string) {
  return CRASH.has(reason);
}

/**
 * The clip with its padded edges cut and its tail crossfaded into its head (equal power),
 * so it loops with no click or jump in the engine note, whatever the browser's MP3 decoder does.
 */
function seamless(ctx: BaseAudioContext, buffer: AudioBuffer) {
  const rate = buffer.sampleRate;
  const trim = Math.floor(LOOP_TRIM * rate);
  const fade = Math.floor(LOOP_FADE * rate);
  const usable = buffer.length - trim * 2;
  if (usable < fade * 3) return buffer;
  const length = usable - fade;
  const out = ctx.createBuffer(buffer.numberOfChannels, length, rate);
  for (let channel = 0; channel < buffer.numberOfChannels; channel++) {
    const input = buffer.getChannelData(channel).subarray(trim, trim + usable);
    const output = out.getChannelData(channel);
    output.set(input.subarray(0, length));
    for (let i = 0; i < fade; i++) {
      const t = i / fade;
      output[i] = input[i] * Math.sin((t * Math.PI) / 2) + input[length + i] * Math.cos((t * Math.PI) / 2);
    }
  }
  return out;
}

let curve: Float32Array<ArrayBuffer> | null = null;
function radioCurve() {
  if (curve) return curve;
  curve = new Float32Array(1024);
  for (let i = 0; i < curve.length; i++) {
    const x = (i / (curve.length - 1)) * 2 - 1;
    curve[i] = Math.tanh(x * 2.2) / Math.tanh(2.2);
  }
  return curve;
}

function wait(ms: number) {
  return new Promise<void>((resolve) => window.setTimeout(resolve, ms));
}
