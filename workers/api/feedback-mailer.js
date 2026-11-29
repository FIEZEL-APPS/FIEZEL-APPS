/**
 * workers/api/feedback-mailer.js
 *
 * Bot Email Otomatis untuk Masukan Pengguna ("Kirim Masukan ke Pengembang" di Pengaturan
 * serta "Minta Materi" dari Pencarian) -> langsung dikirim ke email Owner terdaftar
 * (`OWNER_ALERT_EMAIL`, mis. Fiezelofficial@gmail.com) via Resend HTTPS API atau Webhook.
 *
 * PRINSIP KEAMANAN & PRIVASI:
 *   - 100% Web Fetch standar, nol dependency eksternal, nol panggilan model AI (aman di Plan Gratis).
 *   - Hanya mengirim teks yang ditulis pengguna sendiri + metadata teknis ringan (jenis, kursus,
 *     build, waktu WIB, dan kontak balasan opsional bila diisi pengguna). TIDAK PERNAH membaca atau
 *     mengirim riwayat soal/jawaban murid.
 *   - Anti-spam per identitas (`sub`): mencegah duplikasi kiriman identik dalam 10 menit dan
 *     membatasi maksimal 5 email per jam per perangkat agar kuota email Owner aman dari klik beruntun.
 *   - Mendukung `reply_to` otomatis bila pengguna menyertakan alamat email yang valid di kolom kontak.
 */

const EMAIL_TIMEOUT_MS = 5000;
export const FEEDBACK_DEDUP_WINDOW_MS = 10 * 60 * 1000; // 10 menit anti-dobel teks identik
export const FEEDBACK_HOURLY_EMAIL_CAP = 5;             // maks 5 email/jam per perangkat (sub)

const DEFAULT_DOMAIN_FEEDBACK_FROM = 'FIEZEL Masukan Pengguna <masukan@fiezel.my.id>';
const DEFAULT_DOMAIN_RADAR_FROM = 'FIEZEL Masukan Pengguna <radar@fiezel.my.id>';
const DEFAULT_RESEND_SANDBOX_FROM = 'FIEZEL Masukan Pengguna <onboarding@resend.dev>';

function escHtml(str) {
  return String(str == null ? '' : str).replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[ch]));
}

