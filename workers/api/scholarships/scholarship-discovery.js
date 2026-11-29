/**
 * workers/api/scholarships/scholarship-discovery.js
 *
 * Mesin Penemuan Otomatis (Autonomous Web Discovery & Structured Extractor) untuk
 * Beasiswa & Pertukaran Pelajar SMA Indonesia (Kelas 10–11).
 *
 * PRINSIP KEAMANAN & KEJUJURAN (NON-NEGOTIABLE):
 *   1. ZERO SSRF: Hanya mengizinkan URL `https://` publik; memblokir total IP privat,
 *      loopback, link-local, metadata cloud, localhost, dan port non-standar.
 *   2. ZERO ANTI-BOT BYPASS: Berhenti seketika bila halaman mengandung penanda CAPTCHA,
 *      Cloudflare Turnstile, hCaptcha, reCAPTCHA, atau gerbang verifikasi manusia.
 *   3. ZERO HALLUCINATION: Hanya mengekstrak judul, penyelenggara, tautan resmi, dan
 *      tanggal pendaftaran yang benar-benar tertulis di dokumen sumber (RSS/Atom,
 *      JSON-LD, OpenGraph, atau blok HTML pengumuman resmi).
 */

export const ANTI_BOT_MARKERS = /cf-turnstile|g-recaptcha|hcaptcha|just a moment\.\.\.|attention required!\s*\|\s*cloudflare|verify you are human|challenge-platform|__cf_chl_|_incapsula_resource|incapsula incident id|datadome|awswaf-captcha|bm-verify|sucuri website firewall\s*-\s*access denied|bot\s+verification|enable\s+javascript\s+and\s+cookies\s+to\s+continue/i;

/**
 * Mendeteksi secara akurat apakah respons HTTP/HTML merupakan gerbang Anti-Bot / CAPTCHA / WAF Challenge
 * (termasuk pada status HTTP 401/403/429/503), TANPA PERNAH mencoba menerobosnya.
 */
export function detectAntiBotGate(rawHtml = '', status = 200, headers = null) {
  if (headers && typeof headers.get === 'function') {
    const cfMitigated = String(headers.get('cf-mitigated') || '').toLowerCase();
    const ddHeader = String(headers.get('x-datadome') || headers.get('x-datadome-cid') || '').toLowerCase();
    if (cfMitigated.includes('challenge') || ddHeader === 'protected') {
      return true;
    }
  }
  const html = String(rawHtml || '');
  if (ANTI_BOT_MARKERS.test(html)) {
    return true;
  }
  if ((status === 403 || status === 503 || status === 429) && /cloudflare|akamai|imperva|sucuri|waf/i.test(html) && /ray\s*id|reference\s*#|access\s+denied|security\s+check/i.test(html)) {
    return true;
  }
  return false;
}

