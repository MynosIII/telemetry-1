"use client";

import { useEffect, useRef } from "react";
import type { Spot } from "@/lib/escuderia/data";

/**
 * A small flat-shaded 3D car drawn on a canvas, no libraries: low-poly parts, orthographic camera and
 * painter's ordering, so it reads like an old-school 3D model. Drag to turn it; sponsor marks are painted
 * on the faces that carry their spot (nose, sidepods, engine cover, rear wing).
 */

type V3 = [number, number, number];
type Role = "p" | "s" | "a" | "carbon" | "tyre" | "rim" | "frame";
type Face = { pts: V3[]; role: Role; center: V3; decal?: Spot };
type Section = { x: number; y?: number; w: number; z0: number; z1: number };
type Decals = { top?: Spot; side?: Spot; sideSign?: 1 | -1 | 0; front?: Spot };

export type Livery = { colors: [string, string, string]; marks: Partial<Record<Spot, { mark: string; colors: [string, string] }>> };

const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len = (a: V3) => Math.hypot(a[0], a[1], a[2]);
const avg = (pts: V3[]): V3 => {
  const s = pts.reduce((acc, p) => [acc[0] + p[0], acc[1] + p[1], acc[2] + p[2]] as V3, [0, 0, 0] as V3);
  return [s[0] / pts.length, s[1] / pts.length, s[2] / pts.length];
};

/** Orients every face of a convex part outward. */
function part(faces: { pts: V3[]; decal?: Spot }[], role: Role): Face[] {
  const center = avg(faces.flatMap((f) => f.pts));
  return faces.map(({ pts, decal }) => {
    const n = cross(sub(pts[1], pts[0]), sub(pts[2], pts[0]));
    const c = avg(pts);
    const ordered = dot(n, sub(c, center)) < 0 ? [...pts].reverse() : pts;
    return { pts: ordered, role, center: c, decal };
  });
}

function loft(a: Section, b: Section, role: Role, decals: Decals = {}): Face[] {
  const ring = (s: Section): V3[] => {
    const y = s.y ?? 0;
    return [[s.x, y - s.w / 2, s.z0], [s.x, y + s.w / 2, s.z0], [s.x, y + s.w / 2, s.z1], [s.x, y - s.w / 2, s.z1]];
  };
  const A = ring(a);
  const B = ring(b);
  const sideOk = (sign: 1 | -1) => decals.side && (decals.sideSign === undefined || decals.sideSign === 0 || decals.sideSign === sign);
  return part([
    { pts: [A[3], A[2], B[2], B[3]], decal: decals.top },
    { pts: [A[0], A[1], B[1], B[0]] },
    { pts: [A[1], A[2], B[2], B[1]], decal: sideOk(1) ? decals.side : undefined },
    { pts: [A[0], A[3], B[3], B[0]], decal: sideOk(-1) ? decals.side : undefined },
    { pts: A, decal: decals.front },
    { pts: B }
  ], role);
}

function box(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, role: Role, decals: Decals = {}) {
  const y = (y0 + y1) / 2;
  const w = Math.abs(y1 - y0);
  return loft({ x: Math.max(x0, x1), y, w, z0, z1 }, { x: Math.min(x0, x1), y, w, z0, z1 }, role, decals);
}

function wheel(cx: number, cy: number, r: number, width: number): Face[] {
  const n = 10;
  const inner = cy - (Math.sign(cy) * width) / 2;
  const outer = cy + (Math.sign(cy) * width) / 2;
  const ring = (y: number, rad: number): V3[] => Array.from({ length: n }, (_, i) => {
    const t = (i / n) * Math.PI * 2;
    return [cx + Math.cos(t) * rad, y, r + Math.sin(t) * rad];
  });
  const a = ring(inner, r);
  const b = ring(outer, r);
  const tyre = part([...a.map((_, i) => ({ pts: [a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]] })), { pts: a }, { pts: b }], "tyre");
  const rimY = outer + Math.sign(cy) * 0.004;
  const rim = ring(rimY, r * 0.6);
  const rimFace: Face = { pts: Math.sign(cy) > 0 ? rim : [...rim].reverse(), role: "rim", center: avg(rim) };
  // keep the rim cap facing outward
  const n0 = cross(sub(rimFace.pts[1], rimFace.pts[0]), sub(rimFace.pts[2], rimFace.pts[0]));
  if (Math.sign(n0[1]) !== Math.sign(cy)) rimFace.pts = [...rimFace.pts].reverse();
  return [...tyre, rimFace];
}

