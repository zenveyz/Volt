/* The trial 3D home page: scroll moves the story, the pointer turns the station.
   The text and pictures come first and the 3D takes over from the pictures as soon as it has loaded.
   The page works without the 3D too: with motion switched off, data saver or an old phone it shows pictures instead. */

const $ = (id) => document.getElementById(id), root = document.documentElement;
const store = { get: (k) => { try { return JSON.parse(localStorage.getItem("evweb:" + k)); } catch (e) { return null; } }, set: (k, v) => { try { localStorage.setItem("evweb:" + k, JSON.stringify(v)); } catch (e) { /* private window */ } } };

/* ---------- Words ---------- */
const T = {
  ru: { app: "Открыть приложение", theme: "Светлая или тёмная тема", paint: "Цвет машины", h1: "Свободная зарядка рядом", p1: "Карта зарядок Ташкента: видно, где свободно, что подходит вашей машине и как доехать.", find: "Найти зарядку", own: "Владельцам станций",
    h2: "Едете туда, где свободно", p2: "Статус видно до выезда. Если зарядка занята, забронируйте её: она будет ждать вас 15 минут.", h3: "Подключите кабель", p3: "Отсканируйте QR-код на станции, и зарядка начнётся.", h4: "Следите с телефона",
    f1: "<b>Быстрая, DC.</b> Ток идёт сразу в батарею, поэтому хватает короткой остановки.", f2: "<b>Обычная, AC.</b> Заряжает медленнее и удобна на долгой стоянке.", f3: "<b>После 80%</b> скорость падает. Так батарея служит дольше.",
    h5: "Подойдёт вашей машине", p5: "BYD, Zeekr, Kia, Hyundai, Tesla и другие. Разъёмы GB/T, CCS2, Type 2 и CHAdeMO.", demo: "Демоверсия: станции пока вымышленные.", model: "3D-модель машины:", changed: "изменена",
    free: "Свободно", hello: "Привет!", spec: "120 кВт · GB/T", charging: "Заряжаем", kwh: (n) => n.replace(".", ",") + " кВт·ч", plug: "GB/T, до 120 кВт", names: { graphite: "Графит", white: "Белый", blue: "Синий", green: "Тёмно-зелёный", sand: "Песочный" } },
  uz: { app: "Ilovani ochish", theme: "Yorugʻ yoki tungi mavzu", paint: "Avtomobil rangi", h1: "Yaqin atrofda boʻsh stansiya", p1: "Toshkent quvvatlash xaritasi: qayer boʻsh, avtomobilingizga nima mos va qanday borish koʻrinib turadi.", find: "Stansiya topish", own: "Stansiya egalariga",
    h2: "Boʻsh joyga borasiz", p2: "Holati yoʻlga chiqishdan oldin koʻrinadi. Band boʻlsa, bron qiling: u sizni 15 daqiqa kutadi.", h3: "Kabelni ulang", p3: "Stansiyadagi QR kodni skanerlang va quvvatlash boshlanadi.", h4: "Telefondan kuzating",
    f1: "<b>Tez, DC.</b> Tok toʻgʻridan-toʻgʻri batareyaga boradi, qisqa toʻxtash yetarli.", f2: "<b>Oddiy, AC.</b> Sekinroq quvvatlaydi, uzoq turganda qulay.", f3: "<b>80% dan keyin</b> tezlik pasayadi. Shunda batareya uzoqroq xizmat qiladi.",
    h5: "Avtomobilingizga mos", p5: "BYD, Zeekr, Kia, Hyundai, Tesla va boshqalar. GB/T, CCS2, Type 2 va CHAdeMO ulagichlari.", demo: "Demo versiya: stansiyalar hozircha namuna.", model: "Avtomobilning 3D modeli:", changed: "oʻzgartirilgan",
    free: "Boʻsh", hello: "Salom!", spec: "120 kVt · GB/T", charging: "Quvvatlanmoqda", kwh: (n) => n.replace(".", ",") + " kVt·soat", plug: "GB/T, 120 kVt gacha", names: { graphite: "Grafit", white: "Oq", blue: "Koʻk", green: "Toʻq yashil", sand: "Qum rang" } },
  en: { app: "Open the app", theme: "Light or dark theme", paint: "Car colour", h1: "A free charger nearby", p1: "Tashkent's charger map: see what is free, what fits your car and how to get there.", find: "Find a charger", own: "For station owners",
    h2: "Drive to one that's free", p2: "You see the status before you leave. If it is busy, book it and it waits for you for 15 minutes.", h3: "Plug in the cable", p3: "Scan the QR code on the station and charging starts.", h4: "Follow it on your phone",
    f1: "<b>Fast, DC.</b> The current goes straight to the battery, so a short stop is enough.", f2: "<b>Regular, AC.</b> Slower, and handy while you are parked for long.", f3: "<b>After 80%</b> it slows down. That keeps the battery healthy for longer.",
    h5: "It fits your car", p5: "BYD, Zeekr, Kia, Hyundai, Tesla and others. GB/T, CCS2, Type 2 and CHAdeMO connectors.", demo: "Demo version: the stations are made up for now.", model: "3D car model:", changed: "changed",
    free: "Free", hello: "Hello!", spec: "120 kW · GB/T", charging: "Charging", kwh: (n) => n + " kWh", plug: "GB/T, up to 120 kW", names: { graphite: "Graphite", white: "White", blue: "Blue", green: "Dark green", sand: "Sand" } }
};
let lang = store.get("lang"); if (!T[lang]) lang = (navigator.languages || [navigator.language || ""]).map((l) => l.slice(0, 2).toLowerCase()).find((l) => T[l]) || "uz";
let S = null, dirty = true, theme = root.dataset.theme;
function words() {
  const t = T[lang]; root.lang = lang; document.title = t.h1 + " · Kosmic";
  document.querySelectorAll("[data-t]").forEach((e) => { e.innerHTML = t[e.dataset.t]; });
  document.querySelectorAll("[data-aria]").forEach((e) => e.setAttribute("aria-label", t[e.dataset.aria]));
  document.querySelectorAll("[data-lang]").forEach((b) => b.setAttribute("aria-checked", String(b.dataset.lang === lang)));
  $("paints").querySelectorAll("button").forEach((b) => { b.setAttribute("aria-label", t.names[b.dataset.paint]); b.title = t.names[b.dataset.paint]; });
  if (S) S.setLabels(t); dirty = true;
}
$("langs").addEventListener("click", (e) => { const b = e.target.closest("[data-lang]"); if (b) { lang = b.dataset.lang; store.set("lang", lang); words(); } });

