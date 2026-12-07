/**
 * Surroundings for the PitWall 3D view: the sky and clouds for the weather, a setting per circuit
 * (vegetation, ground, city blocks, water, hills and a few low-poly landmarks) and the rain effects
 * (spray behind the cars and drops on the lens).
 */
import type * as THREE_NS from "three";
import type { TrackGeometry } from "@/lib/pitwall/track";

type Three = typeof THREE_NS;
type World = (i: number) => { x: number; z: number };
type Keep = <T extends { dispose: () => void }>(item: T) => T;

export type SkyTime = "day" | "night" | "dusk";
type Landmark = "flames" | "oldcity" | "marina" | "sphere" | "wheel" | "yas" | "harbour";
export type Theme = {
  ground: string;
  sand: boolean;
  trees: "pine" | "palm" | "broad" | "none";
  density: number;
  city: number;
  hills: boolean;
  water: boolean;
  sky: SkyTime;
  landmarks: Landmark[];
};

const BASE: Theme = { ground: "#243324", sand: false, trees: "pine", density: 1, city: 0, hills: false, water: false, sky: "day", landmarks: [] };

/** Settings by circuit layout (the key in f1-circuits.json); anything else gets the default parkland. */
const THEMES: Record<string, Partial<Theme>> = {
  "au-1953": { trees: "broad", water: true, city: 0.25 },
  "cn-2004": { trees: "broad", city: 0.35, ground: "#334028" },
  "jp-1962": { trees: "pine", density: 1.3, hills: true, landmarks: ["wheel"] },
  "us-2022": { trees: "palm", ground: "#33422a", city: 0.3 },
  "ca-1978": { trees: "broad", water: true, city: 0.2 },
  "mc-1929": { trees: "palm", density: 0.4, city: 1, ground: "#55524a", water: true, hills: true, landmarks: ["harbour"] },
  "es-1991": { trees: "broad", ground: "#4b4a33", hills: true },
  "at-1969": { trees: "pine", hills: true, density: 1.2 },
  "gb-1948": { trees: "broad", density: 0.7 },
  "be-1925": { trees: "pine", density: 1.7, hills: true },
  "hu-1986": { trees: "broad", ground: "#3a4426", hills: true },
  "nl-1948": { trees: "pine", ground: "#6f6a4c", density: 0.8 },
  "it-1922": { trees: "broad", density: 1.6 },
  "es-2026": { trees: "none", city: 0.8, ground: "#56534a" },
  "az-2016": { trees: "none", city: 1.4, ground: "#66604f", landmarks: ["flames", "oldcity"] },
  "my-1999": { trees: "palm", density: 1.4, ground: "#2b4626" },
  "sg-2008": { trees: "palm", density: 0.4, city: 1.2, ground: "#3e423f", sky: "night", water: true, landmarks: ["marina", "wheel"] },
  "us-2012": { trees: "broad", ground: "#4a4a2f", density: 0.6 },
  "mx-1962": { trees: "broad", city: 0.6, ground: "#3e4229" },
  "br-1940": { trees: "broad", city: 0.7, hills: true },
  "us-2023": { trees: "none", city: 1.3, sky: "night", ground: "#3d3a35", landmarks: ["sphere"] },
  "qa-2004": { trees: "palm", density: 0.25, ground: "#c3a272", sand: true, sky: "night" },
  "ae-2009": { trees: "palm", density: 0.35, ground: "#bba47e", sand: true, sky: "dusk", water: true, landmarks: ["yas"] },
  "ar-1952": { trees: "broad", city: 0.4 }
};

export function themeFor(geoKey: string): Theme {
  return { ...BASE, ...(THEMES[geoKey] ?? {}) };
}

