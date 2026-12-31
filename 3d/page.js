/* The 3D story of the home page (index.html): scroll moves the story, the pointer turns the station.
   The text and pictures come first and the 3D takes over from the pictures as soon as it has loaded.
   The page works without the 3D too: with motion switched off, data saver or an old phone it shows pictures instead. */

const $ = (id) => document.getElementById(id), root = document.documentElement;
// The language, the theme and the menu belong to the whole website: js/site.js. Pictures and models lie next to this file.
const SITE = window.SITE, file = (path) => new URL(path, import.meta.url).href;

/* ---------- Words ---------- */
const T = {
  ru: { w1: "Карта зарядок", w1p: "Где свободно прямо сейчас и сколько ехать", w2: "Водителям", w2p: "Бронь, оплата и разъёмы", w3: "Партнёрам", w3p: "Для станций и кафе",
    paint: "Цвет машины", h1: "Свободная зарядка рядом", p1: "Карта зарядок Ташкента: видно, где свободно, что подходит вашей машине и как доехать.", find: "Найти зарядку", own: "Владельцам станций",
    h2: "Едете туда, где свободно", p2: "Статус видно до выезда. Если зарядка занята, забронируйте её: она будет ждать вас 15 минут.", h3: "Подключите кабель", p3: "Снимите его со станции и вставьте в машину.", hs: "Наведите телефон", ps: "Отсканируйте QR-код на станции, и зарядка начнётся сама.", h6: "80%.<br>Можно ехать", p6: "Кабель на месте, и станция снова свободна для следующего.",
    scan: "Сканируйте код", thanks: "Хорошей дороги!", left: (n) => "100% через " + n + " мин", sum: "сум", now: "сейчас",
    notes: ["Разъём GB/T ждёт вас 15 минут", "Зарядка началась: 120 кВт", "Батарея 80%. Можно ехать", "Чек: 37,5 кВт·ч. Хорошей дороги!"], h4: "Следите с телефона",
    f1: "<b>Быстрая, DC.</b> Ток идёт сразу в батарею, поэтому хватает короткой остановки.", f2: "<b>Обычная, AC.</b> Заряжает медленнее и удобна на долгой стоянке.", f3: "<b>После 80%</b> скорость падает. Так батарея служит дольше.",
    h5: "Подойдёт вашей машине", p5: "BYD, Zeekr, Kia, Hyundai, Tesla и другие. Разъёмы GB/T, CCS2, Type 2 и CHAdeMO.", model: "3D-модель машины:", changed: "изменена",
    free: "Свободно", hello: "Привет!", spec: "120 кВт · GB/T", charging: "Заряжаем", kwh: (n) => n.replace(".", ",") + " кВт·ч", plug: "GB/T, до 120 кВт", names: { graphite: "Графит", white: "Белый", blue: "Синий", green: "Тёмно-зелёный", sand: "Песочный" } },
  uz: { w1: "Stansiyalar xaritasi", w1p: "Hozir qayer boʻsh va qancha yoʻl", w2: "Haydovchilarga", w2p: "Bron, toʻlov va ulagichlar", w3: "Hamkorlarga", w3p: "Stansiyalar va kafelar uchun",
    paint: "Avtomobil rangi", h1: "Yaqin atrofda boʻsh stansiya", p1: "Toshkent quvvatlash xaritasi: qayer boʻsh, avtomobilingizga nima mos va qanday borish koʻrinib turadi.", find: "Stansiya topish", own: "Stansiya egalariga",
    h2: "Boʻsh joyga borasiz", p2: "Holati yoʻlga chiqishdan oldin koʻrinadi. Band boʻlsa, bron qiling: u sizni 15 daqiqa kutadi.", h3: "Kabelni ulang", p3: "Uni stansiyadan olib, avtomobilga ulang.", hs: "Telefonni tuting", ps: "Stansiyadagi QR kodni skanerlang, quvvatlash oʻzi boshlanadi.", h6: "80%.<br>Yoʻlga chiqing", p6: "Kabel joyida, stansiya keyingi haydovchi uchun yana boʻsh.",
    scan: "Kodni skanerlang", thanks: "Oq yoʻl!", left: (n) => "100% " + n + " daqiqada", sum: "soʻm", now: "hozir",
    notes: ["GB/T ulagichi sizni 15 daqiqa kutadi", "Quvvatlash boshlandi: 120 kVt", "Batareya 80%. Yoʻlga chiqish mumkin", "Chek: 37,5 kVt·soat. Oq yoʻl!"], h4: "Telefondan kuzating",
    f1: "<b>Tez, DC.</b> Tok toʻgʻridan-toʻgʻri batareyaga boradi, qisqa toʻxtash yetarli.", f2: "<b>Oddiy, AC.</b> Sekinroq quvvatlaydi, uzoq turganda qulay.", f3: "<b>80% dan keyin</b> tezlik pasayadi. Shunda batareya uzoqroq xizmat qiladi.",
    h5: "Avtomobilingizga mos", p5: "BYD, Zeekr, Kia, Hyundai, Tesla va boshqalar. GB/T, CCS2, Type 2 va CHAdeMO ulagichlari.", model: "Avtomobilning 3D modeli:", changed: "oʻzgartirilgan",
    free: "Boʻsh", hello: "Salom!", spec: "120 kVt · GB/T", charging: "Quvvatlanmoqda", kwh: (n) => n.replace(".", ",") + " kVt·soat", plug: "GB/T, 120 kVt gacha", names: { graphite: "Grafit", white: "Oq", blue: "Koʻk", green: "Toʻq yashil", sand: "Qum rang" } },
  en: { w1: "Charger map", w1p: "What is free right now and how far it is", w2: "For drivers", w2p: "Booking, payment and connectors", w3: "For partners", w3p: "For stations and cafés",
    paint: "Car colour", h1: "A free charger nearby", p1: "Tashkent's charger map: see what is free, what fits your car and how to get there.", find: "Find a charger", own: "For station owners",
    h2: "Drive to one that's free", p2: "You see the status before you leave. If it is busy, book it and it waits for you for 15 minutes.", h3: "Plug in the cable", p3: "Take it from the station and put it into the car.", hs: "Point your phone", ps: "Scan the QR code on the station and charging starts by itself.", h6: "80%.<br>Ready to go", p6: "The cable is back in place and the station is free for the next driver.",
    scan: "Scan the code", thanks: "Safe travels!", left: (n) => "100% in " + n + " min", sum: "so'm", now: "now",
    notes: ["The GB/T connector is held for you for 15 minutes", "Charging started: 120 kW", "Battery at 80%. Ready to go", "Receipt: 37.5 kWh. Safe travels!"], h4: "Follow it on your phone",
    f1: "<b>Fast, DC.</b> The current goes straight to the battery, so a short stop is enough.", f2: "<b>Regular, AC.</b> Slower, and handy while you are parked for long.", f3: "<b>After 80%</b> it slows down. That keeps the battery healthy for longer.",
    h5: "It fits your car", p5: "BYD, Zeekr, Kia, Hyundai, Tesla and others. GB/T, CCS2, Type 2 and CHAdeMO connectors.", model: "3D car model:", changed: "changed",
    free: "Free", hello: "Hello!", spec: "120 kW · GB/T", charging: "Charging", kwh: (n) => n + " kWh", plug: "GB/T, up to 120 kW", names: { graphite: "Graphite", white: "White", blue: "Blue", green: "Dark green", sand: "Sand" } }
};
for (const l in T) T[l].title = T[l].h1;
let lang = SITE.lang;
let S = null, loaded = 0, dirty = true, theme = SITE.theme;
// The app's own screens for the phone in the story, in the visitor's language and theme. SPOTS: where the live numbers go.
const SPOTS = {"dark-ru":{"ring":[220,291],"row":554,"ink":"rgb(242, 238, 231)","track":"rgb(54, 50, 45)","soft":"rgb(154, 146, 136)"},"light-uz":{"ring":[220,291],"row":554,"ink":"rgb(10, 10, 10)","track":"rgb(232, 232, 237)","soft":"rgb(110, 110, 115)"},"light-ru":{"ring":[220,291],"row":554,"ink":"rgb(10, 10, 10)","track":"rgb(232, 232, 237)","soft":"rgb(110, 110, 115)"},"dark-en":{"ring":[220,291],"row":554,"ink":"rgb(242, 238, 231)","track":"rgb(54, 50, 45)","soft":"rgb(154, 146, 136)"},"light-en":{"ring":[220,291],"row":554,"ink":"rgb(10, 10, 10)","track":"rgb(232, 232, 237)","soft":"rgb(110, 110, 115)"},"dark-uz":{"ring":[220,291],"row":554,"ink":"rgb(242, 238, 231)","track":"rgb(54, 50, 45)","soft":"rgb(154, 146, 136)"}}/*spots*/;
async function appScreens() {
  if (!S) return; const n = `${theme}-${lang}`, get = (k) => new Promise((ok, no) => { const i = new Image(); i.onload = () => (i.decode ? i.decode().then(() => ok(i), () => ok(i)) : ok(i)); i.onerror = no; i.src = file(`app/${k}-${n}.webp`); });
  try { const [scan, charge] = await Promise.all([get("scan"), get("charge")]); if (n === `${theme}-${lang}`) { S.screens({ scan, charge, pos: SPOTS[n] }); dirty = true; } } catch (e) { /* the story works without the phone */ }
}
function words() {
  const t = T[lang];
  $("paints").querySelectorAll("button").forEach((b) => { b.setAttribute("aria-label", t.names[b.dataset.paint]); b.title = t.names[b.dataset.paint]; });
  $("notes").innerHTML = t.notes.map((n) => `<div class="note"><span class="face">${LOGO.mark(34)}</span><span class="msg"><b>Kosmic<i>${t.now}</i></b>${n}</span></div>`).join("");
  if (S) { S.setLabels(t); if (loaded) appScreens(); } dirty = true;
}
SITE.on((what) => { if (what === "lang") { lang = SITE.lang; words(); } else { theme = SITE.theme; look(); } });

