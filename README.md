# Kosmic — EV charging in Tashkent (web)

A website for an EV charging app in Tashkent: plain HTML, CSS and JavaScript, plus a small
Node server with a station database. No build step, nothing to install except Node.js (v22.13 or newer).

## Online demo (GitHub Pages)

| Version | Address |
|---|---|
| Full website | https://kosmic.uz |
| Mobile website | https://kosmic.uz/mobile/ |

The repository is still called Volt (the old product name). Its GitHub Pages address, https://zenveyz.github.io/Volt/,
sends visitors to kosmic.uz once the domain is set in Settings → Pages.

GitHub Pages only serves files, it can't run `server.js`. So in the online demo driver reports
are saved on each phone only. Run `node server.js` (below) to try shared reports.

## How to run it

Open a terminal in this folder and run

```
node server.js
```

| Open | Address |
|---|---|
| Full website | http://localhost:3000 |
| Mobile website | http://localhost:3000/mobile/ |
| On your phone (same Wi-Fi) | the `http://192.168…:3000/mobile/` address the server prints |

Stop the server with `Ctrl + C`. `npm start` does the same as `node server.js`.
Another port in PowerShell: `$env:PORT=3001; node server.js`.
The first time a phone connects, Windows may ask to allow Node through the firewall: allow it for private networks.

Without the server you can still double-click `index.html`, but then driver reports are saved only in that browser.

## Database

- File: `data/volt.db` (SQLite, built into Node). It is created on the first start.
- Tables: `stations`, `connectors` and `reports` (driver checks: station, ok / busy / broken, an anonymous browser id, time).
- No names, phone numbers or IP addresses are stored.
- `data/` is never served to the browser.

**To add or change stations:** edit `data/stations.json`, then run

```
npm run seed
```

(or `node server.js --seed`) and restart the server. Driver reports for stations that still exist are kept.
Connector `type`: `gbt`, `ccs2`, `type2`, `chademo`. Connector `state`: `free`, `busy`, `off`.

**To start over with an empty report history:** stop the server and delete `data/volt.db` (and `volt.db-wal`, `volt.db-shm` if they exist).

## API

| Request | What it does |
|---|---|
| `GET /api/health` | Server is up, number of stations |
| `GET /api/stations` | All stations with connectors and the latest driver check |
| `GET /api/stations/city` | One station |
| `POST /api/stations/city/reports` | Body `{"status": "ok" / "busy" / "broken", "client": "<browser id>"}` |
| `POST /api/pay-requests` | Body `{"amount": 100000}`: a payment link for "Pay from another phone" (kept in memory for 15 min) |
| `GET /api/pay-requests/<id>` | `waiting`, `paid` or `expired` (the top-up page asks every 2 s) |
| `POST /api/pay-requests/<id>/pay` | Body `{"method": "Payme" / "Click" / "Apple Pay"}`: the other phone pays (demo) |

Limits: one report per station per browser every 5 minutes, at most 30 reports per hour from one network.
Every page also gets live stations through `/js/data.js`, which the server builds from the database
(the `js/data.js` file on disk is only used when a page is opened without the server).

## Two versions of the site

| | Files | Made for |
|---|---|---|
| Website | `index.html`, `map.html`, `drivers.html`, `bonus.html`, `partner.html`, `privacy.html` + `css/site.css`, `js/site.js` | everyone: what Kosmic is, the map, requests from partners |
| The app | `mobile/index.html`, `mobile/mobile.css`, `mobile/mobile.js` | phones: map, charging, booking, wallet, profile |

The mobile map is a vector map from [OpenFreeMap](https://openfreemap.org) (free, no key), drawn with
MapLibre GL JS 5. Profile → Appearance switches between a light and a dark look (or follows the phone).

Start charging → Scan opens the phone's camera and reads the QR code on a charger (`js/qr-scan.js`: the browser's own
BarcodeDetector where it has one, otherwise the jsQR library). The camera needs an https:// address, which GitHub Pages has.
To try it, open `stickers.html` on a computer and scan a code with the phone.

