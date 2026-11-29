import type { TargetLang, WhiteboardStepCommand } from '../types/voiceCall';

export interface LanguagePrecisionBundle {
  teachStep: WhiteboardStepCommand;
  sandboxStep: WhiteboardStepCommand;
  probeStep: WhiteboardStepCommand;
}

/**
 * Detektor apakah ucapan murid menanyakan konsep tata bahasa, aksara/goresan, nada, partikel,
 * konjugasi, atau struktur kalimat Bahasa Inggris, Jepang, maupun Mandarin — dipakai di `App.tsx`
 * dan `whiteboardDirector.ts` untuk membuka Laboratorium Visual Interaktif Bahasa yang presisi!
 */
export function isLanguageInteractiveQuery(rawText: string): boolean {
  const s = String(rawText || '').trim();
  if (!s) return false;
  return /\b(?:tenses?|simple\s*(?:past|present|future)|present\s*(?:perfect|continuous)|past\s*(?:continuous|perfect)|future\s*(?:perfect|continuous)|passive\s*voice|kalimat\s*pasif|active\s*and\s*passive|conditional\s*(?:sentence|type)?|if\s*clause|pengandaian|preposition|preposisi|\bin\s+on\s+at\b|partikel\s*(?:jepang|wa|ga|ni|de|wo|o|he|kara|made)|bedanya\s*(?:wa\s*dan\s*ga|ni\s*dan\s*de)|konjugasi|bentuk\s*(?:te|masu|nai|kamus|potensial)|godan|ichidan|pitch\s*accent|aksen\s*nada|radikal\s*(?:kanji|hanzi)|cara\s*ingat\s*kanji|nada\s*(?:mandarin|pinyin)|empat\s*nada|4\s*nada|tone\s*sandhi|biandiao|perubahan\s*nada|mi\s*zi\s*ge|urutan\s*kata\s*mandarin|kata\s*bantu\s*bilangan|measure\s*word|liangci)\b|(?:は\s*と\s*が|に\s*と\s*で|て形|ない形|ます形|声调|变调|量词|把字句)/i.test(
    s
  );
}

/**
 * Deterministic Precision Compiler untuk Kursus Bahasa Inggris, Jepang & Mandarin di Live Whiteboard.
 */
