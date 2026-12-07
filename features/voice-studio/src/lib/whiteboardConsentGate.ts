import type { CallMode } from '../types/voiceCall.ts';

export interface PendingWhiteboardOffer {
  topicTitle: string;
  faultyUserSentence?: string;
  correctedSentence?: string;
  aiOfferText?: string;
  createdAt: number;
}

/**
 * Mendeteksi apakah murid SECARA EKSPLISIT meminta papan tulis, diagram visual,
 * latihan soal tertulis, atau penjelasan aturan/konsep secara mendalam.
 *
 * PENTING: Pertanyaan obrolan santai sehari-hari ("How was your day?",
 * "Why do you like coffee?", "Kenapa kamu suka Jepang?", "What are you doing?")
 * TIDAK BOLEH memicu papan tulis!
 */
export function isExplicitWhiteboardOrTeachingRequest(rawText: string): boolean {
  const raw = String(rawText || '').trim();
  if (!raw) return false;
  if (/\[WHITEBOARD_REQUEST\]|\[REMEDIATION_DIFFERENT_ANGLE\]/i.test(raw)) return true;

  const s = raw.toLowerCase();

  // 1. Menyebut langsung papan tulis / popup / visual / diagram / latihan soal / baca nyaring
  if (
    /\b(pop[\s-]?up|papan\s*(?:tulis|belajar)|whiteboard|latihan\s+tulis|tulis\s+(?:di\s+papan|langsung)|ajarin\s+tertulis|buka(?:kan|in)?\s+(?:papan|kartu\s+belajar)|tampilkan\s+(?:di\s+)?papan|munculkan\s+latihan|secara\s+visual|dengan\s+diagram|pakai\s+diagram|visually|with\s+a\s+(?:\w+\s+)?diagram|step[\s-]by[\s-]step\s+diagram|read\s*aloud|baca\s*nyaring|tes\s+aku|uji\s+aku|kasih\s+(?:aku\s+)?soal|buatkan\s+(?:aku\s+)?latihan|test\s+me|quiz\s+me)\b/i.test(
      s
    )
  ) {
    return true;
  }

  // 2. Meminta diajarkan / dijelaskan aturan bahasa, rumus, aksara, atau soal STEM/akademik secara eksplisit
  if (
    /\b(tolong\s+(?:jelas(?:in|kan)|ajar(?:in|kan)|bahas|terangkan|uraikan|gambarkan)|bisa\s+(?:jelas(?:in|kan)|ajar(?:in|kan))|coba\s+(?:jelas(?:in|kan)|ajar(?:in|kan))|jelas(?:in|kan)\s+(?:dong|lebih\s+lanjut|detail|bedanya|perbedaan|tentang|kenapa|gimana|cara|rumus|aturan|pola|arti)|ajar(?:in|kan)\s+(?:aku|dong|lebih\s+lanjut|cara|tentang|rumus|grammar|partikel|tense|kanji|hanzi|nada)|apa\s+(?:bedanya|perbedaan|fungsi\s+dari)|bedanya\s+.+\s+(?:sama|dan|dengan|vs|atau)\s+|perbedaan\s+antara\s+|cara\s+(?:menggunakan|memakai|menulis|menghitung|menyelesaikan|melipat)\s+|gimana\s+cara\s+(?:pakai|pake|menulis|tulis|hitung|kerja)\s+|bagaimana\s+cara\s+(?:pakai|menggunakan|menulis|menghitung|membedakan)\s+|kapan\s+(?:kita\s+|harus\s+)?(?:pakai|pake|menggunakan)\s+|kenapa\s+(?:tadi\s+|kalimatku\s+|itu\s+)?salah|mengapa\s+(?:tadi\s+|itu\s+)?salah|hitung(?:lah)?\s+|tentukan\s+(?:nilai|luas|volume|keliling|hasil)|selesaikan\s+persamaan|setarakan\s+reaksi|jaring[- ]?jaring\s+(?:kubus|balok)|explain\s+(?:to\s+me|the\s+difference|how\s+to|why|more|further)|teach\s+me\s+(?:how|about|more)|can\s+you\s+(?:explain|teach)|what\s+is\s+the\s+difference\s+between|how\s+do\s+i\s+(?:use|write|conjugate)|why\s+is\s+(?:my\s+sentence|that|it)\s+wrong)\b/i.test(
      s
    )
  ) {
    return true;
  }

  // 3. Permintaan eksplisit dalam Bahasa Jepang / Mandarin / Thai untuk dijelaskan lebih lanjut
  if (
    /(?:詳しく教えて|文法を教えて|違いを教えて|ホワイトボードで|説明して|使い方を教えて)/u.test(raw) ||
    /(?:教我一下|详细讲讲|解释一下|有什么区别|怎么写这个字|用白板)/u.test(raw) ||
    /(?:ช่วยอธิบาย|สอนหน่อย|ต่างกันยังไง|อธิบายบนกระดาน)/u.test(raw)
  ) {
    return true;
  }

  return false;
}

