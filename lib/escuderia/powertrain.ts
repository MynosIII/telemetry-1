/**
 * Escudería engine shop: a small, Automation-style model of a four-stroke engine.
 *
 * Two pieces come from the owner's own engine labs:
 * - The cam lobe (harmonic profile sampled with a triangle filter) is the JavaScript port in
 *   MynosIII/simulacion-motor of engine-sim by AngeTheGreat (Ange Yaghi), MIT licence, reproduced below.
 * - The knock check uses the Douaud-Eyzat ignition delay from MynosIII/piston-simulacion.
 *
 * Everything else is a deliberately simple mean-value model: breathing from cam, valves and piston speed;
 * indicated work from compression ratio and spark timing; friction that grows with revs. It is meant to make
 * trade-offs feel right, not to predict a real engine.
 *
 * Copyright 2022 AngeTheGreat (Ange Yaghi) for ESFunction and harmonicLobe.
 * Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated
 * documentation files (the "Software"), to deal in the Software without restriction, including without limitation
 * the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to
 * permit persons to whom the Software is furnished to do so, subject to the following conditions: The above copyright
 * notice and this permission notice shall be included in all copies or substantial portions of the Software.
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED.
 */

import type { CatId } from "./data";

/* ---------- ported pieces ---------- */

class ESFunction {
  samples: [number, number][];
  radius: number;
  constructor(samples: [number, number][], radius: number) {
    this.samples = samples.sort((a, b) => a[0] - b[0]);
    this.radius = radius;
  }
  sampleTriangle(x: number) {
    const s = this.samples;
    if (!s.length) return 0;
    if (x <= s[0][0]) return s[0][1];
    if (x >= s[s.length - 1][0]) return s[s.length - 1][1];
    let sum = 0;
    let weight = 0;
    for (const [sx, sy] of s) {
      if (Math.abs(sx - x) > this.radius) continue;
      const w = (this.radius - Math.abs(sx - x)) / this.radius;
      sum += w * sy;
      weight += w;
    }
    return weight ? sum / weight : 0;
  }
}

/** GenerateHarmonicCamLobeNode from engine-sim: valve lift (mm) against cam angle (rad). */
export function harmonicLobe(durationDeg: number, liftMm: number, gamma = 1.1, steps = 100) {
  const angle = (durationDeg * Math.PI) / 180 / 4;
  const s = Math.pow((2 * 1.27) / liftMm, 1 / gamma) - 1;
  const k = Math.acos(s) / angle;
  const extents = Math.PI / k;
  const step = extents / (steps - 5);
  const samples: [number, number][] = [[0, liftMm]];
  for (let i = 1; i < steps; i++) {
    const x = i * step;
    const lift = x >= extents ? 0 : liftMm * Math.pow(0.5 + 0.5 * Math.cos(k * x), gamma);
    samples.push([x, lift], [-x, lift]);
  }
  return { fn: new ESFunction(samples, step), extents };
}

/** Douaud-Eyzat ignition delay (s), as in piston-simulacion. */
function ignitionDelay(octane: number, p: number, T: number) {
  return 17.68e-3 * Math.pow(octane / 100, 3.402) * Math.pow(p / 101325, -1.7) * Math.exp(3800 / T);
}

/* ---------- the engine ---------- */

export type EngineSpec = {
  /** mm */ bore: number;
  /** mm */ stroke: number;
  compression: number;
  /** Cam duration in crank degrees at 1 mm lift. */ duration: number;
  /** mm */ lift: number;
  /** Spark advance, degrees before top dead centre. */ advance: number;
  redline: number;
  /** Absolute intake pressure in bar; 1 is naturally aspirated. */ boost: number;
};

export type EngineRules = {
  cylinders: number;
  layout: string;
  /** Displacement limit in cc. */ maxCc: number;
  maxRedline: number;
  maxBoost: number;
  octane: number;
  /** Knock sensitivity of the class (pre-chamber ignition in F1 makes it far more tolerant). */ knock: number;
  /** Power the field runs, hp. A design that matches it is a 1.0 engine. */ refHp: number;
  /** Electric power on top, hp (F1 only). */ hybrid: number;
  bore: [number, number];
  stroke: [number, number];
};

export const ENGINE_RULES: Record<CatId, EngineRules> = {
  kart: { cylinders: 1, layout: "Monocilíndrico", maxCc: 250, maxRedline: 14000, maxBoost: 1, octane: 98, knock: 1, refHp: 30, hybrid: 0, bore: [50, 80], stroke: [40, 70] },
  f4: { cylinders: 4, layout: "4 en línea", maxCc: 1600, maxRedline: 8500, maxBoost: 1, octane: 98, knock: 1, refHp: 175, hybrid: 0, bore: [70, 90], stroke: [55, 85] },
  f3: { cylinders: 6, layout: "V6", maxCc: 3400, maxRedline: 9000, maxBoost: 1, octane: 98, knock: 1, refHp: 380, hybrid: 0, bore: [80, 100], stroke: [60, 90] },
  f2: { cylinders: 6, layout: "V6 turbo", maxCc: 3400, maxRedline: 8800, maxBoost: 1.9, octane: 98, knock: 0.75, refHp: 620, hybrid: 0, bore: [80, 100], stroke: [60, 90] },
  f1: { cylinders: 6, layout: "V6 turbo híbrido", maxCc: 1600, maxRedline: 15000, maxBoost: 3.6, octane: 102, knock: 0.3, refHp: 1000, hybrid: 160, bore: [70, 82], stroke: [40, 60] }
};