/* ---------- Theme and paint: each theme has its own car until the visitor picks a colour ---------- */
const AUTO = { dark: "white", light: "graphite" };
let picked = null, shown = null;                                    // shown: the picture standing in for the 3D
const HEX = { graphite: "#4B5058", white: "#F1F2F4", blue: "#4F70BD", green: "#1F4A3A", sand: "#B9A88C" };
$("paints").innerHTML = Object.keys(HEX).map((p) => `<button type="button" role="radio" data-paint="${p}" style="--c:${HEX[p]}"><i></i></button>`).join("");
function look(now) {
  const p = picked || AUTO[theme]; $("paints").querySelectorAll("button").forEach((b) => b.setAttribute("aria-checked", String(b.dataset.paint === p)));
  if (S) { S.theme(theme); S.setPaint(p, now); if (loaded) appScreens(); } dirty = true; shots(); shown = null;
}
$("paints").addEventListener("click", (e) => { const b = e.target.closest("[data-paint]"); if (b) { picked = b.dataset.paint; look(); } });

/* ---------- The story: P runs from 0 to 7, one unit per section ---------- */
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), smooth = (x) => x * x * (3 - 2 * x);
const WIDE = [ // P, t, xray, scan, go, camera, looks at, fov, shift of the picture (part of the screen)
  [0, 0, 0, 0, 0, [6.6, 1.35, -2.0], [1.4, 1.0, -3.1], 31, [.2, .04]],
  [.35, 0, 0, 0, 0, [6.5, 1.2, -1.2], [1.3, .95, -3.2], 32, [.2, .04]],
  [.85, .05, 0, 0, 0, [4.7, .72, 3.0], [.55, .85, -4.2], 34, [.14, .06]],
  [1.2, .2, 0, 0, 0, [4.2, .62, 4.3], [.35, .74, -2.6], 36, [.12, .1]],
  [1.6, .4, 0, 0, 0, [5.7, .95, 1.6], [.1, .66, -1.3], 36, [.08, .15]],
  [1.92, .435, 0, 0, 0, [6.3, 1.36, -2.7], [.35, .62, -1.7], 35, [.08, .155]],
  [2.35, .66, 0, 0, 0, [4.4, 1.2, -3.3], [1.03, .62, -2.03], 33, [.12, .17]],
  [2.62, .75, 0, 0, 0, [4.0, 1.12, -3.2], [1.05, .62, -2.05], 32, [.125, .17]],
  [2.88, .751, 0, .02, 0, [3.75, 1.3, -2.8], [1.4, 1.05, -2.7], 31, [.15, .09]],
  [3.2, .752, 0, 1, 0, [3.35, 1.52, -2.42], [1.75, 1.42, -3.06], 30, [.17, .01]],
  [3.42, .756, 0, 1, 0, [3.3, 1.51, -2.44], [1.75, 1.42, -3.06], 30, [.17, .01]],
  [3.72, .77, 0, 1, 0, [3.35, 1.52, -2.4], [1.75, 1.42, -3.06], 30, [.17, .01]],
  [3.94, .785, .02, 0, 0, [5.8, 2.2, -1.8], [1.15, .85, -2.45], 34, [.2, .05]],
  [4.2, .82, 1, 0, 0, [9.0, 3.1, -1.0], [.5, .47, -1.85], 35, [.2, .05]],
  [4.74, 1, 1, 0, 0, [9.3, 3.35, -.1], [.4, .45, -1.85], 35, [.2, .04]],
  [5.05, 1, 0, 0, 0, [9.2, 1.9, .9], [.35, .6, -1.77], 35, [.2, .07]],
  [5.62, 1, 0, 0, 0, [8.9, 1.8, .6], [.4, .62, -1.8], 35, [.195, .07]],
  [5.92, 1, 0, 0, .16, [7.4, 1.35, -4.2], [.75, .66, -2.0], 34, [.2, .09]],
  [6.24, 1, 0, 0, .46, [4.7, .98, -7.9], [.75, .72, -1.4], 36, [.2, .08]],
  [6.42, 1, 0, 0, .72, [4.0, .98, -8.1], [1.0, .8, .4], 36, [.2, .07]],
  [6.64, 1, 0, 0, 1, [4.5, 1.1, -7.4], [1.2, .9, -1.6], 34, [.2, .05]],
  [7, 1, 0, 0, 1, [6.6, 1.35, -2.4], [1.4, 1.0, -3.1], 31, [.2, .04]]
];
const TALL = [
  [0, 0, 0, 0, 0, [7.4, 1.35, -1.9], [1.5, 1.0, -3.1], 40, [0, .22]],
  [.35, 0, 0, 0, 0, [7.2, 1.25, -1.0], [1.4, .95, -3.1], 41, [0, .22]],
  [.85, .05, 0, 0, 0, [4.6, .95, 4.6], [.75, .9, -4.0], 42, [0, .17]],
  [1.2, .2, 0, 0, 0, [4.0, .9, 5.8], [.6, .75, -2.6], 43, [0, .16]],
  [1.6, .4, 0, 0, 0, [6.6, 1.4, 2.6], [.55, .62, -1.6], 46, [0, .15]],
  [1.92, .435, 0, 0, 0, [7.3, 1.9, -4.4], [.7, .57, -2.0], 45, [0, .15]],
  [2.35, .66, 0, 0, 0, [5.9, 1.5, -4.2], [1.03, .6, -2.27], 41, [0, .16]],
  [2.62, .75, 0, 0, 0, [5.4, 1.36, -3.9], [1.02, .6, -2.2], 40, [0, .16]],
  [2.88, .751, 0, .02, 0, [4.6, 1.5, -3.0], [1.4, 1.1, -2.8], 38, [0, .15]],
  [3.2, .752, 0, 1, 0, [4.15, 1.5, -2.08], [1.75, 1.4, -3.06], 36, [0, .15]],
  [3.42, .756, 0, 1, 0, [4.05, 1.49, -2.12], [1.75, 1.4, -3.06], 36, [0, .15]],
  [3.72, .77, 0, 1, 0, [4.15, 1.5, -2.05], [1.75, 1.4, -3.06], 36, [0, .15]],
  [3.96, .785, .02, 0, 0, [5.4, 2.6, .4], [.9, .8, -2.0], 40, [.015, .16]],
  [4.25, .82, 1, 0, 0, [6.6, 4.5, 5.2], [.35, .32, -1.05], 42, [.03, .17]],
  [4.74, 1, 1, 0, 0, [5.8, 5.1, 6.9], [.3, .3, -.9], 42, [.03, .165]],
  [5.05, 1, 0, 0, 0, [6.0, 2.6, 7.5], [.35, .48, -.9], 41, [.03, .125]],
  [5.62, 1, 0, 0, 0, [6.4, 2.4, 6.6], [.35, .5, -1.0], 41, [.03, .12]],
  [5.92, 1, 0, 0, .16, [7.8, 1.9, -4.2], [.8, .6, -2.1], 43, [0, .18]],
  [6.24, 1, 0, 0, .46, [5.2, 1.3, -9.2], [.75, .7, -1.0], 43, [0, .2]],
  [6.42, 1, 0, 0, .72, [4.2, 1.3, -9.6], [.9, .8, 1.5], 43, [0, .2]],
  [6.64, 1, 0, 0, 1, [4.7, 1.35, -8.4], [1.3, .9, -1.2], 42, [0, .21]],
  [7, 1, 0, 0, 1, [7.4, 1.35, -2.4], [1.5, 1.0, -3.1], 40, [0, .22]]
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
    return { t: v[0], xray: v[1], scan: v[2], go: v[3], cam: v.slice(4, 7), at: v.slice(7, 10), fov: v[10], shift: v.slice(11, 13) };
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
    const x = P - i, a = i === 0 ? enter : smooth(clamp((x + [0, .16, 0, 0, -.12, 0, .06][i]) / .14)), b = i === LAST ? 1 : 1 - smooth(clamp((x - (i === 0 ? .3 : i === 5 ? .7 : .76)) / .14));
    put(c, Math.round(a * b * 1000) / 1000, Math.round((b - a) * 280) / 10);
  });
  const n = clamp(Math.floor((P - 4.14) / .2), 0, 2); facts.forEach((f, i) => { f.classList.toggle("on", i <= n); f.classList.toggle("now", i === n); });
}

