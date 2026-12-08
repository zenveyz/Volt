/* Choose your car and its connectors. Saved in this browser and used by the map. */
(function () {
  "use strict";
  var A = window.APP, C = window.CONNECTORS, S = window.STATIONS;
  var $ = function (id) { return document.getElementById(id); };
  var current = A.car();
  var state = { brand: current.brand, model: current.model, conns: current.conns.slice() };

  $("brand").value = state.brand;
  if ($("brand").value !== state.brand) $("brand").value = "Other";
  $("model").value = state.model;

  function renderConns() {
    $("conns").innerHTML = Object.keys(C).map(function (id) {
      var on = state.conns.indexOf(id) !== -1;
      return '<button type="button" class="option-card" aria-pressed="' + on + '" data-conn="' + id + '">' +
        '<span style="font-size:16px;font-weight:700">' + C[id].name + "</span>" +
        '<span class="t-sub">' + C[id].note + "</span>" +
        '<span class="tick">' + A.icon.check(12) + "</span></button>";
    }).join("");
  }
  function names() { return state.conns.map(function (id) { return C[id].name; }).join(" · "); }
  function renderPreview() {
    var car = { brand: state.brand, model: state.model.trim() || "Model", conns: state.conns };
    var fit = S.filter(function (st) { return A.status(st, car).kind !== "none"; }).length;
    $("p-title").textContent = car.brand + " " + car.model;
    $("p-conns").textContent = state.conns.length ? names() : "No connectors picked";
    $("p-fit").innerHTML = fit + '<span style="font-size:18px;color:var(--muted)"> / ' + S.length + "</span>";
    $("p-fit").style.color = fit ? "var(--green-text)" : "var(--muted)";
    var ok = state.conns.length > 0;
    $("save").disabled = !ok;
    $("save").textContent = ok ? "Save car" : "Pick at least one connector";
  }

  $("conns").addEventListener("click", function (e) {
    var b = e.target.closest("[data-conn]");
    if (!b) return;
    var id = b.dataset.conn, i = state.conns.indexOf(id);
    if (i === -1) state.conns.push(id); else state.conns.splice(i, 1);
    renderConns(); renderPreview();
  });
  $("brand").addEventListener("change", function () { state.brand = this.value; renderPreview(); });
  $("model").addEventListener("input", function () { state.model = this.value; renderPreview(); });

  $("save").addEventListener("click", function () {
    if (!state.conns.length) return;
    var car = { brand: state.brand, model: state.model.trim() || "Model", conns: state.conns.slice() };
    A.store.set("car", car);
    $("done-text").textContent = car.brand + " " + car.model + " · " + names();
    $("form-view").classList.add("hidden");
    $("done-view").classList.remove("hidden");
  });

  renderConns(); renderPreview();
})();
