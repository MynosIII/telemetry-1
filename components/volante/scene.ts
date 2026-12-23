/**
 * The 3D world for Volante: PitWall's circuit, surroundings and car models, with a camera that rides
 * behind (or on top of) the player's car. three.js is passed in so it can be loaded lazily.
 */
import type * as THREE_NS from "three";
import { CAR_SCALE, HALF, TRACK_WIDTH, type Car, type Drive } from "@/lib/volante/sim";
import { buildCar, buildTrack, shadowTexture } from "@/components/pitwall/Track3D";
import { buildEnvironment, buildGround, buildSky, themeFor } from "@/components/pitwall/scene3d";

type Three = typeof THREE_NS;
export type CameraMode = "chase" | "far" | "tcam";
export type GhostFrame = { x: number; z: number; h: number };

export function mountScene(THREE: Three, host: HTMLElement, drive: Drive, mobile: boolean) {
  const renderer = new THREE.WebGLRenderer({ antialias: !mobile, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, mobile ? 1.5 : 2));
  host.appendChild(renderer.domElement);
  const disposables: { dispose: () => void }[] = [];
  const keep = <T extends { dispose: () => void }>(item: T) => { disposables.push(item); return item; };

  const scene = new THREE.Scene();
  const theme = themeFor(drive.cfg.track.geo);
  scene.fog = new THREE.Fog("#9aa4ae", 260, 1900);
  const cam = new THREE.PerspectiveCamera(62, 1, 0.3, 4000);
  const night = theme.sky === "night";
  scene.add(new THREE.HemisphereLight(night ? "#9fb0d0" : theme.sky === "dusk" ? "#e8c9a8" : "#cfd8e3", "#2b3326", night ? 1.4 : 1.6));
  const sun = new THREE.DirectionalLight(night ? "#dfe7ff" : theme.sky === "dusk" ? "#ffc08a" : "#fff4e0", night ? 1 : 1.6);
  sun.position.set(-300, 500, 200);
  scene.add(sun);

  const n = drive.n;
  const world = (i: number) => {
    const k = ((i % n) + n) % n;
    const a = Math.floor(k);
    const b = (a + 1) % n;
    const f = k - a;
    return { x: drive.px[a] + (drive.px[b] - drive.px[a]) * f, z: drive.pz[a] + (drive.pz[b] - drive.pz[a]) * f };
  };
  const geo = drive.cfg.geo;
  scene.add(buildGround(THREE, keep, theme, drive.centre.span * 2 + 800));
  const sky = buildSky(THREE, keep, theme.sky, drive.centre.span);
  scene.add(sky.group, sky.clouds);
  sky.update(0.15, 0);
  scene.fog.color.copy(sky.horizon);
  scene.add(buildTrack(THREE, geo, world, keep, TRACK_WIDTH).group);
  scene.add(buildEnvironment(THREE, geo, world, drive.centre.span, keep, theme, TRACK_WIDTH));
  scene.add(startGantry(THREE, keep, drive));
  scene.add(brakeBoards(THREE, keep, drive));

  const shadow = shadowTexture(THREE, keep);
  const scale = CAR_SCALE;
  const models = new Map<Car, THREE_NS.Object3D>();
  for (const car of drive.cars) {
    const model = buildCar(THREE, { team: { color: car.color }, player: car.player }, keep, scale, shadow);
    scene.add(model);
    models.set(car, model);
  }
  // Ghost of the best lap, in see-through white.
  const ghost = buildCar(THREE, { team: { color: "#e8e8e8" } }, keep, scale, shadow);
  ghost.traverse((child) => {
    const mesh = child as THREE_NS.Mesh;
    if (!mesh.isMesh) return;
    const mat = (mesh.material as THREE_NS.Material).clone();
    mat.transparent = true;
    mat.opacity = 0.28;
    mat.depthWrite = false;
    mesh.material = keep(mat);
  });
  ghost.visible = false;
  scene.add(ghost);

  // Sparks and smoke for crashes, drawn as soft round dots.
  const dotCanvas = document.createElement("canvas");
  dotCanvas.width = dotCanvas.height = 32;
  const dctx = dotCanvas.getContext("2d")!;
  const grad = dctx.createRadialGradient(16, 16, 0, 16, 16, 16);
  grad.addColorStop(0, "rgba(255,255,255,1)");
  grad.addColorStop(0.5, "rgba(255,255,255,0.55)");
  grad.addColorStop(1, "rgba(255,255,255,0)");
  dctx.fillStyle = grad;
  dctx.fillRect(0, 0, 32, 32);
  const dot = keep(new THREE.CanvasTexture(dotCanvas));
  const SPARKS = 120;
  const sparkGeo = keep(new THREE.BufferGeometry());
  const sparkPos = new Float32Array(SPARKS * 3);
  const sparkVel = new Float32Array(SPARKS * 3);
  const sparkLife = new Float32Array(SPARKS);
  sparkGeo.setAttribute("position", new THREE.BufferAttribute(sparkPos, 3));
  const sparks = new THREE.Points(sparkGeo, keep(new THREE.PointsMaterial({ color: "#ffc35a", size: 0.45, map: dot, transparent: true, opacity: 0.95, depthWrite: false, blending: THREE.AdditiveBlending })));
  sparks.frustumCulled = false;
  scene.add(sparks);
  const SMOKE = 40;
  const smokeGeo = keep(new THREE.BufferGeometry());
  const smokePos = new Float32Array(SMOKE * 3);
  const smokeLife = new Float32Array(SMOKE);
  smokeGeo.setAttribute("position", new THREE.BufferAttribute(smokePos, 3));
  const smoke = new THREE.Points(smokeGeo, keep(new THREE.PointsMaterial({ color: "#bdbdbd", size: 4, map: dot, transparent: true, opacity: 0.3, depthWrite: false })));
  smoke.frustumCulled = false;
  scene.add(smoke);
  let sparkNext = 0;
  let smokeNext = 0;
  const burst = (x: number, z: number, power: number) => {
    const count = Math.round(20 + power * 60);
    for (let k = 0; k < count; k++) {
      const i = sparkNext++ % SPARKS;
      sparkPos[i * 3] = x; sparkPos[i * 3 + 1] = 0.5; sparkPos[i * 3 + 2] = z;
      const a = Math.random() * Math.PI * 2;
      const s = 4 + Math.random() * 10 * (0.5 + power);
      sparkVel[i * 3] = Math.cos(a) * s; sparkVel[i * 3 + 1] = 2 + Math.random() * 6; sparkVel[i * 3 + 2] = Math.sin(a) * s;
      sparkLife[i] = 0.4 + Math.random() * 0.6;
    }
    for (let k = 0; k < 6 + power * 8; k++) puff(x + (Math.random() - 0.5) * 3, z + (Math.random() - 0.5) * 3);
  };
  const puff = (x: number, z: number) => {
    const i = smokeNext++ % SMOKE;
    smokePos[i * 3] = x; smokePos[i * 3 + 1] = 0.6; smokePos[i * 3 + 2] = z;
    smokeLife[i] = 1.6;
  };

  const resize = () => {
    const w = host.clientWidth || 1;
    const h = host.clientHeight || 1;
    renderer.setSize(w, h, false);
    cam.aspect = w / h;
    // Narrow portrait screens get a wider lens so the road ahead still shows.
    cam.fov = w / h < 0.8 ? 78 : 62;
    cam.updateProjectionMatrix();
  };
  const observer = new ResizeObserver(resize);
  observer.observe(host);
  resize();

  let camHeading = drive.player.heading;
  let shake = 0;
  let smokeClock = 0;
  const pos = new THREE.Vector3();
  const look = new THREE.Vector3();

  return {
    impact(power: number) {
      const p = drive.player;
      burst(p.x, p.z, power);
      shake = Math.max(shake, 0.4 + power * 0.8);
    },
    nudge(power: number) {
      shake = Math.max(shake, power * 0.35);
      if (power > 0.3) burst(drive.player.x, drive.player.z, power * 0.25);
    },
    render(dt: number, chosen: CameraMode, ghostFrame: GhostFrame | null) {
      // A spinning car would spin the onboard view: ride behind it until it is back on track.
      const mode: CameraMode = chosen === "tcam" && drive.player.crash ? "chase" : chosen;
      for (const [car, model] of models) {
        model.position.set(car.x, 0, car.z);
        // A sliding car turns a little past the way it is going.
        model.rotation.y = -car.heading - (car.player ? car.steer * car.slide * 0.22 : 0);
        model.rotation.z = car.crash ? Math.sin(Math.min(1, car.crash.t / 0.6) * Math.PI) * 0.25 : 0;
        const spin = (car.speed / 0.36) * dt;
        model.userData.wheels.forEach((wheel: THREE_NS.Object3D) => { wheel.rotation.y += spin; });
        // Off-track and sliding cars kick up dust.
        if (car.player && (car.surface === "grass" || car.crash) && car.speed > 8) {
          smokeClock += dt;
          if (smokeClock > 0.06) { smokeClock = 0; puff(car.x, car.z); }
        }
        if (!car.player) {
          // Cars right under the lens would fill the screen.
          model.visible = model.position.distanceTo(cam.position) > 2.2;
        }
      }
      const pm = models.get(drive.player)!;
      // Flash the player's car while it can't be touched after a restart.
      pm.visible = drive.player.ghost > 0 ? Math.floor(drive.player.ghost * 8) % 2 === 0 : true;
      if (ghostFrame) {
        ghost.visible = true;
        ghost.position.set(ghostFrame.x, 0, ghostFrame.z);
        ghost.rotation.y = -ghostFrame.h;
      } else ghost.visible = false;

      for (let i = 0; i < SPARKS; i++) {
        if (sparkLife[i] <= 0) { sparkPos[i * 3 + 1] = -50; continue; }
        sparkLife[i] -= dt;
        sparkVel[i * 3 + 1] -= 18 * dt;
        sparkPos[i * 3] += sparkVel[i * 3] * dt;
        sparkPos[i * 3 + 1] = Math.max(0.05, sparkPos[i * 3 + 1] + sparkVel[i * 3 + 1] * dt);
        sparkPos[i * 3 + 2] += sparkVel[i * 3 + 2] * dt;
      }
      sparkGeo.attributes.position.needsUpdate = true;
      for (let i = 0; i < SMOKE; i++) {
        if (smokeLife[i] <= 0) { smokePos[i * 3 + 1] = -50; continue; }
        smokeLife[i] -= dt;
        smokePos[i * 3 + 1] += dt * 1.4;
      }
      smokeGeo.attributes.position.needsUpdate = true;

      const p = drive.player;
      // The camera follows where the car is going, smoothed, so a spin doesn't spin the view.
      const target = p.crash ? camHeading : p.heading;
      let delta = target - camHeading;
      while (delta > Math.PI) delta -= Math.PI * 2;
      while (delta < -Math.PI) delta += Math.PI * 2;
      camHeading += delta * Math.min(1, dt * (mode === "tcam" ? 14 : 6));
      const fx = Math.cos(camHeading);
      const fz = Math.sin(camHeading);
      shake = Math.max(0, shake - dt * 1.6);
      const sx = (Math.random() - 0.5) * shake;
      const sy = (Math.random() - 0.5) * shake * 0.6;
      const kerbBuzz = p.surface === "kerb" && p.speed > 15 ? (Math.random() - 0.5) * 0.05 : 0;
      if (mode === "tcam") {
        pos.set(p.x + fx * 0.55, 1.22 + kerbBuzz, p.z + fz * 0.55);
        look.set(p.x + fx * 30, 0.8, p.z + fz * 30);
      } else {
        const back = mode === "far" ? 11 : 7.2;
        const up = mode === "far" ? 4.2 : 2.5;
        // Pull back slightly with speed for a sense of pace.
        const pull = back + p.speed * 0.015;
        pos.set(p.x - fx * pull + sx, up + sy + kerbBuzz, p.z - fz * pull + sx);
        look.set(p.x + fx * 14, 1.0, p.z + fz * 14);
      }
      cam.position.copy(pos);
      cam.lookAt(look);
      sky.group.position.set(cam.position.x, 0, cam.position.z);
      renderer.render(scene, cam);
    },
    dispose() {
      observer.disconnect();
      disposables.forEach((item) => item.dispose());
      renderer.dispose();
      renderer.domElement.remove();
    }
  };
}