function mirrored(make: (sign: 1 | -1) => Face[]) {
  return [...make(1), ...make(-1)];
}

function formulaCar(): Face[] {
  return [
    ...box(1.0, -1.95, -0.85, 0.85, 0.05, 0.09, "carbon"),
    ...loft({ x: 2.6, w: 0.2, z0: 0.18, z1: 0.3 }, { x: 1.2, w: 0.5, z0: 0.16, z1: 0.52 }, "p", { top: "morro" }),
    ...loft({ x: 1.2, w: 0.5, z0: 0.16, z1: 0.52 }, { x: -0.2, w: 0.8, z0: 0.1, z1: 0.68 }, "p"),
    ...loft({ x: -0.2, w: 0.8, z0: 0.1, z1: 0.68 }, { x: -1.95, w: 0.34, z0: 0.14, z1: 0.42 }, "p", { side: "principal", top: "principal" }),
    ...box(0.05, -0.55, -0.15, 0.15, 0.68, 0.98, "s"),
    ...mirrored((s) => loft({ x: 0.55, y: s * 0.64, w: 0.44, z0: 0.1, z1: 0.54 }, { x: -1.35, y: s * 0.5, w: 0.3, z0: 0.1, z1: 0.3 }, "p", { side: "ponton", sideSign: s })),
    ...mirrored((s) => box(0.62, 0.5, s * 0.42, s * 0.86, 0.16, 0.5, "a")),
    // front wing
    ...box(2.78, 2.35, -0.98, 0.98, 0.05, 0.1, "s"),
    ...box(2.42, 2.18, -0.94, 0.94, 0.12, 0.17, "s"),
    ...mirrored((s) => box(2.8, 2.15, s * 0.94, s * 0.99, 0.03, 0.32, "a")),
    // rear wing
    ...box(-1.98, -2.36, -0.52, 0.52, 0.8, 0.88, "s", { top: "aleron" }),
    ...box(-1.92, -2.12, -0.52, 0.52, 0.92, 0.97, "s"),
    ...mirrored((s) => box(-1.82, -2.42, s * 0.52, s * 0.57, 0.36, 1.02, "p", { side: "aleron", sideSign: s })),
    ...box(-2.05, -2.17, -0.04, 0.04, 0.4, 0.8, "carbon"),
    // halo and helmet
    ...box(0.82, 0.02, -0.035, 0.035, 0.8, 0.85, "carbon"),
    ...mirrored((s) => box(0.1, -0.05, s * 0.2, s * 0.26, 0.6, 0.84, "carbon")),
    ...box(0.28, 0.02, -0.12, 0.12, 0.6, 0.83, "a"),
    // wheels
    ...mirrored((s) => wheel(1.75, s * 0.86, 0.33, 0.32)),
    ...mirrored((s) => wheel(-1.55, s * 0.84, 0.36, 0.42))
  ];
}

function kart(): Face[] {
  return [
    ...box(0.85, -0.85, -0.5, 0.5, 0.07, 0.1, "frame"),
    ...loft({ x: 1.05, w: 1.0, z0: 0.08, z1: 0.17 }, { x: 0.62, w: 0.74, z0: 0.1, z1: 0.32 }, "p", { top: "morro" }),
    ...box(0.6, 0.52, -0.24, 0.24, 0.26, 0.5, "s", { front: "principal" }),
    ...mirrored((s) => box(0.32, -0.45, s * 0.48, s * 0.64, 0.08, 0.26, "p", { side: "ponton", sideSign: s })),
    ...box(-0.05, -0.38, -0.2, 0.2, 0.1, 0.52, "carbon"),
    ...box(-0.85, -0.98, -0.6, 0.6, 0.1, 0.22, "s"),
    ...box(-0.2, -0.55, -0.3, -0.52, 0.1, 0.38, "frame"),
    // driver
    ...box(0.25, -0.25, -0.17, 0.17, 0.3, 0.72, "a"),
    ...box(0.08, -0.22, -0.14, 0.14, 0.74, 1.0, "s"),
    ...mirrored((s) => wheel(0.62, s * 0.6, 0.14, 0.14)),
    ...mirrored((s) => wheel(-0.62, s * 0.62, 0.15, 0.2))
  ];
}

