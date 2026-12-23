"use client";

import { gearFor } from "@/lib/pitwall/track";
import { voiceClip, type VoiceLine } from "@/lib/pitwall/voice";
import type { Car } from "@/lib/volante/sim";

/**
 * Sound for Volante, all in the Web Audio API. It reuses PitWall's recorded engine, ambience, start and
 * crowd clips and the driver's radio lines; tyres, gravel, kerbs, crashes and the radio static are
 * synthesised. Settings are shared with PitWall (on, volume, voice).
 */

const BASE = "/games/pitwall/sonido";
const CLIPS = ["engine", "ambience", "start", "cheer"] as const;
type Clip = (typeof CLIPS)[number];

type Loop = { source: AudioBufferSourceNode; gain: GainNode };

export class DriveAudio {
  private ctx: AudioContext;
  private master: GainNode;
  private sfx: GainNode;
  private radio: GainNode;
  private buffers = new Map<string, AudioBuffer>();
  private loading = new Map<string, Promise<AudioBuffer | null>>();
  private engine: Loop | null = null;
  private engineTone: BiquadFilterNode | null = null;
  private ambience: Loop | null = null;
  private scrub: { gain: GainNode; filter: BiquadFilterNode } | null = null;
  private gravel: GainNode | null = null;
  private kerb: { gain: GainNode; osc: OscillatorNode } | null = null;
  private noiseBuffer: AudioBuffer;
  private rpm = 0.6;
  private closed = false;
  private voiceOn = true;

  constructor(private lang: "es" | "en") {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    this.ctx = new Ctx();
    this.master = this.ctx.createGain();
    // A gentle limiter so a crash on top of the engine never clips.
    const limiter = this.ctx.createDynamicsCompressor();
    limiter.threshold.value = -10;
    limiter.ratio.value = 8;
    limiter.attack.value = 0.003;
    limiter.release.value = 0.2;
    this.master.connect(limiter).connect(this.ctx.destination);
    this.sfx = this.ctx.createGain();
    this.sfx.connect(this.master);
    this.radio = this.ctx.createGain();
    this.radio.connect(this.master);
    const length = this.ctx.sampleRate * 2;
    this.noiseBuffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
    const data = this.noiseBuffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
    for (const name of CLIPS) void this.load(`${BASE}/${name}.mp3`);
  }

  resume() {
    if (this.ctx.state === "suspended") void this.ctx.resume();
  }

  configure(on: boolean, volume: number, voice: boolean) {
    this.voiceOn = voice;
    this.master.gain.setTargetAtTime(on ? volume : 0, this.ctx.currentTime, 0.05);
  }

  close() {
    this.closed = true;
    void this.ctx.close();
  }

  private load(url: string) {
    let pending = this.loading.get(url);
    if (!pending) {
      pending = fetch(url)
        .then((response) => (response.ok ? response.arrayBuffer() : Promise.reject(new Error(String(response.status)))))
        .then((data) => this.ctx.decodeAudioData(data))
        .then((buffer) => { this.buffers.set(url, buffer); return buffer; })
        .catch(() => null);
      this.loading.set(url, pending);
    }
    return pending;
  }

  private clip(name: Clip) {
    return this.buffers.get(`${BASE}/${name}.mp3`) ?? null;
  }

  private loop(name: Clip, destination: AudioNode): Loop | null {
    const buffer = this.clip(name);
    if (!buffer) return null;
    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.loopStart = Math.min(0.06, buffer.duration / 4);
    source.loopEnd = Math.max(source.loopStart + 0.5, buffer.duration - 0.06);
    const gain = this.ctx.createGain();
    gain.gain.value = 0;
    source.connect(gain).connect(destination);
    source.start(0, source.loopStart);
    return { source, gain };
  }

  private noise(offset = Math.random()) {
    const source = this.ctx.createBufferSource();
    source.buffer = this.noiseBuffer;
    source.loop = true;
    source.loopStart = 0;
    source.loopEnd = this.noiseBuffer.duration;
    return { source, offset: offset * this.noiseBuffer.duration };
  }

  private oneShot(name: Clip, volume: number) {
    const buffer = this.clip(name);
    if (!buffer) return;
    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    const gain = this.ctx.createGain();
    gain.gain.value = volume;
    source.connect(gain).connect(this.sfx);
    source.start();
  }

