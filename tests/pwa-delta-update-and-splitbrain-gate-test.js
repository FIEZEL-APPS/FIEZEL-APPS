#!/usr/bin/env node
'use strict';
/**
 * tests/pwa-delta-update-and-splitbrain-gate-test.js
 *
 * PERMANENT ARCHITECTURAL REGRESSION GATE — Cross-Device PWA Update Resilience:
 *   1. Content-Hash Manifest Parity (`asset-hashes.js` vs `sw.js` `ASSETS` & disk).
 *   2. Delta-Hash Precache Reuse in `sw.js` `installShell()` (reuses 100% of unchanged
 *      files from `oldCache` in <50ms, fetching ONLY modified files with `cache:'reload'`).
 *   3. Mobile Cellular Flaky-Batch Retry Resilience (`fetchBatchWithMobileRetry`).
 *   4. Zero Double-Download Storm (`ensureShellCoherence()` never resurrects an outgoing
 *      shell when a newer worker or newer `fiezel-shell-*` cache exists).
 *   5. Zero Split-Brain on `?fz_upd=` (`generationalNetworkBypassUntil` ensures an outgoing
 *      SW forced to serve `index.html` N+1 also serves JS/CSS N+1 from network, never N).
 *   6. `#updateBanner` Z-Index Supremacy (`> 2147482000`, never blocked by `.fz-auth`,
 *      `.fiezel-ob`, or `.fz-tour`).
 *   7. Android WebView SW Isolation (`shouldInterceptServiceWorkerRequest` never poisons
 *      `fiezel.my.id` `SHELL_CACHE` with bundled APK files; `SwipeRefreshLayout` guarded).
 *
 * Zero real network calls (100% compliant with `tests/no-network-test.js`).
 */

const assert = require('assert');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

let passed = 0;
let failed = 0;

async function runCheck(name, fn) {
  try {
    await fn();
    passed++;
    console.log(`  ok   ${name}`);
  } catch (err) {
    failed++;
    console.error(`  FAIL ${name}\n       ${err && err.stack ? err.stack : err}`);
  }
}

function parseSwAssets(swSrc) {
  const revMatch = swSrc.match(/const SW_REV='(m025-\d+)/);
  const build = revMatch ? revMatch[1] : '';
  const m = /const ASSETS\s*=\s*\[([\s\S]*?)\];/.exec(swSrc);
  assert.ok(m, 'const ASSETS = [...] must exist in sw.js');
  const clean = m[1].replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/[^\n]*/g, '$1');
  const assets = [...clean.matchAll(/'([^']+)'/g)].map((x) => x[1]);
  return { build, assets };
}

