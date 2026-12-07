/**
 * Escudería: game rules. Every action takes a draft copy of the state and changes it in place;
 * the component clones the state before calling, so nothing here needs to be immutable.
 */

import { PIT_DRIVERS, PIT_TEAMS, POINTS } from "@/lib/pitwall/data";
import {
  AREAS, CATEGORIES, EQUIPMENT, FACILITIES, FIRST_NAMES, LAST_NAMES, MATERIALS, MAX_LEVEL, OBJECTIVES, RIVAL_TEAMS,
  SPONSORS, SPONSOR_TIER_FOR, SPOTS, TEAM_COLORS, TRACKS, category, equipmentCost, facility, nextCategory,
  setupAxes, type Area, type CatId, type Objective, type Spot
} from "./data";
import { TREE, nodeById, type Perk } from "./tree";
import { PRODUCTS, productById, type PartKind, type Slot } from "./shop";
import {
  BASIC_CONTROLS, CAM_CONTROLS, CAM_SKILL, DEFAULT_ENGINE, ENGINE_RULES, SPEC_LIMITS, analyseEngine, engineMultiplier, engineReliability,
  type EngineControl, type EngineReport, type EngineSpec
} from "./powertrain";

export type Driver = { id: string; name: string; age: number; skill: number; cons: number; /** Per season: positive pays the team, negative is a salary. */ money: number; minRep: number };
export type Role = "pista" | "diseno" | "mecanico";
export type Staff = { id: string; name: string; role: Role; skill: number; wage: number; minRep: number };
export type Rival = { id: string; name: string; color: string; car: number; drivers: { id: string; name: string; skill: number; cons: number }[] };
export type Design = { power: number; material: number; concept: number; quality: number };
export type Offer = {
  id: string; sponsorId: string; spot: Spot; rawBase: number; rawBonus: number; security: number; duration: number;
  wantsLivery: boolean; attempts: number; patience: number; budget: number; status: "open" | "signed" | "gone";
};
export type Contract = { sponsorId: string; spot: Spot; perRound: number; bonus: number; objective: Objective; seasonsLeft: number; livery: boolean };
export type Run = { setup: [number, number]; notes: [string, string]; lap: number };
export type Line = [string, number];
export type ResultRow = { pos: number | null; name: string; team: string; color: string; you: boolean; grid: number; points: number; out?: string };
export type Report = {
  track: string; round: number; rows: ResultRow[]; lines: Line[]; notes: string[]; rep: number;
};
export type SeasonLog = { season: number; cat: CatId; pos: number; points: number; wins: number };

export type Game = {
  v: 1;
  name: string;
  colors: [string, string, string];
  seed: number;
  season: number;
  cat: CatId;
  round: number;
  phase: "season" | "summary" | "over";
  tier: number;
  equipment: Record<string, number>;
  car: Record<Area, number>;
  design: Design;
  focus: Area | "auto";
  money: number;
  rep: number;
  drivers: Driver[];
  staff: Staff[];
  marketDrivers: Driver[];
  marketStaff: Staff[];
  offers: Offer[];
  contracts: Contract[];
  rivals: Rival[];
  points: Record<string, number>;
  teamPoints: Record<string, number>;
  wins: number;
  setup: [number, number];
  runs: Run[];
  ledger: { label: string; lines: Line[] }[];
  last: Report | null;
  history: SeasonLog[];
  debt: number;
  titles: number;
  /** Last word from a sponsor negotiation. */
  sponsorNote?: string;
  /** The team's own engine design; the class's stock engine when missing. */
  engine?: EngineSpec;
  /** Development tree nodes bought in this class. */
  tree?: string[];
  /** Parts bought in Mercado Lento, by slot, for this class. */
  parts?: Partial<Record<Slot, string>>;
  /** Condition of each installed part, 0–100. */
  partCond?: Partial<Record<Slot, number>>;
  /** Parts on the shelf: spares, worn ones waiting for repair and scrap. */
  storage?: Stored[];
  /** Places in the guardería for the cars of the programs. */
  garage?: number;
  /** Teams the escudería keeps running in lower classes, each with its team principal. */
  programs?: Program[];
  /** Youth drivers under contract, racing in the programs. */
  academy?: Youth[];
  /** Kids the scouts found this season. */
  scouts?: Youth[];
  /** Team principals on the market. */
  marketPrincipals?: Principal[];
  /** Best finish of each round this season; null when both cars retired. */
  results?: (number | null)[];
};

export type Principal = { id: string; name: string; skill: number };
export type Youth = Driver & { /** Ceiling the kid can reach. Hidden: the scouts give an estimate. */ pot: number; /** What the scouts think, in stars 1–5. */ stars: number };
export type Program = {
  cat: CatId;
  principal: Principal | null;
  points: number;
  last: { pos: number | null; driver: string; money: number } | null;
};

export const SAVE_KEY = "telemetry-one:escuderia:v1";
export const YOU = "you";

/* ---------- small helpers ---------- */

const clamp = (value: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, value));
const rand = (lo: number, hi: number) => lo + Math.random() * (hi - lo);
const pick = <T,>(list: T[]) => list[Math.floor(Math.random() * list.length)];
function gauss() {
  let u = 0;
  while (u === 0) u = Math.random();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * Math.random());
}
function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
let uid = 0;
const newId = (prefix: string) => `${prefix}-${Date.now().toString(36)}-${(uid++).toString(36)}-${Math.floor(Math.random() * 1e6).toString(36)}`;
const round100 = (value: number) => Math.round(value / 100) * 100;
function roundMoney(value: number) {
  const abs = Math.abs(value);
  const step = abs >= 1e7 ? 100000 : abs >= 1e6 ? 10000 : abs >= 1e5 ? 1000 : abs >= 1e4 ? 500 : 100;
  return Math.round(value / step) * step;
}

export function money(value: number) {
  const sign = value < 0 ? "−" : "";
  const abs = Math.abs(value);
  if (abs >= 1e6) return `${sign}US$ ${(abs / 1e6).toLocaleString("es-AR", { maximumFractionDigits: abs >= 1e7 ? 1 : 2 })} M`;
  return `${sign}US$ ${Math.round(abs).toLocaleString("es-AR")}`;
}

function personName(used: Set<string>) {
  for (let i = 0; i < 40; i += 1) {
    const name = `${pick(FIRST_NAMES)} ${pick(LAST_NAMES)}`;
    if (!used.has(name)) {
      used.add(name);
      return name;
    }
  }
  return `${pick(FIRST_NAMES)} ${pick(LAST_NAMES)}`;
}

/* ---------- derived numbers ---------- */

export function cat(game: Game) {
  return category(game.cat);
}

export function level(game: Game, id: string) {
  return game.equipment[id] ?? 0;
}

export function designers(game: Game) {
  return game.staff.filter((member) => member.role === "diseno").sort((a, b) => b.skill - a.skill);
}

export function staffOf(game: Game, role: Role) {
  return game.staff.find((member) => member.role === role) ?? null;
}

/** The ceiling each area can be developed to with the equipment and designers you have. */
export function potential(game: Game, area: Area) {
  let value = 6 + treeCap(game, area);
  for (const item of EQUIPMENT) value += level(game, item.id) * (item.gives[area] ?? 0);
  const team = designers(game);
  if (team[0]) value += team[0].skill / 8;
  for (const other of team.slice(1)) value += other.skill / 20;
  return Math.min(areaCap(game, area), value);
}

/**
 * Regulations keep each class within reach: a car can't be developed far past the best of its category.
 * The development tree buys a few points over that line.
 */
export function areaCap(game: Game, area?: Area) {
  return Math.min(facility(game.tier).cap, cat(game).carRange[1] + 4) + (area ? treeCap(game, area) : 0);
}

/* ---------- development tree ---------- */

export function treeNodes(game: Game) {
  return (game.tree ?? []).map(nodeById).filter((node) => !!node);
}

function perkSum(game: Game, pick: (perk: Perk) => number | undefined) {
  return treeNodes(game).reduce((sum, node) => sum + (pick(node.perk) ?? 0), 0);
}

export function treeCap(game: Game, area: Area) {
  return perkSum(game, (perk) => perk.cap?.[area]);
}

export function treeCost(game: Game, id: string) {
  return round100((nodeById(id)?.cost ?? 0) * cat(game).build);
}

