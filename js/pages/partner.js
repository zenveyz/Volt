/* Partner form: checks the required fields, then shows a success message.
   Nothing is sent anywhere yet — connect submit() to your backend or a Telegram bot. */
(function () {
  "use strict";
  var $ = function (id) { return document.getElementById(id); };
  var size = "1–5";

  $("sizes").addEventListener("click", function (e) {
    var b = e.target.closest("[data-size]");
    if (!b) return;
    size = b.dataset.size;
    this.querySelectorAll("[data-size]").forEach(function (x) { x.setAttribute("aria-checked", String(x === b)); });
  });
  $("types").addEventListener("click", function (e) {
    var b = e.target.closest(".chip");
    if (b) b.setAttribute("aria-pressed", String(b.getAttribute("aria-pressed") !== "true"));
  });

  $("form").addEventListener("submit", function (e) {
    e.preventDefault();
    var form = this, firstBad = null;
    form.querySelectorAll("[required]").forEach(function (input) {
      var bad = !input.value.trim();
      input.closest(".field").classList.toggle("invalid", bad);
      if (bad && !firstBad) firstBad = input;
    });
    if (firstBad) { firstBad.focus(); window.APP.toast("Please fill in the highlighted fields"); return; }

    var btn = $("send");
    btn.disabled = true;
    btn.innerHTML = '<span class="spinner"></span>Sending…';
    setTimeout(function () {
      $("sent-text").textContent = "Thanks! Our partnerships team will get in touch about your " + size + " charger site.";
      form.classList.add("hidden");
      $("sent").classList.remove("hidden");
    }, 1200);
  });

  $("form").addEventListener("input", function (e) {
    var field = e.target.closest(".field");
    if (field && e.target.value.trim()) field.classList.remove("invalid");
  });
})();
