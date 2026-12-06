/**
 * FIEZEL · features/scholarship-radar/fiezel-scholarship-radar.js
 *
 * Portal & Autonomous Discovery Radar Beasiswa Luar Negeri SMA (Kelas 10 & Kelas 11).
 *
 * Arsitektur & Invarian:
 * 1. AUTONOMOUS UP-TO-DATE RADAR: Menyinkronkan katalog + hasil penemuan otomatis dari
 *    `${FIEZEL_CF_CONFIG.base}/api/scholarships/feed` serta mendukung pemindaian website baru
 *    secara langsung lewat `POST /api/scholarships/inspect` + penyimpan lokal offline-first.
 * 2. ONBOARDING SYNC + ZERO PII KE SERVER: Terintegrasi dua arah dengan `fiezel-onboarding-v1`
 *    (tujuan `scholarship`, kursus `en`/`ja`, kelas 10/11, bulan-tahun lahir) dan tetap 100%
 *    tersimpan lokal di perangkat murid.
 * 3. ZERO SCORE PREDICTION: Jembatan kesiapan membaca FiezelAcademicReadiness secara
 *    jujur (`scorePrediction: false`), tanpa pernah mengklaim estimasi skor IELTS/TOEFL.
 * 4. ZERO LITERAL LEAK & ANTI-SLOP EDITORIAL UI: Seluruh teks melewati FiezelI18n.t('beasiswa.*')
 *    dengan tata letak dossier editorial berstruktur (Double-Bezel rail + tabular spec grid).
 */
