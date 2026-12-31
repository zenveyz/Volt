/* The 3D scene of the trial home page: the Kosmic station (drawn here in code), the car (models/*.glb) and the cable.
   page.js moves it with the scroll: scene.set({...}) takes one frame's state, scene.render() draws it.
   Car: "Tesla Roadster 2020" by metarex.4d, CC BY 4.0, https://sketchfab.com/3d-models/tesla-roadster-2020-1fbf29e297bd4a17ac39a00a378441d8
   Changed: badges removed, simplified, repainted, a charging socket added. The credit in the page's footer must stay. */
import * as THREE from "./vendor/three.lite.js?v=4";      // only the parts of Three.js used here, in one file (README: how it is made)
const { GLTFLoader, MeshoptDecoder, RoundedBoxGeometry } = THREE;

export const PAINT = {
  graphite: { color: 0x4b5058, metalness: .7, roughness: .36 },
  white: { color: 0xf1f2f4, metalness: .12, roughness: .3 },
  blue: { color: 0x4f70bd, metalness: .6, roughness: .32 },
  green: { color: 0x1f4a3a, metalness: .6, roughness: .32 },
  sand: { color: 0xb9a88c, metalness: .6, roughness: .34 }
};
const THEME = {
  dark: { accent: 0x8aa6e0, exposure: 1.05, env: .9, key: 1.1, shadow: .5, contact: .95, fog: 0x12110f, beam: .8, glow: 1, metal: 0x8894b8, trim: 0x3a3d44, body: 0x141518 },
  light: { accent: 0x5b7fd6, exposure: 1.02, env: .78, key: 1.5, shadow: .16, contact: .42, fog: 0xf1f2f4, beam: .22, glow: .5, metal: 0xd4d6db, trim: 0x55585f, body: 0x17181b }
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
const FONT = 'Geist, system-ui, sans-serif';
// A real QR code (https://kosmic.uz/mobile/): pointing a phone at the picture opens the app.
const QR = "jukxr a6fk1 ejyot ekswt eklst a76m9 jvfy7 1j40 eu16k 7mb6q 4j0sb d7f69 7e5zr d50ve eiv0b bcxpt ahi44 297c jua1j a766z ekagk ekycf ekbv1 a6abd jv4sf".split(" ").map((r) => parseInt(r, 36).toString(2).padStart(25, "0"));
function drawQR(x, cx, cy, size) {
  const m = Math.round(size / 29), w = m * 29, l = Math.round(cx - w / 2), t = Math.round(cy - w / 2); x.fillStyle = "#fff"; x.beginPath(); x.roundRect(l, t, w, w, m * 1.8); x.fill(); x.fillStyle = "#0b0b0c"; x.beginPath();
  QR.forEach((r, j) => { for (let i = 0; i < 25; i++) if (r[i] === "1") { let n = 1; while (r[i + n] === "1") n++; x.rect(l + (i + 2) * m, t + (j + 2) * m, n * m, m); i += n; } }); x.fill();
}
const writer = (x, cx, max) => (text, y, size, weight, color) => { x.textAlign = "center"; x.fillStyle = color || "#f2eee7"; do { x.font = weight + " " + size + "px " + FONT; size -= 2; } while (x.measureText(text).width > max); x.fillText(text, cx, y); };
function drawRing(x, cx, cy, r, w, pct) { x.lineWidth = w; x.lineCap = "round"; x.strokeStyle = "#23262f"; x.beginPath(); x.arc(cx, cy, r, 0, 7); x.stroke(); x.strokeStyle = "#8aa6e0"; x.beginPath(); x.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * pct / 100); x.stroke(); }
// The logo in the middle of x, standing on y. The drawing and the distances are those of js/logo.js and css/site.css.
function drawLogo(x, mid, y, size) {
  const u = size * .00565, gap = -.045 * size, L = window.LOGO; x.font = "600 " + size + "px " + FONT; x.textAlign = "left"; x.fillStyle = "#ececef"; if ("letterSpacing" in x) x.letterSpacing = gap + "px"; else x.fontKerning = "normal";
  const k = x.measureText("k").width, s = x.measureText("smic").width, left = mid - (k + size * .486 + 100 * u + s) / 2, c = left + k + size * .218 + 50 * u;
  x.fillText("k", left, y); x.fillText("smic", c + 50 * u + size * .268, y); x.save(); x.translate(c, y - 47 * u); x.scale(u, u); x.fill(new Path2D(L.planet)); x.fillStyle = "#A7C4F1"; x.fill(new Path2D(L.cable)); x.restore(); if ("letterSpacing" in x) x.letterSpacing = "0px";
}
const BOLT = "M13 2 4 14h7l-1 8 9-12h-7l1-8z";
function drawScreen(x, s) {
  x.fillStyle = "#0c0d11"; x.fillRect(0, 0, 512, 768); const line = writer(x, 256, 440);
  if (s.mode === "charge") { drawRing(x, 256, 300, 160, 22, s.pct); line(s.pct + "%", 336, 104, 800); line(s.charging, 570, 46, 600); line(s.kwh, 630, 34, 500, "#9aa0b0"); }
  else if (s.mode === "scan") { drawQR(x, 256, 296, 377); line(s.scan, 580, 46, 700); line(s.spec, 636, 34, 500, "#9aa0b0"); }
  else {
    x.save(); x.translate(256, 250); x.scale(8.4, 8.4); x.translate(-11.5, -12); x.fillStyle = s.mode === "free" ? "#f2eee7" : "#8aa6e0"; x.fill(new Path2D(BOLT)); x.restore();
    line(s.mode === "hello" ? s.hello : s.mode === "thanks" ? s.thanks : s.free, 480, 60, 700); line(s.spec, 540, 34, 500, "#9aa0b0");
  }
}
/* The driver's phone, in the size of a 17 Pro Max: 78 x 163.4 x 8.75 mm. Its screens are real screens of the app (app/*.webp),
   only the numbers that change are drawn live, in their own small texture. */
