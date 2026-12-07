"use client";

/**
 * Low-poly 3D view of the race: the circuit is extruded from the same outline the map uses, with simple
 * modelled cars in team colours. three.js is loaded only when this view is opened.
 */
import { useEffect, useRef, useState } from "react";
import type * as THREE_NS from "three";
import type { Car, Race } from "@/lib/pitwall/race";
import { CAR_PROFILE, floatIndexAtFraction, type TrackGeometry } from "@/lib/pitwall/track";
import { pointWet, rainArrivals } from "@/lib/pitwall/weather";
import { useLang } from "./ui";

type Camera = "chase" | "tv" | "free";
type Three = typeof THREE_NS;


export function Track3D({ race }: { race: Race }) {
  const { t } = useLang();
  const host = useRef<HTMLDivElement>(null);
  const [camera, setCamera] = useState<Camera>("chase");
  const [target, setTarget] = useState(race.player.driver.id);
  const [failed, setFailed] = useState(false);
  const cameraRef = useRef(camera);
  cameraRef.current = camera;
  const targetRef = useRef(target);
  targetRef.current = target;

  useEffect(() => {
    let disposed = false;
    let cleanup = () => {};
    (async () => {
      try {
        const THREE = await import("three");
        const { OrbitControls } = await import("three/examples/jsm/controls/OrbitControls.js");
        if (disposed || !host.current) return;
        cleanup = mount(THREE, OrbitControls, host.current, race, () => cameraRef.current, () => targetRef.current);
      } catch {
        setFailed(true);
      }
    })();
    return () => {
      disposed = true;
      cleanup();
    };
  }, [race]);

  const running = race.order.filter((car) => !car.retired);
  return (
    <div className="pw-3d">
      <div ref={host} className="pw-3d-canvas" aria-label={t("Vista 3D de la carrera", "3D race view")} role="img" />
      {failed ? <p className="pw-3d-error">{t("Tu navegador no pudo abrir la vista 3D.", "Your browser couldn't open the 3D view.")}</p> : null}
      <div className="pw-3d-tools">
        <div role="group" aria-label={t("Cámara", "Camera")}>
          <button type="button" aria-pressed={camera === "chase"} onClick={() => setCamera("chase")}>{t("Atrás", "Chase")}</button>
          <button type="button" aria-pressed={camera === "tv"} onClick={() => setCamera("tv")}>TV</button>
          <button type="button" aria-pressed={camera === "free"} onClick={() => setCamera("free")}>{t("Libre", "Free")}</button>
        </div>
        <label>
          <span className="sr-only">{t("Auto a seguir", "Car to follow")}</span>
          <select value={target} onChange={(event) => setTarget(event.target.value)}>
            {running.map((car, i) => <option key={car.driver.id} value={car.driver.id}>{`P${i + 1} ${car.driver.code}`}</option>)}
          </select>
        </label>
      </div>
    </div>
  );
}

