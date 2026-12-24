/* Levy's Suite: the topic search box on /topics/ (Stream CC-O). Runs in the page only; the list (search-index.json, about 60 KB) is fetched from this
   same site once the page has opened. Nothing is sent anywhere, nothing is stored. */
(function () {
  "use strict";
  var box = document.getElementById("topic-search"), out = document.getElementById("topic-search-out"), n = document.getElementById("topic-search-n"), list = null;
  if (!box || !out || !window.fetch) { return; }
  function fold(s) { return String(s).toLowerCase().replace(/[\u2018\u2019']/g, "").replace(/[^a-z0-9]+/g, " ").trim(); }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function run() {
    var q = fold(box.value), words = q ? q.split(" ") : [], hits = [], i, j, ok;
    if (!list) { return; }
    if (!words.length) { out.innerHTML = ""; n.textContent = ""; return; }
    for (i = 0; i < list.length && hits.length < 60; i++) {
      ok = true;
      for (j = 0; j < words.length; j++) { if (list[i][4].indexOf(words[j]) < 0) { ok = false; break; } }
      if (ok) { hits.push(list[i]); }
    }
    out.innerHTML = hits.map(function (h) {
      return "<li><a href=\"" + esc(h[3]) + "\"><strong>" + esc(h[0]) + "</strong><span class=\"c\">" + esc(h[1]) + " \u00b7 " + esc(h[2]) + "</span></a></li>";
    }).join("");
    n.textContent = hits.length ? hits.length + (hits.length === 60 ? " or more" : "") + " topic" + (hits.length === 1 ? "" : "s") + " found." : "No topics found. Try a shorter word.";
  }
  fetch("search-index.json").then(function (r) { return r.json(); }).then(function (d) {
    list = d.map(function (r) { return [r[0], r[1], r[2], r[3], fold(r.join(" "))]; });
    box.disabled = false; run();
  }).catch(function () { n.textContent = "The search list could not be loaded. Pick a year level below."; });
  box.addEventListener("input", run);
})();
