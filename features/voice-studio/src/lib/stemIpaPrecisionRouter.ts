import type { WhiteboardStepCommand } from '../types/voiceCall';

export interface StemIpaPrecisionBundle {
  teachStep: WhiteboardStepCommand;
  sandboxStep: WhiteboardStepCommand;
  probeStep: WhiteboardStepCommand;
}

/**
 * Regex penentu apakah suatu ucapan murid adalah pertanyaan/soal Matematika, Fisika, Kimia, Biologi,
 * Bumi-Antariksa, atau IPA secara umum — dipakai baik di `App.tsx` (auto-open papan tulis) maupun di Director!
 */
export function isMathOrScienceIpaQuery(rawText: string): boolean {
  const s = String(rawText || '').trim();
  if (!s) return false;
  // Direct algebraic / arithmetic / chemical equation patterns:
  if (/(?:^|[^\w])(?:-?\d*\s*x(?:\^2|²)?\s*[+-]\s*\d+\s*=\s*-?\d+|\d+\s*\/\s*\d+\s*[+\-×*÷]\s*\d+\s*\/\s*\d+|h2\s*\+\s*o2|n2\s*\+\s*h2|ch4\s*\+\s*o2)/i.test(s)) {
    return true;
  }
  return /\b(?:kubus|balok|limas|prisma|tabung|kerucut|volume\s*bola|luas\s*bola|jari[- ]?jari\s*bola|bangun\s*ruang|jaring[- ]?jaring|luas\s*(?:segitiga|lingkaran|permukaan|jajar\s*genjang|trapesium|persegi)|keliling\s*lingkaran|volume\s*(?:kubus|balok|tabung|limas|kerucut|prisma)|pythagor|hipotenusa|sisi\s*miring|sudut\s*(?:berpelurus|berpenyiku|segitiga)|translasi|refleksi|pencerminan|rotasi\s*\d+|dilatasi|transformasi\s*geometri|aljabar|persamaan\s*(?:linear|kuadrat|garis)|fungsi\s*kuadrat|diskriminan|gradien|spldv|eliminasi|substitusi|eksponen|logaritma|vektor|matriks|determinan|trigonometri|sin\s*cos|lingkaran\s*satuan|turunan|diferensial|integral|riemann|kalkulus|pecahan|kpk|fpb|pohon\s*faktor|faktorisasi\s*prima|diskon|potongan\s*harga|persentase|skala\s*peta|konversi\s*satuan|tangga\s*satuan|bilangan\s*bulat|garis\s*bilangan|statistika|mean|median|modus|rata[- ]?rata|peluang|ruang\s*sampel|lempar\s*dadu|barisan\s*(?:aritmatika|geometri)|deret\s*(?:aritmatika|geometri)|hukum\s*(?:newton|ohm|archimedes|lavoisier|mendel|pascal|boyle|hooke|faraday)|gerak\s*(?:parabola|lurus|glb|glbb)|\bglbb\b|\bglb\b|grafik\s*[sv][-–]t|percepatan|pegas|konstanta\s*pegas|bandul|periode\s*getaran|dongkrak\s*hidrolik|pompa\s*hidrolik|magnet|elektromagnet|induksi\s*elektromagnetik|fluks\s*magnet|ggl\s*induksi|gaya\s*(?:dorong|gesek|apung|gravitasi|lorentz)|energi\s*(?:potensial|kinetik|mekanik|aktivasi)|usaha\s*dan\s*energi|massa\s*jenis|terapung.*melayang|tekanan\s*hidrostatis|pesawat\s*sederhana|pengungkit|tuas|katrol|rangkaian\s*(?:listrik|seri|paralel)|kuat\s*arus|tegangan\s*listrik|hambatan\s*listrik|lensa\s*(?:cembung|cekung)|cermin\s*(?:cekung|cembung)|dispersi\s*cahaya|prisma\s*kaca|spektrum\s*pelangi|pembiasan|optik|gelombang\s*(?:transversal|longitudinal|bunyi)|frekuensi.*gelombang|cepat\s*rambat|kalor\s*(?:lebur|uap|jenis)?|perubahan\s*wujud|asas\s*black|titik\s*didih|atom\s*bohr|nomor\s*(?:atom|massa)|proton.*neutron|konfigurasi\s*elektron|elektron\s*valensi|tabel\s*periodik|ikatan\s*(?:ion|kovalen|kimia)|aturan\s*oktet|laju\s*reaksi|teori\s*tumbukan|katalis|penyetaraan\s*reaksi|setarakan\s*reaksi|reaksi\s*kimia|stoikiometri|molaritas|asam\s*(?:dan\s*)?basa|kertas\s*lakmus|derajat\s*keasaman|\bph\s*(?:larutan|asam|basa)|titrasi|netralisasi|sel\s*(?:hewan|tumbuhan)|organel\s*sel|mitokondria|kloroplas|pembelahan\s*(?:sel|mitosis|meiosis)|\bmitosis\b|\bmeiosis\b|fotosintesis|klorofil|ingenhousz|sistem\s*(?:pernapasan|pencernaan|peredaran\s*darah)|jantung|serambi.*bilik|arteri\s*pulmonalis|diafragma|alveolus|rantai\s*makanan|jaring[- ]?jaring\s*makanan|piramida\s*(?:makanan|energi)|ekosistem|osmosis|difusi|hipotonik|hipertonik|plasmolisis|krenasi|transkripsi\s*dna|sintesis\s*protein|kodon\s*mrna|\bmrna\b|persilangan\s*(?:mendel|monohibrid|dihibrid)|papan\s*punnett|genotipe|fenotipe|gerhana\s*(?:matahari|bulan)|fase\s*bulan|empat\s*musim|pergantian\s*musim|kemiringan\s*bumi|rotasi\s*bumi|revolusi\s*bumi|tata\s*surya|lempeng\s*tektonik|subduksi|lapisan\s*bumi|inti\s*bumi|kerak\s*bumi|siklus\s*(?:air|hidrologi)|evaporasi.*kondensasi)\b/i.test(
    s
  );
}

const ELEMENT_LOOKUP: Record<string, { z: number; n: number; name: string; sym: string }> = {
  hidrogen: { z: 1, n: 0, name: 'Hidrogen', sym: 'H' },
  helium: { z: 2, n: 2, name: 'Helium', sym: 'He' },
  litium: { z: 3, n: 4, name: 'Litium', sym: 'Li' },
  karbon: { z: 6, n: 6, name: 'Karbon', sym: 'C' },
  nitrogen: { z: 7, n: 7, name: 'Nitrogen', sym: 'N' },
  oksigen: { z: 8, n: 8, name: 'Oksigen', sym: 'O' },
  fluorin: { z: 9, n: 10, name: 'Fluorin', sym: 'F' },
  neon: { z: 10, n: 10, name: 'Neon', sym: 'Ne' },
  natrium: { z: 11, n: 12, name: 'Natrium', sym: 'Na' },
  magnesium: { z: 12, n: 12, name: 'Magnesium', sym: 'Mg' },
  aluminium: { z: 13, n: 14, name: 'Aluminium', sym: 'Al' },
  silikon: { z: 14, n: 14, name: 'Silikon', sym: 'Si' },
  fosfor: { z: 15, n: 16, name: 'Fosfor', sym: 'P' },
  belerang: { z: 16, n: 16, name: 'Belerang', sym: 'S' },
  klorin: { z: 17, n: 18, name: 'Klorin', sym: 'Cl' },
  argon: { z: 18, n: 22, name: 'Argon', sym: 'Ar' },
  kalium: { z: 19, n: 20, name: 'Kalium', sym: 'K' },
  kalsium: { z: 20, n: 20, name: 'Kalsium', sym: 'Ca' },
};

/**
 * Deterministic Precision Compiler untuk seluruh rumpun Matematika, Fisika, Kimia, Biologi & IPA Bumi-Antariksa.
 * Menghasilkan 3 langkah pedagogis terpadu:
 *   1. `teachStep`: Penjelasan Konsep, Rumus & Contoh Hitung (Fase 1 Non-Blocking)
 *   2. `sandboxStep`: Lab Eksperimen Visual Interaktif 60 FPS (Fase 2 Praktik) dengan parameter presisi dari soal user!
 *   3. `probeStep`: Bedah Penurunan Rumus / Diagnostik Ilmiah (Fase 3 Bedah)
 */