function mount(
  THREE: Three,
  OrbitControls: typeof import("three/examples/jsm/controls/OrbitControls.js").OrbitControls,
  host: HTMLDivElement,
  race: Race,
  cameraMode: () => Camera,
  followId: () => string
) {
  const geo = race.cfg.geo;
  // Karts and Fórmula 4 run smaller cars on narrower tracks: scale the cars, the gaps and the cameras.
  const profile = CAR_PROFILE[geo.kind ?? "f1"];
  const TRACK_WIDTH = profile.width;
  const k = profile.car / CAR_PROFILE.f1.car;
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "low-power" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  host.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const dry = new THREE.Color("#262c33");
  const wetSky = new THREE.Color("#1a1d21");
  scene.background = dry.clone();
  scene.fog = new THREE.Fog(dry.clone(), 250, 1400);

  const cam = new THREE.PerspectiveCamera(55, 1, 0.5, 4000);
  const controls = new OrbitControls(cam, renderer.domElement);
  controls.enableDamping = true;
  controls.maxPolarAngle = Math.PI * 0.48;
  controls.enabled = false;

  scene.add(new THREE.HemisphereLight("#cfd8e3", "#2b3326", 1.6));
  const sun = new THREE.DirectionalLight("#fff4e0", 1.6);
  sun.position.set(-300, 500, 200);
  scene.add(sun);

  const centre = centreOf(geo);
  const world = (i: number) => {
    const n = geo.x.length;
    const k = ((i % n) + n) % n;
    const a = Math.floor(k);
    const b = (a + 1) % n;
    const f = k - a;
    return {
      x: geo.x[a] + (geo.x[b] - geo.x[a]) * f - centre.x,
      z: -(geo.y[a] + (geo.y[b] - geo.y[a]) * f - centre.y)
    };
  };
  const heading = (i: number) => {
    const p = world(i - 1.5);
    const q = world(i + 1.5);
    return Math.atan2(q.z - p.z, q.x - p.x);
  };

  const disposables: { dispose: () => void }[] = [];
  const keep = <T extends { dispose: () => void }>(item: T) => { disposables.push(item); return item; };

  // Ground.
  const span = centre.span * 2 + 800;
  const ground = new THREE.Mesh(keep(new THREE.PlaneGeometry(span, span)), keep(new THREE.MeshLambertMaterial({ color: "#1f2a20" })));
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.05;
  scene.add(ground);

  const track = buildTrack(THREE, geo, world, keep);
  scene.add(track.group);
  const arrivals = rainArrivals(geo, race.cfg.weather, race.cfg.seed, race.lapScale);
  const asphaltBase = track.asphalt.attributes.color.array.slice() as Float32Array;
  const wetColor = new THREE.Color("#2a5f94");
  let paintClock = 1;
  scene.add(buildScenery(THREE, geo, world, centre.span, keep));

  // Cars.
  const shadowMap = shadowTexture(THREE, keep);
  const cars = race.cars.map((car) => {
    const model = buildCar(THREE, car, keep, profile.car, shadowMap);
    scene.add(model);
    return { car, model, lateral: 0, lane: 0 };
  });

  // Distance along the outline, so cars can be kept a car length apart and never drawn inside each other.
  const n = geo.x.length;
  const arc = new Float64Array(n + 1);
  for (let i = 1; i <= n; i++) {
    const a = world(i - 1);
    const b = world(i);
    arc[i] = arc[i - 1] + Math.hypot(b.x - a.x, b.z - a.z);
  }
  const lapLength = arc[n];
  const arcAt = (index: number) => {
    const k = ((index % n) + n) % n;
    const i = Math.floor(k);
    return arc[i] + (arc[i + 1] - arc[i]) * (k - i);
  };
  const indexAt = (distance: number) => {
    const d = ((distance % lapLength) + lapLength) % lapLength;
    let lo = 0;
    let hi = n;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (arc[mid] <= d) lo = mid;
      else hi = mid;
    }
    return lo + (d - arc[lo]) / Math.max(1e-6, arc[lo + 1] - arc[lo]);
  };
  const CAR_GAP = 5.6 * profile.car + 0.8 * k;
  const LANE = 3.4 * k;

  const label = buildLabel(THREE, keep);
  scene.add(label.sprite);

  // Rain.
  const RAIN = 900;
  const rainGeo = keep(new THREE.BufferGeometry());
  const rainPos = new Float32Array(RAIN * 3);
  for (let i = 0; i < RAIN; i++) {
    rainPos[i * 3] = (Math.random() - 0.5) * 120;
    rainPos[i * 3 + 1] = Math.random() * 40;
    rainPos[i * 3 + 2] = (Math.random() - 0.5) * 120;
  }
  rainGeo.setAttribute("position", new THREE.BufferAttribute(rainPos, 3));
  const rain = new THREE.Points(rainGeo, keep(new THREE.PointsMaterial({ color: "#9fb4c8", size: 0.25, transparent: true, opacity: 0.7 })));
  scene.add(rain);

  const resize = () => {
    const w = host.clientWidth || 1;
    const h = host.clientHeight || 1;
    renderer.setSize(w, h, false);
    cam.aspect = w / h;
    cam.updateProjectionMatrix();
  };
  const observer = new ResizeObserver(resize);
  observer.observe(host);
  resize();

  let raf = 0;
  let last = performance.now();
  let lastMode: Camera | null = null;
  const camPos = new THREE.Vector3(0, 400, 400);
  const look = new THREE.Vector3();
  let camHeading = 0;
  const loop = (now: number) => {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    const order = race.order;

    // Where every car goes: running cars in race order, each in a lane free of the cars already placed,
    // or tucked a car length behind if none is.
    const placed: { at: number; lane: number; lateral: number }[] = [];
    const pitted: typeof cars = [];
    const byOrder = [...cars].sort((a, b) => order.indexOf(a.car) - order.indexOf(b.car));
    for (const entry of byOrder) {
      const { car, model } = entry;
      if (car.retired) { model.visible = false; continue; }
      model.visible = true;
      let at: number;
      let side: number;
      if (car.inPit) {
        // Pit lane: alongside the start straight, one behind the other.
        at = 60 + pitted.length * CAR_GAP;
        side = -TRACK_WIDTH * 1.4;
        pitted.push(entry);
      } else if (car.dist < 0) {
        // On the grid, two by two and staggered behind the line.
        at = lapLength - 12 - (car.grid - 1) * CAR_GAP * 0.9;
        side = (car.grid % 2 ? 1 : -1) * LANE * 0.8;
      } else {
        at = arcAt(floatIndexAtFraction(geo, car.dist - Math.floor(car.dist)));
        const gap = (other: { at: number }) => {
          let d = other.at - at;
          if (d > lapLength / 2) d -= lapLength;
          if (d < -lapLength / 2) d += lapLength;
          return d;
        };
        const clash = (lane: number, room = CAR_GAP) => placed.find((other) => Math.abs(gap(other)) < room && (Math.abs(other.lane - lane) < 2.6 * k || Math.abs(other.lateral - lane) < 2.6 * k));
        // Back to the racing line once there is clear room; otherwise keep the lane, then any free one.
        const free = entry.lane !== 0 && !clash(0, CAR_GAP * 1.6) ? 0 : [entry.lane, 0, LANE, -LANE].find((lane) => !clash(lane));
        if (free !== undefined) entry.lane = free;
        else {
          // Boxed in: sit right behind whoever is in our lane.
          let blocker = clash(entry.lane);
          for (let guard = 0; blocker && guard < cars.length; guard++) {
            at = blocker.at - CAR_GAP;
            blocker = clash(entry.lane);
          }
        }
        side = entry.lane;
        placed.push({ at, lane: entry.lane, lateral: entry.lateral });
      }
      entry.lateral += (side - entry.lateral) * Math.min(1, dt * 3);
      const index = indexAt(at);
      const p = world(index);
      const h = heading(index);
      const nx = -Math.sin(h);
      const nz = Math.cos(h);
      model.position.set(p.x + nx * entry.lateral, 0, p.z + nz * entry.lateral);
      model.rotation.y = -h;
      const spin = (car.inPit || car.dist < 0 ? 0 : 1) * dt * 40;
      model.userData.wheels.forEach((wheel: THREE_NS.Object3D) => { wheel.rotation.y += spin; });
    }

    const followed = cars.find((entry) => entry.car.driver.id === followId() && !entry.car.retired) ?? cars.find((entry) => entry.car.player)!;
    const fp = followed.model.position;
    const fh = -followed.model.rotation.y;
    const mode = cameraMode();
    controls.enabled = mode === "free";
    if (mode === "free") {
      if (lastMode !== "free") {
        controls.target.copy(fp);
        cam.position.set(fp.x + 120 * k, 160 * k, fp.z + 120 * k);
      }
      controls.update();
    } else {
      // Position follows the car exactly; only the heading is smoothed, so the camera never loses it.
      let delta = fh - camHeading;
      while (delta > Math.PI) delta -= Math.PI * 2;
      while (delta < -Math.PI) delta += Math.PI * 2;
      camHeading += lastMode === mode ? delta * Math.min(1, dt * (mode === "chase" ? 5 : 1.5)) : delta;
      const fwdX = Math.cos(camHeading);
      const fwdZ = Math.sin(camHeading);
      if (mode === "chase") camPos.set(fp.x - fwdX * 15 * k, 5.5 * k, fp.z - fwdZ * 15 * k);
      else camPos.set(fp.x - (fwdX * 70 - fwdZ * 35) * k, 65 * k, fp.z - (fwdZ * 70 + fwdX * 35) * k);
      cam.position.copy(camPos);
      if (mode === "chase") look.set(fp.x + fwdX * 14 * k, 1.5 * k, fp.z + fwdZ * 14 * k);
      else look.copy(fp);
      cam.lookAt(look);
    }
    lastMode = mode;
    // A car right under the lens would fill the screen: leave it out until it moves away.
    // In the chase view, cars between the lens and the followed car are left out as well.
    const fwdX = Math.cos(camHeading);
    const fwdZ = Math.sin(camHeading);
    for (const entry of cars) {
      if (entry === followed || !entry.model.visible) continue;
      const rel = (entry.model.position.x - fp.x) * fwdX + (entry.model.position.z - fp.z) * fwdZ;
      if (entry.model.position.distanceTo(cam.position) < 7 * k || (mode === "chase" && rel < -5 * k && rel > -22 * k)) entry.model.visible = false;
    }

    label.set(followed.car.driver.code);
    label.sprite.position.set(fp.x, 4.2 * profile.car, fp.z);
    const size = (mode === "chase" ? 2.6 : 9) * k;
    label.sprite.scale.set(size, size * 0.375, 1);

    // Wet asphalt turns blue where the shower has reached; the run-off goes yellow under the safety car.
    paintClock += dt;
    if (arrivals && paintClock > 0.3) {
      paintClock = 0;
      const lapNow = race.firstRunning()?.dist ?? 0;
      const colors = track.asphalt.attributes.color.array as Float32Array;
      for (let i = 0; i < arrivals.length; i++) {
        const w = Math.min(1, pointWet(arrivals[i], race.cfg.weather, lapNow, race.lapScale) * 1.1);
        for (let v = 0; v < 6; v++) {
          const o = (i * 6 + v) * 3;
          colors[o] = asphaltBase[o] + (wetColor.r - asphaltBase[o]) * w;
          colors[o + 1] = asphaltBase[o + 1] + (wetColor.g - asphaltBase[o + 1]) * w;
          colors[o + 2] = asphaltBase[o + 2] + (wetColor.b - asphaltBase[o + 2]) * w;
        }
      }
      track.asphalt.attributes.color.needsUpdate = true;
    }
    const neutral = race.flag === "sc" || race.flag === "vsc";
    track.neutral.visible = neutral;

    // Weather.
    const wet = race.wet;
    const sky = dry.clone().lerp(wetSky, Math.min(1, wet * 1.4));
    (scene.background as THREE_NS.Color).copy(sky);
    scene.fog!.color.copy(sky);
    (scene.fog as THREE_NS.Fog).far = 1400 - wet * 900;
    rain.visible = wet > 0.05;
    if (rain.visible) {
      const arr = rainGeo.attributes.position.array as Float32Array;
      for (let i = 0; i < RAIN; i++) {
        arr[i * 3 + 1] -= dt * 30;
        if (arr[i * 3 + 1] < 0) arr[i * 3 + 1] += 40;
      }
      rainGeo.attributes.position.needsUpdate = true;
      rain.position.set(cam.position.x, 0, cam.position.z);
      (rain.material as THREE_NS.PointsMaterial).opacity = Math.min(0.8, wet + 0.2);
    }

    renderer.render(scene, cam);
    raf = requestAnimationFrame(loop);
  };
  raf = requestAnimationFrame(loop);

  return () => {
    cancelAnimationFrame(raf);
    observer.disconnect();
    controls.dispose();
    disposables.forEach((item) => item.dispose());
    renderer.dispose();
    renderer.domElement.remove();
  };
}