/* ---------- Pictures instead of 3D ---------- */
const NAMES = ["station", "arrive", "plug", "scan", "charge", "ready", "leave"];
const nearest = (P) => P < .62 ? 0 : P < 1.95 ? 1 : P < 2.95 ? 2 : P < 3.95 ? 3 : P < 4.95 ? 4 : P < 5.9 ? 5 : P < 6.6 ? 6 : 0;
const TAKEN = [0, 1.3, 2.7, 3.4, 4.5, 5.3, 6.3];                            // the moment each picture was taken
// Puts a picture exactly where the 3D will draw the same thing, so that the change from one to the other cannot be seen.
function place(i) {
  if (!W) return; const a = W / H, own = tall ? 640 / 1385 : 16 / 9, iw = tall ? Math.max(W, H * own) : Math.min(W, H * own), ih = iw / own, v = (tall ? narrow : wide)(TAKEN[i]), s = H / grow(a) / (ih / grow(own));
const w = s * iw, h = s * ih, px = (x) => x.toFixed(1) + "px";
  Object.assign($("poster").style, { width: px(w), height: px(h), left: px((.5 + v.shift[0]) * (W - w)), top: px((.5 + v.shift[1]) * (H - h)), right: "auto", bottom: "auto", margin: 0, maxWidth: "none" });
}
/* The opening: the bright name, then the picture of the station while the name steps back. The 3D and the car are prepared
   behind the picture, where nobody sees the half-finished frames, and take its place once everything is ready. */