export function treeBlock(game: Game, id: string): string | null {
  const node = nodeById(id);
  if (!node) return "No existe";
  if (game.tree?.includes(id)) return "Ya está";
  if (node.branch === "aero" && cat(game).weights.aero <= 0) return "Esta categoría no tiene aerodinámica";
  if (node.needs && !game.tree?.includes(node.needs)) return `Primero: ${nodeById(node.needs)!.name.toLowerCase()}`;
  if (node.machine) {
    const [id2, lvl] = node.machine;
    const item = EQUIPMENT.find((e) => e.id === id2)!;
    if (level(game, id2) < lvl) return `Necesita ${item.name.toLowerCase()} nivel ${lvl}`;
  }
  if (node.designer && !designers(game).length) return "Necesita un ingeniero de diseño";
  if (game.money < treeCost(game, id)) return "No alcanza la plata";
  return null;
}

export function buyNode(game: Game, id: string) {
  if (treeBlock(game, id)) return;
  game.money -= treeCost(game, id);
  game.tree = [...(game.tree ?? []), id];
}

export { TREE };

const MATERIAL_PACE = [0.955, 1, 1.045];
const MATERIAL_FIAB = [4, 0, -4];
const MATERIAL_COST = [0.75, 1, 1.5];

/* ---------- engine shop ---------- */

export function engineOf(game: Game): EngineSpec {
  return game.engine ?? DEFAULT_ENGINE[game.cat];
}

const reportCache = new Map<string, EngineReport>();
export function engineReport(game: Game) {
  const spec = engineOf(game);
  const key = `${game.cat}:${spec.bore}:${spec.stroke}:${spec.compression}:${spec.duration}:${spec.lift}:${spec.advance}:${spec.redline}:${spec.boost}`;
  let report = reportCache.get(key);
  if (!report) {
    report = analyseEngine(game.cat, spec);
    if (reportCache.size > 200) reportCache.clear();
    reportCache.set(key, report);
  }
  return report;
}

/** Which engine controls the team can touch: none without a design engineer, the cam from CAM_SKILL. */
export function engineControls(game: Game): EngineControl[] {
  const lead = designers(game)[0];
  if (!lead) return [];
  const controls = [...BASIC_CONTROLS];
  if (lead.skill >= CAM_SKILL) controls.push(...CAM_CONTROLS);
  if (lead.skill >= CAM_SKILL && ENGINE_RULES[game.cat].maxBoost > 1) controls.push("boost");
  return controls;
}

export function setEngine(game: Game, patch: Partial<EngineSpec>) {
  if (designLocked(game)) return;
  const allowed = engineControls(game);
  const next = { ...engineOf(game) };
  const rules = ENGINE_RULES[game.cat];
  for (const [key, value] of Object.entries(patch) as [EngineControl, number][]) {
    if (!allowed.includes(key) || !Number.isFinite(value)) continue;
    const range: readonly [number, number] = key === "bore" ? rules.bore : key === "stroke" ? rules.stroke : key === "boost" ? [1, rules.maxBoost] : SPEC_LIMITS[key];
    next[key] = clamp(value, range[0], range[1]);
  }
  game.engine = next;
}

export function resetEngine(game: Game) {
  if (designLocked(game)) return;
  game.engine = undefined;
}

/** What the car is worth once the design choices are applied. */
export function effective(game: Game) {
  const d = game.design;
  const quality = 0.985 + d.quality * 0.003;
  const report = engineReport(game);
  const part = (area: Area) => partsBonus(game, area);
  return {
    motor: (game.car.motor + part("motor")) * engineMultiplier(report) * quality,
    chasis: (game.car.chasis + part("chasis")) * MATERIAL_PACE[d.material] * quality,
    aero: (game.car.aero + part("aero")) * quality,
    fiab: game.car.fiab + part("fiab") + engineReliability(game.cat, report) + (d.quality - 5) * 2 + MATERIAL_FIAB[d.material]
  };
}

/* ---------- Mercado Lento, the depósito and the guardería ---------- */

export type Stored = { id: string; cond: number };

export function partKind(game: Game): PartKind {
  return game.cat;
}

/** Condition of the part in a slot, 0–100. */
export function partCond(game: Game, slot: Slot) {
  return game.partCond?.[slot] ?? 100;
}

/** A worn part gives less: full value down to 60 % condition, then fading to a third. */
export function wearFactor(cond: number) {
  return cond >= 60 ? 1 : 0.33 + (cond / 60) * 0.67;
}

export function installedParts(game: Game) {
  return (Object.entries(game.parts ?? {}) as [Slot, string][])
    .map(([slot, id]) => ({ slot, product: productById(id), cond: partCond(game, slot) }))
    .filter((p) => !!p.product && p.product.kind === partKind(game));
}

export function partsBonus(game: Game, area: Area) {
  return installedParts(game).reduce((sum, p) => sum + (p.product!.gives[area] ?? 0) * wearFactor(p.cond), 0);
}

export function partPrice(game: Game, id: string) {
  const product = productById(id);
  return product ? round100(product.price * category(product.kind).build) : 0;
}

export function storageCap(game: Game) {
  return 4 + perkSum(game, (perk) => perk.storage);
}

/** What a part fetches when you take it apart and sell what's usable. */
export function salvageValue(game: Game, id: string, cond: number) {
  const share = 0.25 + perkSum(game, (perk) => perk.salvage);
  return round100(partPrice(game, id) * share * (0.2 + (cond / 100) * 0.8));
}

export function repairCost(game: Game, id: string, cond: number) {
  return round100(partPrice(game, id) * ((100 - cond) / 100) * 0.45 * (1 - perkSum(game, (perk) => perk.repair)));
}

export function partBlock(game: Game, id: string): string | null {
  const product = productById(id);
  if (!product) return "No existe";
  if (product.kind !== partKind(game) && (game.storage?.length ?? 0) >= storageCap(game)) return "El depósito está lleno";
  if (game.parts?.[product.slot] === id && partCond(game, product.slot) >= 100) return "Ya está puesto";
  if (game.money < partPrice(game, id)) return "No alcanza la plata";
  return null;
}

/** Moves whatever is in a slot to the depósito, or sells it for scrap when the shelves are full. */
function shelve(game: Game, slot: Slot, notes?: string[]) {
  const id = game.parts?.[slot];
  if (!id) return;
  const cond = partCond(game, slot);
  const storage = game.storage ?? [];
  if (storage.length < storageCap(game)) game.storage = [...storage, { id, cond }];
  else {
    const value = salvageValue(game, id, cond);
    game.money += value;
    notes?.push(`Sin lugar en el depósito: ${productById(id)?.name ?? "la pieza"} se vendió como repuesto por ${money(value)}.`);
  }
  delete game.parts![slot];
  if (game.partCond) delete game.partCond[slot];
}

/** Buying a part puts it on the car; whatever was in that slot goes to the depósito. */
export function buyPart(game: Game, id: string) {
  if (partBlock(game, id)) return;
  const product = productById(id)!;
  game.money -= partPrice(game, id);
  // A part for another class waits in the depósito.
  if (product.kind !== partKind(game)) {
    game.storage = [...(game.storage ?? []), { id, cond: product.cond }];
    return;
  }
  shelve(game, product.slot);
  game.parts = { ...(game.parts ?? {}), [product.slot]: id };
  game.partCond = { ...(game.partCond ?? {}), [product.slot]: product.cond };
}

export function repairInstalled(game: Game, slot: Slot) {
  const id = game.parts?.[slot];
  if (!id) return;
  const cost = repairCost(game, id, partCond(game, slot));
  if (game.money < cost) return;
  game.money -= cost;
  game.partCond = { ...(game.partCond ?? {}), [slot]: 100 };
}

export function repairStored(game: Game, index: number) {
  const item = game.storage?.[index];
  if (!item) return;
  const cost = repairCost(game, item.id, item.cond);
  if (game.money < cost) return;
  game.money -= cost;
  item.cond = 100;
}

export function sellStored(game: Game, index: number) {
  const item = game.storage?.[index];
  if (!item) return;
  game.money += salvageValue(game, item.id, item.cond);
  game.storage = game.storage!.filter((_, i) => i !== index);
}

export function installBlock(game: Game, item: Stored): string | null {
  const product = productById(item.id);
  if (!product || product.kind !== partKind(game)) return "Es de otra categoría";
  if (item.cond <= 0) return "Está rota";
  return null;
}

