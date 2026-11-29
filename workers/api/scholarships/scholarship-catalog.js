/**
 * workers/api/scholarships/scholarship-catalog.js
 *
 * Katalog kanon terstruktur beasiswa luar negeri khusus pelajar SMA aktif Indonesia
 * (Kelas 10 & Kelas 11) + kalkulator deterministik jendela pembukaan & batas usia.
 *
 * PRINSIP KEJUJURAN DATA (ZERO HALLUCINATION):
 *   1. Setiap entri WAJIB menunjuk URL pengumuman resmi ber-HTTPS.
 *   2. Pemindai harian hanya memperbarui tanggal bila teks halaman resmi benar-benar
 *      memuat pola tanggal yang sah; bila situs gagal diakses atau terhalang proteksi,
 *      jadwal kanon terakhir dipertahankan dengan verificationStatus: 'manual_check_advised'.
 *   3. Seluruh perhitungan menerima `nowMs` eksplisit agar deterministik di gerbang uji.
 */

export const SCHOLARSHIP_FEED_SCHEMA = 'fiezel-scholarships-feed-v1';
export const SCHOLARSHIP_KV_KEY = 'scholarships:feed:v1';

export const SMA_SCHOLARSHIP_CATALOG = Object.freeze([
  Object.freeze({
    id: 'uwc-id',
    title: 'United World Colleges (UWC) Scholarship',
    shortTitle: 'UWC International IB',
    organizer: 'UWC Indonesia National Committee',
    countryCode: 'GLOBAL',
    category: 'boarding_ib',
    fundingType: 'need_based_full',
    languageTrack: 'en',
    targetGrades: Object.freeze([10, 11]),
    requiresGapYear: true,
    nonAcceleratedOnly: false,
    noHomeschool: false,
    minGpa: 80,
    genderRule: 'any',
    durationMonths: 24,
    officialUrl: 'https://www.id.uwc.org',
    recommendedActions: Object.freeze(['reading', 'writing', 'chat']),
    ageRule: Object.freeze({
      kind: 'age_at_entry',
      minYears: 16,
      maxYears: 19,
      entryMonth: 7,
      entryDay: 1,
      entryYearOffsetFromClose: 1
    }),
    windowRule: Object.freeze({
      openMonth: 11,
      openDay: 1,
      closeMonth: 11,
      closeDay: 30
    })
  }),
  Object.freeze({
    id: 'techgirls-usa',
    title: 'TechGirls Summer Exchange Program (USA)',
    shortTitle: 'TechGirls STEM USA',
    organizer: 'U.S. Department of State & Legacy International',
    countryCode: 'US',
    category: 'summer_program',
    fundingType: 'fully_funded',
    languageTrack: 'en',
    targetGrades: Object.freeze([10, 11]),
    requiresGapYear: false,
    nonAcceleratedOnly: false,
    noHomeschool: false,
    minGpa: 80,
    genderRule: 'female',
    durationMonths: 1,
    officialUrl: 'https://techgirlsglobal.org',
    recommendedActions: Object.freeze(['chat', 'writing', 'reading']),
    ageRule: Object.freeze({
      kind: 'age_at_entry',
      minYears: 15,
      maxYears: 17,
      entryMonth: 7,
      entryDay: 10,
      entryYearOffsetFromClose: 1
    }),
    windowRule: Object.freeze({
      openMonth: 10,
      openDay: 15,
      closeMonth: 12,
      closeDay: 12
    })
  }),
  Object.freeze({
    id: 'yygs-yale',
    title: 'Yale Young Global Scholars (YYGS)',
    shortTitle: 'YYGS Yale University',
    organizer: 'Yale University',
    countryCode: 'US',
    category: 'summer_program',
    fundingType: 'need_based_full',
    languageTrack: 'en',
    targetGrades: Object.freeze([10, 11]),
    requiresGapYear: false,
    nonAcceleratedOnly: false,
    noHomeschool: false,
    minGpa: 85,
    genderRule: 'any',
    durationMonths: 0.5,
    officialUrl: 'https://globalscholars.yale.edu',
    recommendedActions: Object.freeze(['reading', 'writing', 'grammar']),
    ageRule: Object.freeze({
      kind: 'age_at_entry',
      minYears: 16,
      maxYears: 18,
      entryMonth: 7,
      entryDay: 19,
      entryYearOffsetFromClose: 0
    }),
    windowRule: Object.freeze({
      openMonth: 9,
      openDay: 15,
      closeMonth: 1,
      closeDay: 10
    })
  }),
  Object.freeze({
    id: 'seaylp-usa',
    title: 'Southeast Asia Youth Leadership Program (SEAYLP)',
    shortTitle: 'SEAYLP Leadership USA',
    organizer: 'U.S. Embassy Jakarta & Northern Illinois University',
    countryCode: 'US',
    category: 'summer_program',
    fundingType: 'fully_funded',
    languageTrack: 'en',
    targetGrades: Object.freeze([10, 11]),
    requiresGapYear: false,
    nonAcceleratedOnly: false,
    noHomeschool: false,
    minGpa: 80,
    genderRule: 'any',
    durationMonths: 1,
    officialUrl: 'https://id.usembassy.gov/education-culture/exchange-programs/',
    recommendedActions: Object.freeze(['chat', 'speaking', 'writing']),
    ageRule: Object.freeze({
      kind: 'age_at_entry',
      minYears: 15,
      maxYears: 17,
      entryMonth: 4,
      entryDay: 1,
      entryYearOffsetFromClose: 0
    }),
    windowRule: Object.freeze({
      openMonth: 12,
      openDay: 10,
      closeMonth: 1,
      closeDay: 25
    })
  }),
  Object.freeze({
    id: 'asia-kakehashi',
    title: 'Asia Kakehashi Project+ (MEXT High School Japan)',
    shortTitle: 'Asia Kakehashi Jepang',
    organizer: 'MEXT Jepang & Yayasan Bina Antarbudaya (AFS)',
    countryCode: 'JP',
    category: 'exchange_semester',
    fundingType: 'fully_funded',
    languageTrack: 'ja',
    targetGrades: Object.freeze([10, 11]),
    requiresGapYear: true,
    nonAcceleratedOnly: false,
    noHomeschool: false,
    minGpa: 80,
    genderRule: 'any',
    durationMonths: 6,
    officialUrl: 'https://bina-antarbudaya.or.id',
    recommendedActions: Object.freeze(['kana', 'vocab', 'chat']),
    ageRule: Object.freeze({
      kind: 'age_at_entry',
      minYears: 15,
      maxYears: 18,
      entryMonth: 8,
      entryDay: 1,
      entryYearOffsetFromClose: 0
    }),
    windowRule: Object.freeze({
      openMonth: 2,
      openDay: 1,
      closeMonth: 3,
      closeDay: 31
    })
  }),
  Object.freeze({
    id: 'bim-persiapan',
    title: 'Beasiswa Indonesia Maju (BIM) Persiapan S1 Luar Negeri',
    shortTitle: 'BIM Persiapan S1 LN',
    organizer: 'Puspresnas & Kemdiktisaintek RI',
    countryCode: 'GLOBAL',
    category: 'college_prep',
    fundingType: 'fully_funded',
    languageTrack: 'en',
    targetGrades: Object.freeze([11]),
    requiresGapYear: false,
    nonAcceleratedOnly: false,
    noHomeschool: false,
    minGpa: 85,
    genderRule: 'any',
    durationMonths: 18,
    officialUrl: 'https://bim.kemdiktisaintek.go.id',
    recommendedActions: Object.freeze(['reading', 'grammar', 'writing']),
    ageRule: Object.freeze({
      kind: 'grade_bound_only',
      minYears: 14,
      maxYears: 19,
      entryMonth: 9,
      entryDay: 1,
      entryYearOffsetFromClose: 0
    }),
    windowRule: Object.freeze({
      openMonth: 5,
      openDay: 1,
      closeMonth: 6,
      closeDay: 15
    })
  }),
  Object.freeze({
    id: 'kl-yes-flex',
    title: 'KL-YES & FLEX Global Exchange (USA 1 Tahun)',
    shortTitle: 'KL-YES / FLEX USA',
    organizer: 'U.S. Department of State & Yayasan Bina Antarbudaya',
    countryCode: 'US',
    category: 'exchange_year',
    fundingType: 'fully_funded',
    languageTrack: 'en',
    targetGrades: Object.freeze([10, 11]),
    requiresGapYear: true,
    nonAcceleratedOnly: true,
    noHomeschool: true,
    minGpa: 80,
    genderRule: 'any',
    durationMonths: 10,
    officialUrl: 'https://seleksibinaantarbudaya.or.id',
    recommendedActions: Object.freeze(['chat', 'grammar', 'reading']),
    ageRule: Object.freeze({
      kind: 'j1_birth_window',
      // Untuk keberangkatan Agustus tahun (closeYear + 1), rentang lahir bergeser
      // proporsional dari acuan resmi keberangkatan Agustus 2027 (15 Jan 2010 - 1 Agt 2011).
      baseCloseYear: 2026,
      baseMinBirthIso: '2010-01-15',
      baseMaxBirthIso: '2011-08-01'
    }),
    windowRule: Object.freeze({
      openMonth: 8,
      openDay: 25,
      closeMonth: 10,
      closeDay: 27
    })
  }),
  Object.freeze({
    id: 'jenesys-jp',
    title: 'JENESYS High School Cultural Exchange (Jepang)',
    shortTitle: 'JENESYS SMA Jepang',
    organizer: 'Kementerian Luar Negeri Jepang (MOFA) & JICE',
    countryCode: 'JP',
    category: 'summer_program',
    fundingType: 'fully_funded',
    languageTrack: 'ja',
    targetGrades: Object.freeze([10, 11]),
    requiresGapYear: false,
    nonAcceleratedOnly: false,
    noHomeschool: false,
    minGpa: 80,
    genderRule: 'any',
    durationMonths: 0.5,
    officialUrl: 'https://www.id.emb-japan.go.jp/itprtop_id/index.html',
    recommendedActions: Object.freeze(['kana', 'vocab', 'chat']),
    ageRule: Object.freeze({
      kind: 'age_at_entry',
      minYears: 15,
      maxYears: 18,
      entryMonth: 11,
      entryDay: 1,
      entryYearOffsetFromClose: 0
    }),
    windowRule: Object.freeze({
      openMonth: 9,
      openDay: 1,
      closeMonth: 10,
      closeDay: 20
    })
  }),
  Object.freeze({
    id: 'sakura-science-jp',
    title: 'JST Sakura Science High School Program (SSHP Jepang)',
    shortTitle: 'Sakura Science Jepang',
    organizer: 'Japan Science and Technology Agency (JST) & Kemendikdasmen',
    countryCode: 'JP',
    category: 'summer_program',
    fundingType: 'fully_funded',
    languageTrack: 'ja',
    targetGrades: Object.freeze([10, 11]),
    requiresGapYear: false,
    nonAcceleratedOnly: false,
    noHomeschool: false,
    minGpa: 85,
    genderRule: 'any',
    durationMonths: 0.3,
    officialUrl: 'https://ssp.jst.go.jp/EN/',
    recommendedActions: Object.freeze(['kana', 'vocab', 'reading']),
    ageRule: Object.freeze({
      kind: 'age_at_entry',
      minYears: 15,
      maxYears: 18,
      entryMonth: 5,
      entryDay: 1,
      entryYearOffsetFromClose: 0
    }),
    windowRule: Object.freeze({
      openMonth: 1,
      openDay: 15,
      closeMonth: 3,
      closeDay: 10
    })
  }),
  Object.freeze({
    id: 'afs-stem-global',
    title: 'AFS Global STEM Accelerators Scholarship',
    shortTitle: 'AFS Global STEM',
    organizer: 'AFS Intercultural Programs & University of Pennsylvania CSIS',
    countryCode: 'GLOBAL',
    category: 'summer_program',
    fundingType: 'fully_funded',
    languageTrack: 'en',
    targetGrades: Object.freeze([10, 11]),
    requiresGapYear: false,
    nonAcceleratedOnly: false,
    noHomeschool: false,
    minGpa: 80,
    genderRule: 'female',
    durationMonths: 3,
    officialUrl: 'https://afs.org/global-stem/',
    recommendedActions: Object.freeze(['reading', 'writing', 'chat']),
    ageRule: Object.freeze({
      kind: 'age_at_entry',
      minYears: 15,
      maxYears: 17,
      entryMonth: 6,
      entryDay: 1,
      entryYearOffsetFromClose: 0
    }),
    windowRule: Object.freeze({
      openMonth: 1,
      openDay: 10,
      closeMonth: 3,
      closeDay: 15
    })
  }),
  Object.freeze({
    id: 'asean-moe-sg',
    title: 'ASEAN Scholarship for Indonesia (MOE Singapore)',
    shortTitle: 'ASEAN Scholarship Singapura',
    organizer: 'Ministry of Education (MOE) Singapore',
    countryCode: 'SG',
    category: 'boarding_ib',
    fundingType: 'fully_funded',
    languageTrack: 'en',
    targetGrades: Object.freeze([10]),
    requiresGapYear: true,
    nonAcceleratedOnly: false,
    noHomeschool: false,
    minGpa: 85,
    genderRule: 'any',
    durationMonths: 24,
    officialUrl: 'https://www.moe.gov.sg/financial-matters/awards-scholarships/asean-scholarship/indonesia',
    recommendedActions: Object.freeze(['reading', 'grammar', 'writing']),
    ageRule: Object.freeze({
      kind: 'age_at_entry',
      minYears: 14,
      maxYears: 16,
      entryMonth: 1,
      entryDay: 2,
      entryYearOffsetFromClose: 1
    }),
    windowRule: Object.freeze({
      openMonth: 2,
      openDay: 15,
      closeMonth: 4,
      closeDay: 25
    })
  }),
  Object.freeze({
    id: 'pasch-goethe-de',
    title: 'PASCH Jugendkurs Youth Summer Scholarship (Jerman)',
    shortTitle: 'PASCH Jugendkurs Jerman',
    organizer: 'Goethe-Institut Indonesien & Kementerian Luar Negeri Jerman',
    countryCode: 'DE',
    category: 'summer_program',
    fundingType: 'fully_funded',
    languageTrack: 'en',
    targetGrades: Object.freeze([10, 11]),
    requiresGapYear: false,
    nonAcceleratedOnly: false,
    noHomeschool: false,
    minGpa: 80,
    genderRule: 'any',
    durationMonths: 0.75,
    officialUrl: 'https://www.goethe.de/ins/id/id/spr/pas.html',
    recommendedActions: Object.freeze(['reading', 'chat', 'writing']),
    ageRule: Object.freeze({
      kind: 'age_at_entry',
      minYears: 15,
      maxYears: 17,
      entryMonth: 7,
      entryDay: 1,
      entryYearOffsetFromClose: 0
    }),
    windowRule: Object.freeze({
      openMonth: 1,
      openDay: 15,
      closeMonth: 3,
      closeDay: 5
    })
  }),
  Object.freeze({
    id: 'garuda-bim-s1',
    title: 'Beasiswa Garuda / BIM S1 Luar Negeri (Kemdiktisaintek & LPDP)',
    shortTitle: 'Beasiswa Garuda S1 LN',
    organizer: 'Kemdiktisaintek RI & Lembaga Pengelola Dana Pendidikan (LPDP)',
    countryCode: 'RI',
    degreeLevel: 's1',
    category: 'undergrad_full',
    fundingType: 'fully_funded',
    languageTrack: 'en',
    targetGrades: Object.freeze([12]),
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
    recommendedActions: Object.freeze(['reading', 'writing', 'grammar']),
    ageRule: Object.freeze({
      kind: 'age_at_entry',
      minYears: 16,
      maxYears: 22,
      entryMonth: 9,
      entryDay: 1,
      entryYearOffsetFromClose: 0
    }),
    windowRule: Object.freeze({
      openMonth: 2,
      openDay: 10,
      closeMonth: 4,
      closeDay: 22
    })
  }),
  Object.freeze({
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
    targetGrades: Object.freeze([12]),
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
    recommendedActions: Object.freeze(['kana', 'vocab', 'reading']),
    ageRule: Object.freeze({
      kind: 'age_at_entry',
      minYears: 17,
      maxYears: 24,
      entryMonth: 4,
      entryDay: 1,
      entryYearOffsetFromClose: 1
    }),
    windowRule: Object.freeze({
      openMonth: 4,
      openDay: 12,
      closeMonth: 5,
      closeDay: 18
    })
  }),
  Object.freeze({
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
    targetGrades: Object.freeze([12]),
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
    recommendedActions: Object.freeze(['reading', 'kana', 'vocab']),
    ageRule: Object.freeze({
      kind: 'age_at_entry',
      minYears: 17,
      maxYears: 19,
      entryMonth: 4,
      entryDay: 1,
      entryYearOffsetFromClose: 0
    }),
    windowRule: Object.freeze({
      openMonth: 1,
      openDay: 15,
      closeMonth: 2,
      closeDay: 21
    })
  }),
  Object.freeze({
    id: 'asean-nus-ntu-s1',
    title: 'ASEAN Undergraduate Scholarship (NUS, NTU, SMU Singapore)',
    shortTitle: 'ASEAN S1 NUS / NTU',
    organizer: 'National University of Singapore (NUS) & NTU Singapore',
    countryCode: 'SG',
    degreeLevel: 's1',
    category: 'undergrad_full',
    fundingType: 'fully_funded',
    languageTrack: 'en',
    targetGrades: Object.freeze([12]),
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
    recommendedActions: Object.freeze(['reading', 'writing', 'grammar']),
    ageRule: Object.freeze({
      kind: 'age_at_entry',
      minYears: 17,
      maxYears: 23,
      entryMonth: 8,
      entryDay: 1,
      entryYearOffsetFromClose: 0
    }),
    windowRule: Object.freeze({
      openMonth: 11,
      openDay: 5,
      closeMonth: 2,
      closeDay: 26
    })
  }),
  Object.freeze({
    id: 'turkiye-burslari-s1',
    title: 'Türkiye Bursları Undergraduate Scholarship (Pemerintah Turki)',
    shortTitle: 'Türkiye Bursları S1',
    organizer: 'Presidency for Turks Abroad and Related Communities (YTB)',
    countryCode: 'TR',
    degreeLevel: 's1',
    category: 'undergrad_full',
    fundingType: 'fully_funded',
    languageTrack: 'en',
    targetGrades: Object.freeze([12]),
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
    recommendedActions: Object.freeze(['writing', 'chat', 'reading']),
    ageRule: Object.freeze({
      kind: 'age_at_entry',
      minYears: 16,
      maxYears: 20,
      entryMonth: 9,
      entryDay: 1,
      entryYearOffsetFromClose: 0
    }),
    windowRule: Object.freeze({
      openMonth: 1,
      openDay: 10,
      closeMonth: 2,
      closeDay: 20
    })
  }),
  Object.freeze({
    id: 'stipendium-hungaricum-s1',
    title: 'Stipendium Hungaricum Bachelor Scholarship (Hungaria)',
    shortTitle: 'Stipendium Hungaricum S1',
    organizer: 'Tempus Public Foundation & Pemerintah Hungaria',
    countryCode: 'HU',
    degreeLevel: 's1',
    category: 'undergrad_full',
    fundingType: 'fully_funded',
    languageTrack: 'en',
    targetGrades: Object.freeze([12]),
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
    recommendedActions: Object.freeze(['reading', 'grammar', 'writing']),
    ageRule: Object.freeze({
      kind: 'age_at_entry',
      minYears: 18,
      maxYears: 24,
      entryMonth: 8,
      entryDay: 31,
      entryYearOffsetFromClose: 0
    }),
    windowRule: Object.freeze({
      openMonth: 11,
      openDay: 15,
      closeMonth: 1,
      closeDay: 15
    })
  }),
  Object.freeze({
    id: 'gks-korea-s1',
    title: 'Global Korea Scholarship Undergraduate / GKS-U (Korea Selatan)',
    shortTitle: 'GKS-U S1 Korea Selatan',
    organizer: 'National Institute for International Education (NIIED Korea)',
    countryCode: 'KR',
    degreeLevel: 's1',
    category: 'undergrad_full',
    fundingType: 'fully_funded',
    languageTrack: 'en',
    targetGrades: Object.freeze([12]),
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
    recommendedActions: Object.freeze(['writing', 'chat', 'reading']),
    ageRule: Object.freeze({
      kind: 'age_at_entry',
      minYears: 17,
      maxYears: 24,
      entryMonth: 3,
      entryDay: 1,
      entryYearOffsetFromClose: 1
    }),
    windowRule: Object.freeze({
      openMonth: 9,
      openDay: 10,
      closeMonth: 10,
      closeDay: 25
    })
  }),
  Object.freeze({
    id: 'pearson-toronto-s1',
    title: 'Lester B. Pearson International Scholarship (Univ. of Toronto)',
    shortTitle: 'Pearson S1 Kanada',
    organizer: 'University of Toronto, Canada',
    countryCode: 'CA',
    degreeLevel: 's1',
    category: 'undergrad_full',
    fundingType: 'fully_funded',
    languageTrack: 'en',
    targetGrades: Object.freeze([12]),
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
    recommendedActions: Object.freeze(['writing', 'reading', 'chat']),
    ageRule: Object.freeze({
      kind: 'age_at_entry',
      minYears: 16,
      maxYears: 22,
      entryMonth: 9,
      entryDay: 1,
      entryYearOffsetFromClose: 1
    }),
    windowRule: Object.freeze({
      openMonth: 9,
      openDay: 15,
      closeMonth: 11,
      closeDay: 30
    })
  }),
  Object.freeze({
    id: 'chinese-bridge-sma',
    title: 'Chinese Bridge (Hanyuqiao) High School Summer Camp & Competition',
    shortTitle: 'Chinese Bridge SMA Tiongkok',
    organizer: 'Center for Language Education and Cooperation (CLEC) & Kedubes RRT',
    countryCode: 'CN',
    category: 'summer_program',
    fundingType: 'fully_funded',
    languageTrack: 'zh',
    targetGrades: Object.freeze([10, 11]),
    requiresGapYear: false,
    nonAcceleratedOnly: false,
    noHomeschool: false,
    minGpa: 80,
    genderRule: 'any',
    durationMonths: 0.5,
    officialUrl: 'https://bridge.chinese.cn',
    recommendedActions: Object.freeze(['zh_pinyin', 'vocab', 'chat']),
    ageRule: Object.freeze({
      kind: 'age_at_entry',
      minYears: 14,
      maxYears: 19,
      entryMonth: 7,
      entryDay: 1,
      entryYearOffsetFromClose: 0
    }),
    windowRule: Object.freeze({
      openMonth: 3,
      openDay: 1,
      closeMonth: 5,
      closeDay: 15
    })
  }),
  Object.freeze({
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
    targetGrades: Object.freeze([12]),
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
    recommendedActions: Object.freeze(['zh_pinyin', 'vocab', 'grammar']),
    ageRule: Object.freeze({
      kind: 'age_at_entry',
      minYears: 17,
      maxYears: 24,
      entryMonth: 9,
      entryDay: 1,
      entryYearOffsetFromClose: 0
    }),
    windowRule: Object.freeze({
      openMonth: 11,
      openDay: 15,
      closeMonth: 2,
      closeDay: 15
    })
  }),
  Object.freeze({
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
    targetGrades: Object.freeze([12]),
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
    recommendedActions: Object.freeze(['zh_pinyin', 'zh_stroke', 'vocab']),
    ageRule: Object.freeze({
      kind: 'age_at_entry',
      minYears: 18,
      maxYears: 24,
      entryMonth: 9,
      entryDay: 1,
      entryYearOffsetFromClose: 0
    }),
    windowRule: Object.freeze({
      openMonth: 2,
      openDay: 1,
      closeMonth: 3,
      closeDay: 31
    })
  }),
  Object.freeze({
    id: 'cis-mandarin-s1',
    title: 'International Chinese Language Teachers Scholarship (CIS / Confucius S1)',
    shortTitle: 'Beasiswa Confucius CIS S1',
    organizer: 'Center for Language Education and Cooperation (CLEC Tiongkok)',
    countryCode: 'CN',
    degreeLevel: 's1',
    category: 'undergrad_full',
    fundingType: 'fully_funded',
    languageTrack: 'zh',
    targetGrades: Object.freeze([12]),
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
    recommendedActions: Object.freeze(['zh_pinyin', 'vocab', 'chat']),
    ageRule: Object.freeze({
      kind: 'age_at_entry',
      minYears: 16,
      maxYears: 25,
      entryMonth: 9,
      entryDay: 1,
      entryYearOffsetFromClose: 0
    }),
    windowRule: Object.freeze({
      openMonth: 3,
      openDay: 1,
      closeMonth: 5,
      closeDay: 15
    })
  })
]);