/**
 * Mendeteksi apakah murid menolak tawaran penjelasan lanjutan / ingin tetap ngobrol santai.
 */
export function isNegativeWhiteboardDecline(rawText: string): boolean {
  const raw = String(rawText || '').trim();
  if (!raw) return false;
  const s = raw.toLowerCase();
  return (
    /\b(nggak\s*(?:usah|perlu|dulu|mau)?|gak\s*(?:usah|perlu|dulu|mau)?|enggak\s*(?:usah|perlu|dulu)?|jangan\s*(?:dulu|sekarang)?|nanti\s+aja|lanjut\s+(?:ngobrol|cerita|chat|bicara)|ngobrol\s+aja|skip\s+dulu|udah\s+paham|sudah\s+ngerti|no\s+thanks?|not\s+now|no\s+need|just\s+(?:chat|keep\s+talking|continue)|later|skip)\b/i.test(
      s
    ) ||
    /(?:いいえ|大丈夫|そのままで|続けよう|今はいい|不用了|先不用|继续聊|不用讲|ไม่ต้อง|คุยต่อเลย)/u.test(raw)
  );
}

/**
 * Mendeteksi apakah murid menjawab SETUJU ("iya", "boleh", "mau", "yes, please", dll.)
 * terhadap tawaran Mochi untuk menjelaskan lebih lanjut di papan tulis.
 */
export function isAffirmativeWhiteboardConsent(rawText: string): boolean {
  const raw = String(rawText || '').trim();
  if (!raw) return false;
  if (isNegativeWhiteboardDecline(raw)) return false;

  const s = raw
    .toLowerCase()
    .replace(/[!?.।,，。！？~]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!s) return false;

  // Guard: kalimat panjang > 12 kata yang tidak menyebut jelas/ajar/papan biasanya lanjutan cerita biasa ("Yeah yesterday I went to the mall with my sister...")
  const wordCount = s.split(' ').filter(Boolean).length;
  const mentionsTeachOrBoard =
    /\b(jelas\w*|ajar\w*|boleh\s+jelas\w*|mau\s+dong|papan|whiteboard|explain|teach|show\s+me|break\s+it\s+down|lebih\s+lanjut)\b/i.test(
      s
    ) || /(?:教えて|説明して|お願い|讲一下|教我|อธิบาย)/u.test(raw);

  if (wordCount > 10 && !mentionsTeachOrBoard) {
    return false;
  }

  const affirmativeSequenceRe =
    /^(?:(?:iya+|ya+|yap|yup|yoi|boleh|mau|ayo|oke|ok|okay|sip|gas|silakan|yes|yeah|yep|sure|alright|aight)(?:\s+(?:iya+|ya+|boleh|mau|ayo|oke|ok|okay|sip|sure|please|do|go\s+ahead|banget|dong|deh|aja|saja|lah|nih|kak|mochi|sensei|coach|bro))*)(?:\s+(?:tolong\s+|coba\s+|lanjut\s+)?(?:jelas\w*|ajar\w*|bahas\w*|terang\w*|buka\w*|tampil\w*|explain|teach|show)(?:\s+(?:aku|me|it|dong|deh|aja|saja|lebih\s+lanjut|further|more|on\s+the\s+whiteboard|di\s+papan(?:\s+tulis)?))*)?$/i;

  return (
    affirmativeSequenceRe.test(s) ||
    /^(?:boleh\s+jelas\w*|mau\s+dijelas\w*|lanjut\s+jelas\w*|coba\s+jelas\w*|tolong\s+jelas\w*|jelas\w*\s+dong|ajar\w*\s+dong|buka\s+aja|tampil\w*\s+aja|please\s+do|go\s+ahead|teach\s+me|explain\s+please|show\s+me|let'?s\s+do\s+it)(?:\s+(?:dong|kak|mochi|sensei|coach|please|deh|aja|saja|lebih\s+lanjut|di\s+papan(?:\s+tulis)?))?$/i.test(
      s
    ) ||
    (wordCount <= 8 && mentionsTeachOrBoard && /\b(iya|ya|boleh|mau|oke|ok|yes|yeah|sure|please|ayo|coba)\b/i.test(s)) ||
    /^(?:はい|うん|ええ|いいよ|いいですよ|お願いします|お願い|教えて|詳しく教えて|ぜひ)(?:[！!。、\s]*(?:いいよ|教えて|詳しく教えて|お願いします|お願い|先生))?[！!。、？?~\s]*$/u.test(
      raw
    ) ||
    /^(?:好|好的|好呀|好啊|行|可以|可以啊|教我吧|讲一下吧|来吧|好嘞)(?:[！!。，\s]*(?:可以|教我|教我吧|讲讲|讲一下吧|老师))?[！!。，？?~\s]*$/u.test(raw) ||
    /^(?:ใช่|ได้|ได้เลย|เอาสิ|เอาเลย|โอเค|อธิบายเลย|สอนเลย)(?:[\s!！]*(?:ครับ|ค่ะ|นะ|อธิบายเลย|สอนเลย))*[！!.?\s]*$/u.test(raw)
  );
}