/** A small noise texture so the ground isn't a flat colour: grass, earth or sand. */
function groundTexture(THREE: Three, keep: Keep, color: string, sand: boolean, repeat: number) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, 128, 128);
  let seed = 99;
  const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 1400; i++) {
    const light = random() < 0.5;
    ctx.fillStyle = light ? `rgba(255,255,255,${sand ? 0.08 : 0.04})` : `rgba(0,0,0,${sand ? 0.08 : 0.1})`;
    const size = 1 + random() * (sand ? 2 : 3);
    ctx.fillRect(random() * 128, random() * 128, size, size);
  }
  if (sand) {
    // Wind ripples.
    ctx.strokeStyle = "rgba(120,90,50,0.18)";
    for (let y = 4; y < 128; y += 9) {
      ctx.beginPath();
      for (let x = 0; x <= 128; x += 8) ctx.lineTo(x, y + Math.sin((x + y * 3) / 14) * 2.5);
      ctx.stroke();
    }
  }
  const texture = keep(new THREE.CanvasTexture(canvas));
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(repeat, repeat);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export function buildGround(THREE: Three, keep: Keep, theme: Theme, span: number) {
  // Wide enough to reach the horizon from any camera.
  const size = span + 6000;
  const map = groundTexture(THREE, keep, "#ffffff", theme.sand, size / 60);
  const ground = new THREE.Mesh(keep(new THREE.PlaneGeometry(size, size)), keep(new THREE.MeshLambertMaterial({ color: theme.ground, map })));
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.05;
  return ground;
}

/**
 * Everything around the circuit, kept clear of the track: trees of the right kind, city blocks for the
 * street circuits, water, distant hills, grandstands, the pit building and the landmarks of the place.
 */