function utcDateMs(year, month1Based, day, endOfDay = false) {
  return endOfDay
    ? Date.UTC(year, month1Based - 1, day, 23, 59, 59, 999)
    : Date.UTC(year, month1Based - 1, day, 0, 0, 0, 0);
}

function toIsoDate(ms) {
  return new Date(ms).toISOString().slice(0, 10);
}

/**
 * Menghitung siklus aktif atau siklus terdekat berikutnya secara deterministik dari `nowMs`.
 */
export function resolveActiveOrNextWindow(windowRule, nowMs, overrideWindow = null) {
  if (!Number.isFinite(nowMs)) throw new Error('resolveActiveOrNextWindow: nowMs wajib angka');
  if (overrideWindow && overrideWindow.openDate && overrideWindow.closeDate) {
    const openMs = Date.parse(overrideWindow.openDate + 'T00:00:00.000Z');
    const closeMs = Date.parse(overrideWindow.closeDate + 'T23:59:59.999Z');
    if (Number.isFinite(openMs) && Number.isFinite(closeMs) && closeMs >= nowMs - 7 * 86400000) {
      return buildWindowStatus(openMs, closeMs, nowMs);
    }
  }

  const now = new Date(nowMs);
  const y = now.getUTCFullYear();
  const crossesYear = windowRule.closeMonth < windowRule.openMonth ||
    (windowRule.closeMonth === windowRule.openMonth && windowRule.closeDay < windowRule.openDay);

  const candidates = [];
  for (const startYear of [y - 1, y, y + 1]) {
    const endYear = crossesYear ? startYear + 1 : startYear;
    const openMs = utcDateMs(startYear, windowRule.openMonth, windowRule.openDay, false);
    const closeMs = utcDateMs(endYear, windowRule.closeMonth, windowRule.closeDay, true);
    candidates.push({ openMs, closeMs });
  }

  // 1. Sedang buka hari ini
  const active = candidates.find((c) => nowMs >= c.openMs && nowMs <= c.closeMs);
  if (active) return buildWindowStatus(active.openMs, active.closeMs, nowMs);

  // 2. Siklus masa depan terdekat
  const upcoming = candidates
    .filter((c) => c.openMs > nowMs)
    .sort((a, b) => a.openMs - b.openMs)[0];
  if (upcoming) return buildWindowStatus(upcoming.openMs, upcoming.closeMs, nowMs);

  const last = candidates[candidates.length - 1];
  return buildWindowStatus(last.openMs, last.closeMs, nowMs);
}