export function isValidEmailShape(raw) {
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

function normalizeMsgKey(kind, query, message) {
  return `${String(kind || 'note').trim().toLowerCase()}|${String(query || '').trim().toLowerCase()}|${String(message || '').trim().toLowerCase()}`;
}

/**
 * Mengevaluasi apakah kiriman masukan ini layak memicu pengiriman email (anti-spam per `sub`).
 * Penyimpanan ke D1 tetap berjalan normal; hanya pengiriman email yang direm bila spam.
 */
export function evaluateFeedbackEmailGate({ recentRows = [], kind = 'note', query = '', message = '', nowMs = Date.now() }) {
  const currentKey = normalizeMsgKey(kind, query, message);
  const oneHourAgo = nowMs - 60 * 60 * 1000;
  const dedupThreshold = nowMs - FEEDBACK_DEDUP_WINDOW_MS;

  let countLastHour = 0;
  for (const row of (Array.isArray(recentRows) ? recentRows : [])) {
    const createdAt = Number(row && row.created_at) || 0;
    if (createdAt < oneHourAgo) continue;
    countLastHour += 1;

    if (createdAt >= dedupThreshold && row && typeof row.data === 'string') {
      try {
        const parsed = JSON.parse(row.data);
        const prevKey = normalizeMsgKey(parsed.kind, parsed.query, parsed.message);
        if (prevKey === currentKey) {
          return { shouldSend: false, reason: 'duplicate_within_10m' };
        }
      } catch (_) {}
    }
  }

  if (countLastHour >= FEEDBACK_HOURLY_EMAIL_CAP) {
    return { shouldSend: false, reason: 'hourly_cap_reached' };
  }

  return { shouldSend: true, reason: 'allowed' };
}

function formatCourseLabel(course) {
  const c = String(course || '').toLowerCase();
  if (c === 'ja') return 'Bahasa Jepang (日本語)';
  if (c === 'zh') return 'Bahasa Mandarin (中文)';
  if (c === 'en') return 'Bahasa Inggris (English)';
  return c ? c.toUpperCase() : 'Umum';
}

/**
 * Merakit subjek, teks polos, dan HTML email masukan pengguna yang bersih & mudah dibaca di HP/Laptop.
 */
export function buildFeedbackEmailContent({
  kind = 'note',
  message = '',
  query = '',
  contact = '',
  course = '',
  build = '',
  sub = '',
  receivedAt = Date.now()
}) {
  const wibDate = new Date(Number(receivedAt || Date.now()) + 7 * 3600 * 1000)
    .toISOString()
    .replace('T', ' ')
    .slice(0, 16) + ' WIB';

  const cleanKind = String(kind || 'note').slice(0, 40);
  const cleanMessage = String(message || '').trim().slice(0, 1200);
  const cleanQuery = String(query || '').trim().slice(0, 120);
  const cleanContact = String(contact || '').trim().slice(0, 120);
  const cleanBuild = String(build || 'm025').trim().slice(0, 32);
  const courseLabel = formatCourseLabel(course);
  const anonRef = sub ? String(sub).slice(0, 8) : 'anon';

  const isMissingMaterial = cleanKind === 'missing_material';
  const categoryLabel = isMissingMaterial ? 'Permintaan Materi Baru' : 'Masukan dari Pengaturan';

  const previewSnippet = (cleanMessage || cleanQuery || 'Pesan baru')
    .replace(/\s+/g, ' ')
    .slice(0, 48);

  const subject = isMissingMaterial
    ? `[FIEZEL Permintaan Materi] "${cleanQuery || previewSnippet}" (${wibDate})`
    : `[FIEZEL Masukan] ${previewSnippet}${(cleanMessage.length > 48 ? '…' : '')} (${wibDate})`;

  const textLines = [
    `MASUKAN PENGGUNA FIEZEL (${wibDate})`,
    `==========================================================`,
    `Kategori       : ${categoryLabel}`,
    `Kursus Aktif   : ${courseLabel}`,
    `Versi Aplikasi : ${cleanBuild}`,
    `ID Perangkat   : #${anonRef}`,
    cleanContact ? `Kontak Balasan : ${cleanContact}` : `Kontak Balasan : (tidak dicantumkan)`,
    cleanQuery ? `Kata Dicari    : ${cleanQuery}` : null,
    ``,
    `ISI PESAN / MASUKAN:`,
    `----------------------------------------------------------`,
    cleanMessage || `(Permintaan materi untuk kata kunci: "${cleanQuery}")`,
    `----------------------------------------------------------`
  ].filter((x) => x !== null);

  const formattedMessageHtml = escHtml(cleanMessage || `(Permintaan materi untuk kata kunci: "${cleanQuery}")`)
    .replace(/\r?\n/g, '<br/>');

  const replyEmail = isValidEmailShape(cleanContact) ? cleanContact.trim() : '';

  const html = `<!doctype html>
<html lang="id">
<body style="margin:0;padding:24px;background:#FAF8F5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#1C1917;">
  <div style="max-width:620px;margin:0 auto;background:#FFFFFF;border:1px solid #E7E2D8;border-radius:20px;overflow:hidden;">
    <div style="padding:20px 24px;background:#7C1D3A;color:#FFFDF9;">
      <div style="font-size:11px;letter-spacing:0.08em;text-transform:uppercase;color:#F5D0DC;font-weight:700;">FIEZEL · Kotak Masukan Pengembang</div>
      <h1 style="margin:6px 0 0 0;font-size:18px;line-height:1.35;">${escHtml(categoryLabel)}</h1>
      <div style="margin-top:6px;font-size:12px;color:#F3DCE3;">Diterima otomatis pada ${escHtml(wibDate)}</div>
    </div>
    <div style="padding:22px 24px;">
      <div style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:16px;padding:11px 14px;background:#F6F4EF;border-radius:12px;font-size:12.5px;color:#44403C;">
        <span>Kursus: <strong>${escHtml(courseLabel)}</strong></span>
        <span>·</span>
        <span>Build: <strong>${escHtml(cleanBuild)}</strong></span>
        <span>·</span>
        <span>Ref: <code>#${escHtml(anonRef)}</code></span>
      </div>
      ${cleanQuery ? `
        <div style="margin-bottom:14px;padding:10px 14px;border-radius:12px;background:#FBF4E4;color:#78350F;font-size:13px;">
          Kata kunci materi yang dicari murid: <strong>${escHtml(cleanQuery)}</strong>
        </div>
      ` : ''}
      <div style="font-size:12px;font-weight:700;letter-spacing:0.04em;text-transform:uppercase;color:#78716C;margin-bottom:8px;">Isi Pesan Pengguna</div>
      <div style="padding:16px 18px;border-radius:14px;background:#FFFDF9;border:1.5px solid #E5D9C8;font-size:15px;line-height:1.6;color:#1C1917;word-break:break-word;">
        ${formattedMessageHtml}
      </div>
      <div style="margin-top:16px;padding:12px 14px;border-radius:12px;background:#F6F4EF;font-size:13px;color:#44403C;line-height:1.5;">
        <strong>Kontak Pengirim:</strong> ${cleanContact ? escHtml(cleanContact) : '<span style="color:#78716C;">Tidak mencantumkan kontak (anonim)</span>'}
        ${replyEmail ? `<br/><span style="color:#065F46;font-size:12px;">💡 Klik tombol <strong>Reply / Balas</strong> di Gmail kamu untuk langsung membalas ke <strong>${escHtml(replyEmail)}</strong>.</span>` : ''}
      </div>
    </div>
  </div>
</body>
</html>`;

  return { subject, text: textLines.join('\n'), html, replyTo: replyEmail || undefined };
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
 * Mengirim email masukan pengguna ke Owner melalui Resend API atau fallback Webhook HTTPS.
 * Fail-soft: tidak pernah melempar exception agar penyimpanan D1 tetap aman 100%.
 */
export async function dispatchFeedbackOwnerEmail(env, feedbackInput = {}, customFetch = null) {
  const fetchFn = customFetch || (typeof fetch === 'function' ? fetch : null);
  if (!fetchFn) {
    return { sent: false, provider: 'none', status: 'no_fetch_available' };
  }

  const recipients = parseRecipientList((env && (env.OWNER_FEEDBACK_EMAIL || env.OWNER_ALERT_EMAIL)) || '');
  const resendKey = String((env && env.RESEND_API_KEY) || '').trim();
  const webhookUrl = String((env && env.ALERT_WEBHOOK_URL) || '').trim();
  const customFrom = String((env && (env.FEEDBACK_FROM_EMAIL || env.ALERT_FROM_EMAIL)) || '').trim();

  const content = buildFeedbackEmailContent(feedbackInput);

  // Jalur 1: Resend HTTPS API (domain terverifikasi fiezel.my.id -> fallback onboarding@resend.dev)
  if (resendKey && recipients.length > 0) {
    const fromCandidates = customFrom
      ? [customFrom]
      : [DEFAULT_DOMAIN_FEEDBACK_FROM, DEFAULT_DOMAIN_RADAR_FROM, DEFAULT_RESEND_SANDBOX_FROM];

    let lastStatus = 'http_0';
    for (const senderAddr of fromCandidates) {
      try {
        const payload = {
          from: senderAddr,
          to: recipients,
          subject: content.subject,
          text: content.text,
          html: content.html
        };
        if (content.replyTo) {
          payload.reply_to = content.replyTo;
        }
        /* eslint-disable no-await-in-loop */
        const resp = await fetchWithTimeout(fetchFn, 'https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            'authorization': `Bearer ${resendKey}`,
            'content-type': 'application/json'
          },
          body: JSON.stringify(payload)
        });
        if (resp && resp.ok) {
          return { sent: true, provider: 'resend', status: 'delivered' };
        }
        let errText = '';
        if (resp && typeof resp.text === 'function') {
          try { errText = await resp.text(); } catch (_) { errText = ''; }
        }
        if (resp && resp.status === 403 && /verify a domain|domain is not verified/i.test(errText)) {
          lastStatus = 'domain_verification_required';
          continue;
        }
        lastStatus = 'http_' + (resp ? resp.status : 0);
      } catch (_) {
        lastStatus = 'network_error';
      }
    }
    return { sent: false, provider: 'resend', status: lastStatus };
  }

  // Jalur 2: Webhook HTTPS Pribadi (mis. Google Apps Script Gmail)
  if (isValidHttpsWebhook(webhookUrl)) {
    try {
      const resp = await fetchWithTimeout(fetchFn, webhookUrl, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          to: recipients.length > 0 ? recipients.join(',') : undefined,
          replyTo: content.replyTo,
          subject: content.subject,
          text: content.text,
          html: content.html,
          kind: feedbackInput.kind || 'note',
          receivedAt: new Date(Number(feedbackInput.receivedAt || Date.now())).toISOString()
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