export function buildEnvironment(THREE: Three, geo: TrackGeometry, world: World, span: number, keep: Keep, theme: Theme, width: number) {
  const group = new THREE.Group();
  const n = geo.x.length;
  const pts = Array.from({ length: n }, (_, i) => world(i));
  const cell = 40;
  const grid = new Map<string, { x: number; z: number }[]>();
  for (const p of pts) {
    const key = `${Math.floor(p.x / cell)},${Math.floor(p.z / cell)}`;
    (grid.get(key) ?? grid.set(key, []).get(key)!).push(p);
  }
  /** Distance to the nearest point of the track, capped at about 120. */
  const clearance = (x: number, z: number) => {
    let best = Infinity;
    const cx = Math.floor(x / cell);
    const cz = Math.floor(z / cell);
    for (let a = -3; a <= 3; a++) for (let b = -3; b <= 3; b++) {
      for (const p of grid.get(`${cx + a},${cz + b}`) ?? []) best = Math.min(best, Math.hypot(p.x - x, p.z - z));
    }
    return best;
  };
  const headingAt = (i: number) => {
    const a = world(i - 2);
    const b = world(i + 2);
    return Math.atan2(b.z - a.z, b.x - a.x);
  };
  /** Point `offset` to the side of track point i (positive = left of the direction of travel). */
  const beside = (i: number, offset: number) => {
    const h = headingAt(i);
    const p = world(i);
    return { x: p.x - Math.sin(h) * offset, z: p.z + Math.cos(h) * offset, h };
  };
  /** First spot along the lap, from `from`, that is between `min` and `max` from the whole track. */
  const spot = (from: number, min: number, max: number) => {
    for (let step = 0; step < n; step += 3) {
      const i = (from + step) % n;
      for (const offset of [min + 10, -(min + 10), (min + max) / 2, -(min + max) / 2]) {
        const p = beside(i, offset);
        const d = clearance(p.x, p.z);
        if (d >= min && d <= max) return { ...p, i };
      }
    }
    return null;
  };

  let seed = 1234567;
  const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const v = new THREE.Vector3();
  const sc = new THREE.Vector3();
  const lit = (color: string, extra: Partial<THREE_NS.MeshLambertMaterialParameters> = {}) => keep(new THREE.MeshLambertMaterial({ color, flatShading: true, ...extra }));
  const night = theme.sky === "night";

  // Water first, so trees and buildings stay off it.
  let lake: { x: number; z: number; r: number } | null = null;
  if (theme.water) {
    let best = { x: 0, z: 0, d: 0 };
    for (let k = 0; k < 500; k++) {
      const x = (random() * 2 - 1) * span * 1.1;
      const z = (random() * 2 - 1) * span * 1.1;
      const d = clearance(x, z);
      if (d !== Infinity && d > best.d) best = { x, z, d };
    }
    if (best.d > 45) {
      lake = { x: best.x, z: best.z, r: best.d - 22 };
      const water = new THREE.Mesh(keep(new THREE.CircleGeometry(lake.r, 40)), keep(new THREE.MeshPhongMaterial({ color: night ? "#0d1a2a" : "#2b5370", shininess: 90, specular: "#8fb0c8" })));
      water.rotation.x = -Math.PI / 2;
      water.position.set(lake.x, 0.02, lake.z);
      water.scale.set(1, 1.35, 1);
      group.add(water);
    }
  }
  const inLake = (x: number, z: number) => !!lake && Math.hypot((x - lake.x), (z - lake.z) / 1.35) < lake.r + 6;

  // Trees.
  if (theme.trees !== "none") {
    const kind = theme.trees;
    const trunk = keep(kind === "palm" ? new THREE.CylinderGeometry(0.25, 0.4, 7, 5) : new THREE.CylinderGeometry(0.4, 0.5, 3, 5));
    const crown = keep(kind === "pine" ? new THREE.ConeGeometry(3.2, 8, 6) : kind === "palm" ? new THREE.ConeGeometry(4, 1.6, 7) : new THREE.IcosahedronGeometry(3.6, 0));
    const COUNT = Math.round(520 * theme.density * Math.max(0.1, 1 - theme.city * 0.6));
    const trunks = new THREE.InstancedMesh(trunk, lit(kind === "palm" ? "#6b5a3e" : "#4a3a2a"), COUNT);
    const crowns = new THREE.InstancedMesh(crown, lit(kind === "palm" ? "#3f6b34" : kind === "broad" ? "#3a5a2e" : "#2f4a32"), COUNT);
    let placed = 0;
    for (let tries = 0; tries < COUNT * 8 && placed < COUNT; tries++) {
      const x = (random() * 2 - 1) * (span + 250);
      const z = (random() * 2 - 1) * (span + 250);
      const d = clearance(x, z);
      if (d < 24 || (d > 140 && random() < 0.7) || inLake(x, z)) continue;
      const s = 0.7 + random() * 0.8;
      const trunkH = kind === "palm" ? 7 : 3;
      m.makeScale(s, s, s).setPosition(x, (trunkH / 2) * s, z);
      trunks.setMatrixAt(placed, m);
      const crownY = kind === "pine" ? 6.5 : kind === "palm" ? 7.6 : 5.2;
      if (kind === "broad") m.compose(v.set(x, crownY * s, z), q.setFromAxisAngle(up, random() * 6), sc.set(s * 1.1, s * 0.85, s * 1.1));
      else m.makeScale(s, s, s).setPosition(x, crownY * s, z);
      crowns.setMatrixAt(placed, m);
      placed++;
    }
    trunks.count = placed;
    crowns.count = placed;
    group.add(trunks, crowns);
  }

  // City blocks along both sides for street circuits.
  if (theme.city > 0) {
    const COUNT = Math.round(260 * theme.city);
    // Facades with rows of windows: dark glass by day, lit at night.
    const canvas = document.createElement("canvas");
    canvas.width = 64;
    canvas.height = 128;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = night ? "#15171c" : "#ffffff";
    ctx.fillRect(0, 0, 64, 128);
    for (let y = 4; y < 124; y += 8) for (let x = 4; x < 60; x += 8) {
      const on = random();
      ctx.fillStyle = night ? (on < 0.55 ? `rgba(255,${200 + Math.floor(on * 80)},140,${0.55 + on * 0.6})` : "#20242b") : `rgba(40,52,66,${0.55 + on * 0.3})`;
      ctx.fillRect(x, y, 5, 5);
    }
    const facade = keep(new THREE.CanvasTexture(canvas));
    facade.colorSpace = THREE.SRGBColorSpace;
    const blocks = new THREE.InstancedMesh(keep(new THREE.BoxGeometry(1, 1, 1)), keep(new THREE.MeshLambertMaterial(night ? { map: facade, emissiveMap: facade, emissive: "#ffffff", emissiveIntensity: 0.8 } : { map: facade })), COUNT);
    const palette = night ? ["#8a8f99", "#9a9aa2", "#7e8490", "#a09080"] : ["#9a958a", "#b5ab98", "#7f8790", "#a49c8c", "#c2b8a3", "#6e757d"];
    const color = new THREE.Color();
    let placed = 0;
    const tall = theme.landmarks.includes("sphere") ? 2.2 : 1;
    for (let tries = 0; tries < COUNT * 12 && placed < COUNT; tries++) {
      const i = Math.floor(random() * n);
      const offset = (random() < 0.5 ? 1 : -1) * (width / 2 + 14 + Math.pow(random(), 1.6) * 110);
      const p = beside(i, offset);
      const d = clearance(p.x, p.z);
      const w = 10 + random() * 18;
      if (d < width / 2 + 10 + w / 2 || inLake(p.x, p.z)) continue;
      const near = d < 60;
      const h = (near ? 14 + random() * 34 : 24 + random() * 70) * tall;
      m.compose(v.set(p.x, h / 2, p.z), q.setFromAxisAngle(up, -p.h), sc.set(w, h, 8 + random() * 14));
      blocks.setMatrixAt(placed, m);
      blocks.setColorAt(placed, color.set(palette[Math.floor(random() * palette.length)]));
      placed++;
    }
    blocks.count = placed;
    group.add(blocks);
  }

  // Hills on the horizon.
  if (theme.hills) {
    const hill = keep(new THREE.ConeGeometry(1, 1, 7));
    const hills = new THREE.InstancedMesh(hill, lit(theme.sand ? "#a88b5e" : "#3d4a3a"), 18);
    for (let k = 0; k < 18; k++) {
      const a = (k / 18) * Math.PI * 2 + random() * 0.3;
      const r = span + 420 + random() * 380;
      const h = 90 + random() * 160;
      m.compose(v.set(Math.cos(a) * r, h / 2 - 5, Math.sin(a) * r), q.setFromAxisAngle(up, random() * 3), sc.set(220 + random() * 200, h, 220 + random() * 200));
      hills.setMatrixAt(k, m);
    }
    group.add(hills);
  }

  // Grandstands and pit building along the start straight.
  const standMat = lit("#7c828a");
  const roofMat = lit("#3d4248");
  const block = keep(new THREE.BoxGeometry(1, 1, 1));
  const place = (i: number, offset: number, len: number, depth: number, height: number, mat: THREE_NS.Material) => {
    const p = beside(i, offset);
    const mesh = new THREE.Mesh(block, mat);
    mesh.scale.set(len, height, depth);
    mesh.position.set(p.x, height / 2, p.z);
    mesh.rotation.y = -p.h;
    group.add(mesh);
    return mesh;
  };
  place(10, -width * 2.6, 90, 12, 7, roofMat);
  for (const i of [4, 18, Math.floor(n * 0.25), Math.floor(n * 0.55), Math.floor(n * 0.8)]) place(i, width + 14, 46, 10, 6, standMat);

  // Landmarks.
  const at = (x: number, z: number, object: THREE_NS.Object3D, h = 0) => {
    object.position.set(x, object.position.y, z);
    object.rotation.y = -h;
    group.add(object);
  };
  const glass = (color: string) => keep(new THREE.MeshPhongMaterial({ color, shininess: 90, specular: "#cfd8e3", flatShading: true, emissive: night ? "#101820" : "#000000" }));
  for (const mark of theme.landmarks) {
    if (mark === "flames") {
      // Three flame-shaped glass towers on a hill above the circuit.
      const where = spot(Math.floor(n * 0.15), 70, 200);
      if (!where) continue;
      const towers = new THREE.Group();
      const mound = new THREE.Mesh(keep(new THREE.ConeGeometry(70, 22, 9)), lit("#5f5848"));
      mound.position.y = 10;
      towers.add(mound);
      const profile = [0, 0.2, 0.4, 0.6, 0.78, 0.9, 1].map((t) => new THREE.Vector2(Math.max(0.02, Math.sin(Math.PI * (0.35 + t * 0.65)) * 1.1 * (1 - t * 0.35)), t));
      const flame = keep(new THREE.LatheGeometry(profile, 10));
      const mat = glass("#3f6f9c");
      for (const [dx, dz, h, s] of [[-18, 4, 160, 15], [6, -14, 140, 13], [20, 14, 120, 12]] as const) {
        const mesh = new THREE.Mesh(flame, mat);
        mesh.scale.set(s, h, s * 0.75);
        mesh.position.set(dx, 18, dz);
        towers.add(mesh);
      }
      at(where.x, where.z, towers, where.h);
    }
    if (mark === "oldcity") {
      // Crenellated sandstone wall along part of the lap, like the old city of Baku.
      const wall = lit("#b69a6b");
      const from = Math.floor(n * 0.55);
      for (let i = from; i < from + Math.floor(n * 0.08); i += 2) {
        const p = beside(i, width / 2 + 11);
        if (clearance(p.x, p.z) < width / 2 + 6) continue;
        const seg = new THREE.Mesh(block, wall);
        seg.scale.set(8, 9, 2.4);
        seg.position.set(p.x, 4.5, p.z);
        seg.rotation.y = -p.h;
        group.add(seg);
        if (i % 4 === 0) {
          const merlon = new THREE.Mesh(block, wall);
          merlon.scale.set(2.2, 2, 2.4);
          merlon.position.set(p.x, 10, p.z);
          merlon.rotation.y = -p.h;
          group.add(merlon);
        }
      }
    }
    if (mark === "marina") {
      // Three hotel towers joined by a ship-like deck on top.
      const where = spot(Math.floor(n * 0.4), 60, 220);
      if (!where) continue;
      const hotel = new THREE.Group();
      const mat = glass("#8a94a0");
      for (const dx of [-36, 0, 36]) {
        const tower = new THREE.Mesh(block, mat);
        tower.scale.set(22, 190, 34);
        tower.position.set(dx, 95, 0);
        hotel.add(tower);
      }
      const deck = new THREE.Mesh(block, lit("#d9dde2"));
      deck.scale.set(150, 6, 30);
      deck.position.set(4, 194, 0);
      hotel.add(deck);
      at(where.x, where.z, hotel, where.h);
    }
    if (mark === "wheel") {
      const where = spot(Math.floor(n * (theme.landmarks.includes("marina") ? 0.7 : 0.3)), 50, 160);
      if (!where) continue;
      const big = theme.landmarks.includes("marina");
      const r = big ? 75 : 32;
      const wheel = new THREE.Group();
      const steel = lit("#d4d7db");
      const rim = new THREE.Mesh(keep(new THREE.TorusGeometry(r, big ? 1.6 : 0.9, 6, 40)), steel);
      rim.position.y = r + 8;
      wheel.add(rim);
      for (let s = 0; s < 12; s++) {
        const spoke = new THREE.Mesh(block, steel);
        spoke.scale.set(0.5, r * 2, 0.5);
        spoke.position.y = r + 8;
        spoke.rotation.z = (s / 12) * Math.PI;
        wheel.add(spoke);
      }
      const cabin = keep(new THREE.BoxGeometry(big ? 6 : 3, big ? 4 : 2.5, big ? 4 : 2.5));
      const cabinMat = lit(night ? "#e8d38a" : "#c94b3c", night ? { emissive: "#806a2a" } : {});
      for (let s = 0; s < 24; s++) {
        const a = (s / 24) * Math.PI * 2;
        const c = new THREE.Mesh(cabin, cabinMat);
        c.position.set(Math.cos(a) * r, r + 8 + Math.sin(a) * r, 0);
        wheel.add(c);
      }
      for (const side of [1, -1]) {
        const leg = new THREE.Mesh(block, steel);
        leg.scale.set(2, r + 12, 2);
        leg.position.set(side * r * 0.35, (r + 8) / 2, 0);
        leg.rotation.z = side * 0.32;
        wheel.add(leg);
      }
      at(where.x, where.z, wheel, where.h + Math.PI / 2);
    }
    if (mark === "sphere") {
      // A giant lit sphere off the strip.
      const where = spot(Math.floor(n * 0.35), 50, 160);
      if (!where) continue;
      const canvas = document.createElement("canvas");
      canvas.width = 256;
      canvas.height = 128;
      const ctx = canvas.getContext("2d")!;
      const gradient = ctx.createLinearGradient(0, 0, 256, 128);
      gradient.addColorStop(0, "#1a3fd6");
      gradient.addColorStop(0.5, "#b52bd8");
      gradient.addColorStop(1, "#ff7a2e");
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, 256, 128);
      ctx.fillStyle = "rgba(255,255,255,0.12)";
      for (let y = 0; y < 128; y += 6) ctx.fillRect(0, y, 256, 1);
      const map = keep(new THREE.CanvasTexture(canvas));
      map.colorSpace = THREE.SRGBColorSpace;
      const ball = new THREE.Mesh(keep(new THREE.SphereGeometry(55, 28, 18)), keep(new THREE.MeshBasicMaterial({ map })));
      ball.position.y = 50;
      at(where.x, where.z, ball, where.h);
    }
    if (mark === "yas") {
      // Two hotel wings with a lattice shell over the top, right by the track.
      const where = spot(Math.floor(n * 0.6), 30, 90);
      if (!where) continue;
      const hotel = new THREE.Group();
      const wing = lit("#e8e6e1");
      for (const dz of [-14, 14]) {
        const b = new THREE.Mesh(block, wing);
        b.scale.set(90, 26, 14);
        b.position.set(0, 13, dz);
        hotel.add(b);
      }
      const shell = new THREE.Mesh(keep(new THREE.CylinderGeometry(26, 26, 130, 18, 6, true, 0, Math.PI)), keep(new THREE.MeshBasicMaterial({ color: night ? "#7fb6ff" : "#cfd6dd", wireframe: true, transparent: true, opacity: 0.8 })));
      shell.rotation.z = Math.PI / 2;
      shell.scale.set(1, 1, 0.75);
      shell.position.y = 14;
      hotel.add(shell);
      at(where.x, where.z, hotel, where.h);
    }
    if (mark === "harbour" && lake) {
      // Yachts moored around the harbour.
      const hull = keep(new THREE.BoxGeometry(14, 2.4, 4));
      const deck = keep(new THREE.BoxGeometry(7, 2, 3));
      const white = lit("#eef0f2");
      for (let k = 0; k < 22; k++) {
        const a = random() * Math.PI * 2;
        const r = lake.r * (0.55 + random() * 0.35);
        const x = lake.x + Math.cos(a) * r;
        const z = lake.z + Math.sin(a) * r * 1.35;
        const boat = new THREE.Group();
        const h = new THREE.Mesh(hull, white);
        h.position.y = 1.2;
        const d = new THREE.Mesh(deck, white);
        d.position.set(-1, 3.4, 0);
        boat.add(h, d);
        boat.position.set(x, 0, z);
        boat.rotation.y = a + Math.PI / 2;
        group.add(boat);
      }
    }
  }
  return group;
}

