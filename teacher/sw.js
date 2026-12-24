/* Levy's Suite Online: service worker (Stream CC-O). Generated from tools/online/pwa/sw.template.js by build_online.py.
   One worker per app (teacher and student each live in their own folder, so each only saves its own ~35 MB).
   - install: saves the app page, manifest and icons into one cache named for this exact build, telling the page how far it has got.
   - the new worker WAITS after an update. The page shows "New version ready: Reload"; only then does it take over (never mid-task).
   - activate: deletes the caches of older builds of this app.
   - fetch: the app page and its files come from the cache first, so it opens at once and works with no internet.
   It stores no student data, only the app's own files, and makes no requests except for those files on this site. */
"use strict";
var APP = "teacher";                    /* "teacher" or "student" */
var BUILD = "4.0.127-3a6540e971";                /* version plus a short hash of the page, so every change gets a new cache */
var CACHE = "levy-" + APP + "-" + BUILD;
var PAGE = "./index.html";
var PAGE_BYTES = 50438311;        /* exact size of index.html after the browser has unzipped it (for the progress bar) */
var PAGE_SHA256 = "3a6540e971260e108e9889bc4a8236db851fafa352e738d6eda9f0a2cb4547d6";   /* SHA-256 of index.html as built: the saved copy is shown only when it matches */
var SMALL = ["./manifest.webmanifest", "./icon-192.png", "./icon-512.png", "./icon-maskable-512.png", "./apple-touch-icon.png", "./favicon-32.png"];            /* the small files saved first */

function tell(msg) {
  return self.clients.matchAll({ includeUncontrolled: true, type: "window" }).then(function (cs) {
    cs.forEach(function (c) { try { c.postMessage(msg); } catch (e) { /* page gone */ } });
  });
}

/* fetch the big page as a stream, counting bytes, and write it into the cache without holding two copies in memory */
function savePage(cache) {
  /* "no-cache" = ask the site "has it changed?" (a tiny reply if not). On the first visit the page the browser just loaded is reused, so 35 MB is not fetched twice. */
  return fetch(PAGE, { cache: "no-cache", credentials: "omit" }).then(function (res) {
    var loaded = 0, last = 0, reader, headers = new Headers();
    if (!res.ok || !res.body) { throw new Error("The app file could not be fetched (" + res.status + ")."); }
    headers.set("content-type", "text/html; charset=utf-8");
    reader = res.body.getReader();
    var stream = new ReadableStream({
      pull: function (ctl) {
        return reader.read().then(function (r) {
          if (r.done) { ctl.close(); return; }
          loaded += r.value.byteLength;
          if (loaded - last > 400000 || loaded >= PAGE_BYTES) {
            last = loaded;
            tell({ lvpwa: "progress", app: APP, loaded: loaded, total: PAGE_BYTES });
          }
          ctl.enqueue(r.value);
        });
      },
      cancel: function (why) { return reader.cancel(why); }
    });
    return cache.put(PAGE, new Response(stream, { status: 200, headers: headers })).then(function () { return loaded; });
  });
}

/* CC-B O3. Cache Storage belongs to the whole web address, not to this folder, so another page on the same address could write into
   our cache. This script cannot be changed that way (the browser fetches it from the site), so it checks the page it is about to show.
   -> the response rebuilt from its own bytes, or null when it is not exactly the page this build was made from */
function checked(res) {
  if (!res || !res.ok) { return Promise.resolve(null); }
  return res.arrayBuffer().then(function (ab) {
    return self.crypto.subtle.digest("SHA-256", ab).then(function (d) {
      var a = new Uint8Array(d), s = "", i;
      for (i = 0; i < a.length; i++) { s += (a[i] < 16 ? "0" : "") + a[i].toString(16); }
      return s === PAGE_SHA256 ? new Response(ab, { status: 200, headers: { "content-type": "text/html; charset=utf-8" } }) : null;
    });
  });
}