function centreOf(geo: TrackGeometry) {
  const minX = Math.min(...geo.x);
  const maxX = Math.max(...geo.x);
  const minY = Math.min(...geo.y);
  const maxY = Math.max(...geo.y);
  return { x: (minX + maxX) / 2, y: (minY + maxY) / 2, span: Math.max(maxX - minX, maxY - minY) / 2 };
}

type World = (i: number) => { x: number; z: number };
type Keep = <T extends { dispose: () => void }>(item: T) => T;

/** Asphalt ribbon, kerbs on the corners, a low wall each side and the start line. */
function buildTrack(THREE: Three, geo: TrackGeometry, world: World, keep: Keep) {
  const TRACK_WIDTH = CAR_PROFILE[geo.kind ?? "f1"].width;
  const group = new THREE.Group();
  const n = geo.x.length;
  const normals = Array.from({ length: n }, (_, i) => {
    const a = world(i - 1);
    const b = world(i + 1);
    const len = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    return { x: -(b.z - a.z) / len, z: (b.x - a.x) / len };
  });
  const strip = (inner: number, outer: number, y: number, color: (i: number) => [number, number, number] | string, height = 0) => {
    const positions: number[] = [];
    const colors: number[] = [];
    const tmp = new THREE.Color();
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const a = world(i);
      const b = world(j);
      const na = normals[i];
      const nb = normals[j];
      const quad = height
        ? [[a.x + na.x * inner, y, a.z + na.z * inner], [b.x + nb.x * inner, y, b.z + nb.z * inner], [b.x + nb.x * inner, y + height, b.z + nb.z * inner], [a.x + na.x * inner, y + height, a.z + na.z * inner]]
        : [[a.x + na.x * inner, y, a.z + na.z * inner], [b.x + nb.x * inner, y, b.z + nb.z * inner], [b.x + nb.x * outer, y, b.z + nb.z * outer], [a.x + na.x * outer, y, a.z + na.z * outer]];
      const c = color(i);
      if (c === "") continue;
      if (typeof c === "string") tmp.set(c);
      else tmp.setRGB(c[0], c[1], c[2]);
      for (const k of [0, 1, 2, 0, 2, 3]) {
        positions.push(...quad[k]);
        colors.push(tmp.r, tmp.g, tmp.b);
      }
    }
    const g = keep(new THREE.BufferGeometry());
    g.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    g.computeVertexNormals();
    return new THREE.Mesh(g, keep(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })));
  };

  const half = TRACK_WIDTH / 2;
  const verge = strip(-half - 4, half + 4, 0.01, () => "#34383a"); // run-off
  group.add(verge);
  // Under the safety car the run-off is painted yellow.
  const neutral = strip(-half - 4, half + 4, 0.015, () => "#9c7f14");
  neutral.visible = false;
  group.add(neutral);
  const asphalt = strip(-half, half, 0.03, (i) => (i === 0 ? "#e8e8e8" : i % 2 ? "#2e2f33" : "#2b2c30"));
  group.add(asphalt);
  // Kerbs near each corner, alternating red and white.
  const near = new Set<number>();
  for (const corner of geo.corners) for (let d = -7; d <= 7; d++) near.add((corner.index + d + n) % n);
  const kerb = (i: number): string => (near.has(i) ? (i % 2 ? "#c22c26" : "#e6e6e6") : "");
  group.add(strip(half, half + 1.6, 0.05, kerb));
  group.add(strip(-half - 1.6, -half, 0.05, kerb));
  // Barriers.
  group.add(strip(half + 9, half + 9, 0, () => "#5d6269", 1.1));
  group.add(strip(-half - 9, -half - 9, 0, () => "#5d6269", 1.1));
  return { group, asphalt: asphalt.geometry as THREE_NS.BufferGeometry, neutral };
}