function buildWindowStatus(openMs, closeMs, nowMs) {
  const DAY = 86400000;
  let status = 'upcoming';
  let daysUntilOpen = Math.max(0, Math.ceil((openMs - nowMs) / DAY));
  let daysUntilClose = Math.max(0, Math.ceil((closeMs - nowMs) / DAY));

  if (nowMs >= openMs && nowMs <= closeMs) {
    status = daysUntilClose <= 14 ? 'closing_soon' : 'open';
    daysUntilOpen = 0;
  } else if (nowMs < openMs) {
    status = daysUntilOpen <= 35 ? 'opening_soon' : 'upcoming';
  } else {
    status = 'closed';
  }

  const closeYear = new Date(closeMs).getUTCFullYear();
  return {
    status,
    cycleId: `${new Date(openMs).getUTCFullYear()}-${closeYear}`,
    openDate: toIsoDate(openMs),
    closeDate: toIsoDate(closeMs),
    daysUntilOpen,
    daysUntilClose,
    closeYear
  };
}

/**
 * Menghitung batas tanggal lahir yang diizinkan untuk siklus aktif/berikutnya.
 */
export function resolveBirthBoundsForCycle(ageRule, closeYear) {
  if (!ageRule) return null;
  if (ageRule.kind === 'j1_birth_window') {
    const shift = closeYear - Number(ageRule.baseCloseYear || 2026);
    const shiftIso = (iso, deltaYears) => {
      const [yy, mm, dd] = String(iso).split('-').map(Number);
      return `${yy + deltaYears}-${String(mm).padStart(2, '0')}-${String(dd).padStart(2, '0')}`;
    };
    return {
      minBirthDate: shiftIso(ageRule.baseMinBirthIso, shift),
      maxBirthDate: shiftIso(ageRule.baseMaxBirthIso, shift)
    };
  }
  const entryYear = closeYear + Number(ageRule.entryYearOffsetFromClose || 0);
  const mm = String(ageRule.entryMonth || 7).padStart(2, '0');
  const dd = String(ageRule.entryDay || 1).padStart(2, '0');
  // Berusia [minYears .. maxYears] pada tanggal referensi
  return {
    minBirthDate: `${entryYear - Number(ageRule.maxYears || 19)}-${mm}-${dd}`,
    maxBirthDate: `${entryYear - Number(ageRule.minYears || 15)}-${mm}-${dd}`
  };
}