function digestForDiskAsset(asset) {
  const rel = asset.replace(/^\.\//, '').replace(/^\/+/, '') || 'index.html';
  const raw = fs.readFileSync(path.join(ROOT, rel));
  const isText = /\.(?:html|htm|css|js|mjs|cjs|json|svg|webmanifest|txt|xml)$/i.test(rel);
  const buf = isText ? Buffer.from(raw.toString('utf8').replace(/\r\n/g, '\n'), 'utf8') : raw;
  return crypto.createHash('sha256').update(buf).digest('hex').slice(0, 16);
}

function createSwHarness(options) {
  const opts = options || {};
  const swSrc = opts.swSource || read('sw.js');
  const origin = 'https://fiezel.test';
  const scope = origin + '/app/';

  function resolveKey(reqOrUrl, ignoreSearch) {
    const raw = typeof reqOrUrl === 'string' ? reqOrUrl : String((reqOrUrl && reqOrUrl.url) || '');
    const u = new URL(raw, scope);
    return ignoreSearch ? (u.origin + u.pathname) : u.href;
  }

  class FakeHeaders {
    constructor(init) {
      this._m = new Map();
      if (init instanceof FakeHeaders) {
        init._m.forEach((v, k) => this._m.set(k, v));
      } else if (init && typeof init === 'object') {
        Object.keys(init).forEach((k) => this._m.set(k.toLowerCase(), String(init[k])));
      }
    }
    get(k) { return this._m.get(String(k).toLowerCase()) || null; }
    set(k, v) { this._m.set(String(k).toLowerCase(), String(v)); }
    forEach(cb) { this._m.forEach((v, k) => cb(v, k)); }
  }

  class FakeRequest {
    constructor(input, init) {
      const baseHref = typeof input === 'string' ? new URL(input, scope).href : input.url;
      this.url = baseHref;
      this.method = (init && init.method) || (input && input.method) || 'GET';
      this.mode = (init && init.mode) || (input && input.mode) || 'cors';
      this.cache = (init && init.cache) || (input && input.cache) || 'default';
      this.headers = new FakeHeaders((init && init.headers) || (input && input.headers));
    }
  }

  class FakeResponse {
    constructor(body, init) {
      const st = init && typeof init.status === 'number' ? init.status : 200;
      this.body = body == null ? '' : String(body);
      this.status = st;
      this.statusText = (init && init.statusText) || 'OK';
      this.ok = st >= 200 && st < 300;
      this.type = 'basic';
      this.headers = new FakeHeaders(init && init.headers);
    }
    clone() {
      return new FakeResponse(this.body, {
        status: this.status,
        statusText: this.statusText,
        headers: this.headers
      });
    }
    async text() { return this.body; }
    async json() { return JSON.parse(this.body); }
  }

  const stores = new Map();
  const stats = {
    networkFetches: [],
    addAllCalls: 0,
    deletedCaches: []
  };

  function ensureStore(name) {
    if (!stores.has(name)) stores.set(name, new Map());
    return stores.get(name);
  }

  const caches = {
    async keys() { return [...stores.keys()]; },
    async delete(name) {
      stats.deletedCaches.push(name);
      return stores.delete(name);
    },
    async match(req, matchOpts) {
      const ignoreSearch = !!(matchOpts && matchOpts.ignoreSearch);
      const targetName = matchOpts && matchOpts.cacheName;
      if (targetName) {
        const s = stores.get(targetName);
        if (!s) return undefined;
        for (const [k, v] of s.entries()) {
          if (resolveKey(k, ignoreSearch) === resolveKey(req, ignoreSearch)) return v.clone();
        }
        return undefined;
      }
      for (const s of stores.values()) {
        for (const [k, v] of s.entries()) {
          if (resolveKey(k, ignoreSearch) === resolveKey(req, ignoreSearch)) return v.clone();
        }
      }
      return undefined;
    },
    async open(name) {
      const s = ensureStore(name);
      return {
        async keys() { return [...s.keys()].map((u) => new FakeRequest(u)); },
        async match(req, matchOpts) {
          const ignoreSearch = !!(matchOpts && matchOpts.ignoreSearch);
          for (const [k, v] of s.entries()) {
            if (resolveKey(k, ignoreSearch) === resolveKey(req, ignoreSearch)) return v.clone();
          }
          return undefined;
        },
        async put(req, res) {
          s.set(resolveKey(req, false), res.clone());
        },
        async delete(req) {
          return s.delete(resolveKey(req, false));
        },
        async addAll(reqs) {
          stats.addAllCalls++;
          if (typeof opts.onAddAll === 'function') {
            opts.onAddAll(reqs, stats.addAllCalls);
          }
          for (const r of reqs) {
            const res = await fetch(r);
            if (!res || !res.ok) throw new Error('addAll non-200 for ' + (r.url || r));
            s.set(resolveKey(r, false), res.clone());
          }
        }
      };
    }
  };

  const fetch = async (reqOrUrl) => {
    const req = reqOrUrl instanceof FakeRequest ? reqOrUrl : new FakeRequest(reqOrUrl);
    stats.networkFetches.push({ url: req.url, cache: req.cache, mode: req.mode });
    if (typeof opts.respondNetwork === 'function') {
      const custom = await opts.respondNetwork(req, FakeResponse);
      if (custom) return custom;
    }
    return new FakeResponse('fresh:' + new URL(req.url).pathname, { status: 200 });
  };

  const listeners = {};
  const sandbox = {
    console,
    URL,
    Headers: FakeHeaders,
    Request: FakeRequest,
    Response: FakeResponse,
    caches,
    fetch,
    setTimeout: (fn) => { fn(); return 1; },
    clearTimeout: () => {},
    FIEZEL_VERSION: '5.19.0',
    FIEZEL_ASSET_HASHES: opts.assetHashes || undefined,
    location: new URL(scope + 'sw.js'),
    registration: opts.registration || { scope, update: async () => {} },
    clients: { matchAll: async () => [] },
    addEventListener(type, fn) { listeners[type] = fn; },
    skipWaiting() { sandbox.__skippedWaiting = true; },
    importScripts() {}
  };
  sandbox.self = sandbox;
  sandbox.globalThis = sandbox;

  if (typeof opts.seedStores === 'function') {
    opts.seedStores({ ensureStore, resolveKey, FakeResponse, FakeRequest });
  }

  vm.createContext(sandbox);
  vm.runInContext(swSrc, sandbox, { filename: 'sw.js', timeout: 5000 });

  return {
    sandbox,
    listeners,
    stores,
    stats,
    FakeRequest,
    FakeResponse,
    scope,
    async dispatchInstall() {
      let p;
      listeners.install({ waitUntil: (pr) => { p = pr; } });
      await p;
    },
    async dispatchMessage(data) {
      let p;
      const replies = [];
      listeners.message({
        data,
        ports: [{ postMessage: (msg) => replies.push(msg) }],
        waitUntil: (pr) => { p = pr; }
      });
      if (p) await p;
      return replies;
    },
    async dispatchFetch(url, init) {
      const req = new FakeRequest(url, init);
      let p;
      listeners.fetch({
        request: req,
        respondWith: (pr) => { p = pr; },
        waitUntil: () => {}
      });
      return p;
    }
  };
}

(async function main() {
  console.log('=== PWA Delta-Precache, Zero-Split-Brain & Mobile Resilience Gate ===');

  const swRaw = read('sw.js');
  const { build: curBuild, assets } = parseSwAssets(swRaw);

  await runCheck('1. asset-hashes.js exists and matches 100% of sw.js ASSETS & disk SHA-256 digests', () => {
    assert.ok(fs.existsSync(path.join(ROOT, 'asset-hashes.js')), 'asset-hashes.js must exist at repo root');
    const hashCtx = { self: {} };
    vm.createContext(hashCtx);
    vm.runInContext(read('asset-hashes.js'), hashCtx, { filename: 'asset-hashes.js' });
    const pack = hashCtx.self.FIEZEL_ASSET_HASHES;
    assert.ok(pack && pack.schema === 'fiezel-asset-hashes-v1', 'FIEZEL_ASSET_HASHES schema must be v1');
    assert.strictEqual(pack.build, curBuild, `asset-hashes.js build (${pack.build}) must match sw.js (${curBuild})`);
    assert.strictEqual(pack.assetCount, assets.length, 'assetCount must match ASSETS.length');
    for (const asset of assets) {
      const expected = digestForDiskAsset(asset);
      assert.strictEqual(pack.files[asset], expected, `Digest mismatch for ${asset}`);
    }
  });

  await runCheck('2. Delta-Hash Precache reuses unchanged files from oldCache with ZERO redundant network fetches', async () => {
    const prevBuild = 'm025-800';
    const prevShellName = `fiezel-shell-${prevBuild}-prev`;
    const changedSet = new Set(['./', './index.html', './app.js', './style.css', './core-config.js']);
    const curFiles = {};
    const prevFiles = {};
    for (const a of assets) {
      prevFiles[a] = 'aaaa1111bbbb2222';
      curFiles[a] = changedSet.has(a) ? 'cccc3333dddd4444' : 'aaaa1111bbbb2222';
    }

    const h = createSwHarness({
      assetHashes: {
        schema: 'fiezel-asset-hashes-v1',
        build: curBuild,
        files: curFiles,
        baselines: { [prevBuild]: prevFiles }
      },
      seedStores({ ensureStore, resolveKey, FakeResponse }) {
        const oldStore = ensureStore(prevShellName);
        for (const a of assets) {
          oldStore.set(resolveKey(a, false), new FakeResponse('cached-v800:' + a, { status: 200 }));
        }
      }
    });

    await h.dispatchInstall();

    const fetchedPaths = h.stats.networkFetches.map((f) => new URL(f.url).pathname);
    assert.strictEqual(
      h.stats.networkFetches.length,
      changedSet.size,
      `Expected ONLY ${changedSet.size} changed files fetched over network, got ${h.stats.networkFetches.length}: ${fetchedPaths.slice(0, 10).join(', ')}`
    );
    assert.ok(
      h.stats.networkFetches.every((f) => f.cache === 'reload'),
      'Every changed file fetched during installShell must use cache: "reload"'
    );

    // Verify the new SHELL_CACHE holds all 370 entries (5 fresh + 365 delta-reused)
    const newShellName = [...h.stores.keys()].find((k) => k.startsWith(`fiezel-shell-${curBuild}`));
    assert.ok(newShellName, 'New SHELL_CACHE must be created');
    const uniqueExpectedKeys = new Set(assets.map((a) => new URL(a, h.scope).href));
    assert.strictEqual(
      h.stores.get(newShellName).size,
      uniqueExpectedKeys.size,
      'New SHELL_CACHE must contain 100% of ASSETS after delta install'
    );

    // Verify old active shell was NOT deleted prematurely during install (only in activate)
    assert.ok(h.stores.has(prevShellName), 'installShell must NOT delete active oldShellName before activate');

    // Verify DELTA_META_CACHE persisted current build hashes for arbitrary future jumps
    assert.ok(h.stores.has('fiezel-delta-meta-v1'), 'fiezel-delta-meta-v1 must persist installed build hashes');
  });

  await runCheck('3. Mobile flaky-batch retry recovers cleanly when cache.addAll fails once on cellular drop', async () => {
    let threwOnce = false;
    const prevBuild = 'm025-800';
    const curFiles = {};
    const prevFiles = {};
    for (const a of assets) {
      prevFiles[a] = '1111222233334444';
      curFiles[a] = a === './app.js' ? '9999888877776666' : '1111222233334444';
    }

    const h = createSwHarness({
      assetHashes: {
        schema: 'fiezel-asset-hashes-v1',
        build: curBuild,
        files: curFiles,
        baselines: { [prevBuild]: prevFiles }
      },
      onAddAll() {
        if (!threwOnce) {
          threwOnce = true;
          throw new Error('Simulated mobile 4G packet reset during addAll');
        }
      },
      seedStores({ ensureStore, resolveKey, FakeResponse }) {
        const oldStore = ensureStore(`fiezel-shell-${prevBuild}-prev`);
        for (const a of assets) {
          oldStore.set(resolveKey(a, false), new FakeResponse('cached:' + a, { status: 200 }));
        }
      }
    });

    await h.dispatchInstall();
    assert.strictEqual(threwOnce, true, 'addAll failure must have been triggered');
    const newShellName = [...h.stores.keys()].find((k) => k.startsWith(`fiezel-shell-${curBuild}`));
    const appEntry = h.stores.get(newShellName).get(h.scope + 'app.js');
    assert.ok(appEntry && appEntry.body.includes('fresh:/app/app.js'), 'Per-item retry must populate ./app.js cleanly');
  });

  await runCheck('4. ensureShellCoherence never triggers 96 MB double-download when newer shell or waiting SW exists', async () => {
    const h = createSwHarness({
      registration: {
        scope: 'https://fiezel.test/app/',
        waiting: { state: 'installed' },
        update: async () => {}
      },
      seedStores({ ensureStore, resolveKey, FakeResponse }) {
        // Outgoing SHELL_CACHE is empty (simulating premature delete), while newer shell m025-99999 exists
        ensureStore(`fiezel-shell-m025-99999-next`).set(
          resolveKey('./index.html', false),
          new FakeResponse('<html></html>', { status: 200 })
        );
      }
    });

    await h.dispatchMessage({ type: 'FIEZEL_HEALTH_PING' });
    assert.strictEqual(
      h.stats.networkFetches.length,
      0,
      `Outgoing SW must perform ZERO shell downloads when waiting worker / newer shell exists, got ${h.stats.networkFetches.length}`
    );
    assert.ok(
      h.stores.has('fiezel-shell-m025-99999-next'),
      'ensureShellCoherence must NEVER delete a newer fiezel-shell-* cache'
    );
  });

  await runCheck('5. Zero Split-Brain: ?fz_upd= on outgoing SW serves matching newer JS/CSS from network instead of stale SHELL_CACHE', async () => {
    const nextBuild = 'm025-99999';
    const h = createSwHarness({
      seedStores({ ensureStore, resolveKey, FakeResponse }) {
        const curShell = ensureStore(`fiezel-shell-${curBuild}-unified-grammar-20261002`);
        // Match exact SW_REV from sw.js
        const exactRev = (swRaw.match(/const SW_REV='([^']+)'/) || [])[1];
        const exactStore = ensureStore(`fiezel-shell-${exactRev}`);
        exactStore.set(resolveKey('./index.html', false), new FakeResponse(`<meta name="fz-build" content="${curBuild}">`, { status: 200 }));
        exactStore.set(resolveKey('./core-config.js', false), new FakeResponse(`self.FIEZEL_PAGE_BUILD='${curBuild}';`, { status: 200 }));
        void curShell;
      },
      respondNetwork(req, FakeResponse) {
        if (req.url.includes('index.html') || req.mode === 'navigate') {
          return new FakeResponse(`<!doctype html><meta name="fz-build" content="${nextBuild}">`, { status: 200 });
        }
        if (req.url.endsWith('/core-config.js')) {
          return new FakeResponse(`self.FIEZEL_PAGE_BUILD='${nextBuild}';`, { status: 200 });
        }
        return null;
      }
    });

    const navRes = await h.dispatchFetch('https://fiezel.test/app/?fz_upd=1700000001', { mode: 'navigate' });
    const navHtml = await navRes.text();
    assert.ok(navHtml.includes(nextBuild), 'Update navigation must return fresh network HTML');

    const subRes = await h.dispatchFetch('https://fiezel.test/app/core-config.js', { mode: 'cors' });
    const subJs = await subRes.text();
    assert.ok(
      subJs.includes(nextBuild),
      `Subresource after ?fz_upd= generational mismatch MUST come from network (${nextBuild}), got stale: ${subJs}`
    );
  });

  await runCheck('6. #updateBanner z-index strictly exceeds .fz-auth, .fiezel-ob, and .fz-tour overlays', () => {
    const css = read('style.css');
    const html = read('index.html');
    const bannerRule = (css.match(/\.update-banner\{[^}]*\}/) || [''])[0];
    const bannerZ = Number((bannerRule.match(/z-index:(\d+)/) || [])[1] || 0);
    const authRule = (html.match(/\.fiezel-splash,\.fiezel-ob,\.fz-auth\{[^}]*\}/) || [''])[0];
    const authZ = Number((authRule.match(/z-index:(\d+)/) || [])[1] || 2147482000);

    assert.ok(bannerZ > authZ, `.update-banner z-index (${bannerZ}) must be strictly greater than .fz-auth/.fiezel-ob (${authZ})`);
    assert.ok(/pointer-events:none/.test(bannerRule), '.update-banner wrapper must keep pointer-events:none so surrounding UI stays interactive');
    const cardRule = (css.match(/\.update-banner-card\{[^}]*\}/) || [''])[0];
    assert.ok(/pointer-events:auto/.test(cardRule), '.update-banner-card must keep pointer-events:auto so buttons are clickable');
  });

  await runCheck('7. Android WebView isolates live fiezel.my.id SW cache from stale APK assets & guards SwipeRefreshLayout', () => {
    const factoryJava = read('android/app/src/main/java/id/my/fiezel/app/loader/FiezelAssetLoaderFactory.java');
    const mainJava = read('android/app/src/main/java/id/my/fiezel/app/MainActivity.java');

    assert.ok(
      factoryJava.includes('shouldInterceptServiceWorkerRequest'),
      'FiezelAssetLoaderFactory must define shouldInterceptServiceWorkerRequest'
    );
    assert.ok(
      factoryJava.includes('path.endsWith("/sw.js")') && factoryJava.includes('path.endsWith("/asset-hashes.js")'),
      'FiezelAssetLoaderFactory must never intercept /sw.js or /asset-hashes.js with stale APK assets'
    );
    assert.ok(
      mainJava.includes('shouldInterceptServiceWorkerRequest(request.getUrl())'),
      'MainActivity ServiceWorkerClientCompat must route through shouldInterceptServiceWorkerRequest'
    );
    assert.ok(
      mainJava.includes('swipeRefreshLayout.setEnabled(isOfflineVisible)') && mainJava.includes('swipeRefreshLayout.setEnabled(show)'),
      'MainActivity must restrict SwipeRefreshLayout to offline screen so inner SPA scrolling never reloads mid-session'
    );
  });

  await runCheck('8. Installed-PWA Blank-Screen Immunity: stale quizActive stripped on boot/save and #app never opens empty', () => {
    const appCode = read('app.js');
    const bootTail = read('features/ui/fiezel-boot-tail.js');

    assert.ok(
      /view:'home',quizActive:false,quizType:null/.test(appCode),
      'sanitizeState must unconditionally reset quizActive:false and quizType:null on boot'
    );
    assert.ok(
      /JSON\.stringify\(\{\.\.\.state,quizActive:false,quizType:null\}\)/.test(appCode) &&
        /global\.quizActive=false;global\.quizType=null;/.test(appCode),
      'saveFlushWrite must never persist quizActive:true into localStorage across courses'
    );
    assert.ok(
      appCode.includes('function hasLiveQuizDom()') &&
        appCode.includes('if(!hasLiveQuizDom()){state.quizActive=false;state.quizType=null}') &&
        appCode.includes('!$("app")?.children?.length)render()'),
      'openApp() must reset orphaned quizActive and guarantee render() whenever #app is empty'
    );
    assert.ok(
      appCode.includes('if(!VALID_VIEWS.has(state.view)||targetLangSurfaceBlocked(state.view)') &&
        appCode.includes('if(appContainer&&!appContainer.children?.length&&!String(appContainer.innerHTML||"").trim()){state.view="home";try{home()}catch(_){}}'),
      'renderInner() must clamp unknown views and fall back to home() if #app would otherwise remain empty'
    );
    assert.ok(
      bootTail.includes('checkBlankAppShell') && appCode.includes('window.__fiezelEnsureRendered='),
      'fiezel-boot-tail.js must guard against blank #app after fz-app-open via __fiezelEnsureRendered'
    );
  });

  await runCheck('9. FiezelOfflineVault IndexedDB openDatabase/getBank survives hung/blocked IDB within 2s', async () => {
    const vaultSrc = read('features/security/fiezel-offline-vault.js');
    assert.ok(
      vaultSrc.includes('req.onblocked') && !/delTx\s*=\s*db\.transaction\(STORE_NAME,\s*['"]readwrite['"]\)/.test(vaultSrc),
      'FiezelOfflineVault must handle onblocked and avoid spawning readwrite delete storms inside getBank()'
    );

    const vaultBox = {
      console,
      setTimeout,
      clearTimeout,
      Uint8Array,
      ArrayBuffer,
      TextEncoder,
      TextDecoder,
      Buffer,
      FIEZEL_PAGE_BUILD: 'm025-999',
      // Simulate wedged browser IndexedDB where open() never fires any callback
      indexedDB: {
        open() { return {}; }
      }
    };
    vaultBox.self = vaultBox;
    vaultBox.globalThis = vaultBox;
    vm.createContext(vaultBox);
    vm.runInContext(vaultSrc, vaultBox, { filename: 'fiezel-offline-vault.js', timeout: 5000 });

    const t0 = Date.now();
    const miss = await vaultBox.FiezelOfflineVault.getBank('vocabulary-master.json');
    const elapsed = Date.now() - t0;
    assert.strictEqual(miss, null, 'Hung IndexedDB getBank() must resolve null via fallback');
    assert.ok(elapsed < 2200, `Hung IndexedDB getBank() must time out cleanly (<2200ms), took ${elapsed}ms`);
  });

  await runCheck('10. Cold/Mobile Bank Download Protection: SW ceiling, lazy loader, and boot JSON retry', () => {
    const bootTail = read('features/ui/fiezel-boot-tail.js');
    const lazySrc = read('fiezel-lazy-loader.js');
    const html = read('index.html');

    const ceilingMatch = bootTail.match(/var swCeiling\s*=\s*setTimeout\(runSwOnce,\s*(\d+)\)/);
    assert.ok(ceilingMatch && Number(ceilingMatch[1]) >= 20000, 'Cold-boot swCeiling must be >= 20000ms so SW precache never starves initial bank downloads');

    const lazyMatch = lazySrc.match(/var FALLBACK_DELAY_MS\s*=\s*(\d+)/);
    assert.ok(lazyMatch && Number(lazyMatch[1]) >= 15000 && lazySrc.includes("classList.contains('fz-booting')"), 'Lazy loader must wait >= 15000ms fallback and hold while fz-booting is active');

    const bootFetchMatch = html.match(/var bootFetchTimeoutMs\s*=\s*(\d+)/);
    assert.ok(bootFetchMatch && Number(bootFetchMatch[1]) >= 20000 && html.includes('doSingleJsonFetch'), 'index.html boot JSON guard must allow >= 20000ms and retry transient failures once');
  });

  console.log(`\npwa-delta-update-and-splitbrain-gate-test: ${passed}/${passed + failed} PASS`);
  if (failed > 0) process.exit(1);
})();