/** A gantry over the start line with the five red lights, lit from the race state. */
function startGantry(THREE: Three, keep: <T extends { dispose: () => void }>(item: T) => T, drive: Drive) {
  const group = new THREE.Group();
  const p = drive.at(0);
  const width = TRACK_WIDTH + 6;
  const steel = keep(new THREE.MeshLambertMaterial({ color: "#2a2c30" }));
  const beam = new THREE.Mesh(keep(new THREE.BoxGeometry(0.6, 0.9, width)), steel);
  beam.position.y = 6.2;
  group.add(beam);
  for (const side of [1, -1]) {
    const post = new THREE.Mesh(keep(new THREE.BoxGeometry(0.4, 6.4, 0.4)), steel);
    post.position.set(0, 3.2, (side * width) / 2);
    group.add(post);
  }
  group.position.set(p.x, 0, p.z);
  group.rotation.y = -Math.atan2(p.tz, p.tx);
  return group;
}

/**
 * Braking reference boards on both sides before every big stop: 150, 100 and 50 metres to the braking
 * point, then a red board where a car at full speed has to brake.
 */
function brakeBoards(THREE: Three, keep: <T extends { dispose: () => void }>(item: T) => T, drive: Drive) {
  const group = new THREE.Group();
  const texture = (label: string, red: boolean) => {
    const canvas = document.createElement("canvas");
    canvas.width = 256;
    canvas.height = 160;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = red ? "#d40a00" : "#f4f4f4";
    ctx.fillRect(0, 0, 256, 160);
    ctx.strokeStyle = red ? "#ffffff" : "#111111";
    ctx.lineWidth = 10;
    ctx.strokeRect(5, 5, 246, 150);
    ctx.fillStyle = red ? "#ffffff" : "#111111";
    ctx.font = `800 ${red ? 70 : 104}px Arial, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(label, 128, 86);
    const map = keep(new THREE.CanvasTexture(canvas));
    map.colorSpace = THREE.SRGBColorSpace;
    return keep(new THREE.MeshBasicMaterial({ map, side: THREE.DoubleSide }));
  };
  const lang = typeof document !== "undefined" && document.documentElement.lang === "en" ? "en" : "es";
  const boards: [number, THREE_NS.Material][] = [
    [150, texture("150", false)], [100, texture("100", false)], [50, texture("50", false)], [0, texture(lang === "en" ? "BRAKE" : "FRENÁ", true)]
  ];
  const plate = keep(new THREE.PlaneGeometry(3.4, 2.1));
  const postGeo = keep(new THREE.BoxGeometry(0.14, 1.6, 0.14));
  const postMat = keep(new THREE.MeshLambertMaterial({ color: "#3a3d42" }));
  const zones = drive.brakeZones();
  let previous = -Infinity;
  zones.forEach((zone, k) => {
    const before = k ? zones[k - 1].at : zones.length ? zones[zones.length - 1].at - drive.length : -Infinity;
    for (const [metres, mat] of boards) {
      const at = zone.at - metres;
      // Never in the middle of the previous braking zone.
      if (at < Math.max(before, previous) + 60) continue;
      const p = drive.at(at);
      for (const side of [1, -1]) {
        const lateral = side * (HALF + 3.2);
        const x = p.x - p.tz * lateral;
        const z = p.z + p.tx * lateral;
        const board = new THREE.Mesh(plate, mat);
        board.position.set(x, 2.6, z);
        board.rotation.y = Math.atan2(-p.tx, -p.tz);
        group.add(board);
        const post = new THREE.Mesh(postGeo, postMat);
        post.position.set(x, 0.8, z);
        group.add(post);
      }
    }
    previous = zone.at;
  });
  return group;
}
