/* Partners page: two doors (a station, a café), each with its own form. partner.html#cafe opens the second one.
   A request goes to your Telegram (APP.sendRequest); "Request sent" shows only once it was really delivered.
   The Worker in Cloudflare passes on the fields it knows, so a café's request says what it is in "types" and "source". */
(function () {
  "use strict";
  var RU = { sending: "Отправляем", e_many: "Слишком много заявок. Попробуйте через час.", e_fail: "Заявка не отправилась. Проверьте интернет и попробуйте ещё раз.", e_off: "Приём заявок ещё не открыт. Ничего не отправлено." };
  SITE.words({ ru: RU });

  /* ---------- Doors ---------- */
  var tabs = [].slice.call(document.querySelectorAll("[role=tab]"));
  function show(id) {
    tabs.forEach(function (b) {
      var on = b.getAttribute("aria-controls") === id;
      b.setAttribute("aria-selected", String(on));
      b.tabIndex = on ? 0 : -1;
      document.getElementById(b.getAttribute("aria-controls")).hidden = !on;
    });
  }
  tabs.forEach(function (b, i) {
    b.addEventListener("click", function () { var id = b.getAttribute("aria-controls"); show(id); history.replaceState(null, "", "#" + id); });
    b.addEventListener("keydown", function (e) {
      if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
      var next = tabs[(i + 1) % tabs.length];
      next.click(); next.focus();
    });
  });
  function fromAddress() { if (location.hash === "#cafe" || location.hash === "#station") { show(location.hash.slice(1)); scrollTo(0, 0); } }
  window.addEventListener("hashchange", fromAddress);
  fromAddress();

  /* ---------- Forms ---------- */
  function check(input) {
    var bad = !input.value.trim() || input.type === "tel" && input.value.replace(/\D/g, "").length < 9;
    input.closest(".field").classList.toggle("invalid", bad);
    input.setAttribute("aria-invalid", String(bad));
    return !bad;
  }
  document.querySelectorAll("form[data-kind]").forEach(function (form) {
    var err = form.querySelector(".form-err"), send = form.querySelector("[type=submit]"), last = null;
    form.addEventListener("click", function (e) {
      var b = e.target.closest(".chip");
      if (!b) return;
      if (b.parentNode.hasAttribute("data-one")) b.parentNode.querySelectorAll(".chip").forEach(function (x) { x.setAttribute("aria-checked", String(x === b)); });
      else b.setAttribute("aria-pressed", String(b.getAttribute("aria-pressed") !== "true"));
    });
    form.addEventListener("input", function (e) { if (e.target.closest(".invalid")) check(e.target); });
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      if (send.disabled) return;
      var bad = [].filter.call(form.querySelectorAll("[required]"), function (i) { return !check(i); });
      say(null);
      if (bad.length) { bad[0].focus(); return; }
      var f = form.elements, cafe = form.dataset.kind === "cafe", gift = cafe ? f.gift.value.trim() : "", size = form.querySelector("[data-size][aria-checked=true]");
      send.disabled = true;
      send.textContent = SITE.t("sending");
      window.APP.sendRequest({
        kind: form.dataset.kind, company: f.company.value, name: f.name.value, phone: f.phone.value, district: f.district.value, website: f.website.value,
        size: size ? size.dataset.size : "", types: cafe ? "Кафе" : [].map.call(form.querySelectorAll("[data-type][aria-pressed=true]"), function (b) { return b.dataset.type; }).join(", "),
        message: (gift ? "Предлагает: " + gift + ". " : "") + f.message.value, source: cafe ? "kosmic.uz, кафе" : "kosmic.uz"
      }).then(function () {
        var done = form.parentNode.querySelector(".sent");
        form.hidden = true; form.style.display = "none";
        done.hidden = false;
        done.focus();
      }).catch(function (x) {                              // keep what was typed, so it can be sent again
        send.disabled = false;
        send.textContent = SITE.t("send");
        say(x && x.message === "too-many" ? "e_many" : x && x.message === "not-connected" ? "e_off" : "e_fail");
      });
    });
    function say(key) { last = key; err.textContent = key ? SITE.t(key) : ""; }
    SITE.on(function (what) { if (what === "lang") { say(last); if (send.disabled) send.textContent = SITE.t("sending"); } });
  });
})();
