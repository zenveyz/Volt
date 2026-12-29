/* ==========================================================
   QR scanner: opens the phone's back camera and reads a QR code.
   Uses the browser's own BarcodeDetector where it has one (Chrome on Android),
   otherwise the jsQR library, loaded only when the camera opens.
     var cam = QrScan.open(hostElement, {
       match:    function (text) { return what the code means, or null if it isn't ours },
       onFound:  function (result) { … },   // after the camera has closed
       onManual: function () { … },         // "Enter the code instead"
       onClose:  function () { … }
     });
     cam.close();
   The camera works only on https:// pages (GitHub Pages) or on localhost.
   ========================================================== */
(function () {
  "use strict";
  var JSQR = {
    src: "https://cdnjs.cloudflare.com/ajax/libs/jsqr/1.4.0/jsQR.min.js",
    integrity: "sha512-km2iymd3n1jAWdN6++f1GnldlL9NWguUZjno1ipEzYzbY4pXjNh4LQ0/LuK8mCmi58kpGy6AmLS3xMhPdyGMFA=="
  };
  var loading = null;
  function loadJsQR() {
    if (window.jsQR) return Promise.resolve();
    if (!loading) loading = new Promise(function (resolve, reject) {
      var s = document.createElement("script");
      s.src = JSQR.src;
      s.integrity = JSQR.integrity;
      s.crossOrigin = "anonymous";
      s.referrerPolicy = "no-referrer";
      s.onload = function () { if (window.jsQR) resolve(); else reject({ name: "ScannerLoad" }); };
      s.onerror = function () { loading = null; reject({ name: "ScannerLoad" }); };
      document.head.appendChild(s);
    });
    return loading;
  }

  var ICON = {
    close: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>',
    torch: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M7 2h10v4l-3 4v12h-4V10L7 6z"/><path d="M12 13v2"/></svg>'
  };
  var HINT = "Point the camera at the QR code on the charger";

  // opts: match(text) → result or null, onFound(result), onManual(), onClose(),
  //       aim / wrong: the hints while looking and for a QR code that isn't ours (defaults: chargers).
  function open(host, opts) {
    opts = opts || {};
    var aim = opts.aim || HINT, wrong = opts.wrong || "This QR code isn't for a Kosmic charger";
    var el = document.createElement("div");
    el.className = "cam";
    el.setAttribute("role", "dialog");
    el.setAttribute("aria-modal", "true");
    el.setAttribute("aria-label", "QR scanner");
    el.innerHTML =
      '<video class="cam-video" playsinline muted autoplay></video>' +
      '<div class="cam-frame" aria-hidden="true"><i class="cam-c tl"></i><i class="cam-c tr"></i><i class="cam-c bl"></i><i class="cam-c br"></i><span class="cam-line"></span></div>' +
      '<div class="cam-top">' +
        '<button type="button" class="cam-round" data-close aria-label="Close the camera">' + ICON.close + "</button>" +
        '<button type="button" class="cam-round hidden" data-torch aria-label="Flashlight" aria-pressed="false">' + ICON.torch + "</button>" +
      "</div>" +
      '<div class="cam-bottom">' +
        '<p class="cam-hint" data-hint aria-live="polite">Starting the camera…</p>' +
        '<button type="button" class="cam-pill" data-manual>Enter the code instead</button>' +
      "</div>";
    host.appendChild(el);
    var q = function (name) { return el.querySelector("[data-" + name + "]"); };
    var video = el.querySelector("video");
    var canvas = document.createElement("canvas");
    var ctx = canvas.getContext("2d", { willReadFrequently: true });
    var stream = null, track = null, detector = null, timer = null, closed = false, done = false;
    var last = "", lastAt = 0, torchOn = false;

    function hint(text, bad) {
      q("hint").textContent = text;
      q("hint").classList.toggle("bad", !!bad);
    }
    function stopCamera() {
      clearTimeout(timer);
      if (stream) stream.getTracks().forEach(function (t) { t.stop(); });
      stream = track = null;
    }
    function close() {
      if (closed) return;
      closed = true;
      stopCamera();
      document.removeEventListener("visibilitychange", onHidden);
      document.removeEventListener("keydown", onKey);
      if (el.parentNode) el.parentNode.removeChild(el);
      if (opts.onClose) opts.onClose();
    }
    function fail(err) {
      stopCamera();
      el.classList.remove("is-live");
      el.classList.add("is-off");
      var name = err && err.name;
      hint(name === "NotAllowedError" || name === "SecurityError" ? "Camera access is blocked. Allow it in the browser settings, or enter the code."
        : name === "NotFoundError" || name === "OverconstrainedError" ? "No camera found. Enter the code instead."
        : name === "Unsupported" ? "This browser can't open the camera. Enter the code instead."
        : name === "ScannerLoad" ? "The scanner didn't load. Check the internet connection, or enter the code."
        : "Couldn't open the camera. Enter the code instead.", true);
    }
    function onHidden() { if (document.hidden) close(); }     // camera off when the phone locks or the tab changes
    function onKey(e) { if (e.key === "Escape") close(); }

    // A code was read: ours → green flash, close, hand it over; anything else → say so and keep looking.
    function found(text) {
      if (done) return;
      var now = Date.now();
      if (text === last && now - lastAt < 2500) return;
      last = text;
      lastAt = now;
      var result = opts.match ? opts.match(text) : text;
      if (result) {
        done = true;
        el.classList.add("is-found");
        var tapped = !navigator.userActivation || navigator.userActivation.hasBeenActive;   // browsers only buzz after a tap
        if (navigator.vibrate && tapped) navigator.vibrate(40);
        setTimeout(function () { close(); if (opts.onFound) opts.onFound(result); }, 380);
        return;
      }
      hint(wrong, true);
      setTimeout(function () { if (!closed && !done && Date.now() - lastAt >= 2400) hint(aim); }, 2500);
    }
    function readJsQR() {
      var w = video.videoWidth, h = video.videoHeight, k = Math.min(1, 720 / Math.max(w, h));
      canvas.width = Math.round(w * k);
      canvas.height = Math.round(h * k);
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      var img = ctx.getImageData(0, 0, canvas.width, canvas.height);
      var code = window.jsQR(img.data, img.width, img.height, { inversionAttempts: "attemptBoth" });
      return code ? code.data : null;
    }
    function scan() {
      if (closed || done) return;
      if (!video.videoWidth || video.readyState < 2) { timer = setTimeout(scan, 150); return; }
      var reading = detector
        ? detector.detect(video).then(function (codes) { return codes.length ? codes[0].rawValue : null; })
        : Promise.resolve(readJsQR());
      reading.then(function (text) { if (text && !closed) found(text); }, function () { /* a bad frame: try the next one */ })
        .then(function () { if (!closed && !done) timer = setTimeout(scan, 120); });
    }
    function pickReader() {
      if ("BarcodeDetector" in window) {
        return window.BarcodeDetector.getSupportedFormats().then(function (formats) {
          if (formats.indexOf("qr_code") !== -1) detector = new window.BarcodeDetector({ formats: ["qr_code"] });
          else return loadJsQR();
        }, loadJsQR);
      }
      return loadJsQR();
    }
    function showTorch() {
      var caps = track && track.getCapabilities ? track.getCapabilities() : {};
      if (caps && caps.torch) q("torch").classList.remove("hidden");
    }

    function start() {
      if (!window.isSecureContext || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { fail({ name: "Unsupported" }); return; }
      navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false
      }).then(function (s) {
        if (closed) { s.getTracks().forEach(function (t) { t.stop(); }); return; }
        stream = s;
        track = s.getVideoTracks()[0];
        video.srcObject = s;
        return Promise.resolve(video.play()).catch(function () { /* autoplay with muted video still shows frames */ })
          .then(pickReader)
          .then(function () {
            if (closed) return;
            el.classList.add("is-live");
            hint(aim);
            showTorch();
            scan();
          });
      }).catch(function (err) { if (!closed) fail(err); });
    }

    q("close").addEventListener("click", close);
    q("manual").addEventListener("click", function () { close(); if (opts.onManual) opts.onManual(); });
    q("torch").addEventListener("click", function () {
      if (!track) return;
      var btn = this;
      torchOn = !torchOn;
      btn.classList.toggle("on", torchOn);
      btn.setAttribute("aria-pressed", String(torchOn));
      track.applyConstraints({ advanced: [{ torch: torchOn }] }).catch(function () {
        torchOn = false;
        btn.classList.remove("on");
        btn.setAttribute("aria-pressed", "false");
      });
    });
    document.addEventListener("visibilitychange", onHidden);
    document.addEventListener("keydown", onKey);
    setTimeout(function () { q("close").focus({ preventScroll: true }); }, 50);
    start();

    return { close: close };
  }

  window.QrScan = { open: open };
})();