/** Trees, grandstands and a pit building, kept clear of the track. */
function buildScenery(THREE: Three, geo: TrackGeometry, world: World, span: number, keep: Keep) {
  const TRACK_WIDTH = CAR_PROFILE[geo.kind ?? "f1"].width;
  const group = new THREE.Group();
  const n = geo.x.length;
  const pts = Array.from({ length: n }, (_, i) => world(i));
  const cell = 40;
  const grid = new Map<string, { x: number; z: number }[]>();
  for (const p of pts) {
    const key = `${Math.floor(p.x / cell)},${Math.floor(p.z / cell)}`;
    (grid.get(key) ?? grid.set(key, []).get(key)!).push(p);
  }
  const clearance = (x: number, z: number) => {
    let best = Infinity;
    const cx = Math.floor(x / cell);
    const cz = Math.floor(z / cell);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
      for (const p of grid.get(`${cx + a},${cz + b}`) ?? []) best = Math.min(best, Math.hypot(p.x - x, p.z - z));
    }
    return best;
  };

  let seed = 1234567;
  const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

  // Trees: low-poly cones, instanced.
  const trunk = keep(new THREE.CylinderGeometry(0.4, 0.5, 3, 5));
  const crown = keep(new THREE.ConeGeometry(3.2, 8, 6));
  const COUNT = 520;
  const trunks = new THREE.InstancedMesh(trunk, keep(new THREE.MeshLambertMaterial({ color: "#4a3a2a", flatShading: true })), COUNT);
  const crowns = new THREE.InstancedMesh(crown, keep(new THREE.MeshLambertMaterial({ color: "#2f4a32", flatShading: true })), COUNT);
  const m = new THREE.Matrix4();
  let placed = 0;
  for (let tries = 0; tries < COUNT * 8 && placed < COUNT; tries++) {
    const x = (random() * 2 - 1) * (span + 250);
    const z = (random() * 2 - 1) * (span + 250);
    const d = clearance(x, z);
    if (d < 24 || (d > 140 && random() < 0.7)) continue;
    const s = 0.7 + random() * 0.8;
    m.makeScale(s, s, s).setPosition(x, 1.5 * s, z);
    trunks.setMatrixAt(placed, m);
    m.makeScale(s, s, s).setPosition(x, 6.5 * s, z);
    crowns.setMatrixAt(placed, m);
    placed++;
  }
  trunks.count = placed;
  crowns.count = placed;
  group.add(trunks, crowns);

  // Grandstands and pit building along the start straight.
  const standMat = keep(new THREE.MeshLambertMaterial({ color: "#7c828a", flatShading: true }));
  const roofMat = keep(new THREE.MeshLambertMaterial({ color: "#3d4248", flatShading: true }));
  const block = keep(new THREE.BoxGeometry(1, 1, 1));
  const place = (i: number, offset: number, len: number, depth: number, height: number, mat: THREE_NS.Material) => {
    const a = world(i - 2);
    const b = world(i + 2);
    const h = Math.atan2(b.z - a.z, b.x - a.x);
    const p = world(i);
    const mesh = new THREE.Mesh(block, mat);
    mesh.scale.set(len, height, depth);
    mesh.position.set(p.x - Math.sin(h) * offset, height / 2, p.z + Math.cos(h) * offset);
    mesh.rotation.y = -h;
    group.add(mesh);
  };
  place(10, -TRACK_WIDTH * 2.6, 90, 12, 7, roofMat); // pit building
  for (const i of [4, 18, Math.floor(n * 0.25), Math.floor(n * 0.55), Math.floor(n * 0.8)]) {
    place(i, TRACK_WIDTH + 14, 46, 10, 6, standMat);
  }
  return group;
}