function rgb(hex: string): [number, number, number] {
  const h = hex.replace("#", "");
  const full = h.length === 3 ? h.split("").map((c) => c + c).join("") : h;
  return [parseInt(full.slice(0, 2), 16), parseInt(full.slice(2, 4), 16), parseInt(full.slice(4, 6), 16)];
}

function shade(hex: string, light: number) {
  const [r, g, b] = rgb(hex);
  return `rgb(${Math.min(255, r * light)},${Math.min(255, g * light)},${Math.min(255, b * light)})`;
}

const FIXED: Partial<Record<Role, string>> = { carbon: "#1f2124", tyre: "#151515", rim: "#8d9196", frame: "#6d7278" };

export function Car3D({ kind, livery, label }: { kind: "kart" | "formula"; livery: Livery; label: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const liveryRef = useRef(livery);
  liveryRef.current = livery;
  const view = useRef({ yaw: -0.75, pitch: 0.42, drag: null as null | { x: number; y: number }, idle: 0, dirty: true });

  useEffect(() => {
    view.current.dirty = true;
  }, [livery]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const faces = kind === "kart" ? kart() : formulaCar();
    const span = kind === "kart" ? 2.4 : 6.2;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let frame = 0;
    let width = 0;
    let height = 0;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      width = rect.width;
      height = rect.height;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      view.current.dirty = true;
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);

    const draw = () => {
      const v = view.current;
      if (!v.drag && !still) {
        v.idle += 1;
        if (v.idle > 90) {
          v.yaw += 0.006;
          v.dirty = true;
        }
      }
      if (v.dirty) {
        v.dirty = false;
        render();
      }
      frame = requestAnimationFrame(draw);
    };

    const render = () => {
      const { colors, marks } = liveryRef.current;
      const { yaw, pitch } = view.current;
      const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
      const scale = Math.min(width / span, (height / span) * 1.9);
      const ox = width / 2;
      const oy = height * 0.6;
      const camera = (p: V3): V3 => {
        const x = p[0] * cy - p[1] * sy;
        const y = p[0] * sy + p[1] * cy;
        return [x * cp + p[2] * sp, y, p[2] * cp - x * sp]; // depth, right, up
      };
      const screen = (c: V3): [number, number] => [ox + c[1] * scale, oy - c[2] * scale];
      const light: V3 = [0.55, -0.35, 0.76];
      const roleColor: Record<Role, string> = { p: colors[0], s: colors[1], a: colors[2], ...FIXED } as Record<Role, string>;

      ctx.clearRect(0, 0, width, height);
      // floor shadow
      ctx.fillStyle = "rgba(0,0,0,.35)";
      ctx.beginPath();
      const shadow = (kind === "kart" ? [[1.05, 0.7], [-1, 0.7], [-1, -0.7], [1.05, -0.7]] : [[2.8, 1.05], [-2.4, 1.05], [-2.4, -1.05], [2.8, -1.05]]) as [number, number][];
      shadow.forEach(([x, y], i) => {
        const [sx, syy] = screen(camera([x, y, 0]));
        if (i) ctx.lineTo(sx, syy);
        else ctx.moveTo(sx, syy);
      });
      ctx.fill();

      const visible = faces.map((face) => {
        const cam = face.pts.map(camera);
        const n = cross(sub(cam[1], cam[0]), sub(cam[2], cam[0]));
        return { face, cam, n, depth: avg(cam)[0] };
      }).filter((f) => f.n[0] > 1e-6).sort((a, b) => a.depth - b.depth);

      for (const { face, cam, n } of visible) {
        const unit = n.map((value) => value / (len(n) || 1)) as V3;
        const lum = 0.5 + 0.55 * Math.max(0, dot(unit, light));
        const pts = cam.map(screen);
        ctx.beginPath();
        pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
        ctx.closePath();
        ctx.fillStyle = shade(roleColor[face.role], lum);
        ctx.fill();
        ctx.strokeStyle = "rgba(0,0,0,.28)";
        ctx.lineWidth = 0.8;
        ctx.stroke();
        const mark = face.decal ? marks[face.decal] : undefined;
        if (mark && pts.length === 4) decal(ctx, face.pts, pts, mark, lum);
      }
      ctx.setTransform(Math.min(2, window.devicePixelRatio || 1), 0, 0, Math.min(2, window.devicePixelRatio || 1), 0, 0);
    };

    frame = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, [kind]);

  const onDown = (event: React.PointerEvent) => {
    view.current.drag = { x: event.clientX, y: event.clientY };
    (event.target as HTMLElement).setPointerCapture(event.pointerId);
  };
  const onMove = (event: React.PointerEvent) => {
    const v = view.current;
    if (!v.drag) return;
    v.yaw -= (event.clientX - v.drag.x) * 0.012;
    v.pitch = Math.min(1.2, Math.max(0.08, v.pitch + (event.clientY - v.drag.y) * 0.006));
    v.drag = { x: event.clientX, y: event.clientY };
    v.idle = 0;
    v.dirty = true;
  };
  const onUp = () => {
    view.current.drag = null;
    view.current.idle = 0;
  };

  return (
    <canvas
      ref={canvasRef}
      className="es-car3d"
      role="img"
      aria-label={label}
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onUp}
    />
  );
}

