"use client";

import type { ReactNode } from "react";
import { CAR_SPOT, EQUIPMENT, LAYOUT, MAX_LEVEL, facility } from "@/lib/escuderia/data";

/**
 * The workshop drawn in isometric projection, pixel-crisp, like the management games of the nineties.
 * Each machine is built from boxes and gets busier as it levels up. Click a machine (or its empty spot) to open it.
 */

const TW = 30; // half tile width in px
const TH = 15; // half tile height
const ZH = 30; // one unit of height

type Pt = [number, number];
const iso = (x: number, y: number, z = 0): Pt => [(x - y) * TW, (x + y) * TH - z * ZH];
const poly = (pts: Pt[]) => pts.map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(" ");

function hexShade(hex: string, k: number) {
  const h = hex.replace("#", "");
  const n = [0, 2, 4].map((i) => Math.min(255, Math.round(parseInt(h.slice(i, i + 2), 16) * k)));
  return `rgb(${n[0]},${n[1]},${n[2]})`;
}

/** A box with its top and two front faces. */
function Box({ x, y, z = 0, w, d, h, color, k = 0 }: { x: number; y: number; z?: number; w: number; d: number; h: number; color: string; k?: number }) {
  const top = [iso(x, y, z + h), iso(x + w, y, z + h), iso(x + w, y + d, z + h), iso(x, y + d, z + h)];
  const left = [iso(x, y + d, z), iso(x + w, y + d, z), iso(x + w, y + d, z + h), iso(x, y + d, z + h)];
  const right = [iso(x + w, y, z), iso(x + w, y + d, z), iso(x + w, y + d, z + h), iso(x + w, y, z + h)];
  return (
    <g key={k}>
      <polygon points={poly(left)} fill={hexShade(color, 0.78)} />
      <polygon points={poly(right)} fill={hexShade(color, 0.6)} />
      <polygon points={poly(top)} fill={hexShade(color, 1.05)} />
    </g>
  );
}

type B = { x: number; y: number; z?: number; w: number; d: number; h: number; color: string };