/**
 * A low-poly car with 2026 proportions (5.4 m long, 3.4 m wheelbase, 1.9 m wide): a lofted tub and nose,
 * undercut sidepods, an engine cover with airbox and fin, two-element front wing, rear and beam wing with
 * endplates, halo, mirrors, suspension arms, wheels with rims and a soft shadow underneath. Nothing
 * overlaps the wheels, so they can turn freely.
 */
function buildCar(THREE: Three, car: Car, keep: Keep, scale: number, shadowMap: THREE_NS.Texture) {
  const group = new THREE.Group();
  const paint = keep(new THREE.MeshPhongMaterial({ color: car.team.color, shininess: 70, specular: "#666666" }));
  const carbon = keep(new THREE.MeshPhongMaterial({ color: "#18191c", shininess: 30, specular: "#2a2a2a" }));
  const rubber = keep(new THREE.MeshLambertMaterial({ color: "#111111" }));
  const rim = keep(new THREE.MeshPhongMaterial({ color: "#3a3d42", shininess: 60 }));
  const visor = keep(new THREE.MeshPhongMaterial({ color: "#0c0c0e", shininess: 90 }));
  const helmet = keep(new THREE.MeshPhongMaterial({ color: car.player ? "#f4f4f4" : "#c9c9c9", shininess: 80 }));
  const add = (geometry: THREE_NS.BufferGeometry, mat: THREE_NS.Material, x = 0, y = 0, z = 0) => {
    const mesh = new THREE.Mesh(keep(geometry), mat);
    mesh.position.set(x, y, z);
    group.add(mesh);
    return mesh;
  };
  const box = (w: number, h: number, d: number, x: number, y: number, z: number, mat: THREE_NS.Material) => add(new THREE.BoxGeometry(w, h, d), mat, x, y, z);

  // Shadow first, just above the kerbs so it never flickers against them.
  const shadow = add(new THREE.PlaneGeometry(6.2, 2.5), keep(new THREE.MeshBasicMaterial({ map: shadowMap, transparent: true, depthWrite: false })), -0.05, 0.03, 0);
  shadow.rotation.x = -Math.PI / 2;
  shadow.renderOrder = -1;

  // Tub, nose and engine cover as one loft: [x, half width, bottom, top].
  add(loft(THREE, [
    [2.62, 0.07, 0.17, 0.25], [2.2, 0.14, 0.17, 0.38], [1.6, 0.21, 0.16, 0.52], [1.0, 0.3, 0.14, 0.62],
    [0.6, 0.36, 0.12, 0.68], [0.05, 0.4, 0.12, 0.7], [-0.35, 0.36, 0.12, 0.97], [-0.75, 0.3, 0.14, 0.9],
    [-1.3, 0.24, 0.16, 0.7], [-1.9, 0.16, 0.2, 0.52], [-2.35, 0.1, 0.22, 0.4]
  ]), paint);
  // Sidepods, undercut at the front and tapering into the coke bottle.
  for (const side of [1, -1]) {
    add(loft(THREE, [
      [0.62, 0.04, 0.26, 0.42], [0.45, 0.22, 0.2, 0.5], [0.05, 0.26, 0.16, 0.52], [-0.55, 0.2, 0.15, 0.46], [-1.25, 0.06, 0.18, 0.34]
    ]), paint, 0, 0, side * 0.44);
    // Bargeboard-style floor edge in carbon, ahead of the rear wheels.
    box(1.95, 0.04, 0.1, -0.1, 0.1, side * 0.74, carbon);
  }
  // Floor, between the wheels.
  box(2.4, 0.05, 1.42, 0, 0.08, 0, carbon);
  box(0.5, 0.05, 0.9, -1.65, 0.1, 0, carbon); // diffuser
  // Cockpit opening, driver and halo.
  box(0.75, 0.02, 0.5, 0.32, 0.705, 0, carbon);
  const head = add(new THREE.SphereGeometry(0.17, 10, 8), helmet, 0.22, 0.82, 0);
  head.scale.set(1.15, 1, 0.95);
  box(0.06, 0.06, 0.2, 0.39, 0.83, 0, visor);
  const halo = add(new THREE.TorusGeometry(0.27, 0.03, 5, 14, Math.PI), carbon, 0.3, 0.9, 0);
  halo.rotation.set(-Math.PI / 2, 0, Math.PI / 2);
  const pillar = box(0.04, 0.24, 0.05, 0.6, 0.79, 0, carbon);
  pillar.rotation.z = -0.35;
  for (const side of [1, -1]) {
    box(0.12, 0.08, 0.16, 0.62, 0.76, side * 0.48, carbon); // mirrors
    box(0.04, 0.12, 0.03, 0.62, 0.69, side * 0.42, carbon);
  }
  // Shark fin on the engine cover.
  box(0.95, 0.16, 0.02, -1.05, 0.88, 0, paint);
  // Front wing: two elements, endplates and the pylons from the nose.
  box(0.32, 0.03, 1.72, 2.5, 0.12, 0, carbon);
  box(0.2, 0.03, 1.66, 2.38, 0.2, 0, paint);
  for (const side of [1, -1]) box(0.5, 0.2, 0.03, 2.45, 0.17, side * 0.86, carbon);
  box(0.1, 0.12, 0.05, 2.45, 0.22, 0.06, carbon);
  box(0.1, 0.12, 0.05, 2.45, 0.22, -0.06, carbon);
  // Rear wing, beam wing, endplates and the central pylon.
  box(0.34, 0.04, 1.0, -2.45, 0.92, 0, carbon);
  box(0.22, 0.04, 1.0, -2.55, 1.02, 0, paint);
  box(0.2, 0.03, 0.9, -2.3, 0.5, 0, carbon);
  for (const side of [1, -1]) box(0.5, 0.46, 0.03, -2.47, 0.84, side * 0.51, carbon);
  box(0.12, 0.5, 0.05, -2.35, 0.66, 0, carbon);
  // Suspension arms from the tub to each upright.
  const arm = (x: number, y: number, inner: number, outer: number, side: number) => {
    const length = outer - inner;
    box(0.05, 0.025, length, x, y, side * (inner + length / 2), carbon);
  };
  // Wheels with rims; front 0.30 m wide, rear 0.38 m.
  const wheels: THREE_NS.Object3D[] = [];
  const tyreGeo = (width: number) => keep(new THREE.CylinderGeometry(0.36, 0.36, width, 16));
  const rimGeo = (width: number) => keep(new THREE.CylinderGeometry(0.22, 0.22, width + 0.012, 12));
  for (const [x, width] of [[1.75, 0.3], [-1.65, 0.38]] as const) {
    for (const side of [1, -1]) {
      const z = side * (0.95 - width / 2);
      const pivot = new THREE.Group();
      pivot.position.set(x, 0.36, z);
      pivot.rotation.x = Math.PI / 2;
      pivot.add(new THREE.Mesh(tyreGeo(width), rubber));
      pivot.add(new THREE.Mesh(rimGeo(width), rim));
      group.add(pivot);
      wheels.push(pivot);
      const inner = x > 0 ? 0.2 : 0.14;
      arm(x + 0.08, 0.46, inner, Math.abs(z) - width / 2, side);
      arm(x - 0.08, 0.3, inner, Math.abs(z) - width / 2, side);
    }
  }
  group.scale.setScalar(scale);
  const outer = new THREE.Group();
  outer.add(group);
  outer.userData.wheels = wheels;
  return outer;
}