let opened = false, open; const onStage = new Promise((r) => { open = r; });
const LOADER = window.LOADER || { on: false, to() {}, end() {} };      // the opening screen (index.html), where there is one
function reveal(e, want) {
  const show = () => { if (shown === want) { e.classList.add("on"); quieten(); } };
  if (opened) show(); else window.wordsIn.then((t) => setTimeout(show, Math.max(0, t + 650 - performance.now())));          // the name has its moment first
}
function quieten() { if (opened) return; opened = true; $("word").classList.remove("loud"); setTimeout(open, 450); }
setTimeout(quieten, 3000); if (LOADER.on) { quieten(); open(); }           // behind the opening screen nothing has to wait its turn
function picture(P) {
  const real = !!loaded, e = $("poster"), i = nearest(P), want = real ? "" : file(`img/${tall ? "tall/" : ""}${NAMES[i]}-${theme}.webp`);
  root.classList.toggle("ready", real && drawn); if (want === shown) return; shown = want; if (want) place(i);
  if (!want) { e.classList.remove("on"); return; }
  if (e.getAttribute("src") === want) { if (e.complete) reveal(e, want); return; }
  e.classList.remove("on"); e.onload = () => reveal(e, want); e.src = want;
}
let still = false, drawn = false; const began = performance.now();
function shots() { if (still) acts.forEach((a, i) => { a.querySelector(".shot").src = file(`img/${NAMES[i]}-${theme}.webp`); }); }
function goStill() {
  if (still) return; still = true; LOADER.end(); root.classList.remove("live"); root.classList.add("still");
  acts.forEach((a, i) => { const m = new Image(1200, 675); m.className = "shot"; m.alt = ""; m.loading = i ? "lazy" : "eager"; a.append(m); });
  copies.forEach((c) => { c.removeAttribute("style"); c.inert = false; }); $("pct").textContent = 80; $("paints").style.display = "none"; $("poster").classList.remove("on"); shots();
}