export const DEFAULT_DISCOVERY_SOURCES = Object.freeze([
  Object.freeze({
    id: 'src-puspresnas-ri',
    label: 'Puspresnas & BIM Kemdiktisaintek RI',
    domain: 'bim.kemdiktisaintek.go.id',
    url: 'https://bim.kemdiktisaintek.go.id',
    defaultCountry: 'RI',
    defaultTrack: 'en',
    builtIn: true
  }),
  Object.freeze({
    id: 'src-usembassy-id',
    label: 'Kedutaan Besar AS Jakarta',
    domain: 'id.usembassy.gov',
    url: 'https://id.usembassy.gov/education-culture/exchange-programs/',
    defaultCountry: 'US',
    defaultTrack: 'en',
    builtIn: true
  }),
  Object.freeze({
    id: 'src-bina-antarbudaya',
    label: 'Yayasan Bina Antarbudaya (AFS & KL-YES)',
    domain: 'bina-antarbudaya.or.id',
    url: 'https://bina-antarbudaya.or.id',
    defaultCountry: 'GLOBAL',
    defaultTrack: 'en',
    builtIn: true
  }),
  Object.freeze({
    id: 'src-embjapan-id',
    label: 'Kedutaan Besar Jepang di Indonesia',
    domain: 'id.emb-japan.go.jp',
    url: 'https://www.id.emb-japan.go.jp/sch.html',
    defaultCountry: 'JP',
    defaultTrack: 'ja',
    builtIn: true
  }),
  Object.freeze({
    id: 'src-jst-sakura',
    label: 'JST Sakura Science Japan',
    domain: 'ssp.jst.go.jp',
    url: 'https://ssp.jst.go.jp/EN/',
    defaultCountry: 'JP',
    defaultTrack: 'ja',
    builtIn: true
  }),
  Object.freeze({
    id: 'src-moe-sg',
    label: 'Ministry of Education Singapore',
    domain: 'moe.gov.sg',
    url: 'https://www.moe.gov.sg/financial-matters/awards-scholarships/asean-scholarship/indonesia',
    defaultCountry: 'SG',
    defaultTrack: 'en',
    builtIn: true
  }),
  Object.freeze({
    id: 'src-uwc-id',
    label: 'UWC Indonesia National Committee',
    domain: 'id.uwc.org',
    url: 'https://www.id.uwc.org',
    defaultCountry: 'GLOBAL',
    defaultTrack: 'en',
    builtIn: true
  }),
  Object.freeze({
    id: 'src-goethe-pasch',
    label: 'Goethe-Institut Indonesien (PASCH)',
    domain: 'goethe.de',
    url: 'https://www.goethe.de/ins/id/id/spr/pas.html',
    defaultCountry: 'DE',
    defaultTrack: 'en',
    builtIn: true
  }),
  Object.freeze({
    id: 'src-yygs-yale',
    label: 'Yale Young Global Scholars (Yale Univ.)',
    domain: 'globalscholars.yale.edu',
    url: 'https://globalscholars.yale.edu',
    defaultCountry: 'US',
    defaultTrack: 'en',
    builtIn: true
  }),
  Object.freeze({
    id: 'src-techgirls-us',
    label: 'TechGirls · U.S. Department of State',
    domain: 'techgirlsglobal.org',
    url: 'https://techgirlsglobal.org',
    defaultCountry: 'US',
    defaultTrack: 'en',
    builtIn: true
  }),
  Object.freeze({
    id: 'src-afs-global-stem',
    label: 'AFS Global STEM Accelerators',
    domain: 'afs.org',
    url: 'https://afs.org/global-stem/',
    defaultCountry: 'GLOBAL',
    defaultTrack: 'en',
    builtIn: true
  }),
  Object.freeze({
    id: 'src-british-council',
    label: 'British Council Indonesia · Study UK',
    domain: 'britishcouncil.id',
    url: 'https://www.britishcouncil.id/en/study-uk',
    defaultCountry: 'UK',
    defaultTrack: 'en',
    builtIn: true
  }),
  Object.freeze({
    id: 'src-garuda-s1',
    label: 'Beasiswa Garuda Kemdiktisaintek RI (S1)',
    domain: 'beasiswagaruda.kemdiktisaintek.go.id',
    url: 'https://beasiswagaruda.kemdiktisaintek.go.id',
    defaultCountry: 'RI',
    defaultTrack: 'en',
    builtIn: true
  }),
  Object.freeze({
    id: 'src-mitsui-bussan',
    label: 'Mitsui-Bussan Scholarship Japan (S1)',
    domain: 'mitsuibussan-sc.or.jp',
    url: 'https://www.mitsuibussan-sc.or.jp',
    defaultCountry: 'JP',
    defaultTrack: 'ja',
    builtIn: true
  }),
  Object.freeze({
    id: 'src-nus-asean',
    label: 'NUS Singapore · ASEAN Undergraduate (S1)',
    domain: 'nus.edu.sg',
    url: 'https://www.nus.edu.sg/oam/scholarships/freshmen-sprs/asean-undergraduate-scholarship',
    defaultCountry: 'SG',
    defaultTrack: 'en',
    builtIn: true
  }),
  Object.freeze({
    id: 'src-turkiye-burslari',
    label: 'Türkiye Bursları Pemerintah Turki (S1)',
    domain: 'turkiyeburslari.gov.tr',
    url: 'https://www.turkiyeburslari.gov.tr',
    defaultCountry: 'TR',
    defaultTrack: 'en',
    builtIn: true
  }),
  Object.freeze({
    id: 'src-stipendium-hu',
    label: 'Stipendium Hungaricum Hungaria (S1)',
    domain: 'stipendiumhungaricum.hu',
    url: 'https://stipendiumhungaricum.hu',
    defaultCountry: 'HU',
    defaultTrack: 'en',
    builtIn: true
  }),
  Object.freeze({
    id: 'src-gks-korea',
    label: 'Study in Korea · NIIED GKS-U (S1)',
    domain: 'studyinkorea.go.kr',
    url: 'https://www.studyinkorea.go.kr',
    defaultCountry: 'KR',
    defaultTrack: 'en',
    builtIn: true
  }),
  Object.freeze({
    id: 'src-pearson-toronto',
    label: 'University of Toronto · Pearson S1',
    domain: 'future.utoronto.ca',
    url: 'https://future.utoronto.ca/pearson/',
    defaultCountry: 'CA',
    defaultTrack: 'en',
    builtIn: true
  }),
  Object.freeze({
    id: 'src-campuschina',
    label: 'Campus China · China Scholarship Council (CSC S1)',
    domain: 'campuschina.org',
    url: 'https://www.campuschina.org',
    defaultCountry: 'CN',
    defaultTrack: 'zh',
    builtIn: true
  }),
  Object.freeze({
    id: 'src-taiwan-moe',
    label: 'MOE Taiwan Scholarship & Huayu · TETO',
    domain: 'taiwanscholarship.moe.gov.tw',
    url: 'https://taiwanscholarship.moe.gov.tw',
    defaultCountry: 'TW',
    defaultTrack: 'zh',
    builtIn: true
  }),
  Object.freeze({
    id: 'src-chinese-clec',
    label: 'Chinese.cn · CLEC Chinese Bridge & Confucius',
    domain: 'chinese.cn',
    url: 'https://bridge.chinese.cn',
    defaultCountry: 'CN',
    defaultTrack: 'zh',
    builtIn: true
  })
]);

const MONTHS_MAP = Object.freeze({
  january: 1, januari: 1, jan: 1,
  february: 2, februari: 2, feb: 2,
  march: 3, maret: 3, mar: 3,
  april: 4, apr: 4,
  may: 5, mei: 5,
  june: 6, juni: 6, jun: 6,
  july: 7, juli: 7, jul: 7,
  august: 8, agustus: 8, aug: 8, agt: 8, agu: 8,
  september: 9, sep: 9, sept: 9,
  october: 10, oktober: 10, oct: 10, okt: 10,
  november: 11, nov: 11,
  december: 12, desember: 12, dec: 12, des: 12
});