/* ---------- Theme and paint: each theme has its own car until the visitor picks a colour ---------- */
const AUTO = { dark: "white", light: "graphite" };
let picked = null, shown = null;                                    // shown: the picture standing in for the 3D
const HEX = { graphite: "#4B5058", white: "#F1F2F4", blue: "#4F70BD", green: "#1F4A3A", sand: "#B9A88C" };
$("paints").innerHTML = Object.keys(HEX).map((p) => `<button type="button" role="radio" data-paint="${p}" style="--c:${HEX[p]}"><i></i></button>`).join("");
function look(now) {
  root.dataset.theme = theme; document.querySelector('meta[name="theme-color"]').content = theme === "dark" ? "#12110F" : "#F1F2F4";
  const p = picked || AUTO[theme]; $("paints").querySelectorAll("button").forEach((b) => b.setAttribute("aria-checked", String(b.dataset.paint === p)));
  if (S) { S.theme(theme); S.setPaint(p, now); } dirty = true; shots(); shown = null;
}
$("theme").addEventListener("click", () => { theme = theme === "dark" ? "light" : "dark"; store.set("theme", theme); look(); });
$("paints").addEventListener("click", (e) => { const b = e.target.closest("[data-paint]"); if (b) { picked = b.dataset.paint; look(); } });