/** Swaps a part from the depósito onto the car; the one on the car takes its place on the shelf. */
export function installStored(game: Game, index: number) {
  const item = game.storage?.[index];
  if (!item || installBlock(game, item)) return;
  const product = productById(item.id)!;
  const current = game.parts?.[product.slot];
  const currentCond = partCond(game, product.slot);
  game.storage = game.storage!.filter((_, i) => i !== index);
  if (current) game.storage.push({ id: current, cond: currentCond });
  game.parts = { ...(game.parts ?? {}), [product.slot]: item.id };
  game.partCond = { ...(game.partCond ?? {}), [product.slot]: item.cond };
}

/** Every race wears what's on the car. A part that reaches zero breaks and goes to the depósito as scrap. */
export function wearParts(game: Game, notes: string[]) {
  const rate = (game.cat === "kart" ? 7 : 6) * (1 - perkSum(game, (perk) => perk.wear));
  for (const { slot, product, cond } of installedParts(game)) {
    const next = Math.max(0, Math.round(cond - rate * (0.7 + Math.random() * 0.6)));
    game.partCond = { ...(game.partCond ?? {}), [slot]: next };
    if (next === 0) {
      notes.push(`Se rompió: ${product!.name}. Quedó en el depósito para desarmar.`);
      shelve(game, slot, notes);
    } else if (cond >= 35 && next < 35) notes.push(`${product!.name} está muy gastado (${next} %): conviene repararlo.`);
  }
}

/** Places in the guardería each class's car takes: two karts share one; a Formula 1 car takes two. */
export const GARAGE_PER_CAR: Record<CatId, number> = { kart: 0.5, f4: 1, f3: 1, f2: 2, f1: 2 };
/** The race shop always fits the main team: 4 places. */
export const WORKSHOP_PLACES = 4;

export function garageNeed(game: Game) {
  return (game.programs ?? []).reduce((sum, p) => sum + GARAGE_PER_CAR[p.cat] * category(p.cat).cars, 0);
}

export function garagePlaces(game: Game) {
  return game.garage ?? Math.max(1, Math.ceil(garageNeed(game)));
}

export function garageCost(game: Game) {
  return round100(40000 * Math.pow(2.2, garagePlaces(game) - 1));
}

export function buyGarage(game: Game) {
  const cost = garageCost(game);
  if (game.money < cost) return;
  game.money -= cost;
  game.garage = garagePlaces(game) + 1;
}

export { PRODUCTS };

export function carLevel(game: Game) {
  const c = cat(game);
  const eff = effective(game);
  return AREAS.reduce((sum, area) => sum + eff[area] * c.weights[area], 0);
}

/** 0 is the slowest car of the category, 100 the quickest. */
export function carRating(game: Game) {
  const [lo, hi] = cat(game).carRange;
  return clamp(((carLevel(game) - lo) / (hi - lo)) * 100, -30, 125);
}

export function reliabilityRating(game: Game) {
  const [lo, hi] = cat(game).carRange;
  return clamp(((effective(game).fiab - lo) / (hi - lo)) * 100, -30, 130);
}

export function areaRating(game: Game, area: Area, value = effective(game)[area]) {
  const [lo, hi] = cat(game).carRange;
  return clamp(((value - lo) / (hi - lo)) * 100, 0, 100);
}

/** Talent measured against the category. The simulator only helps your own drivers. */
export function driverRating(game: Game, driver: { skill: number }, own = true) {
  const [lo, hi] = cat(game).driverRange;
  return clamp(((driver.skill - lo) / (hi - lo)) * 100 + (own ? level(game, "simulador") * 0.8 : 0), -20, 125);
}

export function buildCost(game: Game) {
  const c = cat(game);
  return round100(c.build * c.cars * MATERIAL_COST[game.design.material] * (0.7 + game.design.quality * 0.06));
}

export function payroll(game: Game) {
  return game.staff.reduce((sum, member) => sum + member.wage, 0);
}

export function driverMoneyPerRound(game: Game, driver: Driver) {
  return Math.round(driver.money / cat(game).rounds);
}

export function practiceRuns(game: Game) {
  return 2 + Math.floor(level(game, "simulador") / 2) + (level(game, "mesa") >= 3 ? 1 : 0) + perkSum(game, (perk) => perk.runs);
}

export function materials(game: Game) {
  return MATERIALS[game.cat];
}

/* ---------- people ---------- */

function driverValue(catId: CatId, skill: number, rep: number) {
  const c = category(catId);
  const [lo, hi] = c.driverRange;
  const rel = clamp((skill - lo) / (hi - lo), 0, 1.25);
  let value = c.driverScale * (0.75 - 1.9 * rel);
  value *= value > 0 ? 0.75 + rep / 160 : 1.3 - rep / 220;
  return { money: roundMoney(value), minRep: Math.max(0, Math.round((rel - 0.55) * 110)) };
}

const AGES: Record<CatId, [number, number]> = { kart: [13, 16], f4: [15, 18], f3: [17, 21], f2: [19, 24], f1: [20, 33] };

function makeDriver(catId: CatId, skill: number, rep: number, used: Set<string>): Driver {
  const [a, b] = AGES[catId];
  const value = driverValue(catId, skill, rep);
  return { id: newId("d"), name: personName(used), age: Math.round(rand(a, b)), skill: Math.round(skill), cons: Math.round(rand(35, 95)), ...value };
}

function usedNames(game: Game) {
  const used = new Set<string>();
  for (const d of game.drivers) used.add(d.name);
  for (const s of game.staff) used.add(s.name);
  for (const r of game.rivals) for (const d of r.drivers) used.add(d.name);
  return used;
}

function rollDriverMarket(game: Game) {
  const c = cat(game);
  const [lo, hi] = c.driverRange;
  const used = usedNames(game);
  const spots = [0.05, 0.18, 0.3, 0.42, 0.55, 0.68, 0.8, 0.95];
  game.marketDrivers = spots.map((at) => makeDriver(game.cat, lo + (hi - lo) * clamp(at + rand(-0.06, 0.06), 0, 1), game.rep, used));
}

const ROLE_FACTOR: Record<Role, number> = { pista: 1, diseno: 1.4, mecanico: 0.8 };

function staffWage(catId: CatId, role: Role, skill: number) {
  return round100(category(catId).staffScale * ROLE_FACTOR[role] * (0.35 + Math.pow(skill / 62, 2.2)));
}

function makeStaff(game: Game, role: Role, skill: number, used: Set<string>): Staff {
  const wage = staffWage(game.cat, role, skill);
  return { id: newId("s"), name: personName(used), role, skill: Math.round(skill), wage, minRep: Math.max(0, Math.round((skill - 62) * 1.4)) };
}

function rollStaffMarket(game: Game) {
  const used = usedNames(game);
  const base = 26 + CATEGORIES.findIndex((c) => c.id === game.cat) * 9;
  const list: Staff[] = [];
  for (const role of ["pista", "diseno", "mecanico"] as Role[]) {
    for (const step of [0, 1, 2]) list.push(makeStaff(game, role, clamp(base + step * 16 + rand(-6, 10), 20, 97), used));
  }
  game.marketStaff = list;
}

export function designSlots(game: Game) {
  return facility(game.tier).designSlots;
}

export function canHireStaff(game: Game, member: Staff): string | null {
  if (game.rep < member.minRep) return `Pide reputación ${member.minRep}`;
  if (member.role === "diseno" && designers(game).length >= designSlots(game)) return "No hay escritorio libre en esta sede";
  if (member.role !== "diseno" && staffOf(game, member.role)) return "Ya tenés uno: despedilo primero";
  return null;
}

export function hireStaff(game: Game, id: string) {
  const member = game.marketStaff.find((s) => s.id === id);
  if (!member || canHireStaff(game, member)) return;
  game.marketStaff = game.marketStaff.filter((s) => s.id !== id);
  game.staff.push(member);
}

export function fireStaff(game: Game, id: string) {
  const member = game.staff.find((s) => s.id === id);
  if (!member) return;
  game.money -= member.wage * 2;
  game.staff = game.staff.filter((s) => s.id !== id);
  game.marketStaff.push(member);
}

