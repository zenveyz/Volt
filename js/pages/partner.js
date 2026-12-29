/* Partner form: checks the required fields and sends the request to your Telegram (APP.sendRequest).
   "Request sent" shows only once it was really delivered. */
(function () {
  "use strict";
  var $ = function (id) { return document.getElementById(id); };
  var size = "1–5";
  if (!window.APP.config.requestsUrl) $("form-note").innerHTML = "Requests open soon. Nothing is sent yet.";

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
      var bad = !input.value.trim() || (input.type === "tel" && input.value.replace(/\D/g, "").length < 9);
      input.closest(".field").classList.toggle("invalid", bad);
      if (bad && !firstBad) firstBad = input;
    });
    if (firstBad) { firstBad.focus(); window.APP.toast("Please fill in the highlighted fields"); return; }

    var btn = $("send");
    var types = [].map.call($("types").querySelectorAll('.chip[aria-pressed="true"]'), function (b) { return b.dataset.type; });
    btn.disabled = true;
    btn.innerHTML = '<span class="spinner"></span>Sending…';
    window.APP.sendRequest({
      company: form.company.value, name: form.elements.name.value, phone: form.phone.value, district: form.district.value,
      size: size, types: types.join(", "), message: form.message.value, website: form.website.value, source: "kosmic.uz"
    }).then(function () {
      form.classList.add("hidden");
      $("sent").classList.remove("hidden");
    }).catch(function (err) {                            // keep what was typed, so it can be sent again
      btn.disabled = false;
      btn.textContent = "Send request";
      window.APP.toast(window.APP.requestError(err));
    });
  });

  $("form").addEventListener("input", function (e) {
    var field = e.target.closest(".field");
    if (field && e.target.value.trim()) field.classList.remove("invalid");
  });
})();