/* ---------- The story: P runs from 0 to 5, one unit per section ---------- */
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), smooth = (x) => x * x * (3 - 2 * x);
const WIDE = [ // P, t, xray, camera, looks at, fov, shift of the picture (part of the screen)
  [0, 0, 0, [6.6, 1.35, -2.0], [1.4, 1.0, -3.1], 31, [.2, .04]],
  [.35, .015, 0, [6.7, 1.4, -2.0], [1.3, .98, -3.0], 32, [.19, .05]],
  [1.2, .39, 0, [7.4, 1.5, -2.8], [.05, .64, -1.4], 36, [.07, .15]],
  [1.8, .435, 0, [6.4, 1.42, -3.0], [.35, .62, -1.7], 35, [.08, .155]],
  [2.35, .66, 0, [4.4, 1.2, -3.3], [1.03, .62, -2.03], 33, [.12, .17]],
  [2.62, .75, 0, [4.0, 1.12, -3.2], [1.05, .62, -2.05], 32, [.125, .17]],
  [2.9, .753, .02, [4.6, 1.32, -2.9], [1.0, .6, -2.0], 32.5, [.135, .15]],
  [3.25, .8, 1, [8.6, 3.0, -1.1], [.5, .47, -1.85], 35, [.195, .05]],
  [3.74, 1, 1, [9.3, 3.35, -.1], [.4, .45, -1.85], 35, [.2, .04]],
  [4.05, 1, 0, [9.2, 1.9, .9], [.35, .6, -1.77], 35, [.2, .07]],
  [5, 1, 0, [8.7, 1.9, 1.5], [.4, .62, -1.8], 35, [.19, .07]]
];
const TALL = [
  [0, 0, 0, [7.4, 1.35, -1.9], [1.5, 1.0, -3.1], 40, [0, .22]],
  [.35, .015, 0, [7.6, 1.42, -2.1], [1.4, .98, -3.0], 41, [0, .215]],
  [1.2, .39, 0, [8.6, 2.2, -5.0], [.55, .57, -1.8], 47, [0, .15]],
  [1.8, .435, 0, [7.4, 1.95, -4.7], [.7, .57, -2.0], 45, [0, .15]],
  [2.35, .66, 0, [5.9, 1.5, -4.2], [1.03, .6, -2.27], 41, [0, .16]],
  [2.62, .75, 0, [5.4, 1.36, -3.9], [1.02, .6, -2.2], 40, [0, .16]],
  [2.9, .753, .02, [5.9, 1.9, -2.4], [.9, .55, -1.95], 40.5, [.005, .16]],
  [3.25, .8, 1, [6.6, 4.4, 5.0], [.35, .32, -1.05], 42, [.03, .17]],
  [3.74, 1, 1, [5.8, 5.1, 6.9], [.3, .3, -.9], 42, [.03, .165]],
  [4.05, 1, 0, [6.0, 2.6, 7.5], [.35, .48, -.9], 41, [.03, .125]],
  [5, 1, 0, [5.6, 2.4, 8.0], [.35, .5, -.9], 41, [.03, .12]]
];
/* One smooth curve through all the moments (monotone cubic): the speed never jumps and never drops to zero
   between two scenes, unlike easing each piece on its own. */
function curve(K) {
  const x = K.map((k) => k[0]), Y = K.map((k) => k.slice(1).flat()), n = x.length, dim = Y[0].length, D = Y.map(() => new Float64Array(dim));
  for (let j = 0; j < dim; j++) {
    const h = [], d = []; for (let i = 0; i < n - 1; i++) { h.push(x[i + 1] - x[i]); d.push((Y[i + 1][j] - Y[i][j]) / h[i]); }
    for (let i = 1; i < n - 1; i++) { const a = d[i - 1], b = d[i]; if (a * b > 0) { const p = 2 * h[i] + h[i - 1], q = h[i] + 2 * h[i - 1]; D[i][j] = (p + q) / (p / a + q / b); } }
    D[0][j] = d[0]; D[n - 1][j] = d[n - 2];
  }
  return (P) => {
    P = clamp(P, x[0], x[n - 1]); let i = 0; while (i < n - 2 && x[i + 1] <= P) i++; const h = x[i + 1] - x[i], u = (P - x[i]) / h, u2 = u * u, u3 = u2 * u, a = 2 * u3 - 3 * u2 + 1, b = u3 - 2 * u2 + u, c = 3 * u2 - 2 * u3, e = u3 - u2, v = [];
    for (let j = 0; j < dim; j++) v.push(a * Y[i][j] + b * h * D[i][j] + c * Y[i + 1][j] + e * h * D[i + 1][j]);
    return { t: v[0], xray: v[1], cam: v.slice(2, 5), at: v.slice(5, 8), fov: v[8], shift: v.slice(9, 11) };
  };
}
const wide = curve(WIDE), narrow = curve(TALL);
const acts = [...document.querySelectorAll(".act")], copies = acts.map((a) => a.querySelector(".copy")), facts = [...$("facts").children], LAST = acts.length - 1;
let tops = [], W = 0, H = 0, tall = false, enter = 1;
function measure() { tops = acts.map((a) => a.offsetTop); tops.push(tops[LAST] + acts[LAST].offsetHeight - innerHeight); }
const position = () => { const y = scrollY; let i = 0; while (i < LAST && tops[i + 1] <= y) i++; return i + clamp((y - tops[i]) / (tops[i + 1] - tops[i])); };
const put = (e, o, y) => { if (e.o === o && e.y === y) return; e.o = o; e.y = y; e.style.opacity = o; e.style.transform = `translate3d(0, ${y}px, 0)`; e.style.visibility = o < .01 ? "hidden" : "visible"; e.inert = o < .3; };
function text(P) {
  copies.forEach((c, i) => {
    const x = P - i, a = i === 0 ? enter : smooth(clamp((x + (i === LAST ? .1 : 0)) / .16)), b = i === LAST ? 1 : 1 - smooth(clamp((x - (i === 0 ? .3 : .74)) / .16));
    put(c, Math.round(a * b * 1000) / 1000, Math.round((b - a) * 280) / 10);
  });
  const n = clamp(Math.floor((P - 3.14) / .2), 0, 2); facts.forEach((f, i) => { f.classList.toggle("on", i <= n); f.classList.toggle("now", i === n); });
}