export function canSignDriver(game: Game, driver: Driver): string | null {
  if (game.drivers.length >= cat(game).cars) return cat(game).cars === 1 ? "Ya tenés piloto: liberalo primero" : "Ya tenés dos pilotos";
  if (game.rep < driver.minRep) return `Pide reputación ${driver.minRep}`;
  return null;
}

export function signDriver(game: Game, id: string) {
  const driver = game.marketDrivers.find((d) => d.id === id);
  if (!driver || canSignDriver(game, driver)) return;
  game.marketDrivers = game.marketDrivers.filter((d) => d.id !== id);
  game.drivers.push(driver);
}

/** Paid drivers get the rest of their season paid off; pay drivers simply stop paying. Before the first race the new contract hasn't started, so leaving is free. */
export function releaseCost(game: Game, driver: Driver) {
  if (game.round === 0) return 0;
  return driver.money < 0 ? Math.round((-driver.money * (cat(game).rounds - game.round)) / cat(game).rounds / 2) : 0;
}

export function releaseDriver(game: Game, id: string) {
  const driver = game.drivers.find((d) => d.id === id);
  if (!driver) return;
  game.money -= releaseCost(game, driver);
  game.drivers = game.drivers.filter((d) => d.id !== id);
  game.marketDrivers.push(driver);
}

/* ---------- programs in lower classes, principals and the academy ---------- */

const CAT_ORDER: CatId[] = ["kart", "f4", "f3", "f2", "f1"];

/** Classes below the main team where a program can run. */
export function programClasses(game: Game) {
  return CAT_ORDER.slice(0, CAT_ORDER.indexOf(game.cat));
}

export function programOpenCost(catId: CatId) {
  const c = category(catId);
  return round100(c.entry + c.build * c.cars * 4);
}

export function principalWage(catId: CatId, skill: number) {
  return round100(category(catId).staffScale * 1.1 * (0.35 + Math.pow(skill / 62, 2.2)));
}

/** What a program costs each round: running the car and paying its principal. */
export function programRunCost(program: Program) {
  const c = category(program.cat);
  return round100(c.build * c.cars) + (program.principal ? principalWage(program.cat, program.principal.skill) : 0);
}

export function programBlock(game: Game, catId: CatId): string | null {
  if (!programClasses(game).includes(catId)) return "Solo en categorías por debajo de la tuya";
  if (game.programs?.some((p) => p.cat === catId)) return "Ya tenés un equipo ahí";
  if ((game.programs?.length ?? 0) >= 2) return "Como mucho dos equipos aparte del principal";
  const need = GARAGE_PER_CAR[catId] * category(catId).cars;
  if (garageNeed(game) + need > garagePlaces(game)) return `Falta lugar en la guardería (${need.toLocaleString("es-AR")} ${need === 1 ? "lugar" : "lugares"})`;
  if (game.money < programOpenCost(catId)) return "No alcanza la plata";
  return null;
}

export function openProgram(game: Game, catId: CatId) {
  if (programBlock(game, catId)) return;
  game.money -= programOpenCost(catId);
  game.garage = garagePlaces(game);
  game.programs = [...(game.programs ?? []), { cat: catId, principal: null, points: 0, last: null }];
}

export function closeProgram(game: Game, catId: CatId) {
  game.programs = (game.programs ?? []).filter((p) => p.cat !== catId);
}

export function hirePrincipal(game: Game, catId: CatId, id: string) {
  const program = game.programs?.find((p) => p.cat === catId);
  const principal = game.marketPrincipals?.find((p) => p.id === id);
  if (!program || !principal) return;
  if (program.principal) game.marketPrincipals!.push(program.principal);
  program.principal = principal;
  game.marketPrincipals = game.marketPrincipals!.filter((p) => p.id !== id);
}

/** The kid races in the highest program their talent fits, and only one kid per program car. */
export function programDrivers(game: Game, program: Program) {
  const c = category(program.cat);
  return (game.academy ?? []).filter((kid) => youthClass(game, kid) === program.cat).sort((a, b) => b.skill - a.skill).slice(0, c.cars);
}

/** Where a kid belongs: the highest open program whose field they can live with. */
export function youthClass(game: Game, kid: Youth): CatId | null {
  const open = (game.programs ?? []).map((p) => p.cat).sort((a, b) => CAT_ORDER.indexOf(b) - CAT_ORDER.indexOf(a));
  for (const catId of open) if (kid.skill >= category(catId).driverRange[0] - 4) return catId;
  return open.length ? open[open.length - 1] : null;
}

function rollScouts(game: Game) {
  const used = usedNames(game);
  const best = Math.max(0, ...(game.programs ?? []).map((p) => p.principal?.skill ?? 0));
  game.scouts = [0, 1, 2, 3].map(() => {
    const pot = Math.round(clamp(55 + gauss() * 14, 45, 97));
    // A good principal reads talent better: the stars miss by less.
    const error = gauss() * (1.2 - best / 120);
    const stars = clamp(Math.round((pot - 35) / 12 + error), 1, 5);
    return { id: newId("y"), name: personName(used), age: Math.round(rand(13, 15)), skill: Math.round(rand(28, 40)), cons: Math.round(rand(35, 90)), money: 0, minRep: 0, pot, stars };
  });
  game.marketPrincipals = [0, 1, 2].map((i) => ({ id: newId("p"), name: personName(used), skill: Math.round(clamp(35 + i * 18 + rand(-6, 10), 25, 95)) }));
}

export function youthFee(game: Game, kid: Youth) {
  return round100(category("kart").driverScale * (0.04 + kid.stars * 0.03));
}

export function signYouthBlock(game: Game, kid: Youth): string | null {
  if (!(game.programs ?? []).length) return "Primero abrí un equipo en una categoría menor";
  if ((game.academy ?? []).length >= 4) return "La academia tiene lugar para cuatro";
  if (game.money < youthFee(game, kid)) return "No alcanza la plata";
  return null;
}

export function signYouth(game: Game, id: string) {
  const kid = game.scouts?.find((k) => k.id === id);
  if (!kid || signYouthBlock(game, kid)) return;
  game.money -= youthFee(game, kid);
  game.scouts = game.scouts!.filter((k) => k.id !== id);
  game.academy = [...(game.academy ?? []), kid];
}

export function releaseYouth(game: Game, id: string) {
  game.academy = (game.academy ?? []).filter((k) => k.id !== id);
}

/** Bring a kid up to the main team: they sign for half what the market would pay them. */
export function promoteYouthBlock(game: Game, kid: Youth): string | null {
  if (game.drivers.length >= cat(game).cars) return "No hay butaca libre en el equipo principal";
  if (kid.skill < cat(game).driverRange[0] - 6) return `Todavía le falta para la ${cat(game).name}`;
  return null;
}

export function promoteYouth(game: Game, id: string) {
  const kid = game.academy?.find((k) => k.id === id);
  if (!kid || promoteYouthBlock(game, kid)) return;
  const value = driverValue(game.cat, kid.skill, game.rep);
  const driver: Driver = { id: kid.id, name: kid.name, age: kid.age, skill: kid.skill, cons: kid.cons, money: value.money < 0 ? roundMoney(value.money * 0.5) : value.money, minRep: 0 };
  game.academy = game.academy!.filter((k) => k.id !== id);
  game.drivers.push(driver);
}