/** Paints a sponsor mark on a quad face with an affine transform, upright and never mirrored. */
function decal(ctx: CanvasRenderingContext2D, world: V3[], pts: [number, number][], mark: { mark: string; colors: [string, string] }, lum: number) {
  let best: { o: number; u: number; v: number; score: number } | null = null;
  for (let o = 0; o < 4; o += 1) {
    for (const dir of [1, 3]) {
      const u = (o + dir) % 4;
      const v = (o + (dir === 1 ? 3 : 1)) % 4;
      const U = [pts[u][0] - pts[o][0], pts[u][1] - pts[o][1]];
      const V = [pts[v][0] - pts[o][0], pts[v][1] - pts[o][1]];
      const det = U[0] * V[1] - U[1] * V[0];
      if (det <= 0) continue;
      const lu = len(sub(world[u], world[o]));
      const lv = len(sub(world[v], world[o]));
      // Prefer the long edge as the text line and text running left to right, top to bottom.
      const score = (lu >= lv ? 2 : 0) + U[0] / (Math.hypot(U[0], U[1]) || 1) + V[1] / (Math.hypot(V[0], V[1]) || 1);
      if (!best || score > best.score) best = { o, u, v, score };
    }
  }
  if (!best) return;
  const { o, u, v } = best;
  const lu = len(sub(world[u], world[o]));
  const lv = len(sub(world[v], world[o]));
  const aspect = lu / (lv || 1);
  const W = aspect * 100;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  ctx.save();
  ctx.setTransform(
    dpr * (pts[u][0] - pts[o][0]) / W, dpr * (pts[u][1] - pts[o][1]) / W,
    dpr * (pts[v][0] - pts[o][0]) / 100, dpr * (pts[v][1] - pts[o][1]) / 100,
    dpr * pts[o][0], dpr * pts[o][1]
  );
  const pad = 12;
  ctx.fillStyle = shade(mark.colors[0], lum);
  ctx.fillRect(W * 0.06, pad, W * 0.88, 100 - pad * 2);
  ctx.fillStyle = shade(mark.colors[1], Math.max(0.85, lum));
  ctx.font = "800 60px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const textWidth = ctx.measureText(mark.mark).width;
  const size = Math.min(56, (60 * W * 0.78) / (textWidth || 1));
  ctx.font = `800 ${size}px system-ui, sans-serif`;
  ctx.fillText(mark.mark, W / 2, 52);
  ctx.restore();
}