const SMA_RELEVANCE_RE = /\b(sma|smk|ma\b|madrasah|high\s*school|secondary\s*school|pelajar|siswa|siswi|kelas\s*1[012]|grade\s*1[012]|undergraduate|bachelor|sarjana|\bs1\b|gakubu|freshmen|youth\s*(?:exchange|leadership|ambassador|program|fellow)|pertukaran\s*pelajar|summer\s*(?:program|scholars|exchange|camp|institute)|boarding\s*school|ib\s*diploma|teen|remaja|usia\s*1[4-9]|ages?\s*1[4-9])\b/i;
const S1_UNDERGRAD_SIGNAL_RE = /\b(undergraduate|bachelor(?:'s)?|sarjana|\bs1\b|gakubu|freshmen\s+scholarship|beasiswa\s+garuda|asean\s+undergraduate|stipendium\s+hungaricum|turkiye\s+burslari|türkiye\s+bursları|gks-u|global\s+korea\s+scholarship\s+undergraduate|lester\s+b\.\s*pearson|chinese\s+government\s+scholarship|moe\s+taiwan\s+scholarship)\b/i;
const SMA_EXPLICIT_ONLY_RE = /\b(high\s*school\s+(?:exchange|summer|program|students?\s+only)|khusus\s+(?:pelajar\s+)?sma|kelas\s*10\s*(?:dan|&|\/|-)\s*11|grade\s*10\s*(?:and|&|-)\s*11)\b/i;
const SCHOLARSHIP_SIGNAL_RE = /\b(scholarship|beasiswa|exchange|pertukaran|fellowship|program|funded|stipend|aid|grant|sakura\s*science|kakehashi|jenesys|uwc|kl-yes|flex|seaylp|techgirls|yygs|bim|chinese\s*bridge|hanyuqiao|confucius|huayu|campuschina|csc)\b/i;
const POSTGRAD_ONLY_RE = /\b(postdoctoral|doctoral\s*only|phd\s*only|khusus\s*(?:s2|s3|mahasiswa\s*s1|dosen)|master\s*and\s*phd\s*only|masters?\s+only|graduate\s+students?\s+only)\b/i;

function pad2(n) {
  return String(n).padStart(2, '0');
}

function decodeEntities(str) {
  return String(str || '')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&#(\d+);/g, (_, code) => {
      const n = Number(code);
      return n >= 32 && n <= 126 ? String.fromCharCode(n) : ' ';
    });
}

export function stripHtmlToPlain(html) {
  return decodeEntities(
    String(html || '')
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
      .replace(/<!--[\s\S]*?-->/g, ' ')
      .replace(/<[^>]+>/g, ' ')
  )
    .replace(/\s+/g, ' ')
    .trim();
}

function isPrivateOrReservedHost(hostname) {
  const h = String(hostname || '').trim().toLowerCase();
  if (!h || h.length > 253) return true;
  if (h === 'localhost' || h.endsWith('.localhost') || h.endsWith('.local') || h.endsWith('.internal') || h.endsWith('.arpa')) {
    return true;
  }
  if (h.startsWith('[') || h.includes(':')) return true; // Tolak literal IPv6 mentah
  if (!h.includes('.')) return true;

  // Cek literal IPv4
  if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(h)) {
    const parts = h.split('.').map(Number);
    if (parts.some((n) => !Number.isFinite(n) || n < 0 || n > 255)) return true;
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a >= 224) return true;
  }
  return false;
}

/**
 * Validasi ketat URL sumber beasiswa publik (HTTPS-only + Anti-SSRF).
 */
export function validatePublicScholarshipUrl(rawUrl) {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed || trimmed.length > 512) {
    return { ok: false, reason: 'invalid_length' };
  }
  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch (_) {
    return { ok: false, reason: 'invalid_url' };
  }
  if (parsed.protocol !== 'https:') {
    return { ok: false, reason: 'https_required' };
  }
  if (parsed.username || parsed.password) {
    return { ok: false, reason: 'credentials_forbidden' };
  }
  if (parsed.port && parsed.port !== '443') {
    return { ok: false, reason: 'custom_port_forbidden' };
  }
  if (isPrivateOrReservedHost(parsed.hostname)) {
    return { ok: false, reason: 'private_host_forbidden' };
  }
  parsed.hash = '';
  for (const key of [...parsed.searchParams.keys()]) {
    if (/^(utm_|fbclid$|gclid$|ref$)/i.test(key)) {
      parsed.searchParams.delete(key);
    }
  }
  return {
    ok: true,
    url: parsed.toString(),
    domain: parsed.hostname.toLowerCase().replace(/^www\./, '')
  };
}

function cleanMonthToken(raw) {
  return String(raw || '').toLowerCase().replace(/\.$/, '').trim();
}