  private ensureLoops() {
    if (!this.engine && this.clip("engine")) {
      this.engineTone = this.ctx.createBiquadFilter();
      this.engineTone.type = "lowpass";
      this.engineTone.frequency.value = 3000;
      this.engineTone.connect(this.sfx);
      this.engine = this.loop("engine", this.engineTone);
    }
    if (!this.ambience) this.ambience = this.loop("ambience", this.sfx);
    if (!this.scrub) {
      // Tyres at the limit: a band of noise that rises with the slide.
      const { source, offset } = this.noise();
      const filter = this.ctx.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.value = 1100;
      filter.Q.value = 2.2;
      const gain = this.ctx.createGain();
      gain.gain.value = 0;
      source.connect(filter).connect(gain).connect(this.sfx);
      source.start(0, offset);
      this.scrub = { gain, filter };
    }
    if (!this.gravel) {
      const { source, offset } = this.noise();
      const filter = this.ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = 520;
      const gain = this.ctx.createGain();
      gain.gain.value = 0;
      source.connect(filter).connect(gain).connect(this.sfx);
      source.start(0, offset);
      this.gravel = gain;
    }
    if (!this.kerb) {
      // Kerbs: a low buzz whose rate follows the speed.
      const osc = this.ctx.createOscillator();
      osc.type = "square";
      osc.frequency.value = 30;
      const filter = this.ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = 260;
      const gain = this.ctx.createGain();
      gain.gain.value = 0;
      osc.connect(filter).connect(gain).connect(this.sfx);
      osc.start();
      this.kerb = { gain, osc };
    }
  }

  /** Every frame, with the player's car and the pedals as driven. */
  update(car: Car, throttle: number, running: boolean, onGrid: boolean) {
    if (this.closed) return;
    this.ensureLoops();
    const now = this.ctx.currentTime;
    const kmh = car.speed * 3.6;
    if (this.engine && this.engineTone) {
      let rpm: number;
      let level: number;
      if (onGrid) {
        // Revs held up on the grid, blipped while the lights come on.
        rpm = 0.62 + throttle * 0.3 + 0.05 * Math.max(0, Math.sin(now * 8));
        level = 0.3 + throttle * 0.15;
      } else {
        const gear = gearFor(kmh);
        const bands = [0, 85, 120, 155, 190, 225, 260, 292, 340];
        const lo = bands[gear - 1] ?? 0;
        const hi = bands[gear] ?? lo + 40;
        const within = Math.max(0, Math.min(1, (kmh - lo) / Math.max(1, hi - lo)));
        rpm = 0.72 + within * 0.3 + (car.slide > 0.5 ? 0.05 : 0);
        level = 0.22 + throttle * 0.32;
        if (car.crash) { rpm = 0.5; level = 0.12; }
      }
      if (!running) level = 0;
      this.rpm += (rpm - this.rpm) * 0.3;
      this.engine.source.playbackRate.setTargetAtTime(this.rpm, now, 0.03);
      this.engine.gain.gain.setTargetAtTime(level, now, 0.05);
      this.engineTone.frequency.setTargetAtTime(1600 + throttle * 2400 + this.rpm * 1500, now, 0.06);
    }
    if (this.ambience) this.ambience.gain.gain.setTargetAtTime(running ? 0.16 : 0.05, now, 0.3);
    const moving = running && !car.crash;
    if (this.scrub) {
      const level = moving && car.surface !== "grass" ? Math.max(0, car.slide - 0.12) * 0.22 * Math.min(1, car.speed / 20) : 0;
      this.scrub.gain.gain.setTargetAtTime(level, now, 0.05);
      this.scrub.filter.frequency.setTargetAtTime(900 + car.slide * 600, now, 0.1);
    }
    if (this.gravel) this.gravel.gain.setTargetAtTime(moving && car.surface === "grass" ? Math.min(0.5, car.speed / 40) : 0, now, 0.05);
    if (this.kerb) {
      this.kerb.gain.gain.setTargetAtTime(moving && car.surface === "kerb" ? Math.min(0.18, car.speed / 300) : 0, now, 0.03);
      this.kerb.osc.frequency.setTargetAtTime(18 + car.speed * 0.6, now, 0.05);
    }
  }

  /** Start lights: a short tick for each red light. */
  light() {
    this.tone(520, 0.09, 0.05, "sine");
  }

  start() {
    this.oneShot("start", 0.7);
  }

  finish() {
    this.oneShot("cheer", 0.7);
  }