/** A sound, middle-of-the-road engine for each class: what you get when you start in it. */
export const DEFAULT_ENGINE: Record<CatId, EngineSpec> = {
  kart: { bore: 70, stroke: 60, compression: 11, duration: 255, lift: 7, advance: 26, redline: 10500, boost: 1 },
  f4: { bore: 82, stroke: 75, compression: 10.5, duration: 245, lift: 9, advance: 26, redline: 7500, boost: 1 },
  f3: { bore: 92, stroke: 80, compression: 11, duration: 255, lift: 10, advance: 28, redline: 8200, boost: 1 },
  f2: { bore: 92, stroke: 80, compression: 9.5, duration: 255, lift: 10, advance: 22, redline: 8000, boost: 1.6 },
  f1: { bore: 80, stroke: 53, compression: 10, duration: 255, lift: 10, advance: 24, redline: 11000, boost: 2.5 }
};

export const SPEC_LIMITS = {
  compression: [8, 15],
  duration: [220, 310],
  lift: [6, 15],
  advance: [10, 45],
  redline: [5000, 15000]
} as const;

export function displacementCc(rules: EngineRules, spec: EngineSpec) {
  return rules.cylinders * (Math.PI / 4) * (spec.bore / 10) ** 2 * (spec.stroke / 10);
}

/** Mean piston speed in m/s at an engine speed. */
export function pistonSpeed(spec: EngineSpec, rpm: number) {
  return (2 * spec.stroke * rpm) / 60000;
}

/** Average lift over the open period, from the engine-sim cam lobe. */
function meanLift(spec: EngineSpec) {
  const { fn, extents } = harmonicLobe(spec.duration, spec.lift);
  let sum = 0;
  const n = 24;
  for (let i = 0; i < n; i++) sum += fn.sampleTriangle(-extents + ((i + 0.5) / n) * 2 * extents);
  return sum / n;
}

/** Breathing: share of the cylinder filled at this rpm. */
function volumetricEfficiency(spec: EngineSpec, rpm: number, lift: number) {
  // Longer cams peak higher up and give away the bottom end.
  const peak = 2600 + (spec.duration - 200) * 95 + (spec.lift - 8) * 180;
  const width = peak * (0.42 + (310 - spec.duration) / 260);
  const shape = Math.exp(-(((rpm - peak) / width) ** 2));
  // The valves choke when the piston asks for more air than they can pass.
  const demand = (spec.bore * pistonSpeed(spec, rpm)) / (lift * 4 * 190);
  const choke = 1 / (1 + demand ** 4);
  return (0.62 + 0.4 * shape) * choke;
}

/** The spark timing that gives the most torque at this rpm (MBT). */
function bestAdvance(spec: EngineSpec, rpm: number) {
  return 18 + rpm / 1000 * 1.1 + (spec.duration - 240) * 0.04 - (spec.compression - 10) * 1.2 - (spec.boost - 1) * 4;
}

const KNOCK_K = 1;

export type EngineCurve = { rpm: number; torque: number; hp: number }[];

export type EngineReport = {
  cc: number;
  curve: EngineCurve;
  peakHp: number;
  peakHpRpm: number;
  peakTorque: number;
  peakTorqueRpm: number;
  /** Rev range within 90 % of peak power, rpm. */
  band: [number, number];
  /** Over 1 the engine knocks somewhere in the rev range. */
  knock: number;
  pistonSpeed: number;
  /** Power against what the field runs: 1 is par. */
  factor: number;
  /** Reliability points the design costs (negative) or gives. */
  reliability: number;
  warnings: string[];
};

const parCache = new Map<CatId, number>();

/** Power the default engine of the class puts down: the yardstick for every design. */
function par(cat: CatId) {
  let value = parCache.get(cat);
  if (value === undefined) {
    value = analyseRaw(cat, DEFAULT_ENGINE[cat]).score;
    parCache.set(cat, value);
  }
  return value;
}

export function analyseEngine(cat: CatId, spec: EngineSpec): EngineReport {
  const raw = analyseRaw(cat, spec);
  return { ...raw.report, factor: raw.legal ? raw.score / par(cat) : 0.7 };
}