/* ---------- Pictures instead of 3D ---------- */
const NAMES = ["station", "arrive", "plug", "charge", "ready"];
const nearest = (P) => P < .62 ? 0 : P < 1.95 ? 1 : P < 3.02 ? 2 : P < 3.95 ? 3 : 4;
// While the 3D (or only the car) is on its way, a picture of the same moment stands in its place.
function picture(P) {
  const real = S && (S.ready || P < .5), e = $("poster"), want = real || performance.now() - began < 700 && P < .5 ? "" : `img/${tall ? "tall/" : ""}${NAMES[nearest(P)]}-${theme}.webp`;
  if (S) root.classList.toggle("ready", !!real && drawn); if (want === shown) return; shown = want;
  if (!want) { e.classList.remove("on"); return; }
  if (e.getAttribute("src") === want) { if (e.complete) e.classList.add("on"); return; }
  e.classList.remove("on"); e.onload = () => { if (shown === want) { e.classList.add("on"); seen = true; } }; e.src = want;
}
let still = false, seen = false, drawn = false; const began = performance.now();
function shots() { if (still) acts.forEach((a, i) => { a.querySelector(".shot").src = `img/${NAMES[i]}-${theme}.webp`; }); }
function goStill() {
  if (still) return; still = true; root.classList.remove("live"); root.classList.add("still");
  acts.forEach((a, i) => { const m = new Image(1200, 675); m.className = "shot"; m.alt = ""; m.loading = i ? "lazy" : "eager"; a.append(m); });
  copies.forEach((c) => { c.removeAttribute("style"); c.inert = false; }); $("pct").textContent = 80; $("paints").style.display = "none"; $("poster").classList.remove("on"); shots();
}

/* ---------- 3D ---------- */
const phone = Math.min(screen.width, screen.height) < 700, calm = matchMedia("(prefers-reduced-motion: reduce)").matches, saver = navigator.connection && navigator.connection.saveData;
let pos = null, speed = 0, view = null, yaw = 0, yawTo = 0, wiggle = 0, awake = false, born = 0, last = 0, over = null, pointer = null, quiet = 0;
/* Smoothness. An even rhythm matters more than a high frame rate: a frame every 12 ms, always, looks better than 6, 24, 12, 6.
   So the page measures this graphics card once, picks the sharpness it can keep up with, and then draws every 1st, 2nd or 3rd
   refresh of the screen. When everything has come to rest, one last frame is drawn in full sharpness. */
let weak = false, ratio = 1, every = 1, tick = 0, beat = 16.7, sharp = false, idle = false, gaps = [], late = 0, loaded = 0; const beats = [];
const best = () => Math.min(devicePixelRatio || 1, phone ? 1.75 : 2, Math.sqrt((phone ? 1.4e6 : 4.2e6) / (W * H)));
/* Two measurements: the close-up and the see-through car are about twice as heavy as the other scenes, so each kind gets
   its own sharpness and the light scenes are not blurred because of the heavy ones. */