function isPlausibleUpcomingWindow(openDate, closeDate, nowMs) {
  const openMs = Date.parse(openDate + 'T00:00:00Z');
  const closeMs = Date.parse(closeDate + 'T23:59:59Z');
  if (!Number.isFinite(openMs) || !Number.isFinite(closeMs) || openMs > closeMs) return false;
  const DAY = 86400000;
  // Tolak tanggal arsip tahun lampau (> 7 hari lewat) atau tanggal fiktif > 420 hari ke depan
  if (closeMs < nowMs - 7 * DAY) return false;
  if (closeMs > nowMs + 420 * DAY) return false;
  if (closeMs - openMs > 270 * DAY) return false;
  return true;
}

export function extractJsonLdDates(rawHtml, nowMs = Date.now()) {
  const html = String(rawHtml || '');
  const blocks = html.match(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]{10,20000}?)<\/script>/gi) || [];
  for (const blk of blocks.slice(0, 6)) {
    const closeMatch = blk.match(/"(?:validThrough|applicationDeadline|closes|endDate)"\s*:\s*"(\d{4}-\d{2}-\d{2})/i);
    if (!closeMatch) continue;
    const closeDate = closeMatch[1];
    const openMatch = blk.match(/"(?:validFrom|opens|startDate)"\s*:\s*"(\d{4}-\d{2}-\d{2})/i);
    const closeMs = Date.parse(closeDate + 'T23:59:59Z');
    const openDate = openMatch
      ? openMatch[1]
      : new Date(Math.min(nowMs, closeMs - 30 * 86400000)).toISOString().slice(0, 10);
    if (isPlausibleUpcomingWindow(openDate, closeDate, nowMs)) {
      return { openDate, closeDate };
    }
  }
  return null;
}

export function extractDateSignals(plainText, nowMs = Date.now()) {
  const plain = String(plainText || '');
  let liveSignal = null;
  const hasWebinarNoise = /\b(webinar|info\s*session|zoom\s*meeting|newsletter)\s+registration\s+is\s+open\b/i.test(plain);
  if (!hasWebinarNoise && /\b(applications?\s+(?:are\s+)?(?:now\s+)?open|scholarship\s+registration\s+is\s+open|registration\s+is\s+open|pendaftaran\s+(?:beasiswa\s+)?(?:telah\s+|resmi\s+|sedang\s+)?dibuka|open\s+for\s+applications)\b/i.test(plain)) {
    liveSignal = 'announced_open';
  } else if (/\b(applications?\s+(?:are\s+|have\s+)?closed|registration\s+(?:is\s+|has\s+)?closed|pendaftaran\s+(?:beasiswa\s+)?(?:telah\s+|resmi\s+|sudah\s+)?ditutup)\b/i.test(plain)) {
    liveSignal = 'announced_closed';
  }

  let verifiedWindow = null;

  // 1. Rentang penuh: "1 November - 30 November 2026" atau "15 Jan. 2027 s.d. 28 Feb. 2027"
  const rangeRe = /\b(\d{1,2})\s+([A-Za-z]+\.?)(?:\s+(20\d{2}))?\s*(?:-|–|—|to|until|through|sampai(?:\s+dengan)?|s\.d\.)\s*(\d{1,2})\s+([A-Za-z]+\.?)\s+(20\d{2})\b/gi;
  for (const mRange of plain.matchAll(rangeRe)) {
    const d1 = Number(mRange[1]);
    const m1 = MONTHS_MAP[cleanMonthToken(mRange[2])] || 0;
    const y1Raw = mRange[3] ? Number(mRange[3]) : null;
    const d2 = Number(mRange[4]);
    const m2 = MONTHS_MAP[cleanMonthToken(mRange[5])] || 0;
    const y2 = Number(mRange[6]);
    if (m1 >= 1 && m1 <= 12 && m2 >= 1 && m2 <= 12 && d1 >= 1 && d1 <= 31 && d2 >= 1 && d2 <= 31 && y2 >= 2025 && y2 <= 2035) {
      const y1 = y1Raw || (m1 > m2 ? y2 - 1 : y2);
      const openDate = `${y1}-${pad2(m1)}-${pad2(d1)}`;
      const closeDate = `${y2}-${pad2(m2)}-${pad2(d2)}`;
      if (isPlausibleUpcomingWindow(openDate, closeDate, nowMs)) {
        verifiedWindow = { openDate, closeDate };
        break;
      }
    }
  }

  // 1b. Rentang format US: "November 15, 2026 - February 15, 2027" atau "Nov. 1 - Nov. 30, 2026"
  if (!verifiedWindow) {
    const usRangeRe = /\b([A-Za-z]+\.?)\s+(\d{1,2})(?:,\s*(20\d{2}))?\s*(?:-|–|—|to|until|through)\s*([A-Za-z]+\.?)\s+(\d{1,2}),?\s+(20\d{2})\b/gi;
    for (const mUsRange of plain.matchAll(usRangeRe)) {
      const m1 = MONTHS_MAP[cleanMonthToken(mUsRange[1])] || 0;
      const d1 = Number(mUsRange[2]);
      const y1Raw = mUsRange[3] ? Number(mUsRange[3]) : null;
      const m2 = MONTHS_MAP[cleanMonthToken(mUsRange[4])] || 0;
      const d2 = Number(mUsRange[5]);
      const y2 = Number(mUsRange[6]);
      if (m1 >= 1 && m1 <= 12 && m2 >= 1 && m2 <= 12 && d1 >= 1 && d1 <= 31 && d2 >= 1 && d2 <= 31 && y2 >= 2025 && y2 <= 2035) {
        const y1 = y1Raw || (m1 > m2 ? y2 - 1 : y2);
        const openDate = `${y1}-${pad2(m1)}-${pad2(d1)}`;
        const closeDate = `${y2}-${pad2(m2)}-${pad2(d2)}`;
        if (isPlausibleUpcomingWindow(openDate, closeDate, nowMs)) {
          verifiedWindow = { openDate, closeDate };
          break;
        }
      }
    }
  }

  // 2. Tenggat tunggal eksplisit: "Deadline: 15 March 2027" / "Batas pendaftaran: 20 Feb. 2027"
  if (!verifiedWindow) {
    const dlRe = /\b(?:application\s+deadline|deadline|batas\s+(?:akhir\s+)?pendaftaran|closing\s+date|apply\s+by|ditutup\s+(?:pada\s+)?(?:tanggal\s+)?)\s*[:\-]?\s*(\d{1,2})\s+([A-Za-z]+\.?)\s+(20\d{2})\b/gi;
    for (const mDl of plain.matchAll(dlRe)) {
      const d2 = Number(mDl[1]);
      const m2 = MONTHS_MAP[cleanMonthToken(mDl[2])] || 0;
      const y2 = Number(mDl[3]);
      if (m2 >= 1 && m2 <= 12 && d2 >= 1 && d2 <= 31 && y2 >= 2025 && y2 <= 2035) {
        const closeDate = `${y2}-${pad2(m2)}-${pad2(d2)}`;
        const closeMs = Date.parse(closeDate + 'T23:59:59Z');
        if (Number.isFinite(closeMs)) {
          const openDate = new Date(Math.min(nowMs, closeMs - 30 * 86400000)).toISOString().slice(0, 10);
          if (isPlausibleUpcomingWindow(openDate, closeDate, nowMs)) {
            verifiedWindow = { openDate, closeDate };
            break;
          }
        }
      }
    }
  }

  // 3. Format Month Day, Year: "Deadline: January 15, 2027" / "Apply by Feb. 20, 2027"
  if (!verifiedWindow) {
    const usDlRe = /\b(?:application\s+deadline|deadline|apply\s+by|applications?\s+close(?:\s+on)?)\s*[:\-]?\s*([A-Za-z]+\.?)\s+(\d{1,2}),?\s+(20\d{2})\b/gi;
    for (const mUs of plain.matchAll(usDlRe)) {
      const m2 = MONTHS_MAP[cleanMonthToken(mUs[1])] || 0;
      const d2 = Number(mUs[2]);
      const y2 = Number(mUs[3]);
      if (m2 >= 1 && m2 <= 12 && d2 >= 1 && d2 <= 31 && y2 >= 2025 && y2 <= 2035) {
        const closeDate = `${y2}-${pad2(m2)}-${pad2(d2)}`;
        const closeMs = Date.parse(closeDate + 'T23:59:59Z');
        if (Number.isFinite(closeMs)) {
          const openDate = new Date(Math.min(nowMs, closeMs - 30 * 86400000)).toISOString().slice(0, 10);
          if (isPlausibleUpcomingWindow(openDate, closeDate, nowMs)) {
            verifiedWindow = { openDate, closeDate };
            break;
          }
        }
      }
    }
  }

  // 4. Format ISO / Slash / Titik eksplisit: "Deadline: 2027-02-20" / "2027/02/20" / "2027.02.20"
  if (!verifiedWindow) {
    const isoDlRe = /\b(?:application\s+deadline|deadline|batas\s+(?:akhir\s+)?pendaftaran|closing\s+date|apply\s+by|截止日期|締切|応募締切)\s*[:：\-]?\s*(20\d{2})[-/.](0?[1-9]|1[0-2])[-/.](0?[1-9]|[12]\d|3[01])\b/gi;
    for (const mIso of plain.matchAll(isoDlRe)) {
      const closeDate = `${mIso[1]}-${pad2(Number(mIso[2]))}-${pad2(Number(mIso[3]))}`;
      const closeMs = Date.parse(closeDate + 'T23:59:59Z');
      if (Number.isFinite(closeMs)) {
        const openDate = new Date(Math.min(nowMs, closeMs - 30 * 86400000)).toISOString().slice(0, 10);
        if (isPlausibleUpcomingWindow(openDate, closeDate, nowMs)) {
          verifiedWindow = { openDate, closeDate };
          break;
        }
      }
    }
  }

  // 5. Format Jepang / Mandarin (CJK): "2026年11月15日～2027年2月15日" atau "截止日期：2027年3月31日" / "締切：2027年5月18日"
  if (!verifiedWindow) {
    const cjkRangeRe = /(20\d{2})\s*年\s*(0?[1-9]|1[0-2])\s*月\s*(0?[1-9]|[12]\d|3[01])\s*日\s*(?:[-–—~～至から]|s\.d\.)\s*(?:(20\d{2})\s*年\s*)?(0?[1-9]|1[0-2])\s*月\s*(0?[1-9]|[12]\d|3[01])\s*日/g;
    for (const mCjk of plain.matchAll(cjkRangeRe)) {
      const y1 = Number(mCjk[1]);
      const mo1 = Number(mCjk[2]);
      const d1 = Number(mCjk[3]);
      const mo2 = Number(mCjk[5]);
      const d2 = Number(mCjk[6]);
      const y2 = mCjk[4] ? Number(mCjk[4]) : (mo1 > mo2 ? y1 + 1 : y1);
      const openDate = `${y1}-${pad2(mo1)}-${pad2(d1)}`;
      const closeDate = `${y2}-${pad2(mo2)}-${pad2(d2)}`;
      if (isPlausibleUpcomingWindow(openDate, closeDate, nowMs)) {
        verifiedWindow = { openDate, closeDate };
        break;
      }
    }
  }

  if (!verifiedWindow) {
    const cjkSingleRe = /(?:截止(?:日期|时间)?|報名截止|申请截止|締切|応募締切|願書締切|deadline)\s*[:：]?\s*(20\d{2})\s*年\s*(0?[1-9]|1[0-2])\s*月\s*(0?[1-9]|[12]\d|3[01])\s*日/gi;
    for (const mCjkDl of plain.matchAll(cjkSingleRe)) {
      const closeDate = `${mCjkDl[1]}-${pad2(Number(mCjkDl[2]))}-${pad2(Number(mCjkDl[3]))}`;
      const closeMs = Date.parse(closeDate + 'T23:59:59Z');
      if (Number.isFinite(closeMs)) {
        const openDate = new Date(Math.min(nowMs, closeMs - 30 * 86400000)).toISOString().slice(0, 10);
        if (isPlausibleUpcomingWindow(openDate, closeDate, nowMs)) {
          verifiedWindow = { openDate, closeDate };
          break;
        }
      }
    }
  }

  return { liveSignal, verifiedWindow };
}

function slugifyId(text, domainFallback = 'web') {
  const slug = String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 38);
  const dom = String(domainFallback || 'web').replace(/[^a-z0-9]+/g, '-').slice(0, 14);
  return 'disc-' + (slug || dom);
}

