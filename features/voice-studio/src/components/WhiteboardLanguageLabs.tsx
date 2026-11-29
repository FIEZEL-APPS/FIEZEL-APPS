import React, { useMemo, useState } from 'react';
import { MathText } from './MathText';
import { resolveStepPalette } from './RoughScratchEngine';
import { ExperimentMissionConsole } from './ExperimentMissionConsole';
import type { SandboxLabProps } from './WhiteboardExperimentSandbox';

/* ============================================================================
 * SHARED AUDIO HELPERS: WebAudio Pitch Contour Synthesizer + Native Speech
 * ============================================================================ */
function getSharedLabAudioCtx(): AudioContext | null {
  try {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return null;
    const w = window as unknown as { __fzLangLabAudioCtx?: AudioContext };
    if (!w.__fzLangLabAudioCtx || w.__fzLangLabAudioCtx.state === 'closed') {
      w.__fzLangLabAudioCtx = new Ctx();
    }
    if (w.__fzLangLabAudioCtx.state === 'suspended') {
      void w.__fzLangLabAudioCtx.resume().catch(() => {});
    }
    return w.__fzLangLabAudioCtx;
  } catch {
    return null;
  }
}

function playPitchContour(freqsHz: number[], stepDurSec = 0.22): void {
  const ctx = getSharedLabAudioCtx();
  if (!ctx || freqsHz.length === 0) return;
  try {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freqsHz[0], now);
    freqsHz.forEach((f, idx) => {
      osc.frequency.linearRampToValueAtTime(f, now + (idx + 1) * stepDurSec);
    });
    const total = freqsHz.length * stepDurSec;
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.18, now + 0.03);
    gain.gain.setValueAtTime(0.16, now + Math.max(0.04, total - 0.05));
    gain.gain.exponentialRampToValueAtTime(0.001, now + total);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + total + 0.03);
  } catch {
    // Ignore audio policy restrictions
  }
}

function speakLangSample(text: string, bcp47: 'en-US' | 'ja-JP' | 'zh-CN'): void {
  try {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = bcp47;
      u.rate = 0.9;
      window.speechSynthesis.speak(u);
    }
  } catch {
    // Ignore unsupported browsers
  }
}

/* ============================================================================
 * 1. ENGLISH: 12-TENSE TIME-MACHINE & ASPECT CAMERA (`en_tense_timeline_lab`)
 * ============================================================================ */