export function resolveStemIpaPrecisionBundle(rawBlob: string): StemIpaPrecisionBundle | null {
  const q = String(rawBlob || '').trim();
  const ql = q.toLowerCase();
  if (!q || /kanji|hanzi|kakijun|urutan\s*goresan/i.test(q)) return null;

  // =========================================================================
  // A. KIMIA (CHEMISTRY: Atom Bohr, Penyetaraan Reaksi, Asam-Basa Lakmus/pH)
  // =========================================================================
  if (/\b(?:atom\s*bohr|nomor\s*atom|nomor\s*massa|proton|neutron|konfigurasi\s*elektron|elektron\s*valensi|tabel\s*periodik|isotop|kation|anion)\b/i.test(ql)) {
    let picked = { z: 6, n: 6, name: 'Karbon', sym: 'C' };
    for (const [k, v] of Object.entries(ELEMENT_LOOKUP)) {
      if (ql.includes(k)) {
        picked = v;
        break;
      }
    }
    const zMatch = q.match(/(?:nomor\s*atom|proton|z)\s*(?:=\s*)?(\d+)/i);
    if (zMatch) {
      const zNum = Math.max(1, Math.min(20, Number(zMatch[1])));
      picked = { z: zNum, n: zNum, name: `Unsur Z=${zNum}`, sym: 'X' };
    }
    return {
      teachStep: {
        id: 'wb_teach_chem_atom',
        kind: 'mind_map',
        inkPalette: 'cobalt_blueprint',
        column: 'left',
        phaseIndex: 1,
        pauseForInteraction: false,
        title: 'Penjelasan Struktur Atom Bohr & Kulit Elektron',
        metaphorCenterLabel: 'Struktur Atom',
        branches: [
          { label: '1. Inti Atom (Nukleus)', sublabel: 'Berisi Proton bermuatan positif (+1) dan Neutron netral (0). Nomor Atom Z = jumlah Proton.', example: `${picked.name}: Z = ${picked.z} proton, A = ${picked.z + picked.n}`, icon: 'star', color: '#DC2626' },
          { label: '2. Kulit Elektron Bohr (2-8-8-2)', sublabel: 'Elektron mengelilingi inti mulai dari kulit K (maks 2), kulit L (maks 8), kulit M (maks 8).', example: 'Elektron di kulit terluar disebut Elektron Valensi', icon: 'bolt', color: '#0284C7' },
          { label: '3. Atom Netral vs Ion', sublabel: 'Atom netral punya jumlah elektron = proton. Lepas elektron jadi Kation (+), tangkap elektron jadi Anion (-).', icon: 'check', color: '#16A34A' },
        ],
        spokenNarration: 'Sebelum merakit atom sendiri, pahami aturan dasarnya: identitas suatu unsur ditentukan oleh jumlah proton di inti atom yang disebut Nomor Atom Z, sedangkan Nomor Massa A adalah jumlah proton ditambah neutron. Pada atom netral, elektron mengisi kulit K maksimal 2, kulit L maksimal 8, dan seterusnya.',
      },
      sandboxStep: {
        id: 'wb_sandbox_chem_atom',
        kind: 'interactive_mechanic',
        mechanic: 'experiment_sandbox',
        sandboxKind: 'chem_atom_bohr',
        sandboxParams: { protons: picked.z, neutrons: picked.n, electrons: picked.z },
        inkPalette: 'cobalt_blueprint',
        domainType: 'science',
        column: 'left',
        phaseIndex: 2,
        pauseForInteraction: true,
        title: `Lab Perakit Atom Bohr (${picked.name}, $Z = ${picked.z}$)`,
        socraticPrompt: 'Tambah/kurangi Proton, Neutron, dan Elektron untuk mengamati perubahan unsur, konfigurasi kulit K-L-M, dan muatan ion secara langsung!',
      },
      probeStep: {
        id: 'wb_probe_chem_atom',
        kind: 'step_derivation',
        inkPalette: 'emerald_botanical',
        domainType: 'science',
        column: 'right',
        phaseIndex: 3,
        pauseForInteraction: true,
        title: `Tentukan Nomor Massa ($A$) Atom ${picked.name}`,
        derivationSteps: [
          { latex: `A = p^+ + n^0 = ${picked.z} + ${picked.n}`, sideOp: 'Jumlahkan inti atom' },
          { latex: `A = ?`, isInteractiveBlank: true, expectedValue: String(picked.z + picked.n), choices: [String(picked.z + picked.n), String(picked.z), String(picked.z * 3)], hint: `Tambahkan ${picked.z} proton dan ${picked.n} neutron!` },
        ],
        socraticPrompt: `Berapa nomor massa (A) jika atom memiliki ${picked.z} proton dan ${picked.n} neutron?`,
      },
    };
  }

  if (/\b(?:setarakan|penyetaraan\s*reaksi|koefisien\s*reaksi|hukum\s*lavoisier|h2\s*\+\s*o2|n2\s*\+\s*h2|ch4\s*\+\s*o2)\b/i.test(ql)) {
    const rxKey = /nh3|n2|amonia|haber/i.test(ql) ? 'ammonia' : /ch4|metana|co2/i.test(ql) ? 'methane' : 'water';
    return {
      teachStep: {
        id: 'wb_teach_chem_balance',
        kind: 'mind_map',
        inkPalette: 'emerald_botanical',
        column: 'left',
        phaseIndex: 1,
        pauseForInteraction: false,
        title: 'Penjelasan Penyetaraan Reaksi Kimia (Hukum Lavoisier)',
        metaphorCenterLabel: 'Reaksi Setara',
        branches: [
          { label: '1. Hukum Kekekalan Massa', sublabel: 'Atom tidak musnah atau tercipta dalam reaksi kimia: jumlah tiap atom di kiri (reaktan) WAJIB sama dengan kanan (produk).', icon: 'star', color: '#0284C7' },
          { label: '2. Ubah Koefisien, BUKAN Indeks!', sublabel: 'Ubah angka besar di depan rumus kimia (koefisien), dilarang mengubah angka kecil di bawah (seperti H₂O jadi H₂O₂).', example: '✓ 2H₂ + O₂ → 2H₂O (4 atom H & 2 atom O)', icon: 'warn', color: '#D97706' },
        ],
        spokenNarration: 'Kunci menyetarakan persamaan reaksi kimia adalah Hukum Lavoisier: jumlah tiap jenis atom di sebelah kiri panah harus persis sama dengan di sebelah kanan panah. Ingat, yang boleh diubah hanyalah angka koefisien di depan molekul!',
      },
      sandboxStep: {
        id: 'wb_sandbox_chem_balance',
        kind: 'interactive_mechanic',
        mechanic: 'experiment_sandbox',
        sandboxKind: 'chem_reaction_balancer',
        sandboxParams: { reactionKey: rxKey },
        inkPalette: 'teal_oscillator',
        domainType: 'science',
        column: 'left',
        phaseIndex: 2,
        pauseForInteraction: true,
        title: 'Lab Eksperimen Penyetaraan Molekul Kimia',
        socraticPrompt: 'Tekan tombol + / - pada koefisien molekul sampai seluruh baris neraca atom bertanda hijau (Setara)!',
      },
      probeStep: {
        id: 'wb_probe_chem_balance',
        kind: 'interactive_mechanic',
        mechanic: 'wire_node_connector',
        inkPalette: 'indigo_constellation',
        domainType: 'science',
        column: 'right',
        phaseIndex: 3,
        pauseForInteraction: true,
        title: 'Cek Jumlah Atom pada 2H₂ + O₂ → 2H₂O',
        wirePairs: [
          { id: 'cb1', leftLabel: 'Koefisien 2 pada 2H₂', rightLabel: '2 × 2 = 4 atom Hidrogen' },
          { id: 'cb2', leftLabel: '1 molekul O₂ di kiri', rightLabel: '2 atom Oksigen' },
          { id: 'cb3', leftLabel: 'Produk 2H₂O di kanan', rightLabel: '4 atom H dan 2 atom O (Setara!)' },
        ],
        socraticPrompt: 'Hubungkan perhitungan jumlah atom kiri dan kanan pada pembentukan air!',
      },
    };
  }

  if (/\b(?:asam\s*(?:dan\s*)?basa|kertas\s*lakmus|derajat\s*keasaman|\bph\b|titrasi|netralisasi)\b/i.test(ql)) {
    return {
      teachStep: {
        id: 'wb_teach_acid_base',
        kind: 'mind_map',
        inkPalette: 'crimson_scalpel',
        column: 'left',
        phaseIndex: 1,
        pauseForInteraction: false,
        title: 'Penjelasan Sifat Larutan Asam, Basa, Netral & Indikator Lakmus',
        metaphorCenterLabel: 'Skala pH 0–14',
        branches: [
          { label: '1. Asam (pH < 7)', sublabel: 'Melepas ion H⁺ dalam air, rasanya masam, dan MEMERAHKAN kertas lakmus biru.', example: 'HCl lambung (pH 1.5), Cuka/Jeruk (pH 3)', icon: 'warn', color: '#DC2626' },
          { label: '2. Netral (pH = 7)', sublabel: 'Jumlah ion H⁺ seimbang dengan OH⁻; lakmus merah tetap merah, lakmus biru tetap biru.', example: 'Air murni H₂O, larutan garam NaCl', icon: 'check', color: '#16A34A' },
          { label: '3. Basa (pH > 7)', sublabel: 'Melepas ion OH⁻, terasa licin/pahit, dan MEMBIRUKAN kertas lakmus merah.', example: 'Baking soda (pH 8.5), Sabun / NaOH (pH 13)', icon: 'bolt', color: '#2563EB' },
        ],
        spokenNarration: 'Skala pH membentang dari 0 sampai 14. Larutan di bawah pH 7 bersifat Asam dan memerahkan lakmus biru, tepat di pH 7 bersifat Netral, sedangkan di atas pH 7 bersifat Basa dan membirukan lakmus merah.',
      },
      sandboxStep: {
        id: 'wb_sandbox_acid_base',
        kind: 'interactive_mechanic',
        mechanic: 'experiment_sandbox',
        sandboxKind: 'chem_acid_base_ph',
        sandboxParams: { ph: 3.2 },
        inkPalette: 'crimson_scalpel',
        domainType: 'science',
        column: 'left',
        phaseIndex: 2,
        pauseForInteraction: true,
        title: 'Lab Uji Celup Lakmus & Titrasi pH Larutan',
        socraticPrompt: 'Pilih sampel larutan atau teteskan NaOH sedikit demi sedikit, lalu amati perubahan warna lakmus merah & lakmus biru!',
      },
      probeStep: {
        id: 'wb_probe_acid_base',
        kind: 'interactive_mechanic',
        mechanic: 'wire_node_connector',
        inkPalette: 'cobalt_blueprint',
        domainType: 'science',
        column: 'right',
        phaseIndex: 3,
        pauseForInteraction: true,
        title: 'Hubungkan Larutan dengan Reaksi Lakmus',
        wirePairs: [
          { id: 'ph1', leftLabel: 'Air Jeruk (Asam, pH 3)', rightLabel: 'Lakmus Biru → berubah Merah' },
          { id: 'ph2', leftLabel: 'Air Murni (Netral, pH 7)', rightLabel: 'Kedua lakmus tidak berubah warna' },
          { id: 'ph3', leftLabel: 'Air Sabun (Basa, pH 11)', rightLabel: 'Lakmus Merah → berubah Biru' },
        ],
        socraticPrompt: 'Pasangkan tiap larutan dengan perubahan kertas lakmusnya!',
      },
    };
  }

  // =========================================================================
  // B. BIOLOGI & IPA BUMI-ANTARIKSA (Sel, Mitosis, Fotosintesis, Paru, Mendel, Gerhana, Lempeng)
  // =========================================================================
  if (/\b(?:sel\s*hewan|sel\s*tumbuhan|organel\s*sel|mitokondria|kloroplas|pembelahan\s*sel|mitosis|meiosis)\b/i.test(ql)) {
    const isMit = /mitosis|meiosis|pembelahan/i.test(ql);
    return {
      teachStep: {
        id: 'wb_teach_bio_cell',
        kind: 'mind_map',
        inkPalette: 'emerald_botanical',
        column: 'left',
        phaseIndex: 1,
        pauseForInteraction: false,
        title: isMit ? 'Penjelasan Tahapan Pembelahan Sel Mitosis (P-M-A-T)' : 'Penjelasan Organel Sel Tumbuhan vs Sel Hewan',
        metaphorCenterLabel: isMit ? 'Mitosis P-M-A-T' : 'Struktur Sel',
        branches: isMit
          ? [
              { label: '1. Profase & Metafase', sublabel: 'Profase: DNA memadat jadi kromosom. Metafase: kromosom berjajar rapi di garis tengah (ekuator).', icon: 'star', color: '#7C3AED' },
              { label: '2. Anafase & Telofase', sublabel: 'Anafase: kromatid ditarik ke kutub berlawanan. Telofase: sel terbelah menjadi 2 sel anak identik (2n).', icon: 'check', color: '#16A34A' },
            ]
          : [
              { label: '1. Organel Bersama', sublabel: 'Nukleus (pusat kendali DNA), Mitokondria (pembangkit energi ATP), Ribosom (sintesis protein).', icon: 'star', color: '#7C3AED' },
              { label: '2. Khusus Sel Tumbuhan', sublabel: 'Memiliki Dinding Sel kaku, Kloroplas (fotosintesis), dan Vakuola sentral berukuran besar.', icon: 'check', color: '#16A34A' },
              { label: '3. Khusus Sel Hewan', sublabel: 'Tidak punya dinding sel (lentur), memiliki Sentriol (pembelahan) dan Lisosom (pencernaan intrasel).', icon: 'bolt', color: '#E11D48' },
            ],
        spokenNarration: isMit
          ? 'Ingat jembatan keledai urutan pembelahan mitosis yaitu P-M-A-T: Profase kromosom menebal, Metafase berbaris di tengah, Anafase ditarik berpisah ke kutub, dan Telofase membelah menjadi dua sel baru yang identik.'
          : 'Cara termudah membedakan sel tumbuhan dan sel hewan ada pada tiga ciri khas tumbuhan: sel tumbuhan punya dinding sel yang kaku, kloroplas hijau untuk fotosintesis, serta vakuola penyimpan air yang besar.',
      },
      sandboxStep: {
        id: 'wb_sandbox_bio_cell',
        kind: 'interactive_mechanic',
        mechanic: 'experiment_sandbox',
        sandboxKind: 'bio_cell_mitosis',
        sandboxParams: { bioSubmode: isMit ? 'mitosis' : 'cell' },
        inkPalette: 'emerald_botanical',
        domainType: 'science',
        column: 'left',
        phaseIndex: 2,
        pauseForInteraction: true,
        title: 'Mikroskop Interaktif Organel Sel & Tahap Mitosis',
        socraticPrompt: 'Ketuk langsung organel di dalam penampang sel atau pindah tab Sel Tumbuhan, Sel Hewan, dan Fase Mitosis!',
      },
      probeStep: {
        id: 'wb_probe_bio_cell',
        kind: 'interactive_mechanic',
        mechanic: 'wire_node_connector',
        inkPalette: 'violet_prism',
        domainType: 'science',
        column: 'right',
        phaseIndex: 3,
        pauseForInteraction: true,
        title: 'Pasangkan Organel dengan Fungsi Utamanya',
        wirePairs: [
          { id: 'bc1', leftLabel: 'Mitokondria', rightLabel: 'Respirasi sel penghasil energi ATP' },
          { id: 'bc2', leftLabel: 'Kloroplas (Tumbuhan)', rightLabel: 'Fotosintesis pengubah cahaya jadi glukosa' },
          { id: 'bc3', leftLabel: 'Nukleus (Inti Sel)', rightLabel: 'Pusat kendali & penyimpan DNA' },
        ],
        socraticPrompt: 'Hubungkan ketiga organel inti di kiri dengan fungsinya!',
      },
    };
  }

  if (/\b(?:fotosintesis|klorofil|ingenhousz|pernapasan|diafragma|paru[- ]?paru|alveolus)\b/i.test(ql)) {
    const isLungs = /pernapasan|diafragma|paru|alveolus/i.test(ql);
    return {
      teachStep: {
        id: 'wb_teach_bio_proc',
        kind: 'mind_map',
        inkPalette: 'emerald_botanical',
        column: 'left',
        phaseIndex: 1,
        pauseForInteraction: false,
        title: isLungs ? 'Penjelasan Mekanisme Pernapasan Perut (Diafragma)' : 'Penjelasan Reaksi & Faktor Laju Fotosintesis',
        metaphorCenterLabel: isLungs ? 'Inspirasi & Ekspirasi' : 'Fotosintesis',
        branches: isLungs
          ? [
              { label: '1. Fase Inspirasi (Tarik Napas)', sublabel: 'Otot diafragma berkontraksi mendatar → volume rongga dada membesar → tekanan paru turun → udara masuk.', icon: 'check', color: '#0284C7' },
              { label: '2. Fase Ekspirasi (Hembus Napas)', sublabel: 'Otot diafragma relaksasi melengkung ke atas → volume dada mengecil → tekanan naik → udara keluar.', icon: 'bolt', color: '#E11D48' },
            ]
          : [
              { label: '1. Bahan Baku (Input)', sublabel: '6 CO₂ (dari stomata udara) + 6 H₂O (diserap akar) dengan bantuan Cahaya Matahari & Klorofil.', icon: 'star', color: '#0284C7' },
              { label: '2. Hasil Fotosintesis (Output)', sublabel: 'Menghasilkan Glukosa (C₆H₁₂O₆) sebagai energi tumbuhan + gas Oksigen (6 O₂) yang dilepas ke udara.', icon: 'check', color: '#16A34A' },
            ],
        spokenNarration: isLungs
          ? 'Udara bergerak mengalir dari tekanan tinggi ke tekanan rendah. Saat otot diafragma berkontraksi mendatar, ruang paru-paru meluas sehingga tekanannya turun dan udara kaya oksigen tersedot masuk.'
          : 'Pada proses fotosintesis di kloroplas daun, tumbuhan mengolah karbon dioksida dan air menggunakan energi cahaya matahari menjadi glukosa dan gelembung gas oksigen.',
      },
      sandboxStep: {
        id: 'wb_sandbox_bio_proc',
        kind: 'interactive_mechanic',
        mechanic: 'experiment_sandbox',
        sandboxKind: 'bio_photosynthesis_organ',
        sandboxParams: { bioMode: isLungs ? 'respiration_lungs' : 'photosynthesis' },
        inkPalette: 'emerald_botanical',
        domainType: 'science',
        column: 'left',
        phaseIndex: 2,
        pauseForInteraction: true,
        title: isLungs ? 'Simulator Otot Diafragma & Volume Paru-Paru' : 'Lab Percobaan Ingenhousz: Cahaya, CO₂ & Gelembung O₂',
        socraticPrompt: isLungs
          ? 'Geser kontraksi otot diafragma untuk membandingkan fase Inspirasi dan Ekspirasi!'
          : 'Ubah intensitas cahaya matahari dan kadar CO₂ untuk mengamati jumlah gelembung oksigen per menit!',
      },
      probeStep: {
        id: 'wb_probe_bio_proc',
        kind: 'interactive_mechanic',
        mechanic: 'wire_node_connector',
        inkPalette: 'teal_oscillator',
        domainType: 'science',
        column: 'right',
        phaseIndex: 3,
        pauseForInteraction: true,
        title: isLungs ? 'Urutan Aliran Pernapasan' : 'Komponen Reaksi Fotosintesis',
        wirePairs: isLungs
          ? [
              { id: 'lg1', leftLabel: 'Diafragma mendatar (kontraksi)', rightLabel: 'Tekanan paru turun → Inspirasi' },
              { id: 'lg2', leftLabel: 'Diafragma melengkung naik', rightLabel: 'Tekanan paru naik → Ekspirasi' },
              { id: 'lg3', leftLabel: 'Alveolus', rightLabel: 'Tempat difusi pertukaran O₂ & CO₂' },
            ]
          : [
              { id: 'ps1', leftLabel: 'Bahan baku fotosintesis', rightLabel: 'Karbon dioksida (CO₂) & Air (H₂O)' },
              { id: 'ps2', leftLabel: 'Tempat berlangsungnya reaksi', rightLabel: 'Kloroplas berklorofil pada daun' },
              { id: 'ps3', leftLabel: 'Produk yang dihasilkan', rightLabel: 'Glukosa (C₆H₁₂O₆) & Oksigen (O₂)' },
            ],
        socraticPrompt: 'Hubungkan setiap bagian proses biologi di kiri ke pasangannya di kanan!',
      },
    };
  }

  if (/\b(?:mendel|punnett|genotipe|fenotipe|persilangan|monohibrid|dihibrid|dominan.*resesif)\b/i.test(ql)) {
    return {
      teachStep: {
        id: 'wb_teach_mendel',
        kind: 'mind_map',
        inkPalette: 'violet_prism',
        column: 'left',
        phaseIndex: 1,
        pauseForInteraction: false,
        title: 'Penjelasan Hukum Mendel & Papan Catur Punnett',
        metaphorCenterLabel: 'Genetika Mendel',
        branches: [
          { label: '1. Genotipe vs Fenotipe', sublabel: 'Genotipe adalah susunan gen tak tampak (BB, Bb, bb). Fenotipe adalah sifat fisik tampak (Ungu vs Putih).', icon: 'star', color: '#7C3AED' },
          { label: '2. Alel Dominan (B) vs Resesif (b)', sublabel: 'Alel huruf besar (B) menutupi alel kecil (b), sehingga BB dan Bb sama-sama berbunga Ungu, hanya bb yang Putih.', example: 'Bb × Bb → Genotipe 1:2:1 · Fenotipe 3 Ungu : 1 Putih (75%:25%)', icon: 'check', color: '#16A34A' },
        ],
        spokenNarration: 'Dalam persilangan Hukum Mendel, alel dominan huruf besar menutupi sifat resesif huruf kecil. Jadi saat dua induk heterozigot Bb disilangkan, papan Punnett menghasilkan 1 BB, 2 Bb, dan 1 bb, atau 75 persen sifat dominan berbanding 25 persen resesif.',
      },
      sandboxStep: {
        id: 'wb_sandbox_mendel',
        kind: 'interactive_mechanic',
        mechanic: 'experiment_sandbox',
        sandboxKind: 'bio_genetics_punnett',
        inkPalette: 'violet_prism',
        domainType: 'science',
        column: 'left',
        phaseIndex: 2,
        pauseForInteraction: true,
        title: 'Simulator Papan Punnett Persilangan Induk',
        socraticPrompt: 'Ubah genotipe Induk 1 dan Induk 2 (BB, Bb, atau bb) untuk menguji rasio keturunan secara langsung!',
      },
      probeStep: {
        id: 'wb_probe_mendel',
        kind: 'step_derivation',
        inkPalette: 'cobalt_blueprint',
        domainType: 'science',
        column: 'right',
        phaseIndex: 3,
        pauseForInteraction: true,
        title: 'Hitung Persentase Anakan Resesif (Bb × Bb)',
        derivationSteps: [
          { latex: `\\text{Kotak Punnett } Bb \\times Bb = \\{BB, Bb, Bb, bb\\}`, sideOp: '4 kombinasi gamet' },
          { latex: `P(bb \\text{ Putih}) = \\frac{1}{4} = ?`, isInteractiveBlank: true, expectedValue: '25%', choices: ['25%', '50%', '75%'], hint: '1 kotak bb dari total 4 kotak = 1/4 × 100%!' },
        ],
        socraticPrompt: 'Berapa persen peluang munculnya keturunan resesif putih (bb) dari persilangan Bb × Bb?',
      },
    };
  }

  if (/\b(?:empat\s*musim|4\s*musim|pergantian\s*musim|kemiringan\s*(?:sumbu\s*)?bumi|23[.,]5|siklus\s*(?:air|hidrologi)|evaporasi|kondensasi|presipitasi|lapisan\s*bumi|kerak\s*bumi|mantel\s*bumi|inti\s*bumi)\b/i.test(ql)) {
    const earthCycleMode = /siklus\s*(?:air|hidrologi)|evaporasi|kondensasi|presipitasi/i.test(ql)
      ? 'water'
      : /lapisan\s*bumi|kerak\s*bumi|mantel|inti\s*bumi/i.test(ql)
        ? 'layers'
        : 'seasons';
    return {
      teachStep: {
        id: 'wb_teach_earth_cycles',
        kind: 'mind_map',
        inkPalette: 'indigo_constellation',
        column: 'left',
        phaseIndex: 1,
        pauseForInteraction: false,
        title:
          earthCycleMode === 'water'
            ? 'Penjelasan Siklus Air Hidrologi (Evaporasi → Kondensasi → Presipitasi)'
            : earthCycleMode === 'layers'
              ? 'Penjelasan Struktur Lapisan Dalam Bumi (Kerak · Mantel · Inti)'
              : 'Penjelasan Kemiringan Sumbu Bumi 23,5° & Pergantian 4 Musim',
        metaphorCenterLabel: earthCycleMode === 'water' ? 'Siklus Air' : earthCycleMode === 'layers' ? 'Lapisan Bumi' : 'Sumbu 23,5°',
        branches: [
          {
            label: earthCycleMode === 'water' ? '1. Evaporasi & Kondensasi' : earthCycleMode === 'layers' ? '1. Kerak & Mantel (Astenosfer)' : '1. Bukan Karena Jarak, Tapi Kemiringan 23,5°!',
            sublabel:
              earthCycleMode === 'water'
                ? 'Panas matahari menguapkan air laut (evaporasi) lalu uap mendingin di atmosfer membentuk titik awan (kondensasi).'
                : earthCycleMode === 'layers'
                  ? 'Kerak padat mengapung di atas mantel konveksi panas setebal 2.900 km.'
                  : 'Saat Kutub Utara condong ke Matahari (21 Juni), belahan Utara mengalami Musim Panas sementara Selatan Musim Dingin.',
            icon: 'star',
            color: '#0284C7',
          },
          {
            label: earthCycleMode === 'water' ? '2. Presipitasi & Infiltrasi' : earthCycleMode === 'layers' ? '2. Inti Luar Cair & Inti Dalam Padat' : '2. Kebalikan di 22 Desember',
            sublabel:
              earthCycleMode === 'water'
                ? 'Awan jenuh turun menjadi hujan (presipitasi) dan meresap ke tanah (infiltrasi) kembali ke laut.'
                : earthCycleMode === 'layers'
                  ? 'Aliran besi-nikel cair di Inti Luar membangkitkan perisai medan magnet Bumi (geomagnetik)!'
                  : 'Pada 22 Desember giliran Belahan Bumi Selatan yang menghadap Matahari dan mengalami Musim Panas.',
            icon: 'check',
            color: '#16A34A',
          },
        ],
        spokenNarration:
          'Pahami dulu konsep kebumiannya pada kartu penjelasan ini, lalu buktikan langsung lewat misi interaktif pada simulator di bawah!',
      },
      sandboxStep: {
        id: 'wb_sandbox_earth_cycles',
        kind: 'interactive_mechanic',
        mechanic: 'experiment_sandbox',
        sandboxKind: 'earth_seasons_kepler_cycle_lab',
        sandboxParams: { earthCycleMode },
        inkPalette: 'indigo_constellation',
        domainType: 'science',
        column: 'left',
        phaseIndex: 2,
        pauseForInteraction: true,
        title: 'Simulator 4 Musim (23,5°), Siklus Hidrologi & Lapisan Bumi',
        socraticPrompt: 'Uji posisi revolusi Bumi, panas matahari evaporasi, serta penampang lapisan Bumi lalu klik Uji Target Misi!',
      },
      probeStep: {
        id: 'wb_probe_earth_cycles',
        kind: 'interactive_mechanic',
        mechanic: 'wire_node_connector',
        inkPalette: 'teal_oscillator',
        domainType: 'science',
        column: 'right',
        phaseIndex: 3,
        pauseForInteraction: true,
        title: 'Pasangkan Fenomena Bumi & Atmosfer',
        wirePairs: [
          { id: 'ecyc1', leftLabel: 'Kemiringan sumbu rotasi 23,5°', rightLabel: 'Penyebab pergantian 4 musim' },
          { id: 'ecyc2', leftLabel: 'Kondensasi uap air di awan', rightLabel: 'Perubahan gas menjadi titik air' },
          { id: 'ecyc3', leftLabel: 'Inti Luar Bumi (Fe-Ni cair)', rightLabel: 'Pembangkit medan magnet Bumi' },
        ],
        socraticPrompt: 'Hubungkan ketiga konsep kebumian di kiri dengan penjelasannya!',
      },
    };
  }

  if (/\b(?:gerhana\s*(?:matahari|bulan)|fase\s*bulan|tata\s*surya|rotasi\s*bumi|revolusi\s*bumi|lempeng\s*tektonik|subduksi)\b/i.test(ql)) {
    const isTect = /lempeng|tektonik|subduksi/i.test(ql);
    return {
      teachStep: {
        id: 'wb_teach_earth_space',
        kind: 'mind_map',
        inkPalette: 'indigo_constellation',
        column: 'left',
        phaseIndex: 1,
        pauseForInteraction: false,
        title: isTect ? 'Penjelasan Pergerakan Lempeng Tektonik Bumi' : 'Penjelasan Fase Bulan, Gerhana Matahari & Gerhana Bulan',
        metaphorCenterLabel: isTect ? 'Lempeng Tektonik' : 'Orbit & Gerhana',
        branches: isTect
          ? [
              { label: '1. Konvergen (Bertumbukan)', sublabel: 'Lempeng saling mendekat; subduksi memicu palung laut dalam & jalur gunung berapi aktif.', icon: 'warn', color: '#DC2626' },
              { label: '2. Divergen & Transform', sublabel: 'Divergen saling menjauh membentuk dasar samudra baru; Transform bergeser sejajar memicu gempa sesar.', icon: 'bolt', color: '#0284C7' },
            ]
          : [
              { label: '1. Gerhana Matahari (Matahari - Bulan - Bumi)', sublabel: 'Terjadi pada fase Bulan Baru saat bayangan inti (Umbra) Bulan jatuh menutupi sebagian permukaan Bumi.', icon: 'star', color: '#F59E0B' },
              { label: '2. Gerhana Bulan (Matahari - Bumi - Bulan)', sublabel: 'Terjadi pada fase Bulan Purnama saat Bulan masuk ke dalam kerucut bayangan Umbra Bumi.', icon: 'check', color: '#3B82F6' },
            ],
        spokenNarration: isTect
          ? 'Kerak bumi terbagi atas lempeng-lempeng yang bergerak di atas astenosfer panas: tumbukan konvergen melahirkan gunung api, divergen membuka dasar samudra, dan pergeseran transform memicu gempa sesar.'
          : 'Kunci membedakan gerhana ada pada siapa yang berada di tengah: jika Bulan di tengah menghalangi cahaya Matahari ke Bumi itu Gerhana Matahari, sedangkan jika Bumi di tengah menghalangi cahaya ke Bulan Purnama itu Gerhana Bulan.',
      },
      sandboxStep: {
        id: 'wb_sandbox_earth_space',
        kind: 'interactive_mechanic',
        mechanic: 'experiment_sandbox',
        sandboxKind: 'earth_space_simulator',
        sandboxParams: { earthMode: isTect ? 'tectonic_plates' : 'moon_eclipse', orbitDeg: /gerhana\s*bulan|purnama/i.test(ql) ? 180 : 0 },
        inkPalette: 'indigo_constellation',
        domainType: 'science',
        column: 'left',
        phaseIndex: 2,
        pauseForInteraction: true,
        title: isTect ? 'Simulator Tumbukan & Geseran Lempeng Tektonik' : 'Simulator Orbit Bulan, Fase Terang & Bayangan Gerhana',
        socraticPrompt: isTect
          ? 'Uji tombol Konvergen, Divergen, dan Transform untuk mengamati pergerakan kerak bumi!'
          : 'Geser sudut orbit Bulan dari 0° sampai 360° untuk melihat perubahan penampakan Bulan dari Bumi serta posisi Gerhana!',
      },
      probeStep: {
        id: 'wb_probe_earth_space',
        kind: 'interactive_mechanic',
        mechanic: 'wire_node_connector',
        inkPalette: 'amber_fulcrum',
        domainType: 'science',
        column: 'right',
        phaseIndex: 3,
        pauseForInteraction: true,
        title: isTect ? 'Hubungkan Jenis Batas Lempeng' : 'Susunan Posisi Gerhana & Fase Bulan',
        wirePairs: isTect
          ? [
              { id: 'tc1', leftLabel: 'Konvergen ( → ← )', rightLabel: 'Subduksi gunung berapi & palung' },
              { id: 'tc2', leftLabel: 'Divergen ( ← → )', rightLabel: 'Punggung tengah samudra baru' },
              { id: 'tc3', leftLabel: 'Transform ( ⇅ )', rightLabel: 'Patahan geser pemicu gempa' },
            ]
          : [
              { id: 'ec1', leftLabel: 'Matahari — Bulan — Bumi', rightLabel: 'Gerhana Matahari (Bulan Baru)' },
              { id: 'ec2', leftLabel: 'Matahari — Bumi — Bulan', rightLabel: 'Gerhana Bulan (Bulan Purnama)' },
              { id: 'ec3', leftLabel: 'Bayangan gelap inti', rightLabel: 'Umbra (Gerhana Total)' },
            ],
        socraticPrompt: 'Pasangkan fenomena kebumian/antariksa di kiri dengan penjelasannya!',
      },
    };
  }

  // =========================================================================
  // C. FISIKA LANJUTAN (Parabola, Energi Mekanik, Archimedes, Tuas, Seri-Paralel, Optik, Gelombang, Kalor)
  // =========================================================================
  if (/\b(?:gerak\s*parabola|sudut\s*elevasi|peluru\s*meriam)\b/i.test(ql)) {
    const angM = q.match(/(\d+)\s*(?:derajat|°)/i);
    const vM = q.match(/(\d+)\s*m\s*\/\s*s/i);
    const ang = angM ? Number(angM[1]) : 45;
    const vel = vM ? Number(vM[1]) : 20;
    const rad = (ang * Math.PI) / 180;
    const hMax = Number(((vel * Math.sin(rad)) ** 2 / 20).toFixed(1));
    return {
      teachStep: {
        id: 'wb_teach_projectile',
        kind: 'mind_map',
        inkPalette: 'terracotta_atelier',
        column: 'left',
        phaseIndex: 1,
        pauseForInteraction: false,
        title: 'Penjelasan Gerak Parabola (Perpaduan GLB & GLBB)',
        metaphorCenterLabel: 'Gerak Parabola',
        branches: [
          { label: '1. Sumbu Mendatar X (GLB)', sublabel: 'Kecepatan mendatar vₓ = v₀ cos θ selalu TETAP karena tidak ada percepatan mendatar.', icon: 'check', color: '#0284C7' },
          { label: '2. Sumbu Vertikal Y (GLBB)', sublabel: 'Kecepatan vertikal dipengaruhi gravitasi g; di titik puncak tertinggi kecepatan vertikal vᵧ = 0!', example: 'Jarak terjauh maksimum dicapai tepat pada sudut θ = 45°', icon: 'bolt', color: '#EA580C' },
        ],
        spokenNarration: 'Gerak parabola adalah gabungan gerak lurus beraturan di arah mendatar dan gerak diperlambat gravitasi di arah vertikal. Ingat, tepat di puncak tertinggi kecepatan vertikalnya nol, dan jarak tembak terjauh dicapai pada sudut 45 derajat.',
      },
      sandboxStep: {
        id: 'wb_sandbox_projectile',
        kind: 'interactive_mechanic',
        mechanic: 'experiment_sandbox',
        sandboxKind: 'newton_motion_track',
        sandboxParams: { physMode: 'projectile', angleDeg: ang, v0: vel },
        inkPalette: 'terracotta_atelier',
        domainType: 'physics',
        column: 'left',
        phaseIndex: 2,
        pauseForInteraction: true,
        title: `Lab Meriam Gerak Parabola ($\\theta = ${ang}^\\circ, v_0 = ${vel}\\text{ m/s}$)`,
        socraticPrompt: 'Ubah sudut elevasi θ (coba bandingkan 30°, 45°, dan 60°) lalu tekan Tembakkan Meriam!',
      },
      probeStep: {
        id: 'wb_probe_projectile',
        kind: 'step_derivation',
        inkPalette: 'cobalt_blueprint',
        domainType: 'physics',
        column: 'right',
        phaseIndex: 3,
        pauseForInteraction: true,
        title: 'Hitung Tinggi Maksimum ($g = 10\\text{ m/s}^2$)',
        derivationSteps: [
          { latex: `h_{\\max} = \\frac{v_0^2 \\sin^2(${ang}^\\circ)}{2g}`, sideOp: 'Saat vy = 0 di puncak' },
          { latex: `h_{\\max} = ?`, isInteractiveBlank: true, expectedValue: `${hMax} m`, choices: [`${hMax} m`, `${(hMax * 2).toFixed(1)} m`, `${vel} m`], hint: 'Kuadratkan komponen kecepatan vertikal lalu bagi 20!' },
        ],
        socraticPrompt: `Berapa tinggi maksimum yang dicapai peluru?`,
      },
    };
  }

  if (/\b(?:energi\s*potensial|energi\s*kinetik|energi\s*mekanik|kekekalan\s*energi)\b/i.test(ql)) {
    const mM = q.match(/(\d+)\s*kg/i);
    const hM = q.match(/(\d+)\s*m(?:eter)?\b/i);
    const m = mM ? Number(mM[1]) : 2;
    const h = hM ? Number(hM[1]) : 10;
    const ep = m * 10 * h;
    return {
      teachStep: {
        id: 'wb_teach_energy',
        kind: 'mind_map',
        inkPalette: 'violet_prism',
        column: 'left',
        phaseIndex: 1,
        pauseForInteraction: false,
        title: 'Penjelasan Energi Potensial, Kinetik & Kekekalan Energi Mekanik',
        metaphorCenterLabel: 'EM = EP + EK',
        branches: [
          { label: '1. Energi Potensial (EP = m·g·h)', sublabel: 'Energi karena ketinggian benda; bernilai maksimum saat benda diam di puncak.', icon: 'star', color: '#0284C7' },
          { label: '2. Energi Kinetik (EK = ½·m·v²)', sublabel: 'Energi karena kecepatan gerak; saat benda turun ke dasar, EP berubah seluruhnya menjadi EK!', example: `Contoh m=${m}kg, h=${h}m → EM tetap ${ep} Joule`, icon: 'bolt', color: '#16A34A' },
        ],
        spokenNarration: 'Hukum Kekekalan Energi Mekanik menyatakan jumlah Energi Potensial ditambah Energi Kinetik selalu tetap jika tanpa gesekan. Di puncak lintasan energi potensialnya penuh, lalu saat meluncur ke dasar berubah menjadi energi kinetik.',
      },
      sandboxStep: {
        id: 'wb_sandbox_energy',
        kind: 'interactive_mechanic',
        mechanic: 'experiment_sandbox',
        sandboxKind: 'newton_motion_track',
        sandboxParams: { physMode: 'energy_coaster', massKg: m, heightM: h },
        inkPalette: 'violet_prism',
        domainType: 'physics',
        column: 'left',
        phaseIndex: 2,
        pauseForInteraction: true,
        title: `Lintasan Roller-Coaster Kekekalan Energi ($m=${m}\\text{ kg}, h=${h}\\text{ m}$)`,
        socraticPrompt: 'Tekan Ayunkan Bola 60 FPS atau geser posisi bola untuk melihat batang EP dan EK saling bertukar sementara EM tetap!',
      },
      probeStep: {
        id: 'wb_probe_energy',
        kind: 'step_derivation',
        inkPalette: 'emerald_botanical',
        domainType: 'physics',
        column: 'right',
        phaseIndex: 3,
        pauseForInteraction: true,
        title: `Hitung Energi Potensial di Puncak ($g = 10\\text{ m/s}^2$)`,
        derivationSteps: [
          { latex: `EP = m \\cdot g \\cdot h = ${m} \\cdot 10 \\cdot ${h}`, sideOp: 'Kalikan massa, g, dan tinggi' },
          { latex: `EP = ?`, isInteractiveBlank: true, expectedValue: `${ep} J`, choices: [`${ep} J`, `${m * h} J`, `${ep / 2} J`], hint: `Kalikan ${m} × 10 × ${h}!` },
        ],
        socraticPrompt: `Berapa besar Energi Potensial benda ${m} kg pada ketinggian ${h} m?`,
      },
    };
  }

  if (/\b(?:archimedes|terapung|melayang.*tenggelam|tekanan\s*hidrostatis|gaya\s*apung)\b/i.test(ql)) {
    return {
      teachStep: {
        id: 'wb_teach_archimedes',
        kind: 'mind_map',
        inkPalette: 'cobalt_blueprint',
        column: 'left',
        phaseIndex: 1,
        pauseForInteraction: false,
        title: 'Penjelasan Hukum Archimedes & Tekanan Hidrostatis',
        metaphorCenterLabel: 'Gaya Apung & ρ',
        branches: [
          { label: '1. Tiga Posisi Benda', sublabel: 'Terapung jika ρ benda < ρ cairan; Melayang jika ρ benda = ρ cairan; Tenggelam jika ρ benda > ρ cairan.', icon: 'star', color: '#0284C7' },
          { label: '2. Tekanan Hidrostatis (P = ρ·g·h)', sublabel: 'Makin dalam posisi penyelam dari permukaan air (h makin besar), tekanan air makin kuat.', icon: 'bolt', color: '#16A34A' },
        ],
        spokenNarration: 'Nasib benda di dalam zat cair ditentukan oleh perbandingan massa jenisnya: jika massa jenis benda lebih kecil dari cairan ia terapung, sama persis ia melayang, dan jika lebih rapat ia tenggelam.',
      },
      sandboxStep: {
        id: 'wb_sandbox_archimedes',
        kind: 'interactive_mechanic',
        mechanic: 'experiment_sandbox',
        sandboxKind: 'newton_motion_track',
        sandboxParams: { physMode: 'archimedes', objDensity: 0.8, fluidDensity: 1.0 },
        inkPalette: 'cobalt_blueprint',
        domainType: 'physics',
        column: 'left',
        phaseIndex: 2,
        pauseForInteraction: true,
        title: 'Tangki Eksperimen Archimedes: Ubah Massa Jenis Benda & Cairan',
        socraticPrompt: 'Naik-turunkan massa jenis benda dan massa jenis cairan untuk menguji kondisi Terapung, Melayang, dan Tenggelam!',
      },
      probeStep: {
        id: 'wb_probe_archimedes',
        kind: 'interactive_mechanic',
        mechanic: 'wire_node_connector',
        inkPalette: 'teal_oscillator',
        domainType: 'physics',
        column: 'right',
        phaseIndex: 3,
        pauseForInteraction: true,
        title: 'Hubungkan Perbandingan Massa Jenis (ρ)',
        wirePairs: [
          { id: 'ar1', leftLabel: 'Kayu (0,6 g/cm³) di air (1,0 g/cm³)', rightLabel: 'Terapung (ρ benda < ρ air)' },
          { id: 'ar2', leftLabel: 'Telur di air garam (ρ sama)', rightLabel: 'Melayang di tengah' },
          { id: 'ar3', leftLabel: 'Besi (7,8 g/cm³) di air', rightLabel: 'Tenggelam ke dasar' },
        ],
        socraticPrompt: 'Pasangkan kondisi benda dengan hasil terapung, melayang, atau tenggelam!',
      },
    };
  }

  if (/\b(?:pengungkit|tuas|pesawat\s*sederhana|keuntungan\s*mekanis|momen\s*gaya|torsi)\b/i.test(ql)) {
    return {
      teachStep: {
        id: 'wb_teach_lever',
        kind: 'mind_map',
        inkPalette: 'amber_fulcrum',
        column: 'left',
        phaseIndex: 1,
        pauseForInteraction: false,
        title: 'Penjelasan Pesawat Sederhana Tuas (Pengungkit)',
        metaphorCenterLabel: 'W × lb = F × lk',
        branches: [
          { label: '1. Syarat Seimbang Tuas', sublabel: 'Beban dikali lengan beban sama dengan Kuasa dikali lengan kuasa: W × lb = F × lk.', icon: 'star', color: '#D97706' },
          { label: '2. Keuntungan Mekanis (KM = lk / lb)', sublabel: 'Makin panjang lengan kuasa (lk), gaya F yang dibutuhkan untuk mengangkat beban berat makin ringan!', icon: 'check', color: '#16A34A' },
        ],
        spokenNarration: 'Rahasia pengungkit adalah memperpanjang lengan kuasa: jika lengan kuasa tiga kali lebih panjang dari lengan beban, kamu cukup mengeluarkan sepertiga gaya untuk mengangkat beban tersebut!',
      },
      sandboxStep: {
        id: 'wb_sandbox_lever',
        kind: 'interactive_mechanic',
        mechanic: 'experiment_sandbox',
        sandboxKind: 'newton_motion_track',
        sandboxParams: { physMode: 'lever_torque', loadW: 120, armB: 2, armK: 6 },
        inkPalette: 'amber_fulcrum',
        domainType: 'physics',
        column: 'left',
        phaseIndex: 2,
        pauseForInteraction: true,
        title: 'Lab Keseimbangan Tuas & Keuntungan Mekanis',
        socraticPrompt: 'Atur panjang Lengan Kuasa (lk) dan Gaya Kuasa (F) sampai batang pengungkit mendatar seimbang!',
      },
      probeStep: {
        id: 'wb_probe_lever',
        kind: 'step_derivation',
        inkPalette: 'cobalt_blueprint',
        domainType: 'physics',
        column: 'right',
        phaseIndex: 3,
        pauseForInteraction: true,
        title: 'Hitung Gaya Kuasa ($W=120\\text{ N}, l_b=2\\text{ m}, l_k=6\\text{ m}$)',
        derivationSteps: [
          { latex: `W \\cdot l_b = F \\cdot l_k \\implies 120 \\cdot 2 = F \\cdot 6`, sideOp: 'KM = 6/2 = 3×' },
          { latex: `F = \\frac{240}{6} = ?`, isInteractiveBlank: true, expectedValue: '40 N', choices: ['40 N', '120 N', '360 N'], hint: 'Bagi 240 dengan lengan kuasa 6!' },
        ],
        socraticPrompt: 'Berapa gaya kuasa minimum F untuk menyeimbangkan beban 120 N?',
      },
    };
  }

  if (/\b(?:rangkaian\s*seri|rangkaian\s*paralel|seri\s*dan\s*paralel|hukum\s*ohm|kuat\s*arus\s*listrik|hambatan\s*pengganti)\b/i.test(ql)) {
    const isPar = /paralel/i.test(ql);
    const isSer = /seri/i.test(ql) && !isPar;
    const vM = q.match(/(\d+)\s*v(?:olt)?\b/i);
    const rM = q.match(/(\d+)\s*(?:ohm|Ω)/i);
    const V = vM ? Number(vM[1]) : 12;
    const R = rM ? Math.max(1, Number(rM[1])) : 4;
    const topo = isPar ? 'parallel' : isSer ? 'series' : 'single';
    return {
      teachStep: {
        id: 'wb_teach_circuit',
        kind: 'mind_map',
        inkPalette: 'amber_fulcrum',
        column: 'left',
        phaseIndex: 1,
        pauseForInteraction: false,
        title: 'Penjelasan Hukum Ohm, Rangkaian Seri vs Rangkaian Paralel',
        metaphorCenterLabel: 'Listrik Dinamis',
        branches: [
          { label: '1. Hukum Ohm (V = I × R)', sublabel: 'Kuat arus I = V / R: makin besar tegangan baterai arus makin deras; makin besar hambatan arus mengecil.', icon: 'bolt', color: '#D97706' },
          { label: '2. Seri vs Paralel', sublabel: 'Seri (sejalur): R_tot = R₁+R₂, jika 1 lampu dicabut semua mati! Paralel (bercabang): tegangan tiap cabang sama, 1 lampu dicabut cabang lain tetap menyala!', icon: 'check', color: '#0284C7' },
        ],
        spokenNarration: 'Dalam rangkaian listrik berlaku Hukum Ohm I sama dengan V dibagi R. Bedakan juga rangkaian seri dan paralel: pada rangkaian seri arus hanya punya satu jalan sehingga bila satu lampu putus lampu lain ikut mati, sedangkan rangkaian rumah memakai paralel agar tiap cabang menyala mandiri.',
      },
      sandboxStep: {
        id: 'wb_sandbox_circuit',
        kind: 'interactive_mechanic',
        mechanic: 'experiment_sandbox',
        sandboxKind: 'circuit_ohm_live',
        sandboxParams: { topology: topo, targetV: V, targetR: R },
        inkPalette: 'amber_fulcrum',
        domainType: 'physics',
        column: 'left',
        phaseIndex: 2,
        pauseForInteraction: true,
        title: 'Lab Rangkaian Listrik Hidup: Uji Ohm, Seri, Paralel & Cabut Bohlam!',
        socraticPrompt: 'Beralihlah antara 1 Lampu, 2 Lampu SERI, dan 2 Lampu PARALEL, lalu ketuk "Lepas Lampu 1" untuk membuktikan bedanya secara nyata!',
      },
      probeStep: {
        id: 'wb_probe_circuit',
        kind: 'step_derivation',
        inkPalette: 'emerald_botanical',
        domainType: 'physics',
        column: 'right',
        phaseIndex: 3,
        pauseForInteraction: true,
        title: `Hitung Kuat Arus ($V = ${V}\\text{ V}, R = ${R}\\;\\Omega$)`,
        derivationSteps: [
          { latex: `I = \\frac{V}{R} = \\frac{${V}}{${R}}`, sideOp: 'Bagi tegangan dengan hambatan' },
          { latex: `I = ?`, isInteractiveBlank: true, expectedValue: `${Number((V / R).toFixed(2))} A`, choices: [`${Number((V / R).toFixed(2))} A`, `${V * R} A`, `${V + R} A`], hint: `Bagi ${V} Volt dengan ${R} Ohm!` },
        ],
        socraticPrompt: `Berapa kuat arus listrik yang mengalir pada hambatan ${R} Ω dengan baterai ${V} V?`,
      },
    };
  }

  if (/\b(?:lensa\s*(?:cembung|cekung)|cermin\s*(?:cekung|cembung)|dispersi\s*cahaya|prisma\s*kaca|spektrum\s*pelangi|pembiasan|jarak\s*fokus|bayangan\s*nyata|gelombang\s*(?:transversal|bunyi)|cepat\s*rambat\s*gelombang)\b/i.test(ql)) {
    const isWave = /gelombang|frekuensi|amplitudo|cepat\s*rambat/i.test(ql);
    const isPrism = /dispersi|prisma|pelangi/i.test(ql);
    const isMirror = /cermin/i.test(ql);
    const waveMode = isWave ? 'transverse_wave' : isPrism ? 'prism_dispersion' : isMirror ? 'mirror_ray' : 'lens_mirror_ray';
    const lensType = isMirror
      ? /cembung/i.test(ql)
        ? 'concave'
        : 'convex'
      : /cekung/i.test(ql)
        ? 'concave'
        : 'convex';
    return {
      teachStep: {
        id: 'wb_teach_optics_wave',
        kind: 'mind_map',
        inkPalette: 'teal_oscillator',
        column: 'left',
        phaseIndex: 1,
        pauseForInteraction: false,
        title: isWave
          ? 'Penjelasan Besaran Gelombang (v = λ × f)'
          : isPrism
            ? 'Penjelasan Dispersi Cahaya Polikromatik pada Prisma (Me-Ji-Ku-Hi-Bi-Ni-U)'
            : isMirror
              ? 'Penjelasan Pemantulan Sinar Istimewa Cermin Cekung (+f) & Cembung (-f)'
              : 'Penjelasan Sinar Istimewa & Rumus Lensa (1/f = 1/s + 1/s\')',
        metaphorCenterLabel: isWave ? 'Gelombang' : isPrism ? 'Dispersi Prisma' : 'Optik Geometri',
        branches: isWave
          ? [
              { label: '1. Frekuensi (f) & Panjang Gelombang (λ)', sublabel: 'Frekuensi adalah banyaknya gelombang tiap detik (Hz). Pada medium sama, makin besar f maka λ makin pendek.', icon: 'bolt', color: '#0D9488' },
              { label: '2. Amplitudo (A)', sublabel: 'Simpangan terjauh puncak gelombang yang menentukan kuat-lemahnya energi/bunyi.', icon: 'star', color: '#D97706' },
            ]
          : isPrism
            ? [
                { label: '1. Cahaya Putih = Polikromatik', sublabel: 'Terurai menjadi 7 spektrum warna monokromatik karena tiap warna punya indeks bias berbeda di kaca.', icon: 'star', color: '#EF4444' },
                { label: '2. Sudut Deviasi Merah vs Ungu', sublabel: 'Merah berpanjang gelombang terbesar dibelokkan paling kecil; Ungu berpanjang gelombang terpendek dibelokkan paling tajam!', icon: 'bolt', color: '#7C3AED' },
              ]
            : [
                { label: '1. Konvergen (+f: Lensa Cembung / Cermin Cekung)', sublabel: 'Mengumpulkan sinar. Jika s > f bayangan NYATA & TERBALIK; jika s < f bayangan MAYA, TEGAK, DIPERBESAR!', icon: 'star', color: '#0284C7' },
                { label: '2. Divergen (-f: Lensa Cekung / Cermin Cembung)', sublabel: 'Menyebarkan sinar; bayangan yang terbentuk SELALU Maya, Tegak, dan Diperkecil (spion jalan!).', icon: 'check', color: '#7C3AED' },
              ],
        spokenNarration: isWave
          ? 'Cepat rambat gelombang v adalah hasil kali panjang satu gelombang lambda dengan frekuensi f. Amati bahwa saat frekuensi dinaikkan, gelombang makin rapat sedangkan tinggi puncak diatur oleh amplitudo.'
          : isPrism
            ? 'Saat seberkas cahaya putih menembus prisma kaca, warna merah dibiaskan paling landai sedangkan warna ungu dibiaskan paling curam sehingga terurai menjadi spektrum pelangi.'
            : 'Letak benda terhadap titik fokus F menentukan sifat bayangan: di ruang lebih jauh dari F bayangan bersifat nyata dan terbalik, namun begitu benda digeser lebih dekat dari F bayangan berubah menjadi maya, tegak, dan diperbesar.',
      },
      sandboxStep: {
        id: 'wb_sandbox_optics_wave',
        kind: 'interactive_mechanic',
        mechanic: 'experiment_sandbox',
        sandboxKind: 'optics_wave_lab',
        sandboxParams: { waveMode, lensType },
        inkPalette: 'teal_oscillator',
        domainType: 'physics',
        column: 'left',
        phaseIndex: 2,
        pauseForInteraction: true,
        title: isWave
          ? 'Osilator Gelombang Hidup: Ubah Frekuensi & Amplitudo'
          : isPrism
            ? 'Prisma Kaca Dispersi Cahaya Pelangi (Me-Ji-Ku-Hi-Bi-Ni-U)'
            : isMirror
              ? 'Lab Pemantulan Sinar Istimewa Cermin Cekung & Cembung'
              : 'Meja Sinar Optik: Geser Benda Melintasi Fokus F & 2F!',
        socraticPrompt: isWave
          ? 'Geser tuas Frekuensi (Hz) dan Amplitudo (cm) untuk melihat perubahan rapat dan tinggi gelombang!'
          : isPrism
            ? 'Naikkan indeks bias kaca prisma untuk memperlebar tebaran spektrum 7 warna pelangi!'
            : 'Geser jarak benda (s) melewati 2F dan F, serta bandingkan sifat bayangannya!',
      },
      probeStep: {
        id: 'wb_probe_optics_wave',
        kind: 'step_derivation',
        inkPalette: 'cobalt_blueprint',
        domainType: 'physics',
        column: 'right',
        phaseIndex: 3,
        pauseForInteraction: true,
        title: isWave ? 'Hitung Cepat Rambat ($\\lambda = 3\\text{ m}, f = 4\\text{ Hz}$)' : 'Hitung Jarak Bayangan ($f = 6\\text{ cm}, s = 12\\text{ cm}$)',
        derivationSteps: isWave
          ? [
              { latex: `v = \\lambda \\times f = 3 \\times 4`, sideOp: 'Kalikan λ dengan f' },
              { latex: `v = ?`, isInteractiveBlank: true, expectedValue: '12 m/s', choices: ['12 m/s', '7 m/s', '0.75 m/s'], hint: 'Kalikan 3 meter dengan 4 Hz!' },
            ]
          : [
              { latex: `\\frac{1}{s'} = \\frac{1}{f} - \\frac{1}{s} = \\frac{1}{6} - \\frac{1}{12} = \\frac{1}{12}`, sideOp: 'Benda tepat di 2F' },
              { latex: `s' = ?`, isInteractiveBlank: true, expectedValue: '12 cm', choices: ['12 cm', '6 cm', '4 cm'], hint: 'Balik pecahan 1/12 menjadi s\' = 12 cm!' },
            ],
        socraticPrompt: isWave ? 'Berapa cepat rambat gelombang tersebut?' : 'Berapa jarak bayangan s\' jika benda berada di 12 cm di depan lensa berfokus 6 cm?',
      },
    };
  }

  if (/\b(?:kalor|asas\s*black|perubahan\s*wujud|melebur|menguap|titik\s*didih)\b/i.test(ql)) {
    return {
      teachStep: {
        id: 'wb_teach_thermo',
        kind: 'mind_map',
        inkPalette: 'crimson_scalpel',
        column: 'left',
        phaseIndex: 1,
        pauseForInteraction: false,
        title: 'Penjelasan Kalor Sensibel (Q = m·c·ΔT) & Kalor Laten Perubahan Wujud',
        metaphorCenterLabel: 'Kalor & Wujud Zat',
        branches: [
          { label: '1. Kalor Menaikkan Suhu (Q = m·c·ΔT)', sublabel: 'Saat zat tidak berubah wujud, pemberian kalor langsung menaikkan suhu (grafik miring naik).', icon: 'bolt', color: '#DC2626' },
          { label: '2. Kalor Laten Lebur & Uap (Suhu Tetap!)', sublabel: 'Saat es melebur di 0°C (Q = m·L) dan air mendidih di 100°C (Q = m·U), suhu BERHENTI naik karena energi dipakai memutus ikatan molekul!', icon: 'warn', color: '#0284C7' },
        ],
        spokenNarration: 'Jebakan paling sering pada bab Kalor adalah mengira suhu selalu naik saat dipanaskan. Padahal tepat di 0 derajat saat es mencair dan di 100 derajat saat air mendidih, suhu diam mendatar karena seluruh kalor dipakai untuk mengubah wujud zat!',
      },
      sandboxStep: {
        id: 'wb_sandbox_thermo',
        kind: 'interactive_mechanic',
        mechanic: 'experiment_sandbox',
        sandboxKind: 'thermo_matter_lab',
        inkPalette: 'crimson_scalpel',
        domainType: 'physics',
        column: 'left',
        phaseIndex: 2,
        pauseForInteraction: true,
        title: 'Lab Pemanasan Es → Air → Uap & Gerak Molekul',
        socraticPrompt: 'Geser pemanas dari kiri ke kanan melewati titik 0°C dan 100°C, lalu amati garis mendatar pada grafik suhu serta renggangnya molekul!',
      },
      probeStep: {
        id: 'wb_probe_thermo',
        kind: 'interactive_mechanic',
        mechanic: 'wire_node_connector',
        inkPalette: 'amber_fulcrum',
        domainType: 'physics',
        column: 'right',
        phaseIndex: 3,
        pauseForInteraction: true,
        title: 'Cocokkan Segmen Grafik Pemanasan Air',
        wirePairs: [
          { id: 'th1', leftLabel: 'Es mencair pada 0°C (mendatar)', rightLabel: 'Kalor Lebur Q = m × L (suhu tetap)' },
          { id: 'th2', leftLabel: 'Air 0°C naik ke 100°C (miring)', rightLabel: 'Kalor Jenis Q = m × c × ΔT' },
          { id: 'th3', leftLabel: 'Air mendidih jadi uap 100°C', rightLabel: 'Kalor Uap Q = m × U (suhu tetap)' },
        ],
        socraticPrompt: 'Hubungkan tiap tahap pemanasan dengan rumus kalor yang bekerja!',
      },
    };
  }

  // =========================================================================
  // D. MATEMATIKA LENGKAP (3D 7 Bangun Ruang, 2D Geometri, SPLDV/Eksponen/Kuadrat/Trig/Kalkulus, Transformasi, Terapan)
  // =========================================================================
  if (/\b(?:kubus|balok|limas|tabung|kerucut|prisma|(?:volume|luas(?:\s*permukaan)?|jari[- ]?jari)\s*bola|bangun\s*ruang\s*bola|jaring[- ]?jaring|bangun\s*ruang)\b/i.test(ql)) {
    const solidMode = /balok/i.test(ql)
      ? 'cuboid'
      : /limas/i.test(ql)
        ? 'pyramid'
        : /prisma/i.test(ql)
          ? 'prism_tri'
          : /kerucut/i.test(ql)
            ? 'cone'
            : /bola/i.test(ql)
              ? 'sphere'
              : /tabung/i.test(ql)
                ? 'cylinder'
                : 'cube';
    const solidLabel =
      solidMode === 'cuboid'
        ? 'Balok'
        : solidMode === 'pyramid'
          ? 'Limas Segiempat'
          : solidMode === 'prism_tri'
            ? 'Prisma Segitiga'
            : solidMode === 'cone'
              ? 'Kerucut'
              : solidMode === 'sphere'
                ? 'Bola'
                : solidMode === 'cylinder'
                  ? 'Tabung'
                  : 'Kubus';
    const nums = (q.match(/\d+/g) || []).map(Number).filter((n) => n > 0 && n <= 30);
    const namedS = q.match(/(?:rusuk|sisi|alas|\bs)\s*(?:=\s*)?(\d+)/i);
    const namedP = q.match(/(?:panjang|\bp)\s*(?:=\s*)?(\d+)/i);
    const namedL = q.match(/(?:lebar|\bl)\s*(?:=\s*)?(\d+)/i);
    const namedT = q.match(/(?:tinggi|\bt)\s*(?:=\s*)?(\d+)/i);
    const namedR = q.match(/(?:jari[- ]?jari|radius|\br)\s*(?:=\s*)?(\d+)/i);
    const sVal = namedS ? Number(namedS[1]) : nums[0] || 4;
    const pVal = namedP ? Number(namedP[1]) : nums[0] || 6;
    const lVal = namedL ? Number(namedL[1]) : nums[1] || 4;
    const tVal = namedT ? Number(namedT[1]) : nums[2] || nums[1] || (solidMode === 'cone' ? 8 : 5);
    const rVal = namedR ? Number(namedR[1]) : nums[0] || 6;
    return {
      teachStep: {
        id: 'wb_teach_first_cube_3d',
        kind: 'mind_map',
        inkPalette: 'emerald_botanical',
        column: 'left',
        phaseIndex: 1,
        pauseForInteraction: false,
        title: `Penjelasan Struktur 3D & Rumus ${solidLabel}`,
        metaphorCenterLabel: `${solidLabel} 3D`,
        branches: [
          {
            label: '1. Struktur & Jaring-Jaring',
            sublabel:
              solidMode === 'cone'
                ? 'Kerucut memiliki 1 alas lingkaran (πr²) dan 1 selimut juring lingkaran dengan garis pelukis s = √(r² + t²).'
                : solidMode === 'sphere'
                  ? 'Bola memiliki jarak permukaan sama ke titik pusat r tanpa rusuk maupun titik sudut.'
                  : solidMode === 'prism_tri'
                    ? 'Prisma segitiga memiliki 2 bidang segitiga kongruen (alas & tutup) dan 3 sisi tegak persegi panjang.'
                    : solidMode === 'cylinder'
                      ? 'Tabung tersusun dari 2 lingkaran tutup/alas dan 1 selimut persegi panjang selebar keliling lingkaran (2πr × t).'
                      : solidMode === 'pyramid'
                        ? 'Limas segiempat memiliki 1 alas persegi dan 4 sisi tegak segitiga yang bertemu di satu titik puncak.'
                        : solidMode === 'cuboid'
                          ? 'Balok memiliki 3 pasang sisi persegi panjang berhadapan (p×l, p×t, l×t), 12 rusuk, dan 8 titik sudut.'
                          : 'Kubus tersusun dari 6 sisi persegi identik, 12 rusuk sama panjang, dan 8 titik sudut.',
            icon: 'star',
            color: '#0284C7',
          },
          {
            label: '2. Rumus Luas & Volume',
            sublabel:
              solidMode === 'cone'
                ? 'Volume = ⅓ × π × r² × t · Luas Permukaan = π × r × (r + s).'
                : solidMode === 'sphere'
                  ? 'Volume = ⁴⁄₃ × π × r³ · Luas Permukaan = 4 × π × r² (setara 4 lingkaran besar!).'
                  : solidMode === 'prism_tri'
                    ? 'Volume = Luas Segitiga Alas × Tinggi Prisma.'
                    : solidMode === 'cylinder'
                      ? 'Volume = π × r² × t · Luas Selimut = 2 × π × r × t.'
                      : solidMode === 'pyramid'
                        ? 'Volume = ⅓ × Luas Alas × Tinggi.'
                        : solidMode === 'cuboid'
                          ? 'Luas Permukaan = 2(pl + pt + lt) · Volume = p × l × t.'
                          : 'Luas Permukaan = 6 × s² · Volume = s³.',
            icon: 'check',
            color: '#16A34A',
          },
        ],
        spokenNarration:
          `Pahami dulu struktur ruang dan rumus ${solidLabel} di kartu penjelasan ini, lalu langsung lipat jaring-jaring dan putar 360 derajat di studio tiga dimensi di bawah!`,
      },
      sandboxStep: {
        id: 'wb_dyn_cube_3d_sandbox',
        kind: 'interactive_mechanic',
        mechanic: 'experiment_sandbox',
        sandboxKind: 'cube_3d_net',
        sandboxParams: { solidMode, sideCm: sVal, lenP: pVal, widL: lVal, heiT: tVal, cylR: rVal },
        inkPalette: 'cobalt_blueprint',
        domainType: 'math',
        column: 'left',
        phaseIndex: 2,
        pauseForInteraction: true,
        title: `Studio 3D Interaktif ${solidLabel}`,
        socraticPrompt: 'Geser tuas lipatan ke 100%, putar bentuk 3D 360° dengan jari/mouse, lalu tekan Uji Target Misi!',
      },
      probeStep: {
        id: 'wb_dyn_solid_deriv',
        kind: 'step_derivation',
        inkPalette: 'amber_fulcrum',
        domainType: 'math',
        column: 'right',
        phaseIndex: 3,
        pauseForInteraction: true,
        title: solidMode === 'cuboid' ? 'Hitung Volume Balok' : `Uji Perhitungan ${solidLabel}`,
        derivationSteps:
          solidMode === 'cuboid'
            ? [
                { latex: `V = p \\times l \\times t = ${pVal} \\times ${lVal} \\times ${tVal}`, sideOp: 'Kalikan 3 rusuk' },
                { latex: `V = ?`, isInteractiveBlank: true, expectedValue: `${pVal * lVal * tVal} cm³`, choices: [`${pVal * lVal * tVal} cm³`, `${2 * (pVal * lVal + pVal * tVal + lVal * tVal)} cm³`, `${pVal + lVal + tVal} cm³`], hint: `Kalikan ${pVal} × ${lVal} × ${tVal}!` },
              ]
            : [
                { latex: `L = 6 \\times s^2 = 6 \\times ${sVal}^2`, sideOp: '6 persegi kembar' },
                { latex: `L = 6 \\times ${sVal * sVal} = ?`, isInteractiveBlank: true, expectedValue: `${6 * sVal * sVal} cm²`, choices: [`${6 * sVal * sVal} cm²`, `${sVal ** 3} cm²`, `${4 * sVal * sVal} cm²`], hint: `Kalikan 6 dengan ${sVal * sVal}!` },
              ],
        socraticPrompt: solidMode === 'cuboid' ? 'Berapa hasil volume balok tersebut?' : `Berapa luas permukaan kubus berusuk ${sVal} cm?`,
      },
    };
  }

  if (/\b(?:spldv|sistem\s*persamaan\s*linear|eliminasi|substitusi|eksponen|logaritma|fungsi\s*kuadrat|persamaan\s*kuadrat|diskriminan|parabola|gradien|persamaan\s*garis|trigonometri|lingkaran\s*satuan|turunan|diferensial|integral|riemann|kalkulus)\b|x(?:\^2|²)\s*[+-]/i.test(ql)) {
    const graphMode =
      /spldv|sistem\s*persamaan|eliminasi|substitusi/i.test(ql)
        ? 'spldv'
        : /eksponen|logaritma/i.test(ql)
          ? 'exp_log'
          : /turunan|diferensial|integral|riemann|kalkulus/i.test(ql)
            ? 'calculus'
            : /trigonometri|sin\b|cos\b|lingkaran\s*satuan/i.test(ql)
              ? 'trig_unit_circle'
              : /gradien|persamaan\s*garis/i.test(ql)
                ? 'linear'
                : 'quadratic';
    return {
      teachStep: {
        id: 'wb_teach_cartesian',
        kind: 'mind_map',
        inkPalette: 'violet_prism',
        column: 'left',
        phaseIndex: 1,
        pauseForInteraction: false,
        title:
          graphMode === 'spldv'
            ? 'Penjelasan SPLDV: Solusi (x, y) Adalah Titik Potong Kedua Garis!'
            : graphMode === 'exp_log'
              ? 'Penjelasan Fungsi Eksponen (bˣ) & Invers Logaritma (ᵇlog x)'
              : graphMode === 'calculus'
                ? 'Penjelasan Kalkulus Visual: Turunan (Kemiringan) & Integral (Luas)'
                : graphMode === 'trig_unit_circle'
                  ? 'Penjelasan Trigonometri Lingkaran Satuan (Sin, Cos, Tan)'
                  : graphMode === 'linear'
                    ? 'Penjelasan Gradien & Persamaan Garis Lurus (y = mx + c)'
                    : 'Penjelasan Kurva Fungsi Kuadrat & Diskriminan (D = b² - 4ac)',
        metaphorCenterLabel: graphMode === 'spldv' ? 'Titik Potong SPLDV' : graphMode === 'calculus' ? 'Turunan & Integral' : 'Grafik Fungsi',
        branches:
          graphMode === 'spldv'
            ? [
                { label: '1. Arti Geometris Solusi SPLDV', sublabel: 'Pasangan (x, y) yang memenuhi KEDUA persamaan sekaligus tepat berada di titik potong kedua garis lurus.', icon: 'star', color: '#1D4ED8' },
                { label: '2. Sejajar = Tanpa Solusi', sublabel: 'Jika gradien kedua garis sama (m₁ = m₂) namun c₁ ≠ c₂, kedua garis sejajar dan tak pernah berpotongan!', icon: 'warn', color: '#DC2626' },
              ]
            : graphMode === 'exp_log'
              ? [
                  { label: '1. Eksponen y = bˣ', sublabel: 'Selalu memotong (0, 1) dan punya asimtot datar sumbu-X.', icon: 'bolt', color: '#7C3AED' },
                  { label: '2. Logaritma y = ᵇlog(x)', sublabel: 'Cerminan (invers) eksponen terhadap garis y = x; selalu memotong (1, 0)!', icon: 'check', color: '#0D9488' },
                ]
              : graphMode === 'calculus'
            ? [
                { label: '1. Turunan f\'(x) = Kemiringan Garis Singgung', sublabel: 'Mengukur laju perubahan sesaat di titik x. Untuk f(x) = xⁿ, turunannya n·xⁿ⁻¹.', icon: 'bolt', color: '#DC2626' },
                { label: '2. Integral ∫ f(x) dx = Akumulasi Luas', sublabel: 'Menjumlahkan keping persegi panjang tipis (Riemann) di bawah kurva.', icon: 'check', color: '#16A34A' },
              ]
            : graphMode === 'trig_unit_circle'
              ? [
                  { label: '1. Proyeksi Lingkaran Jari-Jari 1', sublabel: 'Koordinat mendatar X adalah cos θ (biru), dan tinggi vertikal Y adalah sin θ (merah).', icon: 'star', color: '#0284C7' },
                  { label: '2. Sudut Istimewa Wajib Hafal', sublabel: '0° (sin 0), 30° (sin ½), 45° (sin ½√2), 60° (sin ½√3), 90° (sin 1).', icon: 'check', color: '#16A34A' },
                ]
              : [
                  { label: '1. Peran Koefisien', sublabel: graphMode === 'linear' ? 'Gradien m mengatur kemiringan garis (Δy/Δx), sedangkan c adalah titik potong sumbu Y.' : 'a > 0 parabola senyum terbuka ke atas; a < 0 terbuka ke bawah.', icon: 'star', color: '#7C3AED' },
                  { label: '2. Titik Potong & Diskriminan', sublabel: graphMode === 'linear' ? 'm > 0 naik ke kanan, m < 0 turun ke kanan, m = 0 mendatar.' : 'D > 0 memotong sumbu X di 2 titik; D = 0 menyinggung 1 titik; D < 0 melayang.', icon: 'check', color: '#0284C7' },
                ],
        spokenNarration: 'Pahami dulu hubungan rumus dan bentuk kurvanya di kartu penjelasan ini, lalu langsung geser koefisien pada plotter grafik interaktif di bawah untuk melihat perubahan kurvanya secara real-time!',
      },
      sandboxStep: {
        id: 'wb_sandbox_cartesian',
        kind: 'interactive_mechanic',
        mechanic: 'experiment_sandbox',
        sandboxKind: 'cartesian_graph_lab',
        sandboxParams: { graphMode, calcSub: /integral|riemann/i.test(ql) ? 'integral' : 'derivative' },
        inkPalette: 'violet_prism',
        domainType: 'math',
        column: 'left',
        phaseIndex: 2,
        pauseForInteraction: true,
        title: 'Lab Eksperimen Grafik Kartesius Interaktif',
        socraticPrompt: 'Geser slider parameter untuk melihat langsung perubahan kemiringan, titik puncak, atau gelombang secara presisi!',
      },
      probeStep: {
        id: 'wb_probe_cartesian',
        kind: 'step_derivation',
        inkPalette: 'cobalt_blueprint',
        domainType: 'math',
        column: 'right',
        phaseIndex: 3,
        pauseForInteraction: true,
        title: graphMode === 'calculus' ? 'Uji Aturan Pangkat $f(x) = x^2$' : 'Uji Nilai Fungsi di $x = 2$',
        derivationSteps:
          graphMode === 'calculus'
            ? [
                { latex: `f(x) = x^2 \\implies f'(x) = 2x`, sideOp: 'Turunkan pangkat' },
                { latex: `f'(3) = 2 \\cdot 3 = ?`, isInteractiveBlank: true, expectedValue: '6', choices: ['6', '9', '3'], hint: 'Substitusi x = 3 ke 2x!' },
              ]
            : [
                { latex: `D = b^2 - 4ac = (-5)^2 - 4(1)(6) = 25 - 24`, sideOp: 'x² - 5x + 6 = 0' },
                { latex: `D = ?`, isInteractiveBlank: true, expectedValue: '1 (>0, 2 Akar)', choices: ['1 (>0, 2 Akar)', '0 (Kembar)', '-1 (Imajiner)'], hint: '25 dikurangi 24 sama dengan 1!' },
              ],
        socraticPrompt: 'Pilih nilai perhitungan yang tepat di bawah ini!',
      },
    };
  }

  if (/\b(?:statistika|mean|median|modus|rata[- ]?rata|peluang|ruang\s*sampel|lempar\s*dadu)\b/i.test(ql)) {
    const isProb = /peluang|sampel|dadu/i.test(ql);
    return {
      teachStep: {
        id: 'wb_teach_stats_prob',
        kind: 'mind_map',
        inkPalette: 'cobalt_blueprint',
        column: 'left',
        phaseIndex: 1,
        pauseForInteraction: false,
        title: isProb ? 'Penjelasan Peluang Teoretis & Ruang Sampel P(A) = n(A)/n(S)' : 'Penjelasan Ukuran Pemusatan Data: Mean, Median & Modus',
        metaphorCenterLabel: isProb ? 'Peluang P(A)' : 'Mean · Median · Modus',
        branches: isProb
          ? [
              { label: '1. Ruang Sampel n(S)', sublabel: 'Semua hasil yang mungkin terjadi: 1 dadu = 6, 2 dadu = 6 × 6 = 36 pasang.', icon: 'star', color: '#0284C7' },
              { label: '2. Titik Kejadian n(A)', sublabel: 'Pasangan yang memenuhi syarat soal, sehingga P(A) = n(A) / n(S) bernilai antara 0 sampai 1.', icon: 'check', color: '#16A34A' },
            ]
          : [
              { label: '1. Mean (Rata-Rata)', sublabel: 'Jumlah seluruh nilai data dibagi banyaknya data; peka terhadap nilai ekstrem.', icon: 'star', color: '#0284C7' },
              { label: '2. Median & Modus', sublabel: 'Median adalah nilai tengah setelah data DIURUTKAN; Modus adalah nilai yang paling sering muncul.', icon: 'check', color: '#16A34A' },
            ],
        spokenNarration: isProb
          ? 'Peluang suatu kejadian A adalah banyaknya titik kejadian yang diinginkan dibagi seluruh ruang sampel. Pada lemparan dua dadu terdapat 36 pasangan mata dadu.'
          : 'Jangan tertukar: Mean membagi rata jumlah seluruh data, Median mengambil angka tengah setelah data diurutkan dari terkecil, dan Modus mencari angka dengan frekuensi terbanyak.',
      },
      sandboxStep: {
        id: 'wb_sandbox_stats_prob',
        kind: 'interactive_mechanic',
        mechanic: 'experiment_sandbox',
        sandboxKind: 'stats_prob_lab',
        sandboxParams: { mode: isProb ? 'probability' : 'statistics', targetSum: 7 },
        inkPalette: 'cobalt_blueprint',
        domainType: 'math',
        column: 'left',
        phaseIndex: 2,
        pauseForInteraction: true,
        title: isProb ? 'Simulator Matriks 36 Ruang Sampel Dua Dadu' : 'Lab Batang Statistik Interaktif: Uji Mean vs Median',
        socraticPrompt: isProb
          ? 'Geser target jumlah mata dadu dari 2 sampai 12 untuk melihat sel mana saja yang menyala hijau!'
          : 'Naik-turunkan tinggi batang data dengan tombol + / - dan amati bagaimana Mean berubah dibanding Median!',
      },
      probeStep: {
        id: 'wb_probe_stats_prob',
        kind: 'step_derivation',
        inkPalette: 'emerald_botanical',
        domainType: 'math',
        column: 'right',
        phaseIndex: 3,
        pauseForInteraction: true,
        title: isProb ? 'Peluang Jumlah Dua Dadu = 7' : 'Hitung Mean dari Data 4, 7, 7, 9, 13',
        derivationSteps: isProb
          ? [
              { latex: `n(A) = 6 \\text{ pasang } \\{(1,6),(2,5),(3,4),(4,3),(5,2),(6,1)\\}, \\; n(S) = 36`, sideOp: 'Sederhanakan ÷6' },
              { latex: `P(A) = \\frac{6}{36} = ?`, isInteractiveBlank: true, expectedValue: '1/6', choices: ['1/6', '7/36', '1/12'], hint: 'Bagi pembilang dan penyebut 6/36 dengan 6!' },
            ]
          : [
              { latex: `\\bar{x} = \\frac{4 + 7 + 7 + 9 + 13}{5} = \\frac{40}{5}`, sideOp: '5 data' },
              { latex: `\\bar{x} = ?`, isInteractiveBlank: true, expectedValue: '8', choices: ['8', '7', '9'], hint: '40 dibagi 5!' },
            ],
        socraticPrompt: 'Pilih hasil perhitungan akhir yang tepat!',
      },
    };
  }

  if (/\b(?:jajar\s*genjang|trapesium|sudut\s*berpelurus|sudut\s*berpenyiku|busur\s*derajat)\b/i.test(ql)) {
    const isAng = /sudut|busur/i.test(ql);
    return {
      teachStep: {
        id: 'wb_teach_geo_extra',
        kind: 'mind_map',
        inkPalette: 'emerald_botanical',
        column: 'left',
        phaseIndex: 1,
        pauseForInteraction: false,
        title: isAng ? 'Penjelasan Hubungan Sudut Berpelurus (180°) & Berpenyiku (90°)' : 'Penjelasan Bukti Luas Jajar Genjang (Alas × Tinggi)',
        metaphorCenterLabel: isAng ? 'Sudut 90° & 180°' : 'Potong & Geser',
        branches: isAng
          ? [
              { label: '1. Sudut Berpelurus (Suplemen)', sublabel: 'Dua sudut di atas satu garis lurus jumlahnya selalu 180°.', icon: 'star', color: '#0284C7' },
              { label: '2. Sudut Berpenyiku (Komplemen)', sublabel: 'Dua sudut yang membentuk siku-siku jumlahnya tepat 90°.', icon: 'check', color: '#16A34A' },
            ]
          : [
              { label: '1. Kenapa Luas = Alas × Tinggi?', sublabel: 'Jika ujung miring kanan dipotong tegak lurus lalu digeser ke kiri, jajar genjang berubah persis menjadi persegi panjang a × t!', icon: 'star', color: '#D97706' },
              { label: '2. Awas Jebakan Sisi Miring!', sublabel: 'Tinggi t selalu garis TEGAK LURUS (90°) terhadap alas, bukan panjang sisi miringnya.', icon: 'warn', color: '#DC2626' },
            ],
        spokenNarration: isAng
          ? 'Ingat dua patokan sudut dasar: sudut berpelurus di atas garis lurus selalu berjumlah 180 derajat, sedangkan sudut berpenyiku berjumlah 90 derajat.'
          : 'Luas jajar genjang sama dengan alas dikali tinggi tegak lurus karena potongan segitiga di sisi kanan jika digeser ke kiri tepat menutup menjadi persegi panjang utuh!',
      },
      sandboxStep: {
        id: 'wb_sandbox_geo_extra',
        kind: 'interactive_mechanic',
        mechanic: 'experiment_sandbox',
        sandboxKind: 'geometry_2d_morph',
        sandboxParams: { shape: isAng ? 'angles' : 'parallelogram', angleDeg: 60, targetBase: 8, targetHeight: 5 },
        inkPalette: 'emerald_botanical',
        domainType: 'math',
        column: 'left',
        phaseIndex: 2,
        pauseForInteraction: true,
        title: isAng ? 'Busur Derajat Interaktif: Uji Pelurus & Penyiku' : 'Meja Eksperimen Potong & Geser Jajar Genjang',
        socraticPrompt: isAng ? 'Geser sinar sudut merah dari 10° sampai 170° untuk melihat nilai pelurus dan penyikunya!' : 'Geser tuas potongan segitiga dari 0% ke 100% hingga membentuk persegi panjang utuh!',
      },
      probeStep: {
        id: 'wb_probe_geo_extra',
        kind: 'step_derivation',
        inkPalette: 'cobalt_blueprint',
        domainType: 'math',
        column: 'right',
        phaseIndex: 3,
        pauseForInteraction: true,
        title: isAng ? 'Cari Pelurus Sudut 65°' : 'Hitung Luas Jajar Genjang ($a=8, t=5$)',
        derivationSteps: isAng
          ? [
              { latex: `\\theta_{\\text{pelurus}} = 180^\\circ - 65^\\circ`, sideOp: 'Garis lurus 180°' },
              { latex: `\\theta_{\\text{pelurus}} = ?`, isInteractiveBlank: true, expectedValue: '115°', choices: ['115°', '25°', '125°'], hint: 'Kurangi 180 dengan 65!' },
            ]
          : [
              { latex: `L = a \\times t = 8 \\times 5`, sideOp: 'Gunakan tinggi tegak' },
              { latex: `L = ?`, isInteractiveBlank: true, expectedValue: '40 cm²', choices: ['40 cm²', '20 cm²', '13 cm²'], hint: 'Kalikan 8 dengan 5!' },
            ],
        socraticPrompt: 'Pilih jawaban perhitungan yang tepat!',
      },
    };
  }

  if (/\b(?:barisan\s*(?:aritmatika|geometri)|deret\s*(?:aritmatika|geometri))\b/i.test(ql)) {
    const isGeom = /geometri/i.test(ql);
    return {
      teachStep: {
        id: 'wb_teach_sequence',
        kind: 'mind_map',
        inkPalette: 'indigo_constellation',
        column: 'left',
        phaseIndex: 1,
        pauseForInteraction: false,
        title: 'Penjelasan Barisan Aritmatika (+b) vs Barisan Geometri (×r)',
        metaphorCenterLabel: 'Pola Barisan',
        branches: [
          { label: '1. Barisan Aritmatika (Selisih Tetap)', sublabel: 'Tiap suku bertambah sebesar beda b tetap: Un = a + (n - 1)b.', icon: 'star', color: '#0284C7' },
          { label: '2. Barisan Geometri (Rasio Lipat)', sublabel: 'Tiap suku dikalikan rasio r tetap: Un = a × r^(n - 1).', icon: 'bolt', color: '#7C3AED' },
        ],
        spokenNarration: 'Bedakan pola loncatannya: barisan aritmatika menjumlahkan beda yang tetap di tiap langkah, sedangkan barisan geometri mengalikan rasio kelipatan yang tetap.',
      },
      sandboxStep: {
        id: 'wb_sandbox_sequence',
        kind: 'interactive_mechanic',
        mechanic: 'experiment_sandbox',
        sandboxKind: 'number_sequence_lab',
        sandboxParams: { seqType: isGeom ? 'geom' : 'arith', a1: 3, diff: isGeom ? 2 : 4 },
        inkPalette: 'indigo_constellation',
        domainType: 'math',
        column: 'left',
        phaseIndex: 2,
        pauseForInteraction: true,
        title: 'Simulator Pertumbuhan Suku Barisan U₁–U₆',
        socraticPrompt: 'Bandingkan tombol Aritmatika vs Geometri serta ubah suku awal dan beda/rasionya!',
      },
      probeStep: {
        id: 'wb_probe_sequence',
        kind: 'step_derivation',
        inkPalette: 'teal_oscillator',
        domainType: 'math',
        column: 'right',
        phaseIndex: 3,
        pauseForInteraction: true,
        title: isGeom ? 'Cari Suku ke-4 ($a=3, r=2$)' : 'Cari Suku ke-6 ($a=3, b=4$)',
        derivationSteps: isGeom
          ? [
              { latex: `U_4 = a \\cdot r^{4-1} = 3 \\cdot 2^3 = 3 \\cdot 8`, sideOp: '3 kali lipat rasio' },
              { latex: `U_4 = ?`, isInteractiveBlank: true, expectedValue: '24', choices: ['24', '18', '12'], hint: 'Kalikan 3 dengan 8!' },
            ]
          : [
              { latex: `U_6 = a + 5b = 3 + 5(4) = 3 + 20`, sideOp: '5 loncatan beda' },
              { latex: `U_6 = ?`, isInteractiveBlank: true, expectedValue: '23', choices: ['23', '27', '20'], hint: 'Jumlahkan 3 dengan 20!' },
            ],
        socraticPrompt: 'Berapa nilai suku yang ditanyakan?',
      },
    };
  }

  // =========================================================================
  // E. LABORATORIUM LANJUTAN BARU (Ikatan Kimia, Laju Reaksi, Jantung, Jaring Makanan, Osmosis/DNA, GLBB, Pegas, Pascal, Faraday, Transformasi, Terapan)
  // =========================================================================
  if (/\b(?:ikatan\s*(?:ion|kovalen|kimia)|aturan\s*oktet|serah\s*terima\s*elektron|nacl)\b/i.test(ql)) {
    const bondMode = /kovalen/i.test(ql) && !/\bion\b/i.test(ql) ? 'covalent' : 'ionic';
    return {
      teachStep: {
        id: 'wb_teach_chem_bond',
        kind: 'mind_map',
        inkPalette: 'cobalt_blueprint',
        column: 'left',
        phaseIndex: 1,
        pauseForInteraction: false,
        title: 'Penjelasan Ikatan Ion (Logam + Non-Logam) vs Ikatan Kovalen (Sesama Non-Logam)',
        metaphorCenterLabel: 'Ikatan Kimia',
        branches: [
          { label: '1. Ikatan Ion (Serah-Terima e⁻)', sublabel: 'Atom logam (misal Na) melepas elektron valensi jadi kation (+), ditangkap non-logam (Cl) jadi anion (-).', icon: 'bolt', color: '#2563EB' },
          { label: '2. Ikatan Kovalen (Pakai Bersama)', sublabel: 'Sesama atom non-logam (H₂, O₂, H₂O) berbagi pasangan elektron bersama agar mencapai duplet/oktet stabil.', icon: 'check', color: '#16A34A' },
        ],
        spokenNarration: 'Kunci membedakan ikatan kimia: jika logam bertemu non-logam terjadi serah-terima elektron membentuk Ikatan Ion, sedangkan jika sesama non-logam bertemu mereka memakai pasangan elektron bersama membentuk Ikatan Kovalen.',
      },
      sandboxStep: {
        id: 'wb_sandbox_chem_bond',
        kind: 'interactive_mechanic',
        mechanic: 'experiment_sandbox',
        sandboxKind: 'chem_bonding_lab',
        sandboxParams: { bondMode },
        inkPalette: 'cobalt_blueprint',
        domainType: 'science',
        column: 'left',
        phaseIndex: 2,
        pauseForInteraction: true,
        title: 'Lab Ikatan Ion (Na⁺Cl⁻) vs Ikatan Kovalen (H₂)',
        socraticPrompt: 'Uji pemindahan elektron valensi pada NaCl dan pergeseran orbital bersama pada H₂, lalu tekan Uji Target Misi!',
      },
      probeStep: {
        id: 'wb_probe_chem_bond',
        kind: 'interactive_mechanic',
        mechanic: 'wire_node_connector',
        inkPalette: 'emerald_botanical',
        domainType: 'science',
        column: 'right',
        phaseIndex: 3,
        pauseForInteraction: true,
        title: 'Pasangkan Senyawa dengan Jenis Ikatannya',
        wirePairs: [
          { id: 'bd1', leftLabel: 'NaCl (Garam Dapur: Logam + Non-logam)', rightLabel: 'Ikatan Ion (serah-terima elektron)' },
          { id: 'bd2', leftLabel: 'H₂O & CO₂ (Sesama Non-logam)', rightLabel: 'Ikatan Kovalen (pasangan bersama)' },
          { id: 'bd3', leftLabel: 'Tujuan pembentukan ikatan', rightLabel: 'Kestabilan Duplet (2) / Oktet (8)' },
        ],
        socraticPrompt: 'Hubungkan tiap pasangan konsep ikatan kimia dengan tepat!',
      },
    };
  }

  if (/\b(?:laju\s*reaksi|teori\s*tumbukan|energi\s*aktivasi|katalis)\b/i.test(ql)) {
    return {
      teachStep: {
        id: 'wb_teach_chem_kinetics',
        kind: 'mind_map',
        inkPalette: 'crimson_scalpel',
        column: 'left',
        phaseIndex: 1,
        pauseForInteraction: false,
        title: 'Penjelasan Teori Tumbukan Laju Reaksi & Peran Katalis',
        metaphorCenterLabel: 'Laju Reaksi & Ea',
        branches: [
          { label: '1. Suhu, Konsentrasi & Luas Permukaan', sublabel: 'Menaikkan suhu memperbesar energi kinetik partikel; menaikkan konsentrasi memperbanyak frekuensi tumbukan.', icon: 'bolt', color: '#DC2626' },
          { label: '2. Katalis Menurunkan Energi Aktivasi (Ea)', sublabel: 'Katalis menyediakan jalur alternatif dengan bukit penghalang energi (Ea) lebih rendah tanpa ikut habis bereaksi!', icon: 'star', color: '#16A34A' },
        ],
        spokenNarration: 'Reaksi kimia hanya terjadi bila partikel bertumbukan melampaui bukit Energi Aktivasi. Katalis mempercepat reaksi secara dramatis dengan menurunkan puncak bukit energi aktivasi tersebut!',
      },
      sandboxStep: {
        id: 'wb_sandbox_chem_kinetics',
        kind: 'interactive_mechanic',
        mechanic: 'experiment_sandbox',
        sandboxKind: 'chem_kinetics_separation_lab',
        inkPalette: 'crimson_scalpel',
        domainType: 'science',
        column: 'left',
        phaseIndex: 2,
        pauseForInteraction: true,
        title: 'Lab Tumbukan Partikel & Bukit Energi Aktivasi (Ea)',
        socraticPrompt: 'Selesaikan tantangan efisiensi industri: capai ≥ 40 tumbukan/detik pada suhu ≤ 40°C menggunakan Katalis!',
      },
      probeStep: {
        id: 'wb_probe_chem_kinetics',
        kind: 'interactive_mechanic',
        mechanic: 'wire_node_connector',
        inkPalette: 'amber_fulcrum',
        domainType: 'science',
        column: 'right',
        phaseIndex: 3,
        pauseForInteraction: true,
        title: 'Cara Kerja Faktor Laju Reaksi',
        wirePairs: [
          { id: 'kn1', leftLabel: 'Penambahan Katalis', rightLabel: 'Menurunkan bukit Energi Aktivasi (Ea)' },
          { id: 'kn2', leftLabel: 'Kenaikan Suhu (T)', rightLabel: 'Mempercepat gerak kinetik molekul' },
          { id: 'kn3', leftLabel: 'Kenaikan Konsentrasi (M)', rightLabel: 'Merapatkan jarak & frekuensi tumbukan' },
        ],
        socraticPrompt: 'Hubungkan tiap faktor dengan mekanisme tumbukannya!',
      },
    };
  }

  if (/\b(?:jantung|peredaran\s*darah|serambi|bilik|arteri\s*pulmonalis|vena\s*pulmonalis|aorta)\b/i.test(ql)) {
    return {
      teachStep: {
        id: 'wb_teach_bio_heart',
        kind: 'mind_map',
        inkPalette: 'crimson_scalpel',
        column: 'left',
        phaseIndex: 1,
        pauseForInteraction: false,
        title: 'Penjelasan Jantung 4 Ruang & Peredaran Darah Ganda',
        metaphorCenterLabel: 'Jantung 4 Ruang',
        branches: [
          { label: '1. Sisi Kanan = Darah Kaya CO₂', sublabel: 'Serambi Kanan menerima darah CO₂ dari tubuh → Bilik Kanan memompa ke Paru-paru lewat Arteri Pulmonalis.', icon: 'bolt', color: '#0284C7' },
          { label: '2. Sisi Kiri = Darah Bersih Kaya O₂', sublabel: 'Serambi Kiri menerima darah O₂ dari paru-paru → Bilik Kiri (berdinding tebal) memompa ke seluruh tubuh lewat Aorta!', icon: 'check', color: '#E11D48' },
        ],
        spokenNarration: 'Ingat aturan emas anatomi jantung: sisi kanan selalu mengurus darah kotor kaya karbon dioksida menuju paru-paru, sedangkan sisi kiri mengurus darah bersih kaya oksigen untuk dipompa Bilik Kiri ke seluruh tubuh!',
      },
      sandboxStep: {
        id: 'wb_sandbox_bio_heart',
        kind: 'interactive_mechanic',
        mechanic: 'experiment_sandbox',
        sandboxKind: 'bio_heart_circulation_lab',
        inkPalette: 'crimson_scalpel',
        domainType: 'science',
        column: 'left',
        phaseIndex: 2,
        pauseForInteraction: true,
        title: 'Simulator Jantung 4 Ruang, Aliran O₂/CO₂ & Denyut BPM',
        socraticPrompt: 'Ketuk tiap ruang jantung (SK, BK, SKi, BKi) dan atur BPM olahraga untuk menuntaskan Misi Klinis!',
      },
      probeStep: {
        id: 'wb_probe_bio_heart',
        kind: 'interactive_mechanic',
        mechanic: 'wire_node_connector',
        inkPalette: 'cobalt_blueprint',
        domainType: 'science',
        column: 'right',
        phaseIndex: 3,
        pauseForInteraction: true,
        title: 'Fungsi Ruang & Pembuluh Jantung',
        wirePairs: [
          { id: 'ht1', leftLabel: 'Bilik Kiri (dinding paling tebal)', rightLabel: 'Memompa darah O₂ ke seluruh tubuh' },
          { id: 'ht2', leftLabel: 'Bilik Kanan → Arteri Pulmonalis', rightLabel: 'Memompa darah CO₂ ke paru-paru' },
          { id: 'ht3', leftLabel: 'Serambi Kiri ← Vena Pulmonalis', rightLabel: 'Menerima darah O₂ dari paru-paru' },
        ],
        socraticPrompt: 'Pasangkan tiap ruang jantung dengan aliran darahnya!',
      },
    };
  }

  if (/\b(?:rantai\s*makanan|jaring[- ]?jaring\s*makanan|piramida\s*(?:makanan|energi)|ekosistem|tingkat\s*trofik)\b/i.test(ql)) {
    return {
      teachStep: {
        id: 'wb_teach_bio_foodweb',
        kind: 'mind_map',
        inkPalette: 'emerald_botanical',
        column: 'left',
        phaseIndex: 1,
        pauseForInteraction: false,
        title: 'Penjelasan Rantai Makanan, Efek Domino Ekosistem & Hukum 10% Energi',
        metaphorCenterLabel: 'Piramida Energi 10%',
        branches: [
          { label: '1. Tingkat Trofik Ekosistem Sawah', sublabel: 'Produsen (Padi) → Konsumen I (Tikus) → Konsumen II (Ular) → Konsumen Puncak (Elang).', icon: 'star', color: '#16A34A' },
          { label: '2. Hukum Transfer Energi 10% (Lindeman)', sublabel: 'Hanya ~10% energi yang berpindah ke tingkat trofik di atasnya; 90% dilepas sebagai panas dan metabolisme!', icon: 'bolt', color: '#D97706' },
        ],
        spokenNarration: 'Dalam piramida energi berlaku aturan sepuluh persen: jika padi menyimpan sepuluh ribu kilokalori, tikus hanya memperoleh seribu, ular seratus, dan elang di puncak hanya sepuluh kilokalori!',
      },
      sandboxStep: {
        id: 'wb_sandbox_bio_foodweb',
        kind: 'interactive_mechanic',
        mechanic: 'experiment_sandbox',
        sandboxKind: 'bio_food_web_lab',
        inkPalette: 'emerald_botanical',
        domainType: 'science',
        column: 'left',
        phaseIndex: 2,
        pauseForInteraction: true,
        title: 'Simulator Ledakan Populasi Ekosistem & Piramida Energi 10%',
        socraticPrompt: 'Ubah populasi ular dan energi produsen padi untuk melihat dampak berantai (trophic cascade) pada tikus & panen padi!',
      },
      probeStep: {
        id: 'wb_probe_bio_foodweb',
        kind: 'step_derivation',
        inkPalette: 'amber_fulcrum',
        domainType: 'science',
        column: 'right',
        phaseIndex: 3,
        pauseForInteraction: true,
        title: 'Hitung Energi Konsumen Puncak (Produsen = 20.000 kkal)',
        derivationSteps: [
          { latex: `E_{\\text{Tikus}} = 2{.}000 \\to E_{\\text{Ular}} = 200 \\to E_{\\text{Elang}} = 10\\% \\times 200`, sideOp: 'Aturan 10% tiap trofik' },
          { latex: `E_{\\text{Elang}} = ?`, isInteractiveBlank: true, expectedValue: '20 kkal', choices: ['20 kkal', '200 kkal', '2.000 kkal'], hint: 'Bagi 200 kkal dengan 10!' },
        ],
        socraticPrompt: 'Berapa energi yang sampai ke Konsumen III (Elang)?',
      },
    };
  }

  if (/\b(?:osmosis|difusi|hipotonik|hipertonik|isotonik|plasmolisis|krenasi|transkripsi\s*dna|sintesis\s*protein|kodon|\bdna\b.*\brna\b|\bmrna\b)\b/i.test(ql)) {
    const bioSysMode = /dna|rna|mrna|transkripsi|sintesis\s*protein|kodon/i.test(ql) ? 'dna' : 'osmosis';
    return {
      teachStep: {
        id: 'wb_teach_bio_osmo_dna',
        kind: 'mind_map',
        inkPalette: 'violet_prism',
        column: 'left',
        phaseIndex: 1,
        pauseForInteraction: false,
        title: bioSysMode === 'dna' ? 'Penjelasan Transkripsi DNA → Kodon mRNA' : 'Penjelasan Transpor Membran Osmosis (Hipotonik · Isotonik · Hipertonik)',
        metaphorCenterLabel: bioSysMode === 'dna' ? 'DNA → mRNA' : 'Osmosis Sel',
        branches:
          bioSysMode === 'dna'
            ? [
                { label: '1. Aturan Pasangan Basa Nitrogen', sublabel: 'Dari rantai cetakan DNA ke mRNA: T → A, A → U (Urasil menggantikan Timin!), C → G, dan G → C.', icon: 'star', color: '#7C3AED' },
                { label: '2. Kodon Triplet (3 Basa = 1 Asam Amino)', sublabel: 'AUG adalah kodon Start pembuka sintesis protein (Metionin) di ribosom.', icon: 'check', color: '#16A34A' },
              ]
            : [
                { label: '1. Arah Gerak Air pada Osmosis', sublabel: 'Pelarut air berpindah menembus membran semipermeabel dari larutan ENCER (hipotonik) menuju larutan PEKAT (hipertonik).', icon: 'bolt', color: '#0284C7' },
                { label: '2. Dampak pada Sel', sublabel: 'Di larutan hipertonik pekat, air tersedot keluar sehingga sel mengkerut (krenasi/plasmolisis)!', icon: 'warn', color: '#E11D48' },
              ],
        spokenNarration:
          bioSysMode === 'dna'
            ? 'Ingat perbedaan krusial RNA dari DNA: pada mRNA tidak ada basa Timin, sehingga Adenin pada cetakan DNA selalu diterjemahkan menjadi Urasil!'
            : 'Jangan terbalik pada osmosis: yang berpindah menembus selaput semipermeabel adalah molekul air dari larutan encer menuju larutan yang lebih pekat!',
      },
      sandboxStep: {
        id: 'wb_sandbox_bio_osmo_dna',
        kind: 'interactive_mechanic',
        mechanic: 'experiment_sandbox',
        sandboxKind: 'bio_osmosis_dna_system_lab',
        sandboxParams: { bioSysMode },
        inkPalette: 'violet_prism',
        domainType: 'science',
        column: 'left',
        phaseIndex: 2,
        pauseForInteraction: true,
        title: bioSysMode === 'dna' ? 'Lab Penyusun Kodon Transkripsi DNA → mRNA' : 'Lab Osmosis Sel: Uji Hipotonik, Isotonik & Hipertonik',
        socraticPrompt: 'Jalankan eksperimen dan klik Uji Target Misi untuk membuktikan hipotesismu!',
      },
      probeStep: {
        id: 'wb_probe_bio_osmo_dna',
        kind: 'interactive_mechanic',
        mechanic: 'wire_node_connector',
        inkPalette: 'teal_oscillator',
        domainType: 'science',
        column: 'right',
        phaseIndex: 3,
        pauseForInteraction: true,
        title: bioSysMode === 'dna' ? 'Pasangan Basa Transkripsi DNA → mRNA' : 'Kondisi Sel dalam Larutan',
        wirePairs:
          bioSysMode === 'dna'
            ? [
                { id: 'dn1', leftLabel: 'Timin (T) pada DNA cetakan', rightLabel: 'Berpasangan jadi Adenin (A) di mRNA' },
                { id: 'dn2', leftLabel: 'Adenin (A) pada DNA cetakan', rightLabel: 'Berpasangan jadi Urasil (U) di mRNA' },
                { id: 'dn3', leftLabel: 'Sitosin (C) pada DNA cetakan', rightLabel: 'Berpasangan jadi Guanin (G) di mRNA' },
              ]
            : [
                { id: 'os1', leftLabel: 'Larutan Hipertonik (pekat)', rightLabel: 'Air keluar sel → Krenasi / Plasmolisis' },
                { id: 'os2', leftLabel: 'Larutan Isotonik (0,9% NaCl)', rightLabel: 'Ukuran sel tetap seimbang' },
                { id: 'os3', leftLabel: 'Larutan Hipotonik (encer)', rightLabel: 'Air masuk ke sel → Membengkak' },
              ],
        socraticPrompt: 'Hubungkan pasangan konsep biologi molekuler/seluler di bawah ini!',
      },
    };
  }

  if (/\b(?:glbb|gerak\s*lurus\s*berubah|dipercepat|diperlambat|grafik\s*[sv][-–]t)\b/i.test(ql)) {
    return {
      teachStep: {
        id: 'wb_teach_glbb',
        kind: 'mind_map',
        inkPalette: 'cobalt_blueprint',
        column: 'left',
        phaseIndex: 1,
        pauseForInteraction: false,
        title: 'Penjelasan Grafik GLB vs GLBB (s–t Parabolik & Luas v–t = Jarak!)',
        metaphorCenterLabel: 'Kinematika GLBB',
        branches: [
          { label: '1. Rumus Kecepatan & Jarak GLBB', sublabel: 'vₜ = v₀ + a·t dan jarak tempuh s = v₀·t + ½·a·t².', icon: 'bolt', color: '#2563EB' },
          { label: '2. Rahasia Grafik v–t', sublabel: 'Kemiringan garis v–t adalah percepatan (a), sedangkan LUAS daerah di bawah grafik v–t sama persis dengan jarak tempuh (s)!', icon: 'star', color: '#16A34A' },
        ],
        spokenNarration: 'Cara tercepat menghitung jarak tempuh dari grafik kecepatan terhadap waktu adalah menghitung luas bangun datar trapesium atau segitiga di bawah garis v-t!',
      },
      sandboxStep: {
        id: 'wb_sandbox_glbb',
        kind: 'interactive_mechanic',
        mechanic: 'experiment_sandbox',
        sandboxKind: 'glbb_kinematics_graph',
        inkPalette: 'cobalt_blueprint',
        domainType: 'physics',
        column: 'left',
        phaseIndex: 2,
        pauseForInteraction: true,
        title: 'Lab Mobil & Grafik Sinkron GLB / GLBB (s–t dan v–t)',
        socraticPrompt: 'Atur kecepatan awal v₀ dan percepatan a, jalankan animasi mobil, lalu penuhi Target Luas Jarak v–t!',
      },
      probeStep: {
        id: 'wb_probe_glbb',
        kind: 'step_derivation',
        inkPalette: 'amber_fulcrum',
        domainType: 'physics',
        column: 'right',
        phaseIndex: 3,
        pauseForInteraction: true,
        title: 'Hitung Jarak GLBB ($v_0=4\\text{ m/s}, a=2\\text{ m/s}^2, t=4\\text{ s}$)',
        derivationSteps: [
          { latex: `s = v_0 t + \\tfrac{1}{2} a t^2 = 4(4) + \\tfrac{1}{2}(2)(16) = 16 + 16`, sideOp: 'Substitusi t = 4 s' },
          { latex: `s = ?`, isInteractiveBlank: true, expectedValue: '32 m', choices: ['32 m', '24 m', '16 m'], hint: 'Jumlahkan 16 + 16!' },
        ],
        socraticPrompt: 'Berapa jarak total yang ditempuh mobil selama 4 detik?',
      },
    };
  }

  if (/\b(?:pegas|hooke|konstanta\s*pegas|bandul|ayunan\s*sederhana|periode\s*getaran)\b/i.test(ql)) {
    const oscMode = /bandul|ayunan|periode/i.test(ql) ? 'pendulum' : 'spring';
    return {
      teachStep: {
        id: 'wb_teach_spring_pendulum',
        kind: 'mind_map',
        inkPalette: 'teal_oscillator',
        column: 'left',
        phaseIndex: 1,
        pauseForInteraction: false,
        title: 'Penjelasan Hukum Hooke Pegas (F = k·Δx) & Periode Bandul',
        metaphorCenterLabel: 'Pegas & Getaran',
        branches: [
          { label: '1. Hukum Hooke (F = k × Δx)', sublabel: 'Pertambahan panjang pegas Δx = F / k. Hati-hati konversi satuan cm ke meter (÷ 100)!', icon: 'bolt', color: '#0284C7' },
          { label: '2. Periode Bandul T = 2π√(L/g)', sublabel: 'Periode ayunan bandul HANYA bergantung pada panjang tali L dan gravitasi g — TIDAK bergantung pada massa beban!', icon: 'warn', color: '#7C3AED' },
        ],
        spokenNarration: 'Ingat dua konsep kunci: pada pegas Hooke pertambahan panjang berbanding lurus dengan gaya beban, sedangkan pada bandul sederhana periode ayunan hanya ditentukan oleh panjang tali, bukan berat bandulnya!',
      },
      sandboxStep: {
        id: 'wb_sandbox_spring_pendulum',
        kind: 'interactive_mechanic',
        mechanic: 'experiment_sandbox',
        sandboxKind: 'spring_pendulum_lab',
        sandboxParams: { oscMode },
        inkPalette: 'teal_oscillator',
        domainType: 'physics',
        column: 'left',
        phaseIndex: 2,
        pauseForInteraction: true,
        title: 'Lab Elastisitas Pegas Hooke & Bandul Sederhana',
        socraticPrompt: 'Ubah beban massa dan konstanta kekakuan k hingga mencapai target Δx = 20 cm, lalu klik Uji Target Misi!',
      },
      probeStep: {
        id: 'wb_probe_spring_pendulum',
        kind: 'step_derivation',
        inkPalette: 'cobalt_blueprint',
        domainType: 'physics',
        column: 'right',
        phaseIndex: 3,
        pauseForInteraction: true,
        title: 'Hitung Pertambahan Panjang Pegas ($F = 40\\text{ N}, k = 200\\text{ N/m}$)',
        derivationSteps: [
          { latex: `\\Delta x = \\frac{F}{k} = \\frac{40}{200} = 0{,}20\\text{ m}`, sideOp: 'Ubah ke cm (×100)' },
          { latex: `\\Delta x = ?`, isInteractiveBlank: true, expectedValue: '20 cm', choices: ['20 cm', '5 cm', '2 cm'], hint: '0,20 meter dikali 100 cm!' },
        ],
        socraticPrompt: 'Berapa pertambahan panjang pegas dalam satuan cm?',
      },
    };
  }

  if (/\b(?:pascal|dongkrak\s*hidrolik|pompa\s*hidrolik|pengisap)\b/i.test(ql)) {
    return {
      teachStep: {
        id: 'wb_teach_pascal',
        kind: 'mind_map',
        inkPalette: 'cobalt_blueprint',
        column: 'left',
        phaseIndex: 1,
        pauseForInteraction: false,
        title: 'Penjelasan Hukum Pascal & Dongkrak Hidrolik (F₁/A₁ = F₂/A₂)',
        metaphorCenterLabel: 'Hukum Pascal',
        branches: [
          { label: '1. Tekanan Diteruskan Sama Besar', sublabel: 'Tekanan pada zat cair ruang tertutup diteruskan ke segala arah sama besar: P₁ = P₂.', icon: 'star', color: '#0284C7' },
          { label: '2. Pelipatgandaan Gaya Angkat', sublabel: 'F₂ = F₁ × (A₂ / A₁). Jika penampang besar 20× lebih luas, gaya tekan 60 N sanggup mengangkat mobil 1.200 N!', icon: 'bolt', color: '#16A34A' },
        ],
        spokenNarration: 'Pada dongkrak hidrolik Hukum Pascal, tekanan di pipa sempit sama dengan tekanan di pipa lebar, sehingga gaya tekan kecil dilipatgandakan sebanding rasio luas penampang!',
      },
      sandboxStep: {
        id: 'wb_sandbox_pascal',
        kind: 'interactive_mechanic',
        mechanic: 'experiment_sandbox',
        sandboxKind: 'pascal_hydraulic_lab',
        inkPalette: 'cobalt_blueprint',
        domainType: 'physics',
        column: 'left',
        phaseIndex: 2,
        pauseForInteraction: true,
        title: 'Simulator Pipa U Dongkrak Hidrolik Pengangkat Mobil',
        socraticPrompt: 'Atur gaya tekan F₁ (≤ 80 N) dan rasio luas penampang A₂/A₁ untuk mengangkat mobil seberat 1.200 N!',
      },
      probeStep: {
        id: 'wb_probe_pascal',
        kind: 'step_derivation',
        inkPalette: 'emerald_botanical',
        domainType: 'physics',
        column: 'right',
        phaseIndex: 3,
        pauseForInteraction: true,
        title: 'Hitung Gaya Angkat $F_2$ ($F_1=60\\text{ N}, A_2/A_1=20$)',
        derivationSteps: [
          { latex: `F_2 = F_1 \\times \\frac{A_2}{A_1} = 60 \\times 20`, sideOp: 'Kalikan rasio luas' },
          { latex: `F_2 = ?`, isInteractiveBlank: true, expectedValue: '1200 N', choices: ['1200 N', '300 N', '80 N'], hint: 'Kalikan 60 dengan 20!' },
        ],
        socraticPrompt: 'Berapa beban maksimum yang dapat diangkat pengisap besar?',
      },
    };
  }

  if (/\b(?:magnet|elektromagnet|induksi|faraday|fluks\s*magnet|ggl\s*induksi|kumparan)\b/i.test(ql)) {
    return {
      teachStep: {
        id: 'wb_teach_faraday',
        kind: 'mind_map',
        inkPalette: 'amber_fulcrum',
        column: 'left',
        phaseIndex: 1,
        pauseForInteraction: false,
        title: 'Penjelasan Hukum Induksi Elektromagnetik Faraday (ε = -N · ΔΦ/Δt)',
        metaphorCenterLabel: 'Induksi Faraday',
        branches: [
          { label: '1. Magnet Diam = Nol Listrik!', sublabel: 'Arus induksi HANYA muncul saat fluks medan magnet BERUBAH (magnet digerakkan keluar-masuk kumparan).', icon: 'warn', color: '#DC2626' },
          { label: '2. Cara Memperbesar GGL Induksi', sublabel: 'Perbanyak jumlah lilitan kumparan (N), perkuat magnet, dan gerakkan magnet lebih cepat!', icon: 'bolt', color: '#D97706' },
        ],
        spokenNarration: 'Ingat prinsip generator listrik Hukum Faraday: magnet yang diam di dalam kumparan tidak menghasilkan arus sama sekali! Listrik baru bangkit ketika magnet bergerak mengubah fluks magnetik.',
      },
      sandboxStep: {
        id: 'wb_sandbox_faraday',
        kind: 'interactive_mechanic',
        mechanic: 'experiment_sandbox',
        sandboxKind: 'magnet_faraday_lab',
        inkPalette: 'amber_fulcrum',
        domainType: 'physics',
        column: 'left',
        phaseIndex: 2,
        pauseForInteraction: true,
        title: 'Lab Kumparan & Magnet Batang Induksi Faraday',
        socraticPrompt: 'Naikkan lilitan kumparan dan gerakkan magnet cepat-cepat untuk membangkitkan GGL puncak ≥ 12 Volt!',
      },
      probeStep: {
        id: 'wb_probe_faraday',
        kind: 'interactive_mechanic',
        mechanic: 'wire_node_connector',
        inkPalette: 'cobalt_blueprint',
        domainType: 'physics',
        column: 'right',
        phaseIndex: 3,
        pauseForInteraction: true,
        title: 'Uji Konsep Induksi Elektromagnetik',
        wirePairs: [
          { id: 'fr1', leftLabel: 'Magnet diam di tengah kumparan', rightLabel: 'ΔΦ/Δt = 0 → GGL Induksi = 0 Volt' },
          { id: 'fr2', leftLabel: 'Jumlah lilitan N diperbanyak 2×', rightLabel: 'GGL Induksi meningkat 2× lipat' },
          { id: 'fr3', leftLabel: 'Penerapan Hukum Faraday', rightLabel: 'Generator pembangkit listrik & dinamo' },
        ],
        socraticPrompt: 'Pasangkan kondisi percobaan magnet dengan hasilnya!',
      },
    };
  }

  if (/\b(?:translasi|refleksi|pencerminan|rotasi|dilatasi|transformasi\s*geometri)\b/i.test(ql)) {
    const transKind = /refleksi|pencerminan/i.test(ql)
      ? 'reflection'
      : /rotasi/i.test(ql)
        ? 'rotation'
        : /dilatasi/i.test(ql)
          ? 'dilation'
          : 'translation';
    return {
      teachStep: {
        id: 'wb_teach_transform',
        kind: 'mind_map',
        inkPalette: 'violet_prism',
        column: 'left',
        phaseIndex: 1,
        pauseForInteraction: false,
        title: 'Penjelasan 4 Transformasi Geometri Koordinat (Translasi · Refleksi · Rotasi · Dilatasi)',
        metaphorCenterLabel: 'Transformasi A → A\'',
        branches: [
          { label: '1. Translasi T(a,b) & Dilatasi [O, k]', sublabel: 'Translasi menggeser titik menjadi (x+a, y+b); Dilatasi memperbesar/memperkecil koordinat menjadi (k·x, k·y).', icon: 'star', color: '#1D4ED8' },
          { label: '2. Refleksi & Rotasi Pusat O(0,0)', sublabel: 'Cermin sumbu-X → (x,-y); sumbu-Y → (-x,y); garis y=x → (y,x); Rotasi +90° → (-y,x); Rotasi 180° → (-x,-y).', icon: 'check', color: '#7C3AED' },
        ],
        spokenNarration: 'Empat transformasi geometri mengubah posisi atau ukuran bangun di bidang Kartesius. Perhatikan rumus koordinatnya di atas lalu buktikan langsung bayangan segitiganya pada bidang koordinat di bawah!',
      },
      sandboxStep: {
        id: 'wb_sandbox_transform',
        kind: 'interactive_mechanic',
        mechanic: 'experiment_sandbox',
        sandboxKind: 'math_transform_lab',
        sandboxParams: { transKind },
        inkPalette: 'violet_prism',
        domainType: 'math',
        column: 'left',
        phaseIndex: 2,
        pauseForInteraction: true,
        title: 'Lab Bidang Koordinat Translasi, Refleksi, Rotasi & Dilatasi',
        socraticPrompt: 'Atur vektor geser, sumbu cermin, sudut putar, atau skala dilatasi untuk menuntaskan Misi Bayangan A\'!',
      },
      probeStep: {
        id: 'wb_probe_transform',
        kind: 'step_derivation',
        inkPalette: 'cobalt_blueprint',
        domainType: 'math',
        column: 'right',
        phaseIndex: 3,
        pauseForInteraction: true,
        title: 'Bayangan Titik $A(1, 1)$ oleh Translasi $T(3, -2)$',
        derivationSteps: [
          { latex: `A'(x', y') = (1 + 3,\\; 1 + (-2))`, sideOp: 'Jumlahkan komponen X dan Y' },
          { latex: `A' = ?`, isInteractiveBlank: true, expectedValue: '(4, -1)', choices: ['(4, -1)', '(-2, 3)', '(3, -2)'], hint: '1+3 = 4 dan 1-2 = -1!' },
        ],
        socraticPrompt: 'Di koordinat manakah letak bayangan A\'?',
      },
    };
  }

  if (/\b(?:fpb|kpk|pohon\s*faktor|faktorisasi\s*prima|diskon|potongan\s*harga|persentase|skala\s*peta|konversi\s*satuan|tangga\s*satuan|vektor|matriks|determinan|bilangan\s*bulat|garis\s*bilangan)\b/i.test(ql)) {
    const appliedMode = /diskon|potongan|persentase|skala/i.test(ql)
      ? 'ratio_discount_scale'
      : /konversi|tangga\s*satuan/i.test(ql)
        ? 'unit_stairs'
        : /vektor|matriks|determinan/i.test(ql)
          ? 'vector_matrix'
          : /bilangan\s*bulat|garis\s*bilangan/i.test(ql)
            ? 'integer_line'
            : 'fpb_kpk_tree';
    return {
      teachStep: {
        id: 'wb_teach_math_applied',
        kind: 'mind_map',
        inkPalette: 'cobalt_blueprint',
        column: 'left',
        phaseIndex: 1,
        pauseForInteraction: false,
        title:
          appliedMode === 'ratio_discount_scale'
            ? 'Penjelasan Aritmatika Sosial: Persentase Diskon & Harga Bersih'
            : appliedMode === 'unit_stairs'
              ? 'Penjelasan Tangga Konversi Satuan Metrik (×10, ×100 Luas, ×1.000 Volume)'
              : appliedMode === 'vector_matrix'
                ? 'Penjelasan Resultan Vektor 2D (|R| = √(Rx² + Ry²))'
                : appliedMode === 'integer_line'
                  ? 'Penjelasan Operasi Bilangan Bulat Positif & Negatif di Garis Bilangan'
                  : 'Penjelasan Faktorisasi Prima, FPB (Irisan) & KPK (Gabungan)',
        metaphorCenterLabel: appliedMode === 'fpb_kpk_tree' ? 'FPB & KPK' : 'Matematika Visual',
        branches: [
          {
            label: '1. Konsep Inti',
            sublabel:
              appliedMode === 'ratio_discount_scale'
                ? 'Potongan Diskon = (p% × Harga Awal), sehingga Harga Bayar = (100% - p%) × Harga Awal.'
                : appliedMode === 'unit_stairs'
                  ? 'Tiap turun 1 anak tangga dikali 10¹ (panjang), 10² = 100 (luas m²), atau 10³ = 1.000 (volume m³ = 1.000 liter)!'
                  : appliedMode === 'vector_matrix'
                    ? 'Jumlahkan komponen searah: Rx = uₓ + vₓ dan Ry = uᵧ + vᵧ, lalu panjangnya mengikuti Pythagoras.'
                    : appliedMode === 'integer_line'
                      ? 'Tambah (+) melompat ke kanan, kurang (-) melompat ke kiri; dikurangi negatif a - (-b) berbalik jadi a + b!'
                      : 'FPB mengalikan faktor prima yang SAMA dengan pangkat terkecil; KPK mengalikan SEMUA faktor dengan pangkat terbesar.',
            icon: 'star',
            color: '#0284C7',
          },
          {
            label: '2. Strategi Anti-Keliru',
            sublabel: 'Gunakan model visual di bawah untuk menguji angka dan mencatat pola perubahannya di Buku Pengamatan!',
            icon: 'check',
            color: '#16A34A',
          },
        ],
        spokenNarration: 'Pelajari aturan intinya di kartu penjelasan ini, lalu buktikan langsung lewat simulasi interaktif di bawah!',
      },
      sandboxStep: {
        id: 'wb_sandbox_math_applied',
        kind: 'interactive_mechanic',
        mechanic: 'experiment_sandbox',
        sandboxKind: 'math_applied_lab',
        sandboxParams: { appliedMode },
        inkPalette: 'cobalt_blueprint',
        domainType: 'math',
        column: 'left',
        phaseIndex: 2,
        pauseForInteraction: true,
        title: 'Laboratorium Visual Matematika Terapan',
        socraticPrompt: 'Atur parameter pada simulator dan klik Uji Target Misi untuk memvalidasi perhitunganmu!',
      },
      probeStep: {
        id: 'wb_probe_math_applied',
        kind: 'step_derivation',
        inkPalette: 'emerald_botanical',
        domainType: 'math',
        column: 'right',
        phaseIndex: 3,
        pauseForInteraction: true,
        title: appliedMode === 'fpb_kpk_tree' ? 'Tentukan KPK dari 12 dan 18' : 'Uji Cepat Konsep',
        derivationSteps: [
          { latex: `12 = 2^2 \\times 3, \\quad 18 = 2 \\times 3^2`, sideOp: 'Ambil pangkat terbesar' },
          { latex: `\\text{KPK} = 2^2 \\times 3^2 = ?`, isInteractiveBlank: true, expectedValue: '36', choices: ['36', '6', '24'], hint: 'Kalikan 4 × 9 = 36!' },
        ],
        socraticPrompt: 'Pilih hasil perhitungan yang tepat!',
      },
    };
  }

  if (/\b(?:kecepatan|jarak\s*tempuh|glb\b|massa\s*jenis|usaha\s*fisika|daya\s*listrik|molaritas|debit\s*air)\b/i.test(ql)) {
    const isRho = /massa\s*jenis/i.test(ql);
    const isWork = /usaha/i.test(ql);
    const isMol = /molaritas/i.test(ql);
    const cfg = isRho
      ? { opMode: 'div', outSym: 'ρ', outLabel: 'Massa Jenis (ρ)', outUnit: 'g/cm³', aLabel: 'Massa (m)', aUnit: 'g', bLabel: 'Volume (V)', bUnit: 'cm³', initA: 80, initB: 20 }
      : isWork
        ? { opMode: 'mul', outSym: 'W', outLabel: 'Usaha (W)', outUnit: 'Joule', aLabel: 'Gaya (F)', aUnit: 'N', bLabel: 'Perpindahan (s)', bUnit: 'm', initA: 25, initB: 4 }
        : isMol
          ? { opMode: 'div', outSym: 'M', outLabel: 'Molaritas (M)', outUnit: 'M', aLabel: 'Mol Zat (n)', aUnit: 'mol', bLabel: 'Volume Larutan (V)', bUnit: 'L', initA: 4, initB: 2 }
          : { opMode: 'div', outSym: 'v', outLabel: 'Kecepatan (v)', outUnit: 'm/s', aLabel: 'Jarak Tempuh (s)', aUnit: 'm', bLabel: 'Waktu Tempuh (t)', bUnit: 's', initA: 60, initB: 3 };
    const ans = cfg.opMode === 'mul' ? cfg.initA * cfg.initB : cfg.initA / cfg.initB;
    return {
      teachStep: {
        id: 'wb_teach_parametric',
        kind: 'mind_map',
        inkPalette: 'cobalt_blueprint',
        column: 'left',
        phaseIndex: 1,
        pauseForInteraction: false,
        title: `Penjelasan Konsep & Rumus ${cfg.outLabel}`,
        metaphorCenterLabel: cfg.outLabel,
        branches: [
          { label: '1. Hubungan Antar-Besaran', sublabel: `${cfg.outLabel} dihitung dari ${cfg.aLabel} ${cfg.opMode === 'mul' ? 'dikalikan' : 'dibagi'} ${cfg.bLabel}.`, icon: 'star', color: '#0284C7' },
          { label: '2. Satuan Standar', sublabel: `Pastikan satuan selaras (${cfg.aUnit} dan ${cfg.bUnit}) sehingga menghasilkan ${cfg.outUnit}.`, icon: 'check', color: '#16A34A' },
        ],
        spokenNarration: `Pahami hubungan proporsinya: besaran ${cfg.outLabel} diperoleh dari ${cfg.aLabel} ${cfg.opMode === 'mul' ? 'dikali' : 'dibagi'} ${cfg.bLabel}. Sekarang geser langsung nilainya pada simulator di bawah!`,
      },
      sandboxStep: {
        id: 'wb_sandbox_parametric',
        kind: 'interactive_mechanic',
        mechanic: 'experiment_sandbox',
        sandboxKind: 'parametric_formula_lab',
        sandboxParams: cfg,
        inkPalette: 'cobalt_blueprint',
        domainType: 'physics',
        column: 'left',
        phaseIndex: 2,
        pauseForInteraction: true,
        title: `Simulator Interaktif ${cfg.outLabel}`,
        socraticPrompt: `Ubah nilai ${cfg.aLabel} dan ${cfg.bLabel} untuk mengamati perubahan proporsional ${cfg.outLabel}!`,
      },
      probeStep: {
        id: 'wb_probe_parametric',
        kind: 'step_derivation',
        inkPalette: 'amber_fulcrum',
        domainType: 'physics',
        column: 'right',
        phaseIndex: 3,
        pauseForInteraction: true,
        title: `Hitung Nilai ${cfg.outLabel}`,
        derivationSteps: [
          { latex: `${cfg.outSym} = ${cfg.initA} ${cfg.opMode === 'mul' ? '\\times' : '\\div'} ${cfg.initB}`, sideOp: 'Substitusi nilai' },
          { latex: `${cfg.outSym} = ?`, isInteractiveBlank: true, expectedValue: `${ans} ${cfg.outUnit}`, choices: [`${ans} ${cfg.outUnit}`, `${cfg.initA + cfg.initB} ${cfg.outUnit}`, `${ans * 2} ${cfg.outUnit}`], hint: 'Lakukan operasi hitung dengan teliti!' },
        ],
        socraticPrompt: `Berapa hasil akhir ${cfg.outLabel}?`,
      },
    };
  }

  return null;
}