const PW = 440, PH = 956, PX = 1.5;                                   // the app's screen in its own units, and pixels per unit
function statusBar(x, color) {
  x.save(); x.scale(PX, PX); x.fillStyle = color; x.strokeStyle = color; x.font = "700 17px " + FONT; x.textAlign = "center"; x.fillText("21:18", 76, 39);
  [5, 7.5, 10, 12.5].forEach((h, i) => { x.beginPath(); x.roundRect(337 + i * 5.2, 38.5 - h, 3.4, h, 1); x.fill(); });
  x.lineWidth = 2.6; for (const r of [4.2, 8.4, 12.6]) { x.beginPath(); x.arc(371, 39, r, -Math.PI * .75, -Math.PI * .25); x.stroke(); }
  x.lineWidth = 1.2; x.globalAlpha = .45; x.beginPath(); x.roundRect(386, 26, 26, 13, 4); x.stroke(); x.fillRect(413.4, 30.3, 1.6, 4.4); x.globalAlpha = 1; x.beginPath(); x.roundRect(388, 28, 18, 9, 2.4); x.fill();
  x.fillStyle = "#000"; x.beginPath(); x.roundRect(157, 14, 126, 37, 18.5); x.fill(); x.fillStyle = "#0d1020"; x.beginPath(); x.arc(265, 32.5, 6.5, 0, 7); x.fill(); x.fillStyle = "#23305c"; x.beginPath(); x.arc(265, 32.5, 2.6, 0, 7); x.fill(); x.restore();
}
const rounded = (w, h, r) => { const p = new THREE.Shape(), x = w / 2, y = h / 2; p.moveTo(-x + r, -y); p.lineTo(x - r, -y); p.absarc(x - r, -y + r, r, -Math.PI / 2, 0); p.lineTo(x, y - r); p.absarc(x - r, y - r, r, 0, Math.PI / 2); p.lineTo(-x + r, y); p.absarc(-x + r, y - r, r, Math.PI / 2, Math.PI); p.lineTo(-x, -y + r); p.absarc(-x + r, -y + r, r, Math.PI, Math.PI * 1.5); return p; };
function buildPhone() {
  const g = new THREE.Group(), W = .078, H = .1634, D = .00875, e = .0017;
  const metal = new THREE.MeshStandardMaterial({ metalness: 1, roughness: .36 }), black = new THREE.MeshStandardMaterial({ color: 0x030304, roughness: .06, metalness: .1 }), line = new THREE.MeshStandardMaterial({ color: 0x14161c, roughness: .5, metalness: .4 });
  const add = (geo, mat, x = 0, y = 0, z = 0, order = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.renderOrder = order; g.add(m); return m; };
  add(new THREE.ExtrudeGeometry(rounded(W - 2 * e, H - 2 * e, .0128 - e), { depth: D - 2 * e, bevelThickness: e, bevelSize: e, bevelSegments: 6, curveSegments: 22 }).translate(0, 0, -D / 2 + e), metal);
  add(new THREE.ShapeGeometry(rounded(W - .0024, H - .0024, .0116), 22), black, 0, 0, D / 2 + .00005);
  for (const [x, y, h] of [[1, .029, .0175], [1, -.021, .02], [-1, .0475, .0076], [-1, .032, .0108], [-1, .0172, .0108]]) add(new RoundedBoxGeometry(.0011, h, .0034, 3, .0005), metal, x * (W / 2 + .0002), y, 0);
  for (const [x, y] of [[1, .062], [-1, .062], [1, -.062], [-1, -.062]]) add(new THREE.BoxGeometry(.0003, .0011, D * .86), line, x * (W / 2), y, 0);      // antenna lines
  const sw = .0729, sh = sw * PH / PW, glass = new THREE.ShapeGeometry(rounded(sw, sh, .0103), 22), uv = glass.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / sw + .5, uv.getY(i) / sh + .5);
  const face = (order, z, opts) => { const c = document.createElement("canvas"); c.width = PW * PX; c.height = PH * PX; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; const m = add(glass, new THREE.MeshBasicMaterial({ map: t, toneMapped: false, fog: false, ...opts }), 0, 0, z, order); m.userData = { t, x: c.getContext("2d") }; return m; };
  const scan = face(0, D / 2 + .00012), charge = face(0, D / 2 + .00012), k = sw / PW, box = [18, 140, 404, 450];
  const live = canvasTexture(box[2] * PX, box[3] * PX, (x, s) => {
    const p = s.pos, q = (v) => v; x.save(); x.scale(PX, PX); x.translate(-box[0], -box[1]); x.lineWidth = 16; x.lineCap = "round"; x.strokeStyle = p.track; x.beginPath(); x.arc(p.ring[0], p.ring[1], 104.5, 0, 7); x.stroke(); x.strokeStyle = p.ink; x.beginPath(); x.arc(p.ring[0], p.ring[1], 104.5, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * s.pct / 100); x.stroke();
    x.fillStyle = p.ink; x.textAlign = "center"; x.font = "700 60px " + FONT; x.fillText(s.pct + "%", p.ring[0], p.ring[1] + 9); x.fillStyle = p.soft; x.font = "500 14px " + FONT; x.fillText(s.left(Math.ceil((100 - s.pct) * .47)), p.ring[0], p.ring[1] + 38);
    x.textAlign = "left"; const pair = (a, b, X) => { x.fillStyle = p.ink; x.font = "700 22px " + FONT; x.fillText(a, X, p.row); const w = x.measureText(a).width; x.fillStyle = p.soft; x.font = "500 13px " + FONT; x.fillText(b, X + w + 5, p.row); };
    const e = (s.pct - 30) * .75, [n, unit] = s.kwh(e.toFixed(1)).split(" "); pair(n, unit, 34); pair(String(Math.round(e * 900)).replace(/\B(?=(\d{3})+$)/g, "\u00a0"), s.sum, 241); x.restore();
  }); live.generateMipmaps = false; live.minFilter = THREE.LinearFilter;
  const numbers = add(new THREE.PlaneGeometry(box[2] * k, box[3] * k), new THREE.MeshBasicMaterial({ map: live, transparent: true, depthWrite: false, toneMapped: false, fog: false }), (box[0] + box[2] / 2 - PW / 2) * k, (PH / 2 - box[1] - box[3] / 2) * k, D / 2 + .0002, 1);
  const shine = canvasTexture(64, 128, (x) => { const l = x.createLinearGradient(0, 0, 64, 96); l.addColorStop(0, "rgba(255,255,255,.16)"); l.addColorStop(.46, "rgba(255,255,255,.05)"); l.addColorStop(.47, "rgba(255,255,255,0)"); x.fillStyle = l; x.fillRect(0, 0, 64, 128); }); shine.paint();
  add(glass, new THREE.MeshBasicMaterial({ map: shine, transparent: true, depthWrite: false, toneMapped: false, fog: false }), 0, 0, D / 2 + .0003, 2);
  g.visible = false; Object.assign(g.userData, { metal, live, pos: null,
    show(done) { scan.visible = !done; charge.visible = numbers.visible = done; },
    screens(a) {                                                       // a: the two pictures and where the numbers go
      let x = scan.userData.x; x.fillStyle = "#101116"; x.fillRect(0, 0, PW * PX, PH * PX); const v = x.createLinearGradient(0, 0, PW * PX, 0); v.addColorStop(0, "#07070a"); v.addColorStop(.12, "#15171d"); v.addColorStop(.88, "#15171d"); v.addColorStop(1, "#050507"); x.fillStyle = v; x.fillRect(0, 0, PW * PX, PH * PX); x.fillStyle = "#0b0c10"; x.fillRect(38 * PX, 0, 364 * PX, 745 * PX); drawQR(x, 220 * PX, 420 * PX, 214 * PX);
      x.drawImage(a.scan, 0, 0, PW * PX, PH * PX); statusBar(x, "#fff"); scan.userData.t.needsUpdate = true; x = charge.userData.x; x.drawImage(a.charge, 0, 0, PW * PX, PH * PX); statusBar(x, a.pos.ink); charge.userData.t.needsUpdate = true; this.pos = a.pos;
    } });
  return g;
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
  // The glass lies flat in a soft matt frame. A mirror edge would be thinner than a pixel and flicker as a dashed line in motion.
  add(new RoundedBoxGeometry(.545, 1.725, .06, 8, .025), body, 0, 1.13, .1605, false); add(new THREE.ShapeGeometry(rounded(.524, 1.704, .014), 10), glass, 0, 1.13, .1912, false);
  const tex = canvasTexture(512, 768, drawScreen); tex.generateMipmaps = false; tex.minFilter = THREE.LinearFilter;
  const screen = add(new THREE.PlaneGeometry(.4, .6), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }), 0, 1.52, .1925, false);
  add(new RoundedBoxGeometry(.4, .012, .01, 3, .004), accent, 0, 1.12, .193, false);
  const logo = canvasTexture(512, 128, (x) => { drawLogo(x, 256, 96, 108); });
  logo.paint(); g.userData.logo = logo;
  add(new THREE.PlaneGeometry(.3, .075), new THREE.MeshBasicMaterial({ map: logo, transparent: true }), 0, .52, .1925, false);
  add(new RoundedBoxGeometry(.05, .3, .2, 4, .02), trim, -.345, 1.02, .02);                       // holds the plug on the side
  add(new THREE.CylinderGeometry(.035, .04, .06, 24).rotateZ(Math.PI / 2), trim, -.345, .55, .02);  // the cable comes out here
  g.userData.shells = [body, glass]; Object.assign(g.userData, { tex, screen, holder: V(-.42, 1.08, .04), outlet: V(-.36, .55, .02) });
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