/* no usable saved copy: ask the site, and save it again if it is this build's page */
function fromSite(cache, req) {
  return fetch(PAGE, { cache: "no-cache", credentials: "omit" }).then(function (res) {
    var keep = res.clone();
    return checked(keep).then(function (good) {
      return good ? cache.put(PAGE, good).then(function () {}, function () {}) : null;
    }).then(function () { return res; });
  }).catch(function () { return new Response(OFFLINE, { status: 503, headers: { "content-type": "text/html; charset=utf-8" } }); });
}

function appPage(req) {
  return caches.open(CACHE).then(function (cache) {
    return cache.match(PAGE).then(function (hit) {
      if (!hit) { return fromSite(cache, req); }
      return checked(hit).then(function (good) {
        return good || cache.delete(PAGE).then(function () { return fromSite(cache, req); });
      });
    });
  });
}

self.addEventListener("install", function (e) {
  e.waitUntil(
    caches.open(CACHE).then(function (cache) {
      return Promise.all(SMALL.map(function (u) { return cache.add(new Request(u, { cache: "reload", credentials: "omit" })); }))
        .then(function () { return savePage(cache); })
        .then(function (n) {
          if (n !== PAGE_BYTES) { throw new Error("The saved app was " + n + " bytes, expected " + PAGE_BYTES + ". Not used."); }
          return cache.match(PAGE).then(checked).then(function (good) {
            if (!good) { throw new Error("The saved app did not match this build. Not used."); }
            return tell({ lvpwa: "saved", app: APP, build: BUILD, bytes: n });
          });
        });
    }).catch(function (err) {
      /* a half-saved cache must never be used: delete it, then let the install fail so the browser tries again on the next visit */
      return caches.delete(CACHE).then(function () {
        return tell({ lvpwa: "error", app: APP, message: String(err && err.message || err) });
      }).then(function () { throw err; });
    })
  );
  /* no skipWaiting here on purpose: an update waits until the person presses Reload */
});

self.addEventListener("message", function (e) {
  if (e.data && e.data.lvpwa === "skipWaiting") { self.skipWaiting(); }
  if (e.data && e.data.lvpwa === "hello") {
    caches.keys().then(function (ks) {
      tell({ lvpwa: "hello", app: APP, build: BUILD, caches: ks.filter(function (k) { return k.indexOf("levy-" + APP + "-") === 0; }) });
    });
  }
});

self.addEventListener("activate", function (e) {
  e.waitUntil(
    caches.keys().then(function (ks) {
      return Promise.all(ks.filter(function (k) { return k.indexOf("levy-" + APP + "-") === 0 && k !== CACHE; })
        .map(function (k) { return caches.delete(k); }));
    }).then(function () { return self.clients.claim(); })
  );
});

var OFFLINE = "<!doctype html><meta charset=utf-8><meta name=viewport content='width=device-width,initial-scale=1'><title>Not saved yet</title>" +
  "<body style='font:18px system-ui;max-width:32em;margin:12vh auto;padding:0 1em'><h1>Not saved for offline use yet</h1>" +
  "<p>This device is offline and the app has not finished saving. Connect to the internet and open this page once; it then works offline.</p>";

self.addEventListener("fetch", function (e) {
  var req = e.request, url;
  if (req.method !== "GET") { return; }
  url = new URL(req.url);
  if (url.origin !== self.location.origin) { return; }
  if (req.mode === "navigate") {
    /* any address inside this app opens the saved page (the app reads its own #hash and ?query) */
    e.respondWith(appPage(req));
    return;
  }
  /* only our own small files come from the cache; everything else (version.json too) goes to the site */
  if (!SMALL.some(function (u) { return new URL(u, self.location).pathname === url.pathname; })) { return; }
  e.respondWith(
    caches.open(CACHE).then(function (c) { return c.match(req, { ignoreSearch: true }); }).then(function (hit) { return hit || fetch(req); })
  );
});