/** Each machine as a list of boxes, relative to its corner. Higher levels add parts. */
function machine(id: string, lvl: number): B[] {
  const l = Math.max(1, lvl);
  switch (id) {
    case "banco": {
      const parts: B[] = [
        { x: 0.05, y: 0.1, w: 0.12, d: 0.12, h: 0.8, color: "#5a4632" },
        { x: 1.8, y: 0.1, w: 0.12, d: 0.12, h: 0.8, color: "#5a4632" },
        { x: 0.05, y: 0.75, w: 0.12, d: 0.12, h: 0.8, color: "#5a4632" },
        { x: 1.8, y: 0.75, w: 0.12, d: 0.12, h: 0.8, color: "#5a4632" },
        { x: 0, y: 0, z: 0.8, w: 2, d: 1, h: 0.14, color: "#9b7448" },
        { x: 0.15, y: 0.2, z: 0.94, w: 0.3, d: 0.3, h: 0.22, color: "#6b6f75" }
      ];
      if (l >= 2) parts.push({ x: 0.8, y: 0.25, z: 0.94, w: 0.5, d: 0.25, h: 0.08, color: "#c23b22" });
      if (l >= 3) parts.push({ x: 0, y: 0, z: 0, w: 2, d: 0.08, h: 2.1, color: "#3c4a3e" }, { x: 0.3, y: 0.08, z: 1.4, w: 1.4, d: 0.04, h: 0.5, color: "#a8a8a8" });
      if (l >= 4) parts.push({ x: 1.45, y: 0.3, z: 0.94, w: 0.35, d: 0.35, h: 0.45, color: "#2f6fb0" });
      if (l >= 5) parts.push({ x: 0.15, y: 0.08, z: 1.95, w: 1.7, d: 0.25, h: 0.08, color: "#f2d16b" });
      return parts;
    }
    case "herramientas": {
      const parts: B[] = [{ x: 0.05, y: 0.1, w: 0.85, d: 0.7, h: 1.0, color: l >= 3 ? "#c41e1e" : "#a33a2a" }];
      for (let i = 0; i < 3; i += 1) parts.push({ x: 0.05, y: 0.8, z: 0.2 + i * 0.27, w: 0.85, d: 0.02, h: 0.06, color: "#d9d9d9" });
      if (l >= 2) parts.push({ x: 0.1, y: 0.15, z: 1.0, w: 0.75, d: 0.6, h: 0.35, color: l >= 4 ? "#c41e1e" : "#8a2f22" });
      if (l >= 5) parts.push({ x: 0.3, y: 0.3, z: 1.35, w: 0.3, d: 0.2, h: 0.12, color: "#f2d16b" });
      return parts;
    }
    case "dino": {
      const parts: B[] = [
        { x: 0, y: 0.2, w: 2, d: 1.5, h: 0.22, color: "#4a4e55" },
        { x: 0.2, y: 0.55, z: 0.22, w: 0.5, d: 0.8, h: 0.08, color: "#2a2a2a" },
        { x: 1.2, y: 0.55, z: 0.22, w: 0.5, d: 0.8, h: 0.08, color: "#2a2a2a" },
        { x: 1.6, y: 0, w: 0.4, d: 0.4, h: 1.3, color: "#5d636b" },
        { x: 1.62, y: 0.4, z: 0.85, w: 0.32, d: 0.02, h: 0.3, color: l >= 3 ? "#38bdf8" : "#3c8c5a" }
      ];
      if (l >= 2) parts.push({ x: 0, y: 0, w: 0.4, d: 0.4, h: 1.1, color: "#5d636b" });
      if (l >= 4) parts.push({ x: 0.5, y: 0, z: 1.6, w: 1, d: 0.3, h: 0.25, color: "#8c9096" });
      if (l >= 5) parts.push({ x: 0.5, y: 0.2, z: 0.22, w: 1, d: 0.1, h: 0.03, color: "#ffd12e" });
      return parts;
    }
    case "mesa": {
      const parts: B[] = [{ x: 0, y: 0, w: 2, d: 2, h: 0.08, color: "#7d8288" }];
      const pads: [number, number][] = [[0.2, 0.2], [1.4, 0.2], [0.2, 1.4], [1.4, 1.4]];
      for (const [x, y] of pads) parts.push({ x, y, z: 0.08, w: 0.4, d: 0.4, h: 0.08 + (l >= 3 ? 0.06 : 0), color: l >= 2 ? "#d0d4d9" : "#9aa0a6" });
      if (l >= 4) parts.push({ x: 1.85, y: 0, w: 0.15, d: 0.15, h: 1.2, color: "#e10600" }, { x: 1.86, y: 0.15, z: 0.9, w: 0.12, d: 0.02, h: 0.18, color: "#38bdf8" });
      if (l >= 5) parts.push({ x: 0, y: 1.85, w: 0.15, d: 0.15, h: 1.2, color: "#e10600" });
      return parts;
    }
    case "simulador": {
      const parts: B[] = [
        { x: 0.6, y: 0.7, w: 0.7, d: 0.9, h: 0.25, color: "#2c2c2c" },
        { x: 0.7, y: 1.2, z: 0.25, w: 0.5, d: 0.3, h: 0.6, color: "#3a3a3a" },
        { x: 0.3, y: 0.05, z: 0.4, w: 1.4, d: 0.08, h: 0.75, color: "#111" },
        { x: 0.32, y: 0.13, z: 0.44, w: 1.36, d: 0.01, h: 0.66, color: "#2b6cb0" }
      ];
      if (l >= 3) parts.push({ x: 0, y: 0.1, z: 0.4, w: 0.08, d: 0.9, h: 0.75, color: "#111" });
      if (l >= 4) parts.push({ x: 0.5, y: 0.55, w: 0.9, d: 1.2, h: 0.12, color: "#555" });
      return parts;
    }
    case "fatiga": {
      const parts: B[] = [
        { x: 0, y: 0, w: 0.15, d: 0.15, h: 1.6, color: "#d4a017" },
        { x: 1.85, y: 0, w: 0.15, d: 0.15, h: 1.6, color: "#d4a017" },
        { x: 0, y: 0, z: 1.6, w: 2, d: 0.15, h: 0.15, color: "#d4a017" },
        { x: 0.6, y: 0.2, w: 0.8, d: 0.6, h: 0.5, color: "#555b63" },
        { x: 0.9, y: 0.35, z: 0.5, w: 0.2, d: 0.2, h: 1.1, color: "#9aa0a6" }
      ];
      if (l >= 3) parts.push({ x: 0, y: 0.6, w: 0.5, d: 0.35, h: 0.9, color: "#3a3f46" });
      if (l >= 5) parts.push({ x: 1.5, y: 0.6, w: 0.5, d: 0.35, h: 0.9, color: "#3a3f46" });
      return parts;
    }
    case "compuestos": {
      const parts: B[] = [
        { x: 0, y: 0.6, w: 1.2, d: 1.2, h: 0.85, color: "#e6e2d8" },
        { x: 1.3, y: 0, w: 0.7, d: 1.0, h: 1.4, color: "#8a8f96" },
        { x: 1.32, y: 1.0, z: 0.3, w: 0.66, d: 0.02, h: 0.8, color: "#c84b31" }
      ];
      if (l >= 2) parts.push({ x: 0.2, y: 0.8, z: 0.85, w: 0.8, d: 0.6, h: 0.06, color: "#1e1e1e" });
      if (l >= 4) parts.push({ x: 0, y: 0, w: 1.1, d: 0.5, h: 0.7, color: "#bcb7ab" });
      return parts;
    }
    case "tunel": {
      const parts: B[] = [
        { x: 0, y: 0.2, w: 4, d: 1.6, h: 1.5, color: "#9aa3ad" },
        { x: 0.05, y: 1.8, z: 0.3, w: 1.5, d: 0.02, h: 0.8, color: "#7fb3d5" },
        { x: 3.4, y: 0.4, z: 1.5, w: 0.5, d: 1.2, h: 0.3, color: "#6b737c" }
      ];
      if (l >= 3) parts.push({ x: 1.7, y: 1.8, z: 0.3, w: 1.5, d: 0.02, h: 0.8, color: "#7fb3d5" });
      if (l >= 5) parts.push({ x: 0, y: 0, w: 4, d: 0.2, h: 1.8, color: "#5d646d" });
      return parts;
    }
    case "motores": {
      const parts: B[] = [
        { x: 0, y: 0, w: 2, d: 2, h: 1.6, color: "#4d555e" },
        { x: 0.3, y: 2, z: 0.3, w: 1.0, d: 0.02, h: 0.9, color: "#9fd3e6" },
        { x: 0.5, y: 1.0, z: 0.4, w: 0.7, d: 0.5, h: 0.5, color: "#c0392b" }
      ];
      if (l >= 3) parts.push({ x: 1.5, y: 2, z: 1.0, w: 0.3, d: 0.02, h: 0.3, color: "#3ccf6a" });
      return parts;
    }
    case "cfd": {
      const parts: B[] = [];
      const racks = 1 + Math.min(4, l);
      for (let i = 0; i < racks; i += 1) {
        parts.push({ x: i * 0.6, y: 0, w: 0.5, d: 0.8, h: 1.9, color: "#1b1e22" });
        for (let j = 0; j < 4; j += 1) parts.push({ x: i * 0.6 + 0.05, y: 0.8, z: 0.35 + j * 0.38, w: 0.4, d: 0.01, h: 0.05, color: j % 2 ? "#3ccf6a" : "#38bdf8" });
      }
      return parts;
    }
    case "autoclave": {
      const parts: B[] = [
        { x: 0, y: 0.3, w: 3, d: 1.4, h: 1.4, color: "#a0a6ad" },
        { x: 3, y: 0.4, w: 0.15, d: 1.2, h: 1.2, color: "#6b737c" },
        { x: 0.2, y: 1.7, z: 1.0, w: 0.4, d: 0.02, h: 0.25, color: "#ffd12e" }
      ];
      if (l >= 3) parts.push({ x: 0.5, y: 0, w: 2, d: 0.3, h: 0.5, color: "#6b737c" });
      return parts;
    }
    case "potencia": {
      const parts: B[] = [
        { x: 0, y: 0, w: 2, d: 2, h: 0.1, color: "#2c2f34" },
        { x: 0.5, y: 0.6, z: 0.1, w: 1.0, d: 0.8, h: 0.6, color: "#b03a2e" },
        { x: 0.6, y: 0.7, z: 0.7, w: 0.8, d: 0.6, h: 0.2, color: "#7b8088" },
        { x: 0, y: 0, w: 0.1, d: 2, h: 1.7, color: "#6fa8bf" },
        { x: 0, y: 0, w: 2, d: 0.1, h: 1.7, color: "#6fa8bf" }
      ];
      if (l >= 3) parts.push({ x: 1.6, y: 1.6, z: 0.1, w: 0.3, d: 0.3, h: 1.0, color: "#3a3f46" });
      return parts;
    }
    default:
      return [];
  }
}