/** Closed solid through rounded cross-sections, each [x, half width, bottom, top], centred on z = 0. */
function loft(THREE: Three, sections: [number, number, number, number][]) {
  // Unit octagon-ish profile: flat bottom, rounded shoulders, narrower top.
  const ring: [number, number][] = [[1, 0], [1, 0.55], [0.82, 0.88], [0.45, 1], [-0.45, 1], [-0.82, 0.88], [-1, 0.55], [-1, 0]];
  const m = ring.length;
  const positions: number[] = [];
  const index: number[] = [];
  for (const [x, half, bottom, top] of sections) {
    for (const [u, v] of ring) positions.push(x, bottom + (top - bottom) * v, u * half);
  }
  for (let s = 0; s < sections.length - 1; s++) {
    for (let k = 0; k < m; k++) {
      const a = s * m + k;
      const b = s * m + ((k + 1) % m);
      const c = a + m;
      const d = b + m;
      index.push(a, c, b, b, c, d);
    }
  }
  // End caps.
  const last = (sections.length - 1) * m;
  for (let k = 1; k < m - 1; k++) {
    index.push(0, k, k + 1);
    index.push(last, last + k + 1, last + k);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

/** Soft oval shadow drawn once and shared by every car; the plane it sits on stretches it. */
function shadowTexture(THREE: Three, keep: Keep) {
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext("2d")!;
  const gradient = ctx.createRadialGradient(32, 32, 2, 32, 32, 32);
  gradient.addColorStop(0, "rgba(0,0,0,0.6)");
  gradient.addColorStop(0.55, "rgba(0,0,0,0.4)");
  gradient.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 64, 64);
  return keep(new THREE.CanvasTexture(canvas));
}

function buildLabel(THREE: Three, keep: Keep) {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 48;
  const ctx = canvas.getContext("2d")!;
  const texture = keep(new THREE.CanvasTexture(canvas));
  const sprite = new THREE.Sprite(keep(new THREE.SpriteMaterial({ map: texture, depthTest: false, transparent: true })));
  sprite.center.set(0.5, 0);
  let text = "";
  return {
    sprite,
    set(value: string) {
      if (value === text) return;
      text = value;
      ctx.clearRect(0, 0, 128, 48);
      ctx.fillStyle = "rgba(11,11,11,0.85)";
      ctx.fillRect(14, 4, 100, 38);
      ctx.fillStyle = "#ffffff";
      ctx.font = "700 26px Arial, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(value, 64, 24);
      texture.needsUpdate = true;
    }
  };
}