/* ---------- 3D ---------- */
const phone = Math.min(screen.width, screen.height) < 700, calm = matchMedia("(prefers-reduced-motion: reduce)").matches, saver = navigator.connection && navigator.connection.saveData;
let pos = null, speed = 0, view = null, yaw = 0, yawTo = 0, wiggle = 0, awake = false, last = 0, over = null, pointer = null, quiet = 0;
/* Smoothness. An even rhythm matters more than a high frame rate: a frame every 12 ms, always, looks better than 6, 24, 12, 6.
   So the page measures this graphics card once, picks the sharpness it can keep up with, and then draws every 1st, 2nd or 3rd
   refresh of the screen. When everything has come to rest, one last frame is drawn in full sharpness. */
let weak = false, ratio = 1, every = 1, beat = 16.7, sharp = false, idle = false, gaps = [], late = 0; const beats = [];
// Up to one and a half times finer than the screen, also in motion: thin seams and reflections flicker otherwise.
const best = () => Math.min((devicePixelRatio || 1) * 1.5, phone ? 2 : 2.4, Math.sqrt((phone ? 1.8e6 : 6.4e6) / (W * H)));
/* Two measurements: the close-up and the see-through car are about twice as heavy as the other scenes, so each kind gets
   its own sharpness and the light scenes are not blurred because of the heavy ones. */
