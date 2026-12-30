/* The 3D scene of the trial home page: the Kosmic station (drawn here in code), the car (models/*.glb) and the cable.
   page.js moves it with the scroll: scene.set({...}) takes one frame's state, scene.render() draws it.
   Car: "Tesla Roadster 2020" by metarex.4d, CC BY 4.0, https://sketchfab.com/3d-models/tesla-roadster-2020-1fbf29e297bd4a17ac39a00a378441d8
   Changed: badges removed, simplified, repainted, a charging socket added. The credit in the page's footer must stay. */
import * as THREE from "three";
import { GLTFLoader } from "./vendor/GLTFLoader.js";
import { MeshoptDecoder } from "./vendor/meshopt_decoder.module.js";
import { RoundedBoxGeometry } from "./vendor/RoundedBoxGeometry.js";

export const PAINT = {
  graphite: { color: 0x4b5058, metalness: .7, roughness: .36 },
  white: { color: 0xf1f2f4, metalness: .12, roughness: .3 },
  blue: { color: 0x4f70bd, metalness: .6, roughness: .32 },
  green: { color: 0x1f4a3a, metalness: .6, roughness: .32 },
  sand: { color: 0xb9a88c, metalness: .6, roughness: .34 }
};
const THEME = {
  dark: { accent: 0x8aa6e0, exposure: 1.05, env: .9, key: 1.1, shadow: .5, contact: .95, trim: 0x3a3d44, body: 0x141518 },
  light: { accent: 0x5b7fd6, exposure: 1.02, env: .78, key: 1.5, shadow: .16, contact: .42, trim: 0x55585f, body: 0x17181b }
};
const STATION = { pos: [1.55, 0, -3.15], turn: 1.18 };
const clamp = (x) => Math.min(1, Math.max(0, x));
const seg = (t, a, b) => { const x = clamp((t - a) / (b - a)); return x * x * (3 - 2 * x); };
const V = (x, y, z) => new THREE.Vector3(x, y, z);