function carShape(kind: "kart" | "formula", colors: [string, string, string]): B[] {
  if (kind === "kart") {
    return [
      { x: 0, y: 0.1, w: 1.6, d: 1.1, h: 0.08, color: "#6d7278" },
      { x: 0.1, y: 0, w: 0.3, d: 0.2, h: 0.25, color: "#151515" },
      { x: 1.2, y: 0, w: 0.3, d: 0.2, h: 0.25, color: "#151515" },
      { x: 0.1, y: 1.1, w: 0.3, d: 0.2, h: 0.25, color: "#151515" },
      { x: 1.2, y: 1.1, w: 0.3, d: 0.2, h: 0.25, color: "#151515" },
      { x: 1.3, y: 0.3, z: 0.08, w: 0.4, d: 0.7, h: 0.15, color: colors[0] },
      { x: 0.5, y: 0.45, z: 0.08, w: 0.4, d: 0.4, h: 0.35, color: "#222" }
    ];
  }
  return [
    { x: 0, y: 0.25, w: 3.4, d: 0.9, h: 0.06, color: "#1f2124" },
    { x: 0.2, y: 0, w: 0.5, d: 0.25, h: 0.45, color: "#151515" },
    { x: 0.2, y: 1.15, w: 0.5, d: 0.25, h: 0.45, color: "#151515" },
    { x: 2.6, y: 0.05, w: 0.45, d: 0.2, h: 0.4, color: "#151515" },
    { x: 2.6, y: 1.15, w: 0.45, d: 0.2, h: 0.4, color: "#151515" },
    { x: 0.5, y: 0.45, z: 0.06, w: 2.9, d: 0.5, h: 0.3, color: colors[0] },
    { x: 0.6, y: 0.2, z: 0.06, w: 1.1, d: 1.0, h: 0.25, color: colors[0] },
    { x: 1.5, y: 0.55, z: 0.36, w: 0.5, d: 0.3, h: 0.15, color: colors[2] },
    { x: 3.3, y: 0.05, w: 0.3, d: 1.3, h: 0.08, color: colors[1] },
    { x: 0, y: 0.25, z: 0.55, w: 0.3, d: 0.9, h: 0.08, color: colors[1] },
    { x: 0.1, y: 0.65, z: 0.06, w: 0.1, d: 0.1, h: 0.5, color: "#1f2124" }
  ];
}