let load = null, plans = [1, 1], cut = 1;                   // load: [fixed ms, ms per unit of sharpness squared] for light and heavy scenes
const heavy = (P) => P > 2 && P < 4.95 || P > 5.9 && P < 6.5 ? 1 : 0;
function gauge(P, state) { S.set(state); S.view((tall ? narrow : wide)(P)); const a = S.cost(W, H, .6), b = S.cost(W, H, 1), k = Math.max(.1, (b - a) / (1 - .36)); return [Math.max(0, b - k), k]; }
function tune() { load = [gauge(1.2, { t: .39 }), gauge(2.6, { t: .745 })]; plan(); }
function plan() {
  if (!load) return; const top = best(), spare = weak ? 3 : 1, fit = (ms) => load.map(([base, k]) => Math.sqrt(Math.max(0, (ms - spare) / 1.15 - base) / k));
  for (every = Math.max(1, Math.ceil(7.5 / beat)); ; every++) {                     // down to 55 frames a second a finer picture is worth more than a faster one
    const now = beat * every, next = now + beat; plans = fit(now); if (Math.min(...plans) >= top) break;
    if (next > 18.6) { plans = fit(Math.max(now, 16.7)); if (plans[0] >= .8 && plans[1] >= .66 || next >= 34) break; }
  }
  plans = plans.map((r) => clamp(r, .75, top)); use(pos || 0, true);
}
function use(P, force) { const r = Math.max(.75, Math.min(best(), plans[heavy(P)] * cut)); if (!force && Math.abs(r - ratio) < .02) return; ratio = r; S.resize(W, H, ratio); sharp = false; dirty = true; }
// At rest the picture is drawn finer than the screen itself, which smooths the last rough edges.
const finest = () => Math.max(ratio, Math.min((devicePixelRatio || 1) * 1.5, 2.4, Math.sqrt((phone ? 2.4e6 : 6.4e6) / (W * H))));
function resize() { const s = $("scene").getBoundingClientRect(); if (s.width && (Math.abs(s.width - W) > 1 || Math.abs(s.height - H) > 1)) { W = s.width; H = s.height; tall = W / H <= 1; if (S) { use(pos || 0, true); } if (!loaded) place(nearest(pos || 0)); } measure(); dirty = true; }
/* The car and the station turn a few degrees towards the pointer, together. It is the camera that moves around them,
   so nothing in the scene has to be worked out again and it costs no time. */