  /** A real hit: a thump, crunching carbon and bits of debris; louder the harder it was. */
  crash(power: number) {
    const now = this.ctx.currentTime;
    const p = 0.45 + power * 0.55;
    // Body thump.
    const thump = this.ctx.createOscillator();
    thump.type = "sine";
    thump.frequency.setValueAtTime(110, now);
    thump.frequency.exponentialRampToValueAtTime(38, now + 0.35);
    const thumpGain = this.ctx.createGain();
    thumpGain.gain.setValueAtTime(0.0001, now);
    thumpGain.gain.exponentialRampToValueAtTime(0.9 * p, now + 0.008);
    thumpGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.45);
    thump.connect(thumpGain).connect(this.sfx);
    thump.start(now);
    thump.stop(now + 0.5);
    // Crunch: broadband noise closing down.
    const { source, offset } = this.noise();
    const crunch = this.ctx.createBiquadFilter();
    crunch.type = "lowpass";
    crunch.frequency.setValueAtTime(6000, now);
    crunch.frequency.exponentialRampToValueAtTime(350, now + 0.7);
    const crunchGain = this.ctx.createGain();
    crunchGain.gain.setValueAtTime(0.0001, now);
    crunchGain.gain.exponentialRampToValueAtTime(0.7 * p, now + 0.01);
    crunchGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.9);
    source.connect(crunch).connect(crunchGain).connect(this.sfx);
    source.start(now, offset);
    source.stop(now + 1);
    // Debris: short metallic ticks scattered over the next second.
    const ticks = 5 + Math.round(power * 7);
    for (let i = 0; i < ticks; i++) {
      const t = now + 0.08 + Math.random() * (0.5 + power * 0.6);
      this.tone(1800 + Math.random() * 3200, 0.03 + Math.random() * 0.05, (0.04 + Math.random() * 0.08) * p, "triangle", t);
    }
    // Scrape along the barrier.
    const scrape = this.noise();
    const band = this.ctx.createBiquadFilter();
    band.type = "bandpass";
    band.frequency.value = 2600;
    band.Q.value = 3;
    const scrapeGain = this.ctx.createGain();
    scrapeGain.gain.setValueAtTime(0.0001, now + 0.05);
    scrapeGain.gain.exponentialRampToValueAtTime(0.18 * p, now + 0.12);
    scrapeGain.gain.exponentialRampToValueAtTime(0.0001, now + 1.1);
    scrape.source.connect(band).connect(scrapeGain).connect(this.sfx);
    scrape.source.start(now, scrape.offset);
    scrape.source.stop(now + 1.2);
  }

  /** A touch: wheel against wheel or a brush with the barrier. */
  bump(power: number) {
    const now = this.ctx.currentTime;
    const { source, offset } = this.noise();
    const filter = this.ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 900 + power * 1800;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.12 + power * 0.35, now + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.18 + power * 0.2);
    source.connect(filter).connect(gain).connect(this.sfx);
    source.start(now, offset);
    source.stop(now + 0.5);
    this.tone(95, 0.15, 0.25 * power + 0.1, "sine");
  }

  private tone(freq: number, length: number, volume: number, type: OscillatorType, at = this.ctx.currentTime, bus: AudioNode = this.sfx) {
    const osc = this.ctx.createOscillator();
    osc.type = type;
    osc.frequency.value = freq;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, volume), at + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
    osc.connect(gain).connect(bus);
    osc.start(at);
    osc.stop(at + length + 0.02);
  }

  /** The pit wall on the radio: click, static, a beat of the engineer's carrier, then close. */
  async engineer() {
    await this.radioOpen();
    // Pit wall messages have no recorded voice: a soft data chirp under the text on screen.
    for (let i = 0; i < 3; i++) this.tone(1240 + i * 90, 0.06, 0.035, "sine", this.ctx.currentTime + i * 0.08, this.radio);
    await wait(320);
    this.radioClose();
  }

  /** The driver's recorded line through the radio filter. Resolves when it has been said. */
  async driver(key: VoiceLine) {
    if (!this.voiceOn || this.lang !== "es") {
      await this.radioOpen();
      await wait(200);
      this.radioClose();
      return;
    }
    const buffer = await this.load(voiceClip(this.lang, key));
    await this.radioOpen();
    if (buffer) await this.radioVoice(buffer);
    this.radioClose();
  }

  private radioOpen() {
    const now = this.ctx.currentTime;
    this.tone(1900, 0.05, 0.12, "square", now, this.radio);
    const { source, offset } = this.noise();
    const band = this.ctx.createBiquadFilter();
    band.type = "bandpass";
    band.frequency.value = 2400;
    band.Q.value = 0.8;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
    source.connect(band).connect(gain).connect(this.radio);
    source.start(now, offset);
    source.stop(now + 0.25);
    return wait(110);
  }

  private radioClose() {
    const now = this.ctx.currentTime;
    const { source, offset } = this.noise();
    const band = this.ctx.createBiquadFilter();
    band.type = "highpass";
    band.frequency.value = 1500;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);
    source.connect(band).connect(gain).connect(this.radio);
    source.start(now, offset);
    source.stop(now + 0.15);
  }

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
    source.connect(high).connect(low).connect(presence).connect(drive).connect(gain).connect(this.radio);
    this.sfx.gain.setTargetAtTime(0.45, now, 0.05);
    source.start(now);
    return new Promise<void>((resolve) => {
      source.onended = () => {
        this.sfx.gain.setTargetAtTime(1, this.ctx.currentTime, 0.2);
        resolve();
      };
    });
  }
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