/**
 * Mendeteksi apakah balasan terakhir AI baru saja menawarkan penjelasan lebih lanjut / papan tulis
 * atau baru saja memberitahukan koreksi grammar secara lisan.
 */
export function didAiOfferFurtherExplanation(aiText?: string, aiTranslationText?: string): boolean {
  const combined = `${String(aiText || '')} ${String(aiTranslationText || '')}`.trim();
  if (!combined) return false;
  const s = combined.toLowerCase();

  return (
    /\b(want\s+me\s+to\s+(?:explain|break\s+it\s+down|show|teach)|would\s+you\s+like\s+(?:me\s+to\s+explain|a\s+quick\s+breakdown|to\s+see\s+it\s+on\s+the\s+whiteboard|more\s+explanation)|shall\s+i\s+(?:explain|open\s+the\s+whiteboard|show\s+you)|should\s+i\s+explain|on\s+the\s+whiteboard|mau\s+(?:aku|saya|gua|kakak)?\s*(?:jelas(?:in|kan)|ajar(?:in|kan)|bahas|buka(?:kan)?\s+papan)|ingin\s+(?:dijelaskan|dibahas)\s+lebih\s+lanjut|perlu\s+(?:aku\s+)?jelas(?:in|kan)|di\s+papan\s+tulis)\b/i.test(
      s
    ) ||
    /(?:もっと詳しく説明しようか|ホワイトボードで説明しようか|詳しく教えようか|説明する？|教えようか？|要不要我详细讲讲|需要我用白板讲一下吗|要我多解释一下吗|想让我细讲吗|ให้ช่วยอธิบายเพิ่มเติมไหม|เปิดกระดานอธิบายไหม)/u.test(
      combined
    ) ||
    // Atau AI mengoreksi kalimat ("lebih tepat pakai / lebih natural bilang / it's more natural to say / instead of ... say ...") dan diakhiri pertanyaan
    (/[?？]\s*$/.test(String(aiText || '').trim()) &&
      /\b(more\s+natural\s+to\s+say|instead\s+of\b|better\s+to\s+say|you\s+can\s+say|small\s+grammar\s+tip|quick\s+tip|lebih\s+(?:tepat|pas|alami)\s+(?:pakai|bilang)|harusnya\s+pakai|bukan\b)\b|(?:正しくは|じゃなくて|って言うともっと自然|应该说|更自然)/iu.test(
        combined
      ))
  );
}

/**
 * Mendeteksi apakah murid menunjukkan kebingungan berat / mentok dan butuh dibantu papan tulis.
 */