const LEAN = { x: 9 * Math.PI / 180, y: 3 * Math.PI / 180 }; let mx = 0, my = 0, toX = 0, toY = 0;
function lean(v) {
  if (Math.abs(mx) + Math.abs(my) < .0005) return v;
  const d = v.cam.map((c, i) => c - v.at[i]), a = -mx * LEAN.x, x = d[0] * Math.cos(a) + d[2] * Math.sin(a), z = d[2] * Math.cos(a) - d[0] * Math.sin(a), flat = Math.hypot(x, z), r = Math.hypot(flat, d[1]), up = clamp(Math.atan2(d[1], flat) + my * LEAN.y, .02, 1.5), k = r * Math.cos(up) / flat;
  return { ...v, cam: [v.at[0] + x * k, v.at[1] + r * Math.sin(up), v.at[2] + z * k] };
}
const percent = (x) => { x = String(Math.round(x)); if ($("pct").textContent !== x) $("pct").textContent = x; };
// Where to hold the phone so that it takes the right part of the picture: [across, down, height], as parts of the screen.
function hold(v, fov, aspect) {
  const [sx, sy, big] = tall ? [.75, .745, .36] : [.86, .545, .74], T = Math.tan(fov * Math.PI / 360), d = .163 / (2 * T * big), n = (a) => { const l = Math.hypot(...a); return a.map((x) => x / l); };
  const f = n(v.at.map((x, i) => x - v.cam[i])), r = n([-f[2], 0, f[0]]), u = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]], x = (sx - .5 - v.shift[0]) * 2 * T * aspect * d, y = (.5 + v.shift[1] - sy) * 2 * T * d;
  return { eye: v.cam, pos: v.cam.map((c, i) => c + f[i] * d + r[i] * x + u[i] * y) };
}
// It stays in your hand when you lean with the mouse, and only drifts a little.
function held(a, b, fov, aspect) { const x = hold(a, fov, aspect), y = hold(b, fov, aspect); return { eye: b.cam, pos: y.pos.map((v, i) => v + (x.pos[i] - v) * -.07) }; }
// Short or narrow screens see a little more of the scene.
const grow = (aspect) => tall ? Math.max(.5 / aspect, clamp(aspect / .47, 1, 1.35)) : Math.max(1, 1.78 / aspect);
function draw(P) {
  const plain = (tall ? narrow : wide)(P); view = lean(plain);
  const aspect = W / H, fov = 2 * Math.atan(Math.tan(view.fov * Math.PI / 360) * grow(aspect)) * 180 / Math.PI;
  percent(S.set({ t: view.t, xray: clamp(view.xray), scan: clamp(view.scan), go: clamp(view.go), time: performance.now() / 1000 % 1000, hold: plain.scan > .001 ? held(plain, view, fov, aspect) : null, yaw, wiggle, awake: awake && P < .9 })); S.view({ ...view, fov }); S.render(); if (!drawn) { drawn = true; dirty = true; }
}
// Messages like the ones the bot sends, each at its moment of the story.
const WHEN = [[.95, 1.72], [3.6, 4.12], [4.78, 5.5], [6.42, 9]];
function notes(P) { [...$("notes").children].forEach((e, i) => e.classList.toggle("on", P > WHEN[i][0] && P < WHEN[i][1])); }
function frame(now) {
  if (still) return; requestAnimationFrame(frame);
  // The screen's own rhythm (60, 120 or 165 times a second), measured only while nothing is being drawn: a busy card would falsify it.
  const refresh = now - (frame.t || now); frame.t = now; if (idle && refresh > 2 && refresh < 40 && beats.push(refresh) === 30) { const b = clamp(beats.sort((x, y) => x - y)[12], 4, 17.5); beats.length = 0; if (Math.abs(b / beat - 1) > .12) { beat = b; plan(); } }
  // Keep the rhythm: skip this refresh. By the clock, not by counting: many laptops change the speed of the screen all the time.
  if (now - last < beat * (every - .5)) return;
  if (loaded && scrollY > tops[LAST + 1] + innerHeight) { last = now; idle = true; return; }      // the scene is out of sight, under the rest of the page
  const raw = now - last, dt = clamp(raw, 1, 50) / 1000; last = now;
  // The story follows the scroll like something with weight: a damped spring, so wheel notches melt into one movement.
  const goal = position(); if (pos === null) { pos = goal; speed = 0; }
  const w0 = 5.2, x = pos - goal, tmp = (speed + w0 * x) * dt, e = Math.exp(-w0 * dt); speed = (speed - w0 * tmp) * e; pos = goal + (x + tmp) * e; speed = clamp(speed, -3, 3);
  let moving = Math.abs(pos - goal) > .00008 || Math.abs(speed) > .0005; if (!moving) { pos = goal; speed = 0; }
  const P = pos, k = 1 - Math.pow(.004, dt);
  const turn = P < 2 ? yawTo * (1 - smooth(clamp(P - 1))) : 0; if (Math.abs(turn - yaw) > .0004) { yaw += (turn - yaw) * k; moving = true; }
  if (loaded && now - loaded > 600 && Math.abs(toX - mx) + Math.abs(toY - my) > .004) { const l = 1 - Math.pow(.012, dt); mx += (toX - mx) * l; my += (toY - my) * l; moving = true; }
  const w = over === "plug" ? Math.sin(now / 150) : 0; if (Math.abs(w - wiggle) > .002) { wiggle += (w - wiggle) * .2; moving = true; }
  if (S && S.paintStep(1 - Math.pow(.006, dt))) moving = true;
  quiet = moving ? 0 : quiet + raw;
  if (loaded && S.flowing && quiet < 9000) dirty = true;                  // the current keeps running for a while after the scroll has stopped
  idle = !moving && !dirty && enter >= 1 && sharp;
  if (!moving && !dirty && enter >= 1) {
    if (loaded && !sharp && quiet > 160) { sharp = true; S.resize(W, H, finest()); S.render(); }
    return;
  }
  dirty = false; text(P); picture(P); notes(P); const n = $("word"); n.style.opacity = 1 - clamp(P / .8); n.style.transform = `translate3d(${-P * 9}vw, 0, 0)`;
  if (!loaded) { percent(30 + 50 * clamp(((tall ? narrow : wide)(P).t - .76) / .24)); return; }
  use(P); if (sharp) { sharp = false; S.resize(W, H, ratio); }
  draw(P); tip(P);
  // Still late, for example on battery? Draw fewer pixels, then fewer frames, and in the end show pictures.
  if (loaded && now - loaded > 1500 && moving && raw < 400) { gaps.push(raw); if (gaps.length === 40) { const g = gaps.sort((x, y) => x - y), slow = g[30] > beat * every * 1.45; gaps = []; if (!slow) late = Math.max(0, late - 1); else if (++late > 1) { late = 0; if (ratio > .82) { cut *= .86; use(P); } else if (beat * (every + 1) < 34) every++; else if (g[20] > 75) goStill(); } } }
}
function tip(P) {
  const e = $("tip"), show = loaded && P < .9 && over === "plug"; e.classList.toggle("on", !!show); if (!show) return;
  const [x, y] = S.project("plug"); e.textContent = T[lang].plug; e.style.transform = `translate(${clamp(x - e.offsetWidth - 26, 12, W - e.offsetWidth - 12)}px, ${y - 18}px)`;
}
function point(e) {
  if (!loaded || still) return; const x = e.clientX / W * 2 - 1, y = 1 - e.clientY / H * 2, P = pos || 0;
  if (e.pointerType === "mouse") { toX = clamp(x, -1, 1); toY = clamp(y, -1, 1); }
  if (P < .9) { const o = S.hit(x, y); if (o !== over) { over = o; dirty = true; } const a = o === "screen"; if (a !== awake) { awake = a; dirty = true; } }
  else if (over) { over = null; awake = false; dirty = true; }
}
addEventListener("pointermove", (e) => { if (pointer && e.pointerType !== "mouse" && pos < .9) { yawTo = clamp(pointer.yaw + (e.clientX - pointer.x) / W * 1.6, -.7, .6); dirty = true; } else point(e); }, { passive: true });
addEventListener("pointerdown", (e) => { if (loaded && e.pointerType !== "mouse") { pointer = { x: e.clientX, yaw: yawTo }; point(e); } }, { passive: true });
["pointerup", "pointercancel"].forEach((n) => addEventListener(n, () => { pointer = null; }, { passive: true }));
document.documentElement.addEventListener("pointerleave", () => { toX = toY = 0; });      // back to the middle when the pointer leaves the page
addEventListener("resize", resize);