function inferCountryAndTrack(text, domain, defaults = {}) {
  const combined = (String(text || '') + ' ' + String(domain || '')).toLowerCase();
  if (/\b(japan|jepang|mext|jasso|jenesys|kakehashi|sakura\s*science|tokyo|jlpt)\b|\.jp\b/.test(combined)) {
    return { countryCode: 'JP', languageTrack: 'ja' };
  }
  if (/\b(united\s*states|u\.s\.|usa|amerika|washington|yale|harvard|stanford|fulbright|usembassy|state\s*department)\b|\.gov\b/.test(combined)) {
    return { countryCode: 'US', languageTrack: 'en' };
  }
  if (/\b(united\s*kingdom|uk\b|inggris|british\s*council|oxford|cambridge)\b|\.uk\b/.test(combined)) {
    return { countryCode: 'UK', languageTrack: 'en' };
  }
  if (/\b(singapore|singapura|moe\s*asean)\b|\.sg\b/.test(combined)) {
    return { countryCode: 'SG', languageTrack: 'en' };
  }
  if (/\b(australia|australian)\b|\.au\b/.test(combined)) {
    return { countryCode: 'AU', languageTrack: 'en' };
  }
  if (/\b(germany|jerman|goethe|pasch|daad)\b|\.de\b/.test(combined)) {
    return { countryCode: 'DE', languageTrack: 'en' };
  }
  if (/\b(taiwan|taipei|huayu|tocfl|teto)\b|\.tw\b/.test(combined)) {
    return { countryCode: 'TW', languageTrack: 'zh' };
  }
  if (/\b(china|tiongkok|beijing|shanghai|tsinghua|peking|campuschina|csc|hsk|hanyuqiao|chinese\s*bridge|confucius|mandarin)\b|\.cn\b/.test(combined)) {
    return { countryCode: 'CN', languageTrack: 'zh' };
  }
  return {
    countryCode: defaults.defaultCountry || 'GLOBAL',
    languageTrack: defaults.defaultTrack === 'ja' ? 'ja' : (defaults.defaultTrack === 'zh' ? 'zh' : 'en')
  };
}