let load = null, plans = [1, 1], cut = 1;                   // load: [fixed ms, ms per unit of sharpness squared] for light and heavy scenes
const heavy = (P) => P > 1.75 && P < 3.95 ? 1 : 0;
function gauge(P, state) { S.set({ rise: 1, ...state }); S.view((tall ? narrow : wide)(P)); const a = S.cost(W, H, .6), b = S.cost(W, H, 1), k = Math.max(.1, (b - a) / (1 - .36)); return [Math.max(0, b - k), k]; }
function tune() { load = [gauge(1.2, { t: .39 }), gauge(2.6, { t: .745 })]; plan(); }
function plan() {
  if (!load) return; const top = best(), spare = weak ? 3 : 1;
  for (every = Math.max(1, Math.ceil(7.5 / beat)); beat * every < 34; every++) {      // the fastest rhythm that still leaves a sharp enough picture
    const room = (beat * every - spare) / 1.15; plans = load.map(([base, k]) => Math.sqrt(Math.max(0, room - base) / k)); if (plans[0] >= .95 && plans[1] >= .8 || beat * (every + 1) >= 34) break;
  }
  plans = plans.map((r) => clamp(r, .8, top)); use(pos || 0, true);
}
function use(P, force) { const r = Math.max(.8, Math.min(best(), plans[heavy(P)] * cut)); if (!force && Math.abs(r - ratio) < .02) return; ratio = r; S.resize(W, H, ratio); sharp = false; dirty = true; }
// At rest the picture is drawn finer than the screen itself, which smooths the last rough edges.
const finest = () => Math.max(ratio, Math.min((devicePixelRatio || 1) * 1.45, 2.4, Math.sqrt((phone ? 2.4e6 : 6.4e6) / (W * H))));
function resize() { const s = $("scene").getBoundingClientRect(); if (s.width && (Math.abs(s.width - W) > 1 || Math.abs(s.height - H) > 1)) { W = s.width; H = s.height; tall = W / H <= 1; if (S) { use(pos || 0, true); } } measure(); dirty = true; }
/* The car and the station turn a few degrees towards the pointer, together. It is the camera that moves around them,
   so nothing in the scene has to be worked out again and it costs no time. */