function analyseRaw(cat: CatId, spec: EngineSpec): { report: EngineReport; score: number; legal: boolean } {
  const rules = ENGINE_RULES[cat];
  const cc = displacementCc(rules, spec);
  const vd = cc / 1e6; // m³
  const lift = meanLift(spec);
  const thermal = (1 - Math.pow(spec.compression, -0.3)) * 0.78;
  const curve: EngineCurve = [];
  let knock = 0;
  const step = Math.max(250, Math.round(spec.redline / 40 / 50) * 50);
  for (let rpm = 1500; rpm <= spec.redline + 1; rpm += step) {
    const ve = volumetricEfficiency(spec, rpm, lift);
    const mbt = bestAdvance(spec, rpm);
    const spark = Math.max(0.6, 1 - 0.0022 * (spec.advance - mbt) ** 2);
    const imep = ve * 1.2 * spec.boost * (44e6 / 14.7) * thermal * spark; // Pa
    const n = rpm / 1000;
    const fmep = (60 + 8 * n + 0.6 * n * n) * 1000;
    const bmep = Math.max(0, imep - fmep);
    const torque = (bmep * vd) / (4 * Math.PI);
    const hp = (torque * rpm) / 9549 / 0.7457 + rules.hybrid * Math.min(1, rpm / (spec.redline * 0.5));
    curve.push({ rpm, torque, hp });
    // Knock: end gas at the end of compression, squeezed again by the burning charge.
    // Intercooling and a leaner mixture take part of the boost off the end gas.
    const p = 101325 * Math.pow(spec.boost, 0.6) * ve * Math.pow(spec.compression, 1.32) * 1.6;
    const T = (305 + 30 * (spec.boost - 1)) * Math.pow(spec.compression, 0.32) * 1.25;
    const exposed = (spec.advance + 25) / (6 * rpm);
    if (rpm >= spec.redline * 0.35) knock = Math.max(knock, (exposed / ignitionDelay(rules.octane, p, T)) * KNOCK_K * rules.knock * Math.min(1, ve / 0.85));
  }
  let peakHp = 0;
  let peakHpRpm = 0;
  let peakTorque = 0;
  let peakTorqueRpm = 0;
  for (const point of curve) {
    if (point.hp > peakHp) { peakHp = point.hp; peakHpRpm = point.rpm; }
    if (point.torque > peakTorque) { peakTorque = point.torque; peakTorqueRpm = point.rpm; }
  }
  const strong = curve.filter((point) => point.hp >= peakHp * 0.9);
  const band: [number, number] = [strong[0]?.rpm ?? 0, strong[strong.length - 1]?.rpm ?? 0];
  const ps = pistonSpeed(spec, spec.redline);
  const warnings: string[] = [];
  let reliability = 0;
  if (cc > rules.maxCc + 0.5) warnings.push(`Pasa el límite de ${rules.maxCc} cc del reglamento.`);
  if (spec.redline > rules.maxRedline) warnings.push(`El reglamento corta a ${rules.maxRedline.toLocaleString("es-AR")} rpm.`);
  if (knock > 1) {
    reliability -= (knock - 1) * 45;
    warnings.push(knock > 1.4 ? "Detona fuerte: va a romper pistones." : "Detona en carga: le resta vida al motor.");
  }
  if (ps > 24) {
    reliability -= (ps - 24) * 5;
    warnings.push(`Velocidad media del pistón de ${ps.toFixed(1)} m/s: demasiado para durar.`);
  }
  const floatRpm = 16500 - spec.lift * 520 + (cat === "f1" ? 4000 : 0);
  if (spec.redline > floatRpm) {
    reliability -= (spec.redline - floatRpm) / 120;
    warnings.push("Con tanta alzada, los resortes no siguen a la leva arriba de vueltas.");
  }
  if (spec.boost > 1) reliability -= (spec.boost - 1) * (cat === "f1" ? 1.5 : 4);
  if (knock < 0.75 && ps < 20) reliability += 3;
  // Usable power: a peaky engine is harder to drive.
  const spread = band[1] - band[0];
  const drivable = Math.min(1, 0.85 + spread / spec.redline);
  const legal = cc <= rules.maxCc + 0.5 && spec.redline <= rules.maxRedline;
  const knockLoss = knock > 1 ? 1 / (1 + (knock - 1) * 0.5) : 1;
  const score = peakHp * drivable * knockLoss;
  return { report: { cc, curve, peakHp, peakHpRpm, peakTorque, peakTorqueRpm, band, knock, pistonSpeed: ps, factor: 1, reliability, warnings }, score, legal };
}

/**
 * How much the engine changes the motor area of the car. The square root and the 0.6 keep it a lever, not a
 * switch: the best designs are worth 5 to 10 %, an illegal or badly knocking one costs up to 15 %.
 */
export function engineMultiplier(report: EngineReport) {
  return Math.max(0.85, Math.min(1.1, 1 + (Math.sqrt(report.factor) - 1) * 0.6));
}

/** Reliability the design adds or takes away against the class's stock engine. */
export function engineReliability(cat: CatId, report: EngineReport) {
  return Math.max(-25, Math.min(5, report.reliability - analyseEngine(cat, DEFAULT_ENGINE[cat]).reliability));
}

/** What each step of the engine shop needs. */
export type EngineControl = "bore" | "stroke" | "compression" | "redline" | "duration" | "lift" | "advance" | "boost";
export const BASIC_CONTROLS: EngineControl[] = ["bore", "stroke", "compression", "redline"];
export const CAM_CONTROLS: EngineControl[] = ["duration", "lift", "advance"];
/** Design engineer skill needed to work on the cam and the ignition. */
export const CAM_SKILL = 55;