Wallet → Rewards (demo): every charge of 20 kWh or more earns one charge for rewards, and charges buy coupons at
example partner venues (2 → a croissant at Bon!, 3 → a hot dog at Oqtepa Lavash, 4 → a burger at Black Star Burger;
there are no agreements with them). A coupon is a QR code plus 9 digits. The till opens `mobile/cashier.html`, scans or
types it and marks it as given (`js/rewards.js`). In this demo the check runs in the browser; a real service must issue
and redeem coupons on the server so each one works only once at every till.

Paying stays inside the phone app (`mobile/mobile.js`): Wallet → Top up opens a sheet with the amount, saved cards,
Payme, Click and Apple Pay (Apple's own button); Wallet → Cards adds a mock-up card (pick Uzcard, Humo, Visa or
Mastercard, type any 16 digits, the expiry if you like) and picks the main one; History and receipts, including the one
after a charge, open as sheets too. No payment screen of the phone app opens the desktop pages. Demo only: no card is
checked or charged, and a saved card keeps just its type, last 4 digits and expiry on the phone.

Layout (monochrome): the map is full screen and nearby stations are cards you swipe sideways at the bottom (the card
in front is lit on the map; a pin brings its card forward). A station opens as a place card: Navigate, Reserve and
Save, the main button, then Overview, Connectors and Reviews tabs. Charging shows the ring, two numbers and the steps
(start, 80%, 100%, free minutes at the bay). Rewards show the next reward on top and every reward as a row; the treats
are line drawings (`Rewards.icon` in `js/rewards.js`), also on the coupon and the cashier page.

Profile: a black card with your car, then grouped rows. Each model in the car picker has a front-facing photo from
Wikimedia Commons with the background removed (`mobile/cars/*.webp`, cut out with the ISNet model that rembg uses).
Their free licences ask for the author's name and a note that the photo was changed, so both show under the card.

Booking (station → Book): when every connector that fits your car is busy, you can book the next one to free up for
10 000 so'm from the wallet. When it frees up it is held for you for 15 minutes; cancel before that and the money comes
back, after that it doesn't. At a free station the connector is held for 15 minutes free of charge. A banner over the
station cards counts down; "Skip the wait (demo)" jumps to the moment it frees up.

Telegram sign-in: opened as a Telegram Mini App, the phone app signs you in with your Telegram name, username and photo
(Telegram passes them in `#tgWebAppData=…`). To switch it on:
1. Create a bot with @BotFather and give it a Main Mini App with the address `https://kosmic.uz/mobile/`.
2. Put the bot's username (without @) in `telegramBot` in `js/app.js`: Profile → Log in then shows "Open in Telegram".
3. To check the sign-in for real, run the server with the bot's token: `$env:TELEGRAM_BOT_TOKEN="…"; node server.js`.
   `POST /api/telegram/verify` checks Telegram's signature (`telegram-auth.js`). Keep the token on the server only.
The copy on GitHub Pages has no server, so there the sign-in works but isn't checked. Without Telegram, the demo
sign-in (just a name, kept on the phone) still works.