const SKIES = {
  day: { clear: ["#3f7fcb", "#bcd5ea"], cloudy: ["#7b838c", "#aab0b6"], rain: ["#3a4047", "#5b626a"] },
  dusk: { clear: ["#2c3c6a", "#e8a066"], cloudy: ["#4a4d58", "#8d7f74"], rain: ["#2a2e35", "#4a4f57"] },
  night: { clear: ["#04070e", "#1a2236"], cloudy: ["#101216", "#272a31"], rain: ["#0b0c0f", "#1d2026"] }
} as const;

/**
 * Sky dome and clouds. `update(cloud, rain)` blends clear → overcast → rain (both 0–1) and returns the
 * horizon colour for the fog, plus how bright the light should be.
 */
export function buildSky(THREE: Three, keep: Keep, time: SkyTime, span: number) {
  // The dome travels with the camera; the clouds stay put over the circuit.
  const group = new THREE.Group();
  const clouds = new THREE.Group();
  const dome = keep(new THREE.SphereGeometry(3200, 24, 14));
  const count = dome.attributes.position.count;
  dome.setAttribute("color", new THREE.Float32BufferAttribute(new Float32Array(count * 3), 3));
  const domeMesh = new THREE.Mesh(dome, keep(new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false })));
  domeMesh.renderOrder = -10;
  group.add(domeMesh);

  let seed = 4242;
  const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const CLOUDS = 46;
  const cloudMat = keep(new THREE.MeshLambertMaterial({ color: "#ffffff", flatShading: true, transparent: true, opacity: 0.9, fog: false }));
  const puffs = new THREE.InstancedMesh(keep(new THREE.IcosahedronGeometry(1, 1)), cloudMat, CLOUDS * 3);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const v = new THREE.Vector3();
  const s = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  // Fixed cloud positions, ordered so the first ones stay on a clear day and the rest fill in.
  for (let c = 0; c < CLOUDS; c++) {
    const a = random() * Math.PI * 2;
    const r = 250 + random() * (span + 1100);
    const y = 420 + random() * 180;
    const size = 40 + random() * 70;
    for (let p = 0; p < 3; p++) {
      m.compose(v.set(Math.cos(a) * r + (p - 1) * size * 0.9, y + random() * 10, Math.sin(a) * r + (random() - 0.5) * size), q.setFromAxisAngle(up, random() * 3), s.set(size * (0.8 + random() * 0.5), size * 0.32, size * (0.6 + random() * 0.4)));
      puffs.setMatrixAt(c * 3 + p, m);
    }
  }
  clouds.add(puffs);

  const palette = SKIES[time];
  const top = new THREE.Color();
  const horizon = new THREE.Color();
  const tmp = new THREE.Color();
  const mix = (pair: "clear" | "cloudy" | "rain", index: 0 | 1, weight: number, into: THREE_NS.Color) => into.add(tmp.set(palette[pair][index]).multiplyScalar(weight));
  let last = -1;
  const ys = Array.from({ length: count }, (_, i) => dome.attributes.position.getY(i) / 3200);
  return {
    group,
    clouds,
    horizon,
    update(cloud: number, rain: number) {
      const key = Math.round(cloud * 50) * 100 + Math.round(rain * 50);
      if (key !== last) {
        last = key;
        const wClear = (1 - cloud) * (1 - rain);
        const wCloud = cloud * (1 - rain);
        top.setRGB(0, 0, 0); horizon.setRGB(0, 0, 0);
        mix("clear", 0, wClear, top); mix("cloudy", 0, wCloud, top); mix("rain", 0, rain, top);
        mix("clear", 1, wClear, horizon); mix("cloudy", 1, wCloud, horizon); mix("rain", 1, rain, horizon);
        const colors = dome.attributes.color.array as Float32Array;
        for (let i = 0; i < count; i++) {
          const t = Math.max(0, Math.min(1, ys[i] * 2.2));
          tmp.copy(horizon).lerp(top, Math.pow(t, 0.7));
          colors[i * 3] = tmp.r; colors[i * 3 + 1] = tmp.g; colors[i * 3 + 2] = tmp.b;
        }
        dome.attributes.color.needsUpdate = true;
        // A few clouds on a clear day, the whole layer when overcast; grey and lower contrast in rain.
        const visible = Math.round(CLOUDS * (0.18 + cloud * 0.82)) * 3;
        puffs.count = visible;
        const white = time === "night" ? 0.16 : time === "dusk" ? 0.75 : 1;
        cloudMat.color.setRGB(white, white, white).lerp(tmp.set(time === "night" ? "#202328" : "#6b7178"), Math.min(1, cloud * 0.5 + rain * 0.7));
        cloudMat.opacity = 0.75 + cloud * 0.25;
      }
      return { light: 1 - cloud * 0.38 - rain * 0.22 };
    }
  };
}