const LEAN = { x: 9 * Math.PI / 180, y: 3 * Math.PI / 180 }; let mx = 0, my = 0, toX = 0, toY = 0;
function lean(v) {
  if (Math.abs(mx) + Math.abs(my) < .0005) return v;
  const d = v.cam.map((c, i) => c - v.at[i]), a = -mx * LEAN.x, x = d[0] * Math.cos(a) + d[2] * Math.sin(a), z = d[2] * Math.cos(a) - d[0] * Math.sin(a), flat = Math.hypot(x, z), r = Math.hypot(flat, d[1]), up = clamp(Math.atan2(d[1], flat) + my * LEAN.y, .02, 1.5), k = r * Math.cos(up) / flat;
  return { ...v, cam: [v.at[0] + x * k, v.at[1] + r * Math.sin(up), v.at[2] + z * k] };
}
const percent = (x) => { x = String(Math.round(x)); if ($("pct").textContent !== x) $("pct").textContent = x; };
function draw(P, rise = 1) {
  view = lean((tall ? narrow : wide)(P));
  const aspect = W / H, grow = tall ? Math.max(.5 / aspect, clamp(aspect / .47, 1, 1.35)) : Math.max(1, 1.78 / aspect); let fov = view.fov; if (grow > 1) fov = 2 * Math.atan(Math.tan(fov * Math.PI / 360) * grow) * 180 / Math.PI;   // short or narrow screens see a little more of the scene
  percent(S.set({ t: view.t, xray: clamp(view.xray), yaw, wiggle, awake: awake && P < .9, rise })); S.view({ ...view, fov }); S.render(); if (!drawn) { drawn = true; dirty = true; }
}
function frame(now) {
  if (still) return; requestAnimationFrame(frame);
  // The screen's own rhythm (60, 120 or 165 times a second), measured only while nothing is being drawn: a busy card would falsify it.
  const refresh = now - (frame.t || now); frame.t = now; if (idle && refresh > 2 && refresh < 40 && beats.push(refresh) === 30) { const b = clamp(beats.sort((x, y) => x - y)[12], 4, 17.5); beats.length = 0; if (Math.abs(b / beat - 1) > .12) { beat = b; plan(); } }
  if (++tick % every) return;                                                     // keep the rhythm: skip this refresh of the screen
  const raw = now - last, dt = clamp(raw, 1, 50) / 1000; last = now;
  // The story follows the scroll like something with weight: a damped spring, so wheel notches melt into one movement.
  const goal = position(); if (pos === null) { pos = goal; speed = 0; }
  const w0 = 5.2, x = pos - goal, tmp = (speed + w0 * x) * dt, e = Math.exp(-w0 * dt); speed = (speed - w0 * tmp) * e; pos = goal + (x + tmp) * e; speed = clamp(speed, -3, 3);
  let moving = Math.abs(pos - goal) > .00008 || Math.abs(speed) > .0005; if (!moving) { pos = goal; speed = 0; }
  const P = pos, k = 1 - Math.pow(.004, dt), rise = smooth(clamp((now - born) / 1200)); enter = smooth(clamp((now - began - 250) / 550));
  const turn = P < 2 ? yawTo * (1 - smooth(clamp(P - 1))) : 0; if (Math.abs(turn - yaw) > .0004) { yaw += (turn - yaw) * k; moving = true; }
  if (Math.abs(toX - mx) + Math.abs(toY - my) > .004) { const l = 1 - Math.pow(.012, dt); mx += (toX - mx) * l; my += (toY - my) * l; moving = true; }
  const w = over === "plug" ? Math.sin(now / 150) : 0; if (Math.abs(w - wiggle) > .002) { wiggle += (w - wiggle) * .2; moving = true; }
  if (S && S.paintStep(1 - Math.pow(.006, dt))) moving = true;
  quiet = moving ? 0 : quiet + raw;
  if (S && rise < 1) moving = true;
  idle = !moving && !dirty && enter >= 1 && sharp;
  if (!moving && !dirty && enter >= 1) {
    if (S && !S.busy && !sharp && quiet > 160) { sharp = true; S.resize(W, H, finest()); S.render(); }
    return;
  }
  dirty = false; text(P); picture(P); const n = $("word"); n.style.opacity = 1 - clamp(P / .8); n.style.transform = `translate3d(${-P * 9}vw, 0, 0)`; n.classList.toggle("loud", now - began < 450 && P < .3);
  if (!S) { percent(30 + 50 * clamp(((tall ? narrow : wide)(P).t - .75) / .25)); if (now - began < 1500) dirty = true; return; }
  if (S.busy) { dirty = true; return; }                                          // the car is being prepared: the last picture stays for a moment
  use(P); if (sharp) { sharp = false; S.resize(W, H, ratio); }
  draw(P, rise); tip(P);
  // Still late, for example on battery? Draw fewer pixels, then fewer frames, and in the end show pictures.
  if (loaded && now - loaded > 1500 && moving && raw < 400) { gaps.push(raw); if (gaps.length === 40) { const g = gaps.sort((x, y) => x - y), slow = g[30] > beat * every * 1.45; gaps = []; if (!slow) late = Math.max(0, late - 1); else if (++late > 1) { late = 0; if (ratio > .82) { cut *= .86; use(P); } else if (beat * (every + 1) < 34) every++; else if (g[20] > 75) goStill(); } } }
}
function tip(P) {
  const e = $("tip"), show = S && P < .9 && over === "plug"; e.classList.toggle("on", !!show); if (!show) return;
  const [x, y] = S.project("plug"); e.textContent = T[lang].plug; e.style.transform = `translate(${clamp(x - e.offsetWidth - 26, 12, W - e.offsetWidth - 12)}px, ${y - 18}px)`;
}
function point(e) {
  if (!S || still) return; const x = e.clientX / W * 2 - 1, y = 1 - e.clientY / H * 2, P = pos || 0;
  if (e.pointerType === "mouse") { toX = clamp(x, -1, 1); toY = clamp(y, -1, 1); }
  if (P < .9) { const o = S.hit(x, y); if (o !== over) { over = o; dirty = true; } const a = o === "screen"; if (a !== awake) { awake = a; dirty = true; } }
  else if (over) { over = null; awake = false; dirty = true; }
}
addEventListener("pointermove", (e) => { if (pointer && e.pointerType !== "mouse" && pos < .9) { yawTo = clamp(pointer.yaw + (e.clientX - pointer.x) / W * 1.6, -.7, .6); dirty = true; } else point(e); }, { passive: true });
addEventListener("pointerdown", (e) => { if (e.pointerType !== "mouse") { pointer = { x: e.clientX, yaw: yawTo }; point(e); } }, { passive: true });
["pointerup", "pointercancel"].forEach((n) => addEventListener(n, () => { pointer = null; }, { passive: true }));
document.documentElement.addEventListener("pointerleave", () => { toX = toY = 0; });      // back to the middle when the pointer leaves the page
addEventListener("resize", resize);