// Studio light: long soft boxes, so the paint gets clean highlights. The light theme is a white room with dark edges.
function studio(renderer, light) {
  const s = new THREE.Scene();
  s.background = new THREE.Color(light ? 0xb9bcc4 : 0x07070a);
  const box = (w, h, x, y, z, k, c = 0xffffff) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: THREE.DoubleSide }));
    m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m);
  };
  if (light) {
    box(13, 5, 0, 7, 0, 4.2); box(9, 1.1, -7, 3.2, 1, 3); box(9, 1.1, 7, 3.4, -1, 3); box(6, 1.6, 0, 3, 9, 2.2); box(6, 1, 0, 2, -9, 2.6);
    box(20, 1.5, 9, .2, 0, .12, 0x20232b); box(20, 1.5, -9, .2, 0, .12, 0x20232b); box(12, 1.4, 0, .2, 11, .14, 0x20232b);
  } else {
    box(12, 2.2, 0, 7, 0, 7); box(9, 1, -7, 3.2, 1, 4, 0xe8eeff); box(9, 1, 7, 3.4, -1, 3.4, 0xfff4e6); box(5, 1.4, 0, 3, 9, 2.4); box(6, .5, 0, 1.2, -9, 5, 0xbfd0ff);
    box(16, 5, -9, 1.5, 0, .45, 0x9fb0d8); box(16, 5, 9, 1.5, 0, .5); box(9, 4, 0, 1.5, 11, .4);
  }
  const p = new THREE.PMREMGenerator(renderer), t = p.fromScene(s, .03).texture;
  p.dispose();
  return t;
}
function canvasTexture(w, h, draw) {
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  const x = c.getContext("2d", { willReadFrequently: true });       // kept in ordinary memory: from the graphics card it would have to be read back every time
  t.paint = (...a) => { x.clearRect(0, 0, w, h); draw(x, ...a); t.needsUpdate = true; };
  return t;
}
const FONT = 'Manrope, Inter, system-ui, sans-serif';
function drawScreen(x, s) {
  x.fillStyle = "#0c0d11"; x.fillRect(0, 0, 512, 768); x.textAlign = "center"; x.fillStyle = "#f2eee7";
  const line = (text, y, size, weight, color) => { x.fillStyle = color || "#f2eee7"; do { x.font = weight + " " + size + "px " + FONT; size -= 2; } while (x.measureText(text).width > 440); x.fillText(text, 256, y); };
  if (!s.on) {
    x.save(); x.translate(256, 250); x.scale(8.4, 8.4); x.translate(-11.5, -12); x.fillStyle = s.awake ? "#8aa6e0" : "#f2eee7"; x.fill(new Path2D("M13 2 4 14h7l-1 8 9-12h-7l1-8z")); x.restore();
    line(s.awake ? s.hello : s.free, 480, 60, 700); line(s.spec, 540, 34, 500, "#9aa0b0");
  } else {
    x.lineWidth = 22; x.lineCap = "round"; x.strokeStyle = "#23262f"; x.beginPath(); x.arc(256, 300, 160, 0, 7); x.stroke();
    x.strokeStyle = "#8aa6e0"; x.beginPath(); x.arc(256, 300, 160, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * s.pct / 100); x.stroke();
    line(s.pct + "%", 336, 104, 800); line(s.charging, 570, 46, 600); line(s.kwh, 630, 34, 500, "#9aa0b0");
  }
}
// The clear lacquer over a colour looks a little richer and costs a lot on a weak card, so there it is left out.
const lacquer = (weak, o) => { if (!weak) return new THREE.MeshPhysicalMaterial(o); const { clearcoat, clearcoatRoughness, ...rest } = o; return new THREE.MeshStandardMaterial(rest); };
function buildStation(accent, trim, weak) {
  const g = new THREE.Group();
  const body = lacquer(weak, { color: 0x141518, metalness: .35, roughness: .46, clearcoat: .5, clearcoatRoughness: .3 });
  const glass = lacquer(weak, { color: 0x050507, roughness: .1, metalness: .1, clearcoat: 1 });
  const add = (geo, mat, x, y, z, shadow = true) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = shadow; g.add(m); return m; };
  add(new RoundedBoxGeometry(.86, .08, .56, 4, .03), trim, 0, .04, 0);
  add(new RoundedBoxGeometry(.66, 1.96, .36, 8, .09), body, 0, 1.06, 0);
  add(new RoundedBoxGeometry(.54, 1.72, .03, 6, .014), glass, 0, 1.13, .176, false);
  const tex = canvasTexture(384, 576, (x, s) => { x.save(); x.scale(.75, .75); drawScreen(x, s); x.restore(); }); tex.generateMipmaps = false; tex.minFilter = THREE.LinearFilter;
  const screen = add(new THREE.PlaneGeometry(.4, .6), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }), 0, 1.52, .1925, false);
  add(new RoundedBoxGeometry(.4, .012, .01, 3, .004), accent, 0, 1.12, .193, false);
  const logo = canvasTexture(512, 128, (x) => { x.fillStyle = "#e9e9ec"; x.font = "800 92px " + FONT; x.textAlign = "center"; x.fillText("kosmic", 256, 92); });
  logo.paint();
  add(new THREE.PlaneGeometry(.3, .075), new THREE.MeshBasicMaterial({ map: logo, transparent: true }), 0, .52, .1925, false);
  add(new RoundedBoxGeometry(.05, .3, .2, 4, .02), trim, -.345, 1.02, .02);                       // holds the plug on the side
  add(new THREE.CylinderGeometry(.035, .04, .06, 24).rotateZ(Math.PI / 2), trim, -.345, .55, .02);  // the cable comes out here
  Object.assign(g.userData, { tex, screen, holder: V(-.42, 1.08, .04), outlet: V(-.36, .55, .02) });
  return g;
}
// The plug: +Z is the direction it goes into the car. Seven pins, like GB/T.
function buildPlug(accent, weak) {
  const g = new THREE.Group(), m = lacquer(weak, { color: 0x17181b, roughness: .42, metalness: .2, clearcoat: .4 });
  const pin = new THREE.MeshStandardMaterial({ color: 0xc9ccd4, metalness: .9, roughness: .3 });
  const add = (geo, mat, x, y, z, rx = 0) => { const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); o.rotation.x = rx; o.castShadow = true; g.add(o); };
  add(new THREE.CylinderGeometry(.036, .038, .07, 40), m, 0, 0, -.035, Math.PI / 2);
  add(new THREE.CylinderGeometry(.046, .042, .05, 40), m, 0, 0, -.09, Math.PI / 2);
  add(new THREE.TorusGeometry(.0445, .0035, 12, 48), accent, 0, 0, -.068);
  add(new THREE.CapsuleGeometry(.024, .12, 8, 24), m, 0, -.045, -.165, .95);
  for (const [x, y, r] of [[-.015, .006, .0055], [.015, .006, .0055], [0, -.014, .0045], [-.018, -.014, .003], [.018, -.014, .003], [-.008, .021, .003], [.008, .021, .003]]) add(new THREE.CylinderGeometry(r, r, .012, 14), pin, x, y, .002, Math.PI / 2);
  g.userData.tail = V(0, -.09, -.232);
  return g;
}