(function (root, factory) {
  'use strict';
  var api = factory(root);
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.FiezelScholarshipRadar = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof self !== 'undefined' ? self : this), function (root) {
  'use strict';

  var SCHEMA = 'fiezel-scholarships-feed-v1';
  var PROFILE_KEY = 'fiezel-scholarship-profile-v1';
  var ONBOARDING_KEY = 'fiezel-onboarding-v1';
  var CACHE_KEY = 'fiezel-scholarships-cache-v1';
  var CUSTOM_KEY = 'fiezel-scholarships-custom-v1';
  var NOTIFIED_KEY = 'fiezel-scholarships-notified-v1';
  var SEED_URL = './content/scholarships-sma-v1.json';
  var API_FEED_PATH = '/api/scholarships/feed';
  var API_INSPECT_PATH = '/api/scholarships/inspect';
  var SYNC_COOLDOWN_MS = 15 * 60 * 1000;
  var FETCH_TIMEOUT_MS = 6000;

  var memoryFeed = null;
  var lastSyncAttemptAt = 0;
  var syncingNow = false;
  var scanningUrlNow = false;
  var scanBannerMsg = null;
  var mountedHost = null;
  var activeTabFilter = 'all';
  var activeSourceId = 'all';
  var activeSheet = '';
  var activeDetailId = '';

  var DEFAULT_SOURCES = [
    { id: 'src-puspresnas-ri', label: 'Puspresnas & BIM Kemdiktisaintek RI', domain: 'bim.kemdiktisaintek.go.id', matchDomains: ['bim.kemdiktisaintek.go.id', 'pusatprestasinasional.kemdikbud.go.id'], url: 'https://bim.kemdiktisaintek.go.id', defaultCountry: 'RI', defaultTrack: 'en', builtIn: true },
    { id: 'src-usembassy-id', label: 'Kedutaan Besar AS Jakarta', domain: 'id.usembassy.gov', matchDomains: ['id.usembassy.gov'], url: 'https://id.usembassy.gov/education-culture/exchange-programs/', defaultCountry: 'US', defaultTrack: 'en', builtIn: true },
    { id: 'src-bina-antarbudaya', label: 'Yayasan Bina Antarbudaya (AFS & KL-YES)', domain: 'bina-antarbudaya.or.id', matchDomains: ['bina-antarbudaya.or.id', 'seleksibinaantarbudaya.or.id'], url: 'https://bina-antarbudaya.or.id', defaultCountry: 'GLOBAL', defaultTrack: 'en', builtIn: true },
    { id: 'src-embjapan-id', label: 'Kedutaan Besar Jepang di Indonesia', domain: 'id.emb-japan.go.jp', matchDomains: ['id.emb-japan.go.jp'], url: 'https://www.id.emb-japan.go.jp/sch.html', defaultCountry: 'JP', defaultTrack: 'ja', builtIn: true },
    { id: 'src-jst-sakura', label: 'JST Sakura Science Japan', domain: 'ssp.jst.go.jp', matchDomains: ['ssp.jst.go.jp', 'jst.go.jp'], url: 'https://ssp.jst.go.jp/EN/', defaultCountry: 'JP', defaultTrack: 'ja', builtIn: true },
    { id: 'src-moe-sg', label: 'Ministry of Education Singapore', domain: 'moe.gov.sg', matchDomains: ['moe.gov.sg'], url: 'https://www.moe.gov.sg/financial-matters/awards-scholarships/asean-scholarship/indonesia', defaultCountry: 'SG', defaultTrack: 'en', builtIn: true },
    { id: 'src-uwc-id', label: 'UWC Indonesia National Committee', domain: 'id.uwc.org', matchDomains: ['id.uwc.org', 'uwc.org'], url: 'https://www.id.uwc.org', defaultCountry: 'GLOBAL', defaultTrack: 'en', builtIn: true },
    { id: 'src-goethe-pasch', label: 'Goethe-Institut Indonesien (PASCH)', domain: 'goethe.de', matchDomains: ['goethe.de'], url: 'https://www.goethe.de/ins/id/id/spr/pas.html', defaultCountry: 'DE', defaultTrack: 'en', builtIn: true },
    { id: 'src-yygs-yale', label: 'Yale Young Global Scholars (Yale Univ.)', domain: 'globalscholars.yale.edu', matchDomains: ['globalscholars.yale.edu', 'yale.edu'], url: 'https://globalscholars.yale.edu', defaultCountry: 'US', defaultTrack: 'en', builtIn: true },
    { id: 'src-techgirls-us', label: 'TechGirls · U.S. Department of State', domain: 'techgirlsglobal.org', matchDomains: ['techgirlsglobal.org'], url: 'https://techgirlsglobal.org', defaultCountry: 'US', defaultTrack: 'en', builtIn: true },
    { id: 'src-afs-global-stem', label: 'AFS Global STEM Accelerators', domain: 'afs.org', matchDomains: ['afs.org'], url: 'https://afs.org/global-stem/', defaultCountry: 'GLOBAL', defaultTrack: 'en', builtIn: true },
    { id: 'src-british-council', label: 'British Council Indonesia · Study UK', domain: 'britishcouncil.id', matchDomains: ['britishcouncil.id', 'study-uk.britishcouncil.org'], url: 'https://www.britishcouncil.id/en/study-uk', defaultCountry: 'UK', defaultTrack: 'en', builtIn: true },
    { id: 'src-garuda-s1', label: 'Beasiswa Garuda Kemdiktisaintek RI (S1)', domain: 'beasiswagaruda.kemdiktisaintek.go.id', matchDomains: ['beasiswagaruda.kemdiktisaintek.go.id'], url: 'https://beasiswagaruda.kemdiktisaintek.go.id', defaultCountry: 'RI', defaultTrack: 'en', builtIn: true },
    { id: 'src-mitsui-bussan', label: 'Mitsui-Bussan Scholarship Japan (S1)', domain: 'mitsuibussan-sc.or.jp', matchDomains: ['mitsuibussan-sc.or.jp'], url: 'https://www.mitsuibussan-sc.or.jp', defaultCountry: 'JP', defaultTrack: 'ja', builtIn: true },
    { id: 'src-nus-asean', label: 'NUS Singapore · ASEAN Undergraduate (S1)', domain: 'nus.edu.sg', matchDomains: ['nus.edu.sg', 'ntu.edu.sg'], url: 'https://www.nus.edu.sg/oam/scholarships/freshmen-sprs/asean-undergraduate-scholarship', defaultCountry: 'SG', defaultTrack: 'en', builtIn: true },
    { id: 'src-turkiye-burslari', label: 'Türkiye Bursları Pemerintah Turki (S1)', domain: 'turkiyeburslari.gov.tr', matchDomains: ['turkiyeburslari.gov.tr'], url: 'https://www.turkiyeburslari.gov.tr', defaultCountry: 'TR', defaultTrack: 'en', builtIn: true },
    { id: 'src-stipendium-hu', label: 'Stipendium Hungaricum Hungaria (S1)', domain: 'stipendiumhungaricum.hu', matchDomains: ['stipendiumhungaricum.hu'], url: 'https://stipendiumhungaricum.hu', defaultCountry: 'HU', defaultTrack: 'en', builtIn: true },
    { id: 'src-gks-korea', label: 'Study in Korea · NIIED GKS-U (S1)', domain: 'studyinkorea.go.kr', matchDomains: ['studyinkorea.go.kr'], url: 'https://www.studyinkorea.go.kr', defaultCountry: 'KR', defaultTrack: 'en', builtIn: true },
    { id: 'src-pearson-toronto', label: 'University of Toronto · Pearson S1', domain: 'future.utoronto.ca', matchDomains: ['future.utoronto.ca', 'utoronto.ca'], url: 'https://future.utoronto.ca/pearson/', defaultCountry: 'CA', defaultTrack: 'en', builtIn: true },
    { id: 'src-campuschina', label: 'Campus China · China Scholarship Council (CSC S1)', domain: 'campuschina.org', matchDomains: ['campuschina.org'], url: 'https://www.campuschina.org', defaultCountry: 'CN', defaultTrack: 'zh', builtIn: true },
    { id: 'src-taiwan-moe', label: 'MOE Taiwan Scholarship & Huayu · TETO', domain: 'taiwanscholarship.moe.gov.tw', matchDomains: ['taiwanscholarship.moe.gov.tw', 'moe.gov.tw'], url: 'https://taiwanscholarship.moe.gov.tw', defaultCountry: 'TW', defaultTrack: 'zh', builtIn: true },
    { id: 'src-chinese-clec', label: 'Chinese.cn · CLEC Chinese Bridge & Confucius', domain: 'chinese.cn', matchDomains: ['chinese.cn', 'bridge.chinese.cn', 'cis.chinese.cn'], url: 'https://bridge.chinese.cn', defaultCountry: 'CN', defaultTrack: 'zh', builtIn: true }
  ];

  var FALLBACK_PROGRAMS = [
    {
      id: 'uwc-id',
      title: 'United World Colleges (UWC) Scholarship',
      shortTitle: 'UWC International IB',
      organizer: 'UWC Indonesia National Committee',
      countryCode: 'GLOBAL',
      category: 'boarding_ib',
      fundingType: 'need_based_full',
      languageTrack: 'en',
      targetGrades: [10, 11],
      requiresGapYear: true,
      nonAcceleratedOnly: false,
      noHomeschool: false,
      minGpa: 80,
      genderRule: 'any',
      durationMonths: 24,
      officialUrl: 'https://www.id.uwc.org',
      recommendedActions: ['reading', 'writing', 'chat'],
      windowRule: { openMonth: 11, openDay: 1, closeMonth: 11, closeDay: 30 },
      ageRule: { kind: 'age_at_entry', minYears: 16, maxYears: 19, entryMonth: 7, entryDay: 1, entryYearOffsetFromClose: 1 }
    },
    {
      id: 'techgirls-usa',
      title: 'TechGirls Summer Exchange Program (USA)',
      shortTitle: 'TechGirls STEM USA',
      organizer: 'U.S. Department of State & Legacy International',
      countryCode: 'US',
      category: 'summer_program',
      fundingType: 'fully_funded',
      languageTrack: 'en',
      targetGrades: [10, 11],
      requiresGapYear: false,
      nonAcceleratedOnly: false,
      noHomeschool: false,
      minGpa: 80,
      genderRule: 'female',
      durationMonths: 1,
      officialUrl: 'https://techgirlsglobal.org',
      recommendedActions: ['chat', 'writing', 'reading'],
      windowRule: { openMonth: 10, openDay: 15, closeMonth: 12, closeDay: 12 },
      ageRule: { kind: 'age_at_entry', minYears: 15, maxYears: 17, entryMonth: 7, entryDay: 10, entryYearOffsetFromClose: 1 }
    },
    {
      id: 'yygs-yale',
      title: 'Yale Young Global Scholars (YYGS)',
      shortTitle: 'YYGS Yale University',
      organizer: 'Yale University',
      countryCode: 'US',
      category: 'summer_program',
      fundingType: 'need_based_full',
      languageTrack: 'en',
      targetGrades: [10, 11],
      requiresGapYear: false,
      nonAcceleratedOnly: false,
      noHomeschool: false,
      minGpa: 85,
      genderRule: 'any',
      durationMonths: 0.5,
      officialUrl: 'https://globalscholars.yale.edu',
      recommendedActions: ['reading', 'writing', 'grammar'],
      windowRule: { openMonth: 9, openDay: 15, closeMonth: 1, closeDay: 10 },
      ageRule: { kind: 'age_at_entry', minYears: 16, maxYears: 18, entryMonth: 7, entryDay: 19, entryYearOffsetFromClose: 0 }
    },
    {
      id: 'seaylp-usa',
      title: 'Southeast Asia Youth Leadership Program (SEAYLP)',
      shortTitle: 'SEAYLP Leadership USA',
      organizer: 'U.S. Embassy Jakarta & Northern Illinois University',
      countryCode: 'US',
      category: 'summer_program',
      fundingType: 'fully_funded',
      languageTrack: 'en',
      targetGrades: [10, 11],
      requiresGapYear: false,
      nonAcceleratedOnly: false,
      noHomeschool: false,
      minGpa: 80,
      genderRule: 'any',
      durationMonths: 1,
      officialUrl: 'https://id.usembassy.gov/education-culture/exchange-programs/',
      recommendedActions: ['chat', 'speaking', 'writing'],
      windowRule: { openMonth: 12, openDay: 10, closeMonth: 1, closeDay: 25 },
      ageRule: { kind: 'age_at_entry', minYears: 15, maxYears: 17, entryMonth: 4, entryDay: 1, entryYearOffsetFromClose: 0 }
    },
    {
      id: 'asia-kakehashi',
      title: 'Asia Kakehashi Project+ (MEXT High School Japan)',
      shortTitle: 'Asia Kakehashi Jepang',
      organizer: 'MEXT Jepang & Yayasan Bina Antarbudaya (AFS)',
      countryCode: 'JP',
      category: 'exchange_semester',
      fundingType: 'fully_funded',
      languageTrack: 'ja',
      targetGrades: [10, 11],
      requiresGapYear: true,
      nonAcceleratedOnly: false,
      noHomeschool: false,
      minGpa: 80,
      genderRule: 'any',
      durationMonths: 6,
      officialUrl: 'https://bina-antarbudaya.or.id',
      recommendedActions: ['kana', 'vocab', 'chat'],
      windowRule: { openMonth: 2, openDay: 1, closeMonth: 3, closeDay: 31 },
      ageRule: { kind: 'age_at_entry', minYears: 15, maxYears: 18, entryMonth: 8, entryDay: 1, entryYearOffsetFromClose: 0 }
    },
    {
      id: 'bim-persiapan',
      title: 'Beasiswa Indonesia Maju (BIM) Persiapan S1 Luar Negeri',
      shortTitle: 'BIM Persiapan S1 LN',
      organizer: 'Puspresnas & Kemdiktisaintek RI',
      countryCode: 'GLOBAL',
      category: 'college_prep',
      fundingType: 'fully_funded',
      languageTrack: 'en',
      targetGrades: [11],
      requiresGapYear: false,
      nonAcceleratedOnly: false,
      noHomeschool: false,
      minGpa: 85,
      genderRule: 'any',
      durationMonths: 18,
      officialUrl: 'https://bim.kemdiktisaintek.go.id',
      recommendedActions: ['reading', 'grammar', 'writing'],
      windowRule: { openMonth: 5, openDay: 1, closeMonth: 6, closeDay: 15 },
      ageRule: { kind: 'grade_bound_only', minYears: 14, maxYears: 19, entryMonth: 9, entryDay: 1, entryYearOffsetFromClose: 0 }
    },
    {
      id: 'kl-yes-flex',
      title: 'KL-YES & FLEX Global Exchange (USA 1 Tahun)',
      shortTitle: 'KL-YES / FLEX USA',
      organizer: 'U.S. Department of State & Yayasan Bina Antarbudaya',
      countryCode: 'US',
      category: 'exchange_year',
      fundingType: 'fully_funded',
      languageTrack: 'en',
      targetGrades: [10, 11],
      requiresGapYear: true,
      nonAcceleratedOnly: true,
      noHomeschool: true,
      minGpa: 80,
      genderRule: 'any',
      durationMonths: 10,
      officialUrl: 'https://seleksibinaantarbudaya.or.id',
      recommendedActions: ['chat', 'grammar', 'reading'],
      windowRule: { openMonth: 8, openDay: 25, closeMonth: 10, closeDay: 27 },
      ageRule: { kind: 'j1_birth_window', baseCloseYear: 2026, baseMinBirthIso: '2010-01-15', baseMaxBirthIso: '2011-08-01' }
    },
    {
      id: 'jenesys-jp',
      title: 'JENESYS High School Cultural Exchange (Jepang)',
      shortTitle: 'JENESYS SMA Jepang',
      organizer: 'Kementerian Luar Negeri Jepang (MOFA) & JICE',
      countryCode: 'JP',
      category: 'summer_program',
      fundingType: 'fully_funded',
      languageTrack: 'ja',
      targetGrades: [10, 11],
      requiresGapYear: false,
      nonAcceleratedOnly: false,
      noHomeschool: false,
      minGpa: 80,
      genderRule: 'any',
      durationMonths: 0.5,
      officialUrl: 'https://www.id.emb-japan.go.jp/itprtop_id/index.html',
      recommendedActions: ['kana', 'vocab', 'chat'],
      windowRule: { openMonth: 9, openDay: 1, closeMonth: 10, closeDay: 20 },
      ageRule: { kind: 'age_at_entry', minYears: 15, maxYears: 18, entryMonth: 11, entryDay: 1, entryYearOffsetFromClose: 0 }
    },
    {
      id: 'sakura-science-jp',
      title: 'JST Sakura Science High School Program (SSHP Jepang)',
      shortTitle: 'Sakura Science Jepang',
      organizer: 'Japan Science and Technology Agency (JST) & Kemendikdasmen',
      countryCode: 'JP',
      category: 'summer_program',
      fundingType: 'fully_funded',
      languageTrack: 'ja',
      targetGrades: [10, 11],
      requiresGapYear: false,
      nonAcceleratedOnly: false,
      noHomeschool: false,
      minGpa: 85,
      genderRule: 'any',
      durationMonths: 0.3,
      officialUrl: 'https://ssp.jst.go.jp/EN/',
      recommendedActions: ['kana', 'vocab', 'reading'],
      windowRule: { openMonth: 1, openDay: 15, closeMonth: 3, closeDay: 10 },
      ageRule: { kind: 'age_at_entry', minYears: 15, maxYears: 18, entryMonth: 5, entryDay: 1, entryYearOffsetFromClose: 0 }
    },
    {
      id: 'afs-stem-global',
      title: 'AFS Global STEM Accelerators Scholarship',
      shortTitle: 'AFS Global STEM',
      organizer: 'AFS Intercultural Programs & University of Pennsylvania CSIS',
      countryCode: 'GLOBAL',
      category: 'summer_program',
      fundingType: 'fully_funded',
      languageTrack: 'en',
      targetGrades: [10, 11],
      requiresGapYear: false,
      nonAcceleratedOnly: false,
      noHomeschool: false,
      minGpa: 80,
      genderRule: 'female',
      durationMonths: 3,
      officialUrl: 'https://afs.org/global-stem/',
      recommendedActions: ['reading', 'writing', 'chat'],
      windowRule: { openMonth: 1, openDay: 10, closeMonth: 3, closeDay: 15 },
      ageRule: { kind: 'age_at_entry', minYears: 15, maxYears: 17, entryMonth: 6, entryDay: 1, entryYearOffsetFromClose: 0 }
    },
    {
      id: 'asean-moe-sg',
      title: 'ASEAN Scholarship for Indonesia (MOE Singapore)',
      shortTitle: 'ASEAN Scholarship Singapura',
      organizer: 'Ministry of Education (MOE) Singapore',
      countryCode: 'SG',
      category: 'boarding_ib',
      fundingType: 'fully_funded',
      languageTrack: 'en',
      targetGrades: [10],
      requiresGapYear: true,
      nonAcceleratedOnly: false,
      noHomeschool: false,
      minGpa: 85,
      genderRule: 'any',
      durationMonths: 24,
      officialUrl: 'https://www.moe.gov.sg/financial-matters/awards-scholarships/asean-scholarship/indonesia',
      recommendedActions: ['reading', 'grammar', 'writing'],
      windowRule: { openMonth: 2, openDay: 15, closeMonth: 4, closeDay: 25 },
      ageRule: { kind: 'age_at_entry', minYears: 14, maxYears: 16, entryMonth: 1, entryDay: 2, entryYearOffsetFromClose: 1 }
    },
    {
      id: 'pasch-goethe-de',
      title: 'PASCH Jugendkurs Youth Summer Scholarship (Jerman)',
      shortTitle: 'PASCH Jugendkurs Jerman',
      organizer: 'Goethe-Institut Indonesien & Kementerian Luar Negeri Jerman',
      countryCode: 'DE',
      category: 'summer_program',
      fundingType: 'fully_funded',
      languageTrack: 'en',
      targetGrades: [10, 11],
      requiresGapYear: false,
      nonAcceleratedOnly: false,
      noHomeschool: false,
      minGpa: 80,
      genderRule: 'any',
      durationMonths: 0.75,
      officialUrl: 'https://www.goethe.de/ins/id/id/spr/pas.html',
      recommendedActions: ['reading', 'chat', 'writing'],
      windowRule: { openMonth: 1, openDay: 15, closeMonth: 3, closeDay: 5 },
      ageRule: { kind: 'age_at_entry', minYears: 15, maxYears: 17, entryMonth: 7, entryDay: 1, entryYearOffsetFromClose: 0 }
    },
    {
      id: 'garuda-bim-s1',
      title: 'Beasiswa Garuda / BIM S1 Luar Negeri (Kemdiktisaintek & LPDP)',
      shortTitle: 'Beasiswa Garuda S1 LN',
      organizer: 'Kemdiktisaintek RI & Lembaga Pengelola Dana Pendidikan (LPDP)',
      countryCode: 'RI',
      degreeLevel: 's1',
      category: 'undergrad_full',
      fundingType: 'fully_funded',
      languageTrack: 'en',
      targetGrades: [12],
      requiresGapYear: false,
      requiresLoa: true,
      writtenExam: false,
      schoolNomination: false,
      nonAcceleratedOnly: false,
      noHomeschool: false,
      minGpa: 85,
      genderRule: 'any',
      durationMonths: 48,
      officialUrl: 'https://beasiswagaruda.kemdiktisaintek.go.id',
      recommendedActions: ['reading', 'writing', 'grammar'],
      windowRule: { openMonth: 2, openDay: 10, closeMonth: 4, closeDay: 22 },
      ageRule: { kind: 'age_at_entry', minYears: 16, maxYears: 22, entryMonth: 9, entryDay: 1, entryYearOffsetFromClose: 0 }
    },
    {
      id: 'mext-gakubu-s1',
      title: 'MEXT Undergraduate Scholarship (Gakubu / Kosen / Senshu)',
      shortTitle: 'MEXT S1 Jepang',
      organizer: 'Kementerian Pendidikan Jepang (MEXT) & Kedutaan Besar Jepang',
      countryCode: 'JP',
      degreeLevel: 's1',
      category: 'undergrad_full',
      fundingType: 'fully_funded',
      languageTrack: 'ja',
      secondaryTrack: 'en',
      targetGrades: [12],
      requiresGapYear: false,
      requiresLoa: false,
      writtenExam: true,
      schoolNomination: false,
      nonAcceleratedOnly: false,
      noHomeschool: false,
      minGpa: 82,
      genderRule: 'any',
      durationMonths: 60,
      officialUrl: 'https://www.id.emb-japan.go.jp/sch_gakubu.html',
      recommendedActions: ['kana', 'vocab', 'reading'],
      windowRule: { openMonth: 4, openDay: 12, closeMonth: 5, closeDay: 18 },
      ageRule: { kind: 'age_at_entry', minYears: 17, maxYears: 24, entryMonth: 4, entryDay: 1, entryYearOffsetFromClose: 1 }
    },
    {
      id: 'mitsui-bussan-s1',
      title: 'Mitsui-Bussan Scholarship Program for Indonesia (S1 Jepang)',
      shortTitle: 'Mitsui-Bussan S1 Jepang',
      organizer: 'Mitsui & Co. Memorial Foundation & Kemendikdasmen',
      countryCode: 'JP',
      degreeLevel: 's1',
      category: 'undergrad_full',
      fundingType: 'fully_funded',
      languageTrack: 'ja',
      secondaryTrack: 'en',
      targetGrades: [12],
      requiresGapYear: false,
      requiresLoa: false,
      writtenExam: true,
      schoolNomination: false,
      nonAcceleratedOnly: false,
      noHomeschool: false,
      minGpa: 85,
      genderRule: 'any',
      durationMonths: 66,
      officialUrl: 'https://www.mitsuibussan-sc.or.jp',
      recommendedActions: ['reading', 'kana', 'vocab'],
      windowRule: { openMonth: 1, openDay: 15, closeMonth: 2, closeDay: 21 },
      ageRule: { kind: 'age_at_entry', minYears: 17, maxYears: 19, entryMonth: 4, entryDay: 1, entryYearOffsetFromClose: 0 }
    },
    {
      id: 'asean-nus-ntu-s1',
      title: 'ASEAN Undergraduate Scholarship (NUS, NTU, SMU Singapore)',
      shortTitle: 'ASEAN S1 NUS / NTU',
      organizer: 'National University of Singapore (NUS) & NTU Singapore',
      countryCode: 'SG',
      degreeLevel: 's1',
      category: 'undergrad_full',
      fundingType: 'fully_funded',
      languageTrack: 'en',
      targetGrades: [12],
      requiresGapYear: false,
      requiresLoa: false,
      writtenExam: false,
      schoolNomination: false,
      nonAcceleratedOnly: false,
      noHomeschool: false,
      minGpa: 88,
      genderRule: 'any',
      durationMonths: 48,
      officialUrl: 'https://www.nus.edu.sg/oam/scholarships/freshmen-sprs/asean-undergraduate-scholarship',
      recommendedActions: ['reading', 'writing', 'grammar'],
      windowRule: { openMonth: 11, openDay: 5, closeMonth: 2, closeDay: 26 },
      ageRule: { kind: 'age_at_entry', minYears: 17, maxYears: 23, entryMonth: 8, entryDay: 1, entryYearOffsetFromClose: 0 }
    },
    {
      id: 'turkiye-burslari-s1',
      title: 'Türkiye Bursları Undergraduate Scholarship (Pemerintah Turki)',
      shortTitle: 'Türkiye Bursları S1',
      organizer: 'Presidency for Turks Abroad and Related Communities (YTB)',
      countryCode: 'TR',
      degreeLevel: 's1',
      category: 'undergrad_full',
      fundingType: 'fully_funded',
      languageTrack: 'en',
      targetGrades: [12],
      requiresGapYear: false,
      requiresLoa: false,
      writtenExam: false,
      schoolNomination: false,
      nonAcceleratedOnly: false,
      noHomeschool: false,
      minGpa: 75,
      genderRule: 'any',
      durationMonths: 60,
      officialUrl: 'https://www.turkiyeburslari.gov.tr',
      recommendedActions: ['writing', 'chat', 'reading'],
      windowRule: { openMonth: 1, openDay: 10, closeMonth: 2, closeDay: 20 },
      ageRule: { kind: 'age_at_entry', minYears: 16, maxYears: 20, entryMonth: 9, entryDay: 1, entryYearOffsetFromClose: 0 }
    },
    {
      id: 'stipendium-hungaricum-s1',
      title: 'Stipendium Hungaricum Bachelor Scholarship (Hungaria)',
      shortTitle: 'Stipendium Hungaricum S1',
      organizer: 'Tempus Public Foundation & Pemerintah Hungaria',
      countryCode: 'HU',
      degreeLevel: 's1',
      category: 'undergrad_full',
      fundingType: 'fully_funded',
      languageTrack: 'en',
      targetGrades: [12],
      requiresGapYear: false,
      requiresLoa: false,
      writtenExam: true,
      schoolNomination: false,
      nonAcceleratedOnly: false,
      noHomeschool: false,
      minGpa: 80,
      genderRule: 'any',
      durationMonths: 42,
      officialUrl: 'https://stipendiumhungaricum.hu',
      recommendedActions: ['reading', 'grammar', 'writing'],
      windowRule: { openMonth: 11, openDay: 15, closeMonth: 1, closeDay: 15 },
      ageRule: { kind: 'age_at_entry', minYears: 18, maxYears: 24, entryMonth: 8, entryDay: 31, entryYearOffsetFromClose: 0 }
    },
    {
      id: 'gks-korea-s1',
      title: 'Global Korea Scholarship Undergraduate / GKS-U (Korea Selatan)',
      shortTitle: 'GKS-U S1 Korea Selatan',
      organizer: 'National Institute for International Education (NIIED Korea)',
      countryCode: 'KR',
      degreeLevel: 's1',
      category: 'undergrad_full',
      fundingType: 'fully_funded',
      languageTrack: 'en',
      targetGrades: [12],
      requiresGapYear: false,
      requiresLoa: false,
      writtenExam: false,
      schoolNomination: false,
      nonAcceleratedOnly: false,
      noHomeschool: false,
      minGpa: 80,
      genderRule: 'any',
      durationMonths: 60,
      officialUrl: 'https://www.studyinkorea.go.kr',
      recommendedActions: ['writing', 'chat', 'reading'],
      windowRule: { openMonth: 9, openDay: 10, closeMonth: 10, closeDay: 25 },
      ageRule: { kind: 'age_at_entry', minYears: 17, maxYears: 24, entryMonth: 3, entryDay: 1, entryYearOffsetFromClose: 1 }
    },
    {
      id: 'pearson-toronto-s1',
      title: 'Lester B. Pearson International Scholarship (Univ. of Toronto)',
      shortTitle: 'Pearson S1 Kanada',
      organizer: 'University of Toronto, Canada',
      countryCode: 'CA',
      degreeLevel: 's1',
      category: 'undergrad_full',
      fundingType: 'fully_funded',
      languageTrack: 'en',
      targetGrades: [12],
      requiresGapYear: false,
      requiresLoa: false,
      writtenExam: false,
      schoolNomination: true,
      nonAcceleratedOnly: false,
      noHomeschool: false,
      minGpa: 88,
      genderRule: 'any',
      durationMonths: 48,
      officialUrl: 'https://future.utoronto.ca/pearson/',
      recommendedActions: ['writing', 'reading', 'chat'],
      windowRule: { openMonth: 9, openDay: 15, closeMonth: 11, closeDay: 30 },
      ageRule: { kind: 'age_at_entry', minYears: 16, maxYears: 22, entryMonth: 9, entryDay: 1, entryYearOffsetFromClose: 1 }
    },
    {
      id: 'chinese-bridge-sma',
      title: 'Chinese Bridge (Hanyuqiao) High School Summer Camp & Competition',
      shortTitle: 'Chinese Bridge SMA Tiongkok',
      organizer: 'Center for Language Education and Cooperation (CLEC) & Kedubes RRT',
      countryCode: 'CN',
      category: 'summer_program',
      fundingType: 'fully_funded',
      languageTrack: 'zh',
      targetGrades: [10, 11],
      requiresGapYear: false,
      nonAcceleratedOnly: false,
      noHomeschool: false,
      minGpa: 80,
      genderRule: 'any',
      durationMonths: 0.5,
      officialUrl: 'https://bridge.chinese.cn',
      recommendedActions: ['zh_pinyin', 'vocab', 'chat'],
      windowRule: { openMonth: 3, openDay: 1, closeMonth: 5, closeDay: 15 },
      ageRule: { kind: 'age_at_entry', minYears: 14, maxYears: 19, entryMonth: 7, entryDay: 1, entryYearOffsetFromClose: 0 }
    },
    {
      id: 'cgs-csc-s1',
      title: 'Chinese Government Scholarship (CGS / CSC Type A — S1 Tiongkok)',
      shortTitle: 'Beasiswa Pemerintah Tiongkok CSC S1',
      organizer: 'China Scholarship Council (CSC) & Kedutaan Besar RRT',
      countryCode: 'CN',
      degreeLevel: 's1',
      category: 'undergrad_full',
      fundingType: 'fully_funded',
      languageTrack: 'zh',
      secondaryTrack: 'en',
      targetGrades: [12],
      requiresGapYear: false,
      requiresLoa: false,
      writtenExam: true,
      schoolNomination: false,
      nonAcceleratedOnly: false,
      noHomeschool: false,
      minGpa: 80,
      genderRule: 'any',
      durationMonths: 60,
      officialUrl: 'https://www.campuschina.org',
      recommendedActions: ['zh_pinyin', 'vocab', 'grammar'],
      windowRule: { openMonth: 11, openDay: 15, closeMonth: 2, closeDay: 15 },
      ageRule: { kind: 'age_at_entry', minYears: 17, maxYears: 24, entryMonth: 9, entryDay: 1, entryYearOffsetFromClose: 0 }
    },
    {
      id: 'moe-taiwan-s1',
      title: 'MOE Taiwan Undergraduate Scholarship & Huayu Enrichment (Taiwan)',
      shortTitle: 'MOE Taiwan S1',
      organizer: 'Ministry of Education Taiwan & TETO Jakarta',
      countryCode: 'TW',
      degreeLevel: 's1',
      category: 'undergrad_full',
      fundingType: 'fully_funded',
      languageTrack: 'zh',
      secondaryTrack: 'en',
      targetGrades: [12],
      requiresGapYear: false,
      requiresLoa: true,
      writtenExam: false,
      schoolNomination: false,
      nonAcceleratedOnly: false,
      noHomeschool: false,
      minGpa: 80,
      genderRule: 'any',
      durationMonths: 48,
      officialUrl: 'https://taiwanscholarship.moe.gov.tw',
      recommendedActions: ['zh_pinyin', 'zh_stroke', 'vocab'],
      windowRule: { openMonth: 2, openDay: 1, closeMonth: 3, closeDay: 31 },
      ageRule: { kind: 'age_at_entry', minYears: 18, maxYears: 24, entryMonth: 9, entryDay: 1, entryYearOffsetFromClose: 0 }
    },
    {
      id: 'cis-mandarin-s1',
      title: 'International Chinese Language Teachers Scholarship (CIS / Confucius S1)',
      shortTitle: 'Beasiswa Confucius CIS S1',
      organizer: 'Center for Language Education and Cooperation (CLEC Tiongkok)',
      countryCode: 'CN',
      degreeLevel: 's1',
      category: 'undergrad_full',
      fundingType: 'fully_funded',
      languageTrack: 'zh',
      targetGrades: [12],
      requiresGapYear: false,
      requiresLoa: false,
      writtenExam: false,
      schoolNomination: false,
      nonAcceleratedOnly: false,
      noHomeschool: false,
      minGpa: 80,
      genderRule: 'any',
      durationMonths: 48,
      officialUrl: 'https://cis.chinese.cn',
      recommendedActions: ['zh_pinyin', 'vocab', 'chat'],
      windowRule: { openMonth: 3, openDay: 1, closeMonth: 5, closeDay: 15 },
      ageRule: { kind: 'age_at_entry', minYears: 16, maxYears: 25, entryMonth: 9, entryDay: 1, entryYearOffsetFromClose: 0 }
    }
  ];

  function getI18n() {
    if (root && root.FiezelI18n) return root.FiezelI18n;
    if (typeof FiezelI18n !== 'undefined') return FiezelI18n;
    if (typeof module === 'object' && module.exports) {
      try { return require('../i18n/copy-id-feat-a.js'); } catch (_) { return null; }
    }
    return null;
  }

  function t(key, params) {
    var I = getI18n();
    if (I && typeof I.t === 'function') return I.t(key, params);
    return key;
  }

  function hasI18nKey(key) {
    var val = t(key);
    return val && val !== key;
  }

  function getBcp47() {
    var I = getI18n();
    if (I && typeof I.getBcp47 === 'function') return I.getBcp47();
    var loc = (I && typeof I.getLocale === 'function' && I.getLocale()) || 'id';
    return loc === 'th' ? 'th-TH' : loc === 'en' ? 'en-US' : 'id-ID';
  }

  function esc(str) {
    return String(str == null ? '' : str).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function getStorage(customStorage) {
    if (customStorage) return customStorage;
    try { return root && root.localStorage ? root.localStorage : null; } catch (_) { return null; }
  }

  function cfApiBase() {
    try {
      var cfg = root && root.FIEZEL_CF_CONFIG;
      if (!cfg || cfg.enabled !== true) return '';
      return String(cfg.base || '').trim().replace(/\/$/, '');
    } catch (_) {
      return '';
    }
  }

  function validatePublicUrl(rawUrl) {
    var s = String(rawUrl || '').trim();
    if (!s || s.length > 512) return null;
    if (!/^https?:\/\//i.test(s) && /^[a-z0-9.-]+\.[a-z]{2,}(\/|$)/i.test(s)) {
      s = 'https://' + s;
    }
    try {
      var u = new URL(s);
      if (u.protocol !== 'https:') return null;
      var h = u.hostname.toLowerCase();
      if (!h || h === 'localhost' || h.indexOf('.') === -1 || /^\d+\.\d+\.\d+\.\d+$/.test(h) || h.indexOf(':') !== -1) {
        return null;
      }
      if (/\.(local|internal|arpa|localhost)$/.test(h)) return null;
      u.hash = '';
      return {
        url: u.toString(),
        domain: h.replace(/^www\./, ''),
        pathname: u.pathname
      };
    } catch (_) {
      return null;
    }
  }

  function loadCustomStore(customStorage) {
    var st = getStorage(customStorage);
    if (!st) return { sources: [], items: [] };
    try {
      var parsed = JSON.parse(st.getItem(CUSTOM_KEY) || 'null');
      return {
        sources: parsed && Array.isArray(parsed.sources) ? parsed.sources : [],
        items: parsed && Array.isArray(parsed.items) ? parsed.items : []
      };
    } catch (_) {
      return { sources: [], items: [] };
    }
  }

  function saveCustomStore(nextStore, customStorage) {
    var st = getStorage(customStorage);
    if (!st) return;
    try {
      st.setItem(CUSTOM_KEY, JSON.stringify({
        sources: Array.isArray(nextStore.sources) ? nextStore.sources.slice(0, 30) : [],
        items: Array.isArray(nextStore.items) ? nextStore.items.slice(0, 40) : []
      }));
    } catch (_) {}
  }

  var TIPS_PLAYBOOK = [
    { id: 't1', priorityGrades: [10, 11], action: 'reading', track: 'en' },
    { id: 't2', priorityGrades: [10, 11, 12], action: 'writing', track: 'en' },
    { id: 't3', priorityGrades: [10, 11], action: 'chat', track: 'en' },
    { id: 't4', priorityGrades: [10, 11, 12], action: 'chat', track: 'en' },
    { id: 't5', priorityGrades: [11, 12], action: 'grammar', track: 'en' },
    { id: 't6', priorityGrades: [10, 11, 12], action: 'kana', track: 'ja' },
    { id: 't7', priorityGrades: [11, 12], action: 'reading', track: 'en' },
    { id: 't8', priorityGrades: [11, 12], action: 'grammar', track: 'en' },
    { id: 't9', priorityGrades: [10, 11, 12], action: 'zh_pinyin', track: 'zh' }
  ];

  function isS1Program(item) {
    return !!(item && (item.degreeLevel === 's1' || item.category === 'undergrad_full'));
  }

  function normalizeTrackCode(code) {
    return code === 'ja' ? 'ja' : (code === 'zh' ? 'zh' : 'en');
  }

  function defaultProfile() {
    return {
      grade: 10,
      birthYear: null,
      birthMonth: null,
      birthDay: null,
      gpa: null,
      trackRecord: 'none',
      schoolType: 'regular',
      gender: 'any',
      noGapOnly: false,
      targetScholarshipId: '',
      onboardingSynced: false,
      onboardingGoal: '',
      onboardingCourse: ''
    };
  }

  function sanitizeProfile(raw) {
    var base = defaultProfile();
    if (!raw || typeof raw !== 'object') return base;
    var g = Number(raw.grade);
    base.grade = (g === 11 || g === 12) ? g : 10;
    var by = Number(raw.birthYear);
    base.birthYear = (isFinite(by) && by >= 2003 && by <= 2015) ? Math.floor(by) : null;
    var bm = Number(raw.birthMonth);
    base.birthMonth = (isFinite(bm) && bm >= 1 && bm <= 12) ? Math.floor(bm) : null;
    var bd = Number(raw.birthDay);
    base.birthDay = (isFinite(bd) && bd >= 1 && bd <= 31) ? Math.floor(bd) : null;
    var gpaVal = raw.gpa != null && raw.gpa !== '' ? Number(raw.gpa) : NaN;
    base.gpa = (isFinite(gpaVal) && gpaVal >= 50 && gpaVal <= 100) ? Math.round(gpaVal * 10) / 10 : null;
    base.trackRecord = ['none', 'club', 'osis_city', 'national'].indexOf(raw.trackRecord) !== -1 ? raw.trackRecord : 'none';
    base.schoolType = ['regular', 'accelerated', 'homeschool'].indexOf(raw.schoolType) !== -1 ? raw.schoolType : 'regular';
    base.gender = (raw.gender === 'female' || raw.gender === 'male') ? raw.gender : 'any';
    base.noGapOnly = raw.noGapOnly === true;
    var tId = typeof raw.targetScholarshipId === 'string' ? raw.targetScholarshipId.trim() : '';
    base.targetScholarshipId = /^[a-z0-9-]{2,64}$/i.test(tId) ? tId : '';
    base.onboardingSynced = raw.onboardingSynced === true;
    base.onboardingGoal = typeof raw.onboardingGoal === 'string' ? raw.onboardingGoal : '';
    base.onboardingCourse = (raw.onboardingCourse === 'ja' || raw.onboardingCourse === 'en' || raw.onboardingCourse === 'zh') ? raw.onboardingCourse : '';
    return base;
  }

  function readOnboardingRecord(customStorage) {
    var st = getStorage(customStorage);
    if (!st || typeof st.getItem !== 'function') return null;
    try {
      var rec = JSON.parse(st.getItem(ONBOARDING_KEY) || 'null');
      return rec && typeof rec === 'object' ? rec : null;
    } catch (_) {
      return null;
    }
  }

  function loadProfile(customStorage) {
    var st = getStorage(customStorage);
    if (!st) return defaultProfile();
    var ob = readOnboardingRecord(st);
    var obGoal = ob && typeof ob.goal === 'string' ? ob.goal : '';
    var obCourse = ob && (ob.course === 'ja' || ob.course === 'en' || ob.course === 'zh') ? ob.course : '';
    var obSch = ob && ob.scholarshipProfile && typeof ob.scholarshipProfile === 'object' ? ob.scholarshipProfile : null;
    try {
      var rawStr = st.getItem(PROFILE_KEY);
      if (rawStr) {
        var parsed = JSON.parse(rawStr);
        var prof = sanitizeProfile(parsed);
        if (obGoal) prof.onboardingGoal = obGoal;
        if (obCourse) prof.onboardingCourse = obCourse;
        if (obSch || obGoal === 'scholarship') prof.onboardingSynced = true;
        return prof;
      }
    } catch (_) {}

    if (obSch || obGoal === 'scholarship' || obCourse) {
      return sanitizeProfile({
        grade: obSch && obSch.grade ? obSch.grade : 10,
        birthYear: obSch ? obSch.birthYear : null,
        birthMonth: obSch ? obSch.birthMonth : null,
        gender: 'any',
        noGapOnly: false,
        onboardingSynced: !!(obSch || obGoal === 'scholarship'),
        onboardingGoal: obGoal,
        onboardingCourse: obCourse
      });
    }
    return defaultProfile();
  }

  function saveProfile(patch, customStorage) {
    var st = getStorage(customStorage);
    var cur = loadProfile(customStorage);
    var next = sanitizeProfile(Object.assign({}, cur, patch || {}));
    if (st) {
      try { st.setItem(PROFILE_KEY, JSON.stringify(next)); } catch (_) {}
    }
    return next;
  }

  function setTargetScholarship(programId, customStorage) {
    var clean = typeof programId === 'string' ? programId.trim() : '';
    return saveProfile({ targetScholarshipId: clean }, customStorage);
  }

  function syncFromOnboarding(payload, customStorage) {
    var data = payload || {};
    var sch = data.scholarshipProfile && typeof data.scholarshipProfile === 'object' ? data.scholarshipProfile : null;
    var cur = loadProfile(customStorage);
    var patch = {
      onboardingSynced: data.goal === 'scholarship' || !!sch || cur.onboardingSynced,
      onboardingGoal: typeof data.goal === 'string' && data.goal ? data.goal : cur.onboardingGoal,
      onboardingCourse: (data.course === 'ja' || data.course === 'en' || data.course === 'zh') ? data.course : cur.onboardingCourse
    };
    if (sch) {
      if (sch.grade === 10 || sch.grade === 11 || sch.grade === 12) patch.grade = sch.grade;
      if (sch.birthYear != null) patch.birthYear = sch.birthYear;
      if (sch.birthMonth != null) patch.birthMonth = sch.birthMonth;
    }
    return saveProfile(patch, customStorage);
  }

  function utcDateMs(year, month1, day, endOfDay) {
    return endOfDay
      ? Date.UTC(year, month1 - 1, day, 23, 59, 59, 999)
      : Date.UTC(year, month1 - 1, day, 0, 0, 0, 0);
  }

  function toIsoDate(ms) {
    return new Date(ms).toISOString().slice(0, 10);
  }

  function buildWindowFromTimestamps(openMs, closeMs, nowMs) {
    var DAY = 86400000;
    var status = 'upcoming';
    var daysUntilOpen = Math.max(0, Math.ceil((openMs - nowMs) / DAY));
    var daysUntilClose = Math.max(0, Math.ceil((closeMs - nowMs) / DAY));
    if (nowMs >= openMs && nowMs <= closeMs) {
      status = daysUntilClose <= 14 ? 'closing_soon' : 'open';
      daysUntilOpen = 0;
    } else if (nowMs < openMs) {
      status = daysUntilOpen <= 35 ? 'opening_soon' : 'upcoming';
    } else {
      status = 'closed';
    }
    var closeYear = new Date(closeMs).getUTCFullYear();
    return {
      status: status,
      cycleId: new Date(openMs).getUTCFullYear() + '-' + closeYear,
      openDate: toIsoDate(openMs),
      closeDate: toIsoDate(closeMs),
      daysUntilOpen: daysUntilOpen,
      daysUntilClose: daysUntilClose,
      closeYear: closeYear
    };
  }

  function resolveWindow(windowRule, nowMs, existingWindow) {
    var now = Number.isFinite(nowMs) ? nowMs : Date.now();
    if (existingWindow && existingWindow.openDate && existingWindow.closeDate) {
      var oMs = Date.parse(existingWindow.openDate + 'T00:00:00.000Z');
      var cMs = Date.parse(existingWindow.closeDate + 'T23:59:59.999Z');
      if (isFinite(oMs) && isFinite(cMs) && cMs >= now - 7 * 86400000) {
        return buildWindowFromTimestamps(oMs, cMs, now);
      }
    }
    if (!windowRule) {
      return buildWindowFromTimestamps(now, now + 45 * 86400000, now);
    }
    var y = new Date(now).getUTCFullYear();
    var crosses = windowRule.closeMonth < windowRule.openMonth ||
      (windowRule.closeMonth === windowRule.openMonth && windowRule.closeDay < windowRule.openDay);
    var candidates = [y - 1, y, y + 1].map(function (sy) {
      var ey = crosses ? sy + 1 : sy;
      return {
        openMs: utcDateMs(sy, windowRule.openMonth, windowRule.openDay, false),
        closeMs: utcDateMs(ey, windowRule.closeMonth, windowRule.closeDay, true)
      };
    });
    for (var i = 0; i < candidates.length; i++) {
      if (now >= candidates[i].openMs && now <= candidates[i].closeMs) {
        return buildWindowFromTimestamps(candidates[i].openMs, candidates[i].closeMs, now);
      }
    }
    var upcoming = candidates.filter(function (c) { return c.openMs > now; })
      .sort(function (a, b) { return a.openMs - b.openMs; })[0];
    if (upcoming) return buildWindowFromTimestamps(upcoming.openMs, upcoming.closeMs, now);
    return buildWindowFromTimestamps(candidates[2].openMs, candidates[2].closeMs, now);
  }

  function resolveBirthBounds(ageRule, closeYear, existingBounds) {
    if (existingBounds && existingBounds.minBirthDate && existingBounds.maxBirthDate) {
      return existingBounds;
    }
    if (!ageRule) return null;
    var pad2 = function (n) { return String(n).padStart(2, '0'); };
    if (ageRule.kind === 'j1_birth_window') {
      var shift = closeYear - Number(ageRule.baseCloseYear || 2026);
      var shiftIso = function (iso, dy) {
        var p = String(iso).split('-').map(Number);
        return (p[0] + dy) + '-' + pad2(p[1]) + '-' + pad2(p[2]);
      };
      return {
        minBirthDate: shiftIso(ageRule.baseMinBirthIso, shift),
        maxBirthDate: shiftIso(ageRule.baseMaxBirthIso, shift)
      };
    }
    var entryYear = closeYear + Number(ageRule.entryYearOffsetFromClose || 0);
    var mm = pad2(ageRule.entryMonth || 7);
    var dd = pad2(ageRule.entryDay || 1);
    return {
      minBirthDate: (entryYear - Number(ageRule.maxYears || 19)) + '-' + mm + '-' + dd,
      maxBirthDate: (entryYear - Number(ageRule.minYears || 15)) + '-' + mm + '-' + dd
    };
  }

  function hydrateFeed(rawFeed, nowMs, customStorage) {
    var now = Number.isFinite(nowMs) ? nowMs : Date.now();
    var rawItems = (rawFeed && Array.isArray(rawFeed.items) && rawFeed.items.length)
      ? rawFeed.items
      : FALLBACK_PROGRAMS;
    var customStore = loadCustomStore(customStorage);
    var rank = { closing_soon: 0, open: 1, opening_soon: 2, upcoming: 3, closed: 4 };

    var seenUrls = {};
    var seenIds = {};
    var combinedRaw = [];

    rawItems.concat(customStore.items || []).forEach(function (it) {
      if (!it || !it.id || !it.officialUrl) return;
      var uKey = String(it.officialUrl).replace(/\/$/, '').toLowerCase();
      if (seenIds[it.id] || seenUrls[uKey]) return;
      seenIds[it.id] = true;
      seenUrls[uKey] = true;
      combinedRaw.push(it);
    });

    var items = combinedRaw.map(function (item) {
      var overrideWin = item.verifiedWindow || item.window || null;
      var win = resolveWindow(item.windowRule, now, overrideWin);
      var bounds = resolveBirthBounds(item.ageRule, win.closeYear, item.birthBounds);
      return Object.assign({}, item, {
        window: win,
        birthBounds: bounds,
        verification: item.verification || { status: item.isDiscovered ? 'live_discovered' : 'catalog_schedule', lastCheckedAt: null }
      });
    }).sort(function (a, b) {
      var ra = rank[a.window.status] != null ? rank[a.window.status] : 9;
      var rb = rank[b.window.status] != null ? rank[b.window.status] : 9;
      if (ra !== rb) return ra - rb;
      if (a.window.status === 'open' || a.window.status === 'closing_soon') {
        return a.window.daysUntilClose - b.window.daysUntilClose;
      }
      return a.window.daysUntilOpen - b.window.daysUntilOpen;
    });

    var baseSources = (rawFeed && Array.isArray(rawFeed.sources) && rawFeed.sources.length)
      ? rawFeed.sources
      : DEFAULT_SOURCES;
    var defaultByDomain = {};
    DEFAULT_SOURCES.forEach(function (ds) {
      defaultByDomain[String(ds.domain || '').toLowerCase()] = ds;
    });
    var seenSrc = {};
    var mergedSources = [];
    DEFAULT_SOURCES.concat(baseSources).concat(customStore.sources || []).forEach(function (s) {
      if (!s || !s.url) return;
      var domKey = String(s.domain || '').replace(/^www\./, '').toLowerCase();
      var k = domKey || String(s.url).replace(/\/$/, '').toLowerCase();
      if (seenSrc[k]) return;
      seenSrc[k] = true;
      var defMeta = defaultByDomain[domKey] || null;
      mergedSources.push(Object.assign({}, defMeta || {}, s, defMeta ? {
        id: defMeta.id,
        label: defMeta.label,
        matchDomains: defMeta.matchDomains,
        defaultCountry: defMeta.defaultCountry
      } : {}));
    });

    return {
      schema: SCHEMA,
      source: (rawFeed && rawFeed.source) || 'offline_seed',
      lastSyncedAt: (rawFeed && rawFeed.lastSyncedAt) || null,
      sources: mergedSources,
      items: items
    };
  }

  function evaluateEligibility(item, rawProfile) {
    var profile = sanitizeProfile(rawProfile);
    if (item.genderRule === 'female' && profile.gender === 'male') {
      return { code: 'gender_female_only', tone: 'muted', eligible: false };
    }
    if ((item.nonAcceleratedOnly && profile.schoolType === 'accelerated') ||
        (item.noHomeschool && profile.schoolType === 'homeschool')) {
      return { code: 'school_ineligible', tone: 'muted', eligible: false };
    }
    var grades = Array.isArray(item.targetGrades) ? item.targetGrades : [10, 11];
    if (grades.indexOf(profile.grade) === -1) {
      if (isS1Program(item) && (profile.grade === 10 || profile.grade === 11)) {
        return { code: 'prep_s1', tone: 'info', eligible: true, grade: profile.grade };
      }
      if (profile.grade === 10 && grades.indexOf(11) !== -1) {
        return { code: 'prep_grade_11', tone: 'info', eligible: true };
      }
      if (profile.grade === 12 && !isS1Program(item)) {
        return { code: 'sma_only', tone: 'muted', eligible: false };
      }
      return { code: 'grade_mismatch', tone: 'muted', eligible: false };
    }

    var minGpaReq = Number(item.minGpa) || 80;
    if (profile.gpa != null && profile.gpa < minGpaReq) {
      return { code: 'gpa_below', tone: 'muted', eligible: false, gpa: profile.gpa, minGpa: minGpaReq };
    }

    var bounds = item.birthBounds;
    if (!bounds || !bounds.minBirthDate || !bounds.maxBirthDate) {
      return { code: 'eligible_now', tone: 'ok', eligible: true };
    }
    if (!profile.birthYear || !profile.birthMonth) {
      return {
        code: 'set_dob',
        tone: 'neutral',
        eligible: true,
        minBirthDate: bounds.minBirthDate,
        maxBirthDate: bounds.maxBirthDate
      };
    }

    var minP = bounds.minBirthDate.split('-').map(Number);
    var maxP = bounds.maxBirthDate.split('-').map(Number);
    if (profile.birthDay) {
      var ymd = profile.birthYear * 10000 + profile.birthMonth * 100 + profile.birthDay;
      var minYmd = minP[0] * 10000 + minP[1] * 100 + minP[2];
      var maxYmd = maxP[0] * 10000 + maxP[1] * 100 + maxP[2];
      if (ymd < minYmd) {
        return { code: 'age_exceeded', tone: 'muted', eligible: false, minBirthDate: bounds.minBirthDate, maxBirthDate: bounds.maxBirthDate };
      }
      if (ymd > maxYmd) {
        return { code: 'too_young', tone: 'info', eligible: false, minBirthDate: bounds.minBirthDate, maxBirthDate: bounds.maxBirthDate };
      }
      return { code: 'eligible_now', tone: 'ok', eligible: true, minBirthDate: bounds.minBirthDate, maxBirthDate: bounds.maxBirthDate };
    }

    var ym = profile.birthYear * 100 + profile.birthMonth;
    var minYm = minP[0] * 100 + minP[1];
    var maxYm = maxP[0] * 100 + maxP[1];

    if (ym < minYm) {
      return { code: 'age_exceeded', tone: 'muted', eligible: false, minBirthDate: bounds.minBirthDate, maxBirthDate: bounds.maxBirthDate };
    }
    if (ym > maxYm) {
      return { code: 'too_young', tone: 'info', eligible: false, minBirthDate: bounds.minBirthDate, maxBirthDate: bounds.maxBirthDate };
    }
    if ((ym === minYm && minP[2] > 1) || (ym === maxYm && maxP[2] < 28)) {
      return { code: 'verify_day', tone: 'warn', eligible: true, minBirthDate: bounds.minBirthDate, maxBirthDate: bounds.maxBirthDate };
    }
    return { code: 'eligible_now', tone: 'ok', eligible: true, minBirthDate: bounds.minBirthDate, maxBirthDate: bounds.maxBirthDate };
  }

  /**
   * Pengukuran Kelayakan Siswa secara Sistematis & Terukur dalam 6 Parameter Objektif:
   *   1. Jenjang Kelas Aktif (20 poin)
   *   2. Batas Tanggal Lahir Presisi YYYY-MM-DD (25 poin)
   *   3. Rata-rata Nilai Rapor terhadap Ambang Minimum (20 poin)
   *   4. Rekam Prestasi/Organisasi & Jalur Sekolah Reguler/Akselerasi (15 poin)
   *   5. Kesesuaian Status Cuti Sekolah & Kategori Peserta (10 poin)
   *   6. Bukti Kesiapan Bahasa FIEZEL Braincore — scorePrediction: false (10 poin)
   */
  function evaluateDetailedEligibility(item, rawProfile, readinessCtx) {
    var profile = sanitizeProfile(rawProfile);
    var elig = evaluateEligibility(item, profile);
    var bridge = (readinessCtx && readinessCtx.precomputedBridge) || buildReadinessBridge(item, readinessCtx || {});
    var pillars = [];
    var hardEligible = true;

    // 1. Jenjang Pendidikan (20 poin)
    var s1Mode = isS1Program(item);
    var grades = Array.isArray(item.targetGrades) ? item.targetGrades : [10, 11];
    var gradeStatus = 'pass';
    var gradePts = 20;
    if (grades.indexOf(profile.grade) === -1) {
      if (s1Mode && (profile.grade === 10 || profile.grade === 11)) {
        gradeStatus = 'warn';
        gradePts = 14;
      } else if (profile.grade === 10 && grades.indexOf(11) !== -1) {
        gradeStatus = 'warn';
        gradePts = 12;
      } else {
        gradeStatus = 'fail';
        gradePts = 0;
        hardEligible = false;
      }
    }
    pillars.push({
      id: 'grade',
      label: t('beasiswa.audit.p-grade'),
      status: gradeStatus,
      points: gradePts,
      maxPoints: 20,
      valueText: profile.grade === 12 ? t('beasiswa.audit.p-grade-val-12') : t('beasiswa.audit.p-grade-val', { grade: profile.grade }),
      ruleText: s1Mode ? t('beasiswa.audit.p-grade-rule-s1') : t('beasiswa.audit.p-grade-rule', { targets: grades.join(' & ') })
    });

    // 2. Batas Tanggal Lahir Presisi (25 poin)
    var bounds = item.birthBounds;
    var ageStatus = 'pass';
    var agePts = 25;
    var ageValText = '';
    var ageRuleText = bounds && bounds.minBirthDate && bounds.maxBirthDate
      ? t('beasiswa.audit.p-age-rule', { min: formatShortDate(bounds.minBirthDate), max: formatShortDate(bounds.maxBirthDate) })
      : t('beasiswa.audit.p-age-flex');

    if (!bounds || !bounds.minBirthDate || !bounds.maxBirthDate) {
      ageValText = profile.birthYear ? String(profile.birthYear) : t('beasiswa.audit.p-grade-val', { grade: profile.grade });
    } else if (!profile.birthYear || !profile.birthMonth) {
      ageStatus = 'pending';
      agePts = 12;
      ageValText = t('beasiswa.audit.p-age-unset');
    } else {
      var pad = function (n) { return String(n).padStart(2, '0'); };
      ageValText = profile.birthDay
        ? formatShortDate(profile.birthYear + '-' + pad(profile.birthMonth) + '-' + pad(profile.birthDay))
        : monthLabel(profile.birthMonth) + ' ' + profile.birthYear;
      if (elig.code === 'age_exceeded' || elig.code === 'too_young') {
        if (s1Mode && elig.code === 'too_young' && (profile.grade === 10 || profile.grade === 11)) {
          ageStatus = 'warn';
          agePts = 18;
        } else {
          ageStatus = 'fail';
          agePts = 0;
          hardEligible = false;
        }
      } else if (elig.code === 'verify_day') {
        ageStatus = 'warn';
        agePts = 17;
      }
    }
    pillars.push({
      id: 'age',
      label: t('beasiswa.audit.p-age'),
      status: ageStatus,
      points: agePts,
      maxPoints: 25,
      valueText: ageValText,
      ruleText: ageRuleText
    });

    // 3. Rata-rata Rapor (20 poin)
    var minGpa = Number(item.minGpa) || 80;
    var gpaStatus = 'pending';
    var gpaPts = 10;
    var gpaValText = t('beasiswa.audit.p-gpa-unset');
    if (profile.gpa != null) {
      var diff = Math.round((profile.gpa - minGpa) * 10) / 10;
      var diffLabel = (diff >= 0 ? '+' : '') + diff;
      gpaValText = t('beasiswa.audit.p-gpa-val', { gpa: profile.gpa, diff: diffLabel });
      if (profile.gpa < minGpa) {
        gpaStatus = 'fail';
        gpaPts = 0;
        hardEligible = false;
      } else if (profile.gpa >= minGpa + 3) {
        gpaStatus = 'pass';
        gpaPts = 20;
      } else {
        gpaStatus = 'pass';
        gpaPts = 17;
      }
    }
    pillars.push({
      id: 'gpa',
      label: t('beasiswa.audit.p-gpa'),
      status: gpaStatus,
      points: gpaPts,
      maxPoints: 20,
      valueText: gpaValText,
      ruleText: t('beasiswa.audit.p-gpa-rule', { min: minGpa })
    });

    // 4. Rekam Prestasi / Organisasi & Jalur Sekolah (15 poin)
    var trackStatus = 'pass';
    var trackPts = 15;
    var trackMapLabel = {
      none: 'beasiswa.prof.track-none',
      club: 'beasiswa.prof.track-club',
      osis_city: 'beasiswa.prof.track-osis',
      national: 'beasiswa.prof.track-national'
    };
    var trackValText = t(trackMapLabel[profile.trackRecord] || 'beasiswa.prof.track-none');
    var trackRuleText = t('beasiswa.audit.p-track-rule-gen');
    var schoolBlocked = (item.nonAcceleratedOnly && profile.schoolType === 'accelerated') ||
                        (item.noHomeschool && profile.schoolType === 'homeschool');
    if (schoolBlocked) {
      trackStatus = 'fail';
      trackPts = 0;
      hardEligible = false;
      trackValText = t(profile.schoolType === 'accelerated' ? 'beasiswa.prof.school-accel' : 'beasiswa.prof.school-home');
      trackRuleText = t('beasiswa.audit.p-track-fail-school');
    } else if (item.requiresLoa) {
      trackRuleText = t('beasiswa.audit.p-track-rule-loa');
      if (profile.trackRecord === 'none') {
        trackStatus = 'warn';
        trackPts = 8;
      }
    } else if (item.schoolNomination) {
      trackRuleText = t('beasiswa.audit.p-track-rule-nom');
      if (profile.trackRecord === 'none' || profile.trackRecord === 'club') {
        trackStatus = 'warn';
        trackPts = profile.trackRecord === 'club' ? 10 : 6;
      }
    } else if (item.writtenExam) {
      trackRuleText = t('beasiswa.audit.p-track-rule-exam');
      if (profile.trackRecord === 'none') {
        trackStatus = 'warn';
        trackPts = 9;
      }
    } else if (item.id === 'bim-persiapan') {
      trackRuleText = t('beasiswa.audit.p-track-rule-bim');
      if (profile.trackRecord !== 'national') {
        trackStatus = 'warn';
        trackPts = profile.trackRecord === 'osis_city' ? 8 : 4;
      }
    } else if (item.id === 'kl-yes-flex') {
      trackRuleText = t('beasiswa.audit.p-track-rule-yes');
      if (profile.trackRecord !== 'osis_city' && profile.trackRecord !== 'national') {
        trackStatus = 'warn';
        trackPts = profile.trackRecord === 'club' ? 8 : 4;
      }
    } else if (profile.trackRecord === 'none') {
      trackStatus = 'warn';
      trackPts = 7;
    }
    pillars.push({
      id: 'track',
      label: t('beasiswa.audit.p-track'),
      status: trackStatus,
      points: trackPts,
      maxPoints: 15,
      valueText: trackValText,
      ruleText: trackRuleText
    });

    // 5. Status Studi / Cuti Sekolah & Kategori Gender (10 poin)
    var gapStatus = 'pass';
    var gapPts = 10;
    var gapValText = s1Mode
      ? t('beasiswa.audit.p-gap-s1-degree')
      : (item.requiresGapYear ? t('beasiswa.audit.p-gap-ok-gap') : t('beasiswa.audit.p-gap-ok-nogap'));
    var gapRuleText = s1Mode
      ? t('beasiswa.meta.s1-post-grad')
      : (item.requiresGapYear ? t('beasiswa.meta.requires-gap') : t('beasiswa.meta.no-gap'));
    if (item.genderRule === 'female' && profile.gender === 'male') {
      gapStatus = 'fail';
      gapPts = 0;
      hardEligible = false;
      gapValText = t('beasiswa.prof.gender-male');
      gapRuleText = t('beasiswa.elig.gender-female-only');
    } else if (!s1Mode && profile.noGapOnly && item.requiresGapYear) {
      gapStatus = 'warn';
      gapPts = 3;
      gapValText = t('beasiswa.audit.p-gap-conflict');
    }
    pillars.push({
      id: 'gap',
      label: t('beasiswa.audit.p-gap'),
      status: gapStatus,
      points: gapPts,
      maxPoints: 10,
      valueText: gapValText,
      ruleText: gapRuleText
    });

    // 6. Bukti Kesiapan Bahasa FIEZEL Braincore (10 poin — scorePrediction: false)
    var langStatus = 'pending';
    var langPts = 3;
    var langValText = '';
    var langRuleText = '';
    if (item.languageTrack === 'ja') {
      var kCnt = Number(bridge.kanaCount || 0);
      var vCnt = Number(bridge.vocabCount || 0);
      var jaTarget = s1Mode ? 60 : 46;
      langValText = t('beasiswa.audit.p-lang-ja-val', { kana: kCnt, vocab: vCnt });
      langRuleText = t(s1Mode ? 'beasiswa.audit.p-lang-rule-ja-s1' : 'beasiswa.audit.p-lang-rule-ja');
      if (kCnt >= jaTarget) {
        langStatus = 'pass';
        langPts = 10;
      } else if (kCnt > 0 || vCnt > 0) {
        langStatus = 'warn';
        langPts = 6;
      }
    } else if (item.languageTrack === 'zh') {
      var zhVocab = Number(bridge.vocabCount || 0);
      var zhUnits = Number(bridge.grammarCount || 0) + Number(bridge.bktSkillsCount || 0) + Number(bridge.readingCount || 0);
      var zhTarget = s1Mode ? 15 : 8;
      langValText = t('beasiswa.audit.p-lang-zh-val', { vocab: zhVocab, units: zhUnits });
      langRuleText = t(s1Mode ? 'beasiswa.audit.p-lang-rule-zh-s1' : 'beasiswa.audit.p-lang-rule-zh');
      if (zhVocab + zhUnits >= zhTarget) {
        langStatus = 'pass';
        langPts = 10;
      } else if (zhVocab + zhUnits > 0) {
        langStatus = 'warn';
        langPts = 6;
      }
    } else {
      var mCnt = Number(bridge.metCount || 0);
      var tCnt = Number(bridge.totalCount || 4);
      var measCnt = Number(bridge.measuredCount || 0);
      var enTarget = s1Mode ? Math.min(4, tCnt) : 3;
      langValText = t('beasiswa.audit.p-lang-en-val', { met: mCnt, total: tCnt });
      langRuleText = t(s1Mode ? 'beasiswa.audit.p-lang-rule-en-s1' : 'beasiswa.audit.p-lang-rule-en');
      if (mCnt >= enTarget) {
        langStatus = 'pass';
        langPts = 10;
      } else if (measCnt > 0) {
        langStatus = 'warn';
        langPts = 6;
      }
    }
    pillars.push({
      id: 'language',
      label: t('beasiswa.audit.p-lang'),
      status: langStatus,
      points: langPts,
      maxPoints: 10,
      valueText: langValText,
      ruleText: langRuleText
    });

    var rawScore = 0;
    var metPillars = 0;
    for (var p = 0; p < pillars.length; p++) {
      rawScore += pillars[p].points;
      if (pillars[p].status === 'pass') metPillars += 1;
    }

    return {
      score: Math.min(100, Math.max(0, Math.round(rawScore))),
      maxScore: 100,
      metCount: metPillars,
      totalPillars: pillars.length,
      hardEligible: hardEligible && elig.eligible !== false,
      scorePrediction: false,
      elig: elig,
      bridge: bridge,
      pillars: pillars
    };
  }

  function readCrossLangCourseState(lang, customStorage) {
    var code = normalizeTrackCode(lang);
    try {
      var activeLang = (root && typeof root.activeTargetLang === 'function') ? root.activeTargetLang() : '';
      var liveSt = (root && typeof root.__getFiezelState === 'function')
        ? root.__getFiezelState()
        : (root && root.__fiezelAudit && typeof root.__fiezelAudit.liveState === 'function' ? root.__fiezelAudit.liveState() : null);
      if (liveSt && activeLang === code) return liveSt;
    } catch (_) {}

    var st = getStorage(customStorage);
    if (!st || typeof st.getItem !== 'function') return {};
    var baseKey = 'fiezel-v4-state';
    try {
      var lastAcc = st.getItem('fz_last_account') || st.getItem('fiezel-v4-state-owner') || '';
      if (lastAcc) {
        var parsedAcc = null;
        try { parsedAcc = JSON.parse(lastAcc); } catch (_) {}
        var uuid = String((parsedAcc && (parsedAcc.uuid || parsedAcc.id || parsedAcc.accountUuid)) || lastAcc).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 128);
        if (uuid && st.getItem('fiezel-v4-state:' + uuid) !== null) {
          baseKey = 'fiezel-v4-state:' + uuid;
        }
      }
    } catch (_) {}

    var targetKey = baseKey;
    if (code !== 'en') {
      if (root && root.FiezelTargetLanguage && typeof root.FiezelTargetLanguage.key === 'function') {
        targetKey = root.FiezelTargetLanguage.key(baseKey, code);
      } else {
        targetKey = baseKey + '@' + code;
      }
    }
    try {
      var parsed = JSON.parse(st.getItem(targetKey) || 'null');
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch (_) {
      return {};
    }
  }

  function readLangBktSkillCount(lang, customStorage) {
    var st = getStorage(customStorage);
    if (!st || typeof st.getItem !== 'function') return 0;
    var code = normalizeTrackCode(lang);
    var bktKey = code === 'en' ? 'fiezel-bkt-v1' : ('fiezel-bkt-v1@' + code);
    try {
      if (root && root.FiezelTargetLanguage && typeof root.FiezelTargetLanguage.key === 'function' && code !== 'en') {
        bktKey = root.FiezelTargetLanguage.key('fiezel-bkt-v1', code);
      }
      var raw = JSON.parse(st.getItem(bktKey) || 'null');
      if (!raw || typeof raw !== 'object') return 0;
      var skillsObj = raw.skills && typeof raw.skills === 'object' ? raw.skills : raw;
      return Object.keys(skillsObj).filter(function (k) {
        var row = skillsObj[k];
        return row && typeof row === 'object' && (Number(row.attempts || row.n || 0) > 0 || Number(row.pL || 0) > 0.35);
      }).length;
    } catch (_) {
      return 0;
    }
  }

  function buildReadinessBridge(item, ctx) {
    var options = ctx || {};
    var now = Number.isFinite(options.now) ? options.now : Date.now();
    var track = normalizeTrackCode(item && item.languageTrack);

    if (track === 'ja') {
      var jaSt = options.jaState || options.state || readCrossLangCourseState('ja', options.storage);
      var kanaBucket = (jaSt && jaSt.kana) || {};
      var kanaCount = Object.keys(kanaBucket).filter(function (k) {
        var row = kanaBucket[k];
        return row && (Number(row.correct || 0) > 0 || row.mastered);
      }).length;
      var vocabBucket = (jaSt && jaSt.vocab) || {};
      var vocabCount = Object.keys(vocabBucket).length;
      return {
        track: 'ja',
        scorePrediction: false,
        kanaCount: kanaCount,
        vocabCount: vocabCount,
        title: t('beasiswa.bridge.title-ja'),
        summary: t('beasiswa.bridge.basis-ja', { kana: kanaCount, vocab: vocabCount }),
        actions: (item && item.recommendedActions) || ['kana', 'vocab', 'chat']
      };
    }

    if (track === 'zh') {
      var zhSt = options.zhState || options.state || readCrossLangCourseState('zh', options.storage);
      var zhVocabBucket = (zhSt && zhSt.vocab) || {};
      var zhGrammarBucket = (zhSt && zhSt.grammar) || {};
      var zhReadingBucket = (zhSt && zhSt.reading) || {};
      var zhVocabCnt = Object.keys(zhVocabBucket).length;
      var zhGrammarCnt = Object.keys(zhGrammarBucket).length;
      var zhReadingCnt = Object.keys(zhReadingBucket).length;
      var zhBktCnt = options.zhBktSkillsCount != null
        ? Number(options.zhBktSkillsCount) || 0
        : readLangBktSkillCount('zh', options.storage);
      var practicedTotal = zhVocabCnt + zhGrammarCnt + zhReadingCnt + zhBktCnt;
      return {
        track: 'zh',
        scorePrediction: false,
        vocabCount: zhVocabCnt,
        grammarCount: zhGrammarCnt,
        readingCount: zhReadingCnt,
        bktSkillsCount: zhBktCnt,
        practicedUnits: practicedTotal,
        title: t('beasiswa.bridge.title-zh'),
        summary: practicedTotal > 0
          ? t('beasiswa.bridge.basis-zh', { vocab: zhVocabCnt, grammar: zhGrammarCnt + zhBktCnt + zhReadingCnt })
          : t('beasiswa.bridge.thin-zh'),
        actions: (item && item.recommendedActions) || ['zh_pinyin', 'vocab', 'chat']
      };
    }

    var academic = (options && options.academicModule) || (root && root.FiezelAcademicReadiness) || null;
    if (academic && typeof academic.buildFoundationMap === 'function') {
      var snapshot = options.snapshot || {};
      var activeLang = '';
      try { activeLang = (root && typeof root.activeTargetLang === 'function') ? root.activeTargetLang() : ''; } catch (_) {}
      if (!options.snapshot && activeLang && activeLang !== 'en') {
        var enSt = readCrossLangCourseState('en', options.storage);
        var enHist = Array.isArray(enSt.history) ? enSt.history : [];
        var domainCalc = function (type) {
          var rows = enHist.filter(function (h) { return h && h.type === type; });
          if (!rows.length) return { attempts: 0, accuracy: null };
          var okCnt = rows.filter(function (h) { return h.ok; }).length;
          return { attempts: rows.length, accuracy: Math.round((okCnt / rows.length) * 100) };
        };
        var enVocabKeys = Object.keys((enSt && enSt.vocab) || {});
        var enMastered = enVocabKeys.filter(function (k) {
          var row = enSt.vocab[k];
          return row && (row.mastered || Number(row.correct || 0) >= 2);
        }).length;
        snapshot = {
          domains: {
            reading: domainCalc('reading'),
            grammar: domainCalc('grammar'),
            vocabulary: { measured: enVocabKeys.length, mastered: enMastered }
          }
        };
      }
      var evidence = options.evidence || null;
      var map = academic.buildFoundationMap({ snapshot: snapshot, evidence: evidence, now: now });
      var measuredCount = map.totalCount - map.unknownCount;
      return {
        track: 'en',
        scorePrediction: false,
        metCount: map.metCount,
        totalCount: map.totalCount,
        measuredCount: measuredCount,
        title: t('beasiswa.bridge.title-en'),
        summary: measuredCount > 0
          ? t('beasiswa.bridge.basis-en', { met: map.metCount, total: map.totalCount })
          : t('beasiswa.bridge.thin-en'),
        actions: (item && item.recommendedActions) || ['reading', 'grammar', 'chat']
      };
    }

    return {
      track: 'en',
      scorePrediction: false,
      metCount: 0,
      totalCount: 4,
      measuredCount: 0,
      title: t('beasiswa.bridge.title-en'),
      summary: t('beasiswa.bridge.thin-en'),
      actions: (item && item.recommendedActions) || ['reading', 'grammar', 'chat']
    };
  }

  function reconcileInboxAlerts(items, rawProfile, inboxApi, customStorage, nowMs) {
    var inbox = inboxApi || (root && root.FiezelInbox) || null;
    if (!inbox || typeof inbox.add !== 'function' || !Array.isArray(items)) return [];
    var st = getStorage(customStorage);
    var ledger = {};
    if (st) {
      try { ledger = JSON.parse(st.getItem(NOTIFIED_KEY) || '{}') || {}; } catch (_) { ledger = {}; }
    }
    var profile = sanitizeProfile(rawProfile || loadProfile(customStorage));
    var now = Number.isFinite(nowMs) ? nowMs : Date.now();
    var added = [];

    for (var i = 0; i < items.length; i++) {
      var item = items[i];
      var w = item && item.window;
      if (!w || (w.status !== 'open' && w.status !== 'closing_soon')) continue;
      if (profile.noGapOnly && item.requiresGapYear) continue;
      var elig = evaluateEligibility(item, profile);
      if (elig.code === 'age_exceeded' || elig.code === 'gender_female_only' || elig.code === 'grade_mismatch') {
        continue;
      }
      var dedupKey = item.id + ':' + w.cycleId + ':' + w.status;
      if (ledger[dedupKey]) continue;

      var progTitle = item.shortTitle || item.title;
      var title = w.status === 'closing_soon'
        ? t('beasiswa.notif.closing-title', { days: w.daysUntilClose, title: progTitle })
        : t('beasiswa.notif.open-title', { title: progTitle });

      var entry = inbox.add({
        id: 'sch-' + item.id + '-' + w.cycleId + '-' + w.status,
        kind: 'scholarship_alert',
        programId: item.id,
        programTitle: progTitle,
        alertStatus: w.status,
        daysUntilClose: w.daysUntilClose,
        title: title,
        deadline: w.closeDate,
        at: now
      });
      ledger[dedupKey] = now;
      if (entry) added.push(entry);
    }

    if (st && added.length > 0) {
      try { st.setItem(NOTIFIED_KEY, JSON.stringify(ledger)); } catch (_) {}
    }
    return added;
  }

  function loadCachedFeed(nowMs, customStorage) {
    var now = Number.isFinite(nowMs) ? nowMs : Date.now();
    if (memoryFeed && !customStorage) return hydrateFeed(memoryFeed, now, customStorage);
    var st = getStorage(customStorage);
    if (st) {
      try {
        var raw = JSON.parse(st.getItem(CACHE_KEY) || 'null');
        if (raw && Array.isArray(raw.items) && raw.items.length) {
          if (!customStorage) memoryFeed = raw;
          return hydrateFeed(raw, now, customStorage);
        }
      } catch (_) {}
    }
    return hydrateFeed({ source: 'offline_seed', sources: DEFAULT_SOURCES, items: FALLBACK_PROGRAMS }, now, customStorage);
  }

  function saveCachedFeed(feed, customStorage) {
    if (!customStorage) memoryFeed = feed;
    var st = getStorage(customStorage);
    if (st) {
      try { st.setItem(CACHE_KEY, JSON.stringify(feed)); } catch (_) {}
    }
  }

  async function fetchJsonWithTimeout(url, initOpts, timeoutMs, customFetch) {
    var fn = customFetch || (typeof fetch === 'function' ? fetch : null);
    if (!fn) return null;
    var ctrl = typeof AbortController === 'function' ? new AbortController() : null;
    var timer = ctrl ? setTimeout(function () { try { ctrl.abort(); } catch (_) {} }, timeoutMs) : null;
    try {
      var reqOpts = Object.assign({
        method: 'GET',
        credentials: url.indexOf('http') === 0 ? 'include' : 'same-origin',
        cache: 'no-store',
        signal: ctrl ? ctrl.signal : undefined
      }, initOpts || {});
      var r = await fn(url, reqOpts);
      if (!r || !r.ok) return null;
      return await r.json();
    } catch (_) {
      return null;
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  function inferDraftFromUrl(validUrl, nowMs) {
    var domain = validUrl.domain;
    var pathSlug = String(validUrl.pathname || '')
      .replace(/^\/+|\/+$/g, '')
      .split('/')
      .pop() || '';
    var readableSlug = pathSlug
      .replace(/\.(html?|php|aspx?)$/i, '')
      .replace(/[-_]+/g, ' ')
      .replace(/\b\w/g, function (c) { return c.toUpperCase(); })
      .trim();
    var combined = (domain + ' ' + readableSlug).toLowerCase();
    var isJa = /\b(jp|japan|jepang|mext|jasso|sakura|jenesys|kakehashi)\b|\.jp$/.test(combined);
    var isZh = !isJa && (/\b(china|tiongkok|taiwan|campuschina|csc|hsk|tocfl|huayu|hanyuqiao|confucius|mandarin)\b|\.(cn|tw)$/.test(combined));
    var country = isJa ? 'JP' : (isZh ? (/\.tw$|\btaiwan\b/.test(combined) ? 'TW' : 'CN') : (/\.gov$|\busa?\b|usembassy/.test(combined) ? 'US' : 'GLOBAL'));
    var title = readableSlug.length >= 5
      ? readableSlug + ' (' + domain + ')'
      : 'Program Beasiswa · ' + domain;
    var openIso = toIsoDate(nowMs);
    var closeIso = toIsoDate(nowMs + 45 * 86400000);
    return {
      id: 'custom-' + (domain + '-' + pathSlug).toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 42),
      title: title,
      shortTitle: title.slice(0, 40),
      organizer: domain,
      countryCode: country,
      category: 'summer_program',
      fundingType: 'fully_funded',
      languageTrack: isJa ? 'ja' : (isZh ? 'zh' : 'en'),
      targetGrades: [10, 11],
      requiresGapYear: false,
      minGpa: 80,
      genderRule: 'any',
      officialUrl: validUrl.url,
      sourceDomain: domain,
      isDiscovered: true,
      isCustomLocal: true,
      discoveredAt: new Date(nowMs).toISOString(),
      summaryText: 'Sumber website baru ditambahkan ke radar pantauan otomatis (' + domain + ').',
      requirementsText: 'Cek syarat dokumen, batas tanggal lahir, dan pengumuman resmi terbaru langsung di ' + domain + '.',
      gapNote: 'Konfirmasi jadwal keberangkatan & kebijakan izin sekolah pada panduan resmi penyelenggara.',
      recommendedActions: isJa ? ['kana', 'vocab', 'chat'] : (isZh ? ['zh_pinyin', 'vocab', 'chat'] : ['reading', 'writing', 'chat']),
      verifiedWindow: { openDate: openIso, closeDate: closeIso }
    };
  }

  /**
   * Memindai website beasiswa baru lewat Worker `/api/scholarships/inspect` (atau fallback draf cerdas
   * bila offline / server lokal) lalu menyimpannya ke daftar beasiswa & sumber pantauan.
   */
  async function inspectAndAddWebsite(rawUrl, opts) {
    var options = opts || {};
    var now = Number.isFinite(options.now) ? options.now : Date.now();
    var valid = validatePublicUrl(rawUrl);
    if (!valid) {
      return { ok: false, reason: 'invalid_url' };
    }

    var base = options.apiBase != null ? String(options.apiBase) : cfApiBase();
    var inspected = null;
    if (base) {
      inspected = await fetchJsonWithTimeout(
        base + API_INSPECT_PATH,
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ url: valid.url })
        },
        FETCH_TIMEOUT_MS,
        options.fetch
      );
    }

    var store = loadCustomStore(options.storage);
    var normUrl = valid.url.replace(/\/$/, '').toLowerCase();
    var hasSource = DEFAULT_SOURCES.concat(store.sources).some(function (s) {
      return s && String(s.url || '').replace(/\/$/, '').toLowerCase() === normUrl;
    });
    if (!hasSource) {
      store.sources.unshift({
        id: 'src-' + valid.domain.replace(/[^a-z0-9]+/g, '-'),
        label: valid.domain,
        domain: valid.domain,
        url: valid.url,
        builtIn: false,
        addedAt: new Date(now).toISOString()
      });
    }

    var addedItems = [];
    if (inspected && inspected.ok && Array.isArray(inspected.items) && inspected.items.length > 0) {
      inspected.items.forEach(function (it) {
        var itemCopy = Object.assign({}, it, { isDiscovered: true, isCustomLocal: true });
        store.items = [itemCopy].concat(store.items.filter(function (x) { return x.officialUrl !== itemCopy.officialUrl; }));
        addedItems.push(itemCopy);
      });
      saveCustomStore(store, options.storage);
      var hydratedFound = loadCachedFeed(now, options.storage);
      reconcileInboxAlerts(hydratedFound.items, loadProfile(options.storage), options.inbox, options.storage, now);
      return { ok: true, mode: 'discovered', domain: valid.domain, items: addedItems };
    }

    // Fallback deterministik saat offline / CORS lokal / anti-bot: tetap daftarkan website & buat draf program
    var draft = inferDraftFromUrl(valid, now);
    store.items = [draft].concat(store.items.filter(function (x) { return x.officialUrl !== draft.officialUrl; }));
    saveCustomStore(store, options.storage);
    return { ok: true, mode: 'queued_draft', domain: valid.domain, items: [draft] };
  }

  function addManualScholarship(input, customStorage, nowMs) {
    var data = input || {};
    var valid = validatePublicUrl(data.url);
    var title = String(data.title || '').trim().slice(0, 110);
    if (!valid || title.length < 3) return { ok: false, reason: 'invalid_input' };
    var now = Number.isFinite(nowMs) ? nowMs : Date.now();
    var closeIso = /^\d{4}-\d{2}-\d{2}$/.test(String(data.closeDate || ''))
      ? String(data.closeDate)
      : toIsoDate(now + 45 * 86400000);
    var openIso = toIsoDate(Math.min(now, Date.parse(closeIso + 'T00:00:00Z') - 14 * 86400000));
    var track = data.languageTrack === 'ja' ? 'ja' : (data.languageTrack === 'zh' ? 'zh' : 'en');

    var entry = {
      id: 'manual-' + title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 36) + '-' + (now % 10000),
      title: title,
      shortTitle: title.slice(0, 40),
      organizer: String(data.organizer || valid.domain).trim().slice(0, 80) || valid.domain,
      countryCode: track === 'ja' ? 'JP' : (track === 'zh' ? 'CN' : 'GLOBAL'),
      category: 'summer_program',
      fundingType: 'fully_funded',
      languageTrack: track,
      targetGrades: [10, 11],
      requiresGapYear: false,
      minGpa: 80,
      genderRule: 'any',
      officialUrl: valid.url,
      sourceDomain: valid.domain,
      isDiscovered: true,
      isCustomLocal: true,
      discoveredAt: new Date(now).toISOString(),
      summaryText: 'Program beasiswa yang ditambahkan dari sumber resmi ' + valid.domain + '.',
      requirementsText: 'Lihat persyaratan lengkap & dokumen seleksi pada laman resmi ' + valid.domain + '.',
      gapNote: 'Periksa durasi & kebijakan izin sekolah pada panduan resmi penyelenggara.',
      recommendedActions: track === 'ja' ? ['kana', 'vocab', 'chat'] : (track === 'zh' ? ['zh_pinyin', 'vocab', 'chat'] : ['reading', 'writing', 'chat']),
      verifiedWindow: { openDate: openIso, closeDate: closeIso }
    };

    var store = loadCustomStore(customStorage);
    var normUrl = valid.url.replace(/\/$/, '').toLowerCase();
    if (!DEFAULT_SOURCES.concat(store.sources).some(function (s) { return s && String(s.url || '').replace(/\/$/, '').toLowerCase() === normUrl; })) {
      store.sources.unshift({ id: 'src-' + valid.domain.replace(/[^a-z0-9]+/g, '-'), label: valid.domain, domain: valid.domain, url: valid.url, builtIn: false });
    }
    store.items = [entry].concat(store.items.filter(function (x) { return x.officialUrl !== entry.officialUrl; }));
    saveCustomStore(store, customStorage);
    return { ok: true, item: entry };
  }

  function removeCustomItem(itemId, customStorage) {
    var store = loadCustomStore(customStorage);
    store.items = store.items.filter(function (x) { return x && x.id !== itemId; });
    saveCustomStore(store, customStorage);
  }

  function removeCustomSource(sourceUrl, customStorage) {
    var store = loadCustomStore(customStorage);
    var norm = String(sourceUrl || '').replace(/\/$/, '').toLowerCase();
    store.sources = store.sources.filter(function (s) { return String((s && s.url) || '').replace(/\/$/, '').toLowerCase() !== norm; });
    saveCustomStore(store, customStorage);
  }

  async function syncFeed(opts) {
    var options = opts || {};
    var force = options.force === true;
    var now = Number.isFinite(options.now) ? options.now : Date.now();
    if (syncingNow) return loadCachedFeed(now, options.storage);
    if (!force && lastSyncAttemptAt > 0 && now - lastSyncAttemptAt < SYNC_COOLDOWN_MS) {
      return loadCachedFeed(now, options.storage);
    }

    syncingNow = true;
    lastSyncAttemptAt = now;
    try {
      var base = options.apiBase != null ? String(options.apiBase) : cfApiBase();
      var liveData = null;
      if (base) {
        liveData = await fetchJsonWithTimeout(base + API_FEED_PATH, null, FETCH_TIMEOUT_MS, options.fetch);
      }
      if (liveData && liveData.schema === SCHEMA && Array.isArray(liveData.items) && liveData.items.length) {
        saveCachedFeed(liveData, options.storage);
      } else if (!memoryFeed) {
        var seedData = await fetchJsonWithTimeout(SEED_URL, null, 3000, options.fetch);
        if (seedData && Array.isArray(seedData.items) && seedData.items.length) {
          saveCachedFeed(seedData, options.storage);
        }
      }

      var hydrated = loadCachedFeed(now, options.storage);
      var added = reconcileInboxAlerts(
        hydrated.items,
        loadProfile(options.storage),
        options.inbox,
        options.storage,
        now
      );
      if (added.length > 0 && root && typeof root.refreshNotifBadge === 'function') {
        try { root.refreshNotifBadge(); } catch (_) {}
      }
      return hydrated;
    } finally {
      syncingNow = false;
    }
  }

  function scheduleIdleSync() {
    var run = function () {
      try {
        var idleNow = Date.now();
        buildHubPortalMarkup(idleNow);
      } catch (_) {}
      var beforeFeed = memoryFeed ? (String(memoryFeed.lastSyncedAt || '') + ':' + ((memoryFeed.items && memoryFeed.items.length) || 0)) : '';
      syncFeed({ force: false }).then(function (afterFeed) {
        var afterSig = afterFeed ? (String(afterFeed.lastSyncedAt || '') + ':' + ((afterFeed.items && afterFeed.items.length) || 0)) : '';
        if (beforeFeed && afterSig !== beforeFeed && mountedHost && root && root.document && root.document.body && root.document.body.contains(mountedHost)) {
          renderHubInto(mountedHost, Date.now());
        }
      }).catch(function () {});
    };
    if (root && typeof root.requestIdleCallback === 'function') {
      root.requestIdleCallback(run, { timeout: 3500 });
    } else if (typeof setTimeout === 'function') {
      setTimeout(run, 1200);
    }
  }

  function formatShortDate(isoStr) {
    if (!isoStr) return '—';
    try {
      var d = new Date(isoStr + (isoStr.length <= 10 ? 'T00:00:00Z' : ''));
      return new Intl.DateTimeFormat(getBcp47(), { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(d);
    } catch (_) {
      return String(isoStr);
    }
  }

  function formatDayMonth(isoStr) {
    if (!isoStr) return '—';
    try {
      var d = new Date(isoStr + 'T00:00:00Z');
      return new Intl.DateTimeFormat(getBcp47(), { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(d);
    } catch (_) {
      return String(isoStr);
    }
  }

  function formatMonthYear(isoStr) {
    if (!isoStr) return '—';
    try {
      var d = new Date(isoStr + 'T00:00:00Z');
      return new Intl.DateTimeFormat(getBcp47(), { month: 'short', year: 'numeric', timeZone: 'UTC' }).format(d);
    } catch (_) {
      return String(isoStr);
    }
  }

  function monthLabel(month1) {
    try {
      var d = new Date(Date.UTC(2026, month1 - 1, 15));
      return new Intl.DateTimeFormat(getBcp47(), { month: 'short', timeZone: 'UTC' }).format(d);
    } catch (_) {
      return String(month1);
    }
  }

  function statusSignalMarkup(win) {
    if (win.status === 'closing_soon') {
      return '<span class="fz-sch-signal is-closing"><i aria-hidden="true"></i>' + esc(t('beasiswa.status.closing-soon', { days: win.daysUntilClose })) + '</span>';
    }
    if (win.status === 'open') {
      return '<span class="fz-sch-signal is-open"><i aria-hidden="true"></i>' + esc(t('beasiswa.status.open')) + '</span>';
    }
    if (win.status === 'opening_soon') {
      return '<span class="fz-sch-signal is-soon"><i aria-hidden="true"></i>' + esc(t('beasiswa.status.opening-soon', { days: win.daysUntilOpen })) + '</span>';
    }
    if (win.status === 'upcoming') {
      return '<span class="fz-sch-signal is-upcoming">' + esc(t('beasiswa.status.upcoming', { monthYear: formatMonthYear(win.openDate) })) + '</span>';
    }
    return '<span class="fz-sch-signal is-closed">' + esc(t('beasiswa.status.closed')) + '</span>';
  }

  function eligibilityText(elig) {
    if (elig.code === 'eligible_now') return t('beasiswa.elig.eligible-now');
    if (elig.code === 'verify_day') return t('beasiswa.elig.verify-day', { min: formatShortDate(elig.minBirthDate), max: formatShortDate(elig.maxBirthDate) });
    if (elig.code === 'too_young') return t('beasiswa.elig.too-young');
    if (elig.code === 'age_exceeded') return t('beasiswa.elig.age-exceeded', { min: formatShortDate(elig.minBirthDate), max: formatShortDate(elig.maxBirthDate) });
    if (elig.code === 'prep_grade_11') return t('beasiswa.elig.prep-grade-11');
    if (elig.code === 'prep_s1') return t('beasiswa.elig.prep-s1', { grade: elig.grade || 11 });
    if (elig.code === 'sma_only') return t('beasiswa.elig.sma-only');
    if (elig.code === 'gender_female_only') return t('beasiswa.elig.gender-female-only');
    if (elig.code === 'school_ineligible') return t('beasiswa.elig.school-ineligible');
    if (elig.code === 'gpa_below') return t('beasiswa.elig.gpa-below', { gpa: elig.gpa, min: elig.minGpa });
    if (elig.code === 'grade_mismatch') return t('beasiswa.elig.prep-grade-11');
    return t('beasiswa.elig.set-dob');
  }

  function categoryLabel(cat) {
    var key = 'beasiswa.cat.' + String(cat || 'summer_program');
    var val = t(key);
    return val === key ? String(cat || '') : val;
  }

  function itemCopyText(item, field) {
    var i18nKey = 'beasiswa.prog.' + item.id + '.' + field;
    if (hasI18nKey(i18nKey)) return t(i18nKey);
    if (field === 'desc') return item.summaryText || '';
    if (field === 'req') return item.requirementsText || '';
    if (field === 'gap') return item.gapNote || '';
    if (field === 'tip') return t('beasiswa.radar.default-tip');
    return '';
  }

  function pillarStatusLabel(status) {
    if (status === 'pass') return t('beasiswa.audit.status-pass');
    if (status === 'warn') return t('beasiswa.audit.status-warn');
    if (status === 'fail') return t('beasiswa.audit.status-fail');
    return t('beasiswa.audit.status-pending');
  }

  function shortLangChipText(item) {
    var track = normalizeTrackCode(item && item.languageTrack);
    if (track === 'zh') {
      if (item && item.id === 'moe-taiwan-s1') return t('beasiswa.v9.chip-zh-tw');
      return isS1Program(item) ? t('beasiswa.v9.chip-zh-s1') : t('beasiswa.v9.chip-zh-sma');
    }
    if (track === 'ja') {
      return (isS1Program(item) && item.writtenExam) ? t('beasiswa.v9.chip-ja-s1') : t('beasiswa.v9.chip-ja-sma');
    }
    return isS1Program(item) ? t('beasiswa.v9.chip-en-s1') : t('beasiswa.v9.chip-en-sma');
  }

  function shortTrainCtaLabel(track) {
    var code = normalizeTrackCode(track);
    if (code === 'zh') return t('beasiswa.v9.train-zh');
    if (code === 'ja') return t('beasiswa.v9.train-ja');
    return t('beasiswa.v9.train-en');
  }

  function renderTipsPlaybookMarkup(profile) {
    var bannerTitle = profile.grade === 12
      ? t('beasiswa.tips.banner-g12-title')
      : (profile.grade === 11 ? t('beasiswa.tips.banner-g11-title') : t('beasiswa.tips.banner-g10-title'));
    var cards = TIPS_PLAYBOOK.map(function (tp, idx) {
      var isPriority = tp.priorityGrades.indexOf(profile.grade) !== -1;
      return '<article class="fz-sch-tip-card" style="--sch-idx:' + idx + '" data-testid="sch-tip-card-' + tp.id + '">'
        + '  <div class="fz-sch-tip-top">'
        + '    <span class="fz-sch-eyebrow">' + esc(t('beasiswa.tips.' + tp.id + '.tag')) + '</span>'
        +      (isPriority ? '<span class="fz-sch-signal is-open">' + esc(t('beasiswa.tips.priority-now', { grade: profile.grade })) + '</span>' : '')
        + '  </div>'
        + '  <h3 class="fz-sch-tip-title">' + esc(t('beasiswa.tips.' + tp.id + '.title')) + '</h3>'
        + '  <div class="fz-sch-tip-points">'
        + '    <div class="fz-sch-tip-point is-do"><strong>✓</strong><span>' + esc(t('beasiswa.tips.' + tp.id + '.do')) + '</span></div>'
        + '    <div class="fz-sch-tip-point is-avoid"><strong>✕</strong><span>' + esc(t('beasiswa.tips.' + tp.id + '.avoid')) + '</span></div>'
        + '  </div>'
        + '  <div class="fz-sch-tip-foot">'
        + '    <button type="button" class="fz-sch-ghost-link fz-plain" data-sch-act="' + esc(tp.action) + '" data-sch-track="' + esc(tp.track) + '">' + esc(actionLabel(tp.action, tp.track)) + ' →</button>'
        + '  </div>'
        + '</article>';
    }).join('');

    return '<div class="fz-sch-tips-view" data-testid="sch-tips-view">'
      + '  <div class="fz-sch-tips-banner">'
      + '    <span class="fz-sch-eyebrow">' + esc(t('beasiswa.tips.banner-kicker')) + '</span>'
      + '    <h3>' + esc(bannerTitle) + '</h3>'
      + '  </div>'
      + '  <div class="fz-sch-tips-grid">' + cards + '</div>'
      + '</div>';
  }

  function languageNameLabel(track) {
    var code = normalizeTrackCode(track);
    return t('beasiswa.lang.' + code);
  }

  function languageReqStandardText(item) {
    if (!item) return t('beasiswa.langreq.en-sma');
    var track = normalizeTrackCode(item.languageTrack);
    if (track === 'zh') {
      if (item.id === 'cgs-csc-s1') return t('beasiswa.langreq.zh-csc');
      if (item.id === 'moe-taiwan-s1') return t('beasiswa.langreq.zh-tw');
      if (item.id === 'cis-mandarin-s1') return t('beasiswa.langreq.zh-cis');
      return t('beasiswa.langreq.zh-sma');
    }
    if (track === 'ja') {
      if (isS1Program(item) && item.writtenExam) return t('beasiswa.langreq.ja-s1-exam');
      return t('beasiswa.langreq.ja-sma');
    }
    return isS1Program(item) ? t('beasiswa.langreq.en-s1') : t('beasiswa.langreq.en-sma');
  }

  function actionLabel(act, track) {
    var code = normalizeTrackCode(track);
    if (act === 'zh_pinyin') return t('beasiswa.action.zh_pinyin');
    if (act === 'zh_stroke') return t('beasiswa.action.zh_stroke');
    if (act === 'zh_map') return t('beasiswa.action.zh_map');
    if (act === 'story') return t('beasiswa.action.story');
    if (act === 'vocab') {
      if (code === 'zh') return t('beasiswa.action.vocab_zh');
      if (code === 'en') return t('beasiswa.action.vocab_en');
      return t('beasiswa.action.vocab');
    }
    if (act === 'grammar' && code === 'zh') return t('beasiswa.action.grammar_zh');
    if (act === 'chat') {
      if (code === 'zh') return t('beasiswa.action.chat_zh');
      if (code === 'ja') return t('beasiswa.action.chat_ja');
      return t('beasiswa.action.chat');
    }
    var map = {
      reading: 'beasiswa.action.reading',
      grammar: 'beasiswa.action.grammar',
      writing: 'beasiswa.action.writing',
      chat: 'beasiswa.action.chat',
      speaking: 'beasiswa.action.speaking',
      kana: 'beasiswa.action.kana',
      vocab: 'beasiswa.action.vocab'
    };
    return t(map[act] || 'beasiswa.action.reading');
  }

  function buildStudyPrescription(item) {
    var track = normalizeTrackCode(item && item.languageTrack);
    var rawActs = (item && Array.isArray(item.recommendedActions) && item.recommendedActions.length)
      ? item.recommendedActions.slice(0, 3)
      : (track === 'ja' ? ['kana', 'vocab', 'chat'] : (track === 'zh' ? ['zh_pinyin', 'vocab', 'chat'] : ['reading', 'writing', 'chat']));
    var steps = rawActs.map(function (act, idx) {
      return {
        step: idx + 1,
        act: act,
        track: track,
        label: actionLabel(act, track)
      };
    });
    return {
      track: track,
      secondaryTrack: item && item.secondaryTrack ? normalizeTrackCode(item.secondaryTrack) : null,
      languageLabel: languageNameLabel(track),
      requirementText: languageReqStandardText(item),
      steps: steps
    };
  }

  function resolveSafeRouteForLang(act, lang) {
    var code = normalizeTrackCode(lang);
    if (act === 'zh_pinyin' || act === 'zh_stroke' || act === 'zh_sandhi' || act === 'zh_map') {
      return { view: 'latihan', modal: act };
    }
    if (act === 'ja_kanji' || act === 'ja_moshi') {
      return { view: 'latihan', modal: act };
    }
    var targetView = String(act || 'reading');
    if (code !== 'ja' && targetView === 'kana') targetView = 'vocab';
    if (code !== 'ja' && targetView === 'story') targetView = 'reading';
    if (code !== 'en' && targetView === 'pte') targetView = 'reading';
    if ((code === 'ja' || code === 'zh') && (targetView === 'speaking' || targetView === 'listening' || targetView === 'skills')) {
      targetView = 'chat';
    }
    if (root && typeof root.targetLangSurfaceBlocked === 'function' && root.targetLangSurfaceBlocked(targetView)) {
      targetView = 'latihan';
    }
    return { view: targetView, modal: null };
  }

  async function triggerPracticeAction(act, track, programId) {
    var lang = normalizeTrackCode(track);
    try {
      if (programId) {
        setTargetScholarship(programId);
      }
      activeSheet = '';
      if (act === 'chat' && root && root.sessionStorage) {
        try {
          root.sessionStorage.setItem('fz_scholarship_interview_ctx', JSON.stringify({
            programId: programId || '',
            track: lang,
            at: Date.now()
          }));
        } catch (_) {}
      }
      try {
        if (root && typeof root.setTargetLangPreference === 'function') {
          await root.setTargetLangPreference(lang);
        } else if (root && typeof root.switchTargetLangStorage === 'function') {
          root.switchTargetLangStorage(lang);
        }
      } catch (_) {}
      var route = resolveSafeRouteForLang(act, lang);
      if (root && typeof root.go === 'function') {
        root.go(route.view);
      }
      if (route.modal && root) {
        var openSpecial = function () {
          try {
            if (route.modal === 'zh_pinyin' && root.FiezelMandarinUI && typeof root.FiezelMandarinUI.openPinyinModal === 'function') {
              root.FiezelMandarinUI.openPinyinModal();
            } else if (route.modal === 'zh_stroke' && root.FiezelMandarinUI && typeof root.FiezelMandarinUI.openStrokeModal === 'function') {
              root.FiezelMandarinUI.openStrokeModal();
            } else if (route.modal === 'zh_map' && root.FiezelMandarinUI && typeof root.FiezelMandarinUI.openCurriculumMapModal === 'function') {
              root.FiezelMandarinUI.openCurriculumMapModal();
            } else if (route.modal === 'ja_kanji' && typeof root.openKanjiPractice === 'function') {
              root.openKanjiPractice();
            } else if (route.modal === 'ja_moshi' && typeof root.openJlptMoshiPanel === 'function') {
              root.openJlptMoshiPanel();
            }
          } catch (_) {}
        };
        if (typeof setTimeout === 'function') setTimeout(openSpecial, 60);
        else openSpecial();
      }
    } catch (_) {}
  }

  function getTargetScholarship(nowMs, customStorage) {
    var now = Number.isFinite(nowMs) ? nowMs : Date.now();
    var profile = loadProfile(customStorage);
    if (!profile.targetScholarshipId) return null;
    var feed = loadCachedFeed(now, customStorage);
    var found = null;
    for (var i = 0; i < feed.items.length; i++) {
      if (feed.items[i] && feed.items[i].id === profile.targetScholarshipId) {
        found = feed.items[i];
        break;
      }
    }
    if (!found) return null;
    var audit = evaluateDetailedEligibility(found, profile, { now: now, storage: customStorage });
    var prescription = buildStudyPrescription(found);
    return {
      item: found,
      profile: profile,
      audit: audit,
      prescription: prescription
    };
  }

  // Ultra-compact 1-line capsule for Active Target (52px tall, zero paragraph clutter)
  function renderActiveTargetCardHtml(targetBundle, mode) {
    if (!targetBundle || !targetBundle.item) return '';
    var item = targetBundle.item;
    var presc = targetBundle.prescription;
    var firstStep = presc.steps[0] || { act: 'reading', track: presc.track, label: actionLabel('reading', presc.track) };
    var ctaText = t('beasiswa.v9.continue-cta', { lang: presc.languageLabel });

    var primaryBtn = mode === 'latihan'
      ? '<button type="button" class="fz-sch-capsule-cta fz-plain" onclick="FiezelScholarshipRadar.launchFromBanner(\'' + esc(firstStep.act) + '\',\'' + esc(presc.track) + '\',\'' + esc(item.id) + '\')">' + esc(shortTrainCtaLabel(presc.track)) + ' →</button>'
      : '<button type="button" class="fz-sch-capsule-cta fz-plain" data-sch-act="' + esc(firstStep.act) + '" data-sch-track="' + esc(presc.track) + '" data-sch-prog="' + esc(item.id) + '">' + esc(shortTrainCtaLabel(presc.track)) + ' →</button>';

    var secondaryBtn = mode === 'latihan'
      ? '<button type="button" class="fz-sch-capsule-ghost fz-plain" onclick="go(\'scholarships\')">' + esc(t('beasiswa.v9.detail-btn')) + '</button>'
        + '<button type="button" class="fz-sch-capsule-x fz-plain" aria-label="' + esc(t('beasiswa.study.unpin-btn')) + '" onclick="FiezelScholarshipRadar.clearTargetAndRefresh()">✕</button>'
      : '<button type="button" class="fz-sch-capsule-ghost fz-plain" data-sch-open-detail="' + esc(item.id) + '">' + esc(t('beasiswa.v9.detail-btn')) + '</button>'
        + '<button type="button" class="fz-sch-capsule-x fz-plain" aria-label="' + esc(t('beasiswa.study.unpin-btn')) + '" data-sch-unpin="1">✕</button>';

    return '<div class="fz-sch-latihan-banner" data-testid="sch-' + esc(mode) + '-active-banner">'
      + '<div class="fz-sch-capsule-left">'
      + '  <span class="fz-sch-capsule-badge">' + esc(t('beasiswa.v9.target-pill')) + '</span>'
      + '  <strong class="fz-sch-capsule-title">' + esc(item.shortTitle || item.title) + '</strong>'
      + '  <span class="fz-sch-sr-title" hidden>' + esc(item.title) + ' · ' + esc(ctaText) + '</span>'
      + '</div>'
      + '<div class="fz-sch-capsule-right">'
      +    primaryBtn
      +    secondaryBtn
      + '</div>'
      + '</div>';
  }

  function activeStudyBannerMarkup(nowMs, customStorage) {
    var bundle = getTargetScholarship(nowMs, customStorage);
    if (!bundle) return '';
    return renderActiveTargetCardHtml(bundle, 'latihan');
  }

  function launchFromBanner(act, track, programId) {
    return triggerPracticeAction(act, track, programId);
  }

  function clearTargetAndRefresh(customStorage) {
    setTargetScholarship('', customStorage);
    try {
      if (root && typeof root.render === 'function') root.render();
    } catch (_) {}
  }

  function openDetail(programId) {
    activeDetailId = String(programId || '');
    activeSheet = activeDetailId ? 'detail' : '';
    if (mountedHost) renderHubInto(mountedHost, Date.now());
  }

  function extractItemDomain(item) {
    if (!item) return '';
    if (item.sourceDomain) return String(item.sourceDomain).replace(/^www\./, '').toLowerCase();
    var valid = validatePublicUrl(item.officialUrl);
    return valid ? valid.domain : '';
  }

  function itemMatchesPortal(item, portal) {
    if (!portal) return true;
    var itemDom = extractItemDomain(item);
    if (!itemDom) return false;
    var domains = Array.isArray(portal.matchDomains) && portal.matchDomains.length
      ? portal.matchDomains
      : [String(portal.domain || '').replace(/^www\./, '').toLowerCase()];
    for (var i = 0; i < domains.length; i++) {
      var d = String(domains[i] || '').toLowerCase();
      if (d && (itemDom === d || itemDom.slice(-(d.length + 1)) === '.' + d)) {
        return true;
      }
    }
    return false;
  }

  function renderProfileSheetMarkup(profile) {
    var dayOpts = '<option value="">' + esc(t('beasiswa.prof.day-unset')) + '</option>';
    for (var d = 1; d <= 31; d++) {
      dayOpts += '<option value="' + d + '"' + (profile.birthDay === d ? ' selected' : '') + '>' + d + '</option>';
    }
    var monthOpts = '<option value="">' + esc(t('beasiswa.prof.month-unset')) + '</option>';
    for (var m = 1; m <= 12; m++) {
      monthOpts += '<option value="' + m + '"' + (profile.birthMonth === m ? ' selected' : '') + '>' + esc(monthLabel(m)) + '</option>';
    }
    var yearOpts = '<option value="">' + esc(t('beasiswa.prof.year-unset')) + '</option>';
    for (var y = 2004; y <= 2013; y++) {
      yearOpts += '<option value="' + y + '"' + (profile.birthYear === y ? ' selected' : '') + '>' + y + '</option>';
    }
    var gpaChoices = [78, 80, 82, 85, 88, 90, 93, 95];
    var gpaOpts = '<option value="">' + esc(t('beasiswa.prof.gpa-unset')) + '</option>';
    gpaChoices.forEach(function (gv) {
      gpaOpts += '<option value="' + gv + '"' + (profile.gpa === gv ? ' selected' : '') + '>' + gv + '</option>';
    });

    return '<div class="fz-sch-sheet-backdrop" data-sch-backdrop="1" data-testid="sch-sheet-profile">'
      + '<aside class="fz-sch-sheet" role="dialog" aria-modal="true" aria-label="' + esc(t('beasiswa.prof.title')) + '">'
      + '  <div class="fz-sch-sheet-head">'
      + '    <div>'
      + '      <span class="fz-sch-eyebrow">' + esc(t('beasiswa.hub.privacy-note')) + '</span>'
      + '      <h2>' + esc(t('beasiswa.prof.title')) + '</h2>'
      + '    </div>'
      + '    <button type="button" class="fz-sch-sheet-x fz-plain" data-sch-close-sheet="1" aria-label="' + esc(t('beasiswa.v9.sheet-close')) + '">✕</button>'
      + '  </div>'
      + '  <div class="fz-sch-sheet-body">'
      + '    <div class="fz-sch-control-stack">'
      + '      <div class="fz-sch-control-block">'
      + '        <label class="fz-sch-label">' + esc(t('beasiswa.prof.grade-label')) + '</label>'
      + '        <div class="fz-sch-seg-track is-three" role="radiogroup">'
      + '          <button type="button" role="radio" aria-checked="' + (profile.grade === 10 ? 'true' : 'false') + '" class="fz-sch-seg-opt fz-plain' + (profile.grade === 10 ? ' is-active' : '') + '" data-sch-grade="10" data-testid="sch-grade-10">' + esc(t('beasiswa.prof.grade-10')) + '</button>'
      + '          <button type="button" role="radio" aria-checked="' + (profile.grade === 11 ? 'true' : 'false') + '" class="fz-sch-seg-opt fz-plain' + (profile.grade === 11 ? ' is-active' : '') + '" data-sch-grade="11" data-testid="sch-grade-11">' + esc(t('beasiswa.prof.grade-11')) + '</button>'
      + '          <button type="button" role="radio" aria-checked="' + (profile.grade === 12 ? 'true' : 'false') + '" class="fz-sch-seg-opt fz-plain' + (profile.grade === 12 ? ' is-active' : '') + '" data-sch-grade="12" data-testid="sch-grade-12">' + esc(t('beasiswa.prof.grade-12')) + '</button>'
      + '        </div>'
      + '      </div>'
      + '      <div class="fz-sch-select-grid">'
      + '        <div class="fz-sch-control-block"><label class="fz-sch-label" for="fzSchDobDay">' + esc(t('beasiswa.prof.dob-day')) + '</label><select id="fzSchDobDay" class="fz-sch-select" data-testid="sch-dob-day">' + dayOpts + '</select></div>'
      + '        <div class="fz-sch-control-block"><label class="fz-sch-label" for="fzSchDobMonth">' + esc(t('beasiswa.prof.dob-month')) + '</label><select id="fzSchDobMonth" class="fz-sch-select" data-testid="sch-dob-month">' + monthOpts + '</select></div>'
      + '        <div class="fz-sch-control-block"><label class="fz-sch-label" for="fzSchDobYear">' + esc(t('beasiswa.prof.dob-year')) + '</label><select id="fzSchDobYear" class="fz-sch-select" data-testid="sch-dob-year">' + yearOpts + '</select></div>'
      + '      </div>'
      + '      <div class="fz-sch-select-grid is-two">'
      + '        <div class="fz-sch-control-block"><label class="fz-sch-label" for="fzSchGpa">' + esc(t('beasiswa.prof.gpa-label')) + '</label><select id="fzSchGpa" class="fz-sch-select" data-testid="sch-gpa">' + gpaOpts + '</select></div>'
      + '        <div class="fz-sch-control-block"><label class="fz-sch-label" for="fzSchGender">' + esc(t('beasiswa.prof.gender-label')) + '</label>'
      + '          <select id="fzSchGender" class="fz-sch-select" data-testid="sch-gender">'
      + '            <option value="any"' + (profile.gender === 'any' ? ' selected' : '') + '>' + esc(t('beasiswa.prof.gender-any')) + '</option>'
      + '            <option value="female"' + (profile.gender === 'female' ? ' selected' : '') + '>' + esc(t('beasiswa.prof.gender-female')) + '</option>'
      + '            <option value="male"' + (profile.gender === 'male' ? ' selected' : '') + '>' + esc(t('beasiswa.prof.gender-male')) + '</option>'
      + '          </select>'
      + '        </div>'
      + '      </div>'
      + '      <div class="fz-sch-control-block"><label class="fz-sch-label" for="fzSchTrackRecord">' + esc(t('beasiswa.prof.track-label')) + '</label>'
      + '        <select id="fzSchTrackRecord" class="fz-sch-select" data-testid="sch-track-record">'
      + '          <option value="none"' + (profile.trackRecord === 'none' ? ' selected' : '') + '>' + esc(t('beasiswa.prof.track-none')) + '</option>'
      + '          <option value="club"' + (profile.trackRecord === 'club' ? ' selected' : '') + '>' + esc(t('beasiswa.prof.track-club')) + '</option>'
      + '          <option value="osis_city"' + (profile.trackRecord === 'osis_city' ? ' selected' : '') + '>' + esc(t('beasiswa.prof.track-osis')) + '</option>'
      + '          <option value="national"' + (profile.trackRecord === 'national' ? ' selected' : '') + '>' + esc(t('beasiswa.prof.track-national')) + '</option>'
      + '        </select>'
      + '      </div>'
      + '      <div class="fz-sch-control-block"><label class="fz-sch-label" for="fzSchSchoolType">' + esc(t('beasiswa.prof.school-label')) + '</label>'
      + '        <select id="fzSchSchoolType" class="fz-sch-select" data-testid="sch-school-type">'
      + '          <option value="regular"' + (profile.schoolType === 'regular' ? ' selected' : '') + '>' + esc(t('beasiswa.prof.school-regular')) + '</option>'
      + '          <option value="accelerated"' + (profile.schoolType === 'accelerated' ? ' selected' : '') + '>' + esc(t('beasiswa.prof.school-accel')) + '</option>'
      + '          <option value="homeschool"' + (profile.schoolType === 'homeschool' ? ' selected' : '') + '>' + esc(t('beasiswa.prof.school-home')) + '</option>'
      + '        </select>'
      + '      </div>'
      + '      <label class="fz-sch-toggle-row">'
      + '        <input type="checkbox" id="fzSchNoGapToggle" data-testid="sch-nogap-toggle"' + (profile.noGapOnly ? ' checked' : '') + ' />'
      + '        <span>' + esc(t('beasiswa.prof.gap-toggle')) + '</span>'
      + '      </label>'
      + '    </div>'
      + '  </div>'
      + '  <div class="fz-sch-sheet-foot">'
      + '    <button type="button" class="fz-sch-sheet-primary fz-plain" data-sch-close-sheet="1">' + esc(t('beasiswa.v9.sheet-done')) + '</button>'
      + '  </div>'
      + '</aside>'
      + '</div>';
  }

  function renderPortalsSheetMarkup(allPortals, gapFiltered) {
    var rows = allPortals.map(function (src) {
      var matchedCount = gapFiltered.filter(function (it) { return itemMatchesPortal(it, src); }).length;
      var isSelected = activeSourceId === src.id;
      var countryBadge = src.defaultCountry === 'GLOBAL' ? 'INTL' : (src.defaultCountry || 'INTL');
      return '<div class="fz-sch-site-item' + (isSelected ? ' is-active' : '') + '">'
        + '  <button type="button" class="fz-sch-site-btn fz-plain" data-sch-source-id="' + esc(src.id) + '" data-testid="sch-portal-' + esc(src.id) + '">'
        + '    <span class="fz-sch-site-tag">' + esc(countryBadge) + '</span>'
        + '    <span class="fz-sch-site-copy"><strong>' + esc(src.label || src.domain) + '</strong><small>' + esc(src.domain) + '</small></span>'
        +      (matchedCount > 0 ? '<span class="fz-sch-site-count">' + matchedCount + '</span>' : '')
        + '  </button>'
        + '  <a class="fz-sch-site-ext" href="' + esc(src.url) + '" target="_blank" rel="noopener noreferrer" aria-label="' + esc(t('beasiswa.radar.open-site')) + '">↗</a>'
        + '</div>';
    }).join('');

    return '<div class="fz-sch-sheet-backdrop" data-sch-backdrop="1" data-testid="sch-sheet-portals">'
      + '<aside class="fz-sch-sheet" role="dialog" aria-modal="true" aria-label="' + esc(t('beasiswa.radar.panel-title')) + '">'
      + '  <div class="fz-sch-sheet-head">'
      + '    <div>'
      + '      <span class="fz-sch-eyebrow">' + esc(t('beasiswa.radar.manual-summary')) + '</span>'
      + '      <h2>' + esc(t('beasiswa.radar.panel-title')) + ' (' + allPortals.length + ')</h2>'
      + '    </div>'
      + '    <button type="button" class="fz-sch-sheet-x fz-plain" data-sch-close-sheet="1" aria-label="' + esc(t('beasiswa.v9.sheet-close')) + '">✕</button>'
      + '  </div>'
      + '  <div class="fz-sch-sheet-body">'
      + '    <button type="button" class="fz-sch-all-sites-btn fz-plain' + (activeSourceId === 'all' ? ' is-active' : '') + '" data-sch-source-id="all" data-testid="sch-portal-all">'
      + '      <span>' + esc(t('beasiswa.radar.all-sites', { n: allPortals.length })) + '</span><b>' + gapFiltered.length + '</b>'
      + '    </button>'
      + '    <div class="fz-sch-site-list" role="list" data-testid="sch-portal-list">' + rows + '</div>'
      + '  </div>'
      + '</aside>'
      + '</div>';
  }

  function renderDetailSheetMarkup(item, audit, profile) {
    if (!item || !audit) return '';
    var presc = buildStudyPrescription(item);
    var isPinned = profile.targetScholarshipId === item.id;
    var fundLabel = item.fundingType === 'fully_funded' ? t('beasiswa.meta.fully-funded') : t('beasiswa.meta.need-based');
    var windowShort = formatDayMonth(item.window.openDate) + ' – ' + formatShortDate(item.window.closeDate);
    var tipText = itemCopyText(item, 'tip');

    var stepRowsHtml = presc.steps.map(function (st) {
      var num = String(st.step).padStart(2, '0');
      return '<button type="button" class="fz-sch-drawer-step fz-plain" data-sch-act="' + esc(st.act) + '" data-sch-track="' + esc(st.track) + '" data-sch-prog="' + esc(item.id) + '">'
        + '<span class="fz-sch-drawer-step-num">' + num + '</span>'
        + '<span class="fz-sch-drawer-step-txt">' + esc(st.label) + '</span>'
        + '<span class="fz-sch-drawer-step-go">' + esc(t('beasiswa.v9.sheet-start')) + ' →</span>'
        + '</button>';
    }).join('');

    var dualRowHtml = presc.secondaryTrack === 'en'
      ? '<button type="button" class="fz-sch-drawer-step is-secondary fz-plain" data-sch-act="reading" data-sch-track="en" data-sch-prog="' + esc(item.id) + '">'
        + '<span class="fz-sch-drawer-step-num">+</span>'
        + '<span class="fz-sch-drawer-step-txt">' + esc(t('beasiswa.study.dual-en-btn').replace(/^\+\s*/, '')) + '</span>'
        + '<span class="fz-sch-drawer-step-go">' + esc(t('beasiswa.v9.sheet-start')) + ' →</span>'
        + '</button>'
      : '';

    var compactPillarsHtml = audit.pillars.map(function (pl) {
      var sym = pl.status === 'pass' ? '✓' : (pl.status === 'fail' ? '✕' : '•');
      var cleanLabel = String(pl.label || '').replace(/^\d+\.\s*/, '');
      return '<div class="fz-sch-compact-pillar is-' + esc(pl.status) + '">'
        + '<span class="fz-sch-cp-left"><i aria-hidden="true">' + sym + '</i><strong>' + esc(cleanLabel) + '</strong></span>'
        + '<span class="fz-sch-cp-right">' + esc(pl.valueText) + ' <b>' + pl.points + '/' + pl.maxPoints + '</b></span>'
        + '</div>';
    }).join('');

    return '<div class="fz-sch-sheet-backdrop" data-sch-backdrop="1" data-testid="sch-sheet-detail">'
      + '<aside class="fz-sch-sheet is-detail" role="dialog" aria-modal="true" aria-label="' + esc(item.title) + '">'
      + '  <div class="fz-sch-sheet-head">'
      + '    <div class="fz-sch-sheet-head-meta">'
      + '      <span class="fz-sch-eyebrow">' + esc(item.countryCode === 'GLOBAL' ? 'INTL' : item.countryCode) + ' · ' + esc(presc.languageLabel.toUpperCase()) + '</span>'
      +        statusSignalMarkup(item.window)
      + '    </div>'
      + '    <button type="button" class="fz-sch-sheet-x fz-plain" data-sch-close-sheet="1" aria-label="' + esc(t('beasiswa.v9.sheet-close')) + '">✕</button>'
      + '  </div>'
      + '  <div class="fz-sch-sheet-body">'
      + '    <div class="fz-sch-detail-hero">'
      + '      <h2>' + esc(item.title) + '</h2>'
      + '      <p class="fz-sch-detail-org">' + esc(item.organizer) + '</p>'
      + '      <div class="fz-sch-detail-meta-pills">'
      + '        <span>' + esc(fundLabel) + '</span>'
      + '        <span>' + esc(windowShort) + '</span>'
      + '        <span>' + esc(t('beasiswa.meta.min-gpa', { gpa: item.minGpa })) + '</span>'
      + '      </div>'
      + '    </div>'
      + '    <section class="fz-sch-detail-block" data-testid="sch-study-bridge-' + esc(item.id) + '">'
      + '      <div class="fz-sch-detail-block-head">'
      + '        <h3>' + esc(t('beasiswa.v9.sheet-study-head')) + ' · ' + esc(presc.languageLabel) + '</h3>'
      + '      </div>'
      + '      <p class="fz-sch-detail-note">' + esc(presc.requirementText) + '</p>'
      + '      <div class="fz-sch-drawer-steps">' + stepRowsHtml + dualRowHtml + '</div>'
      + '    </section>'
      + '    <section class="fz-sch-detail-block" data-testid="sch-audit-box-' + esc(item.id) + '">'
      + '      <div class="fz-sch-detail-block-head">'
      + '        <h3>' + esc(t('beasiswa.audit.section-title')) + '</h3>'
      + '        <b class="fz-sch-detail-score">' + audit.score + '/100</b>'
      + '      </div>'
      + '      <div class="fz-sch-compact-pillars">' + compactPillarsHtml + '</div>'
      + '    </section>'
      + '    <section class="fz-sch-detail-block">'
      + '      <h3>' + esc(t('beasiswa.v9.sheet-overview')) + '</h3>'
      + '      <p class="fz-sch-detail-prose">' + esc(itemCopyText(item, 'desc')) + '</p>'
      + '      <p class="fz-sch-detail-prose">' + esc(itemCopyText(item, 'req')) + '</p>'
      +        (tipText ? '<div class="fz-sch-tip-callout"><strong>' + esc(t('beasiswa.tips.card-label')) + '</strong> <span>' + esc(tipText) + '</span></div>' : '')
      + '    </section>'
      + '  </div>'
      + '  <div class="fz-sch-sheet-foot is-split">'
      + '    <button type="button" class="fz-sch-pin-btn fz-plain' + (isPinned ? ' is-pinned' : '') + '" data-sch-pin-target="' + esc(item.id) + '" data-testid="sch-pin-' + esc(item.id) + '">'
      +        (isPinned ? '✓ ' + esc(t('beasiswa.study.pinned-btn')) : '◎ ' + esc(t('beasiswa.study.pin-btn')))
      + '    </button>'
      + '    <a class="fz-sch-official-cta" href="' + esc(item.officialUrl) + '" target="_blank" rel="noopener noreferrer">'
      + '      <span>' + esc(t('beasiswa.meta.official-cta')) + '</span>'
      + '      <span class="fz-sch-cta-orb" aria-hidden="true">↗</span>'
      + '    </a>'
      + '  </div>'
      + '</aside>'
      + '</div>';
  }

  var _hubComputeCache = { sig: '', data: null };

  function computeHubReadinessAndAudits(feed, profile, now) {
    var stAns = 0;
    try {
      var liveSt = root && typeof root.__getFiezelState === 'function' ? root.__getFiezelState() : null;
      stAns = liveSt ? Number(liveSt.totalAnswered || 0) : 0;
    } catch (_) {}
    var feedSig = String((feed && (feed.lastSyncedAt || feed.updatedAt)) || '') + ':' + ((feed && feed.items && feed.items.length) || 0);
    var sig = feedSig + '|' + JSON.stringify(profile || {}) + '|' + stAns + '|' + Math.floor(now / 25000);
    if (_hubComputeCache.data && _hubComputeCache.sig === sig) {
      return _hubComputeCache.data;
    }
    var snapshot = {};
    var evidence = null;
    try { if (root && typeof root.buildLearningSnapshot === 'function') snapshot = root.buildLearningSnapshot(); } catch (_) {}
    try { if (root && typeof root.buildLearnerEvidenceModel === 'function') evidence = root.buildLearnerEvidenceModel(now); } catch (_) {}

    var enBridge = buildReadinessBridge({ languageTrack: 'en', recommendedActions: ['reading', 'grammar', 'chat'] }, { snapshot: Object.keys(snapshot || {}).length ? snapshot : null, evidence: evidence, now: now });
    var jaBridge = buildReadinessBridge({ languageTrack: 'ja', recommendedActions: ['kana', 'vocab', 'chat'] }, { now: now });
    var zhBridge = buildReadinessBridge({ languageTrack: 'zh', recommendedActions: ['zh_pinyin', 'vocab', 'chat'] }, { now: now });

    var auditsById = {};
    (feed && Array.isArray(feed.items) ? feed.items : []).forEach(function (it) {
      var preBridge = it.languageTrack === 'ja' ? jaBridge : (it.languageTrack === 'zh' ? zhBridge : enBridge);
      auditsById[it.id] = evaluateDetailedEligibility(it, profile, { precomputedBridge: preBridge, now: now });
    });

    var computed = { sig: sig, enBridge: enBridge, jaBridge: jaBridge, zhBridge: zhBridge, auditsById: auditsById };
    _hubComputeCache = { sig: sig, data: computed };
    return computed;
  }

  var _hubMarkupCache = { sig: '', html: '' };

  function buildHubPortalMarkup(nowMs) {
    var now = Number.isFinite(nowMs) ? nowMs : Date.now();
    var feed = loadCachedFeed(now);
    var profile = loadProfile();
    var allPortals = feed.sources || DEFAULT_SOURCES;
    var selectedPortal = activeSourceId !== 'all'
      ? (allPortals.filter(function (s) { return s.id === activeSourceId; })[0] || null)
      : null;
    if (activeSourceId !== 'all' && !selectedPortal) {
      activeSourceId = 'all';
    }

    var precomp = computeHubReadinessAndAudits(feed, profile, now);
    var locSig = '';
    try { locSig = (root && root.FiezelI18n && typeof root.FiezelI18n.getLocale === 'function') ? root.FiezelI18n.getLocale() : ''; } catch (_) {}
    var markupSig = precomp.sig + '|' + activeTabFilter + '|' + activeSourceId + '|' + activeSheet + '|' + activeDetailId + '|' + locSig;
    if (_hubMarkupCache.html && _hubMarkupCache.sig === markupSig) {
      return _hubMarkupCache.html;
    }

    var enBridge = precomp.enBridge;
    var jaBridge = precomp.jaBridge;
    var zhBridge = precomp.zhBridge;
    var auditsById = precomp.auditsById;

    var gapFiltered = feed.items.filter(function (it) {
      if (profile.noGapOnly && it.requiresGapYear) return false;
      return true;
    });

    var baseFiltered = selectedPortal
      ? gapFiltered.filter(function (it) { return itemMatchesPortal(it, selectedPortal); })
      : gapFiltered;

    var countAll = baseFiltered.length;
    var countSma = baseFiltered.filter(function (it) { return !isS1Program(it); }).length;
    var countS1 = baseFiltered.filter(function (it) { return isS1Program(it) || it.id === 'bim-persiapan'; }).length;
    var countOpen = baseFiltered.filter(function (it) {
      var s = it.window.status;
      return s === 'open' || s === 'closing_soon' || s === 'opening_soon';
    }).length;
    var countEn = baseFiltered.filter(function (it) { return it.languageTrack === 'en'; }).length;
    var countJa = baseFiltered.filter(function (it) { return it.languageTrack === 'ja'; }).length;
    var countZh = baseFiltered.filter(function (it) { return it.languageTrack === 'zh'; }).length;

    var visibleItems = baseFiltered.filter(function (it) {
      if (activeTabFilter === 'sma') return !isS1Program(it);
      if (activeTabFilter === 's1') return isS1Program(it) || it.id === 'bim-persiapan';
      if (activeTabFilter === 'open') {
        var s = it.window.status;
        return s === 'open' || s === 'closing_soon' || s === 'opening_soon';
      }
      if (activeTabFilter === 'en') return it.languageTrack === 'en';
      if (activeTabFilter === 'ja') return it.languageTrack === 'ja';
      if (activeTabFilter === 'zh') return it.languageTrack === 'zh';
      return true;
    });

    var enRatio = enBridge.totalCount > 0 ? Math.min(100, Math.round((Number(enBridge.metCount || 0) / Number(enBridge.totalCount)) * 100)) : 0;
    var jaKanaVal = Number(jaBridge.kanaCount || 0);
    var jaRatio = Math.min(100, Math.round((jaKanaVal / 92) * 100));
    var zhUnitsVal = Number(zhBridge.practicedUnits || 0);
    var zhRatio = Math.min(100, Math.round((zhUnitsVal / 20) * 100));

    var activeTargetBundle = getTargetScholarship(now);
    var portalActiveTargetHtml = activeTargetBundle ? renderActiveTargetCardHtml(activeTargetBundle, 'portal') : '';

    var profileBtnText = t('beasiswa.v9.profile-btn', {
      grade: profile.grade === 12 ? '12/S1' : String(profile.grade),
      gpa: profile.gpa != null ? String(profile.gpa) : '—'
    });
    var sitesBtnText = selectedPortal
      ? (selectedPortal.domain || selectedPortal.label)
      : t('beasiswa.v9.sites-btn', { n: allPortals.length });

    var activePortalStrip = selectedPortal
      ? '<div class="fz-sch-portal-chip-bar" data-testid="sch-active-portal-banner">'
        + '<span>' + esc(selectedPortal.label || selectedPortal.domain) + '</span>'
        + '<div class="fz-sch-portal-chip-actions">'
        + '  <a href="' + esc(selectedPortal.url) + '" target="_blank" rel="noopener noreferrer">' + esc(t('beasiswa.radar.open-site')) + ' ↗</a>'
        + '  <button type="button" class="fz-plain" data-sch-source-id="all">✕</button>'
        + '</div>'
        + '</div>'
      : '';

    var mainBodyHtml = '';
    if (activeTabFilter === 'tips') {
      mainBodyHtml = renderTipsPlaybookMarkup(profile);
    } else if (visibleItems.length === 0) {
      mainBodyHtml = '<div class="fz-sch-empty" data-testid="sch-empty-state"><p>' + esc(t('beasiswa.empty')) + '</p></div>';
    } else {
      var cardsHtml = visibleItems.map(function (item, cIdx) {
        var audit = auditsById[item.id] || evaluateDetailedEligibility(item, profile, { now: now });
        var elig = audit.elig;
        var presc = buildStudyPrescription(item);
        var firstStep = presc.steps[0] || { act: 'reading', track: presc.track };
        var isPinnedTarget = profile.targetScholarshipId === item.id;
        var levelTag = isS1Program(item)
          ? t('beasiswa.v9.tab-s1')
          : t('beasiswa.audit.p-grade-val', { grade: (Array.isArray(item.targetGrades) ? item.targetGrades.join('–') : '10–11') });
        var langShort = shortLangChipText(item);

        var fitClass = 'is-neutral';
        var fitLabel = t('beasiswa.v9.fit-check');
        if (elig.code === 'prep_s1' || elig.code === 'prep_grade_11') {
          fitClass = 'is-prep';
          fitLabel = t('beasiswa.v9.fit-prep');
        } else if (audit.hardEligible) {
          fitClass = audit.score >= 78 ? 'is-ok' : 'is-mid';
          fitLabel = t('beasiswa.v9.fit-match', { score: audit.score });
        }

        var countryShort = item.countryCode === 'GLOBAL' ? 'INTL' : item.countryCode;

        return '<article class="fz-sch-card' + (!audit.hardEligible && elig.code !== 'prep_s1' ? ' is-muted-card' : '') + (isPinnedTarget ? ' is-pinned-card' : '') + '" style="--sch-idx:' + Math.min(cIdx, 7) + '" data-sch-card-open="' + esc(item.id) + '" data-testid="sch-card-' + esc(item.id) + '">'
          + '<div class="fz-sch-card-inner">'
          + '  <div class="fz-sch-card-top">'
          + '    <span class="fz-sch-card-origin">' + esc(countryShort) + ' · ' + esc(presc.languageLabel) + '</span>'
          +      statusSignalMarkup(item.window)
          + '  </div>'
          + '  <div class="fz-sch-card-body">'
          + '    <h3 class="fz-sch-card-title">' + esc(item.shortTitle || item.title) + '</h3>'
          + '    <p class="fz-sch-card-org">' + esc(item.organizer) + '</p>'
          + '  </div>'
          + '  <div class="fz-sch-card-chips">'
          + '    <span class="fz-sch-micro-chip">' + esc(levelTag) + '</span>'
          + '    <span class="fz-sch-micro-chip">' + esc(langShort) + '</span>'
          + '    <span class="fz-sch-micro-chip ' + fitClass + '" data-testid="sch-score-' + esc(item.id) + '">' + esc(fitLabel) + '</span>'
          + '  </div>'
          + '  <div class="fz-sch-card-foot">'
          + '    <button type="button" class="fz-sch-detail-link fz-plain" data-sch-open-detail="' + esc(item.id) + '" data-testid="sch-detail-btn-' + esc(item.id) + '">' + esc(t('beasiswa.v9.detail-btn')) + '</button>'
          + '    <button type="button" class="fz-sch-train-pill fz-plain" data-sch-act="' + esc(firstStep.act) + '" data-sch-track="' + esc(presc.track) + '" data-sch-prog="' + esc(item.id) + '" data-testid="sch-train-' + esc(item.id) + '">'
          + '      <span>' + esc(shortTrainCtaLabel(presc.track)) + '</span>'
          + '      <i aria-hidden="true">→</i>'
          + '    </button>'
          + '  </div>'
          + '</div>'
          + '</article>';
      }).join('');
      mainBodyHtml = '<div class="fz-sch-gallery" data-testid="sch-gallery">' + cardsHtml + '</div>';
    }

    var sheetOverlayHtml = '';
    if (activeSheet === 'profile') {
      sheetOverlayHtml = renderProfileSheetMarkup(profile);
    } else if (activeSheet === 'portals') {
      sheetOverlayHtml = renderPortalsSheetMarkup(allPortals, gapFiltered);
    } else if (activeSheet === 'detail' && activeDetailId) {
      var detailItem = feed.items.filter(function (x) { return x.id === activeDetailId; })[0] || null;
      if (detailItem) {
        sheetOverlayHtml = renderDetailSheetMarkup(detailItem, auditsById[detailItem.id], profile);
      }
    }

    var fullHtml = '<section class="fade fz-sch-portal" data-testid="scholarship-radar-view">'
      + '<header class="fz-sch-topbar">'
      + '  <div class="fz-sch-topbar-left">'
      + '    <span class="fz-sch-page-count"><i class="fz-sch-live-dot" aria-hidden="true"></i>' + esc(t('beasiswa.v9.sub-count', { n: countAll })) + '</span>'
      + '  </div>'
      + '  <div class="fz-sch-topbar-actions">'
      + '    <button type="button" class="fz-sch-ctrl-pill fz-plain" data-sch-open-sheet="profile" data-testid="sch-open-profile">'
      + '      <span>' + esc(profileBtnText) + '</span><i aria-hidden="true">▾</i>'
      + '    </button>'
      + '    <button type="button" class="fz-sch-ctrl-pill fz-plain' + (selectedPortal ? ' is-filtered' : '') + '" data-sch-open-sheet="portals" data-testid="sch-open-portals">'
      + '      <span>' + esc(sitesBtnText) + '</span><i aria-hidden="true">▾</i>'
      + '    </button>'
      + '  </div>'
      + '</header>'
      + '<div class="fz-sch-lang-bar" data-testid="sch-readiness-rail">'
      + '  <button type="button" class="fz-sch-lang-pill fz-plain" data-sch-act="reading" data-sch-track="en">'
      + '    <span class="fz-sch-lang-code">EN</span>'
      + '    <span class="fz-sch-lang-name">' + esc(t('beasiswa.v9.tab-en')) + '</span>'
      + '    <span class="fz-sch-lang-val">' + esc(String(enBridge.metCount || 0) + '/' + String(enBridge.totalCount || 5)) + '</span>'
      + '    <span class="fz-sch-lang-mini"><i style="width:' + enRatio + '%"></i></span>'
      + '  </button>'
      + '  <button type="button" class="fz-sch-lang-pill fz-plain" data-sch-act="kana" data-sch-track="ja">'
      + '    <span class="fz-sch-lang-code">JA</span>'
      + '    <span class="fz-sch-lang-name">' + esc(t('beasiswa.v9.tab-ja')) + '</span>'
      + '    <span class="fz-sch-lang-val">' + esc(String(jaKanaVal)) + ' Kana</span>'
      + '    <span class="fz-sch-lang-mini"><i style="width:' + jaRatio + '%"></i></span>'
      + '  </button>'
      + '  <button type="button" class="fz-sch-lang-pill fz-plain" data-sch-act="zh_pinyin" data-sch-track="zh">'
      + '    <span class="fz-sch-lang-code">ZH</span>'
      + '    <span class="fz-sch-lang-name">' + esc(t('beasiswa.v9.tab-zh')) + '</span>'
      + '    <span class="fz-sch-lang-val">' + esc(t('beasiswa.readiness.zh-badge', { n: Number(zhBridge.vocabCount || 0) })) + '</span>'
      + '    <span class="fz-sch-lang-mini"><i style="width:' + zhRatio + '%"></i></span>'
      + '  </button>'
      + '</div>'
      +  portalActiveTargetHtml
      +  activePortalStrip
      + '<div class="fz-sch-filter-bar" role="tablist">'
      + '  <button type="button" role="tab" aria-selected="' + (activeTabFilter === 'all' ? 'true' : 'false') + '" class="fz-sch-filter-btn fz-plain' + (activeTabFilter === 'all' ? ' is-active' : '') + '" data-sch-tab="all">' + esc(t('beasiswa.v9.tab-all')) + ' <em>' + countAll + '</em></button>'
      + '  <button type="button" role="tab" aria-selected="' + (activeTabFilter === 'sma' ? 'true' : 'false') + '" class="fz-sch-filter-btn fz-plain' + (activeTabFilter === 'sma' ? ' is-active' : '') + '" data-sch-tab="sma" data-testid="sch-tab-sma">' + esc(t('beasiswa.v9.tab-sma')) + ' <em>' + countSma + '</em></button>'
      + '  <button type="button" role="tab" aria-selected="' + (activeTabFilter === 's1' ? 'true' : 'false') + '" class="fz-sch-filter-btn fz-plain' + (activeTabFilter === 's1' ? ' is-active' : '') + '" data-sch-tab="s1" data-testid="sch-tab-s1">' + esc(t('beasiswa.v9.tab-s1')) + ' <em>' + countS1 + '</em></button>'
      + '  <button type="button" role="tab" aria-selected="' + (activeTabFilter === 'open' ? 'true' : 'false') + '" class="fz-sch-filter-btn fz-plain' + (activeTabFilter === 'open' ? ' is-active' : '') + '" data-sch-tab="open">' + esc(t('beasiswa.v9.tab-open')) + ' <em>' + countOpen + '</em></button>'
      + '  <button type="button" role="tab" aria-selected="' + (activeTabFilter === 'en' ? 'true' : 'false') + '" class="fz-sch-filter-btn fz-plain' + (activeTabFilter === 'en' ? ' is-active' : '') + '" data-sch-tab="en">' + esc(t('beasiswa.v9.tab-en')) + ' <em>' + countEn + '</em></button>'
      + '  <button type="button" role="tab" aria-selected="' + (activeTabFilter === 'ja' ? 'true' : 'false') + '" class="fz-sch-filter-btn fz-plain' + (activeTabFilter === 'ja' ? ' is-active' : '') + '" data-sch-tab="ja">' + esc(t('beasiswa.v9.tab-ja')) + ' <em>' + countJa + '</em></button>'
      + '  <button type="button" role="tab" aria-selected="' + (activeTabFilter === 'zh' ? 'true' : 'false') + '" class="fz-sch-filter-btn fz-plain' + (activeTabFilter === 'zh' ? ' is-active' : '') + '" data-sch-tab="zh" data-testid="sch-tab-zh">' + esc(t('beasiswa.v9.tab-zh')) + ' <em>' + countZh + '</em></button>'
      + '  <button type="button" role="tab" aria-selected="' + (activeTabFilter === 'tips' ? 'true' : 'false') + '" class="fz-sch-filter-btn is-tips-tab fz-plain' + (activeTabFilter === 'tips' ? ' is-active' : '') + '" data-sch-tab="tips" data-testid="sch-tab-tips">' + esc(t('beasiswa.v9.tab-tips')) + '</button>'
      + '</div>'
      +  mainBodyHtml
      +  sheetOverlayHtml
      + '</section>';

    _hubMarkupCache = { sig: markupSig, html: fullHtml };
    return fullHtml;
  }

  function renderHubInto(container, nowMs) {
    if (!container) return;
    container.innerHTML = buildHubPortalMarkup(nowMs);
    bindHubEvents(container);
  }

  function bindHubEvents(container) {
    container.querySelectorAll('[data-sch-open-sheet]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var kind = btn.getAttribute('data-sch-open-sheet') || '';
        activeSheet = activeSheet === kind ? '' : kind;
        renderHubInto(container, Date.now());
      });
    });
    container.querySelectorAll('[data-sch-close-sheet]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        activeSheet = '';
        renderHubInto(container, Date.now());
      });
    });
    container.querySelectorAll('[data-sch-backdrop]').forEach(function (bd) {
      bd.addEventListener('click', function (ev) {
        if (ev.target === bd) {
          activeSheet = '';
          renderHubInto(container, Date.now());
        }
      });
    });
    container.querySelectorAll('[data-sch-open-detail]').forEach(function (btn) {
      btn.addEventListener('click', function (ev) {
        ev.stopPropagation();
        activeDetailId = btn.getAttribute('data-sch-open-detail') || '';
        activeSheet = activeDetailId ? 'detail' : '';
        renderHubInto(container, Date.now());
      });
    });
    container.querySelectorAll('[data-sch-card-open]').forEach(function (cardEl) {
      cardEl.addEventListener('click', function (ev) {
        if (ev.target && ev.target.closest && ev.target.closest('button, a')) return;
        activeDetailId = cardEl.getAttribute('data-sch-card-open') || '';
        activeSheet = activeDetailId ? 'detail' : '';
        renderHubInto(container, Date.now());
      });
    });
    container.querySelectorAll('[data-sch-source-id]').forEach(function (srcBtn) {
      srcBtn.addEventListener('click', function () {
        var nextId = srcBtn.getAttribute('data-sch-source-id') || 'all';
        activeSourceId = (activeSourceId === nextId && nextId !== 'all') ? 'all' : nextId;
        activeSheet = '';
        renderHubInto(container, Date.now());
      });
    });
    container.querySelectorAll('[data-sch-grade]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        saveProfile({ grade: Number(btn.getAttribute('data-sch-grade')) });
        renderHubInto(container, Date.now());
      });
    });
    var daySel = container.querySelector('#fzSchDobDay');
    if (daySel) {
      daySel.addEventListener('change', function () {
        saveProfile({ birthDay: daySel.value ? Number(daySel.value) : null });
        renderHubInto(container, Date.now());
      });
    }
    var monthSel = container.querySelector('#fzSchDobMonth');
    if (monthSel) {
      monthSel.addEventListener('change', function () {
        saveProfile({ birthMonth: monthSel.value ? Number(monthSel.value) : null });
        renderHubInto(container, Date.now());
      });
    }
    var yearSel = container.querySelector('#fzSchDobYear');
    if (yearSel) {
      yearSel.addEventListener('change', function () {
        saveProfile({ birthYear: yearSel.value ? Number(yearSel.value) : null });
        renderHubInto(container, Date.now());
      });
    }
    var gpaSel = container.querySelector('#fzSchGpa');
    if (gpaSel) {
      gpaSel.addEventListener('change', function () {
        saveProfile({ gpa: gpaSel.value ? Number(gpaSel.value) : null });
        renderHubInto(container, Date.now());
      });
    }
    var trackSelEl = container.querySelector('#fzSchTrackRecord');
    if (trackSelEl) {
      trackSelEl.addEventListener('change', function () {
        saveProfile({ trackRecord: trackSelEl.value });
        renderHubInto(container, Date.now());
      });
    }
    var schoolSelEl = container.querySelector('#fzSchSchoolType');
    if (schoolSelEl) {
      schoolSelEl.addEventListener('change', function () {
        saveProfile({ schoolType: schoolSelEl.value });
        renderHubInto(container, Date.now());
      });
    }
    var genderSel = container.querySelector('#fzSchGender');
    if (genderSel) {
      genderSel.addEventListener('change', function () {
        saveProfile({ gender: genderSel.value });
        renderHubInto(container, Date.now());
      });
    }
    var noGapChk = container.querySelector('#fzSchNoGapToggle');
    if (noGapChk) {
      noGapChk.addEventListener('change', function () {
        saveProfile({ noGapOnly: !!noGapChk.checked });
        renderHubInto(container, Date.now());
      });
    }
    container.querySelectorAll('[data-sch-tab]').forEach(function (tabBtn) {
      tabBtn.addEventListener('click', function () {
        activeTabFilter = tabBtn.getAttribute('data-sch-tab') || 'all';
        renderHubInto(container, Date.now());
      });
    });
    container.querySelectorAll('[data-sch-pin-target]').forEach(function (pinBtn) {
      pinBtn.addEventListener('click', function (ev) {
        ev.stopPropagation();
        var progId = pinBtn.getAttribute('data-sch-pin-target') || '';
        var curProf = loadProfile();
        var nextId = curProf.targetScholarshipId === progId ? '' : progId;
        setTargetScholarship(nextId);
        renderHubInto(container, Date.now());
      });
    });
    container.querySelectorAll('[data-sch-unpin]').forEach(function (unpinBtn) {
      unpinBtn.addEventListener('click', function () {
        setTargetScholarship('');
        renderHubInto(container, Date.now());
      });
    });
    container.querySelectorAll('[data-sch-act]').forEach(function (actBtn) {
      actBtn.addEventListener('click', function (ev) {
        ev.stopPropagation();
        triggerPracticeAction(
          actBtn.getAttribute('data-sch-act'),
          actBtn.getAttribute('data-sch-track'),
          actBtn.getAttribute('data-sch-prog') || ''
        );
      });
    });
  }

  function mount(container, nowMs) {
    mountedHost = container;
    renderHubInto(container, Number.isFinite(nowMs) ? nowMs : Date.now());
    scheduleIdleSync();
  }

  function unmount() {
    mountedHost = null;
    activeSheet = '';
  }

  return {
    SCHEMA: SCHEMA,
    PROFILE_KEY: PROFILE_KEY,
    ONBOARDING_KEY: ONBOARDING_KEY,
    CACHE_KEY: CACHE_KEY,
    CUSTOM_KEY: CUSTOM_KEY,
    NOTIFIED_KEY: NOTIFIED_KEY,
    DEFAULT_SOURCES: DEFAULT_SOURCES,
    FALLBACK_PROGRAMS: FALLBACK_PROGRAMS,
    TIPS_PLAYBOOK: TIPS_PLAYBOOK,
    validatePublicUrl: validatePublicUrl,
    loadProfile: loadProfile,
    saveProfile: saveProfile,
    setTargetScholarship: setTargetScholarship,
    getTargetScholarship: getTargetScholarship,
    openDetail: openDetail,
    syncFromOnboarding: syncFromOnboarding,
    inspectAndAddWebsite: inspectAndAddWebsite,
    addManualScholarship: addManualScholarship,
    removeCustomItem: removeCustomItem,
    removeCustomSource: removeCustomSource,
    resolveWindow: resolveWindow,
    resolveBirthBounds: resolveBirthBounds,
    hydrateFeed: hydrateFeed,
    evaluateEligibility: evaluateEligibility,
    evaluateDetailedEligibility: evaluateDetailedEligibility,
    buildReadinessBridge: buildReadinessBridge,
    buildStudyPrescription: buildStudyPrescription,
    resolveSafeRouteForLang: resolveSafeRouteForLang,
    triggerPracticeAction: triggerPracticeAction,
    activeStudyBannerMarkup: activeStudyBannerMarkup,
    launchFromBanner: launchFromBanner,
    clearTargetAndRefresh: clearTargetAndRefresh,
    reconcileInboxAlerts: reconcileInboxAlerts,
    loadCachedFeed: loadCachedFeed,
    syncFeed: syncFeed,
    scheduleIdleSync: scheduleIdleSync,
    mount: mount,
    unmount: unmount
  };
});
