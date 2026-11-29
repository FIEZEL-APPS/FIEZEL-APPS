/**
 * workers/api/scholarships/scholarship-alert-mailer.js
 *
 * Pengirim Notifikasi Email Otomatis khusus Owner saat Radar Beasiswa mendeteksi:
 *   1. Halaman resmi beasiswa terhalang Proteksi Anti-Bot / CAPTCHA (Turnstile, reCAPTCHA,
 *      hCaptcha, WAF Challenge) — sesuai prinsip ZERO BYPASS, bot berhenti sopan dan
 *      mengirim laporan langsung ke email Owner lengkap dengan tautan klik langsung.
 *   2. Halaman resmi gagal dijangkau (HTTP 404/500, timeout, atau domain pindah alamat).
 *
 * DUKUNGAN KANAL PENGIRIMAN (100% Web Fetch standar, nol dependency, aman di Plan Gratis):
 *   - Jalur A (Resend API): set secret `RESEND_API_KEY` + `OWNER_ALERT_EMAIL`
 *     (opsional `ALERT_FROM_EMAIL`, default `FIEZEL Radar Beasiswa <onboarding@resend.dev>`).
 *   - Jalur B (Gmail / Google Apps Script / Webhook Pribadi): set secret `ALERT_WEBHOOK_URL`
 *     (+ opsional `OWNER_ALERT_EMAIL`).
 *
 * ANTI-SPAM CERDAS:
 *   - Menggabungkan seluruh temuan malam itu ke dalam 1 email ringkas (digest).
 *   - Mengirim SEGERA bila ada situs baru yang terblokir CAPTCHA / gagal (`new_issue`),
 *     dan menahan pengulangan selama 7 hari (`ALERT_COOLDOWN_MS`) bila daftar situs yang
 *     terkendala masih persis sama, kecuali dipicu manual dengan `forceAlert: true`.
 */

export const ALERT_COOLDOWN_MS = 7 * 24 * 60 * 60 * 1000; // 7 hari anti-spam untuk sidik jari kegagalan yang identik
const EMAIL_TIMEOUT_MS = 5000;
const DEFAULT_DOMAIN_FROM = 'FIEZEL Radar Beasiswa <radar@fiezel.my.id>';
const DEFAULT_RESEND_SANDBOX_FROM = 'FIEZEL Radar Beasiswa <onboarding@resend.dev>';

function escHtml(str) {
  return String(str == null ? '' : str).replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[ch]));
}

function isValidEmailShape(raw) {
  const s = String(raw || '').trim();
  return s.length >= 5 && s.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);
}

function parseRecipientList(raw) {
  return String(raw || '')
    .split(/[,;]+/)
    .map((s) => s.trim())
    .filter((s) => isValidEmailShape(s))
    .slice(0, 5);
}

function isValidHttpsWebhook(raw) {
  const s = String(raw || '').trim();
  if (!s || s.length > 512) return false;
  try {
    const u = new URL(s);
    return u.protocol === 'https:' && !u.username && !u.password;
  } catch (_) {
    return false;
  }
}

/**
 * Menyusun sidik jari deterministik dari daftar situs yang terhalang CAPTCHA / gagal diakses.
 */
export function buildFailureFingerprint(botBlocked = [], unreachable = []) {
  const parts = [
    ...botBlocked.map((x) => `bot:${String(x.domain || x.url || '').toLowerCase()}`),
    ...unreachable.map((x) => `err:${String(x.domain || x.url || '').toLowerCase()}:${String(x.reason || '')}`)
  ].sort();
  return parts.join('|');
}

/**
 * Menentukan apakah email perlu dikirim pada siklus ini (anti-spam + deteksi masalah baru).
 */
export function evaluateAlertNeed({ botBlocked = [], unreachable = [], prevAlertMeta = null, nowMs = Date.now(), forceAlert = false }) {
  const totalIssues = botBlocked.length + unreachable.length;
  if (totalIssues === 0 && !forceAlert) {
    return { shouldSend: false, reason: 'all_healthy', fingerprint: '' };
  }

  const fingerprint = buildFailureFingerprint(botBlocked, unreachable) || 'manual-test-check';
  if (forceAlert) {
    return { shouldSend: true, reason: 'forced_by_owner', fingerprint };
  }

  const prevFp = prevAlertMeta && typeof prevAlertMeta.fingerprint === 'string' ? prevAlertMeta.fingerprint : '';
  const prevSentMs = prevAlertMeta && prevAlertMeta.lastSentAt ? Date.parse(prevAlertMeta.lastSentAt) : 0;

  // Cek apakah ada domain BARU yang sebelumnya belum pernah dilaporkan
  const prevTokens = new Set(prevFp ? prevFp.split('|').filter(Boolean) : []);
  const currentTokens = fingerprint.split('|').filter(Boolean);
  const hasNewIssue = currentTokens.some((tok) => !prevTokens.has(tok));

  if (hasNewIssue || !prevFp) {
    return { shouldSend: true, reason: 'new_issue_detected', fingerprint };
  }

  if (!Number.isFinite(prevSentMs) || nowMs - prevSentMs >= ALERT_COOLDOWN_MS) {
    return { shouldSend: true, reason: 'weekly_reminder', fingerprint };
  }

  return { shouldSend: false, reason: 'cooldown_active', fingerprint };
}