/**
 * Membangun daftar feed siap kirim dari katalog + override hasil pantauan situs resmi.
 */
export function buildCatalogFeed(nowMs, liveOverrides = {}, meta = {}) {
  if (!Number.isFinite(nowMs)) throw new Error('buildCatalogFeed: nowMs wajib diisi');
  const STATUS_RANK = { closing_soon: 0, open: 1, opening_soon: 2, upcoming: 3, closed: 4 };
  const discoveredList = Array.isArray(meta.discoveredItems) ? meta.discoveredItems : [];

  const canonicalItems = SMA_SCHOLARSHIP_CATALOG.map((prog) => {
    const ov = liveOverrides && liveOverrides[prog.id] ? liveOverrides[prog.id] : null;
    const win = resolveActiveOrNextWindow(prog.windowRule, nowMs, ov && ov.verifiedWindow ? ov.verifiedWindow : null);
    const birthBounds = resolveBirthBoundsForCycle(prog.ageRule, win.closeYear);
    return {
      id: prog.id,
      title: prog.title,
      shortTitle: prog.shortTitle,
      organizer: prog.organizer,
      countryCode: prog.countryCode,
      degreeLevel: prog.degreeLevel || (prog.id === 'bim-persiapan' ? 's1_prep' : 'sma'),
      category: prog.category,
      fundingType: prog.fundingType,
      languageTrack: prog.languageTrack,
      secondaryTrack: prog.secondaryTrack || null,
      targetGrades: prog.targetGrades,
      requiresGapYear: prog.requiresGapYear,
      requiresLoa: prog.requiresLoa === true,
      writtenExam: prog.writtenExam === true,
      schoolNomination: prog.schoolNomination === true,
      nonAcceleratedOnly: prog.nonAcceleratedOnly,
      noHomeschool: prog.noHomeschool,
      minGpa: prog.minGpa,
      genderRule: prog.genderRule,
      durationMonths: prog.durationMonths,
      officialUrl: prog.officialUrl,
      recommendedActions: prog.recommendedActions,
      isDiscovered: false,
      window: win,
      birthBounds,
      verification: {
        status: (ov && ov.verificationStatus) || 'catalog_schedule',
        lastCheckedAt: (ov && ov.lastCheckedAt) || null,
        contentHash: (ov && ov.contentHash) || null,
        liveSignal: (ov && ov.liveSignal) || null
      }
    };
  });

  const seenUrls = new Set(canonicalItems.map((x) => String(x.officialUrl || '').replace(/\/$/, '').toLowerCase()));
  const seenIds = new Set(canonicalItems.map((x) => x.id));

  const dynamicItems = [];
  for (const raw of discoveredList) {
    if (!raw || !raw.id || !raw.officialUrl) continue;
    const normUrl = String(raw.officialUrl).replace(/\/$/, '').toLowerCase();
    if (seenIds.has(raw.id) || seenUrls.has(normUrl)) continue;
    seenIds.add(raw.id);
    seenUrls.add(normUrl);
    const win = resolveActiveOrNextWindow(
      raw.windowRule || { openMonth: 1, openDay: 1, closeMonth: 12, closeDay: 31 },
      nowMs,
      raw.verifiedWindow || null
    );
    const birthBounds = resolveBirthBoundsForCycle(
      raw.ageRule || { kind: 'age_at_entry', minYears: 15, maxYears: 18, entryMonth: 8, entryDay: 1, entryYearOffsetFromClose: 0 },
      win.closeYear
    );
    dynamicItems.push({
      id: raw.id,
      title: raw.title,
      shortTitle: raw.shortTitle || raw.title,
      organizer: raw.organizer || raw.sourceDomain || 'Official Portal',
      countryCode: raw.countryCode || 'GLOBAL',
      degreeLevel: raw.degreeLevel === 's1' || raw.category === 'undergrad_full' ? 's1' : 'sma',
      category: raw.category || 'summer_program',
      fundingType: raw.fundingType || 'fully_funded',
      languageTrack: raw.languageTrack === 'ja' ? 'ja' : (raw.languageTrack === 'zh' ? 'zh' : 'en'),
      secondaryTrack: raw.secondaryTrack || null,
      targetGrades: Array.isArray(raw.targetGrades) && raw.targetGrades.length ? raw.targetGrades : (raw.degreeLevel === 's1' ? [12] : [10, 11]),
      requiresGapYear: raw.requiresGapYear === true,
      nonAcceleratedOnly: false,
      noHomeschool: false,
      minGpa: Number(raw.minGpa) || 80,
      genderRule: raw.genderRule === 'female' ? 'female' : 'any',
      durationMonths: Number(raw.durationMonths) || 1,
      officialUrl: raw.officialUrl,
      sourceDomain: raw.sourceDomain || null,
      isDiscovered: true,
      discoveredAt: raw.discoveredAt || null,
      summaryText: raw.summaryText || '',
      requirementsText: raw.requirementsText || '',
      gapNote: raw.gapNote || '',
      recommendedActions: Array.isArray(raw.recommendedActions) ? raw.recommendedActions : ['reading', 'writing', 'chat'],
      window: win,
      birthBounds,
      verification: {
        status: raw.verifiedWindow ? 'verified_dates' : 'live_discovered',
        lastCheckedAt: raw.lastCheckedAt || raw.discoveredAt || null,
        liveSignal: raw.liveSignal || null
      }
    });
  }

  const items = canonicalItems.concat(dynamicItems).sort((a, b) => {
    const ra = STATUS_RANK[a.window.status] ?? 9;
    const rb = STATUS_RANK[b.window.status] ?? 9;
    if (ra !== rb) return ra - rb;
    if (a.window.status === 'open' || a.window.status === 'closing_soon') {
      return a.window.daysUntilClose - b.window.daysUntilClose;
    }
    return a.window.daysUntilOpen - b.window.daysUntilOpen;
  });

  return {
    protocol: '1.7',
    schema: SCHOLARSHIP_FEED_SCHEMA,
    generatedAt: new Date(nowMs).toISOString(),
    source: meta.source || 'catalog_seed',
    lastSyncedAt: meta.lastSyncedAt || null,
    sources: Array.isArray(meta.sources) ? meta.sources : [],
    discoveredCount: dynamicItems.length,
    items
  };
}