More in the phone app:
- Filters on the map (#filters): power (any, 50 kW+, 100 kW+), open 24/7, café / restroom / parking at the station.
- A busy station has "Notify me when it's free" (free; the demo fires after 25 seconds) next to the paid booking.
- Several cars: the car sheet keeps them all ("garage") and switches between them; the map follows the car in use.
- Charging: "Simulate a fault (demo)" shows what happens when a charger stops by itself (pay only for what you got,
  report it). If the wallet goes below zero, the receipt says so and a new charge waits for a top-up.
- After a charge the receipt asks for 1–5 stars (saved per station, shown on the station's Reviews tab).
- Without internet the app still opens (`mobile/sw.js` keeps the app files, the stations and the map tiles you have
  seen) and a pill says it is showing saved stations. Screens fade in; the map shows a grey placeholder while it loads;
  phones that support it give a short buzz on key actions.

Help (questions and a Telegram chat button), Notifications (the same five switches as the full website, saved as
`alerts`) and For station owners (a short pitch and a request form, kept on the phone in this demo) open inside the
app too: in the phone app only Profile → Full website leads to the desktop pages.
Every bottom panel closes with a swipe down. Profile → Cashier page (demo) opens `mobile/cashier.html` (its Back link
returns to Profile).
The car (map chip, Profile → Change or add a car) is picked in a sheet too: brand, model and connectors.
The website and the phone app use one font for all three languages: Geist (`fonts/`, `css/fonts.css`), served from the site itself.

The logo is drawn once, in `js/logo.js`: the planet stands in place of the "o" and its ring is a charging cable. The menu, the big word on
the home page, the 3D station and the app all use it; `img/favicon.svg` and the PNG icons hold the planet alone. Only the cable has its own
colour (`--cable`): #0A1B36 on light, #A7C4F1 on dark.

Both use the same shared code (`js/app.js`) and the same server. On a phone, the full website
shows a bar that offers the mobile version. Some mobile buttons (Navigate, Reserve, Top up, Receipts, Add a car, Help)
still open the full-website pages, which also work on phones. When you get there from the mobile website, their
back, "Back to map" and account links take you back to the mobile website (the "Full website" link in Profile turns this off).

## Languages: Uzbek, Russian, English

The UZ / RU / EN switch is in the header of the full website and in Profile on the mobile website.
A new visitor gets the language of their browser (Uzbek, Russian or English), otherwise Uzbek.
Uzbek is written in the Latin alphabet (oʻ, gʻ).

- The pages are written in English. `js/i18n.js` swaps every piece of text for its Russian or Uzbek version before the page is shown,
  including text that appears later (station details, messages, server errors).
- All translations are in **`js/translations.js`**, one line per text: `["English", "Русский", "Oʻzbekcha"]`.
  `{n}` stands for a number or name, and `{n|минута|минуты|минут}` picks the Russian word for 1, 2–4 or 5+.
- To find text that has no translation yet, open a page in Russian or Uzbek and run `I18N.missing()` in the browser console.
- Station names, districts and the mobile map's street names are translated too.

## Pages of the website

The menu, footer, languages and the light and dark theme of the pages in the first table are in `js/site.js` and `css/site.css`.
The Russian text stands in the HTML with `data-t="key"`; `SITE.words({ uz, en })` on the page adds the other two languages.

| Page | What it does |
|---|---|
| `index.html` | Home page: the 3D story with the car (`3d/`), then the ways on |
| `map.html` | Map on the whole screen, search, filters, one station's card, driver reports. `?station=city` opens a station, `?conn=gbt,type2` sets the connectors |
| `drivers.html` | Booking, payment, connectors by car brand, questions |
| `bonus.html` | Rewards for charging and how coupons work. The venues' names are left out until there are agreements |
| `partner.html` | Two doors, a station or a café (`#cafe`), each with its own form |
| `privacy.html` | Privacy policy (text in `js/privacy.js`) |

The phone pictures are `img/phone/<charge or wallet>-<theme>-<language>.webp`. Take them again when these screens of the app change.

Pages of the first website. Those marked → now lead to the same screen of the app (`js/to-app.js`); `home-old.html` is the old home page.

| File | What it is |
|---|---|
| `charging.html` | → Charging session: fills to 100% in about 15 seconds (a sped-up demo), then "Charging complete" with the free-time countdown and idle fee. "End session" earlier stops it there and shows the same screen ("Charging stopped") |
| `account.html` | → Wallet, activity, car, settings |
| `reserve.html` | → Hold a connector for 15 min, or join the queue |
| `route.html` | → Route preview + "Open in Yandex Maps / Google Maps" |
| `topup.html` | Top up the wallet with Payme, Click, Apple Pay (Apple's own button from the Apple Pay JS SDK), by card, or from another phone by QR code (demo, no real money) |
| `pay.html` | What the other phone opens from that QR code: pay someone else's top-up |
| `receipt.html` | → Receipt after a session, "Save as PDF", rating |
| `add-car.html` | → Pick your car and connectors (the map filters by this) |
| `help.html` | → Searchable FAQ + notification settings |
| `telegram.html` | Telegram Mini App page with an animated chat preview |
| `mobile/cashier.html` | The till's page for partner venues: check a driver's coupon (scan or type), mark it as given |
| `stickers.html` | Printable QR codes, one per station, to stick on chargers (each opens `mobile/#charging/<id>`) |

## Things to change first

All in **`js/app.js`**, at the top:

- `brand` sets the product name on every page. It is currently **"Kosmic"**. Check that the name is free to register as a trademark in Uzbekistan before you launch.
- `pricePerKwh` is your price in so'm per kWh (now 900). Set it to `null` and pages show `[price]` and `[cost]` instead.
  When a session ends, the energy and any idle fee are taken from the wallet balance.
- `idleFreeMin` and `idleFeePerMin`: after charging, the driver has 10 free minutes to move the car, then pays 5 000 so'm for each started minute.
  The "Charging complete" screen (`js/charge-done.js`) counts this down; its "Skip to the end of the free time (demo)" link jumps to the last 5 seconds for a demo.
- `telegramBot` is your bot's username. Until you set it, the Telegram button only shows a message.
- `mapTiles` is the map style of the full website. Fine for a prototype; for launch, get your own key from a map provider.
  The map's colours, for the website and the app, are in `js/map-style.js`.

## Requests from station owners and cafés

The forms (`partner.html` and the app's Profile → For station owners) send the request to your Telegram through a small
Cloudflare Worker, `cloudflare/requests-worker.js`. The bot's token stays in Cloudflare, never in the website's code.
Until it is connected the forms say that nothing is sent. To switch it on:
1. Create a bot with @BotFather and send it any message.
2. Cloudflare → Workers & Pages → Create → Worker. Replace its code with `cloudflare/requests-worker.js` and deploy.
3. In the Worker's Settings → Variables and Secrets add the secret `BOT_TOKEN`. Open the Worker's address: it shows the
   value for the second secret, `CHAT_ID`. Add it and open the address again: it should say everything is ready.
4. Put the Worker's address in `requestsUrl` in `js/app.js`.

## Name, icon, link preview, privacy

- `manifest.webmanifest` and `img/icon-*.png`, `img/apple-touch-icon.png`: the icon and start screen when the app is added to a phone's home screen.
- `img/og.png` and the `og:` lines in the pages: the picture and text shown when a link is sent in Telegram and elsewhere.
- `404.html`: shown for a wrong address (GitHub Pages uses it by itself, `server.js` too).
- `js/privacy.js`: the privacy policy, shown at `privacy.html` and in the app (Profile → Help). Keep it true when the site
  starts to save or send something new, and set `contact` in `js/app.js` so people can reach you. Have a lawyer read it before a real launch.

## 3D on the home page (`3d/`)

`index.html` tells its story with the station, the car and the cable in 3D, moved by the scroll, with a light and a dark theme.
`scene.js` draws the scene, `page.js` holds the texts and the story, `vendor/` is Three.js (MIT).
The text and the pictures in `img/` show first; the 3D takes over when it has loaded. With motion switched off, data saver or a slow
phone the pictures stay. The phone in the story shows real screens of the app: `app/*.webp`, one pair per language and theme, 440 x 956 at 1.5x, with the changing
numbers left out (`SPOTS` in `page.js` says where they go). Take them again when the app's scanner or charging screen changes.
After changing the look of the scene, make the pictures again (transparent, `img/` 16:9 and `img/tall/` for phones).
`vendor/three.lite.js` holds only the parts of Three.js 0.170 that `scene.js` uses. To add a part, name it in `vendor/lite.entry.js` and run
`npx esbuild 3d/vendor/lite.entry.js --bundle --minify --format=esm --outfile=3d/vendor/three.lite.js` in a folder with `three@0.170`; then raise its `?v=`.
The car is "Tesla Roadster 2020" by metarex.4d (CC BY 4.0, changed: badges removed, simplified, repainted, socket added).
The licence asks for the credit in the page's footer, so keep it. The design itself is Tesla's: check the rights before a big launch.

## What is demo / example

- **Stations** in `data/stations.json` are invented examples at rough district centres. Replace them with real stations you have checked.
- **Connector states** (free / busy / off) come from `stations.json` until charger networks are connected. Driver reports show next to them.
- **Wallet, activity, car, favorites, settings and the charging session** are saved only in each user's own browser.
- **Payments and Telegram messages** don't send anything. **Requests from station owners** are sent only after you connect them (below).

## Next steps toward a real product

1. Collect real stations in Tashkent (location, connectors, photos) into `data/stations.json`.
2. Put the server online (a small VPS with HTTPS) so real drivers can use it and see each other's reports.
3. Accounts with Telegram login, so wallets and cars follow the user between devices.
4. Live charger status from partner networks (OCPP or their APIs).
5. Real payments through Payme / Click / Uzum, handled on the server.
6. A Telegram Mini App and phone apps built on the mobile version, with the translations checked by native speakers.
