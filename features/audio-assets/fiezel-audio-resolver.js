/**
 * m025-150 satu-satunya pintu FIEZEL menuju audio ElevenLabs.
 *
 * MANDAT V2 pasal 4 dan 6. Komponen tidak boleh memanggil ElevenLabs, dan di sini larangan
 * itu bukan sekadar kesepakatan: modul ini memang tidak punya cara melakukannya. Tidak ada
 * kunci API, tidak ada URL ElevenLabs, tidak ada jalur tulis. Yang bisa dilakukannya hanya
 * dua hal - mencari kunci di manifest, dan memutar berkas statis yang sudah disetujui.
 *
 * m025-151: asset R2 yang sudah diambil sekarang juga dicache secara persistent di browser.
 * Cache ini hanya mengurangi pembacaan ulang dari R2; ia tidak mengubah manifest atau pipeline
 * generator. Jika cache tidak tersedia/rusak, playback tetap kembali ke URL R2.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(root);
  else root.FiezelAudioResolver = factory(root);
}(typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
  'use strict';

  var SCHEMA = 'fiezel-audio-resolver-v1';
  var CACHE_NAME = 'fiezel-r2-audio-v1';
  var STATE = Object.freeze({ ABSENT: 'ABSENT', READY: 'READY', FAILED: 'FAILED' });
  var MEM_CACHE_LIMIT = 80;
  var memCache = new Map();

  var metrics = {
    lookups: 0,
    cacheHits: 0,
    misses: 0,
    plays: 0,
    playFailures: 0,
    manifestErrors: 0,
    clientGenerations: 0,
    persistentCacheHits: 0,
    persistentCacheStores: 0,
    persistentCacheMisses: 0
  };

  var current = null;

  function keys() { return root.FiezelAudioKey || null; }
  function manifest() { return root.FiezelAudioManifest || null; }

  /**
   * m025-153 setiap suara yang pernah dipakai, bukan hanya yang sekarang.
   *
   * Jatah ElevenLabs habis tiap bulan dan token penggantinya datang dari akun baru dengan
   * voice ID baru. Kalau hanya profil terkini yang dipakai menghitung kunci, seluruh aset
   * bulan-bulan sebelumnya berhenti ditemukan pada hari token berganti - masih tersimpan di
   * R2, sudah dibayar, tetapi tidak pernah dicari lagi.
   *
   * Urutannya menentukan: profil terkini didahulukan, sehingga konten yang baru diproduksi
   * terdengar konsisten, dan suara lama hanya melayani teks yang memang hanya dimilikinya.
   */
  function voiceProfiles() {
    var m = manifest();
    var fromManifest = m && m.status ? m.status().voiceProfiles : null;
    if (fromManifest && fromManifest.length) return fromManifest;
    var cfg = root.FIEZEL_AUDIO_CONFIG;
    if (cfg && cfg.voiceId && cfg.modelId) {
      return [{ voiceId: cfg.voiceId, modelId: cfg.modelId, settings: cfg.settings || {} }];
    }
    return [];
  }

  /** Profil terkini; dipakai laporan status dan pemanggil yang hanya butuh satu. */
  function voiceProfile() {
    var list = voiceProfiles();
    return list.length ? list[0] : null;
  }

  function identifyAll(request) {
    var k = keys();
    if (!k) return [];
    var list = voiceProfiles();
    if (!list.length) return [];
    var req = typeof request === 'string' ? { text: request } : (request || {});
    var out = [];
    for (var i = 0; i < list.length; i++) {
      try {
        out.push(k.build({
          text: req.text,
          locale: req.locale || 'en-US',
          contentType: req.contentType || 'sentence',
          voiceId: list[i].voiceId,
          modelId: list[i].modelId,
          settings: list[i].settings
        }));
      } catch (_) { /* profil tak lengkap dilewati, bukan menggagalkan sisanya */ }
    }
    return out;
  }

  /** Identitas menurut profil terkini. Dipertahankan untuk pemanggil lama. */
  function identify(request) {
    var all = identifyAll(request);
    return all.length ? all[0] : null;
  }

  function resolve(request) {
    metrics.lookups++;
    var m = manifest();
    if (!m) {
      metrics.misses++;
      return Promise.resolve(Object.freeze({ schema: SCHEMA, state: STATE.ABSENT, reason: 'manifest_module_missing' }));
    }

    return m.load().then(function () {
      var candidates = identifyAll(request);
      if (!candidates.length) {
        metrics.misses++;
        return Object.freeze({ schema: SCHEMA, state: STATE.ABSENT, reason: 'no_voice_profile' });
      }
      for (var i = 0; i < candidates.length; i++) {
        var entry = m.lookup(candidates[i].audioKey);
        if (entry) {
          metrics.cacheHits++;
          return Object.freeze({
            schema: SCHEMA, state: STATE.READY, audioKey: candidates[i].audioKey,
            url: entry.url, entry: entry, identity: candidates[i]
          });
        }
      }
      metrics.misses++;
      // Kunci yang dilaporkan adalah milik profil terkini - itulah yang akan diproduksi
      // kalau seseorang menjalankan batch, bukan salah satu suara lama.
      return Object.freeze({
        schema: SCHEMA, state: STATE.ABSENT, reason: 'not_generated',
        audioKey: candidates[0].audioKey, identity: candidates[0]
      });
    }).catch(function (error) {
      metrics.manifestErrors++;
      return Object.freeze({ schema: SCHEMA, state: STATE.FAILED, retryable: true, reason: String(error && error.message ? error.message : error) });
    });
  }

  function stop() {
    if (!current) return false;
    var el = current;
    current = null;
    el.__fiezelStopped = true;
    try { el.pause(); } catch (_) {}
    try { el.src = ''; } catch (_) {}
    if (typeof el.__fiezelSettle === 'function') { try { el.__fiezelSettle(false); } catch (_) {} }
    return true;
  }

  function cacheSupported() {
    return !!(root.caches && typeof root.caches.open === 'function');
  }

  function cacheKey(url) {
    try { return new root.Request(url, { method: 'GET' }); }
    catch (_) { return url; }
  }

  function cachedResponse(url) {
    if (!cacheSupported()) {
      metrics.persistentCacheMisses++;
      return Promise.resolve(null);
    }
    return root.caches.open(CACHE_NAME).then(function (cache) {
      return cache.match(cacheKey(url)).then(function (response) {
        if (response) metrics.persistentCacheHits++;
        else metrics.persistentCacheMisses++;
        return response || null;
      });
    }).catch(function () {
      metrics.persistentCacheMisses++;
      return null;
    });
  }

  function storeResponse(url, response) {
    if (!cacheSupported() || !response) return Promise.resolve(false);
    var copy;
    try { copy = response.clone(); } catch (_) { return Promise.resolve(false); }
    return root.caches.open(CACHE_NAME).then(function (cache) {
      return cache.put(cacheKey(url), copy).then(function () {
        metrics.persistentCacheStores++;
        return true;
      });
    }).catch(function () { return false; });
  }

  /**
   * Mode CORS, BUKAN no-cors, dan perbedaannya menentukan hidup-matinya pemutaran.
   *
   * no-cors menghasilkan respons opaque: statusnya 0 dan badannya tidak bisa dibaca, jadi
   * .blob() mengembalikan blob berukuran 0 byte. Lapisan cache ini membangun object URL dari
   * blob itu, sehingga setiap aset gagal diputar tanpa satu pun galat - resolve() menjawab
   * READY, play() menjawab false, dan seluruh katalog berbayar diam-diam jatuh kembali ke
   * mesin lama. Diukur di produksi: no-cors memberi 0 byte, cors memberi 10.075 byte untuk
   * berkas yang sama.
   *
   * CORS aman di sini karena Worker R2 memang menyajikan 'access-control-allow-origin: *'
   * beserta 'vary: origin'. Aset ini publik dan tidak membawa kredensial.
   */
  function cacheInMemory(url, blob) {
    if (!blob || !blob.size || !root.URL || typeof root.URL.createObjectURL !== 'function') return null;
    if (memCache.has(url)) {
      var existing = memCache.get(url);
      memCache.delete(url);
      memCache.set(url, existing);
      return existing;
    }
    try {
      var obj = root.URL.createObjectURL(blob);
      if (memCache.size >= MEM_CACHE_LIMIT) {
        var oldest = memCache.keys().next().value;
        var oldVal = memCache.get(oldest);
        memCache.delete(oldest);
        try { root.URL.revokeObjectURL(oldVal); } catch (_) {}
      }
      memCache.set(url, obj);
      return obj;
    } catch (_) { return null; }
  }

  function loadForPlayback(url) {
    return cachedResponse(url).then(function (cached) {
      if (cached) {
        var copy;
        try { copy = cached.clone(); } catch (_) { copy = null; }
        if (copy && typeof copy.blob === 'function') {
          copy.blob().then(function (blob) {
            cacheInMemory(url, blob);
          }).catch(function () {});
        }
        return cached;
      }
      var f = root.fetch;
      if (typeof f !== 'function') return null;
      return f(url, { cache: 'force-cache' }).then(function (response) {
        if (!response || !response.ok) return null;
        var copy;
        try { copy = response.clone(); } catch (_) { copy = null; }
        storeResponse(url, response);
        if (copy && typeof copy.blob === 'function') {
          copy.blob().then(function (blob) {
            cacheInMemory(url, blob);
          }).catch(function () {});
        }
        return response;
      }).catch(function () { return null; });
    });
  }

  function responseToObjectUrl(response, url) {
    if (url && memCache.has(url)) return Promise.resolve(memCache.get(url));
    if (!response || typeof response.blob !== 'function') return Promise.resolve(null);
    return response.blob().then(function (blob) {
      if (!blob || !blob.size) return null;
      if (url) {
        var mem = cacheInMemory(url, blob);
        if (mem) return mem;
      }
      try { return root.URL.createObjectURL(blob); } catch (_) { return null; }
    }).catch(function () { return null; });
  }

  /**
   * Mengisi cache persisten DI BELAKANG LAYAR. Tidak pernah
   * melempar dan tidak ditunggu siapa pun: gagal menyimpan hanya berarti pemutaran berikutnya
   * mengalir dari R2 lagi.
   */
  function warmCache(url) {
    try { loadForPlayback(url).catch(function () {}); } catch (_) {}
  }

  function playSource(Ctor, src, isObjectUrl, opts, warmUrl, countFailures) {
    return new Promise(function (done) {
      var el;
      try { el = new Ctor(); } catch (_) {
        if (isObjectUrl) { try { root.URL.revokeObjectURL(src); } catch (_) {} }
        if (countFailures !== false) metrics.playFailures++;
        done({ ok: false, stopped: false });
        return;
      }
      current = el;
      var settled = false;
      function onPlaying() {
        try { root.clearTimeout(el.__fiezelGuard); } catch (_) {}
        if (warmUrl) {
          var toWarm = warmUrl;
          warmUrl = '';
          warmCache(toWarm);
        }
      }
      var onTimeUpdate = null;
      if (typeof opts.onProgress === 'function') {
        onTimeUpdate = function () {
          try { opts.onProgress(el.currentTime || 0, el.duration || 0); } catch (_) {}
        };
      }
      function onEnded() { finish(true); }
      function onError() { finish(false); }
      function detach() {
        if (typeof el.removeEventListener === 'function') {
          try { el.removeEventListener('playing', onPlaying); } catch (_) {}
          if (onTimeUpdate) {
            try { el.removeEventListener('timeupdate', onTimeUpdate); } catch (_) {}
          }
          try { el.removeEventListener('ended', onEnded); } catch (_) {}
          try { el.removeEventListener('error', onError); } catch (_) {}
        }
        el.__fiezelSettle = null;
      }
      function finish(ok) {
        if (settled) return;
        settled = true;
        try { root.clearTimeout(el.__fiezelGuard); } catch (_) {}
        detach();
        try { if (typeof el.pause === 'function') el.pause(); } catch (_) {}
        try { if (typeof el.removeAttribute === 'function') el.removeAttribute('src'); el.src = ''; } catch (_) {}
        if (isObjectUrl) { try { root.URL.revokeObjectURL(src); } catch (_) {} }
        if (current === el) current = null;
        if (ok) {
          metrics.plays++;
          if (warmUrl) warmCache(warmUrl);
        } else if (countFailures !== false) {
          metrics.playFailures++;
        }
        done({ ok: ok, stopped: !!el.__fiezelStopped });
      }
      el.__fiezelSettle = finish;
      el.__fiezelGuard = root.setTimeout(function () { finish(false); }, 10000);
      if (typeof el.addEventListener === 'function') {
        el.addEventListener('playing', onPlaying);
        if (onTimeUpdate) el.addEventListener('timeupdate', onTimeUpdate);
        el.addEventListener('ended', onEnded);
        el.addEventListener('error', onError);
      }
      el.preload = 'auto';
      try { el.crossOrigin = 'anonymous'; } catch (_) {}
      if (typeof opts.speed === 'number' && opts.speed > 0) el.playbackRate = opts.speed;
      el.src = src;
      try {
        if (root.FiezelMochiCompanion && typeof root.FiezelMochiCompanion.bindPlaybackAudio === 'function') {
          root.FiezelMochiCompanion.bindPlaybackAudio(el);
        }
      } catch (_) {}
      var started = null;
      try { started = el.play(); } catch (_) { finish(false); return; }
      if (started && typeof started.catch === 'function') started.catch(function () { finish(false); });
    });
  }

  function playBlobFallback(Ctor, url, opts) {
    return loadForPlayback(url).then(function (response) {
      if (!response) {
        metrics.playFailures++;
        return false;
      }
      return responseToObjectUrl(response, url).then(function (objectUrl) {
        if (!objectUrl) {
          metrics.playFailures++;
          return false;
        }
        return playSource(Ctor, objectUrl, false, opts, '', true).then(function (res) {
          return res.ok;
        });
      });
    });
  }

  function alternateR2Url(url) {
    var raw = String(url || '');
    if (raw.indexOf('https://audio.fiezel.my.id/') !== 0) return '';
    var m = manifest();
    var base = '';
    try { base = String((m && m.status && m.status().assetBaseUrl) || '').trim().replace(/\/+$/, ''); } catch (_) { base = ''; }
    if (!base || base.toLowerCase() === 'https://audio.fiezel.my.id') return '';
    return base + raw.slice('https://audio.fiezel.my.id'.length);
  }

  function streamWithBlobFallback(Ctor, url, opts) {
    // Pass url as warmUrl so playSource warms cache AFTER 'playing' starts, avoiding duplicate concurrent fetch.
    // countFailures false agar kegagalan awal tidak mendua bila jalur blob fallback berhasil.
    return playSource(Ctor, url, false, opts, url, false).then(function (res) {
      if (res.ok) return true;
      if (res.stopped) return false;
      var alt = alternateR2Url(url);
      if (alt) {
        return playSource(Ctor, alt, false, opts, alt, false).then(function (altRes) {
          if (altRes.ok) return true;
          if (altRes.stopped) return false;
          return playBlobFallback(Ctor, alt, opts);
        });
      }
      return playBlobFallback(Ctor, url, opts);
    });
  }

  /**
   * Pemutaran audio aset R2:
   *  - in-memory cache KENA -> putar instan dari URL objek blob (<10ms).
   *  - cache persisten KENA  -> bangun URL objek dan putar dari blob lokal.
   *  - cache persisten LUPUT -> streaming langsung (`el.src = url`) + hangatkan di latar belakang.
   *    Jika streaming gagal ('error' / play() ditolak / timeout), coba SEKALI jalur blob
   *    lama sebagai jaring pengaman sebelum menjawab false.
   */
  function playUrl(url, options) {
    var opts = options || {};
    var Ctor = root.Audio;
    if (typeof Ctor !== 'function') return Promise.resolve(false);
    stop();

    if (memCache.has(url)) {
      var memObjUrl = memCache.get(url);
      memCache.delete(url);
      memCache.set(url, memObjUrl);
      return playSource(Ctor, memObjUrl, false, opts, '', true).then(function (res) {
        return res.ok;
      });
    }

    return cachedResponse(url).then(function (cached) {
      if (cached) {
        return responseToObjectUrl(cached, url).then(function (objectUrl) {
          if (objectUrl) {
            return playSource(Ctor, objectUrl, false, opts, '', true).then(function (res) {
              return res.ok;
            });
          }
          return streamWithBlobFallback(Ctor, url, opts);
        });
      }
      return streamWithBlobFallback(Ctor, url, opts);
    });
  }

  function play(request, options) {
    return resolve(request).then(function (result) {
      if (result.state !== STATE.READY) return false;
      return playUrl(result.url, options);
    });
  }

  function prefetch(request) {
    return resolve(request).then(function (result) {
      if (result.state !== STATE.READY) return false;
      if (memCache.has(result.url)) return true;
      var f = root.fetch;
      if (typeof f !== 'function') return false;
      // Mode yang sama dengan loadForPlayback. Kalau keduanya berbeda, prefetch mengisi
      // entri cache yang tidak akan pernah dicari pemutar - sukses semu yang membuat
      // pemanggil melewati prefetch mesin runtime untuk kalimat yang tetap belum siap.
      return f(result.url, { cache: 'force-cache' }).then(function (res) {
        if (!res || !res.ok) return false;
        var copy;
        try { copy = res.clone(); } catch (_) { copy = null; }
        storeResponse(result.url, res);
        if (copy && typeof copy.blob === 'function') {
          copy.blob().then(function (blob) {
            cacheInMemory(result.url, blob);
          }).catch(function () {});
        }
        return true;
      }).catch(function () { return false; });
    });
  }

  function status() {
    var m = manifest();
    return Object.freeze({
      schema: SCHEMA,
      manifest: m && m.status ? m.status() : null,
      voiceProfile: voiceProfile(),
      voiceProfiles: voiceProfiles(),
      metrics: Object.freeze(Object.assign({}, metrics)),
      playing: !!current,
      inMemoryCacheSize: memCache.size,
      persistentCache: Object.freeze({ name: CACHE_NAME, supported: cacheSupported() })
    });
  }

  function resetMetrics() {
    metrics.lookups = 0; metrics.cacheHits = 0; metrics.misses = 0;
    metrics.plays = 0; metrics.playFailures = 0; metrics.manifestErrors = 0;
    metrics.clientGenerations = 0; metrics.persistentCacheHits = 0;
    metrics.persistentCacheStores = 0; metrics.persistentCacheMisses = 0;
  }

  return Object.freeze({
    SCHEMA: SCHEMA,
    STATE: STATE,
    identify: identify,
    identifyAll: identifyAll,
    voiceProfiles: voiceProfiles,
    resolve: resolve,
    play: play,
    playUrl: playUrl,
    prefetch: prefetch,
    stop: stop,
    status: status,
    resetMetrics: resetMetrics
  });
}));