/**
 * Merakit subjek, teks polos, dan HTML email eksekutif yang rapi dan langsung bisa ditindaklanjuti.
 */
export function buildScholarshipAlertEmailContent({
  botBlocked = [],
  unreachable = [],
  checkedCount = 0,
  reachableCount = 0,
  newlyDiscoveredCount = 0,
  syncedIso = new Date().toISOString(),
  isTest = false
}) {
  const wibDate = new Date(Date.parse(syncedIso) + 7 * 3600 * 1000)
    .toISOString()
    .replace('T', ' ')
    .slice(0, 16) + ' WIB';

  const subject = isTest && botBlocked.length === 0 && unreachable.length === 0
    ? `[FIEZEL Radar Beasiswa] Tes Notifikasi Email Aktif (${wibDate})`
    : `[FIEZEL Radar Beasiswa] ${botBlocked.length > 0 ? `${botBlocked.length} Situs Terhalang Anti-Bot/CAPTCHA` : ''}${botBlocked.length > 0 && unreachable.length > 0 ? ' & ' : ''}${unreachable.length > 0 ? `${unreachable.length} Situs Gagal Diakses` : ''} (${wibDate})`;

  const textLines = [
    `LAPORAN OTOMATIS RADAR BEASISWA FIEZEL (${wibDate})`,
    `==========================================================`,
    `Status Sinkronisasi Harian:`,
    `- Situs berhasil dipindai otomatis : ${reachableCount} dari ${checkedCount} target`,
    `- Beasiswa baru ditemukan otomatis : ${newlyDiscoveredCount}`,
    `- Terhalang Anti-Bot / CAPTCHA     : ${botBlocked.length}`,
    `- Gagal diakses (Timeout / HTTP)   : ${unreachable.length}`,
    ``
  ];

  if (botBlocked.length > 0) {
    textLines.push(`1. SITUS TERHALANG PROTEKSI ANTI-BOT / CAPTCHA (TANPA BYPASS):`);
    for (const item of botBlocked) {
      textLines.push(`   - ${item.label} (${item.domain}) [${item.reason || 'bot_challenge'}]`);
      textLines.push(`     Buka manual: ${item.url}`);
    }
    textLines.push(``);
  }

  if (unreachable.length > 0) {
    textLines.push(`2. SITUS GAGAL DIAKSES / KEMUNGKINAN PINDAH URL:`);
    for (const item of unreachable) {
      textLines.push(`   - ${item.label} (${item.domain}) [${item.reason || 'network_error'}]`);
      textLines.push(`     Cek tautan : ${item.url}`);
    }
    textLines.push(``);
  }

  if (isTest && botBlocked.length === 0 && unreachable.length === 0) {
    textLines.push(`Ini adalah email uji coba resmi. Jalur notifikasi Radar Beasiswa FIEZEL sudah aktif dan siap memberi tahu Anda secara otomatis bila ada situs kedutaan/universitas yang memasang CAPTCHA atau mengganti alamat halaman.`);
    textLines.push(``);
  }

  textLines.push(`Catatan Perlindungan Murid:`);
  textLines.push(`Selama situs di atas belum bisa dibaca otomatis, FIEZEL tetap menyajikan jadwal kanon terakhir dengan aman tanpa merusak data di aplikasi murid.`);

  const renderRowsHtml = (list, badgeBg, badgeColor, badgeLabel) => list.map((it) => `
    <tr>
      <td style="padding:12px 14px;border-bottom:1px solid #EAE5DC;">
        <div style="font-weight:700;color:#1C1917;font-size:14px;">${escHtml(it.label)}</div>
        <div style="color:#78716C;font-size:12px;margin-top:2px;">${escHtml(it.domain)} · Kode: <code>${escHtml(it.reason || badgeLabel)}</code></div>
      </td>
      <td style="padding:12px 14px;border-bottom:1px solid #EAE5DC;text-align:right;white-space:nowrap;">
        <span style="display:inline-block;padding:3px 8px;border-radius:999px;background:${badgeBg};color:${badgeColor};font-size:11px;font-weight:700;margin-right:8px;">${escHtml(badgeLabel)}</span>
        <a href="${escHtml(it.url)}" style="display:inline-block;padding:6px 12px;border-radius:999px;background:#1F1D1A;color:#FAF9F6;text-decoration:none;font-size:12px;font-weight:700;">Buka Resmi ↗</a>
      </td>
    </tr>
  `).join('');

  const html = `<!doctype html>
<html lang="id">
<body style="margin:0;padding:24px;background:#FAF8F5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#1C1917;">
  <div style="max-width:640px;margin:0 auto;background:#FFFFFF;border:1px solid #E7E2D8;border-radius:20px;overflow:hidden;">
    <div style="padding:22px 26px;background:#1F1D1A;color:#FAF9F6;">
      <div style="font-size:11px;letter-spacing:0.08em;text-transform:uppercase;color:#D6CFC4;font-weight:700;">FIEZEL · Autonomous Scholarship Radar</div>
      <h1 style="margin:6px 0 0 0;font-size:18px;line-height:1.35;">${isTest && botBlocked.length === 0 && unreachable.length === 0 ? 'Tes Notifikasi Email Berhasil Terhubung' : 'Laporan Kendala Pemindaian Situs Beasiswa'}</h1>
      <div style="margin-top:6px;font-size:12px;color:#A8A29E;">Waktu pantau: ${escHtml(wibDate)}</div>
    </div>
    <div style="padding:22px 26px;">
      <div style="display:flex;gap:12px;flex-wrap:wrap;margin-bottom:18px;padding:12px 14px;background:#F6F4EF;border-radius:12px;font-size:13px;color:#44403C;">
        <span>Berhasil dipindai: <strong>${reachableCount}/${checkedCount}</strong></span>
        <span>·</span>
        <span>Temuan baru: <strong>${newlyDiscoveredCount}</strong></span>
        <span>·</span>
        <span>Anti-Bot/CAPTCHA: <strong style="color:#9A2B25;">${botBlocked.length}</strong></span>
        <span>·</span>
        <span>Gagal akses: <strong style="color:#8C5A14;">${unreachable.length}</strong></span>
      </div>
      ${botBlocked.length > 0 ? `
        <h2 style="font-size:14px;margin:18px 0 8px 0;color:#9A2B25;">Situs Terhalang Anti-Bot / CAPTCHA (Dihentikan Tanpa Bypass)</h2>
        <p style="margin:0 0 10px 0;font-size:13px;color:#57534E;line-height:1.5;">Situs resmi berikut mengaktifkan gerbang verifikasi manusia (Cloudflare Turnstile / CAPTCHA / WAF). Sesuai standar keamanan, bot berhenti tanpa menerobos dan mempertahankan jadwal aman terakhir untuk murid.</p>
        <table style="width:100%;border-collapse:collapse;border:1px solid #EAE5DC;border-radius:12px;overflow:hidden;">
          ${renderRowsHtml(botBlocked, '#FDF0EE', '#9A2B25', 'CAPTCHA / Anti-Bot')}
        </table>
      ` : ''}
      ${unreachable.length > 0 ? `
        <h2 style="font-size:14px;margin:20px 0 8px 0;color:#8C5A14;">Situs Gagal Diakses / Kemungkinan URL Pindah</h2>
        <table style="width:100%;border-collapse:collapse;border:1px solid #EAE5DC;border-radius:12px;overflow:hidden;">
          ${renderRowsHtml(unreachable, '#FBF4E4', '#8C5A14', 'Gagal Akses')}
        </table>
      ` : ''}
      ${isTest && botBlocked.length === 0 && unreachable.length === 0 ? `
        <div style="padding:14px 16px;border-radius:12px;background:#EDF5F0;color:#26593E;font-size:13px;line-height:1.55;">
          <strong>Jalur email aktif!</strong> Setiap kali robot harian FIEZEL (00:05 WIB) menemukan situs beasiswa yang memblokir pemindaian otomatis karena CAPTCHA/Anti-Bot atau tautan kedutaan berubah (404), laporan seperti ini akan langsung dikirim ke kotak masuk Anda.
        </div>
      ` : ''}
      <div style="margin-top:18px;padding:14px 16px;border-radius:12px;background:#F6F4EF;border-left:3px solid #1F1D1A;font-size:13px;color:#44403C;line-height:1.55;">
        <strong>Apa yang perlu kamu lakukan? (Tidak perlu baca bahasa asing sendiri):</strong><br/>
        1. <strong>Boleh didiamkan saja:</strong> Aplikasi murid tetap berjalan 100% aman memakai jadwal resmi tahunan tanpa error.<br/>
        2. <strong>Kalau mau dicek oleh AI:</strong> Cukup salin link di atas atau teruskan email ini ke chat asisten AI FIEZEL kamu dengan kalimat <em>"Tolong cek beasiswa ini"</em> — biar AI yang membacakan dan memperbaruinya untukmu.
      </div>
    </div>
  </div>
</body>
</html>`;

  return { subject, text: textLines.join('\n'), html };
}