export async function createScene(canvas, { phone = false, weak = false }) {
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
  // Five looks at the shadow per pixel, turned a little differently in each one, instead of seventeen: as soft, and three times cheaper.
  const cheapShadow = (sh) => { sh.fragmentShader = sh.fragmentShader.replace("#include <shadowmap_pars_fragment>", THREE.ShaderChunk.shadowmap_pars_fragment.replace(/(#if defined\( SHADOWMAP_TYPE_PCF \))[\s\S]*?(#elif defined\( SHADOWMAP_TYPE_PCF_SOFT \))/, `$1
      vec2 px = vec2( 1.3 ) * shadowRadius / shadowMapSize; float an = 6.2832 * fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( .06711056, .00583715 ) ) ) ); mat2 ro = mat2( cos( an ), sin( an ), - sin( an ), cos( an ) );
      shadow = .2 * ( texture2DCompare( shadowMap, shadowCoord.xy, shadowCoord.z ) + texture2DCompare( shadowMap, shadowCoord.xy + ro * vec2( .5, .1 ) * px, shadowCoord.z ) + texture2DCompare( shadowMap, shadowCoord.xy + ro * vec2( -.2, .65 ) * px, shadowCoord.z ) + texture2DCompare( shadowMap, shadowCoord.xy + ro * vec2( -.8, -.25 ) * px, shadowCoord.z ) + texture2DCompare( shadowMap, shadowCoord.xy + ro * vec2( .3, -.9 ) * px, shadowCoord.z ) );
    $2`)); };
  const shade = new THREE.ShadowMaterial({ opacity: .4 }), floor = flat(5.2, 9.5, shade, .002); floor.position.set(.2, .002, -1.7); floor.receiveShadow = true;      // only as large as the shadows
  scene.add(floor);
  const blob = canvasTexture(256, 512, (x) => { x.filter = "blur(20px)"; x.fillStyle = "#000"; x.beginPath(); x.roundRect(68, 92, 120, 328, 40); x.fill(); x.fill(); }); blob.paint();
  const contact = new THREE.MeshBasicMaterial({ map: blob, transparent: true, depthWrite: false });

  if (weak) shade.onBeforeCompile = cheapShadow;
  const station = buildStation(accent, trim, weak), plug = buildPlug(accent, weak);
  station.add(flat(1.9, 1.05, contact, .004));
  station.position.set(...STATION.pos);
  const cable = new THREE.Mesh(new THREE.BufferGeometry(), lacquer(weak, { color: 0x101114, roughness: .5, clearcoat: .3 })); cable.castShadow = true;
  scene.add(station, plug, cable);
  const mobile = buildPhone(); scene.add(mobile);
  // The current: soft pulses that run along the cable, from the station to the car.
  const pulse = canvasTexture(128, 4, (x) => { const g = x.createLinearGradient(0, 0, 128, 0); g.addColorStop(0, "rgba(255,255,255,0)"); g.addColorStop(.22, "rgba(255,255,255,1)"); g.addColorStop(.62, "rgba(255,255,255,0)"); g.addColorStop(1, "rgba(255,255,255,0)"); x.fillStyle = g; x.fillRect(0, 0, 128, 4); }); pulse.paint(); pulse.wrapS = THREE.RepeatWrapping; pulse.repeat.set(4, 1);
  const flowMat = new THREE.MeshBasicMaterial({ map: pulse, transparent: true, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), flow = new THREE.Mesh(new THREE.BufferGeometry(), flowMat); flow.visible = false; flow.renderOrder = 3; scene.add(flow);
  // Far away everything melts into the page's own colour: the car comes out of it and drives back into it.
  scene.fog = new THREE.Fog(0x12110f, 12.5, 27);

  /* ---------- The car ---------- */
  const car = new THREE.Group(); car.visible = false; scene.add(car);
  const paint = weak ? new THREE.MeshStandardMaterial() : new THREE.MeshPhysicalMaterial({ clearcoat: 1, clearcoatRoughness: .04 });
  const wheels = [], lamps = [], tails = [], hidden = [], small = [], mats = new Set();
  let port = null, portGlow = null, battery = null, ready = false, beams = null;
  const goal = { color: new THREE.Color(), metalness: 0, roughness: 0 };
  // file: the model's bytes (a promise). rest(): waits for a moment when nothing on the page moves, for the heavy part.
  async function loadCar(file, rest) {
    const loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder);
    const gltf = await loader.parseAsync(await file, ""), inner = gltf.scene;
    const dark = new THREE.MeshStandardMaterial({ color: 0x050608, roughness: .05, transparent: true, opacity: .86 });
    const clear = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .02, transparent: true, opacity: .18, depthWrite: false });
    const seats = new THREE.MeshStandardMaterial({ color: 0x24262b, roughness: .8 }), caliper = new THREE.MeshStandardMaterial({ color: 0x8aa6e0, metalness: .4, roughness: .35 }), painted = [];
    inner.traverse((o) => {
      if (/^TRDEFWheel(Ft|Bk)[LR]$/.test(o.name.replace(/[^a-z]/gi, ""))) { o.userData.q = o.quaternion.clone(); wheels.push(o); }
      if (!o.isMesh) return;
      const n = o.material.name; o.castShadow = /car_main_paint|Sidewall|Thread|carbon|Glass_mid/.test(n); o.material.forceSinglePass = true;      // only the outline makes the shadow; see-through parts are drawn once, not twice
      if (/^(interior|seats|Brake_Disc|licence)/.test(n)) hidden.push(o); else if (/^(Metal|non_|chrome|grill|mirror|Glass_Amber|headlights_main|ior_1|Thread)/.test(n)) small.push(o);        // too faint to be missed once the body is glass
      if (n === "car_main_paint") { o.material = paint; painted.push(o); }
      else if (n === "calipers") o.material = caliper;
      else if (/^Glass_(mid|Tint)/.test(n)) { o.material = dark; }
      else if (n === "Glass_Clear") { o.material = clear; }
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
    // Headlights and tail lights: a glow at each lamp and light on the road in front. The glow ignores the haze, so the lights are seen first.
    const pixels = (w, h, f) => { const t = canvasTexture(w, h, (x) => { const d = x.createImageData(w, h); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const v = 255 * Math.min(1, f((i + .5) / w * 2 - 1, (j + .5) / h * 2 - 1)), o = (j * w + i) * 4; d.data[o] = d.data[o + 1] = d.data[o + 2] = 255; d.data[o + 3] = v; } x.putImageData(d, 0, 0); }); t.paint(); return t; };
    // What a camera sees in a bright lamp: a tiny blinding core, light that falls off quickly around it, and thin rays.
    const flare = pixels(256, 256, (x, y) => { const r = Math.hypot(x, y), edge = Math.max(0, 1 - r), a = Math.atan2(y, x), rays = Math.pow(Math.abs(Math.cos(a * 3 + .5)), 60) * .05 / (r * 9 + .15); return edge * edge * (.0085 / (r * r + .0024) + rays * edge * 1.6 + .03 * edge) + Math.exp(-Math.abs(y) * 150) * Math.pow(edge, 3) * .5; });
    // Low beams on the road, worked out from the two lamps: angle of the light, distance, and the sharp upper edge that keeps them out of others' eyes.
    const LX = 3.6, LZ = 15, road = pixels(128, 256, (u, v) => { const x = u * LX, z = (1 - (v + 1) / 2) * LZ + .15; let sum = 0; for (const s of [-.7, .7]) { const d = Math.hypot(x - s, z), h = Math.atan2(x - s, z), p = Math.atan2(.6, d); sum += (Math.exp(-h * h / .045 - Math.pow((p - .075) / .05, 2)) * 60 + Math.exp(-h * h / .16 - Math.pow((p - .17) / .13, 2)) * 13) / (d * d + .4) * .6 / Math.hypot(d, .6); } const side = 1 - u * u, far = Math.min(1, (v + 1) * 2.2); return Math.pow(sum * 1.1, .8) * side * side * far * far * (3 - 2 * far); });
    const place = (list) => { const b = new THREE.Box3(); inner.traverse((o) => { if (o.isMesh && list.includes(o.material)) b.expandByObject(o); }); return b; }, front = place(lamps), rear = place(tails), add = THREE.AdditiveBlending;
    const white = new THREE.SpriteMaterial({ map: flare, color: 0xe6eeff, transparent: true, depthWrite: false, blending: add, fog: false, toneMapped: false }), red = new THREE.SpriteMaterial({ map: flare, color: 0xff2a20, transparent: true, depthWrite: false, blending: add, fog: false, toneMapped: false });
    beams = { white, red, road: new THREE.MeshBasicMaterial({ map: road, color: 0xdfe8ff, transparent: true, depthWrite: false, blending: add, toneMapped: false }), list: [] };
    for (const x of [-1, 1]) for (const [m, b, z, w] of [[white, front, front.max.z - .16, 1.5], [red, rear, rear.min.z - .02, .55]]) { const p = new THREE.Sprite(m); p.userData.w = w; p.position.set(x * (b.max.x - .14), (b.min.y + b.max.y) / 2, z); p.renderOrder = 4; car.add(p); beams.list.push(p); }
    const lit = flat(LX * 2, LZ, beams.road, .008); lit.rotation.y = Math.PI; lit.position.z = front.max.z - .2 + LZ / 2; car.add(lit); beams.list.push(lit);

    // The battery under the floor, seen while charging: 24 cells that fill from the back.
    battery = new THREE.Group(); battery.position.set(0, .2, .02);
    const cell = new RoundedBoxGeometry(.66, .085, .19, 3, .02), full = new THREE.MeshBasicMaterial({ transparent: true, toneMapped: false }), empty = new THREE.MeshBasicMaterial({ transparent: true, toneMapped: false }), next = full.clone();
    battery.userData = { full, empty, next, cells: [] };
    for (let r = 0; r < 12; r++) for (const x of [-.35, .35]) { const m = new THREE.Mesh(cell, empty); m.position.set(x, 0, -1.2 + r * .215); m.renderOrder = 2; battery.add(m); battery.userData.cells.push(m); }
    if (port) { const p = port.position.clone().sub(battery.position), wire = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([p, V(p.x * .72, .22, p.z + .1), V(.16, .06, -1.5), V(0, .02, -1.24)]), 30, .017, 8), full); wire.renderOrder = 2; battery.add(wire); }     // from the socket to the first cell
    battery.visible = false; car.add(battery);
    theme(current); await rest(); busy = true; await warm(); ready = true; moved = "";
  }

  // Everything the graphics card has to prepare (the solid car, the see-through car, the textures) is prepared here,
  // one pixel at a time and before the car is shown. Otherwise the page freezes for a second in the middle of the scroll.
  let busy = false;
  async function warm() {
    const all = []; scene.traverse((o) => { if (o.isMesh && o.frustumCulled) { o.frustumCulled = false; all.push(o); } });
    car.visible = true; const extra = [mobile, flow, ...beams.list]; extra.forEach((o) => { o.visible = true; });
    for (const x of [0, 1]) { see(x); await renderer.compileAsync(scene, camera).catch(() => {}); renderer.shadowMap.needsUpdate = true; renderer.setScissorTest(true); renderer.setScissor(0, 0, 1, 1); renderer.render(scene, camera); renderer.setScissorTest(false); car.visible = false; renderer.render(scene, camera); car.visible = true; await new Promise((r) => setTimeout(r, 30)); }
    see(0); car.visible = false; extra.forEach((o) => { o.visible = false; }); all.forEach((o) => { o.frustumCulled = true; });
  }
  // 0: a normal car, 1: the body is glass and the battery inside is visible.
  let seen = -1, strength = 0, full = true;
  function see(x) {
    if (!battery || x === seen) return; const on = x > .01, was = seen > .01; seen = x; battery.visible = on;
    mats.forEach((m) => { const b = m.userData.base; if (on !== was) { m.transparent = b.transparent || on; m.depthWrite = on ? false : b.depthWrite; m.needsUpdate = true; } m.opacity = b.opacity * (1 - (m === paint ? .84 : .8) * x); });
    if (weak) { hidden.forEach((o) => { o.visible = on; }); const thin = x < .6; if (thin !== full) { full = thin; small.forEach((o) => { o.visible = thin; }); } }                // behind dark glass nobody sees them
    battery.userData.full.opacity = .95 * x; strength = x; battery.userData.empty.opacity = .5 * x;
  }

  // How long one frame takes on this very graphics card, in ms, for a given sharpness. Asked while only the name is on screen.
  function cost(w, h, ratio, frames = 5) {
    const gl = renderer.getContext(), px = new Uint8Array(4), one = () => { renderer.render(scene, camera); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); };
    resize(w, h, ratio); one(); one(); const a = performance.now(); for (let i = 0; i < frames; i++) one(); return (performance.now() - a) / frames;
  }

  /* On weak cards the station's black shell is painted from two tiny pictures of a ball made of the same material in the same light.
     Up close the shell fills the screen, and this costs a third of working the reflections out for every pixel. */
  const caps = {}; let shells = null;
  function capture(name) {
    if (caps[name]) return caps[name]; const box = new THREE.Scene(), eye = new THREE.OrthographicCamera(-1, 1, 1, -1, .1, 10), old = renderer.getRenderTarget(), tone = renderer.toneMapping; box.environment = scene.environment; box.environmentIntensity = scene.environmentIntensity;
    const sun = new THREE.DirectionalLight(0xffffff, key.intensity); sun.position.copy(key.position).sub(key.target.position); eye.position.set(4.6, .9, .9); eye.lookAt(0, 0, 0); const ball = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32)); box.add(sun, ball);
    caps[name] = station.userData.shells.map((m) => { const t = new THREE.WebGLRenderTarget(192, 192, { type: THREE.HalfFloatType }); ball.material = m; renderer.setRenderTarget(t); renderer.toneMapping = THREE.NoToneMapping; renderer.clear(); renderer.render(box, eye); return t.texture; }); renderer.setRenderTarget(old); renderer.toneMapping = tone; ball.geometry.dispose(); return caps[name];
  }
  function dress(name) {
    if (!weak) return; const pic = capture(name); if (!shells) { shells = pic.map(() => new THREE.MeshMatcapMaterial()); station.traverse((o) => { const i = station.userData.shells.indexOf(o.material); if (i >= 0) o.material = shells[i]; }); }
    shells.forEach((m, i) => { m.matcap = pic[i]; m.needsUpdate = true; });
  }

  /* ---------- Theme and paint ---------- */
  const envs = {}; let current = "dark", moved = "";
  function theme(name) {
    current = name; const T = THEME[name];
    scene.environment = envs[name] || (envs[name] = studio(renderer, name === "light")); scene.environmentIntensity = T.env;
    renderer.toneMappingExposure = T.exposure; key.intensity = T.key; dress(name); key.intensity = T.key; shade.opacity = T.shadow; contact.opacity = T.contact; accent.color.setHex(T.accent); flowMat.color.setHex(name === "light" ? 0x3f6fe8 : 0xb9ccf6); scene.fog.color.setHex(T.fog); moved = ""; trim.color.setHex(T.trim); mobile.userData.metal.color.setHex(T.metal);
    if (battery) { battery.userData.full.color.setHex(T.accent); battery.userData.next.color.setHex(T.accent); battery.userData.empty.color.setHex(name === "light" ? 0x9aa0ac : 0x3a3d46); }
  }
  function setPaint(name, now) { const p = PAINT[name]; goal.color.setHex(p.color); goal.metalness = p.metalness; goal.roughness = weak ? p.roughness * .72 : p.roughness; if (now) paintStep(1); }
  function paintStep(k) { paint.color.lerp(goal.color, k); paint.metalness += (goal.metalness - paint.metalness) * k; paint.roughness += (goal.roughness - paint.roughness) * k; return Math.abs(goal.color.r - paint.color.r) + Math.abs(goal.color.g - paint.color.g) + Math.abs(goal.color.b - paint.color.b) > .004; }

  /* ---------- One frame ----------
     t: 0 empty station, .4 the car has stopped, .66 the plug is at the socket, .75 plugged in, .76 charging, 1 charged to 80 %.
     scan: 0..1 the phone in front of the station. go: 0..1 unplugged (.36), lights on (.44), gone (1). */
  let shown = "", shown2 = "", labels = null, cells = "", tied = "";
  const q1 = new THREE.Quaternion(), X = V(1, 0, 0), Y = V(0, 1, 0);
  const DRIVE = 27, QUIET = .76;                                       // metres the car drives in and out; from QUIET on it only stands and charges
  function set(s) {
    const { t, xray = 0, scan = 0, go = 0, time = 0, hold = null, yaw = 0, wiggle = 0, awake = false } = s, u = station.userData, pct = Math.round(30 + 50 * clamp((t - QUIET) / (1 - QUIET)));
    const mode = go > .62 ? "free" : go > .05 ? "thanks" : t >= QUIET ? "charge" : t >= .75 ? "scan" : awake ? "hello" : "free", on = mode === "charge", runs = on ? seg(t, QUIET, .79) * (1 - seg(t, .975, 1)) : 0;
    if (labels) {
      const id = [mode, on ? pct : "", labels.free].join(); if (id !== shown) { shown = id; u.tex.paint({ ...labels, mode, pct, kwh: labels.kwh(((pct - 30) * .75).toFixed(1)) }); }
      if (scan > .001) { const p = Math.min(pct, 34), i = [t >= QUIET, p, labels.free].join(); if (i !== shown2 && mobile.userData.pos) { shown2 = i; mobile.userData.show(t >= QUIET); mobile.userData.live.paint({ ...labels, pct: p, pos: mobile.userData.pos }); } }
    }
    // The phone rises into view as if you were holding it: hold = where it is and where you look from.
    mobile.visible = scan > .001 && !!hold && !!mobile.userData.pos; if (mobile.visible) { const k = seg(scan, 0, 1); mobile.position.set(...hold.pos); mobile.position.y -= (1 - k) * .26; mobile.lookAt(...hold.eye); mobile.rotateY(-.34); mobile.rotateX((1 - k) * -.7 + .06); mobile.rotateZ((1 - k) * -.3 - .05); }
    flow.visible = runs > .01; if (flow.visible) { flowMat.opacity = runs; pulse.offset.x = time * .75 % 1; }
    see(xray);
    if (battery) {
      const n = Math.ceil(pct / 100 * battery.userData.cells.length), i = n + "," + (runs > .01); if (i !== cells) { cells = i; const d = battery.userData; d.cells.forEach((c, j) => { c.material = j < n - 1 || j < n && runs <= .01 ? d.full : j < n + 1 && runs > .01 ? d.next : d.empty; }); }
      battery.userData.next.opacity = strength * (.62 + .33 * Math.sin(time * 5));
    }
    // While only the camera moves, the car, the cable and the shadows stay as they are.
    const pose = [Math.min(t, QUIET).toFixed(4), go.toFixed(4), yaw.toFixed(4), wiggle.toFixed(3), ready].join(); if (pose === moved) return pct; moved = pose; renderer.shadowMap.needsUpdate = true;
    station.rotation.y = STATION.turn + yaw; station.updateMatrixWorld(true);
    const a = 1 - Math.pow(1 - clamp(t / .4), 3), away = Math.pow(clamp((go - .4) / .6), 2), z = DRIVE * (away - (1 - a)), q = go > 0 ? Math.min(t, .75 - .32 * clamp(go / .36)) : t;      // q: the plug goes back the way it came
    car.visible = ready && t > .004 && away < .999; car.position.set(0, 0, z);
    wheels.forEach((w) => w.quaternion.copy(w.userData.q).multiply(q1.setFromAxisAngle(X, z / .33)));
    car.updateMatrixWorld(true);

    const home = u.holder.clone().applyMatrix4(station.matrixWorld), homeQ = station.quaternion.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2 * .72 + wiggle * .22, 0, wiggle * .1)));
    plug.position.copy(home); plug.quaternion.copy(homeQ);
    if (port && q > .43) {
      const p = port.getWorldPosition(V(0, 0, 0)), r = port.getWorldQuaternion(new THREE.Quaternion()), n = V(0, 0, 1).applyQuaternion(r), near = p.clone().addScaledVector(n, .34), k = seg(q, .44, .66), k2 = seg(q, .66, .75);
      plug.position.lerpVectors(home, near, k); plug.position.y += Math.sin(k * Math.PI) * .12;
      if (k2 > 0) plug.position.lerpVectors(near, p.addScaledVector(n, .012), k2);
      plug.quaternion.slerpQuaternions(homeQ, r.multiply(q1.setFromAxisAngle(Y, Math.PI)), k);
    }
    if (portGlow) portGlow.visible = t > .4 && go < .4;
    plug.updateMatrixWorld(true);
    const e = plug.userData.tail.clone().applyMatrix4(plug.matrixWorld), o = u.outlet.clone().applyMatrix4(station.matrixWorld), back = V(0, -.5, -.85).transformDirection(plug.matrixWorld), out = V(-1, -.15, .1).transformDirection(station.matrixWorld);
    const low = Math.max(.03, Math.min(e.y, o.y) - .55 + e.distanceTo(o) * .12), L = (k, y) => e.clone().lerp(o, k).setY(y);
    const curve = new THREE.CatmullRomCurve3([e, e.clone().addScaledVector(back, .1), L(.22, e.y * .42 + low * .58), L(.42, low + .03), L(.6, low), L(.78, low + .05).addScaledVector(out, .05), o.clone().addScaledVector(out, .16).setY(o.y * .72 + low * .28), o.clone().addScaledVector(out, .08), o], false, "catmullrom", .5);
    const ends = [e.x, e.y, e.z, o.x, o.z].map((v) => v.toFixed(4)).join(); if (ends !== tied) { tied = ends; cable.geometry.dispose(); cable.geometry = flow.geometry = new THREE.TubeGeometry(curve, phone ? 48 : 72, .0165, phone ? 8 : 10); }   // rebuilt only when the plug has moved
    const T = THEME[current], lights = go > 0 ? seg(go, .34, .44) : 1 - seg(t, .37, .43), brake = go > 0 ? 0 : seg(t, .2, .28) * (1 - seg(t, .4, .43));
    lamps.forEach((m) => { m.emissiveIntensity = .5 + 9 * lights; }); tails.forEach((m) => { m.emissiveIntensity = .9 + 4.5 * Math.max(brake, lights * .4); });
    if (beams) { glare = [lights * T.glow, T.glow * (lights > .01 || brake > .01 ? .3 + .7 * Math.max(brake, lights * .5) : 0)]; beams.road.opacity = lights * T.beam; beams.list.forEach((o) => { o.visible = lights > .01 || brake > .01; }); }
    return pct;
  }
  // A lamp dazzles only when it points at you: from the side you see the lamp, not the glare.
  let glare = [0, 0];
  function view({ cam, at, fov, shift }) {
    if (beams) { const dx = cam[0], dy = cam[1] - .6, dz = cam[2] - car.position.z, l = Math.hypot(dx, dy, dz), face = dz / l; beams.white.opacity = glare[0] * (.05 + .95 * Math.pow(clamp((face - .1) / .85), 2.2)); beams.red.opacity = glare[1] * (.1 + .9 * clamp((-face - .05) / .7)); const far = 1 + l * .055; beams.list.forEach((o) => { if (o.isSprite) o.scale.setScalar(o.userData.w * far); }); }
    const { w, h } = size; camera.fov = fov; camera.aspect = w / h; camera.position.set(...cam); camera.lookAt(...at);
    camera.setViewOffset(w, h, -shift[0] * w, -shift[1] * h, w, h); camera.updateProjectionMatrix();
  }
  const size = { w: 1, h: 1, ratio: 0 };
  function resize(w, h, ratio) { if (w === size.w && h === size.h && ratio === size.ratio) return; size.ratio = ratio; size.w = w; size.h = h; renderer.setPixelRatio(ratio); renderer.setSize(w, h, false); }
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
  return { renderer, scene, camera, key, loadCar, theme, setPaint, paintStep, set, view, resize, hit, project, setLabels: (l) => { labels = l; shown = shown2 = ""; moved = ""; }, letters: () => { station.userData.logo.paint(); shown = shown2 = ""; moved = ""; },
    screens: (a) => { mobile.userData.screens(a); shown2 = ""; }, prepare: () => renderer.compileAsync(scene, camera).catch(() => {}), get busy() { return busy; }, get flowing() { return flow.visible; }, free() { busy = false; }, cost, render: () => renderer.render(scene, camera), get ready() { return ready; } };
}