// Built-in graphics cards (most laptops draw the browser with one, even next to a big card) get a lighter picture.
function weakCard() {
  const g = document.createElement("canvas").getContext("webgl"); if (!g) return true; const e = g.getExtension("WEBGL_debug_renderer_info"), n = e ? g.getParameter(e.UNMASKED_RENDERER_WEBGL) : ""; const x = g.getExtension("WEBGL_lose_context"); if (x) x.loseContext();
  return /Intel|UHD|Iris|Radeon\(TM\) (Graphics|Vega|[4-8]\d0M)|Vega \d|SwiftShader|Basic Render|llvmpipe|Mali|Adreno \(TM\) [3-6]\d\d|PowerVR/i.test(n) && !/Radeon RX|Arc\(TM\) [AB]\d/i.test(n);
}
async function start3D() {
  weak = weakCard(); const line = navigator.connection || {}, small = phone || weak || line.downlink < 4 || /2g|3g/.test(line.effectiveType || "");
  const file = fetch(small ? "models/car-phone.glb" : "models/car-desk.glb").then((r) => { if (!r.ok) throw new Error("model " + r.status); return r.arrayBuffer(); }); file.catch(() => {});   // on its way together with the code, not after it
  const rhythm = new Promise((done) => { const g = []; let l = 0; const f = (n) => { if (l) g.push(n - l); l = n; if (g.length < 14) requestAnimationFrame(f); else done(clamp(g.sort((x, y) => x - y)[4], 4, 17.5)); }; requestAnimationFrame(f); setTimeout(() => done(16.7), 600); });
  const { createScene } = await import("./scene.js?v=6"); beat = await rhythm; if (still) return;
  const scene = await createScene($("scene"), { phone, weak }); scene.setLabels(T[lang]); scene.theme(theme); scene.setPaint(picked || AUTO[theme], true); scene.resize(W, H, ratio); scene.view((tall ? narrow : wide)(0)); scene.set({ t: 0 }); await scene.prepare(); if (still) return;
  $("scene").addEventListener("webglcontextlost", goStill); S = scene; look(true); born = performance.now() - (seen ? 1e4 : 0); dirty = true;    // the station rises, unless its picture is already there
  document.fonts.ready.then(() => document.fonts.load("800 92px Manrope", "kosmic")).then(() => { S.letters(); dirty = true; });
  const rest = () => new Promise((r) => { const t = performance.now(); (function look() { if (quiet > 180 && enter >= 1 || performance.now() - t > 2500) r(); else setTimeout(look, 60); })(); });
  await S.loadCar(file, rest); tune(); draw(pos || 0); S.free(); loaded = performance.now(); dirty = true;
}
words(); look(true); root.classList.add("live"); resize();
if (calm || saver || !window.WebGL2RenderingContext) goStill();
else { last = performance.now(); requestAnimationFrame(frame); start3D().catch((e) => { console.error(e); goStill(); }); }
if (/^(localhost|127\.)/.test(location.hostname)) window.__k = {      // for checking the page: __k.at(2.7) jumps to a moment of the story
  at: (p) => { const i = Math.min(LAST, Math.floor(p)); measure(); scrollTo(0, Math.round(tops[i] + (tops[i + 1] - tops[i]) * (p - i))); pos = null; dirty = true; }, get P() { return pos === null ? position() : pos; }, get S() { return S; }, get state() { return { still, ratio, every, beat, weak, plans, cur: view, ready: S && S.ready }; }
};