export function isGenuineLearnerStruggle(rawText: string, consecutiveGrammarErrors = 0): boolean {
  const raw = String(rawText || '').trim();
  if (!raw) return false;
  const s = raw.toLowerCase();

  const admitsDeepConfusion =
    /\b(aku\s+(?:masih\s+)?(?:bingung|nggak\s+paham|gak\s+paham|belum\s+paham|nggak\s+ngerti|gak\s+ngerti|pusing)|masih\s+(?:bingung|belum\s+paham|gak\s+ngerti)|kenapa\s+bisa\s+gitu|i\s+(?:really\s+|still\s+)?don'?t\s+(?:understand|get\s+it)|i'?m\s+(?:so\s+|still\s+)?confused)\b/i.test(
      s
    ) || /(?:ぜんぜんわからない|まだよくわからない|どういう意味か分からない|我还是不懂|完全没搞懂|งงมาก|ยังไม่เข้าใจเลย)/u.test(raw);

  if (admitsDeepConfusion) return true;
  if (consecutiveGrammarErrors >= 3 && /\b(bingung|susah|sulit|gimana|help|confused|hard)\b/i.test(s)) {
    return true;
  }
  return false;
}

/**
 * Keputusan gerbang utama: apakah Papan Tulis boleh dibuka pada giliran ini?
 */
export function evaluateWhiteboardTriggerGate(params: {
  userText: string;
  callMode: CallMode;
  hasPendingOffer: boolean;
  pendingOfferTopic?: string;
  lastAiText?: string;
  lastAiTranslation?: string;
  consecutiveGrammarErrors?: number;
  isSsw?: boolean;
  isPte?: boolean;
  forcePopup?: boolean;
  boardOnly?: boolean;
  hasBoardFollowUpContext?: boolean;
}): {
  allowOpen: boolean;
  reason:
    | 'forced_or_followup'
    | 'explicit_user_request'
    | 'user_affirmative_consent'
    | 'genuine_learner_struggle'
    | 'tutor_mode_question'
    | 'declined_by_user'
    | 'blocked_casual_chat';
  resolvedTopicTitle?: string;
} {
  const {
    userText,
    callMode,
    hasPendingOffer,
    pendingOfferTopic,
    lastAiText,
    lastAiTranslation,
    consecutiveGrammarErrors = 0,
    forcePopup = false,
    boardOnly = false,
    hasBoardFollowUpContext = false,
  } = params;

  if (forcePopup || boardOnly || hasBoardFollowUpContext) {
    return {
      allowOpen: true,
      reason: 'forced_or_followup',
      resolvedTopicTitle: pendingOfferTopic || userText.trim(),
    };
  }

  // 1. Jika murid eksplisit meminta papan tulis / penjelasan konsep
  if (isExplicitWhiteboardOrTeachingRequest(userText)) {
    return {
      allowOpen: true,
      reason: 'explicit_user_request',
      resolvedTopicTitle: userText.trim(),
    };
  }

  const aiJustOffered =
    hasPendingOffer || didAiOfferFurtherExplanation(lastAiText, lastAiTranslation);

  // 2. Jika Mochi menawarkan penjelasan dan murid menolak ("nggak usah, lanjut ngobrol aja")
  if (aiJustOffered && isNegativeWhiteboardDecline(userText)) {
    return {
      allowOpen: false,
      reason: 'declined_by_user',
    };
  }

  // 3. Jika Mochi baru saja menawarkan penjelasan lebih lanjut & murid menjawab "iya / boleh / mau"
  if (aiJustOffered && isAffirmativeWhiteboardConsent(userText)) {
    return {
      allowOpen: true,
      reason: 'user_affirmative_consent',
      resolvedTopicTitle:
        (pendingOfferTopic && pendingOfferTopic.trim()) ||
        (lastAiText && lastAiText.trim()) ||
        userText.trim(),
    };
  }

  // 4. Jika murid benar-benar mentok / mengaku bingung berat sehingga memang perlu dialihkan ke papan tulis
  if (isGenuineLearnerStruggle(userText, consecutiveGrammarErrors)) {
    return {
      allowOpen: true,
      reason: 'genuine_learner_struggle',
      resolvedTopicTitle:
        (pendingOfferTopic && pendingOfferTopic.trim()) || userText.trim(),
    };
  }

  // 5. Dalam mode ngobrol santai (default Kawan Bicara), JANGAN PERNAH membajak layar ke papan tulis!
  if (callMode === 'casual_chat') {
    return {
      allowOpen: false,
      reason: 'blocked_casual_chat',
    };
  }

  return {
    allowOpen: false,
    reason: 'blocked_casual_chat',
  };
}