const THEMES: Record<number, { floor: string; floor2: string; wall: string; wall2: string; trim: string }> = {
  1: { floor: "#5b5650", floor2: "#55504a", wall: "#6e5a48", wall2: "#5e4c3c", trim: "#3d3128" },
  2: { floor: "#4a5058", floor2: "#454b53", wall: "#7b828b", wall2: "#6a7178", trim: "#e10600" },
  3: { floor: "#8b9097", floor2: "#83888f", wall: "#c9cdd2", wall2: "#b4b9bf", trim: "#2b2b2b" },
  4: { floor: "#d6d8db", floor2: "#cdd0d3", wall: "#eceef0", wall2: "#dcdfe2", trim: "#111" }
};

export function Workshop({ tier, levels, selected, onSelect, carKind, colors, onCar }: {
  tier: number;
  levels: Record<string, number>;
  selected: string | null;
  onSelect: (id: string) => void;
  carKind: "kart" | "formula";
  colors: [string, string, string];
  onCar: () => void;
}) {
  const [W, D] = facility(tier).size;
  const theme = THEMES[tier];
  const wallH = tier === 1 ? 2.6 : tier === 2 ? 3 : 3.4;
  const layout = LAYOUT[tier];
  const items = EQUIPMENT.filter((item) => item.tier <= tier && layout[item.id]);

  const tiles: ReactNode[] = [];
  for (let x = 0; x < W; x += 1) {
    for (let y = 0; y < D; y += 1) {
      tiles.push(<polygon key={`t${x}-${y}`} points={poly([iso(x, y), iso(x + 1, y), iso(x + 1, y + 1), iso(x, y + 1)])} fill={(x + y) % 2 ? theme.floor : theme.floor2} />);
    }
  }

  // Sorted back to front so nearer things cover farther ones.
  const drawables: { key: string; depth: number; node: ReactNode }[] = [];
  for (const item of items) {
    const [ox, oy] = layout[item.id];
    const lvl = levels[item.id] ?? 0;
    const owned = lvl > 0;
    const isSel = selected === item.id;
    const footprint = [iso(ox, oy), iso(ox + item.w, oy), iso(ox + item.w, oy + item.d), iso(ox, oy + item.d)];
    const [cx, cy] = iso(ox + item.w / 2, oy + item.d / 2);
    drawables.push({
      key: item.id,
      depth: ox + item.w + oy + item.d,
      node: (
        <g
          key={item.id}
          className={`es-machine${owned ? "" : " is-empty"}${isSel ? " is-selected" : ""}`}
          role="button"
          tabIndex={0}
          aria-label={`${item.name}${owned ? `, nivel ${lvl} de ${MAX_LEVEL}` : ", sin comprar"}`}
          onClick={() => onSelect(item.id)}
          onKeyDown={(event) => {
            if (event.key === "Enter" || event.key === " ") {
              event.preventDefault();
              onSelect(item.id);
            }
          }}
        >
          <polygon className="es-footprint" points={poly(footprint)} />
          {owned
            ? machine(item.id, lvl).map((b, i) => <Box key={i} {...b} x={ox + b.x} y={oy + b.y} />)
            : <text x={cx} y={cy + 5} textAnchor="middle" className="es-plus">+</text>}
          {owned && (
            <g className="es-level">
              {Array.from({ length: MAX_LEVEL }, (_, i) => {
                const [px, py] = iso(ox + 0.15 + i * 0.22, oy + item.d + 0.12);
                return <rect key={i} x={px - 3} y={py - 3} width="6" height="4" fill={i < lvl ? "#ffd12e" : "rgba(0,0,0,.35)"} />;
              })}
            </g>
          )}
        </g>
      )
    });
  }
  const [carX, carY] = CAR_SPOT[tier];
  drawables.push({
    key: "car",
    depth: carX + carY + 3,
    node: (
      <g key="car" className="es-machine es-car" role="button" tabIndex={0} aria-label="El auto" onClick={onCar} onKeyDown={(event) => { if (event.key === "Enter") onCar(); }}>
        {carShape(carKind, colors).map((b, i) => <Box key={i} {...b} x={carX + b.x} y={carY + b.y} />)}
      </g>
    )
  });
  drawables.sort((a, b) => a.depth - b.depth);

  const corners = [iso(0, 0, wallH), iso(W, 0, wallH), iso(W, D), iso(0, D), iso(0, 0, wallH), iso(W, D, 0)];
  const minX = Math.min(...corners.map((p) => p[0])) - 10;
  const maxX = Math.max(...corners.map((p) => p[0])) + 10;
  const minY = Math.min(...corners.map((p) => p[1])) - 10;
  const maxY = Math.max(...corners.map((p) => p[1])) + 14;

  return (
    <svg className="es-workshop" viewBox={`${minX} ${minY} ${maxX - minX} ${maxY - minY}`} shapeRendering="crispEdges" role="group" aria-label={facility(tier).name}>
      {/* back walls */}
      <polygon points={poly([iso(0, 0), iso(W, 0), iso(W, 0, wallH), iso(0, 0, wallH)])} fill={theme.wall} />
      <polygon points={poly([iso(0, 0), iso(0, D), iso(0, D, wallH), iso(0, 0, wallH)])} fill={theme.wall2} />
      <polygon points={poly([iso(0, 0, 0.18), iso(W, 0, 0.18), iso(W, 0), iso(0, 0)])} fill={theme.trim} />
      <polygon points={poly([iso(0, 0, 0.18), iso(0, D, 0.18), iso(0, D), iso(0, 0)])} fill={theme.trim} />
      {tier === 1 && (
        // the roller door
        <g>
          <polygon points={poly([iso(0, D - 4.2, 0), iso(0, D - 0.6, 0), iso(0, D - 0.6, 2.1), iso(0, D - 4.2, 2.1)])} fill="#8f969c" />
          {Array.from({ length: 9 }, (_, i) => <polygon key={i} points={poly([iso(0, D - 4.2, 0.2 + i * 0.21), iso(0, D - 0.6, 0.2 + i * 0.21), iso(0, D - 0.6, 0.24 + i * 0.21), iso(0, D - 4.2, 0.24 + i * 0.21)])} fill="#6f767c" />)}
        </g>
      )}
      {tier >= 2 && (
        // windows along the long wall
        <g>
          {Array.from({ length: Math.floor(W / 2.5) }, (_, i) => {
            const x0 = 0.8 + i * 2.5;
            return <polygon key={i} points={poly([iso(x0, 0, wallH - 1.1), iso(x0 + 1.5, 0, wallH - 1.1), iso(x0 + 1.5, 0, wallH - 0.35), iso(x0, 0, wallH - 0.35)])} fill={tier >= 3 ? "#9fc6dc" : "#7a96a8"} />;
          })}
        </g>
      )}
      {tiles}
      {drawables.map((d) => d.node)}
    </svg>
  );
}
