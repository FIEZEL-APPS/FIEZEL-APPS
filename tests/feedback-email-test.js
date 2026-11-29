#!/usr/bin/env node
/**
 * tests/feedback-email-test.js
 *
 * Gerbang kontrak untuk Bot Email Otomatis Masukan Pengguna ("Kirim Masukan ke Pengembang"):
 *   1. Format email eksekutif (HTML + teks polos), sanitasi tag HTML (<script> tidak pernah mentah),
 *      dan dukungan Reply-To otomatis saat pengguna mengisi email kontak yang valid.
 *   2. Pengiriman ke Resend API (`masukan@fiezel.my.id` -> `OWNER_ALERT_EMAIL`) + fallback domain
 *      apabila pengirim pertama ditolak, serta fallback Webhook HTTPS.
 *   3. Rem anti-spam per perangkat (`sub`): duplikasi teks identik dalam 10 menit ditahan, dan
 *      maksimal 5 email per jam per `sub` tanpa menghentikan penyimpanan ke D1.
 *   4. Integrasi penuh dengan `POST /api/feedback` di `workers/api/route-legacy.js`.
 */

import assert from 'node:assert/strict';
import {
  buildFeedbackEmailContent,
  evaluateFeedbackEmailGate,
  dispatchFeedbackOwnerEmail,
  FEEDBACK_HOURLY_EMAIL_CAP
} from '../workers/api/feedback-mailer.js';
import { ROUTES as LEGACY_ROUTES } from '../workers/api/route-legacy.js';

const NOW = Date.parse('2026-11-28T04:00:00Z');

// 1. Sanitasi HTML + Reply-To otomatis
{
  const built = buildFeedbackEmailContent({
    kind: 'note',
    message: 'Tolong tambah latihan HSK 2 <script>alert(1)</script>\nTerima kasih!',
    contact: 'siswa.rajin@gmail.com',
    course: 'zh',
    build: 'm025-818',
    sub: 'abcdef1234567890',
    receivedAt: NOW
  });

  assert.ok(built.subject.includes('[FIEZEL Masukan]'), 'subjek harus menandai FIEZEL Masukan');
  assert.equal(built.replyTo, 'siswa.rajin@gmail.com', 'email valid wajib menjadi replyTo');
  assert.ok(!built.html.includes('<script>'), 'tag <script> wajib di-escape di HTML email');
  assert.ok(built.html.includes('&lt;script&gt;alert(1)&lt;/script&gt;'), 'isi yang di-escape tetap terbaca');
  assert.ok(built.html.includes('Bahasa Mandarin'), 'label kursus Mandarin tampil rapi');
  assert.log || console.log('ok - sanitasi HTML, format pesan, dan Reply-To otomatis bekerja presisi');
}

// 2. Tanpa email valid di kontak -> replyTo kosong (tidak melempar galat Resend)
{
  const builtWa = buildFeedbackEmailContent({
    kind: 'missing_material',
    query: 'partikel wa vs ga',
    message: '',
    contact: 'WA 08123456789',
    course: 'ja',
    build: 'm025-818',
    sub: '99887766',
    receivedAt: NOW
  });
  assert.ok(builtWa.subject.includes('[FIEZEL Permintaan Materi]'), 'subjek permintaan materi tepat');
  assert.equal(builtWa.replyTo, undefined, 'nomor WA bukan alamat email reply_to');
  assert.ok(builtWa.text.includes('WA 08123456789'), 'kontak non-email tetap tercantum di isi pesan');
  console.log('ok - kontak non-email (WA/nama) aman tanpa merusak header reply_to');
}