/** One round for every program: a simulated race, money in and out, and the kids learn. */
function runPrograms(game: Game, lines: Line[], notes: string[]) {
  for (const program of game.programs ?? []) {
    const c = category(program.cat);
    const kids = programDrivers(game, program);
    const [lo, hi] = c.driverRange;
    const boss = program.principal?.skill ?? 20;
    const field = c.rivals + 1;
    let best: { pos: number | null; driver: string } = { pos: null, driver: "" };
    let points = 0;
    for (const kid of kids) {
      const drv = clamp(((kid.skill - lo) / (hi - lo)) * 100, -20, 120);
      const score = (30 + boss * 0.55) * 0.55 + drv * 0.45 + gauss() * 12;
      const out = Math.random() < c.dnf * 1.4;
      let pos: number | null = null;
      if (!out) {
        pos = 1;
        for (let i = 1; i < field; i++) if (50 + gauss() * 16 > score) pos += 1;
      }
      points += pos && pos <= 10 ? POINTS[pos - 1] : 0;
      if (pos && (best.pos === null || pos < best.pos)) best = { pos, driver: kid.name };
      if (!best.driver) best.driver = kid.name;
      // Racing teaches: closer to the ceiling the slower, faster with a good principal. A class only takes a kid
      // so far: past the best of its field they need to race higher up.
      const ceiling = Math.min(kid.pot, hi + 6);
      kid.skill = Math.min(ceiling, kid.skill + Math.max(0, ceiling - kid.skill) * 0.03 * (0.6 + boss / 100));
    }
    program.points += points;
    const income = round100(c.sponsorScale * 0.45 + points * c.prizePerPoint);
    const cost = programRunCost(program);
    lines.push([`Equipo de ${c.short}: sponsors y premios`, income]);
    lines.push([`Equipo de ${c.short}: autos y jefe de equipo`, -cost]);
    program.last = { ...best, money: income - cost };
    if (kids.length) notes.push(`${c.short}: ${best.pos ? `${best.driver} terminó ${best.pos}º` : `abandono de ${best.driver}`}.`);
    else notes.push(`${c.short}: sin pilotos de la academia, el auto quedó en el taller.`);
  }
  // Kids without a seat only train, and learn much less.
  const racing = new Set((game.programs ?? []).flatMap((program) => programDrivers(game, program).map((kid) => kid.id)));
  const roof = Math.min(academyRoof(game), category("kart").driverRange[1] + 6);
  for (const kid of game.academy ?? []) if (!racing.has(kid.id)) {
    const ceiling = Math.min(kid.pot, roof);
    kid.skill = Math.max(kid.skill, Math.min(ceiling, kid.skill + Math.max(0, ceiling - kid.skill) * 0.008));
  }
}

/** How good academy kids can get: a class takes them only a bit past the best of its field. */
function academyRoof(game: Game) {
  return Math.max(category("kart").driverRange[1] + 6, ...(game.programs ?? []).map((p) => category(p.cat).driverRange[1] + 6));
}

/* ---------- workshop ---------- */

export function upgradeBlock(game: Game, id: string): string | null {
  const item = EQUIPMENT.find((e) => e.id === id)!;
  const lvl = level(game, id);
  if (item.tier > game.tier) return `Necesita ${facility(item.tier).name.toLowerCase()}`;
  if (lvl >= MAX_LEVEL) return "Nivel máximo";
  if (game.money < equipmentCost(item, lvl + 1)) return "No alcanza la plata";
  return null;
}

export function upgrade(game: Game, id: string) {
  const item = EQUIPMENT.find((e) => e.id === id)!;
  if (upgradeBlock(game, id)) return;
  const lvl = level(game, id) + 1;
  game.money -= equipmentCost(item, lvl);
  game.equipment[id] = lvl;
}

export function moveBlock(game: Game): string | null {
  const next = FACILITIES[game.tier];
  if (!next) return "Ya estás en la mejor sede";
  if (game.money < next.cost) return "No alcanza la plata";
  return null;
}

export function moveUp(game: Game) {
  if (moveBlock(game)) return;
  const next = FACILITIES[game.tier];
  game.money -= next.cost;
  game.tier = next.tier;
}

/* ---------- design and development ---------- */

export function designLocked(game: Game) {
  return game.round > 0 && game.phase === "season";
}

export function setDesign(game: Game, patch: Partial<Design>) {
  if (designLocked(game)) return;
  game.design = { ...game.design, ...patch };
  const options = materials(game);
  if (options[game.design.material].tier > game.tier) game.design.material = options.findIndex((m) => m.tier <= game.tier);
}

function autoFocus(game: Game): Area {
  const c = cat(game);
  let best: Area = "chasis";
  let bestScore = -Infinity;
  for (const area of AREAS) {
    const gap = potential(game, area) - game.car[area];
    const weight = area === "fiab" ? (reliabilityRating(game) < 55 ? 0.35 : 0.08) : c.weights[area];
    if (gap * weight > bestScore) {
      bestScore = gap * weight;
      best = area;
    }
  }
  return best;
}

export function focusArea(game: Game): Area | null {
  if (game.focus !== "auto") return game.focus;
  return designers(game).length ? autoFocus(game) : null;
}

function develop(game: Game) {
  const team = designers(game);
  const rate = (0.15 + team.reduce((sum, member) => sum + (member.skill / 100) * 0.07, 0)) * (1 + perkSum(game, (perk) => perk.dev));
  const focus = focusArea(game);
  for (const area of AREAS) {
    const gap = potential(game, area) - game.car[area];
    if (gap <= 0) continue;
    game.car[area] += gap * rate * (area === focus ? 1.9 : 0.7);
  }
}

/* ---------- sponsors ---------- */

export function sponsorById(id: string) {
  return SPONSORS.find((s) => s.id === id)!;
}

export function spotsFor(game: Game) {
  return game.cat === "kart" ? SPOTS.filter((spot) => spot.id !== "aleron") : SPOTS;
}

const OBJECTIVE_SETS: Record<"safe" | "mixed" | "bonus", Objective[]> = {
  safe: ["finish", "points", "top5"],
  mixed: ["points", "top5", "podium"],
  bonus: ["top5", "podium", "win"]
};

export function negotiationPower(game: Game) {
  const score = game.rep;
  return score >= 70 ? "Muy alto" : score >= 45 ? "Alto" : score >= 22 ? "Medio" : "Bajo";
}

/** Rough chance per race of meeting an objective, from where the team usually finishes. */
export function objectiveChance(game: Game, objective: Objective) {
  const c = cat(game);
  const field = c.rivals * c.cars + c.cars;
  const best = game.drivers.length ? Math.max(...game.drivers.map((d) => driverRating(game, d))) : 30;
  const strength = carRating(game) * 0.62 + best * 0.38; // 0..100
  const expected = clamp(field * (1 - strength / 105), 1, field);
  const reach: Record<Objective, number> = { finish: field, points: 10, top5: 5, podium: 3, win: 1 };
  if (objective === "finish") return clamp(0.9 - c.dnf * 2 + reliabilityRating(game) / 1000, 0.55, 0.97);
  return clamp(0.5 + (reach[objective] - expected) / (field * 0.45), 0.03, 0.95);
}

export function sponsorTerms(game: Game, offer: Offer, security = offer.security, duration = offer.duration) {
  const sponsor = sponsorById(offer.sponsorId);
  const sec = clamp(security, 30, 80);
  const dur = clamp(duration, 1, sec >= 70 ? 2 : 3);
  const demand = sec >= 68 || dur >= 3 ? 2 : sec >= 48 ? 1 : 0;
  const objective = OBJECTIVE_SETS[sponsor.style][demand];
  const livery = offer.wantsLivery ? 1.35 : 1;
  const perRound = roundMoney(offer.rawBase * (0.62 + (sec / 100) * 0.72) * livery);
  const bonus = roundMoney(offer.rawBonus * (1.52 - (sec / 100) * 0.78) * (1 + demand * 0.18) * livery);
  const chance = objectiveChance(game, objective);
  const value = Math.round((perRound + bonus * chance) * cat(game).rounds);
  return { security: sec, duration: dur, objective, perRound, bonus, chance, value };
}

function makeOffer(game: Game, takenIds: Set<string>): Offer | null {
  const tiers = SPONSOR_TIER_FOR[game.cat];
  const pool = SPONSORS.filter((s) => tiers.includes(s.tier) && !takenIds.has(s.id));
  const freeSpots = spotsFor(game).filter((spot) => !game.contracts.some((c) => c.spot === spot.id) && !game.offers.some((o) => o.status === "open" && o.spot === spot.id));
  if (!pool.length || !freeSpots.length) return null;
  const sponsor = pick(pool);
  const spot = freeSpots[0].id === "principal" && Math.random() < 0.6 ? freeSpots[0] : pick(freeSpots);
  const c = cat(game);
  const reach = 0.7 + game.rep / 150;
  const style = { safe: [1.15, 0.55], mixed: [0.9, 1], bonus: [0.6, 1.6] }[sponsor.style];
  const offer: Offer = {
    id: newId("o"), sponsorId: sponsor.id, spot: spot.id,
    rawBase: c.sponsorScale * spot.share * rand(0.75, 1.25) * reach * style[0],
    rawBonus: c.sponsorScale * spot.share * rand(0.9, 1.6) * reach * style[1],
    security: { safe: 70, mixed: 55, bonus: 38 }[sponsor.style], duration: 1 + Math.floor(Math.random() * 2),
    wantsLivery: spot.id === "principal" && !game.contracts.some((k) => k.livery) && Math.random() < 0.55,
    attempts: 0, patience: 100, budget: 0, status: "open"
  };
  const original = sponsorTerms(game, offer);
  offer.duration = original.duration;
  offer.budget = Math.round(original.value * (1.04 + game.rep / 460 + Math.random() * 0.08));
  takenIds.add(sponsor.id);
  return offer;
}