// Built-in graphics cards (most laptops draw the browser with one, even next to a big card) get a lighter picture.
function weakCard() {
  const g = document.createElement("canvas").getContext("webgl"); if (!g) return true; const e = g.getExtension("WEBGL_debug_renderer_info"), n = e ? g.getParameter(e.UNMASKED_RENDERER_WEBGL) : ""; const x = g.getExtension("WEBGL_lose_context"); if (x) x.loseContext();
  return /Intel|UHD|Iris|Radeon\(TM\) (Graphics|Vega|[4-8]\d0M)|Vega \d|SwiftShader|Basic Render|llvmpipe|Mali|Adreno \(TM\) [3-6]\d\d|PowerVR/i.test(n) && !/Radeon RX|Arc\(TM\) [AB]\d/i.test(n);
}
// How far everything is, for the opening screen: the code, the bytes of the car, the scene, the car in the graphics card.
const done = { code: 0, car: 0, scene: 0, ready: 0 }, step = (k, v) => { done[k] = v; LOADER.to(.04 + done.code * .2 + done.car * .36 + done.scene * .14 + done.ready * .24); };
async function received(r, size) {
  if (!r.body || !r.body.getReader) { const b = await r.arrayBuffer(); step("car", 1); return b; }
  const from = r.body.getReader(), parts = []; let n = 0; for (;;) { const { done: end, value } = await from.read(); if (end) break; parts.push(value); n += value.length; step("car", Math.min(1, n / size)); }
  const all = new Uint8Array(n); let i = 0; for (const p of parts) { all.set(p, i); i += p.length; } step("car", 1); return all.buffer;
}
async function start3D() {
  weak = weakCard(); const line = navigator.connection || {}, small = phone || weak || line.downlink < 4 || /2g|3g/.test(line.effectiveType || "");
  const model = fetch(file(small ? "models/car-phone.glb" : "models/car-desk.glb")).then((r) => { if (!r.ok) throw new Error("model " + r.status); return received(r, small ? 708e3 : 1097e3); }); model.catch(() => {});   // on its way together with the code, not after it
  const rhythm = new Promise((done) => { const g = []; let l = 0; const f = (n) => { if (l) g.push(n - l); l = n; if (g.length < 14) requestAnimationFrame(f); else done(clamp(g.sort((x, y) => x - y)[4], 4, 17.5)); }; requestAnimationFrame(f); setTimeout(() => done(16.7), 600); });
  const { createScene } = await import("./scene.js?v=15"); step("code", 1); beat = await rhythm; await onStage; if (still) return;
  const scene = await createScene($("scene"), { phone, weak }); scene.setLabels(T[lang]); scene.theme(theme); scene.setPaint(picked || AUTO[theme], true); scene.resize(W, H, ratio); scene.view((tall ? narrow : wide)(0)); scene.set({ t: 0 }); await scene.prepare(); if (still) return;
  $("scene").addEventListener("webglcontextlost", goStill); S = scene; look(true); step("scene", 1);
  window.fontReady.then(() => { S.letters(); dirty = true; });
  const rest = () => new Promise((r) => { const t = performance.now(); (function look() { if (quiet > 180 && enter >= 1 || performance.now() - t > 2500) r(); else setTimeout(look, 60); })(); });
  await Promise.all([appScreens(), S.loadCar(model, rest)]); tune(); pos = null; draw(position()); S.free(); loaded = performance.now(); dirty = true; step("ready", 1);
  setTimeout(LOADER.end, 350);                                  // one moment for the first sharp frame
}
SITE.words(T); words(); look(true); root.classList.add("live"); resize();
if (calm || saver || !window.WebGL2RenderingContext) goStill();
else { last = performance.now(); requestAnimationFrame(frame); start3D().catch((e) => { console.error(e); goStill(); }); }
if (/^(localhost|127\.)/.test(location.hostname)) window.__k = {      // for checking the page: __k.at(2.7) jumps to a moment of the story
  at: (p) => { const i = Math.min(LAST, Math.floor(p)); measure(); scrollTo(0, Math.round(tops[i] + (tops[i + 1] - tops[i]) * (p - i))); pos = null; dirty = true; }, get P() { return pos === null ? position() : pos; }, get S() { return S; }, get state() { return { still, ratio, every, beat, weak, plans, cur: view, ready: S && S.ready }; }
};