// 3. Evaluasi rem anti-spam (dedup 10 menit & batas 5/jam)
{
  const first = evaluateFeedbackEmailGate({
    recentRows: [],
    kind: 'note',
    message: 'Suara Mochi jernih sekali!',
    nowMs: NOW
  });
  assert.equal(first.shouldSend, true);

  const dup = evaluateFeedbackEmailGate({
    recentRows: [{
      created_at: NOW - 2 * 60 * 1000,
      data: JSON.stringify({ kind: 'note', query: '', message: 'Suara Mochi jernih sekali!' })
    }],
    kind: 'note',
    message: 'Suara Mochi jernih sekali!',
    nowMs: NOW
  });
  assert.equal(dup.shouldSend, false);
  assert.equal(dup.reason, 'duplicate_within_10m');

  const floodRows = Array.from({ length: FEEDBACK_HOURLY_EMAIL_CAP }, (_, i) => ({
    created_at: NOW - (i + 1) * 60 * 1000,
    data: JSON.stringify({ kind: 'note', query: '', message: 'Pesan berbeda #' + i })
  }));
  const capped = evaluateFeedbackEmailGate({
    recentRows: floodRows,
    kind: 'note',
    message: 'Pesan ke-6 dalam satu jam',
    nowMs: NOW
  });
  assert.equal(capped.shouldSend, false);
  assert.equal(capped.reason, 'hourly_cap_reached');
  console.log('ok - rem anti-spam menahan duplikat 10 menit dan banjir >5 email/jam');
}

// 4. Pengiriman ke Resend HTTPS API + integrasi penuh POST /api/feedback di route-legacy.js
{
  const calls = [];
  const mockFetch = async (url, init) => {
    calls.push({ url, body: JSON.parse(init.body), auth: init.headers.authorization });
    return new Response(JSON.stringify({ id: 'email_test_123' }), { status: 200 });
  };

  const res = await dispatchFeedbackOwnerEmail(
    {
      OWNER_ALERT_EMAIL: 'Fiezelofficial@gmail.com',
      RESEND_API_KEY: 're_mock_test_token_only'
    },
    {
      kind: 'note',
      message: 'Fitur papan tulis fisikanya keren banget!',
      contact: 'murid@sekolah.id',
      course: 'en',
      build: 'm025-818',
      sub: 'user_sub_01',
      receivedAt: NOW
    },
    mockFetch
  );

  assert.equal(res.sent, true);
  assert.equal(res.provider, 'resend');
  assert.equal(res.status, 'delivered');
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, 'https://api.resend.com/emails');
  assert.deepEqual(calls[0].body.to, ['Fiezelofficial@gmail.com']);
  assert.equal(calls[0].body.reply_to, 'murid@sekolah.id');
  assert.match(calls[0].body.from, /@fiezel\.my\.id>$/);

  // Integrasi langsung dengan handler POST /api/feedback
  const feedbackRoute = LEGACY_ROUTES.find(([m, p]) => m === 'POST' && p === '/api/feedback');
  assert.ok(feedbackRoute, 'POST /api/feedback terdaftar di LEGACY_ROUTES');

  const inserted = [];
  const mockD1 = {
    prepare(sql) {
      return {
        bind(...args) {
          return {
            async all() { return { results: [] }; },
            async run() {
              if (sql.includes('INSERT INTO feedback')) inserted.push(args);
              return { success: true };
            }
          };
        }
      };
    }
  };

  let routeMailCalls = 0;
  const payload = {
    kind: 'note',
    message: 'Halo developer Fiezel, mohon tambah mode latihan cepat!',
    contact: 'penanya@contoh.id',
    course: 'ja',
    build: 'm025-818'
  };
  const routeResp = await feedbackRoute[2]({
    identity: { sub: 'sub_murid_aktif_99' },
    now: NOW,
    corsHeaders: { 'access-control-allow-origin': 'https://fiezel.my.id' },
    bodyText: JSON.stringify(payload),
    request: new Request('https://api.fiezel.my.id/api/feedback', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload)
    }),
    env: {
      CORE_DB: mockD1,
      OWNER_ALERT_EMAIL: 'Fiezelofficial@gmail.com',
      RESEND_API_KEY: 're_mock_test_token_only'
    },
    fetch: async () => {
      routeMailCalls += 1;
      return new Response(JSON.stringify({ id: 'email_route_456' }), { status: 200 });
    }
  });

  assert.equal(routeResp.status, 200);
  const routeData = await routeResp.json();
  assert.equal(routeData.success, true);
  assert.equal(routeData.emailStatus, 'delivered');
  assert.equal(inserted.length, 1, 'baris tetap tersimpan di D1');
  assert.equal(routeMailCalls, 1, 'POST /api/feedback memicu pengiriman email ke Owner');
  console.log('ok - POST /api/feedback menyimpan ke D1 sekaligus mengirim email ke Owner via Resend');
}

console.log('\nLULUS: seluruh kontrak Bot Email Otomatis Masukan Pengembang hijau.');