function rollOffers(game: Game, count: number) {
  const taken = new Set([...game.contracts.map((c) => c.sponsorId), ...game.offers.filter((o) => o.status === "open").map((o) => o.sponsorId)]);
  for (let i = 0; i < count; i += 1) {
    const offer = makeOffer(game, taken);
    if (offer) game.offers.push(offer);
  }
}

function sign(game: Game, offer: Offer, terms: ReturnType<typeof sponsorTerms>) {
  game.contracts.push({
    sponsorId: offer.sponsorId, spot: offer.spot, perRound: terms.perRound, bonus: terms.bonus,
    objective: terms.objective, seasonsLeft: terms.duration, livery: offer.wantsLivery
  });
  offer.status = "signed";
  game.offers = game.offers.filter((o) => o.status === "open" && o.spot !== offer.spot);
}

export function acceptOffer(game: Game, id: string) {
  const offer = game.offers.find((o) => o.id === id && o.status === "open");
  if (!offer || game.contracts.some((c) => c.spot === offer.spot)) return;
  sign(game, offer, sponsorTerms(game, offer));
  game.sponsorNote = `Firmado con ${sponsorById(offer.sponsorId).name}.`;
}

/** Counter-offer: accepted unless it overshoots what the brand can spend. Three tries, and patience runs out. */
export function counterOffer(game: Game, id: string, security: number, duration: number, liveryOverride?: boolean): "signed" | "rejected" | "gone" {
  const offer = game.offers.find((o) => o.id === id && o.status === "open");
  if (!offer) return "gone";
  const draft = liveryOverride === undefined ? offer : { ...offer, wantsLivery: liveryOverride };
  const terms = sponsorTerms(game, draft, security, duration);
  const budget = offer.budget * (liveryOverride === undefined || liveryOverride === offer.wantsLivery ? 1 : liveryOverride ? 1.35 : 1 / 1.35);
  const excess = Math.max(0, terms.value / Math.max(1, budget) - 1);
  const risk = clamp(0.06 + (1 - Math.exp(-4.2 * excess)), 0.06, 0.94);
  const sponsor = sponsorById(offer.sponsorId);
  // Seeded by the offer and the attempt, so the answer can't be fished for by reloading.
  let hash = game.seed;
  for (const ch of offer.id) hash = (Math.imul(hash, 31) + ch.charCodeAt(0)) >>> 0;
  if (mulberry32(hash + offer.attempts * 7919)() > risk) {
    offer.wantsLivery = draft.wantsLivery;
    sign(game, offer, terms);
    game.sponsorNote = `${sponsor.name} aceptó la contraoferta.`;
    return "signed";
  }
  offer.attempts += 1;
  const original = sponsorTerms(game, offer).value;
  offer.patience = Math.max(0, offer.patience - clamp(Math.round(14 + Math.max(0, terms.value / original - 1) * 115 + (terms.duration - 1) * 5), 14, 52));
  if (offer.attempts >= 3 || offer.patience <= 0) {
    offer.status = "gone";
    game.offers = game.offers.filter((o) => o.id !== offer.id);
    game.sponsorNote = `${sponsor.name} se levantó de la mesa y retiró la oferta.`;
    return "gone";
  }
  game.sponsorNote = `${sponsor.name} rechazó la contraoferta.`;
  return "rejected";
}

export function dropOffer(game: Game, id: string) {
  game.sponsorNote = undefined;
  game.offers = game.offers.filter((o) => o.id !== id);
}

export function liveryContract(game: Game) {
  return game.contracts.find((c) => c.livery) ?? null;
}

/** Colours on the car: the team's own, unless a sponsor paid for them. */
export function carColors(game: Game): [string, string, string] {
  const contract = liveryContract(game);
  if (!contract) return game.colors;
  const [a, b] = sponsorById(contract.sponsorId).colors;
  return [a, b, game.colors[2]];
}

/* ---------- rivals ---------- */

function rollRivals(game: Game) {
  const c = cat(game);
  const used = usedNames(game);
  if (c.id === "f1") {
    game.rivals = PIT_TEAMS.map((team) => ({
      id: team.id, name: team.name, color: team.color, car: clamp(40 + ((team.perf - 72) / 22) * 58 + rand(-3, 3), 30, 99),
      drivers: PIT_DRIVERS.filter((d) => d.team === team.id).map((d) => ({ id: `${team.id}-${d.id}`, name: d.name, skill: d.rating, cons: Math.round(rand(70, 95)) }))
    }));
    return;
  }
  const [lo, hi] = c.driverRange;
  const names = RIVAL_TEAMS[c.id];
  game.rivals = names.slice(0, c.rivals).map((name, index) => {
    const spread = c.rivals > 1 ? index / (c.rivals - 1) : 0.5;
    return {
      id: `r${index}`, name, color: TEAM_COLORS[index % TEAM_COLORS.length], car: clamp(92 - spread * 78 + rand(-6, 6), 4, 97),
      drivers: Array.from({ length: c.cars }, (_, n) => ({ id: `r${index}-${n}`, name: personName(used), skill: Math.round(rand(lo + 2, hi - 2)), cons: Math.round(rand(40, 92)) }))
    };
  });
}

/* ---------- weekend ---------- */

export function trackFor(game: Game, round = game.round) {
  const list = TRACKS[game.cat];
  const offset = (game.season * 3) % list.length;
  return list[(round + offset) % list.length];
}

/** The setup the track wants this weekend. Fixed per save, season and round so reloading changes nothing. */
export function idealSetup(game: Game): [number, number] {
  const track = trackFor(game);
  const rng = mulberry32(game.seed + game.season * 977 + game.round * 131);
  const a = clamp(track.twist + (rng() - 0.5) * 3, 0.5, 9.5);
  const b = clamp(10 - track.bumps + (rng() - 0.5) * 3, 0.5, 9.5);
  return [Math.round(a * 2) / 2, Math.round(b * 2) / 2];
}

function setupBonus(game: Game, setup = game.setup) {
  const ideal = idealSetup(game);
  return 6 - Math.hypot(setup[0] - ideal[0], setup[1] - ideal[1]) * 1.3;
}

function conceptPenalty(game: Game) {
  if (game.cat === "kart") return 0;
  return Math.abs(game.design.concept - trackFor(game).twist) * 0.35;
}

export const BASE_LAP: Record<CatId, number> = { kart: 52.4, f4: 96.2, f3: 91.8, f2: 88.5, f1: 82.3 };

function lapTime(game: Game, setup: [number, number]) {
  const pace = carRating(game) * 0.62 + (game.drivers[0] ? driverRating(game, game.drivers[0]) : 40) * 0.38;
  const scale = BASE_LAP[game.cat] / 90;
  return BASE_LAP[game.cat] + ((100 - pace) * 0.035 + (6 - setupBonus(game, setup)) * 0.09 + conceptPenalty(game) * 0.05 + Math.abs(gauss()) * 0.04) * scale;
}

function noteFor(diff: number, axis: { low: string; high: string }) {
  if (Math.abs(diff) < 0.75) return "Así está bien";
  const word = Math.abs(diff) < 2.5 ? "Un poco" : "Bastante";
  const want = diff > 0 ? axis.high : axis.low;
  return `${word} más ${want}`;
}

export function feedbackNoise(game: Game) {
  const engineer = staffOf(game, "pista");
  return Math.max(0.2, 1.6 - level(game, "mesa") * 0.2 - (engineer ? (engineer.skill / 100) * 0.7 : 0) - perkSum(game, (perk) => perk.read));
}

