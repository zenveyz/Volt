/* ==========================================================
   Language: Uzbek (Latin), Russian or English.
   The pages and scripts are written in English. This file swaps the text on the page,
   and text the scripts add later, for the chosen language using js/translations.js.
   It runs in <head>, before the page is drawn, so nobody sees English first.

   To translate new text, add the English text and its translations to js/translations.js.
   - "{n} min": a placeholder; it matches any text and keeps it ("12 min" → "12 мин").
     A placeholder's text is translated too when it is in the list ("Bay {n}" inside "GB/T · Bay 2").
   - "{n|минута|минуты|минут}": picks the Russian word form for the number n.
   - Text joined with " · " is translated piece by piece when the whole line isn't in the list.
   - translate="no" on an element keeps its text as it is.
   In the browser console, I18N.missing() lists text on this page that has no translation yet.
   ========================================================== */
(function () {
  "use strict";
  var LANGS = ["uz", "ru", "en"];
  var LOCALES = { uz: "uz-Latn-UZ", ru: "ru-RU", en: "en-GB" };
  var KEY = "evweb:lang";

  // The saved choice; otherwise the phone's language when it is one of ours; otherwise Uzbek.
  function pick() {
    try {
      var saved = JSON.parse(localStorage.getItem(KEY));
      if (LANGS.indexOf(saved) !== -1) return saved;
    } catch (e) { /* storage blocked */ }
    var list = navigator.languages || [navigator.language || ""];
    for (var i = 0; i < list.length; i++) {
      var code = String(list[i]).slice(0, 2).toLowerCase();
      if (LANGS.indexOf(code) !== -1) return code;
    }
    return "uz";
  }
  var lang = pick();
  document.documentElement.lang = lang;

  function clean(s) { return String(s).replace(/\s+/g, " ").trim(); }
  function has(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }

  /* ---------- The list for this language ---------- */
  var exact = {}, patterns = [];
  var raw = lang === "en" ? {} : ((window.TRANSLATIONS || {})[lang] || {});
  Object.keys(raw).forEach(function (key) {
    var k = clean(key);
    if (!/\{\w+\}/.test(k)) { exact[k] = raw[key]; return; }
    var names = [];
    var source = k.split(/(\{\w+\})/).map(function (part) {
      var m = part.match(/^\{(\w+)\}$/);
      if (m) { names.push(m[1]); return "(.+?)"; }
      return part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    }).join("");
    patterns.push({ re: new RegExp("^" + source + "$"), names: names, out: raw[key], weight: k.replace(/\{\w+\}/g, "").length,
      dot: k.indexOf(" · ") !== -1 });
  });
  patterns.sort(function (a, b) { return b.weight - a.weight; });   // most specific first

  // Russian word form for a number: 1 минута, 2 минуты, 5 минут.
  function plural(value, forms) {
    var n = Math.abs(parseFloat(String(value).replace(/\s/g, "").replace(",", ".")));
    if (isNaN(n) || forms.length < 3) return forms[forms.length - 1];
    if (n % 1) return forms[1];
    var d = n % 10, h = n % 100;
    if (d === 1 && h !== 11) return forms[0];
    if (d >= 2 && d <= 4 && (h < 12 || h > 14)) return forms[1];
    return forms[2];
  }
  function fill(out, values, depth) {
    return out.replace(/\{(\w+)(?:\|([^}]*))?\}/g, function (all, name, forms) {
      if (!has(values, name)) return all;
      var v = values[name];
      if (forms) return plural(v, forms.split("|"));
      if (/^-?\d+\.\d+$/.test(v)) return v.replace(".", ",");     // 2.4 → 2,4
      if (/^-?\d{1,3}( \d{3})+$/.test(v)) return v.replace(/ /g, "\u00A0");   // 5 000 stays on one line
      var t = depth < 3 ? translate(v, depth + 1) : null;
      return t == null ? v : t;
    });
  }
  // Translation of one piece of text, or null when the list doesn't have it.
  function translate(text, depth) {
    depth = depth || 0;
    var key = clean(text);
    if (!key || !/[A-Za-z]/.test(key)) return null;
    if (has(exact, key)) return exact[key];
    for (var i = 0; i < patterns.length; i++) {
      var m = patterns[i].re.exec(key);
      if (!m) continue;
      // "{t}" in "Today, {t}" must not swallow "19:45 · 1.5 kWh": pieces joined by " · " are translated one by one below.
      if (!patterns[i].dot && m.slice(1).some(function (v) { return v.indexOf(" · ") !== -1; })) continue;
      var values = {};
      patterns[i].names.forEach(function (name, j) { values[name] = m[j + 1]; });
      return fill(patterns[i].out, values, depth);
    }
    if (key.indexOf(" · ") !== -1) {                     // "GB/T · Bay 2 · Today": piece by piece
      var parts = key.split(" · "), any = false;
      parts = parts.map(function (p) {
        var t = translate(p, depth + 1);
        if (t != null) { any = true; return t; }
        return p;
      });
      if (any) return parts.join(" · ");
    }
    return null;
  }

  /* ---------- Text that has no translation yet (for I18N.missing()) ---------- */
  var missing = {}, written = {};
  function note(text) {
    var k = clean(text);
    if (lang !== "en" && /[A-Za-z]{2}/.test(k) && !has(written, k)) missing[k] = true;
  }

  /* ---------- The page ---------- */
  var SKIP = "script,style,noscript,textarea,code,pre,title,[translate=no],[contenteditable]";
  var ATTRS = ["placeholder", "aria-label", "title", "alt"];
  var doneText = new WeakMap(), doneAttr = new WeakMap();

  function doText(node) {
    var v = node.nodeValue;
    if (doneText.get(node) === v || !/[A-Za-z]/.test(v)) return;
    var parent = node.parentElement;
    if (!parent || parent.closest(SKIP)) return;
    var t = translate(v);
    if (t == null) { note(v); return; }
    var out = v.match(/^\s*/)[0] + t + v.match(/\s*$/)[0];
    written[clean(t)] = true;
    doneText.set(node, out);
    if (out !== v) node.nodeValue = out;
  }
  function doAttr(el, name) {
    var v = el.getAttribute(name);
    if (v == null || !/[A-Za-z]/.test(v)) return;
    var seen = doneAttr.get(el) || {};
    if (seen[name] === v) return;
    var t = translate(v);
    if (t == null) { note(v); return; }
    seen[name] = t;
    doneAttr.set(el, seen);
    written[clean(t)] = true;
    if (t !== v) el.setAttribute(name, t);
  }
  function doAttrs(el) {
    for (var i = 0; i < ATTRS.length; i++) if (el.hasAttribute(ATTRS[i])) doAttr(el, ATTRS[i]);
  }
  function walk(root) {
    if (root.nodeType === 3) { doText(root); return; }
    if (root.nodeType !== 1 || root.closest(SKIP)) return;
    doAttrs(root);
    var tw = document.createTreeWalker(root, 5 /* elements + text */, {
      acceptNode: function (n) { return n.nodeType === 1 && n.matches(SKIP) ? 2 /* skip it and its children */ : 1; }
    });
    for (var n = tw.nextNode(); n; n = tw.nextNode()) {
      if (n.nodeType === 3) doText(n); else doAttrs(n);
    }
  }
  // "Top up wallet · Kosmic": the browser tab title, piece by piece.
  var lastTitle = null;
  function doTitle() {
    if (document.title === lastTitle) return;
    var t = translate(document.title);
    lastTitle = t == null ? document.title : t;
    if (t != null && t !== document.title) document.title = t;
  }

  if (lang !== "en" && window.MutationObserver) {
    var observer = new MutationObserver(function (records) {
      for (var i = 0; i < records.length; i++) {
        var r = records[i];
        if (r.type === "childList") for (var j = 0; j < r.addedNodes.length; j++) walk(r.addedNodes[j]);
        else if (r.type === "characterData") doText(r.target);
        else if (r.type === "attributes" && r.target.nodeType === 1) doAttr(r.target, r.attributeName);
      }
      observer.takeRecords();                            // our own changes: nothing more to do
      doTitle();
    });
    observer.observe(document.documentElement, {
      childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS
    });
    walk(document.documentElement);
    document.addEventListener("DOMContentLoaded", function () { walk(document.body); doTitle(); });
  }

  window.I18N = {
    lang: lang,
    locale: LOCALES[lang],
    // For text that never reaches the page (share sheets, the map): I18N.t("Charging receipt").
    t: function (text) {
      if (lang === "en") return text;
      var t = translate(text);
      return t == null ? text : t;
    },
    // Saves the language and reloads, so every bit of text (and the map) is redrawn in it.
    set: function (code) {
      if (LANGS.indexOf(code) === -1) return;
      try { localStorage.setItem(KEY, JSON.stringify(code)); } catch (e) { /* storage blocked */ }
      if (code !== lang) location.reload();
    },
    missing: function () { return Object.keys(missing).sort(); }
  };
})();