// Built-in graphics cards (most laptops draw the browser with one, even next to a big card) get a lighter picture.
export function weakCard() {
  const g = document.createElement("canvas").getContext("webgl"); if (!g) return true; const e = g.getExtension("WEBGL_debug_renderer_info"), n = e ? g.getParameter(e.UNMASKED_RENDERER_WEBGL) : ""; const x = g.getExtension("WEBGL_lose_context"); if (x) x.loseContext();
  return /Intel|UHD|Iris|Radeon\(TM\) (Graphics|Vega|[4-8]\d0M)|Vega \d|SwiftShader|Basic Render|llvmpipe|Mali|Adreno \(TM\) [3-6]\d\d|PowerVR/i.test(n) && !/Radeon RX|Arc\(TM\) [AB]\d/i.test(n);
}
export async function createScene(canvas, { model, phone = false, weak = false, onProgress }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true; renderer.shadowMap.autoUpdate = false;   // shadows are redrawn only when something moves
  renderer.shadowMap.type = weak ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(32, 1, .05, 60);
  const accent = new THREE.MeshBasicMaterial({ toneMapped: false }), trim = new THREE.MeshStandardMaterial({ metalness: .9, roughness: .32 });

  const key = new THREE.DirectionalLight(0xffffff, 1);
  key.position.set(3.5, 7, 2.4); key.target.position.set(.4, 0, -1.4); key.castShadow = true;
  key.shadow.mapSize.setScalar(phone || weak ? 1024 : 2048);
  Object.assign(key.shadow.camera, { left: -4.5, right: 4.5, top: 4.5, bottom: -4.5 });
  key.shadow.radius = 7; key.shadow.bias = -.0004; key.shadow.normalBias = .02;
  scene.add(key, key.target);

  // The floor has no edge: only the shadows are drawn, on the page's own background.
  const flat = (w, h, mat, y) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h).rotateX(-Math.PI / 2), mat); m.position.y = y; return m; };
  const shade = new THREE.ShadowMaterial({ opacity: .4 }), floor = flat(5.2, 9.5, shade, .002); floor.position.set(.2, .002, -1.7); floor.receiveShadow = true;      // only as large as the shadows
  scene.add(floor);
  const blob = canvasTexture(256, 512, (x) => { x.filter = "blur(20px)"; x.fillStyle = "#000"; x.beginPath(); x.roundRect(68, 92, 120, 328, 40); x.fill(); x.fill(); }); blob.paint();
  const contact = new THREE.MeshBasicMaterial({ map: blob, transparent: true, depthWrite: false });

  const station = buildStation(accent, trim, weak), plug = buildPlug(accent, weak);
  station.add(flat(1.9, 1.05, contact, .004));
  station.position.set(...STATION.pos);
  const cable = new THREE.Mesh(new THREE.BufferGeometry(), lacquer(weak, { color: 0x101114, roughness: .5, clearcoat: .3 })); cable.castShadow = true;
  scene.add(station, plug, cable);

  /* ---------- The car ---------- */
  const car = new THREE.Group(); car.visible = false; scene.add(car);
  const paint = weak ? new THREE.MeshStandardMaterial() : new THREE.MeshPhysicalMaterial({ clearcoat: 1, clearcoatRoughness: .04 });
  const wheels = [], lamps = [], tails = [], mats = new Set();
  let port = null, portGlow = null, battery = null, ready = false;
  const goal = { color: new THREE.Color(), metalness: 0, roughness: 0 };
  async function loadCar() {
    const loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder);
    const gltf = await loader.loadAsync(model, (e) => onProgress && e.total && onProgress(e.loaded / e.total)), inner = gltf.scene;
    const dark = new THREE.MeshStandardMaterial({ color: 0x050608, roughness: .05, transparent: true, opacity: .86 });
    const clear = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .02, transparent: true, opacity: .18, depthWrite: false });
    const seats = new THREE.MeshStandardMaterial({ color: 0x24262b, roughness: .8 }), caliper = new THREE.MeshStandardMaterial({ color: 0x8aa6e0, metalness: .4, roughness: .35 }), painted = [];
    inner.traverse((o) => {
      if (/^TRDEFWheel(Ft|Bk)[LR]$/.test(o.name.replace(/[^a-z]/gi, ""))) { o.userData.q = o.quaternion.clone(); wheels.push(o); }
      if (!o.isMesh) return;
      const n = o.material.name; o.castShadow = true;
      if (n === "car_main_paint") { o.material = paint; painted.push(o); }
      else if (n === "calipers") o.material = caliper;
      else if (/^Glass_(mid|Tint)/.test(n)) { o.material = dark; o.castShadow = false; }
      else if (n === "Glass_Clear") { o.material = clear; o.castShadow = false; }
      else if (n === "seats") o.material = seats;
      else if (/^headlights/.test(n)) lamps.push(o.material);
      else if (/rear_lights|ior_1/.test(n)) tails.push(o.material);
      else if (/^indicator/.test(n)) o.material.emissiveIntensity = 0;
      mats.add(o.material);
    });
    mats.forEach((m) => { m.userData.base = { transparent: m.transparent, opacity: m.opacity, depthWrite: m.depthWrite }; });
    car.position.set(0, 0, 0);                                                                       // set() may have parked it far away already
    const box = new THREE.Box3().setFromObject(inner), c = box.getCenter(V(0, 0, 0)), size = box.getSize(V(0, 0, 0));
    inner.position.sub(V(c.x, box.min.y, c.z));
    car.add(inner, flat(size.x * 2.05, size.z * 1.56, contact, .004)); car.updateMatrixWorld(true);

    // The charging socket: where a ray from the side meets the rear fender.
    const hit = new THREE.Raycaster(V(3, .63, -1.86), V(-1, 0, 0)).intersectObjects(painted, false)[0];
    if (hit) {
      const n = hit.face.normal.clone().transformDirection(hit.object.matrixWorld); if (n.x < 0) n.negate();
      port = new THREE.Group(); port.position.copy(hit.point); port.quaternion.setFromUnitVectors(V(0, 0, 1), n);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(.052, .006, 16, 56), trim), hole = new THREE.Mesh(new THREE.CircleGeometry(.05, 48), new THREE.MeshStandardMaterial({ color: 0x050506, roughness: .7 }));
      portGlow = new THREE.Mesh(new THREE.TorusGeometry(.0465, .0028, 12, 56), accent);
      rim.position.z = .002; hole.position.z = .003; portGlow.position.z = .005; port.add(rim, hole, portGlow); car.add(port);
    }
    // The battery under the floor, seen while charging: 24 cells that fill from the back.
    battery = new THREE.Group(); battery.position.set(0, .2, .02);
    const cell = new RoundedBoxGeometry(.66, .085, .19, 3, .02), full = new THREE.MeshBasicMaterial({ transparent: true, toneMapped: false }), empty = new THREE.MeshBasicMaterial({ transparent: true, toneMapped: false });
    battery.userData = { full, empty, cells: [] };
    for (let r = 0; r < 12; r++) for (const x of [-.35, .35]) { const m = new THREE.Mesh(cell, empty); m.position.set(x, 0, -1.2 + r * .215); m.renderOrder = 2; battery.add(m); battery.userData.cells.push(m); }
    battery.visible = false; car.add(battery);
    theme(current); await warm(); ready = true; moved = "";
  }

  // Everything the graphics card has to prepare (the solid car, the see-through car, the textures) is prepared here,
  // one pixel at a time and before the car is shown. Otherwise the page freezes for a second in the middle of the scroll.
  async function warm() {
    const all = []; scene.traverse((o) => { if (o.isMesh && o.frustumCulled) { o.frustumCulled = false; all.push(o); } });
    car.visible = true;
    for (const x of [0, 1]) { see(x); await renderer.compileAsync(scene, camera).catch(() => {}); renderer.shadowMap.needsUpdate = true; renderer.setScissorTest(true); renderer.setScissor(0, 0, 1, 1); renderer.render(scene, camera); renderer.setScissorTest(false); await new Promise((r) => setTimeout(r, 30)); }
    see(0); car.visible = false; all.forEach((o) => { o.frustumCulled = true; });
  }
  // 0: a normal car, 1: the body is glass and the battery inside is visible.
  let seen = -1;
  function see(x) {
    if (!battery || x === seen) return; const on = x > .01, was = seen > .01; seen = x; battery.visible = on;
    mats.forEach((m) => { const b = m.userData.base; if (on !== was) { m.transparent = b.transparent || on; m.depthWrite = on ? false : b.depthWrite; m.needsUpdate = true; } m.opacity = b.opacity * (1 - (m === paint ? .84 : .8) * x); });
    battery.userData.full.opacity = .95 * x; battery.userData.empty.opacity = .5 * x;
  }

  // How long one frame takes on this very graphics card, in ms, for a given sharpness. Asked while only the name is on screen.
  function cost(w, h, ratio, frames = 5) {
    const gl = renderer.getContext(), px = new Uint8Array(4), one = () => { renderer.render(scene, camera); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); };
    resize(w, h, ratio); one(); one(); const a = performance.now(); for (let i = 0; i < frames; i++) one(); return (performance.now() - a) / frames;
  }

  /* ---------- Theme and paint ---------- */
  const envs = {}; let current = "dark";
  function theme(name) {
    current = name; const T = THEME[name];
    scene.environment = envs[name] || (envs[name] = studio(renderer, name === "light")); scene.environmentIntensity = T.env;
    renderer.toneMappingExposure = T.exposure; key.intensity = T.key; shade.opacity = T.shadow; contact.opacity = T.contact; accent.color.setHex(T.accent); trim.color.setHex(T.trim);
    if (battery) { battery.userData.full.color.setHex(T.accent); battery.userData.empty.color.setHex(name === "light" ? 0x9aa0ac : 0x3a3d46); }
  }
  function setPaint(name, now) { const p = PAINT[name]; goal.color.setHex(p.color); goal.metalness = p.metalness; goal.roughness = weak ? p.roughness * .72 : p.roughness; if (now) paintStep(1); }
  function paintStep(k) { paint.color.lerp(goal.color, k); paint.metalness += (goal.metalness - paint.metalness) * k; paint.roughness += (goal.roughness - paint.roughness) * k; return Math.abs(goal.color.r - paint.color.r) + Math.abs(goal.color.g - paint.color.g) + Math.abs(goal.color.b - paint.color.b) > .004; }

  /* ---------- One frame ----------
     t: 0 empty station, .4 the car has stopped, .66 the plug is at the socket, .75 plugged in, 1 charged to 80 %. */
  let shown = "", labels = null, moved = "", cells = -1;
  const q1 = new THREE.Quaternion(), X = V(1, 0, 0), Y = V(0, 1, 0);
  function set(s) {
    const { t, xray = 0, yaw = 0, wiggle = 0, awake = false, rise = 1 } = s, u = station.userData, pct = Math.round(30 + 50 * clamp((t - .75) / .25)), on = t >= .75;
    if (labels) { const id = [on, on ? pct : awake, labels.free].join(); if (id !== shown) { shown = id; u.tex.paint({ ...labels, on, awake, pct, kwh: labels.kwh(((pct - 30) * .75).toFixed(1)) }); } }
    see(xray);
    if (battery) { const n = Math.ceil(pct / 100 * battery.userData.cells.length); if (n !== cells) { cells = n; battery.userData.cells.forEach((c, i) => { c.material = i < n ? battery.userData.full : battery.userData.empty; }); } }
    // While only the camera moves, the car, the cable and the shadows stay as they are.
    const pose = [Math.min(t, .76).toFixed(4), yaw.toFixed(4), wiggle.toFixed(3), rise.toFixed(4), ready].join(); if (pose === moved) return pct; moved = pose; renderer.shadowMap.needsUpdate = true;
    station.rotation.y = STATION.turn + yaw; station.position.y = (rise - 1) * 2.3; station.updateMatrixWorld(true);
    const a = 1 - Math.pow(1 - clamp(t / .4), 3);
    car.visible = ready && t > .004; car.position.set(0, 0, -9 * (1 - a));
    wheels.forEach((w) => w.quaternion.copy(w.userData.q).multiply(q1.setFromAxisAngle(X, -9 * (1 - a) / .33)));
    car.updateMatrixWorld(true);

    const home = u.holder.clone().applyMatrix4(station.matrixWorld), homeQ = station.quaternion.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2 * .72 + wiggle * .22, 0, wiggle * .1)));
    plug.position.copy(home); plug.quaternion.copy(homeQ);
    if (port && t > .43) {
      const p = port.getWorldPosition(V(0, 0, 0)), q = port.getWorldQuaternion(new THREE.Quaternion()), n = V(0, 0, 1).applyQuaternion(q), near = p.clone().addScaledVector(n, .34), k = seg(t, .44, .66), k2 = seg(t, .66, .75);
      plug.position.lerpVectors(home, near, k); plug.position.y += Math.sin(k * Math.PI) * .12;
      if (k2 > 0) plug.position.lerpVectors(near, p.addScaledVector(n, .012), k2);
      plug.quaternion.slerpQuaternions(homeQ, q.multiply(q1.setFromAxisAngle(Y, Math.PI)), k);
    }
    if (portGlow) portGlow.visible = t > .4;
    plug.updateMatrixWorld(true);
    const e = plug.userData.tail.clone().applyMatrix4(plug.matrixWorld), o = u.outlet.clone().applyMatrix4(station.matrixWorld), back = V(0, -.5, -.85).transformDirection(plug.matrixWorld), out = V(-1, -.15, .1).transformDirection(station.matrixWorld);
    const low = Math.max(.03, Math.min(e.y, o.y) - .55 + e.distanceTo(o) * .12), L = (k, y) => e.clone().lerp(o, k).setY(y);
    const curve = new THREE.CatmullRomCurve3([e, e.clone().addScaledVector(back, .1), L(.22, e.y * .42 + low * .58), L(.42, low + .03), L(.6, low), L(.78, low + .05).addScaledVector(out, .05), o.clone().addScaledVector(out, .16).setY(o.y * .72 + low * .28), o.clone().addScaledVector(out, .08), o], false, "catmullrom", .5);
    cable.geometry.dispose(); cable.geometry = new THREE.TubeGeometry(curve, phone ? 56 : 84, .0165, phone ? 8 : 12);

    lamps.forEach((m) => { m.emissiveIntensity = 1.7 * (1 - .7 * seg(t, .42, .5)); });
    tails.forEach((m) => { m.emissiveIntensity = t > .24 && t < .4 ? 2.4 : .9; });

    return pct;
  }
  function view({ cam, at, fov, shift }) {
    const { w, h } = size; camera.fov = fov; camera.aspect = w / h; camera.position.set(...cam); camera.lookAt(...at);
    camera.setViewOffset(w, h, -shift[0] * w, -shift[1] * h, w, h); camera.updateProjectionMatrix();
  }
  const size = { w: 1, h: 1 };
  function resize(w, h, ratio) { size.w = w; size.h = h; renderer.setPixelRatio(ratio); renderer.setSize(w, h, false); }
  // What is under the pointer (x, y from -1 to 1): "plug", "screen", "station" or null.
  const ray = new THREE.Raycaster();
  function hit(x, y) {
    ray.setFromCamera({ x, y }, camera);
    if (ray.ray.distanceToPoint(plug.position) < .12) return "plug";
    if (ray.intersectObject(station.userData.screen).length) return "screen";
    return ray.intersectObject(station, true).length ? "station" : null;
  }
  function project(what) { const p = what === "plug" ? plug.position.clone() : station.userData.screen.getWorldPosition(V(0, 0, 0)); p.project(camera); return [(p.x + 1) / 2 * size.w, (1 - p.y) / 2 * size.h]; }
  theme("dark"); setPaint("graphite", true);
  return { renderer, scene, camera, key, loadCar, theme, setPaint, paintStep, set, view, resize, hit, project, setLabels: (l) => { labels = l; shown = ""; }, cost, render: () => renderer.render(scene, camera), get ready() { return ready; } };
}