/** Spray thrown up behind the cars on a wet track. */
export function buildSpray(THREE: Three, keep: Keep, cars: number, k: number) {
  const PER = 26;
  const total = cars * PER;
  const geometry = keep(new THREE.BufferGeometry());
  const pos = new Float32Array(total * 3);
  const vel = new Float32Array(total * 3);
  const life = new Float32Array(total);
  geometry.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  const dot = document.createElement("canvas");
  dot.width = dot.height = 32;
  const dctx = dot.getContext("2d")!;
  const g = dctx.createRadialGradient(16, 16, 0, 16, 16, 16);
  g.addColorStop(0, "rgba(255,255,255,0.9)");
  g.addColorStop(0.5, "rgba(255,255,255,0.35)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  dctx.fillStyle = g;
  dctx.fillRect(0, 0, 32, 32);
  const map = keep(new THREE.CanvasTexture(dot));
  const material = keep(new THREE.PointsMaterial({ color: "#d3dbe2", map, size: 1.6 * k, transparent: true, opacity: 0, depthWrite: false }));
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  let cursor = 0;
  return {
    points,
    /** Emit from a car at (x, z) heading h; call once per frame per running car. */
    emit(x: number, z: number, h: number, amount: number, dt: number) {
      const n = Math.min(PER, Math.round(amount * dt * 70 + Math.random()));
      for (let i = 0; i < n; i++) {
        const j = cursor;
        cursor = (cursor + 1) % total;
        const back = 3.4 * k;
        const side = (Math.random() - 0.5) * 2.4 * k;
        pos[j * 3] = x - Math.cos(h) * back - Math.sin(h) * side;
        pos[j * 3 + 1] = 0.4 * k;
        pos[j * 3 + 2] = z - Math.sin(h) * back + Math.cos(h) * side;
        const speed = (6 + Math.random() * 6) * k;
        vel[j * 3] = -Math.cos(h) * speed + (Math.random() - 0.5) * 3 * k;
        vel[j * 3 + 1] = (2 + Math.random() * 3) * k;
        vel[j * 3 + 2] = -Math.sin(h) * speed + (Math.random() - 0.5) * 3 * k;
        life[j] = 0.5 + Math.random() * 0.4;
      }
    },
    update(dt: number, wet: number) {
      points.visible = wet > 0.12;
      material.opacity = Math.min(0.55, wet * 0.6);
      if (!points.visible) return;
      for (let j = 0; j < total; j++) {
        if (life[j] <= 0) { pos[j * 3 + 1] = -50; continue; }
        life[j] -= dt;
        pos[j * 3] += vel[j * 3] * dt;
        pos[j * 3 + 1] += vel[j * 3 + 1] * dt;
        pos[j * 3 + 2] += vel[j * 3 + 2] * dt;
        vel[j * 3 + 1] -= 4 * dt;
      }
      geometry.attributes.position.needsUpdate = true;
    }
  };
}

/** Raindrops on the camera lens, drawn on a canvas laid over the view. */
export function lensDrops(host: HTMLElement) {
  const canvas = document.createElement("canvas");
  canvas.className = "pw-3d-drops";
  host.appendChild(canvas);
  const ctx = canvas.getContext("2d")!;
  type Drop = { x: number; y: number; r: number; life: number; slide: number };
  const drops: Drop[] = [];
  let w = 0;
  let h = 0;
  let ratio = 1;
  const fit = () => {
    ratio = Math.min(1.5, window.devicePixelRatio || 1);
    w = host.clientWidth;
    h = host.clientHeight;
    canvas.width = Math.max(1, Math.round(w * ratio));
    canvas.height = Math.max(1, Math.round(h * ratio));
  };
  fit();
  return {
    fit,
    /** `rain` 0–1: how hard it is raining on the lens (0 clears the drops as they run off). */
    update(dt: number, rain: number) {
      if (canvas.width !== Math.round(w * ratio) || host.clientWidth !== w || host.clientHeight !== h) fit();
      const spawn = rain * dt * 22;
      for (let i = 0; i < Math.floor(spawn) + (Math.random() < spawn % 1 ? 1 : 0); i++) {
        if (drops.length > 90) break;
        drops.push({ x: Math.random() * w, y: Math.random() * h, r: 2 + Math.random() * 7, life: 2 + Math.random() * 4, slide: Math.random() < 0.35 ? 8 + Math.random() * 30 : 0 });
      }
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      ctx.clearRect(0, 0, w, h);
      for (let i = drops.length - 1; i >= 0; i--) {
        const d = drops[i];
        d.life -= dt * (rain > 0.05 ? 1 : 2.5);
        d.y += d.slide * dt;
        if (d.life <= 0 || d.y > h + 10) { drops.splice(i, 1); continue; }
        const alpha = Math.min(1, d.life);
        const g = ctx.createRadialGradient(d.x - d.r * 0.3, d.y - d.r * 0.35, d.r * 0.1, d.x, d.y, d.r);
        g.addColorStop(0, `rgba(255,255,255,${0.38 * alpha})`);
        g.addColorStop(0.5, `rgba(200,215,230,${0.08 * alpha})`);
        g.addColorStop(0.88, `rgba(220,230,240,${0.16 * alpha})`);
        g.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.ellipse(d.x, d.y, d.r, d.r * (d.slide ? 1.25 : 1), 0, 0, Math.PI * 2);
        ctx.fill();
        if (d.slide) {
          ctx.fillStyle = `rgba(200,215,230,${0.08 * alpha})`;
          ctx.fillRect(d.x - d.r * 0.25, d.y - d.r * 4, d.r * 0.5, d.r * 3);
        }
      }
    },
    dispose() { canvas.remove(); }
  };
}