export function resolveLanguagePrecisionBundle(
  rawBlob: string,
  activeTargetLang?: TargetLang
): LanguagePrecisionBundle | null {
  const q = String(rawBlob || '').trim();
  const ql = q.toLowerCase();
  if (!q) return null;

  // =========================================================================
  // 1. MANDARIN CHINESE (4 Tones & Tone Sandhi, Hanzi Radicals & Mi Zi Ge, SVO Word Order & Classifiers)
  // =========================================================================
  if (/\b(?:nada\s*(?:mandarin|pinyin)|empat\s*nada|4\s*nada|tone\s*sandhi|biandiao|perubahan\s*nada\s*mandarin|ni\s*hao.*nada)\b|(?:声调|变调)/i.test(ql)) {
    const isSandhi = /sandhi|biandiao|perubahan\s*nada|ni\s*hao|3\s*\+\s*3|变调/i.test(ql);
    return {
      teachStep: {
        id: 'wb_teach_zh_tones',
        kind: 'mind_map',
        inkPalette: 'crimson_scalpel',
        column: 'left',
        phaseIndex: 1,
        pauseForInteraction: false,
        title: isSandhi
          ? 'Penjelasan Hukum Perubahan Nada Alami Mandarin (Tone Sandhi / 变调)'
          : 'Penjelasan Skala 5 Tingkat Nada Pinyin Mandarin (Chao 55 · 35 · 214 · 51)',
        metaphorCenterLabel: isSandhi ? 'Tone Sandhi 变调' : '4 Nada + Netral',
        branches: isSandhi
          ? [
              { label: '1. Nada 3 Kembar (3 + 3 → 2 + 3)', sublabel: 'Saat dua suku kata Nada 3 bertemu (你好 nǐ + hǎo), suku pertama otomatis naik jadi Nada 2: ní hǎo!', icon: 'bolt', color: '#BE123C' },
              { label: '2. Mutasi 不 (bù) & 一 (yī)', sublabel: 'Di depan Nada 4, 不 (bù) melenting naik jadi bú (不是 bú shì), dan 一 (yī) menjadi yí (一个 yí gè).', icon: 'check', color: '#0284C7' },
            ]
          : [
              { label: '1. Nada 1 [55] & Nada 2 [35]', sublabel: 'Nada 1 (mā 妈 · Ibu) datar tinggi stabil; Nada 2 (má 麻) menanjak cepat seperti bertanya "Hah?!".', icon: 'star', color: '#BE123C' },
              { label: '2. Nada 3 [214], Nada 4 [51] & Netral', sublabel: 'Nada 3 (mǎ 马 · Kuda) turun rendah mengayun; Nada 4 (mà 骂) menukik tajam; Netral (ma 吗) pendek ringan.', icon: 'bolt', color: '#D97706' },
            ],
        spokenNarration:
          'Dalam bahasa Mandarin, tinggi-rendah ayunan nada menentukan arti kata. Amati peta kontur lima tingkat di atas, lalu dengarkan dan uji langsung mutasi nadanya pada osilator interaktif di bawah!',
      },
      sandboxStep: {
        id: 'wb_sandbox_zh_tones',
        kind: 'interactive_mechanic',
        mechanic: 'experiment_sandbox',
        sandboxKind: 'zh_tone_sandhi_lab',
        sandboxParams: { zhToneMode: isSandhi ? 'sandhi' : 'tones' },
        inkPalette: 'crimson_scalpel',
        domainType: 'language',
        column: 'left',
        phaseIndex: 2,
        pauseForInteraction: true,
        title: 'Osilator Kontur 4 Nada Pinyin & Simulator Tone Sandhi',
        socraticPrompt: 'Dengarkan kontur gelombang tiap nada dan buktikan perubahan 3+3 → 2+3 pada kata 你好!',
      },
      probeStep: {
        id: 'wb_probe_zh_tones',
        kind: 'interactive_mechanic',
        mechanic: 'wire_node_connector',
        inkPalette: 'amber_fulcrum',
        domainType: 'language',
        column: 'right',
        phaseIndex: 3,
        pauseForInteraction: true,
        title: 'Pasangkan Kontur Nada & Makna Suku Kata "ma"',
        wirePairs: [
          { id: 'zt1', leftLabel: '妈 mā (Nada 1 · Datar Tinggi 55)', rightLabel: 'Ibu / Mama' },
          { id: 'zt2', leftLabel: '马 mǎ (Nada 3 · Mengayun 214)', rightLabel: 'Kuda' },
          { id: 'zt3', leftLabel: '你好 nǐ + hǎo (Hukum Sandhi)', rightLabel: 'Dibaca ní hǎo (Nada 2 + Nada 3)' },
        ],
        socraticPrompt: 'Hubungkan tiap pola nada Mandarin dengan arti atau bunyi alaminya!',
      },
    };
  }

  if (/\b(?:radikal\s*hanzi|komponen\s*hanzi|mi\s*zi\s*ge|cara\s*ingat\s*hanzi|struktur\s*hanzi)\b/i.test(ql)) {
    return {
      teachStep: {
        id: 'wb_teach_zh_hanzi',
        kind: 'mind_map',
        inkPalette: 'crimson_scalpel',
        column: 'left',
        phaseIndex: 1,
        pauseForInteraction: false,
        title: 'Penjelasan Anatomi Karakter Hanzi: Radikal Makna + Komponen Bunyi',
        metaphorCenterLabel: 'Radikal × Fonetik',
        branches: [
          { label: '1. Radikal Makna (偏旁 · Sisi Kiri)', sublabel: 'Memberi petunjuk kategori arti: 氵(air), 讠(bahasa/ucapan), 忄(perasaan hati), 日(matahari), 女(wanita).', icon: 'star', color: '#BE123C' },
          { label: '2. Inti Fonetik (声旁 · Sisi Kanan)', sublabel: 'Memberi petunjuk bunyi bacaan, misal 青 (qīng) melahirkan 清 (jernih), 晴 (cerah), 情 (perasaan), 请 (silakan)!', icon: 'check', color: '#0284C7' },
        ],
        spokenNarration:
          'Rahasia menghafal ribuan karakter Mandarin tanpa pusing adalah membedah komponennya: sisi kiri memberi petunjuk makna sedangkan sisi kanan memberi petunjuk bunyi!',
      },
      sandboxStep: {
        id: 'wb_sandbox_zh_hanzi',
        kind: 'interactive_mechanic',
        mechanic: 'experiment_sandbox',
        sandboxKind: 'zh_hanzi_radical_lab',
        inkPalette: 'crimson_scalpel',
        domainType: 'language',
        column: 'left',
        phaseIndex: 2,
        pauseForInteraction: true,
        title: 'Studio Kaligrafi Mi Zi Ge (米字格) & Perakitan Radikal Hanzi',
        socraticPrompt: 'Gabungkan radikal makna dengan inti bunyi untuk merakit karakter Hanzi baru lalu selesaikan Misi!',
      },
      probeStep: {
        id: 'wb_probe_zh_hanzi',
        kind: 'interactive_mechanic',
        mechanic: 'wire_node_connector',
        inkPalette: 'cobalt_blueprint',
        domainType: 'language',
        column: 'right',
        phaseIndex: 3,
        pauseForInteraction: true,
        title: 'Bedah Keluarga Karakter Berinti 青 (qīng)',
        wirePairs: [
          { id: 'zhz1', leftLabel: '氵(Air) + 青', rightLabel: '清 qīng (Air jernih / bersih)' },
          { id: 'zhz2', leftLabel: '日 (Matahari) + 青', rightLabel: '晴 qíng (Cuaca cerah)' },
          { id: 'zhz3', leftLabel: '讠(Ucapan) + 青', rightLabel: '请 qǐng (Silakan / mohon)' },
        ],
        socraticPrompt: 'Pasangkan tiap kombinasi radikal dengan karakter Hanzi yang terbentuk!',
      },
    };
  }

  if (/\b(?:urutan\s*(?:kata|kalimat)\s*mandarin|waktu\s*(?:dan\s*)?tempat\s*mandarin|kata\s*bantu\s*bilangan|measure\s*word|liangci|penggolong\s*benda)\b|(?:量词|把字句)/i.test(ql)) {
    const isMw = /bilangan|measure\s*word|liangci|penggolong|量词/i.test(ql);
    return {
      teachStep: {
        id: 'wb_teach_zh_syntax',
        kind: 'mind_map',
        inkPalette: 'emerald_botanical',
        column: 'left',
        phaseIndex: 1,
        pauseForInteraction: false,
        title: isMw
          ? 'Penjelasan Kata Bantu Bilangan Visual Mandarin (量词 Liàngcí)'
          : 'Penjelasan Aturan Emas Urutan Kalimat Mandarin (Subjek + Waktu + Tempat + Aksi)',
        metaphorCenterLabel: isMw ? 'Geometri 量词' : 'S + Waktu + Tempat + V',
        branches: isMw
          ? [
              { label: '1. Wajib Ada di Antara Angka & Benda', sublabel: 'Rumus: Angka + 量词 + Kata Benda (一本书 yī běn shū = 1 jilid buku, bukan 一书!).', icon: 'star', color: '#BE123C' },
              { label: '2. Pilih Berdasarkan Geometri Fisik', sublabel: '张 (datar: kertas/meja), 条 (panjang lentur: ikan/sungai/jalan), 本 (jilid: buku), 杯 (gelas).', icon: 'check', color: '#16A34A' },
            ]
          : [
              { label: '1. Jangan Taruh Waktu & Tempat di Belakang!', sublabel: 'Berbeda dari Indonesia/Inggris, keterangan Waktu dan Tempat (在...) WAJIB mendahului Kata Kerja!', icon: 'warn', color: '#DC2626' },
              { label: '2. Rumus Kereta Emas Mandarin', sublabel: 'Subjek (我) + Waktu (昨天) + Tempat (在学校) + Kata Kerja + Objek (学中文).', icon: 'check', color: '#16A34A' },
            ],
        spokenNarration: isMw
          ? 'Dalam bahasa Mandarin setiap angka yang menghitung benda wajib dijembatani kata bantu bilangan sesuai bentuk fisik bendanya, seperti zhang untuk benda datar dan tiao untuk benda panjang berkelok.'
          : 'Kesalahan nomor satu pelajar Indonesia saat berbahasa Mandarin adalah menaruh kata kemarin atau di sekolah di ujung belakang kalimat. Ingat kereta emas Mandarin: Subjek, lalu Waktu, lalu Tempat, baru Kata Kerja!',
      },
      sandboxStep: {
        id: 'wb_sandbox_zh_syntax',
        kind: 'interactive_mechanic',
        mechanic: 'experiment_sandbox',
        sandboxKind: 'zh_syntax_classifier_lab',
        sandboxParams: { zhSyntaxMode: isMw ? 'classifier' : 'word_order' },
        inkPalette: 'emerald_botanical',
        domainType: 'language',
        column: 'left',
        phaseIndex: 2,
        pauseForInteraction: true,
        title: 'Simulator Kereta Kalimat Mandarin & Geometri Kata Bilangan 量词',
        socraticPrompt: 'Uji susunan gerbong kalimat Mandarin dan kecocokan bentuk fisik 量词 lalu klik Uji Target Misi!',
      },
      probeStep: {
        id: 'wb_probe_zh_syntax',
        kind: 'interactive_mechanic',
        mechanic: 'wire_node_connector',
        inkPalette: 'cobalt_blueprint',
        domainType: 'language',
        column: 'right',
        phaseIndex: 3,
        pauseForInteraction: true,
        title: 'Cocokkan Kata Bantu Bilangan (量词) dengan Bendanya',
        wirePairs: [
          { id: 'zmw1', leftLabel: '一张 (yī zhāng · bidang datar)', rightLabel: '桌子 / 票 (Meja / Tiket)' },
          { id: 'zmw2', leftLabel: '一条 (yī tiáo · panjang berkelok)', rightLabel: '鱼 / 河 (Ikan / Sungai)' },
          { id: 'zmw3', leftLabel: '一本 (yī běn · berjilid)', rightLabel: '书 / 词典 (Buku / Kamus)' },
        ],
        socraticPrompt: 'Pasangkan tiap 量词 dengan benda yang sesuai bentuk geometrinya!',
      },
    };
  }

  // =========================================================================
  // 2. JAPANESE / NIHONGO (Particles, Verb Conjugation Wheel, Pitch Accent & Kanji Radicals)
  // =========================================================================
  if (/\b(?:partikel\s*(?:jepang|wa|ga|ni|de|wo|o|he)|bedanya\s*(?:wa\s*dan\s*ga|ni\s*dan\s*de)|\bwa\s+vs\s+ga\b|\bni\s+vs\s+de\b)\b|(?:は\s*と\s*が|に\s*と\s*で)/i.test(ql)) {
    return {
      teachStep: {
        id: 'wb_teach_ja_particles',
        kind: 'mind_map',
        inkPalette: 'crimson_scalpel',
        column: 'left',
        phaseIndex: 1,
        pauseForInteraction: false,
        title: 'Penjelasan Fisika Arah Partikel Jepang (に vs で · は vs が · を)',
        metaphorCenterLabel: 'Partikel Jepang',
        branches: [
          { label: '1. に (Titik Tujuan/Diam) vs で (Arena Aksi)', sublabel: 'に dipakai untuk arah tujuan (学校に行く) atau keberadaan diam (部屋にいる); で dipakai untuk tempat berlangsungnya AKSI aktif (図書館で勉強する)!', icon: 'bolt', color: '#8C2233' },
          { label: '2. は (Spanduk Topik) vs が (Sorot Fokus)', sublabel: 'は memperkenalkan topik umum; が menyoroti subjek spesifik/baru atau kata tanya (誰が来ましたか).', icon: 'star', color: '#0284C7' },
        ],
        spokenNarration:
          'Jangan tertukar lagi antara partikel NI dan DE: bayangkan NI sebagai jarum pin titik tujuan atau keberadaan diam, sedangkan DE adalah lingkaran panggung tempat suatu aktivitas sedang dikerjakan!',
      },
      sandboxStep: {
        id: 'wb_sandbox_ja_particles',
        kind: 'interactive_mechanic',
        mechanic: 'experiment_sandbox',
        sandboxKind: 'ja_particle_physics_lab',
        inkPalette: 'crimson_scalpel',
        domainType: 'language',
        column: 'left',
        phaseIndex: 2,
        pauseForInteraction: true,
        title: 'Arena Fisika Vektor Partikel Jepang (に · で · を · は/が)',
        socraticPrompt: 'Bandingkan animasi vektor に, で, を, dan は/が lalu selesaikan Misi Partikel!',
      },
      probeStep: {
        id: 'wb_probe_ja_particles',
        kind: 'interactive_mechanic',
        mechanic: 'wire_node_connector',
        inkPalette: 'cobalt_blueprint',
        domainType: 'language',
        column: 'right',
        phaseIndex: 3,
        pauseForInteraction: true,
        title: 'Pilih Partikel yang Tepat Sesuai Fungsi',
        wirePairs: [
          { id: 'jp1', leftLabel: '日本 [ に ] 行きます', rightLabel: 'Titik tujuan perpindahan (ke Jepang)' },
          { id: 'jp2', leftLabel: 'カフェ [ で ] 働きます', rightLabel: 'Arena tempat aksi bekerja berlangsung' },
          { id: 'jp3', leftLabel: 'コーヒー [ を ] 飲みます', rightLabel: 'Objek langsung yang diminum' },
        ],
        socraticPrompt: 'Hubungkan tiap kalimat Jepang dengan fungsi partikelnya!',
      },
    };
  }

  if (/\b(?:konjugasi|bentuk\s*(?:te|masu|nai|kamus|potensial)|te[- ]?form|godan|ichidan|kata\s*kerja\s*jepang)\b|(?:て形|ない形|ます形)/i.test(ql)) {
    return {
      teachStep: {
        id: 'wb_teach_ja_conj',
        kind: 'mind_map',
        inkPalette: 'indigo_constellation',
        column: 'left',
        phaseIndex: 1,
        pauseForInteraction: false,
        title: 'Penjelasan Roda Vokal Gojūon & Konjugasi Kata Kerja (Godan vs Ichidan)',
        metaphorCenterLabel: 'Roda Konjugasi',
        branches: [
          { label: '1. Grup 1 Godan (Geser Kolom Vokal!)', sublabel: 'Dari vokal kamus -u: geser ke -i + ます (sopan), geser ke -a + ない (negatif), geser ke -e + る (bisa)!', icon: 'bolt', color: '#1D4ED8' },
          { label: '2. Aturan Emas Bentuk Sambung 〜て', sublabel: 'う・つ・る → って | む・ぶ・ぬ → んで | く → いて | ぐ → いで | Grup 2 Ichidan cukup lepas る + て!', icon: 'check', color: '#16A34A' },
        ],
        spokenNarration:
          'Konjugasi kata kerja Jepang sangat sistematis seperti roda gigi: pada kata kerja Godan kita cukup menggeser vokal akhir mengikuti urutan a-i-u-e-o, sedangkan pada bentuk sambung TE berlaku peleburan bunyi yang merdu!',
      },
      sandboxStep: {
        id: 'wb_sandbox_ja_conj',
        kind: 'interactive_mechanic',
        mechanic: 'experiment_sandbox',
        sandboxKind: 'ja_conjugation_gear_lab',
        inkPalette: 'indigo_constellation',
        domainType: 'language',
        column: 'left',
        phaseIndex: 2,
        pauseForInteraction: true,
        title: 'Mesin Roda Vokal Gojūon & Konjugasi Kata Kerja Jepang',
        socraticPrompt: 'Putar bentuk kata kerja (ます, ない, て, 可能形) pada 書く, 飲む, dan 食べる lalu tuntaskan Misi!',
      },
      probeStep: {
        id: 'wb_probe_ja_conj',
        kind: 'interactive_mechanic',
        mechanic: 'wire_node_connector',
        inkPalette: 'emerald_botanical',
        domainType: 'language',
        column: 'right',
        phaseIndex: 3,
        pauseForInteraction: true,
        title: 'Pasangkan Perubahan Bentuk Sambung (〜て)',
        wirePairs: [
          { id: 'jc1', leftLabel: '書く (kaku · akhiran -ku)', rightLabel: '書いて (kaite)' },
          { id: 'jc2', leftLabel: '飲む (nomu · akhiran -mu)', rightLabel: '飲んで (nonde)' },
          { id: 'jc3', leftLabel: '食べる (taberu · Ichidan)', rightLabel: '食べて (tabete)' },
        ],
        socraticPrompt: 'Hubungkan bentuk kamus dengan hasil konjugasi bentuk て yang benar!',
      },
    };
  }

  if (/\b(?:pitch\s*accent|aksen\s*nada\s*jepang|radikal\s*kanji|cara\s*ingat\s*kanji|komponen\s*kanji|hashi)\b/i.test(ql)) {
    const isKanji = /kanji|radikal/i.test(ql);
    return {
      teachStep: {
        id: 'wb_teach_ja_pitch_kanji',
        kind: 'mind_map',
        inkPalette: 'violet_prism',
        column: 'left',
        phaseIndex: 1,
        pauseForInteraction: false,
        title: isKanji
          ? 'Penjelasan Perakitan Radikal Makna Kanji Jepang'
          : 'Penjelasan 4 Pola Kontur Pitch Accent Bahasa Jepang Standar Tokyo',
        metaphorCenterLabel: isKanji ? 'Radikal Kanji' : 'Pitch Accent H/L',
        branches: isKanji
          ? [
              { label: '1. Kanji Bukan Garis Acak!', sublabel: 'Kanji tersusun dari blok radikal bermakna: 亻(orang) + 木(pohon) = 休 (istirahat di bawah pohon).', icon: 'star', color: '#7C3AED' },
              { label: '2. Gabungan Ideografis', sublabel: '日 (matahari) + 月 (bulan) = 明 (terang); 女 (ibu) + 子 (anak) = 好 (suka/sayang).', icon: 'check', color: '#16A34A' },
            ]
          : [
              { label: '1. Mora Pertama Selalu Berbeda dengan Mora Kedua!', sublabel: 'Jika mora ke-1 Tinggi maka ke-2 pasti Rendah (H-L, contoh 箸 Sumpit); jika ke-1 Rendah maka ke-2 Naik (L-H).', icon: 'bolt', color: '#8C2233' },
              { label: '2. Peran Partikel が Sebagai Pembeda', sublabel: '橋 (Jembatan · Odaka) jatuh rendah saat bertemu が (ha-SHI-ga), sedangkan 端 (Ujung · Heiban) tetap datar tinggi!', icon: 'star', color: '#0284C7' },
            ],
        spokenNarration:
          'Dengarkan dan amati visualisasi nada tinggi-rendah serta blok radikal Kanji pada studio interaktif di bawah ini!',
      },
      sandboxStep: {
        id: 'wb_sandbox_ja_pitch_kanji',
        kind: 'interactive_mechanic',
        mechanic: 'experiment_sandbox',
        sandboxKind: 'ja_kanji_pitch_lab',
        sandboxParams: { jaStudioMode: isKanji ? 'kanji' : 'pitch' },
        inkPalette: 'violet_prism',
        domainType: 'language',
        column: 'left',
        phaseIndex: 2,
        pauseForInteraction: true,
        title: 'Studio Kontur Pitch Accent Tokyo & Lego Radikal Kanji',
        socraticPrompt: 'Dengarkan kontur nada 箸・橋・端 atau rakit komponen radikal Kanji untuk menuntaskan Misi!',
      },
      probeStep: {
        id: 'wb_probe_ja_pitch_kanji',
        kind: 'interactive_mechanic',
        mechanic: 'wire_node_connector',
        inkPalette: 'amber_fulcrum',
        domainType: 'language',
        column: 'right',
        phaseIndex: 3,
        pauseForInteraction: true,
        title: 'Uji Ketepatan Pitch Accent & Radikal Kanji',
        wirePairs: [
          { id: 'jpk1', leftLabel: '箸 (Sumpit · HA-shi-ga)', rightLabel: '頭高 Atamadaka (Tinggi → Rendah)' },
          { id: 'jpk2', leftLabel: '橋 (Jembatan · ha-SHI-ga)', rightLabel: '尾高 Odaka (Jatuh di partikel が)' },
          { id: 'jpk3', leftLabel: '亻(Orang) + 木 (Pohon)', rightLabel: '休 (yasumu · Istirahat)' },
        ],
        socraticPrompt: 'Pasangkan tiap item Jepang dengan pola nada atau arti radikalnya!',
      },
    };
  }

  // =========================================================================
  // 3. ENGLISH (12 Tenses Timeline, Active↔Passive & Conditionals, 2.5D Prepositions)
  // =========================================================================
  if (/\b(?:passive\s*voice|kalimat\s*pasif|active\s*(?:and|vs|to)\s*passive|conditional|if\s*clause|kalimat\s*pengandaian)\b/i.test(ql)) {
    const isCond = /conditional|if\s*clause|pengandaian/i.test(ql);
    return {
      teachStep: {
        id: 'wb_teach_en_clause',
        kind: 'mind_map',
        inkPalette: 'cobalt_blueprint',
        column: 'left',
        phaseIndex: 1,
        pauseForInteraction: false,
        title: isCond
          ? 'Penjelasan 4 Tingkat Realitas Conditional Sentences (Type 0, 1, 2, 3)'
          : 'Penjelasan Rumus & Pertukaran Peran Active ↔ Passive Voice',
        metaphorCenterLabel: isCond ? 'If-Clause Type 0–3' : 'Be + Verb 3',
        branches: isCond
          ? [
              { label: '1. Type 0 (100% Fakta) & Type 1 (Rencana Nyata)', sublabel: 'Type 0: If + V1, V1. Type 1: If + V1, will + V1 (masih sangat mungkin terjadi!).', icon: 'check', color: '#16A34A' },
              { label: '2. Type 2 (Khayalan Sekarang) & Type 3 (Penyesalan Lalu)', sublabel: 'Type 2: If + were/V2, would + V1. Type 3: If + had V3, would have V3 (0% bisa diubah!).', icon: 'bolt', color: '#7C3AED' },
            ]
          : [
              { label: '1. Tukar Silang Posisi Pelaku ↔ Sasaran', sublabel: 'Objek pada kalimat aktif maju menjadi Subjek pada kalimat pasif.', icon: 'star', color: '#2563EB' },
              { label: '2. Kunci Mutlak: To Be (sesuai Tense) + Verb 3!', sublabel: 'Present: am/is/are + V3 · Past: was/were + V3 · Perfect: have/has been + V3.', icon: 'check', color: '#16A34A' },
            ],
        spokenNarration: isCond
          ? 'Kunci menguasai Conditional Sentence adalah mengukur seberapa nyata kemungkinannya: Type 1 untuk rencana nyata di masa depan, Type 2 untuk khayalan yang berlawanan fakta hari ini, dan Type 3 untuk penyesalan masa lalu.'
          : 'Jangan pernah lupa jantung kalimat pasif bahasa Inggris: objek maju ke depan, lalu kata kerjanya wajib berubah menjadi To Be sesuai waktu ditambah Verb 3!',
      },
      sandboxStep: {
        id: 'wb_sandbox_en_clause',
        kind: 'interactive_mechanic',
        mechanic: 'experiment_sandbox',
        sandboxKind: 'en_voice_clause_lab',
        sandboxParams: { clauseMode: isCond ? 'conditional' : 'passive' },
        inkPalette: 'cobalt_blueprint',
        domainType: 'language',
        column: 'left',
        phaseIndex: 2,
        pauseForInteraction: true,
        title: 'Simulator Pertukaran Active ↔ Passive & Dial Realitas Conditional',
        socraticPrompt: 'Uji pertukaran Subjek↔Objek atau putar dial peluang Conditional Type 0–3 lalu klik Uji Target Misi!',
      },
      probeStep: {
        id: 'wb_probe_en_clause',
        kind: 'interactive_mechanic',
        mechanic: 'wire_node_connector',
        inkPalette: 'emerald_botanical',
        domainType: 'language',
        column: 'right',
        phaseIndex: 3,
        pauseForInteraction: true,
        title: isCond ? 'Cocokkan Tipe Conditional dengan Rumusnya' : 'Ubah Kata Kerja Aktif ke Pasif',
        wirePairs: isCond
          ? [
              { id: 'ec1', leftLabel: 'Type 1 (Mungkin terjadi besok)', rightLabel: 'If + Simple Present, will + V1' },
              { id: 'ec2', leftLabel: 'Type 2 (Khayalan hari ini)', rightLabel: 'If + Past (were/V2), would + V1' },
              { id: 'ec3', leftLabel: 'Type 3 (Penyesalan masa lalu)', rightLabel: 'If + had V3, would have V3' },
            ]
          : [
              { id: 'ep1', leftLabel: 'writes (Simple Present Active)', rightLabel: 'is written (am/is/are + V3)' },
              { id: 'ep2', leftLabel: 'wrote (Simple Past Active)', rightLabel: 'was written (was/were + V3)' },
              { id: 'ep3', leftLabel: 'has written (Present Perfect)', rightLabel: 'has been written (been + V3)' },
            ],
        socraticPrompt: 'Hubungkan tiap pasangan struktur bahasa Inggris di bawah ini!',
      },
    };
  }

  if (/\b(?:preposition|preposisi|\bin\s+on\s+at\b|above\s+vs\s+on|between\s+and\s+among)\b/i.test(ql)) {
    return {
      teachStep: {
        id: 'wb_teach_en_prep',
        kind: 'mind_map',
        inkPalette: 'teal_oscillator',
        column: 'left',
        phaseIndex: 1,
        pauseForInteraction: false,
        title: 'Penjelasan Ruang Visual & Piramida Terbalik Preposisi (IN · ON · AT)',
        metaphorCenterLabel: 'IN → ON → AT',
        branches: [
          { label: '1. Piramida Waktu & Tempat (Umum → Spesifik)', sublabel: 'IN = luas/tertutup (in 2026, in Jakarta) → ON = menengah/permukaan (on Monday, on Sudirman St) → AT = titik presisi (at 7:00 PM)!', icon: 'star', color: '#0284C7' },
          { label: '2. Kontak Fisik Ruang 3D', sublabel: 'ON menempel menyentuh permukaan, sedangkan ABOVE melayang lebih tinggi TANPA menyentuh permukaan!', icon: 'check', color: '#16A34A' },
        ],
        spokenNarration:
          'Bayangkan piramida terbalik dari besar ke kecil: IN untuk ruang tertutup atau rentang bulan dan tahun, ON untuk permukaan atau hari dan tanggal, serta AT untuk titik jam dan lokasi paling spesifik!',
      },
      sandboxStep: {
        id: 'wb_sandbox_en_prep',
        kind: 'interactive_mechanic',
        mechanic: 'experiment_sandbox',
        sandboxKind: 'en_spatial_preposition_lab',
        inkPalette: 'teal_oscillator',
        domainType: 'language',
        column: 'left',
        phaseIndex: 2,
        pauseForInteraction: true,
        title: 'Lab Ruang 2.5D Preposisi Tempat & Waktu (IN · ON · ABOVE · UNDER · BETWEEN)',
        socraticPrompt: 'Pindahkan bola merah ke berbagai posisi ruang terhadap kotak lalu tuntaskan Misi Preposisi!',
      },
      probeStep: {
        id: 'wb_probe_en_prep',
        kind: 'interactive_mechanic',
        mechanic: 'wire_node_connector',
        inkPalette: 'cobalt_blueprint',
        domainType: 'language',
        column: 'right',
        phaseIndex: 3,
        pauseForInteraction: true,
        title: 'Pasangkan Preposisi Waktu & Tempat yang Tepat',
        wirePairs: [
          { id: 'pr1', leftLabel: 'Rentang bulan / tahun / kota (___ July / ___ Tokyo)', rightLabel: 'IN (Ruang / rentang luas)' },
          { id: 'pr2', leftLabel: 'Hari / tanggal / menempel meja (___ Monday)', rightLabel: 'ON (Permukaan / hari)' },
          { id: 'pr3', leftLabel: 'Titik jam presisi (___ 7:30 AM)', rightLabel: 'AT (Titik spesifik)' },
        ],
        socraticPrompt: 'Hubungkan konteks waktu/lokasi dengan preposisi pasangannya!',
      },
    };
  }

  if (
    /\b(?:tenses?|past\s*simple|simple\s*past|present\s*simple|simple\s*present|present\s*perfect|present\s*continuous|past\s*continuous|past\s*perfect|future\s*(?:simple|continuous|perfect)|garis\s*waktu)\b/i.test(ql) ||
    (activeTargetLang === 'en' && /\b(?:grammar|verb\s*3|since\s+dan\s+for|have\s+been)\b/i.test(ql))
  ) {
    const isCont = /continuous|sedang\s*berlangsung/i.test(ql);
    const era = /future|masa\s*depan/i.test(ql) ? 'future' : /past\s*(?:continuous|perfect)/i.test(ql) ? 'past' : 'present';
    const aspect = /perfect/i.test(ql) ? 'perfect' : isCont ? 'continuous' : 'simple';
    const targetCombo = isCont && era === 'present' ? 'present_continuous' : 'present_perfect';
    return {
      teachStep: {
        id: 'wb_teach_en_tenses',
        kind: 'mind_map',
        inkPalette: 'cobalt_blueprint',
        column: 'left',
        phaseIndex: 1,
        pauseForInteraction: false,
        title: 'Penjelasan Peta 9 Tenses Utama: Waktu (Past/Present/Future) × Aspek',
        metaphorCenterLabel: 'Waktu × Aspek',
        branches: [
          { label: '1. Simple (Titik) vs Continuous (Sedang V-ing)', sublabel: 'Simple memotret fakta/titik kejadian; Continuous merekam proses yang sedang berjalan (be + V-ing).', icon: 'star', color: '#0284C7' },
          { label: '2. Perfect (have/has/had + V3 = Jembatan Dampak!)', sublabel: 'Present Perfect menghubungkan aksi masa lalu yang dampaknya/durasinya masih terasa sampai detik ini!', icon: 'check', color: '#16A34A' },
        ],
        spokenNarration:
          'Rahasia menguasai seluruh Tenses bahasa Inggris tanpa menghafal mati adalah mengalikan tiga titik waktu yaitu Past, Present, dan Future dengan tiga lensa aspek yaitu Simple, Continuous, dan Perfect!',
      },
      sandboxStep: {
        id: 'wb_sandbox_en_tenses',
        kind: 'interactive_mechanic',
        mechanic: 'experiment_sandbox',
        sandboxKind: 'en_tense_timeline_lab',
        sandboxParams: { era, aspect, targetCombo },
        inkPalette: 'cobalt_blueprint',
        domainType: 'language',
        column: 'left',
        phaseIndex: 2,
        pauseForInteraction: true,
        title: 'Mesin Waktu & Lensa Aspek Tenses Bahasa Inggris Interaktif',
        socraticPrompt: 'Geser era waktu, lensa aspek, serta kalimat (+ / - / ?) untuk menuntaskan Misi Tenses!',
      },
      probeStep: {
        id: 'wb_probe_en_tenses',
        kind: 'interactive_mechanic',
        mechanic: 'wire_node_connector',
        inkPalette: 'violet_prism',
        domainType: 'language',
        column: 'right',
        phaseIndex: 3,
        pauseForInteraction: true,
        title: 'Bedakan Sinyal Waktu Tiga Tenses Kunci',
        wirePairs: [
          { id: 'et1', leftLabel: 'Simple Past (She wrote yesterday)', rightLabel: 'Titik waktu lampau sudah tutup' },
          { id: 'et2', leftLabel: 'Present Continuous (She is writing now)', rightLabel: 'Sedang berlangsung detik ini' },
          { id: 'et3', leftLabel: 'Present Perfect (She has written since 8 AM)', rightLabel: 'Mulai lampau, berdampak ke sekarang' },
        ],
        socraticPrompt: 'Pasangkan tiap kalimat dengan makna garis waktunya!',
      },
    };
  }

  return null;
}