export function practiceRun(game: Game) {
  if (game.runs.length >= practiceRuns(game) || !game.drivers.length) return;
  const ideal = idealSetup(game);
  const axes = setupAxes(game.cat);
  const noise = feedbackNoise(game);
  const notes = [0, 1].map((i) => noteFor(ideal[i] - game.setup[i] + gauss() * noise, axes[i])) as [string, string];
  game.runs.push({ setup: [...game.setup] as [number, number], notes, lap: lapTime(game, game.setup) });
}

/** The track engineer sets the car up. How close he gets depends on how good he is. */
export function engineerSetup(game: Game) {
  const engineer = staffOf(game, "pista");
  if (!engineer) return;
  const ideal = idealSetup(game);
  const spread = (100 - engineer.skill) / 22;
  game.setup = [0, 1].map((i) => clamp(Math.round((ideal[i] + gauss() * spread) * 2) / 2, 0, 10)) as [number, number];
}

export function raceBlock(game: Game): string | null {
  if (game.phase !== "season") return "La temporada terminó";
  if (game.drivers.length < cat(game).cars) return cat(game).cars === 1 ? "Falta contratar un piloto" : "Faltan pilotos: necesitás dos";
  return null;
}

export type Entry = {
  id: string; name: string; team: string; teamId: string; color: string; you: boolean;
  /** Race pace on the 0–100 scale of the category: car, driver and how well the car is set up. */
  score: number; cons: number; dnf: number; car: number; driver: number;
};
/** One car's race, in finishing order: finishers first, then the retirements. */
export type Finish = { id: string; out?: string };

export const FAILURES = ["Motor", "Caja de cambios", "Suspensión", "Electrónica", "Frenos", "Pinchazo", "Choque", "Choque"];

/** The same weekend always plays the same: reloading the page doesn't reroll the race. */
export function raceRandom(game: Game, salt = 0) {
  return mulberry32(game.seed + game.season * 7919 + game.round * 104729 + salt);
}

/** Everyone on the grid with their pace for this weekend. */
export function raceField(game: Game, random = raceRandom(game, 1)): Entry[] {
  const c = cat(game);
  const mech = staffOf(game, "mecanico");
  const carR = carRating(game);
  const fiabR = reliabilityRating(game);
  const entries: Entry[] = [];
  const yourBonus = setupBonus(game) - conceptPenalty(game) + (mech ? mech.skill / 40 : 0);
  for (const driver of game.drivers) {
    const drv = driverRating(game, driver);
    entries.push({
      id: driver.id, name: driver.name, team: game.name, teamId: YOU, color: carColors(game)[0], you: true,
      score: carR * 0.62 + drv * 0.38 + yourBonus, cons: driver.cons, car: carR + yourBonus / 0.62, driver: drv,
      dnf: c.dnf * clamp(1.9 - fiabR / 80, 0.35, 2.6) * (1 - (mech ? mech.skill / 300 : 0)) * (1 - perkSum(game, (perk) => perk.dnf))
    });
  }
  for (const rival of game.rivals) {
    for (const d of rival.drivers) {
      const drv = driverRating(game, d, false);
      const setup = 1 + random() * 4;
      entries.push({
        id: d.id, name: d.name, team: rival.name, teamId: rival.id, color: rival.color, you: false,
        score: rival.car * 0.62 + drv * 0.38 + setup, cons: d.cons, dnf: c.dnf, car: rival.car + setup / 0.62, driver: drv
      });
    }
  }
  return entries;
}

/** Saturday: one flying lap each. */
export function qualifying(game: Game, field = raceField(game), random = raceRandom(game, 2)): Entry[] {
  const noise = () => {
    let u = 0;
    while (u === 0) u = random();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * random());
  };
  return field.map((e) => ({ e, q: e.score + noise() * 2.5 })).sort((a, b) => b.q - a.q).map((x) => x.e);
}

/** Points, money, reputation and the week of work after a race, whoever ran it. */
export function applyRace(game: Game, grid: Entry[], finish: Finish[], extraNotes: string[] = []) {
  if (raceBlock(game)) return;
  game.sponsorNote = undefined;
  const c = cat(game);
  const track = trackFor(game);
  const byId = new Map(grid.map((e) => [e.id, e]));
  const gridPos = new Map(grid.map((e, i) => [e.id, i + 1]));
  const rows: ResultRow[] = [];
  let place = 0;
  for (const f of finish) {
    const e = byId.get(f.id);
    if (!e) continue;
    if (f.out) {
      rows.push({ pos: null, name: e.name, team: e.team, color: e.color, you: e.you, grid: gridPos.get(e.id)!, points: 0, out: f.out });
      continue;
    }
    const pts = POINTS[place] ?? 0;
    place += 1;
    rows.push({ pos: place, name: e.name, team: e.team, color: e.color, you: e.you, grid: gridPos.get(e.id)!, points: pts });
    game.points[e.id] = (game.points[e.id] ?? 0) + pts;
    game.teamPoints[e.teamId] = (game.teamPoints[e.teamId] ?? 0) + pts;
  }
  rows.sort((a, b) => (a.pos ?? 999) - (b.pos ?? 999));

  const mine = rows.filter((r) => r.you);
  const bestPos = Math.min(...mine.map((r) => r.pos ?? 99));
  if (bestPos === 1) game.wins += 1;
  game.results = [...(game.results ?? []), bestPos === 99 ? null : bestPos];
  const earned = mine.reduce((sum, r) => sum + r.points, 0);

  // Money for the round.
  const lines: Line[] = [];
  for (const contract of game.contracts) {
    const sponsor = sponsorById(contract.sponsorId);
    lines.push([`${sponsor.name}`, contract.perRound]);
    if (objectiveMet(contract.objective, mine)) lines.push([`${sponsor.name}: objetivo cumplido`, contract.bonus]);
  }
  for (const driver of game.drivers) {
    if (driver.money) lines.push([driver.money > 0 ? `Aporte de ${driver.name}` : `Sueldo de ${driver.name}`, driverMoneyPerRound(game, driver)]);
  }
  if (earned) lines.push([`Premio por ${earned} ${earned === 1 ? "punto" : "puntos"}`, earned * c.prizePerPoint]);
  lines.push(["Construcción y repuestos", -buildCost(game)]);
  for (const member of game.staff) lines.push([`Sueldo de ${member.name}`, -member.wage]);
  lines.push([`Alquiler: ${facility(game.tier).name.toLowerCase()}`, -facility(game.tier).rent]);
  const programNotes: string[] = [];
  runPrograms(game, lines, programNotes);
  wearParts(game, programNotes);
  const total = lines.reduce((sum, [, value]) => sum + value, 0);
  game.money += total;

  const repBefore = game.rep;
  game.rep = clamp(game.rep + (earned / 25) * c.repGain + (bestPos === 1 ? 0.4 : 0) - (bestPos > 10 ? 0.15 : 0), 0, 100);

  const notes: string[] = [];
  for (const r of mine) {
    notes.push(r.pos ? `${r.name}: largó ${r.grid}º y terminó ${r.pos}º.` : `${r.name}: largó ${r.grid}º y abandonó (${r.out!.toLowerCase()}).`);
  }
  notes.push(...extraNotes, ...programNotes);
  const focus = focusArea(game);

  game.ledger.unshift({ label: `${track.name} · temporada ${game.season}`, lines });
  game.ledger = game.ledger.slice(0, 30);
  game.last = { track: track.name, round: game.round + 1, rows, lines, notes, rep: Math.round((game.rep - repBefore) * 10) / 10 };

  // Between races: the factory keeps working, rivals too, drivers learn.
  develop(game);
  if (focus) game.last.notes.push(`Desarrollo de la semana: ${focus === "fiab" ? "fiabilidad" : focus === "aero" ? "aerodinámica" : focus}.`);
  for (const rival of game.rivals) rival.car = clamp(rival.car + rand(-0.4, game.cat === "f1" ? 1.6 : 1.1), 0, 100);
  for (const driver of game.drivers) if (driver.age < 24) driver.skill = Math.min(99, driver.skill + (0.15 + level(game, "simulador") * 0.05) * headroom(driver.skill));

  if (game.money < 0) {
    game.debt += 1;
    if (game.debt >= 2) {
      game.phase = "over";
      return;
    }
  } else {
    game.debt = 0;
  }

  if (Math.random() < 0.3) rollOffers(game, 1);
  game.round += 1;
  game.runs = [];
  if (game.round >= c.rounds) endSeason(game);
}