async function fetchWithTimeout(fetchFn, url, init) {
  const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
  const timer = ctrl ? setTimeout(() => { try { ctrl.abort(); } catch (_) {} }, EMAIL_TIMEOUT_MS) : null;
  try {
    return await fetchFn(url, { ...init, signal: ctrl ? ctrl.signal : undefined });
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/**
 * Mengirim email notifikasi ke Owner melalui Resend API atau Webhook (Google Apps Script).
 * Tidak pernah melempar galat ke pemanggil (fail-soft) dan tidak pernah membocorkan alamat email/kunci di nilai balik.
 */
export async function dispatchScholarshipOwnerAlert(env, alertInput = {}, customFetch = null) {
  const fetchFn = customFetch || (typeof fetch === 'function' ? fetch : null);
  if (!fetchFn) {
    return { sent: false, provider: 'none', status: 'no_fetch_available' };
  }

  const recipients = parseRecipientList((env && env.OWNER_ALERT_EMAIL) || '');
  const resendKey = String((env && env.RESEND_API_KEY) || '').trim();
  const webhookUrl = String((env && env.ALERT_WEBHOOK_URL) || '').trim();
  const customFrom = String((env && env.ALERT_FROM_EMAIL) || '').trim();

  const content = buildScholarshipAlertEmailContent(alertInput);

  // Jalur 1: Resend HTTPS API (coba domain resmi radar@fiezel.my.id dulu, lalu fallback onboarding@resend.dev bila domain belum diverifikasi)
  if (resendKey && recipients.length > 0) {
    const fromCandidates = customFrom
      ? [customFrom]
      : [DEFAULT_DOMAIN_FROM, DEFAULT_RESEND_SANDBOX_FROM];

    let lastResendStatus = 'http_0';
    for (const senderAddr of fromCandidates) {
      try {
        /* eslint-disable no-await-in-loop */
        const resp = await fetchWithTimeout(fetchFn, 'https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            'authorization': `Bearer ${resendKey}`,
            'content-type': 'application/json'
          },
          body: JSON.stringify({
            from: senderAddr,
            to: recipients,
            subject: content.subject,
            text: content.text,
            html: content.html
          })
        });
        if (resp && resp.ok) {
          return { sent: true, provider: 'resend', status: 'delivered' };
        }
        let errText = '';
        if (resp && typeof resp.text === 'function') {
          try { errText = await resp.text(); } catch (_) { errText = ''; }
        }
        if (resp && resp.status === 403 && /verify a domain|domain is not verified/i.test(errText)) {
          lastResendStatus = 'domain_verification_required';
          continue;
        }
        lastResendStatus = 'http_' + (resp ? resp.status : 0);
      } catch (_) {
        lastResendStatus = 'network_error';
      }
    }
    return { sent: false, provider: 'resend', status: lastResendStatus };
  }

  // Jalur 2: Webhook HTTPS Pribadi (mis. Google Apps Script MailApp di akun Gmail Owner)
  if (isValidHttpsWebhook(webhookUrl)) {
    try {
      const resp = await fetchWithTimeout(fetchFn, webhookUrl, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          to: recipients.length > 0 ? recipients.join(',') : undefined,
          subject: content.subject,
          text: content.text,
          html: content.html,
          botProtectedCount: Array.isArray(alertInput.botBlocked) ? alertInput.botBlocked.length : 0,
          unreachableCount: Array.isArray(alertInput.unreachable) ? alertInput.unreachable.length : 0,
          syncedAt: alertInput.syncedIso || new Date().toISOString()
        })
      });
      if (resp && resp.ok) {
        return { sent: true, provider: 'webhook', status: 'delivered' };
      }
      return { sent: false, provider: 'webhook', status: 'http_' + (resp ? resp.status : 0) };
    } catch (_) {
      return { sent: false, provider: 'webhook', status: 'network_error' };
    }
  }

  return { sent: false, provider: 'none', status: 'not_configured' };
}