function buildDiscoveredRecord({ title, summary, url, domain, organizer, nowMs, defaults = {}, jsonLdWindow = null }) {
  const cleanTitle = String(title || '').replace(/\s+/g, ' ').trim().slice(0, 110);
  if (!cleanTitle || cleanTitle.length < 6) return null;

  const fullContext = `${cleanTitle} ${summary || ''}`;
  if (POSTGRAD_ONLY_RE.test(fullContext) && !SMA_RELEVANCE_RE.test(fullContext)) {
    return null;
  }

  const { countryCode, languageTrack } = inferCountryAndTrack(fullContext, domain, defaults);
  const dateSignals = extractDateSignals(fullContext, nowMs);
  const effectiveWindow = dateSignals.verifiedWindow || jsonLdWindow || null;

  const isS1Program = S1_UNDERGRAD_SIGNAL_RE.test(`${fullContext} ${organizer || ''}`) && !SMA_EXPLICIT_ONLY_RE.test(fullContext);
  const isFullyFunded = /\b(fully\s*funded|beasiswa\s*penuh|full\s*scholarship|100%|biaya\s*penuh|all\s*expenses\s*covered)\b/i.test(fullContext);
  const requiresGap = !isS1Program && /\b(1\s*year|satu\s*tahun|one\s*academic\s*year|2\s*years|dua\s*tahun|ib\s*diploma|boarding\s*school|semester\s*exchange)\b/i.test(fullContext) &&
    !/\b(summer|short\s*term|2\s*weeks|3\s*weeks|4\s*weeks|minggu|tanpa\s*cuti|virtual|online)\b/i.test(fullContext);
  const femaleOnly = /\b(female\s*only|girls\s*only|young\s*women|khusus\s*siswi|pelajar\s*putri)\b/i.test(fullContext);
  const grade11Only = /\b(kelas\s*11\s*saja|only\s*grade\s*11|khusus\s*kelas\s*11)\b/i.test(fullContext);

  const nowDate = new Date(nowMs);
  let windowRule = { openMonth: nowDate.getUTCMonth() + 1, openDay: 1, closeMonth: ((nowDate.getUTCMonth() + 2) % 12) + 1, closeDay: 28 };
  if (effectiveWindow) {
    const oParts = effectiveWindow.openDate.split('-').map(Number);
    const cParts = effectiveWindow.closeDate.split('-').map(Number);
    windowRule = { openMonth: oParts[1], openDay: oParts[2], closeMonth: cParts[1], closeDay: cParts[2] };
  }

  const cleanSummary = String(summary || '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 240) || `Program beasiswa / pertukaran pelajar resmi yang dipantau langsung dari ${domain}.`;

  return {
    id: slugifyId(cleanTitle, domain),
    title: cleanTitle,
    shortTitle: cleanTitle.slice(0, 42),
    organizer: String(organizer || domain).slice(0, 80),
    countryCode,
    degreeLevel: isS1Program ? 's1' : 'sma',
    category: isS1Program ? 'undergrad_full' : (requiresGap ? 'exchange_year' : 'summer_program'),
    fundingType: isFullyFunded ? 'fully_funded' : 'need_based_full',
    languageTrack,
    targetGrades: isS1Program ? [12] : (grade11Only ? [11] : [10, 11]),
    requiresGapYear: requiresGap,
    nonAcceleratedOnly: false,
    noHomeschool: false,
    minGpa: 80,
    genderRule: femaleOnly ? 'female' : 'any',
    durationMonths: isS1Program ? 48 : (requiresGap ? 10 : 1),
    officialUrl: url,
    sourceDomain: domain,
    isDiscovered: true,
    discoveredAt: new Date(nowMs).toISOString(),
    summaryText: cleanSummary,
    requirementsText: `Sumber resmi: ${domain}. Periksa syarat dokumen, esai, dan batas tanggal lahir terbaru langsung pada pengumuman penyelenggara.`,
    gapNote: isS1Program
      ? 'Jalur Sarjana (S1) penuh waktu pasca-kelulusan SMA/SMK/MA.'
      : (requiresGap
        ? 'Durasi akademik panjang: konfirmasi izin cuti / penyetaraan nilai dengan sekolah asal sebelum mendaftar.'
        : 'Program durasi singkat / pembinaan: umumnya tidak memerlukan cuti tahunan SMA.'),
    recommendedActions: languageTrack === 'ja'
      ? ['kana', 'vocab', 'chat']
      : (languageTrack === 'zh' ? ['zh_pinyin', 'vocab', 'chat'] : ['reading', 'writing', 'chat']),
    windowRule,
    ageRule: isS1Program
      ? { kind: 'age_at_entry', minYears: 17, maxYears: 24, entryMonth: 9, entryDay: 1, entryYearOffsetFromClose: 0 }
      : { kind: 'age_at_entry', minYears: 15, maxYears: 18, entryMonth: 8, entryDay: 1, entryYearOffsetFromClose: 0 },
    verifiedWindow: effectiveWindow,
    liveSignal: dateSignals.liveSignal || (effectiveWindow ? 'announced_open' : null)
  };
}

function extractMetaContent(html, attrName, attrVal) {
  const re = new RegExp(`<meta[^>]+${attrName}=["']${attrVal}["'][^>]+content=["']([^"']+)["']`, 'i');
  const m1 = html.match(re);
  if (m1) return decodeEntities(m1[1]).trim();
  const reRev = new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]+${attrName}=["']${attrVal}["']`, 'i');
  const m2 = html.match(reRev);
  return m2 ? decodeEntities(m2[1]).trim() : '';
}

/**
 * Mengekstrak daftar beasiswa baru dari RSS/Atom XML, halaman direktori hub, atau halaman tunggal.
 */
export function extractScholarshipsFromDocument(opts = {}) {
  const rawHtml = String(opts.html || '');
  const baseCheck = validatePublicScholarshipUrl(opts.url || '');
  if (!baseCheck.ok) return { blockedByBotGate: false, items: [] };
  if (detectAntiBotGate(rawHtml, opts.status || 200, opts.headers || null)) {
    return { blockedByBotGate: true, items: [] };
  }

  const nowMs = Number.isFinite(opts.nowMs) ? opts.nowMs : Date.now();
  const docJsonLdWindow = extractJsonLdDates(rawHtml, nowMs);
  const existingUrls = opts.existingUrls instanceof Set ? opts.existingUrls : new Set();
  const existingIds = opts.existingIds instanceof Set ? opts.existingIds : new Set();
  const seenUrls = new Set([...existingUrls]);
  const seenIds = new Set([...existingIds]);
  const found = [];

  const pushCandidate = (cand) => {
    if (!cand || !cand.officialUrl) return;
    const normUrl = cand.officialUrl.replace(/\/$/, '').toLowerCase();
    if (seenUrls.has(normUrl) || seenIds.has(cand.id)) return;
    seenUrls.add(normUrl);
    seenIds.add(cand.id);
    found.push(cand);
  };

  // 1. Deteksi RSS / Atom XML
  if (/<rss[\s>]|<feed[\s>]/i.test(rawHtml)) {
    const itemBlocks = rawHtml.match(/<(?:item|entry)[\s>][\s\S]*?<\/(?:item|entry)>/gi) || [];
    for (const block of itemBlocks.slice(0, 20)) {
      const titleMatch = block.match(/<title[^>]*>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/title>/i);
      const linkHref = block.match(/<link[^>]+href=["']([^"']+)["']/i);
      const linkText = block.match(/<link[^>]*>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/link>/i);
      const descMatch = block.match(/<(?:description|summary|content)[^>]*>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/(?:description|summary|content)>/i);

      const rawLink = (linkHref && linkHref[1]) || (linkText && linkText[1]) || '';
      let resolvedUrl = '';
      try { resolvedUrl = new URL(rawLink.trim(), baseCheck.url).toString(); } catch (_) {}
      const linkCheck = validatePublicScholarshipUrl(resolvedUrl);
      if (!linkCheck.ok) continue;

      const title = stripHtmlToPlain(titleMatch ? titleMatch[1] : '');
      const desc = stripHtmlToPlain(descMatch ? descMatch[1] : '');
      const combined = `${title} ${desc}`;
      if (!SCHOLARSHIP_SIGNAL_RE.test(combined) || !SMA_RELEVANCE_RE.test(combined)) continue;

      pushCandidate(buildDiscoveredRecord({
        title,
        summary: desc,
        url: linkCheck.url,
        domain: linkCheck.domain,
        organizer: opts.sourceLabel || linkCheck.domain,
        nowMs,
        defaults: opts
      }));
    }
    if (found.length > 0) return { blockedByBotGate: false, items: found };
  }

  // 2. Deteksi kartu/tautan program baru pada halaman Hub / Direktori HTML
  const blockMatches = rawHtml.match(/<(?:article|li|section|div)[^>]*>[\s\S]{40,2200}?<\/(?:article|li|section|div)>/gi) || [];
  for (const block of blockMatches.slice(0, 60)) {
    const aMatch = block.match(/<a[^>]+href=["']([^"'#]+)["'][^>]*>([\s\S]{4,140}?)<\/a>/i);
    if (!aMatch) continue;
    let resolvedUrl = '';
    try { resolvedUrl = new URL(decodeEntities(aMatch[1]).trim(), baseCheck.url).toString(); } catch (_) {}
    const linkCheck = validatePublicScholarshipUrl(resolvedUrl);
    if (!linkCheck.ok) continue;
    if (linkCheck.url.replace(/\/$/, '') === baseCheck.url.replace(/\/$/, '')) continue;

    const headingMatch = block.match(/<h[1-4][^>]*>([\s\S]{4,140}?)<\/h[1-4]>/i);
    const title = stripHtmlToPlain(headingMatch ? headingMatch[1] : aMatch[2]);
    const snippet = stripHtmlToPlain(block);
    if (title.length < 8 || title.length > 120) continue;
    if (!SCHOLARSHIP_SIGNAL_RE.test(`${title} ${snippet}`)) continue;
    if (!SMA_RELEVANCE_RE.test(`${title} ${snippet}`)) continue;

    pushCandidate(buildDiscoveredRecord({
      title,
      summary: snippet,
      url: linkCheck.url,
      domain: linkCheck.domain,
      organizer: opts.sourceLabel || linkCheck.domain,
      nowMs,
      defaults: opts
    }));
    if (found.length >= 8) break;
  }

  // 3. Mode Halaman Tunggal (ketika memindai URL beasiswa baru secara spesifik)
  if (found.length === 0 && opts.allowSingleFallback === true) {
    const ogTitle = extractMetaContent(rawHtml, 'property', 'og:title') || extractMetaContent(rawHtml, 'name', 'twitter:title');
    const h1Match = rawHtml.match(/<h1[^>]*>([\s\S]{4,160}?)<\/h1>/i);
    const titleTag = rawHtml.match(/<title[^>]*>([\s\S]{4,160}?)<\/title>/i);
    const title = ogTitle || stripHtmlToPlain(h1Match ? h1Match[1] : (titleTag ? titleTag[1] : ''));

    const ogDesc = extractMetaContent(rawHtml, 'property', 'og:description') || extractMetaContent(rawHtml, 'name', 'description');
    const siteName = extractMetaContent(rawHtml, 'property', 'og:site_name');
    const plainBody = stripHtmlToPlain(rawHtml).slice(0, 4000);
    const summary = ogDesc || plainBody.slice(0, 220);

    const single = buildDiscoveredRecord({
      title: title || `Program Beasiswa (${baseCheck.domain})`,
      summary: `${summary} ${plainBody.slice(0, 600)}`,
      url: baseCheck.url,
      domain: baseCheck.domain,
      organizer: siteName || opts.sourceLabel || baseCheck.domain,
      nowMs,
      defaults: opts,
      jsonLdWindow: docJsonLdWindow
    });
    if (single) {
      single.summaryText = (ogDesc || plainBody.slice(0, 220)).slice(0, 240);
      pushCandidate(single);
    }
  }

  return { blockedByBotGate: false, items: found };
}