export const EnglishTenseAspectTimelineLab: React.FC<SandboxLabProps> = ({
  step,
  locale,
  isCompletedByStudent,
  onInteractionResult,
  onSkipContinue,
}) => {
  const pal = resolveStepPalette(step);
  const initEra = String(step.sandboxParams?.era || 'past') as 'past' | 'present' | 'future';
  const initAspect = String(step.sandboxParams?.aspect || 'simple') as 'simple' | 'continuous' | 'perfect';
  const targetCombo = String(step.sandboxParams?.targetCombo || 'present_perfect');

  const [era, setEra] = useState<'past' | 'present' | 'future'>(initEra);
  const [aspect, setAspect] = useState<'simple' | 'continuous' | 'perfect'>(initAspect);
  const [polarity, setPolarity] = useState<'pos' | 'neg' | 'q'>('pos');
  const [solvedLocal, setSolvedLocal] = useState(false);
  const solved = isCompletedByStudent || solvedLocal;

  const TENSE_MATRIX: Record<string, {
    name: string;
    formula: string;
    pos: string;
    neg: string;
    q: string;
    nuanceId: string;
    xPos: number;
  }> = {
    past_simple: {
      name: 'Simple Past',
      formula: 'S + V2 (did not + V1)',
      pos: 'She wrote the report yesterday.',
      neg: 'She did not write the report yesterday.',
      q: 'Did she write the report yesterday?',
      nuanceId: 'Titik aksi tuntas di masa lampau tertutup (yesterday, in 2022). Ingat: setelah did not, kata kerja wajib kembali ke V1!',
      xPos: 86,
    },
    past_continuous: {
      name: 'Past Continuous',
      formula: 'S + was/were + V-ing',
      pos: 'She was writing at 8 PM last night.',
      neg: 'She was not writing at 8 PM last night.',
      q: 'Was she writing at 8 PM last night?',
      nuanceId: 'Rekaman proses yang SEDANG berlangsung di titik waktu lampau tertentu (sering disela kejadian lain).',
      xPos: 86,
    },
    past_perfect: {
      name: 'Past Perfect',
      formula: 'S + had + V3',
      pos: 'She had written it before the boss arrived.',
      neg: 'She had not written it before the boss arrived.',
      q: 'Had she written it before the boss arrived?',
      nuanceId: 'Lebih lampau dari kejadian lampau lain ("lampau di balik lampau": aksi 1 selesai sebelum aksi 2 terjadi).',
      xPos: 58,
    },
    present_simple: {
      name: 'Simple Present',
      formula: 'S + V1(s/es) (does not + V1)',
      pos: 'She writes reports every Monday.',
      neg: 'She does not write reports on Sunday.',
      q: 'Does she write reports every Monday?',
      nuanceId: 'Kebiasaan berulang (habit) atau fakta umum. Untuk He/She/It positif tambah -s, namun setelah does not kembali ke V1!',
      xPos: 180,
    },
    present_continuous: {
      name: 'Present Continuous',
      formula: 'S + am/is/are + V-ing',
      pos: 'She is writing the report right now.',
      neg: 'She is not writing right now.',
      q: 'Is she writing the report right now?',
      nuanceId: 'Sedang berlangsung detik ini juga tepat saat pembicara berbicara (right now, at the moment).',
      xPos: 180,
    },
    present_perfect: {
      name: 'Present Perfect',
      formula: 'S + have/has + V3',
      pos: 'She has written three reports since morning.',
      neg: 'She has not written the summary yet.',
      q: 'Has she written the report yet?',
      nuanceId: 'Jembatan dari masa lalu ke SEKARANG: hasilnya masih terasa detik ini atau durasinya masih berlanjut (since / for / already).',
      xPos: 180,
    },
    future_simple: {
      name: 'Simple Future',
      formula: 'S + will + V1',
      pos: 'She will write the report tomorrow.',
      neg: 'She will not write it tomorrow.',
      q: 'Will she write the report tomorrow?',
      nuanceId: 'Keputusan/prediksi kejadian di masa depan (setelah modal will selalu diikuti Verb 1 murni).',
      xPos: 282,
    },
    future_continuous: {
      name: 'Future Continuous',
      formula: 'S + will be + V-ing',
      pos: 'She will be writing at 10 AM tomorrow.',
      neg: 'She will not be writing at 10 AM tomorrow.',
      q: 'Will she be writing at 10 AM tomorrow?',
      nuanceId: 'Aksi yang sedang berlangsung pada jam spesifik di masa depan.',
      xPos: 282,
    },
    future_perfect: {
      name: 'Future Perfect',
      formula: 'S + will have + V3',
      pos: 'She will have written it by Friday.',
      neg: 'She will not have written it by Friday.',
      q: 'Will she have written it by Friday?',
      nuanceId: 'Aksi yang dipastikan SUDAH TUNTAS sebelum batas waktu tertentu di masa depan (by tomorrow / by Friday).',
      xPos: 282,
    },
  };

  const curKey = `${era}_${aspect}`;
  const cur = TENSE_MATRIX[curKey] || TENSE_MATRIX.present_perfect;
  const activeSent = polarity === 'pos' ? cur.pos : polarity === 'neg' ? cur.neg : cur.q;

  const missionMap: Record<string, string> = {
    present_perfect: 'Atur Mesin Waktu & Lensa Aspek ke pola JEMBATAN Masa Lalu → Sekarang (Present Perfect) dalam bentuk kalimat Negatif (-)!',
    past_simple: 'Atur ke masa Lampau Titik Tunggal (Simple Past) lalu ubah ke bentuk Negatif (-) untuk membuktikan magnet "did not + Verb 1"!',
    present_continuous: 'Atur ke aksi yang SEDANG berlangsung detik ini (Present Continuous) dalam bentuk Tanya (?)!',
  };
  const effTarget = missionMap[targetCombo] ? targetCombo : 'present_perfect';

  return (
    <div data-testid="wb-experiment-en-tense-lab" className="rounded-2xl border-2 bg-white/95 p-3.5 sm:p-4 shadow-xs space-y-3" style={{ borderColor: `${pal.ink}40` }}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider text-white" style={{ backgroundColor: pal.ink }}>
          LAB GARIS WAKTU & ASPEK TENSES INGGRIS
        </span>
        {onSkipContinue && !solved && (
          <button type="button" onClick={onSkipContinue} className="px-2.5 py-1 rounded-xl text-[11px] font-bold border border-[#CBD5E1] text-[#475569] cursor-pointer">Lanjut ›</button>
        )}
      </div>
      <div className="fz-handwriting-heading text-lg font-bold text-[#0F172A]">
        <MathText text={step.title || 'Mesin Waktu 9 Tenses: Waktu × Lensa Aspek'} active />
      </div>

      {/* Interactive Timeline SVG */}
      <svg viewBox="0 0 360 132" className="w-full h-[126px] rounded-2xl border border-[#CBD5E1] bg-[#0F172A]">
        <line x1={26} y1={72} x2={334} y2={72} stroke="#475569" strokeWidth={2.5} />
        {[
          { x: 86, lbl: 'PAST (Lampau)' },
          { x: 180, lbl: 'NOW (Sekarang)' },
          { x: 282, lbl: 'FUTURE (Depan)' },
        ].map((pt) => (
          <g key={pt.lbl}>
            <line x1={pt.x} y1={64} x2={pt.x} y2={80} stroke="#94A3B8" strokeWidth={2} />
            <text x={pt.x} y={98} textAnchor="middle" fontSize="8.8" fontWeight="800" fill="#CBD5E1">{pt.lbl}</text>
          </g>
        ))}

        {/* Aspect Visual Lens */}
        {aspect === 'simple' && era === 'present' ? (
          [-56, -28, 0, 28, 56].map((dx) => (
            <circle key={dx} cx={180 + dx} cy={72} r={5.5} fill="#38BDF8" />
          ))
        ) : aspect === 'simple' ? (
          <circle cx={cur.xPos} cy={72} r={9} fill="#38BDF8" stroke="#FFFFFF" strokeWidth={2.2} />
        ) : aspect === 'continuous' ? (
          <path
            d={`M ${cur.xPos - 34} 72 Q ${cur.xPos - 17} 48 ${cur.xPos} 72 T ${cur.xPos + 34} 72`}
            fill="none"
            stroke="#FACC15"
            strokeWidth={3.5}
          />
        ) : (
          <>
            <rect x={cur.xPos - 72} y={58} width={72} height={14} rx={5} fill="rgba(52,211,153,0.32)" stroke="#34D399" strokeWidth={2} />
            <circle cx={cur.xPos} cy={72} r={7.5} fill="#10B981" stroke="#FFFFFF" strokeWidth={2} />
          </>
        )}

        <text x={180} y={24} textAnchor="middle" fontSize="11" fontWeight="800" fill="#FDE68A">
          {cur.name} · Rumus: {cur.formula}
        </text>
        <text x={180} y={120} textAnchor="middle" fontSize="8.8" fontWeight="700" fill="#93C5FD">
          {aspect === 'simple' ? 'Lensa Titik / Kebiasaan' : aspect === 'continuous' ? 'Lensa Sedang Berlangsung (V-ing)' : 'Lensa Jembatan Dampak / Sebelum Titik (V3)'}
        </text>
      </svg>

      {/* Era + Aspect + Polarity Controls */}
      <div className="grid grid-cols-3 gap-1.5">
        {([
          { id: 'past', label: '◀ Past' },
          { id: 'present', label: '● Present' },
          { id: 'future', label: 'Future ▶' },
        ] as const).map((e) => (
          <button key={e.id} type="button" onClick={() => setEra(e.id)} className={`py-1.5 rounded-xl text-xs font-extrabold border cursor-pointer ${era === e.id ? 'bg-[#0F172A] text-white border-[#0F172A]' : 'bg-[#F8FAFC] border-[#CBD5E1] text-[#334155]'}`}>
            {e.label}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-3 gap-1.5">
        {([
          { id: 'simple', label: 'Simple (Titik)' },
          { id: 'continuous', label: 'Continuous (-ing)' },
          { id: 'perfect', label: 'Perfect (V3)' },
        ] as const).map((a) => (
          <button key={a.id} type="button" onClick={() => setAspect(a.id)} className={`py-1.5 rounded-xl text-[11px] font-extrabold border cursor-pointer ${aspect === a.id ? 'bg-[#1D4ED8] text-white border-[#1D4ED8]' : 'bg-[#F8FAFC] border-[#CBD5E1] text-[#334155]'}`}>
            {a.label}
          </button>
        ))}
      </div>

      {/* Live Mutated Sentence Card */}
      <div className="rounded-2xl border border-[#CBD5E1] bg-[#FFFDF9] p-3 space-y-2">
        <div className="flex items-center justify-between gap-1.5">
          <div className="flex gap-1">
            {([
              { id: 'pos', label: '(+) Positif' },
              { id: 'neg', label: '(-) Negatif' },
              { id: 'q', label: '(?) Tanya' },
            ] as const).map((p) => (
              <button key={p.id} type="button" onClick={() => setPolarity(p.id)} className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold border cursor-pointer ${polarity === p.id ? 'bg-[#15803D] text-white border-[#15803D]' : 'bg-white border-[#CBD5E1] text-[#334155]'}`}>
                {p.label}
              </button>
            ))}
          </div>
          <button type="button" onClick={() => speakLangSample(activeSent, 'en-US')} className="px-2.5 py-1 rounded-lg text-[11px] font-extrabold bg-[#EFF6FF] text-[#1D4ED8] border border-[#BFDBFE] cursor-pointer">
            Dengar EN
          </button>
        </div>
        <div className="text-[15px] font-extrabold text-[#0F172A]">{activeSent}</div>
        <div className="text-xs text-[#475569] leading-snug">{cur.nuanceId}</div>
      </div>

      <ExperimentMissionConsole
        stepId={step.id}
        competencyId="en_grammar_tense_aspect_system"
        missionPrompt={missionMap[effTarget]}
        currentTrialSnapshot={{ inputLabel: `${cur.name} (${polarity})`, outputLabel: cur.formula, xNum: era === 'past' ? -1 : era === 'present' ? 0 : 1, yNum: aspect === 'simple' ? 1 : aspect === 'continuous' ? 2 : 3 }}
        evaluateMission={() => {
          const reqPol = effTarget === 'present_continuous' ? 'q' : 'neg';
          const ok = curKey === effTarget && polarity === reqPol;
          return {
            ok,
            currentSummary: `${cur.name} [${polarity.toUpperCase()}]: "${activeSent}"`,
            expectedSummary: `${TENSE_MATRIX[effTarget].name} [${reqPol.toUpperCase()}]`,
            diagnosticMessage: ok
              ? `Tepat! Pola ${cur.name} (${cur.formula}) terbentuk presisi: "${activeSent}"!`
              : `Saat ini masih di ${cur.name} (${polarity.toUpperCase()}). Sesuaikan tombol Waktu, Lensa Aspek, dan bentuk kalimat sesuai target misi!`,
            successSpeech: `Tepat sekali! Kamu berhasil menguasai perpaduan garis waktu dan aspek pada ${cur.name}!`,
            misconceptionId: 'en_tense_aspect_boundary_confusion',
          };
        }}
        isSolved={solved}
        onSolvedChange={setSolvedLocal}
        onInteractionResult={onInteractionResult}
        locale={locale}
      />
    </div>
  );
};

/* ============================================================================
 * 2. ENGLISH: ACTIVE ↔ PASSIVE SWAP & CONDITIONAL REALITY DIAL (`en_voice_clause_lab`)
 * ============================================================================ */
export const EnglishVoiceConditionalLab: React.FC<SandboxLabProps> = ({
  step,
  locale,
  isCompletedByStudent,
  onInteractionResult,
}) => {
  const pal = resolveStepPalette(step);
  const initSub = String(step.sandboxParams?.clauseMode || 'passive') === 'conditional' ? 'conditional' : 'passive';
  const [sub, setSub] = useState<'passive' | 'conditional'>(initSub);
  const [isPassive, setIsPassive] = useState<boolean>(false);
  const [tenseIdx, setTenseIdx] = useState<number>(0); // 0=Present, 1=Past, 2=Perfect
  const [condType, setCondType] = useState<0 | 1 | 2 | 3>(1);
  const [solvedLocal, setSolvedLocal] = useState(false);
  const solved = isCompletedByStudent || solvedLocal;

  const PASSIVE_CASES = [
    { tense: 'Simple Present', actVerb: 'bakes', passVerb: 'is baked', time: 'every morning' },
    { tense: 'Simple Past', actVerb: 'baked', passVerb: 'was baked', time: 'yesterday' },
    { tense: 'Present Perfect', actVerb: 'has baked', passVerb: 'has been baked', time: 'already' },
  ];
  const pCase = PASSIVE_CASES[tenseIdx];

  const COND_CASES: Record<0 | 1 | 2 | 3, { prob: number; label: string; ifPart: string; mainPart: string; meaningId: string }> = {
    0: { prob: 100, label: 'Type 0 · Fakta Ilmiah Mutlak', ifPart: 'If you heat ice to 100°C,', mainPart: 'it melts.', meaningId: '100% selalu benar secara ilmiah (If + Present, Present).' },
    1: { prob: 70, label: 'Type 1 · Rencana Mungkin Terjadi', ifPart: 'If it rains tonight,', mainPart: 'I will stay home.', meaningId: 'Masih sangat mungkin terjadi di masa depan (If + V1, will + V1).' },
    2: { prob: 5, label: 'Type 2 · Khayalan Saat Ini (Berlawanan Fakta Sekarang!)', ifPart: 'If I were a bird right now,', mainPart: 'I would fly to Tokyo.', meaningId: 'Faktanya sekarang BUKAN burung! Pakai "were/V2" + "would V1".' },
    3: { prob: 0, label: 'Type 3 · Penyesalan Masa Lalu (0% Bisa Diubah!)', ifPart: 'If I had studied harder last year,', mainPart: 'I would have passed the exam.', meaningId: 'Sudah terlambat di masa lalu (faktanya dulu tidak belajar: If + had V3, would have V3).' },
  };

  return (
    <div data-testid="wb-experiment-en-clause-lab" className="rounded-2xl border-2 bg-white/95 p-3.5 sm:p-4 shadow-xs space-y-3" style={{ borderColor: `${pal.ink}40` }}>
      <div className="fz-handwriting-heading text-lg font-bold text-[#0F172A]">
        <MathText text={step.title || 'Lab Mutasi Active ↔ Passive Voice & Conditional If-Clauses'} active />
      </div>
      <div className="flex gap-1.5">
        <button type="button" onClick={() => setSub('passive')} className={`flex-1 py-1.5 rounded-xl text-xs font-extrabold border cursor-pointer ${sub === 'passive' ? 'bg-[#0F172A] text-white border-[#0F172A]' : 'bg-[#F8FAFC] border-[#CBD5E1]'}`}>Active ↔ Passive Voice</button>
        <button type="button" onClick={() => setSub('conditional')} className={`flex-1 py-1.5 rounded-xl text-xs font-extrabold border cursor-pointer ${sub === 'conditional' ? 'bg-[#0F172A] text-white border-[#0F172A]' : 'bg-[#F8FAFC] border-[#CBD5E1]'}`}>Conditional Type 0–3</button>
      </div>

      {sub === 'passive' ? (
        <>
          <div className="flex gap-1">
            {PASSIVE_CASES.map((c, idx) => (
              <button key={c.tense} type="button" onClick={() => setTenseIdx(idx)} className={`flex-1 py-1 rounded-lg text-[11px] font-extrabold border cursor-pointer ${tenseIdx === idx ? 'bg-[#1D4ED8] text-white border-[#1D4ED8]' : 'bg-[#F8FAFC] border-[#CBD5E1]'}`}>
                {c.tense}
              </button>
            ))}
          </div>
          <svg viewBox="0 0 360 128" className="w-full h-[122px] rounded-2xl border border-[#CBD5E1] bg-[#FFFDF9]">
            {/* Left Slot */}
            <rect x={16} y={36} width={104} height={44} rx={10} fill={isPassive ? '#FEF3C7' : '#DBEAFE'} stroke={isPassive ? '#D97706' : '#2563EB'} strokeWidth={2} />
            <text x={68} y={54} textAnchor="middle" fontSize="8.5" fontWeight="800" fill="#475569">{isPassive ? 'OBJEK → SUBJEK' : 'PELAKU (ACTOR)'}</text>
            <text x={68} y={70} textAnchor="middle" fontSize="11.5" fontWeight="800" fill="#0F172A">{isPassive ? 'The cake' : 'The chef'}</text>

            {/* Verb Engine Center */}
            <rect x={128} y={36} width={104} height={44} rx={10} fill={isPassive ? '#DCFCE7' : '#F1F5F9'} stroke="#16A34A" strokeWidth={2} />
            <text x={180} y={54} textAnchor="middle" fontSize="8.5" fontWeight="800" fill="#15803D">{isPassive ? 'BE + VERB 3' : 'ACTIVE VERB'}</text>
            <text x={180} y={70} textAnchor="middle" fontSize="11.5" fontWeight="800" fill="#14532D">{isPassive ? pCase.passVerb : pCase.actVerb}</text>

            {/* Right Slot */}
            <rect x={240} y={36} width={104} height={44} rx={10} fill={isPassive ? '#DBEAFE' : '#FEF3C7'} stroke={isPassive ? '#2563EB' : '#D97706'} strokeWidth={2} />
            <text x={292} y={54} textAnchor="middle" fontSize="8.5" fontWeight="800" fill="#475569">{isPassive ? 'BY + PELAKU' : 'SASARAN (OBJ)'}</text>
            <text x={292} y={70} textAnchor="middle" fontSize="11.5" fontWeight="800" fill="#0F172A">{isPassive ? 'by the chef' : 'the cake'}</text>

            <text x={180} y={108} textAnchor="middle" fontSize="10.5" fontWeight="800" fill="#0F172A">
              &ldquo;{isPassive ? `The cake ${pCase.passVerb} by the chef ${pCase.time}.` : `The chef ${pCase.actVerb} the cake ${pCase.time}.`}&rdquo;
            </text>
          </svg>
          <button type="button" onClick={() => setIsPassive((v) => !v)} className="w-full py-2 rounded-xl text-xs font-extrabold bg-[#1D4ED8] text-white cursor-pointer">
            {isPassive ? '↺ Kembalikan ke Kalimat Aktif' : '⇄ Putar Silang Subjek ↔ Objek Jadi PASSIVE VOICE!'}
          </button>
        </>
      ) : (
        <>
          <div className="grid grid-cols-4 gap-1">
            {([0, 1, 2, 3] as const).map((tp) => (
              <button key={tp} type="button" onClick={() => setCondType(tp)} className={`py-1.5 rounded-xl text-xs font-extrabold border cursor-pointer ${condType === tp ? 'bg-[#7C3AED] text-white border-[#7C3AED]' : 'bg-[#F8FAFC] border-[#CBD5E1]'}`}>
                Type {tp} ({COND_CASES[tp].prob}%)
              </button>
            ))}
          </div>
          <div className="rounded-2xl border border-[#CBD5E1] bg-[#0F172A] text-white p-3.5 space-y-2">
            <div className="flex items-center justify-between text-[11px] font-extrabold text-[#FDE68A]">
              <span>{COND_CASES[condType].label}</span>
              <span>Peluang Nyata: {COND_CASES[condType].prob}%</span>
            </div>
            <div className="w-full h-2.5 rounded-full bg-[#1E293B] overflow-hidden">
              <div className="h-full bg-[#38BDF8] transition-all duration-300" style={{ width: `${Math.max(4, COND_CASES[condType].prob)}%` }} />
            </div>
            <div className="text-sm font-extrabold text-white">
              <span className="text-[#93C5FD]">{COND_CASES[condType].ifPart}</span>{' '}
              <span className="text-[#4ADE80]">{COND_CASES[condType].mainPart}</span>
            </div>
            <div className="text-xs text-[#CBD5E1]">{COND_CASES[condType].meaningId}</div>
          </div>
        </>
      )}

      <ExperimentMissionConsole
        stepId={step.id}
        competencyId={sub === 'passive' ? 'en_grammar_passive_voice' : 'en_grammar_conditionals'}
        missionPrompt={
          sub === 'passive'
            ? 'Ubah kalimat Simple Past ("baked") menjadi bentuk PASSIVE VOICE (was/were + Verb 3)!'
            : 'Pilih tipe Conditional untuk situasi KHAYALAN saat ini yang berlawanan fakta sekarang (If I were..., I would...)!'
        }
        currentTrialSnapshot={{ inputLabel: sub === 'passive' ? pCase.tense : `Type ${condType}`, outputLabel: sub === 'passive' ? (isPassive ? pCase.passVerb : pCase.actVerb) : `${COND_CASES[condType].prob}%`, xNum: sub === 'passive' ? tenseIdx : condType, yNum: sub === 'passive' ? (isPassive ? 1 : 0) : COND_CASES[condType].prob }}
        evaluateMission={() => {
          const ok = sub === 'passive' ? isPassive && tenseIdx === 1 : condType === 2;
          return {
            ok,
            currentSummary: sub === 'passive' ? `${pCase.tense} (${isPassive ? 'Passive: ' + pCase.passVerb : 'Active'})` : `Conditional Type ${condType}`,
            expectedSummary: sub === 'passive' ? 'Simple Past + Passive (was baked)' : 'Conditional Type 2 (If + were/V2, would + V1)',
            diagnosticMessage: ok
              ? sub === 'passive'
                ? 'Presisi! Pada Simple Past Passive digunakan was/were + Verb 3 ("The cake was baked by the chef")!'
                : 'Tepat! Conditional Type 2 memakai Past Subjunctive ("If I were...") untuk mengandaikan hal yang mustahil/berlawanan fakta hari ini!'
              : sub === 'passive'
                ? 'Pilih tab "Simple Past" lalu tekan tombol putar silang menjadi Passive Voice!'
                : 'Cek tingkat realitasnya: Type 2 (peluang khayalan sekarang, memakai "If I were..., I would...") adalah jawaban target!',
            successSpeech: 'Struktur klausa bahasa Inggris berhasil dibuktikan secara visual!',
            misconceptionId: sub === 'passive' ? 'en_passive_missing_be_verb3' : 'en_conditional_if_would_trap',
          };
        }}
        isSolved={solved}
        onSolvedChange={setSolvedLocal}
        onInteractionResult={onInteractionResult}
        locale={locale}
      />
    </div>
  );
};

/* ============================================================================
 * 3. ENGLISH: 2.5D SPATIAL PREPOSITIONS & TIME PYRAMID (`en_spatial_preposition_lab`)
 * ============================================================================ */
export const EnglishSpatialPrepositionLab: React.FC<SandboxLabProps> = ({
  step,
  locale,
  isCompletedByStudent,
  onInteractionResult,
}) => {
  const pal = resolveStepPalette(step);
  const [prep, setPrep] = useState<'in' | 'on' | 'above' | 'under' | 'between'>('on');
  const [solvedLocal, setSolvedLocal] = useState(false);
  const solved = isCompletedByStudent || solvedLocal;

  const POSITIONS: Record<typeof prep, { cx: number; cy: number; sent: string; timeRule: string }> = {
    in: { cx: 148, cy: 92, sent: 'The orb is IN the box (di dalam ruang tertutup).', timeRule: 'IN + Rentang Lebar (in July, in 2026, in Jakarta)' },
    on: { cx: 148, cy: 52, sent: 'The orb is ON the box (menempel di permukaan!).', timeRule: 'ON + Hari / Tanggal / Nama Jalan (on Monday, on May 5th)' },
    above: { cx: 148, cy: 22, sent: 'The orb is ABOVE the box (melayang di atas TANPA menyentuh!).', timeRule: 'ABOVE = lebih tinggi dari batas acuan tanpa kontak fisik' },
    under: { cx: 148, cy: 134, sent: 'The orb is UNDER the box (tepat di bawah naungan kotak).', timeRule: 'UNDER = tertutup langsung di bawah bidang benda' },
    between: { cx: 218, cy: 90, sent: 'The orb is BETWEEN the two boxes (di tengah 2 benda jelas!).', timeRule: 'BETWEEN = di antara 2 titik spesifik (between 2 PM and 4 PM)' },
  };
  const cur = POSITIONS[prep];

  return (
    <div data-testid="wb-experiment-en-prep-lab" className="rounded-2xl border-2 bg-white/95 p-3.5 sm:p-4 shadow-xs space-y-3" style={{ borderColor: `${pal.ink}40` }}>
      <div className="fz-handwriting-heading text-lg font-bold text-[#0F172A]">
        <MathText text={step.title || 'Lab Ruang 2.5D & Piramida Preposisi (IN · ON · AT · ABOVE · BETWEEN)'} active />
      </div>
      <svg viewBox="0 0 360 156" className="w-full h-[150px] rounded-2xl border border-[#CBD5E1] bg-[#F8FAFC]">
        {/* Main Box 1 */}
        <rect x={108} y={64} width={80} height={52} rx={8} fill="rgba(147,197,253,0.35)" stroke="#1D4ED8" strokeWidth={2.4} />
        {/* Second Box for BETWEEN */}
        <rect x={248} y={64} width={64} height={52} rx={8} fill="rgba(203,213,225,0.45)" stroke="#64748B" strokeWidth={2} strokeDasharray="4 3" />
        {/* Glowing Orb */}
        <circle cx={cur.cx} cy={cur.cy} r={12} fill="#EF4444" stroke="#FFFFFF" strokeWidth={2.5} style={{ transition: 'all 240ms ease-out' }} />
        <text x={180} y={148} textAnchor="middle" fontSize="9.8" fontWeight="800" fill="#0F172A">{cur.sent}</text>
      </svg>
      <div className="flex flex-wrap gap-1.5">
        {(['in', 'on', 'above', 'under', 'between'] as const).map((p) => (
          <button key={p} type="button" onClick={() => setPrep(p)} className={`flex-1 py-1.5 rounded-xl text-xs font-extrabold uppercase border cursor-pointer ${prep === p ? 'bg-[#0F172A] text-white border-[#0F172A]' : 'bg-[#F8FAFC] border-[#CBD5E1]'}`}>
            {p}
          </button>
        ))}
      </div>
      <div className="px-3 py-2 rounded-xl bg-[#EFF6FF] border border-[#BFDBFE] text-xs font-bold text-[#1E3A8A]">
        Aturan Waktu/Lokasi: {cur.timeRule}
      </div>
      <ExperimentMissionConsole
        stepId={step.id}
        competencyId="en_grammar_prepositions_space_time"
        missionPrompt="Pindahkan bola merah ke posisi melayang lebih tinggi di atas kotak TANPA menyentuh permukaannya (bedakan dari ON)!"
        currentTrialSnapshot={{ inputLabel: prep.toUpperCase(), outputLabel: `y=${cur.cy}`, xNum: cur.cx, yNum: cur.cy }}
        evaluateMission={() => ({
          ok: prep === 'above',
          currentSummary: `Posisi: ${prep.toUpperCase()}`,
          expectedSummary: 'ABOVE (di atas tanpa kontak permukaan)',
          diagnosticMessage: prep === 'above' ? 'Tepat! ON menempel pada permukaan meja/kotak, sedangkan ABOVE melayang di atas tanpa kontak!' : `Saat ini bola berada di posisi ${prep.toUpperCase()}. Pilih preposisi yang berarti melayang di atas tanpa menyentuh permukaan!`,
          successSpeech: 'Tepat! Kamu sekarang bisa membedakan kontak permukaan pada ON dengan posisi melayang pada ABOVE!',
          misconceptionId: 'en_prep_on_vs_above_surface_contact',
        })}
        isSolved={solved}
        onSolvedChange={setSolvedLocal}
        onInteractionResult={onInteractionResult}
        locale={locale}
      />
    </div>
  );
};

/* ============================================================================
 * 4. JAPANESE: PARTICLE VECTOR PHYSICS ARENA (`ja_particle_physics_lab`)
 *    に (Target/Existence) vs で (Action Arena) · は (Topic) vs が (Spotlight) · を
 * ============================================================================ */
export const JapaneseParticlePhysicsLab: React.FC<SandboxLabProps> = ({
  step,
  locale,
  isCompletedByStudent,
  onInteractionResult,
}) => {
  const pal = resolveStepPalette(step);
  const [particle, setParticle] = useState<'ni' | 'de' | 'wo' | 'wa_ga'>('ni');
  const [solvedLocal, setSolvedLocal] = useState(false);
  const solved = isCompletedByStudent || solvedLocal;

  const DATA = {
    ni: {
      jp: '図書館 に 行きます / います',
      ro: 'Toshokan NI ikimasu / imasu',
      id: 'Pergi KE perpustakaan (Titik Tujuan) / Berada DI perpustakaan (Eksistensi diam).',
      rule: 'に (NI) = Pin Titik Sasaran / Arah Masuk / Eksistensi Statis (ある・いる).',
    },
    de: {
      jp: '図書館 で 勉強します',
      ro: 'Toshokan DE benkyō shimasu',
      id: 'Belajar DI perpustakaan (Arena tempat AKSI aktif berlangsung!).',
      rule: 'で (DE) = Lingkar Panggung Aksi Aktif (belajar, makan, bekerja) atau Alat transportasi.',
    },
    wo: {
      jp: '本 を 読みます',
      ro: 'Hon WO yomimasu',
      id: 'Membaca buku (Objek langsung yang dikenai tindakan kata kerja transitif).',
      rule: 'を (WO/O) = Jembatan Energi dari Subjek langsung mengenai Objek Sasaran.',
    },
    wa_ga: {
      jp: '私 は 学生です · 誰 が 来ましたか？',
      ro: 'Watashi WA gakusei desu · Dare GA kimashita ka?',
      id: 'は (WA) membentangkan Topik pembicaraan; が (GA) menyorot lampu fokus pada subjek baru/tanya!',
      rule: 'は = Spanduk Topik Umum · が = Sorot Lampu Subjek Spesifik / Kata Tanya (誰が・何が).',
    },
  };
  const cur = DATA[particle];

  return (
    <div data-testid="wb-experiment-ja-particle-lab" className="rounded-2xl border-2 bg-white/95 p-3.5 sm:p-4 shadow-xs space-y-3" style={{ borderColor: `${pal.ink}40` }}>
      <div className="fz-handwriting-heading text-lg font-bold text-[#0F172A]">
        <MathText text={step.title || 'Fisika Visual Partikel Jepang (に vs で · を · は vs が)'} active />
      </div>

      <div className="grid grid-cols-4 gap-1.5">
        {([
          { id: 'ni', lbl: 'に (Tujuan)' },
          { id: 'de', lbl: 'で (Arena Aksi)' },
          { id: 'wo', lbl: 'を (Objek)' },
          { id: 'wa_ga', lbl: 'は vs が' },
        ] as const).map((p) => (
          <button key={p.id} type="button" onClick={() => setParticle(p.id)} className={`py-1.5 rounded-xl text-xs font-extrabold border cursor-pointer ${particle === p.id ? 'bg-[#8C2233] text-white border-[#8C2233]' : 'bg-[#F8FAFC] border-[#CBD5E1]'}`}>
            {p.lbl}
          </button>
        ))}
      </div>

      <svg viewBox="0 0 360 148" className="w-full h-[142px] rounded-2xl border border-[#CBD5E1] bg-[#0F172A]">
        {particle === 'ni' && (
          <>
            <circle cx={72} cy={74} r={14} fill="#38BDF8" />
            <line x1={94} y1={74} x2={216} y2={74} stroke="#FACC15" strokeWidth={4} />
            <polygon points="222,74 208,65 208,83" fill="#FACC15" />
            <rect x={232} y={44} width={96} height={60} rx={10} fill="#1E293B" stroke="#4ADE80" strokeWidth={2.5} />
            <text x={280} y={78} textAnchor="middle" fontSize="13" fontWeight="800" fill="#4ADE80">図書館 (Titik)</text>
          </>
        )}
        {particle === 'de' && (
          <>
            <ellipse cx={180} cy={74} rx={118} ry={48} fill="rgba(250,204,21,0.14)" stroke="#FACC15" strokeWidth={3} strokeDasharray="6 4" />
            <text x={180} y={66} textAnchor="middle" fontSize="14" fontWeight="800" fill="#FDE68A">図書館 で [ARENA AKSI AKTIF]</text>
            <text x={180} y={90} textAnchor="middle" fontSize="12" fontWeight="800" fill="#38BDF8">勉強します (Belajar Aktif!)</text>
          </>
        )}
        {particle === 'wo' && (
          <>
            <rect x={36} y={50} width={88} height={46} rx={10} fill="#1D4ED8" />
            <text x={80} y={78} textAnchor="middle" fontSize="12" fontWeight="800" fill="#FFFFFF">読みます (Baca)</text>
            <line x1={132} y1={73} x2={218} y2={73} stroke="#FB7185" strokeWidth={4} />
            <circle cx={175} cy={73} r={14} fill="#E11D48" />
            <text x={175} y={78} textAnchor="middle" fontSize="12" fontWeight="800" fill="#FFFFFF">を</text>
            <rect x={228} y={50} width={92} height={46} rx={10} fill="#15803D" />
            <text x={274} y={78} textAnchor="middle" fontSize="13" fontWeight="800" fill="#FFFFFF">本 (Buku)</text>
          </>
        )}
        {particle === 'wa_ga' && (
          <>
            <rect x={24} y={36} width={142} height={74} rx={10} fill="#1E293B" stroke="#38BDF8" strokeWidth={2} />
            <text x={95} y={62} textAnchor="middle" fontSize="12" fontWeight="800" fill="#38BDF8">私 は (Topik Luas)</text>
            <text x={95} y={84} textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#CBD5E1">&ldquo;Soal saya: mahasiswa&rdquo;</text>

            <polygon points="268,18 214,114 322,114" fill="rgba(250,204,21,0.22)" stroke="#FACC15" strokeWidth={1.8} />
            <text x={268} y={78} textAnchor="middle" fontSize="12" fontWeight="800" fill="#FDE68A">誰 が (Sorot Fokus!)</text>
          </>
        )}
      </svg>

      <div className="rounded-2xl border border-[#CBD5E1] bg-[#FFFDF9] p-3 space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <div className="text-base font-extrabold text-[#0F172A]">{cur.jp}</div>
          <button type="button" onClick={() => speakLangSample(cur.jp.split('·')[0], 'ja-JP')} className="px-2.5 py-1 rounded-lg text-[11px] font-extrabold bg-[#FFF1F2] text-[#BE123C] border border-[#FECDD3] cursor-pointer">
            Dengar JP
          </button>
        </div>
        <div className="text-xs font-bold text-[#8C2233]">{cur.ro}</div>
        <div className="text-xs text-[#334155]">{cur.id}</div>
      </div>

      <ExperimentMissionConsole
        stepId={step.id}
        competencyId="ja_grammar_particles_ni_de_wa_ga"
        missionPrompt="Pilih partikel yang tepat untuk kalimat aksi aktif: 'Makan ramen DI restoran' (レストラン [ ? ] ラーメンを食べます)!"
        currentTrialSnapshot={{ inputLabel: particle.toUpperCase(), outputLabel: cur.jp.slice(0, 12), xNum: particle === 'de' ? 2 : 1, yNum: particle === 'de' ? 1 : 0 }}
        evaluateMission={() => ({
          ok: particle === 'de',
          currentSummary: `Partikel aktif: ${particle.toUpperCase()}`,
          expectedSummary: 'で (DE · Arena tempat berlangsungnya aksi aktif)',
          diagnosticMessage:
            particle === 'de'
              ? 'Tepat! Karena "makan ramen" adalah aksi aktif yang berlangsung di lokasi tersebut, wajib memakai で (bukan に)!'
              : 'Ingat: に dipakai untuk titik tujuan gerak (行く/来る) atau keberadaan statis (いる/ある). Untuk aksi aktif di suatu tempat, pilih partikel Arena Aksi!',
          successSpeech: 'Subarashii! Partikel DE menandai panggung tempat suatu kegiatan berlangsung aktif!',
          misconceptionId: 'ja_particle_ni_vs_de_action_location',
        })}
        isSolved={solved}
        onSolvedChange={setSolvedLocal}
        onInteractionResult={onInteractionResult}
        locale={locale}
      />
    </div>
  );
};

/* ============================================================================
 * 5. JAPANESE: GOJŪON VOWEL WHEEL & VERB CONJUGATION GEAR (`ja_conjugation_gear_lab`)
 * ============================================================================ */
export const JapaneseConjugationGearLab: React.FC<SandboxLabProps> = ({
  step,
  locale,
  isCompletedByStudent,
  onInteractionResult,
}) => {
  const pal = resolveStepPalette(step);
  const [verbIdx, setVerbIdx] = useState<number>(0);
  const [formKey, setFormKey] = useState<'dict' | 'masu' | 'nai' | 'te' | 'potential'>('dict');
  const [solvedLocal, setSolvedLocal] = useState(false);
  const solved = isCompletedByStudent || solvedLocal;

  const VERBS = [
    {
      group: 'Godan (U-Verb · -ku)',
      meaning: 'menulis',
      forms: {
        dict: { jp: '書く', ro: 'kaku', row: 'う-Row (ku)', note: 'Bentuk kamus dasar berakhiran vokal -u.' },
        masu: { jp: '書きます', ro: 'kakimasu', row: 'い-Row (ki + masu)', note: 'Geser vokal -u ke kolom -i lalu tambah ます!' },
        nai: { jp: '書かない', ro: 'kakanai', row: 'あ-Row (ka + nai)', note: 'Geser vokal -u ke kolom -a lalu tambah ない!' },
        te: { jp: '書いて', ro: 'kaite', row: 'く → いて (Bunyi Halus)', note: 'Akhiran -ku luluh menjadi -ite (kecuali 行く → 行って)!' },
        potential: { jp: '書ける', ro: 'kakeru', row: 'え-Row (ke + ru)', note: 'Geser vokal -u ke kolom -e + る = "bisa menulis"!' },
      },
    },
    {
      group: 'Godan (U-Verb · -mu)',
      meaning: 'minum',
      forms: {
        dict: { jp: '飲む', ro: 'nomu', row: 'う-Row (mu)', note: 'Bentuk kamus berakhiran -mu.' },
        masu: { jp: '飲みます', ro: 'nomimasu', row: 'い-Row (mi + masu)', note: 'む → み + ます (sopan).' },
        nai: { jp: '飲まない', ro: 'nomanai', row: 'あ-Row (ma + nai)', note: 'む → ま + ない (negatif kasual).' },
        te: { jp: '飲んで', ro: 'nonde', row: 'む・ぶ・ぬ → んで!', note: 'Jembatan lagu て-form: akhiran mu, bu, nu selalu melebur jadi んで (nde)!' },
        potential: { jp: '飲める', ro: 'nomeru', row: 'え-Row (me + ru)', note: 'む → め + る = "bisa minum".' },
      },
    },
    {
      group: 'Ichidan (Ru-Verb)',
      meaning: 'makan',
      forms: {
        dict: { jp: '食べる', ro: 'taberu', row: 'Potong -る!', note: 'Kata kerja Grup 2 (Ichidan): cukup lepas akhiran る lalu tempel akhiran baru!' },
        masu: { jp: '食べます', ro: 'tabemasu', row: 'Batang + ます', note: 'Lepas る → langsung tambah ます.' },
        nai: { jp: '食べない', ro: 'tabenai', row: 'Batang + ない', note: 'Lepas る → langsung tambah ない.' },
        te: { jp: '食べて', ro: 'tabete', row: 'Batang + て', note: 'Lepas る → langsung tambah て (tanpa perubahan konsonan!).' },
        potential: { jp: '食べられる', ro: 'taberareru', row: 'Batang + られる', note: 'Lepas る → tambah られる = "bisa makan".' },
      },
    },
  ];

  const v = VERBS[verbIdx];
  const cur = v.forms[formKey];
  const VOWEL_COLS = ['あ (a)', 'い (i)', 'う (u)', 'え (e)', 'お (o)'];
  const activeColIdx = formKey === 'nai' ? 0 : formKey === 'masu' ? 1 : formKey === 'dict' ? 2 : formKey === 'potential' ? 3 : 2;

  return (
    <div data-testid="wb-experiment-ja-conjugation-lab" className="rounded-2xl border-2 bg-white/95 p-3.5 sm:p-4 shadow-xs space-y-3" style={{ borderColor: `${pal.ink}40` }}>
      <div className="fz-handwriting-heading text-lg font-bold text-[#0F172A]">
        <MathText text={step.title || 'Roda Vokal Gojūon & Mesin Konjugasi Kata Kerja Jepang'} active />
      </div>

      <div className="flex gap-1.5">
        {VERBS.map((vb, idx) => (
          <button key={vb.forms.dict.jp} type="button" onClick={() => setVerbIdx(idx)} className={`flex-1 py-1.5 rounded-xl text-xs font-extrabold border cursor-pointer ${verbIdx === idx ? 'bg-[#0F172A] text-white border-[#0F172A]' : 'bg-[#F8FAFC] border-[#CBD5E1]'}`}>
            {vb.forms.dict.jp} ({vb.meaning})
          </button>
        ))}
      </div>

      {/* Vowel Shift Strip */}
      <div className="rounded-2xl bg-[#0F172A] p-3 text-white space-y-2">
        <div className="flex items-center justify-between text-[10.5px] font-bold text-[#94A3B8]">
          <span>{v.group}</span>
          <span className="text-[#FDE68A]">{cur.row}</span>
        </div>
        <div className="grid grid-cols-5 gap-1">
          {VOWEL_COLS.map((vc, idx) => (
            <div key={vc} className={`py-1.5 rounded-lg text-center text-xs font-extrabold border ${idx === activeColIdx && formKey !== 'te' ? 'bg-[#E11D48] text-white border-[#FDA4AF]' : 'bg-[#1E293B] text-[#94A3B8] border-[#334155]'}`}>
              {vc}
            </div>
          ))}
        </div>
        <div className="flex items-center justify-between pt-1">
          <div>
            <div className="text-xl font-extrabold text-white">{cur.jp}</div>
            <div className="text-xs font-bold text-[#38BDF8]">{cur.ro}</div>
          </div>
          <button type="button" onClick={() => speakLangSample(cur.jp, 'ja-JP')} className="px-3 py-1.5 rounded-xl text-xs font-extrabold bg-white text-[#0F172A] cursor-pointer">
            Dengar
          </button>
        </div>
        <div className="text-xs text-[#CBD5E1]">{cur.note}</div>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {([
          { id: 'dict', lbl: 'Kamus (辞書形)' },
          { id: 'masu', lbl: 'Sopan (〜ます)' },
          { id: 'nai', lbl: 'Negatif (〜ない)' },
          { id: 'te', lbl: 'Sambung (〜て)' },
          { id: 'potential', lbl: 'Bisa (可能形)' },
        ] as const).map((f) => (
          <button key={f.id} type="button" onClick={() => setFormKey(f.id)} className={`px-2.5 py-1.5 rounded-xl text-xs font-extrabold border cursor-pointer ${formKey === f.id ? 'bg-[#1D4ED8] text-white border-[#1D4ED8]' : 'bg-[#F8FAFC] border-[#CBD5E1]'}`}>
            {f.lbl}
          </button>
        ))}
      </div>

      <ExperimentMissionConsole
        stepId={step.id}
        competencyId="ja_grammar_verb_conjugation_te_nai"
        missionPrompt="Pilih kata kerja 飲む (nomu · minum) lalu ubah ke bentuk sambung て-Form untuk membuktikan peleburan bunyi -mu → -nde!"
        currentTrialSnapshot={{ inputLabel: `${v.forms.dict.jp}→${formKey}`, outputLabel: cur.jp, xNum: verbIdx, yNum: activeColIdx }}
        evaluateMission={() => ({
          ok: verbIdx === 1 && formKey === 'te',
          currentSummary: `${v.forms.dict.jp} → ${cur.jp} (${cur.ro})`,
          expectedSummary: '飲む → 飲んで (nonde)',
          diagnosticMessage: verbIdx === 1 && formKey === 'te' ? 'Sempurna! Kata kerja berakhiran む・ぶ・ぬ (mu/bu/nu) melebur menjadi んで (飲んで nonde)!' : 'Pilih tab kata kerja 飲む (minum) lalu klik bentuk "Sambung (〜て)"!',
          successSpeech: 'Yoku dekimashita! Akhiran mu pada nomu berubah halus menjadi nonde pada bentuk te!',
          misconceptionId: 'ja_te_form_godan_mu_mutation',
        })}
        isSolved={solved}
        onSolvedChange={setSolvedLocal}
        onInteractionResult={onInteractionResult}
        locale={locale}
      />
    </div>
  );
};

/* ============================================================================
 * 6. JAPANESE: TOKYO PITCH ACCENT & KANJI RADICAL LEGO (`ja_kanji_pitch_lab`)
 * ============================================================================ */
export const JapaneseKanjiPitchStudioLab: React.FC<SandboxLabProps> = ({
  step,
  locale,
  isCompletedByStudent,
  onInteractionResult,
}) => {
  const pal = resolveStepPalette(step);
  const initSub = String(step.sandboxParams?.jaStudioMode || 'pitch') === 'kanji' ? 'kanji' : 'pitch';
  const [sub, setSub] = useState<'pitch' | 'kanji'>(initSub);
  const [pitchIdx, setPitchIdx] = useState<number>(0);
  const [radPair, setRadPair] = useState<'yasumu' | 'akarui' | 'konomu'>('yasumu');
  const [solvedLocal, setSolvedLocal] = useState(false);
  const solved = isCompletedByStudent || solvedLocal;

  const PITCH_WORDS = [
    {
      kanji: '箸 (はし + が)',
      meaning: 'Sumpit',
      pattern: '頭高 (Atamadaka · [1] H-L-L)',
      morae: ['は', 'し', 'が'],
      highs: [1, 0, 0],
      freqs: [310, 195, 185],
      desc: 'Mulai TINGGI di mora pertama "HA", lalu langsung jatuh RENDAH di "shi-ga"!',
    },
    {
      kanji: '橋 (はし + が)',
      meaning: 'Jembatan',
      pattern: '尾高 (Odaka · [2] L-H-L)',
      morae: ['は', 'し', 'が'],
      highs: [0, 1, 0],
      freqs: [195, 305, 190],
      desc: 'Rendah di "ha", naik di "SHI", lalu JATUH saat bertemu partikel "ga"!',
    },
    {
      kanji: '端 (はし + が)',
      meaning: 'Ujung / Tepi',
      pattern: '平板 (Heiban · [0] L-H-H)',
      morae: ['は', 'し', 'が'],
      highs: [0, 1, 1],
      freqs: [195, 295, 295],
      desc: 'Rendah di "ha", naik di "SHI", dan TETAP TINGGI mendatar menembus partikel "ga"!',
    },
  ];
  const pw = PITCH_WORDS[pitchIdx];

  const KANJI_LEGO = {
    yasumu: { left: '亻 (Orang)', right: '木 (Pohon)', out: '休', reading: 'やすむ (yasumu) · きゅう', meaning: 'Istirahat (Orang bersandar di bawah pohon!)' },
    akarui: { left: '日 (Matahari)', right: '月 (Bulan)', out: '明', reading: 'あかるい (akarui) · めい', meaning: 'Terang Benderang (Cahaya Matahari + Bulan bersatu!)' },
    konomu: { left: '女 (Ibu/Wanita)', right: '子 (Anak)', out: '好', reading: 'すき (suki) · このむ', meaning: 'Suka / Kasih Sayang (Ibu menggendong anak!)' },
  };
  const kl = KANJI_LEGO[radPair];

  return (
    <div data-testid="wb-experiment-ja-pitch-kanji-lab" className="rounded-2xl border-2 bg-white/95 p-3.5 sm:p-4 shadow-xs space-y-3" style={{ borderColor: `${pal.ink}40` }}>
      <div className="fz-handwriting-heading text-lg font-bold text-[#0F172A]">
        <MathText text={step.title || 'Studio Kontur Pitch Accent Tokyo & Perakitan Radikal Kanji'} active />
      </div>
      <div className="flex gap-1.5">
        <button type="button" onClick={() => setSub('pitch')} className={`flex-1 py-1.5 rounded-xl text-xs font-extrabold border cursor-pointer ${sub === 'pitch' ? 'bg-[#0F172A] text-white border-[#0F172A]' : 'bg-[#F8FAFC] border-[#CBD5E1]'}`}>Kontur Pitch Accent</button>
        <button type="button" onClick={() => setSub('kanji')} className={`flex-1 py-1.5 rounded-xl text-xs font-extrabold border cursor-pointer ${sub === 'kanji' ? 'bg-[#0F172A] text-white border-[#0F172A]' : 'bg-[#F8FAFC] border-[#CBD5E1]'}`}>Lego Radikal Kanji</button>
      </div>

      {sub === 'pitch' ? (
        <>
          <div className="grid grid-cols-3 gap-1.5">
            {PITCH_WORDS.map((w, i) => (
              <button key={w.kanji} type="button" onClick={() => { setPitchIdx(i); playPitchContour(w.freqs, 0.22); }} className={`py-1.5 rounded-xl text-xs font-extrabold border cursor-pointer ${pitchIdx === i ? 'bg-[#8C2233] text-white border-[#8C2233]' : 'bg-[#F8FAFC] border-[#CBD5E1]'}`}>
                {w.meaning}
              </button>
            ))}
          </div>
          <svg viewBox="0 0 360 138" className="w-full h-[132px] rounded-2xl border border-[#CBD5E1] bg-[#0F172A]">
            <line x1={40} y1={42} x2={320} y2={42} stroke="#334155" strokeDasharray="4 4" />
            <line x1={40} y1={92} x2={320} y2={92} stroke="#334155" strokeDasharray="4 4" />
            <text x={24} y={46} fontSize="9" fontWeight="800" fill="#FACC15">H</text>
            <text x={24} y={96} fontSize="9" fontWeight="800" fill="#38BDF8">L</text>

            <polyline
              points={pw.highs.map((h, i) => `${96 + i * 84},${h ? 42 : 92}`).join(' ')}
              fill="none"
              stroke="#FACC15"
              strokeWidth={3.5}
            />
            {pw.morae.map((m, i) => (
              <g key={`${m}-${i}`}>
                <circle cx={96 + i * 84} cy={pw.highs[i] ? 42 : 92} r={11} fill={i === 2 ? '#1E293B' : '#E11D48'} stroke="#FFFFFF" strokeWidth={2} />
                <text x={96 + i * 84} y={122} textAnchor="middle" fontSize="13" fontWeight="800" fill={i === 2 ? '#94A3B8' : '#FFFFFF'}>
                  {m}
                </text>
              </g>
            ))}
          </svg>
          <div className="flex items-center justify-between gap-2 rounded-xl bg-[#FFFDF9] border border-[#CBD5E1] px-3 py-2">
            <div className="text-xs">
              <div className="font-extrabold text-[#0F172A]">{pw.kanji} = {pw.meaning} · <span className="text-[#8C2233]">{pw.pattern}</span></div>
              <div className="text-[#475569]">{pw.desc}</div>
            </div>
            <button type="button" onClick={() => playPitchContour(pw.freqs, 0.24)} className="px-3 py-1.5 rounded-xl text-xs font-extrabold bg-[#0F172A] text-white shrink-0 cursor-pointer">
              Bunyi Nada
            </button>
          </div>
        </>
      ) : (
        <>
          <div className="grid grid-cols-3 gap-1.5">
            {([
              { id: 'yasumu', lbl: '亻 + 木 = 休' },
              { id: 'akarui', lbl: '日 + 月 = 明' },
              { id: 'konomu', lbl: '女 + 子 = 好' },
            ] as const).map((k) => (
              <button key={k.id} type="button" onClick={() => setRadPair(k.id)} className={`py-1.5 rounded-xl text-xs font-extrabold border cursor-pointer ${radPair === k.id ? 'bg-[#1D4ED8] text-white border-[#1D4ED8]' : 'bg-[#F8FAFC] border-[#CBD5E1]'}`}>
                {k.lbl}
              </button>
            ))}
          </div>
          <div className="rounded-2xl border border-[#CBD5E1] bg-[#FFFDF9] p-3.5 flex items-center justify-between gap-3">
            <div className="space-y-1 text-xs">
              <div className="font-bold text-[#475569]">Komponen Makna: <b>{kl.left}</b> + <b>{kl.right}</b></div>
              <div className="text-sm font-extrabold text-[#1D4ED8]">{kl.reading}</div>
              <div className="text-[#0F172A] font-semibold">{kl.meaning}</div>
            </div>
            <div onClick={() => speakLangSample(kl.out, 'ja-JP')} className="w-20 h-20 rounded-2xl border-2 border-[#8C2233] bg-white flex items-center justify-center text-4xl font-extrabold text-[#0F172A] shrink-0 cursor-pointer">
              {kl.out}
            </div>
          </div>
        </>
      )}

      <ExperimentMissionConsole
        stepId={step.id}
        competencyId="ja_phonology_pitch_kanji_radicals"
        missionPrompt={
          sub === 'pitch'
            ? 'Temukan pola Pitch Accent Odaka (L-H-L) di mana nada naik di "SHI" lalu JATUH saat disambung partikel "ga" (artinya: Jembatan)!'
            : 'Rakit Kanji yang menggabungkan radikal Matahari (日) + Bulan (月) menjadi makna "Terang"!'
        }
        currentTrialSnapshot={{ inputLabel: sub === 'pitch' ? pw.meaning : kl.out, outputLabel: sub === 'pitch' ? pw.pattern.split(' ')[0] : kl.meaning.split(' ')[0], xNum: pitchIdx, yNum: 1 }}
        evaluateMission={() => {
          const ok = sub === 'pitch' ? pitchIdx === 1 : radPair === 'akarui';
          return {
            ok,
            currentSummary: sub === 'pitch' ? `${pw.kanji} (${pw.pattern})` : `Kanji ${kl.out}`,
            expectedSummary: sub === 'pitch' ? '橋 (Jembatan · L-H-L Odaka)' : '明 (あかるい · Terang)',
            diagnosticMessage: ok
              ? sub === 'pitch'
                ? 'Akurat! 橋 (Jembatan) berpola L-H lalu turun pada partikel が, berbeda dari 箸 (Sumpit · H-L) dan 端 (Ujung · L-H-H)!'
                : 'Tepat! Mengingat Kanji lewat cerita komponen radikal (日 + 月 = 明) membuat hafalan 5× lebih awet!'
              : sub === 'pitch'
                ? 'Dengarkan dan amati titik jatuh nadanya pada partikel が untuk kata "Jembatan"!'
                : 'Pilih kombinasi radikal Matahari (日) + Bulan (月)!',
            successSpeech: 'Ketajaman pendengaran nada dan struktur Kanji Jepang kamu luar biasa!',
            misconceptionId: 'ja_pitch_homophone_hashi_confusion',
          };
        }}
        isSolved={solved}
        onSolvedChange={setSolvedLocal}
        onInteractionResult={onInteractionResult}
        locale={locale}
      />
    </div>
  );
};

/* ============================================================================
 * 7. MANDARIN: 5-LEVEL CHAO TONE OSCILLATOR & TONE SANDHI (`zh_tone_sandhi_lab`)
 * ============================================================================ */
export const MandarinToneSandhiOscillatorLab: React.FC<SandboxLabProps> = ({
  step,
  locale,
  isCompletedByStudent,
  onInteractionResult,
}) => {
  const pal = resolveStepPalette(step);
  const initSub = String(step.sandboxParams?.zhToneMode || 'tones') === 'sandhi' ? 'sandhi' : 'tones';
  const [sub, setSub] = useState<'tones' | 'sandhi'>(initSub);
  const [toneNum, setToneNum] = useState<1 | 2 | 3 | 4 | 5>(3);
  const [sandhiIdx, setSandhiIdx] = useState<number>(0);
  const [applySandhi, setApplySandhi] = useState<boolean>(false);
  const [solvedLocal, setSolvedLocal] = useState(false);
  const solved = isCompletedByStudent || solvedLocal;

  const TONES: Record<1 | 2 | 3 | 4 | 5, { py: string; hz: string; id: string; chao: string; path: string; freqs: number[] }> = {
    1: { py: 'mā', hz: '妈', id: 'Ibu (Datar Tinggi Stabil)', chao: '55', path: 'M 64 28 L 304 28', freqs: [330, 330, 330] },
    2: { py: 'má', hz: '麻', id: 'Rami / Kebas (Menanjak Tajam "Hah?!")', chao: '35', path: 'M 64 76 L 304 28', freqs: [235, 280, 335] },
    3: { py: 'mǎ', hz: '马', id: 'Kuda (Mengayun Turun Rendah → Naik)', chao: '214', path: 'M 64 96 Q 176 132 304 52', freqs: [215, 165, 265] },
    4: { py: 'mà', hz: '骂', id: 'Memarahi (Menukik Tegas dari Puncak!)', chao: '51', path: 'M 64 28 L 304 120', freqs: [345, 240, 165] },
    5: { py: 'ma', hz: '吗', id: 'Partikel Tanya (Netral Ringan & Pendek)', chao: '·0', path: 'M 150 76 L 210 76', freqs: [240, 235] },
  };

  const SANDHI_PAIRS = [
    { hz: '你好', rawPy: 'nǐ + hǎo (3 + 3)', realPy: 'ní hǎo (2 + 3!)', rule: 'Dua Nada 3 berurutan → suku pertama WAJIB naik jadi Nada 2!', freqsRaw: [210, 165, 210, 165], freqsSandhi: [230, 325, 210, 165, 260] },
    { hz: '不是', rawPy: 'bù + shì (4 + 4)', realPy: 'bú shì (2 + 4!)', rule: 'Kata 不 (bù) di depan Nada 4 otomatis melenting naik jadi Nada 2 (bú)!', freqsRaw: [330, 175, 330, 175], freqsSandhi: [230, 330, 340, 170] },
    { hz: '一个', rawPy: 'yī + gè (1 + 4)', realPy: 'yí gè (2 + 4!)', rule: 'Angka 一 (yī) di depan Nada 4 berubah jadi Nada 2 (yí); di depan Nada 1/2/3 jadi yì!', freqsRaw: [330, 330, 330, 175], freqsSandhi: [230, 330, 340, 170] },
  ];

  const curT = TONES[toneNum];
  const curS = SANDHI_PAIRS[sandhiIdx];

  return (
    <div data-testid="wb-experiment-zh-tone-lab" className="rounded-2xl border-2 bg-white/95 p-3.5 sm:p-4 shadow-xs space-y-3" style={{ borderColor: `${pal.ink}40` }}>
      <div className="fz-handwriting-heading text-lg font-bold text-[#0F172A]">
        <MathText text={step.title || 'Osilator Kontur 5 Tingkat Nada Pinyin & Perubahan Nada (Tone Sandhi)'} active />
      </div>
      <div className="flex gap-1.5">
        <button type="button" onClick={() => setSub('tones')} className={`flex-1 py-1.5 rounded-xl text-xs font-extrabold border cursor-pointer ${sub === 'tones' ? 'bg-[#BE123C] text-white border-[#BE123C]' : 'bg-[#F8FAFC] border-[#CBD5E1]'}`}>4 Nada + Netral (Chao 5–1)</button>
        <button type="button" onClick={() => setSub('sandhi')} className={`flex-1 py-1.5 rounded-xl text-xs font-extrabold border cursor-pointer ${sub === 'sandhi' ? 'bg-[#BE123C] text-white border-[#BE123C]' : 'bg-[#F8FAFC] border-[#CBD5E1]'}`}>Mutasi Tone Sandhi</button>
      </div>

      {sub === 'tones' ? (
        <>
          <div className="grid grid-cols-5 gap-1">
            {([1, 2, 3, 4, 5] as const).map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => {
                  setToneNum(n);
                  playPitchContour(TONES[n].freqs, 0.18);
                }}
                className={`py-1.5 rounded-xl text-xs font-extrabold border cursor-pointer ${toneNum === n ? 'bg-[#0F172A] text-white border-[#0F172A]' : 'bg-[#F8FAFC] border-[#CBD5E1]'}`}
              >
                {TONES[n].py} ({TONES[n].hz})
              </button>
            ))}
          </div>
          <svg viewBox="0 0 360 144" className="w-full h-[138px] rounded-2xl border border-[#CBD5E1] bg-[#0F172A]">
            {[5, 4, 3, 2, 1].map((lv, idx) => (
              <g key={lv}>
                <line x1={48} y1={28 + idx * 23} x2={326} y2={28 + idx * 23} stroke="#1E293B" strokeWidth={1.5} />
                <text x={28} y={32 + idx * 23} fontSize="9" fontWeight="800" fill="#94A3B8">Lv {lv}</text>
              </g>
            ))}
            <path d={curT.path} fill="none" stroke="#FACC15" strokeWidth={4.5} strokeLinecap="round" />
            <text x={188} y={136} textAnchor="middle" fontSize="10.5" fontWeight="800" fill="#FDE68A">
              {curT.hz} ({curT.py}) · Skala Chao [{curT.chao}] — {curT.id}
            </text>
          </svg>
        </>
      ) : (
        <>
          <div className="grid grid-cols-3 gap-1.5">
            {SANDHI_PAIRS.map((sp, i) => (
              <button key={sp.hz} type="button" onClick={() => { setSandhiIdx(i); setApplySandhi(false); }} className={`py-1.5 rounded-xl text-xs font-extrabold border cursor-pointer ${sandhiIdx === i ? 'bg-[#0F172A] text-white border-[#0F172A]' : 'bg-[#F8FAFC] border-[#CBD5E1]'}`}>
                {sp.hz}
              </button>
            ))}
          </div>
          <svg viewBox="0 0 360 132" className="w-full h-[126px] rounded-2xl border border-[#CBD5E1] bg-[#0F172A]">
            <path
              d={applySandhi ? 'M 42 84 L 154 28' : sandhiIdx === 0 ? 'M 42 78 Q 98 114 154 62' : 'M 42 28 L 154 104'}
              fill="none"
              stroke={applySandhi ? '#4ADE80' : '#FB7185'}
              strokeWidth={4}
              strokeLinecap="round"
            />
            <path
              d={sandhiIdx === 0 ? 'M 196 78 Q 252 114 316 54' : 'M 196 28 L 316 104'}
              fill="none"
              stroke="#38BDF8"
              strokeWidth={4}
              strokeLinecap="round"
            />
            <text x={180} y={122} textAnchor="middle" fontSize="10.5" fontWeight="800" fill="#FFFFFF">
              {applySandhi ? `✓ Alami: ${curS.realPy}` : `Mentah Kaku: ${curS.rawPy}`}
            </text>
          </svg>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => {
                const next = !applySandhi;
                setApplySandhi(next);
                playPitchContour(next ? curS.freqsSandhi : curS.freqsRaw, 0.16);
              }}
              className="flex-1 py-2 rounded-xl text-xs font-extrabold bg-[#BE123C] text-white cursor-pointer"
            >
              {applySandhi ? '↺ Lihat Nada Kamus Asli' : 'Aktifkan Hukum Tone Sandhi Alami!'}
            </button>
            <button type="button" onClick={() => speakLangSample(curS.hz, 'zh-CN')} className="px-3 py-2 rounded-xl text-xs font-extrabold border border-[#CBD5E1] bg-white cursor-pointer">
              Suara Native
            </button>
          </div>
          <div className="text-xs text-[#334155] font-semibold">{curS.rule}</div>
        </>
      )}

      <ExperimentMissionConsole
        stepId={step.id}
        competencyId="zh_phonology_tones_and_sandhi"
        missionPrompt="Buka tab 'Mutasi Tone Sandhi', pilih kata 你好 (nǐ hǎo), lalu aktifkan Hukum Tone Sandhi untuk membuktikan perubahan 3+3 → 2+3 (ní hǎo)!"
        currentTrialSnapshot={{ inputLabel: sub === 'sandhi' ? curS.hz : curT.py, outputLabel: sub === 'sandhi' && applySandhi ? curS.realPy : curT.chao, xNum: sandhiIdx, yNum: applySandhi ? 1 : 0 }}
        evaluateMission={() => ({
          ok: sub === 'sandhi' && sandhiIdx === 0 && applySandhi,
          currentSummary: sub === 'sandhi' ? `${curS.hz} (${applySandhi ? curS.realPy : curS.rawPy})` : `Tab 4 Nada (${curT.py})`,
          expectedSummary: 'Tab Tone Sandhi + 你好 + Sandhi Aktif (ní hǎo 2+3)',
          diagnosticMessage:
            sub === 'sandhi' && sandhiIdx === 0 && applySandhi
              ? 'Tepat! Saat dua Nada 3 bertemu (nǐ + hǎo), suku kata pertama berubah naik menjadi Nada 2 (ní hǎo) agar tenggorokan tidak tercekik dua kali!'
              : 'Pindah ke tab "Mutasi Tone Sandhi", pilih 你好, lalu klik tombol Aktifkan Hukum Tone Sandhi!',
          successSpeech: 'Hěn bàng! Hukum Tone Sandhi Mandarin tiga tambah tiga berubah menjadi dua tambah tiga terbukti secara akustik!',
          misconceptionId: 'zh_third_tone_sandhi_omission',
        })}
        isSolved={solved}
        onSolvedChange={setSolvedLocal}
        onInteractionResult={onInteractionResult}
        locale={locale}
      />
    </div>
  );
};

/* ============================================================================
 * 8. MANDARIN: MI ZI GE STROKE & RADICAL-PHONETIC FORGE (`zh_hanzi_radical_lab`)
 * ============================================================================ */
export const MandarinHanziRadicalMiziLab: React.FC<SandboxLabProps> = ({
  step,
  locale,
  isCompletedByStudent,
  onInteractionResult,
}) => {
  const pal = resolveStepPalette(step);
  const [corePhonetic, setCorePhonetic] = useState<'qing' | 'ma'>('qing');
  const [radKey, setRadKey] = useState<'water' | 'sun' | 'heart' | 'speech' | 'woman' | 'mouth'>('water');
  const [solvedLocal, setSolvedLocal] = useState(false);
  const solved = isCompletedByStudent || solvedLocal;

  const COMPOUNDS = useMemo(() => ({
    qing: {
      baseHz: '青 (qīng · hijau-biru)',
      options: {
        water: { rad: '氵 (Air)', hz: '清', py: 'qīng', meaning: 'Air jernih / bersih (清水)' },
        sun: { rad: '日 (Matahari)', hz: '晴', py: 'qíng', meaning: 'Cuaca cerah berawan bersih (晴天)' },
        heart: { rad: '忄 (Hati/Perasaan)', hz: '情', py: 'qíng', meaning: 'Perasaan / emosi / cinta (感情)' },
        speech: { rad: '讠 (Ucapan Sopan)', hz: '请', py: 'qǐng', meaning: 'Silakan / memohon dengan sopan (请问)' },
      },
    },
    ma: {
      baseHz: '马 (mǎ · kuda)',
      options: {
        woman: { rad: '女 (Wanita/Ibu)', hz: '妈', py: 'mā', meaning: 'Ibu / Mama (妈妈)' },
        mouth: { rad: '口 (Satu Mulut)', hz: '吗', py: 'ma', meaning: 'Partikel tanya di akhir kalimat (好吗？)' },
        speech: { rad: '口口 (Dua Mulut)', hz: '骂', py: 'mà', meaning: 'Memarahi / mencaci (dua mulut berseru!)' },
        water: { rad: '氵/ 码', hz: '码', py: 'mǎ', meaning: 'Nomor / kode angka (号码)' },
      },
    },
  }), []);

  const validRads = Object.keys(COMPOUNDS[corePhonetic].options) as Array<keyof typeof COMPOUNDS['qing']['options'] | keyof typeof COMPOUNDS['ma']['options']>;
  const safeRad = (COMPOUNDS[corePhonetic].options as Record<string, { rad: string; hz: string; py: string; meaning: string }>)[radKey]
    ? radKey
    : (validRads[0] as typeof radKey);
  const hit = (COMPOUNDS[corePhonetic].options as Record<string, { rad: string; hz: string; py: string; meaning: string }>)[safeRad];

  return (
    <div data-testid="wb-experiment-zh-hanzi-lab" className="rounded-2xl border-2 bg-white/95 p-3.5 sm:p-4 shadow-xs space-y-3" style={{ borderColor: `${pal.ink}40` }}>
      <div className="fz-handwriting-heading text-lg font-bold text-[#0F172A]">
        <MathText text={step.title || 'Studio Kaligrafi Mi Zi Ge (米字格) & Perakitan Radikal-Fonetik Hanzi'} active />
      </div>

      <div className="flex gap-1.5">
        <button type="button" onClick={() => { setCorePhonetic('qing'); setRadKey('water'); }} className={`flex-1 py-1.5 rounded-xl text-xs font-extrabold border cursor-pointer ${corePhonetic === 'qing' ? 'bg-[#BE123C] text-white border-[#BE123C]' : 'bg-[#F8FAFC] border-[#CBD5E1]'}`}>
          Keluarga Fonetik 青 (qīng)
        </button>
        <button type="button" onClick={() => { setCorePhonetic('ma'); setRadKey('woman'); }} className={`flex-1 py-1.5 rounded-xl text-xs font-extrabold border cursor-pointer ${corePhonetic === 'ma' ? 'bg-[#BE123C] text-white border-[#BE123C]' : 'bg-[#F8FAFC] border-[#CBD5E1]'}`}>
          Keluarga Fonetik 马 (mǎ)
        </button>
      </div>

      <div className="grid grid-cols-2 gap-2.5 items-center rounded-2xl border border-[#CBD5E1] bg-[#FFFDF9] p-3">
        {/* Authentic Mi Zi Ge SVG */}
        <div className="flex flex-col items-center">
          <svg viewBox="0 0 132 132" className="w-[124px] h-[124px] rounded-xl bg-white border-2 border-[#BE123C] cursor-pointer" onClick={() => speakLangSample(hit.hz, 'zh-CN')}>
            <line x1={0} y1={66} x2={132} y2={66} stroke="#FDA4AF" strokeDasharray="4 4" />
            <line x1={66} y1={0} x2={66} y2={132} stroke="#FDA4AF" strokeDasharray="4 4" />
            <line x1={0} y1={0} x2={132} y2={132} stroke="#FECDD3" strokeDasharray="4 4" />
            <line x1={132} y1={0} x2={0} y2={132} stroke="#FECDD3" strokeDasharray="4 4" />
            <text x={66} y={88} textAnchor="middle" fontSize="66" fontWeight="800" fill="#0F172A">{hit.hz}</text>
          </svg>
          <span className="text-[10.5px] font-bold text-[#BE123C] mt-1">Ketuk kotak 米字格 untuk suara</span>
        </div>

        <div className="space-y-2 text-xs">
          <div className="px-2.5 py-1 rounded-lg bg-[#FFF1F2] text-[#9F1239] font-extrabold">
            {hit.rad} + {COMPOUNDS[corePhonetic].baseHz.split(' ')[0]}
          </div>
          <div className="text-lg font-extrabold text-[#0F172A]">{hit.hz} · <span className="text-[#BE123C]">{hit.py}</span></div>
          <div className="text-[#334155] leading-snug font-semibold">{hit.meaning}</div>
          <div className="text-[11px] text-[#64748B]">80% karakter Hanzi terdiri dari Radikal Makna (kiri) + Inti Bunyi (kanan)!</div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-1.5">
        {Object.entries(COMPOUNDS[corePhonetic].options).map(([k, val]) => (
          <button
            key={k}
            type="button"
            onClick={() => {
              setRadKey(k as typeof radKey);
              speakLangSample(val.hz, 'zh-CN');
            }}
            className={`py-1.5 px-2 rounded-xl text-xs font-extrabold border cursor-pointer ${safeRad === k ? 'bg-[#0F172A] text-white border-[#0F172A]' : 'bg-[#F8FAFC] border-[#CBD5E1] text-[#334155]'}`}
          >
            + {val.rad} → {val.hz}
          </button>
        ))}
      </div>

      <ExperimentMissionConsole
        stepId={step.id}
        competencyId="zh_orthography_hanzi_radicals"
        missionPrompt="Rakit karakter Hanzi yang berarti 'Silakan / Memohon dengan sopan' (qǐng) dengan menggabungkan radikal Ucapan/Bahasa + inti bunyi 青!"
        currentTrialSnapshot={{ inputLabel: `${hit.rad}`, outputLabel: `${hit.hz} (${hit.py})`, xNum: 1, yNum: hit.hz === '请' ? 1 : 0 }}
        evaluateMission={() => ({
          ok: hit.hz === '请',
          currentSummary: `Karakter terakit: ${hit.hz} (${hit.py} · ${hit.meaning})`,
          expectedSummary: '讠(Ucapan) + 青 = 请 (qǐng · Silakan)',
          diagnosticMessage: hit.hz === '请' ? 'Sempurna! Radikal ucapan 讠 memberi makna bahasa/sopan santun dan 青 memberi bunyi qing → 请 (qǐng)!' : 'Pilih Keluarga Fonetik 青 (qīng) lalu pasangkan dengan radikal Ucapan Sopan (讠)!',
          successSpeech: 'Tepat sekali! Dengan memahami radikal makna dan komponen bunyi, kamu bisa menebak arti dan bacaan ratusan Hanzi baru!',
          misconceptionId: 'zh_radical_semantic_confusion',
        })}
        isSolved={solved}
        onSolvedChange={setSolvedLocal}
        onInteractionResult={onInteractionResult}
        locale={locale}
      />
    </div>
  );
};

/* ============================================================================
 * 9. MANDARIN: GOLDEN WORD-ORDER TRAIN & VISUAL CLASSIFIERS (`zh_syntax_classifier_lab`)
 * ============================================================================ */
export const MandarinSyntaxClassifierLab: React.FC<SandboxLabProps> = ({
  step,
  locale,
  isCompletedByStudent,
  onInteractionResult,
}) => {
  const pal = resolveStepPalette(step);
  const initSub = String(step.sandboxParams?.zhSyntaxMode || 'word_order') === 'classifier' ? 'classifier' : 'word_order';
  const [sub, setSub] = useState<'word_order' | 'classifier'>(initSub);
  const [orderPattern, setOrderPattern] = useState<'id_wrong' | 'time_place_ok'>('id_wrong');
  const [mwChoice, setMwChoice] = useState<'ge' | 'zhang' | 'tiao' | 'ben'>('ge');
  const [solvedLocal, setSolvedLocal] = useState(false);
  const solved = isCompletedByStudent || solvedLocal;

  const CLASSIFIERS = {
    ge: { mw: '个 (gè)', shape: 'Umum / Orang / Bulat', noun: '一个人 (1 orang)', fitFish: false },
    zhang: { mw: '张 (zhāng)', shape: 'Permukaan Datar & Lebar', noun: '一张桌子 / 一张票 (meja, kertas, tiket)', fitFish: false },
    tiao: { mw: '条 (tiáo)', shape: 'Panjang, Ramping & Berkelok!', noun: '一条鱼 / 一条河 / 一条路 (ikan, sungai, jalan, celana)', fitFish: true },
    ben: { mw: '本 (běn)', shape: 'Berjilid Tebal', noun: '一本书 / 一本词典 (buku, kamus, majalah)', fitFish: false },
  };
  const curMw = CLASSIFIERS[mwChoice];

  return (
    <div data-testid="wb-experiment-zh-syntax-lab" className="rounded-2xl border-2 bg-white/95 p-3.5 sm:p-4 shadow-xs space-y-3" style={{ borderColor: `${pal.ink}40` }}>
      <div className="fz-handwriting-heading text-lg font-bold text-[#0F172A]">
        <MathText text={step.title || 'Kereta Urutan Kata Emas Mandarin (S–Waktu–Tempat–V) & Kata Bilangan 量词'} active />
      </div>
      <div className="flex gap-1.5">
        <button type="button" onClick={() => setSub('word_order')} className={`flex-1 py-1.5 rounded-xl text-xs font-extrabold border cursor-pointer ${sub === 'word_order' ? 'bg-[#0F172A] text-white border-[#0F172A]' : 'bg-[#F8FAFC] border-[#CBD5E1]'}`}>Kereta S + Waktu + Tempat + V</button>
        <button type="button" onClick={() => setSub('classifier')} className={`flex-1 py-1.5 rounded-xl text-xs font-extrabold border cursor-pointer ${sub === 'classifier' ? 'bg-[#0F172A] text-white border-[#0F172A]' : 'bg-[#F8FAFC] border-[#CBD5E1]'}`}>Bentuk Visual 量词 (Measure Word)</button>
      </div>

      {sub === 'word_order' ? (
        <>
          <div className="rounded-2xl border-2 border-[#CBD5E1] bg-[#FFFDF9] p-3 space-y-2.5">
            <div className="text-xs font-bold text-[#64748B]">Target makna: &ldquo;Saya belajar Mandarin di perpustakaan kemarin.&rdquo;</div>
            <div className="grid grid-cols-4 gap-1.5">
              {(orderPattern === 'time_place_ok'
                ? [
                    { role: '1. SUBJEK', hz: '我', py: 'wǒ', bg: '#DBEAFE', col: '#1E3A8A' },
                    { role: '2. WAKTU', hz: '昨天', py: 'zuótiān', bg: '#FEF3C7', col: '#92400E' },
                    { role: '3. TEMPAT', hz: '在图书馆', py: 'zài túshūguǎn', bg: '#DCFCE7', col: '#14532D' },
                    { role: '4. AKSI', hz: '学中文', py: 'xué Zhōngwén', bg: '#FCE7F3', col: '#831843' },
                  ]
                : [
                    { role: '1. SUBJEK', hz: '我', py: 'wǒ', bg: '#DBEAFE', col: '#1E3A8A' },
                    { role: '2. AKSI', hz: '学中文', py: 'xué Zhōngwén', bg: '#FEE2E2', col: '#991B1B' },
                    { role: '✕ TEMPAT BELAKANG', hz: '在图书馆', py: 'salah posisi!', bg: '#FEE2E2', col: '#991B1B' },
                    { role: '✕ WAKTU BELAKANG', hz: '昨天', py: 'salah posisi!', bg: '#FEE2E2', col: '#991B1B' },
                  ]
              ).map((car) => (
                <div key={car.role} className="rounded-xl p-2 text-center border" style={{ backgroundColor: car.bg, color: car.col, borderColor: `${car.col}35` }}>
                  <div className="text-[8.5px] font-extrabold">{car.role}</div>
                  <div className="text-sm font-extrabold mt-0.5">{car.hz}</div>
                  <div className="text-[9.5px] font-semibold">{car.py}</div>
                </div>
              ))}
            </div>
            <div className="flex gap-1.5">
              <button type="button" onClick={() => setOrderPattern('id_wrong')} className={`flex-1 py-1.5 rounded-xl text-xs font-extrabold border cursor-pointer ${orderPattern === 'id_wrong' ? 'bg-[#DC2626] text-white border-[#DC2626]' : 'bg-[#F8FAFC] border-[#CBD5E1]'}`}>
                ✕ Urutan Indo/Inggris (Salah)
              </button>
              <button
                type="button"
                onClick={() => {
                  setOrderPattern('time_place_ok');
                  speakLangSample('我昨天在图书馆学中文', 'zh-CN');
                }}
                className={`flex-1 py-1.5 rounded-xl text-xs font-extrabold border cursor-pointer ${orderPattern === 'time_place_ok' ? 'bg-[#15803D] text-white border-[#15803D]' : 'bg-[#F8FAFC] border-[#CBD5E1]'}`}
              >
                ✓ Urutan Mandarin (S + Waktu + Tempat + V)
              </button>
            </div>
          </div>
        </>
      ) : (
        <>
          <div className="grid grid-cols-4 gap-1.5">
            {([
              { id: 'ge', lbl: '个 (gè)' },
              { id: 'zhang', lbl: '张 (Datar)' },
              { id: 'tiao', lbl: '条 (Panjang)' },
              { id: 'ben', lbl: '本 (Jilid)' },
            ] as const).map((m) => (
              <button key={m.id} type="button" onClick={() => setMwChoice(m.id)} className={`py-1.5 rounded-xl text-xs font-extrabold border cursor-pointer ${mwChoice === m.id ? 'bg-[#BE123C] text-white border-[#BE123C]' : 'bg-[#F8FAFC] border-[#CBD5E1]'}`}>
                {m.lbl}
              </button>
            ))}
          </div>
          <div className="rounded-2xl border border-[#CBD5E1] bg-[#0F172A] text-white p-3.5 space-y-1.5">
            <div className="text-xs font-bold text-[#FDE68A]">Geometri Benda: {curMw.shape}</div>
            <div className="text-base font-extrabold">{curMw.noun}</div>
            <div className="text-xs text-[#CBD5E1]">Uji Kecocokan untuk &ldquo;Seekor Ikan / Sungai Panjang&rdquo; (鱼 / 河): {curMw.fitFish ? '✓ COCOK! Bentuk memanjang lentur memakai 条 (tiáo)!' : '✕ Kurang tepat untuk benda panjang berkelok.'}</div>
          </div>
        </>
      )}

      <ExperimentMissionConsole
        stepId={step.id}
        competencyId="zh_grammar_svo_time_place_classifiers"
        missionPrompt={
          sub === 'word_order'
            ? 'Susun gerbong kalimat Mandarin yang benar di mana Waktu (昨天) dan Tempat (在图书馆) berada SEBELUM kata kerja aksi!'
            : 'Pilih Kata Bantu Bilangan (量词) yang sesuai dengan geometri benda memanjang & lentur seperti Ikan (鱼) atau Sungai (河)!'
        }
        currentTrialSnapshot={{ inputLabel: sub, outputLabel: sub === 'word_order' ? orderPattern : curMw.mw, xNum: 1, yNum: (sub === 'word_order' && orderPattern === 'time_place_ok') || (sub === 'classifier' && mwChoice === 'tiao') ? 1 : 0 }}
        evaluateMission={() => {
          const ok = sub === 'word_order' ? orderPattern === 'time_place_ok' : mwChoice === 'tiao';
          return {
            ok,
            currentSummary: sub === 'word_order' ? (orderPattern === 'time_place_ok' ? '我 + 昨天 + 在图书馆 + 学中文' : 'Urutan terbalik (Waktu/Tempat di belakang)') : `Kata bilangan: ${curMw.mw}`,
            expectedSummary: sub === 'word_order' ? 'Subjek + Waktu + Tempat + Aksi' : '一条鱼 (yī tiáo yú)',
            diagnosticMessage: ok
              ? sub === 'word_order'
                ? 'Sempurna! Dalam bahasa Mandarin, Keterangan Waktu dan Tempat WAJIB diletakkan di depan kata kerja utama!'
                : 'Tepat! 条 (tiáo) digunakan untuk semua objek panjang & berlekuk: ikan (鱼), sungai (河), jalan (路), hingga celana (裤子)!'
              : sub === 'word_order'
                ? 'Jangan menaruh "di perpustakaan kemarin" di ujung belakang seperti bahasa Indonesia! Aktifkan susunan S + Waktu + Tempat + V!'
                : 'Amati bentuk fisik ikan dan sungai: keduanya memanjang dan berlekuk. Pilih 量词 khusus bentuk memanjang!',
            successSpeech: 'Tepat sekali! Struktur kalimat dan penggolong benda visual Mandarin berhasil kamu kuasai!',
            misconceptionId: sub === 'word_order' ? 'ERR_SVO_TIME_PLACE_POSITION' : 'zh_classifier_ge_overgeneralization',
          };
        }}
        isSolved={solved}
        onSolvedChange={setSolvedLocal}
        onInteractionResult={onInteractionResult}
        locale={locale}
      />
    </div>
  );
};