function objectiveMet(objective: Objective, mine: ResultRow[]) {
  const best = Math.min(...mine.map((r) => r.pos ?? 99));
  switch (objective) {
    case "finish": return mine.some((r) => r.pos !== null);
    case "points": return best <= 10;
    case "top5": return best <= 5;
    case "podium": return best <= 3;
    case "win": return best === 1;
  }
}

export function objectiveLabel(objective: Objective) {
  return OBJECTIVES[objective];
}

/* ---------- standings and seasons ---------- */

export function teamStandings(game: Game) {
  const teams = [{ id: YOU, name: game.name, color: carColors(game)[0] }, ...game.rivals.map((r) => ({ id: r.id, name: r.name, color: r.color }))];
  return teams.map((t) => ({ ...t, points: game.teamPoints[t.id] ?? 0, you: t.id === YOU })).sort((a, b) => b.points - a.points);
}

export function driverStandings(game: Game) {
  const list = [
    ...game.drivers.map((d) => ({ id: d.id, name: d.name, team: game.name, color: carColors(game)[0], you: true })),
    ...game.rivals.flatMap((r) => r.drivers.map((d) => ({ id: d.id, name: d.name, team: r.name, color: r.color, you: false })))
  ];
  return list.map((d) => ({ ...d, points: game.points[d.id] ?? 0 })).sort((a, b) => b.points - a.points);
}

export function seasonPrize(game: Game, pos: number) {
  const prize = cat(game).seasonPrize;
  return prize[Math.min(pos, 4) - 1];
}

function endSeason(game: Game) {
  const standings = teamStandings(game);
  const pos = standings.findIndex((t) => t.you) + 1;
  const prize = seasonPrize(game, pos);
  game.money += prize;
  game.ledger.unshift({ label: `Cierre de la temporada ${game.season}`, lines: [[`Premio del campeonato (${pos}º)`, prize]] });
  const half = Math.ceil(standings.length / 2);
  game.rep = clamp(game.rep + (pos === 1 ? 6 : pos === 2 ? 4 : pos === 3 ? 2.5 : pos <= half ? 1 : -2), 0, 100);
  if (pos === 1 && game.cat === "f1") game.titles += 1;
  game.history.push({ season: game.season, cat: game.cat, pos, points: game.teamPoints[YOU] ?? 0, wins: game.wins });
  game.phase = "summary";
}

export function promotionBlock(game: Game): string | null {
  const next = nextCategory(game.cat);
  if (!next) return "Ya estás en la Fórmula 1";
  if (game.tier < next.minTier) return `Para ${next.name} hace falta ${facility(next.minTier).name.toLowerCase()}`;
  if (game.money < next.entry) return `La inscripción cuesta ${money(next.entry)}`;
  return null;
}

/**
 * What one round of next season costs and brings in before prizes and bonuses, with the team as it is now.
 * Shown before the player decides to move up, because staff wages and car costs jump with the category.
 */
export function nextSeasonRound(game: Game, promote: boolean) {
  const target = promote ? nextCategory(game.cat) ?? cat(game) : cat(game);
  const material = promote ? Math.max(0, MATERIALS[target.id].findIndex((m) => m.tier <= game.tier)) : game.design.material;
  const build = round100(target.build * target.cars * MATERIAL_COST[material] * (0.7 + game.design.quality * 0.06));
  const staff = game.staff.reduce((sum, member) => sum + Math.max(member.wage, staffWage(target.id, member.role, member.skill)), 0);
  const drivers = game.drivers.slice(0, target.cars).reduce((sum, d) => sum + driverValue(target.id, d.skill, game.rep).money, 0) / target.rounds;
  const sponsors = promote ? 0 : game.contracts.filter((k) => k.seasonsLeft > 1).reduce((sum, k) => sum + k.perRound, 0);
  const rent = facility(game.tier).rent;
  return { category: target, build, staff, drivers: Math.round(drivers), sponsors, rent, net: Math.round(sponsors + drivers - build - staff - rent) };
}

/** Talent gets harder to add near the top: a kart kid doesn't turn into the best driver in the world just by getting older. */
function headroom(skill: number) {
  return clamp((97 - skill) / 22, 0.08, 1);
}

/** Start the next season, in the same category or one up. */
export function startSeason(game: Game, promote: boolean) {
  if (promote && promotionBlock(game)) return;
  if (promote) {
    const next = nextCategory(game.cat)!;
    game.money -= next.entry;
    game.cat = next.id;
    // A new class has its own engine rules: the team starts from its stock engine.
    game.engine = undefined;
    // The old class's parts don't fit the new car: they go to the depósito, to sell or for the program below.
    for (const slot of Object.keys(game.parts ?? {}) as Slot[]) shelve(game, slot);
    game.tree = [];
    game.parts = {};
    game.partCond = {};
    const [lo] = next.carRange;
    for (const area of AREAS) game.car[area] = Math.max(game.car[area], lo);
    game.rep = clamp(game.rep + 4, 0, 100);
    // A new car class means the last car's sponsor deals and design choices start over.
    game.contracts = [];
    const options = MATERIALS[game.cat];
    game.design.material = Math.max(0, options.findIndex((m) => m.tier <= game.tier));
  } else {
    // New regulations each winter take a little off every car, never below the slowest car of the class.
    const [lo] = cat(game).carRange;
    for (const area of AREAS) game.car[area] = Math.max(Math.min(game.car[area], lo), game.car[area] * 0.98);
  }
  game.season += 1;
  game.round = 0;
  game.phase = "season";
  game.points = {};
  game.teamPoints = {};
  game.wins = 0;
  game.results = [];
  game.runs = [];
  game.last = null;
  for (const contract of game.contracts) contract.seasonsLeft -= 1;
  game.contracts = game.contracts.filter((k) => k.seasonsLeft > 0);
  game.offers = [];
  // Drivers grow (or fade) and renegotiate for the new season and category.
  const c = cat(game);
  game.drivers = game.drivers.map((d) => {
    const age = d.age + 1;
    const growth = age <= 18 ? rand(2, 5) : age <= 23 ? rand(1, 3) : age <= 29 ? rand(0, 1.5) : age >= 32 ? rand(-3, -0.5) : 0;
    const gain = growth + level(game, "simulador") * 0.4;
    const skill = clamp(d.skill + (gain > 0 ? gain * headroom(d.skill) : gain), 20, 99);
    return { ...d, age, skill: Math.round(skill), ...driverValue(c.id, skill, game.rep) };
  }).slice(0, c.cars);
  for (const member of game.staff) member.wage = Math.max(member.wage, staffWage(game.cat, member.role, member.skill));
  // Programs: one in the class the team just moved into folds into the main team.
  game.programs = (game.programs ?? []).filter((p) => programClasses(game).includes(p.cat)).map((p) => ({ ...p, points: 0, last: null }));
  // A year older and a bit better, but only as far as the highest class the escudería runs kids in allows.
  const roof = academyRoof(game);
  game.academy = (game.academy ?? []).map((kid) => ({ ...kid, age: kid.age + 1, skill: Math.max(kid.skill, Math.round(Math.min(kid.pot, roof, kid.skill + rand(1, 3)) * 10) / 10) }));
  rollScouts(game);
  rollRivals(game);
  rollDriverMarket(game);
  rollStaffMarket(game);
  rollOffers(game, 4);
  // The winter build.
  for (let i = 0; i < 4; i += 1) develop(game);
}

export function newGame(name: string, colors: [string, string, string]): Game {
  const game: Game = {
    v: 1, name: name.trim() || "Mi escudería", colors, seed: Math.floor(Math.random() * 1e9), season: 0, cat: "kart", round: 0, phase: "season",
    tier: 1, equipment: { banco: 1 }, car: { motor: 6, chasis: 8, aero: 4, fiab: 10 },
    design: { power: 5, material: 0, concept: 5, quality: 5 }, focus: "chasis",
    money: 25000, rep: 8, drivers: [], staff: [], marketDrivers: [], marketStaff: [], offers: [], contracts: [], rivals: [],
    points: {}, teamPoints: {}, wins: 0, setup: [5, 5], runs: [], ledger: [], last: null, history: [], debt: 0, titles: 0
  };
  startSeason(game, false);
  game.season = 1;
  return game;
}

export function seasonTitle(game: Game) {
  return `${cat(game).name} · temporada ${game.season}`;
}
