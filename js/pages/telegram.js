/* Telegram page: animated chat preview and the "Open Telegram" button.
   Set APP.config.telegramBot in js/app.js to make the button open your real bot. */
(function () {
  "use strict";
  var A = window.APP;
  var $ = function (id) { return document.getElementById(id); };
  var bot = A.config.telegramBot;

  if (bot) {
    $("bot-name").textContent = "@" + bot;
    $("open-tg").href = "https://t.me/" + encodeURIComponent(bot);
  } else {
    $("open-tg").addEventListener("click", function (e) {
      e.preventDefault();
      A.toast("Add your bot's username in js/app.js (telegramBot) to make this button work");
    });
  }

  // Decorative QR-style pattern (replace with a real QR image of your bot link)
  var pattern = "1110111100010110101111010001000101101110101011101";
  $("qr").innerHTML = pattern.split("").map(function (b) {
    return '<i style="background:' + (b === "1" ? "#1D1D1F" : "transparent") + '"></i>';
  }).join("");

  var car = A.car();
  var MESSAGES = [
    ["bot", "Hi! I'm the " + A.config.brand + " bot. I'll tell you when your car is ready."],
    ["me", "Find a free charger"],
    ["bot", "Tashkent City Hub has 2 free connectors that fit your " + car.brand + ".", "Open station"],
    ["bot", "Your " + car.brand + " " + car.model + " reached 80%. Please free the bay soon.", "View session"],
    ["me", "Thanks!"]
  ];
  var chat = $("chat"), step = 0;

  function render() {
    var shown = MESSAGES.slice(0, Math.min(step, MESSAGES.length));
    var html = shown.map(function (m) {
      return '<div class="bubble ' + m[0] + '"><span>' + A.esc(m[1]) + "</span>" +
        (m[2] ? '<span class="inline-btn">' + A.esc(m[2]) + "</span>" : "") + "</div>";
    }).join("");
    var next = MESSAGES[step];
    if (next && next[0] === "bot" && step > 0) html += '<div class="typing"><i></i><i></i><i></i></div>';
    chat.innerHTML = html;
  }

  render();
  setInterval(function () {
    step = step >= MESSAGES.length + 2 ? 1 : step + 1;
    render();
  }, 1400);
})();
