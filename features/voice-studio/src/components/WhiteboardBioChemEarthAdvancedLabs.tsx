import React, { useEffect, useMemo, useState } from 'react';
import { MathText } from './MathText';
import { resolveStepPalette } from './RoughScratchEngine';
import { ExperimentMissionConsole } from './ExperimentMissionConsole';
import type { SandboxLabProps } from './WhiteboardExperimentSandbox';

/* ============================================================================
 * 1. PHYSICS: GLB & GLBB SYNCHRONIZED CAR + s-t & v-t GRAPHS (`glbb_kinematics_graph`)
 * ============================================================================ */
export const GlbbKinematicsGraphLab: React.FC<SandboxLabProps> = ({
  step,
  locale,
  isCompletedByStudent,
  onInteractionResult,
  onSkipContinue,
}) => {
  const pal = resolveStepPalette(step);
  const [v0, setV0] = useState<number>(Number(step.sandboxParams?.v0 ?? 4));
  const [acc, setAcc] = useState<number>(Number(step.sandboxParams?.acc ?? 1));
  const [timeT, setTimeT] = useState<number>(4);
  const [playing, setPlaying] = useState<boolean>(false);
  const [animFrac, setAnimFrac] = useState<number>(1);
  const [solvedLocal, setSolvedLocal] = useState(false);
  const solved = isCompletedByStudent || solvedLocal;

  const targetDist = Number(step.sandboxParams?.targetDist ?? 32);

  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    const tStart = performance.now();
    const run = (now: number) => {
      const f = Math.min(1, (now - tStart) / 1600);
      setAnimFrac(f);
      if (f < 1) raf = requestAnimationFrame(run);
      else setPlaying(false);
    };
    raf = requestAnimationFrame(run);
    return () => cancelAnimationFrame(raf);
  }, [playing]);

  const curT = animFrac * timeT;
  const distTotal = v0 * timeT + 0.5 * acc * timeT * timeT;
  const distCur = Math.max(0, v0 * curT + 0.5 * acc * curT * curT);
  const vtEnd = v0 + acc * timeT;

  // Build s-t curve & v-t line points
  const stPts: string[] = [];
  const vtPts: string[] = [];
  for (let i = 0; i <= 20; i++) {
    const ti = (i / 20) * curT;
    const si = Math.max(0, v0 * ti + 0.5 * acc * ti * ti);
    const vi = Math.max(0, v0 + acc * ti);
    stPts.push(`${(28 + (ti / 6) * 132).toFixed(1)},${(154 - Math.min(82, si * 1.15)).toFixed(1)}`);
    vtPts.push(`${(200 + (ti / 6) * 136).toFixed(1)},${(154 - Math.min(82, vi * 3.4)).toFixed(1)}`);
  }

  return (
    <div data-testid="wb-experiment-glbb-lab" className="rounded-2xl border-2 bg-white/95 p-3.5 sm:p-4 shadow-xs space-y-3" style={{ borderColor: `${pal.ink}40` }}>
      <div className="flex items-center justify-between gap-2">
        <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider text-white" style={{ backgroundColor: pal.ink }}>
          LAB GRAFIK GLB & GLBB (s–t DAN v–t SINKRON)
        </span>
        {onSkipContinue && !solved && (
          <button type="button" onClick={onSkipContinue} className="px-2.5 py-1 rounded-xl text-[11px] font-bold border border-[#CBD5E1] text-[#475569] cursor-pointer">Lanjut ›</button>
        )}
      </div>
      <div className="fz-handwriting-heading text-lg font-bold text-[#0F172A]">
        <MathText text={step.title || 'Mobil & Grafik Sinkron GLB / GLBB (Luas v–t = Jarak!)'} active />
      </div>

      <svg viewBox="0 0 360 176" className="w-full h-[170px] rounded-2xl border border-[#CBD5E1] bg-[#FFFDF9]">
        {/* Road Track Top */}
        <line x1={18} y1={46} x2={342} y2={46} stroke="#334155" strokeWidth={3} />
        <g transform={`translate(${20 + Math.min(280, distCur * 3.8)}, 24)`}>
          <rect x={0} y={4} width={38} height={16} rx={5} fill="#2563EB" />
          <circle cx={9} cy={22} r={4} fill="#0F172A" />
          <circle cx={29} cy={22} r={4} fill="#0F172A" />
        </g>
        <text x={20} y={16} fontSize="9.5" fontWeight="800" fill="#0F172A">
          t = {curT.toFixed(1)} s · s = {distCur.toFixed(1)} m · vₜ = {(v0 + acc * curT).toFixed(1)} m/s ({acc === 0 ? 'GLB' : acc > 0 ? 'GLBB Dipercepat' : 'GLBB Diperlambat'})
        </text>

        {/* Left Plot: Parabolic s-t */}
        <line x1={28} y1={68} x2={28} y2={154} stroke="#64748B" />
        <line x1={28} y1={154} x2={166} y2={154} stroke="#64748B" />
        {stPts.length > 1 && <polyline points={stPts.join(' ')} fill="none" stroke="#7C3AED" strokeWidth={2.5} />}
        <text x={95} y={168} textAnchor="middle" fontSize="9" fontWeight="800" fill="#5B21B6">Grafik Jarak s–t</text>

        {/* Right Plot: Linear v-t (shaded area = s!) */}
        <line x1={200} y1={68} x2={200} y2={154} stroke="#64748B" />
        <line x1={200} y1={154} x2={342} y2={154} stroke="#64748B" />
        {vtPts.length > 1 && (
          <>
            <polygon points={`200,154 ${vtPts.join(' ')} ${(200 + (curT / 6) * 136).toFixed(1)},154`} fill="#BAE6FD" fillOpacity={0.55} />
            <polyline points={vtPts.join(' ')} fill="none" stroke="#0284C7" strokeWidth={2.5} />
          </>
        )}
        <text x={270} y={168} textAnchor="middle" fontSize="9" fontWeight="800" fill="#0369A1">Grafik v–t (Luas = {distTotal.toFixed(0)} m)</text>
      </svg>

      <div className="grid grid-cols-3 gap-1.5">
        <div className="rounded-xl bg-[#F8FAFC] border px-2.5 py-1.5">
          <div className="flex justify-between text-[11px] font-bold"><span>v₀:</span><span>{v0} m/s</span></div>
          <input type="range" min={0} max={10} step={2} value={v0} onChange={(e) => setV0(Number(e.target.value))} className="w-full accent-[#2563EB] cursor-pointer" />
        </div>
        <div className="rounded-xl bg-[#F8FAFC] border px-2.5 py-1.5">
          <div className="flex justify-between text-[11px] font-bold"><span>a:</span><span>{acc} m/s²</span></div>
          <input type="range" min={-2} max={4} step={1} value={acc} onChange={(e) => setAcc(Number(e.target.value))} className="w-full accent-[#16A34A] cursor-pointer" />
        </div>
        <div className="flex items-center">
          <button type="button" onClick={() => { setAnimFrac(0); setPlaying(true); }} className="w-full py-2 rounded-xl text-xs font-extrabold bg-[#0F172A] text-white cursor-pointer">▶ Jalankan</button>
        </div>
      </div>

      <ExperimentMissionConsole
        stepId={step.id}
        competencyId="stem_phys_kinematics_glbb"
        missionPrompt={`Atur kecepatan awal v₀ dan percepatan a (selama t = 4 s) sehingga luas trapesium di bawah grafik v–t tepat menghasilkan jarak s = ${targetDist} m!`}
        currentTrialSnapshot={{ inputLabel: `v₀=${v0}, a=${acc}`, outputLabel: `s=${distTotal}m`, xNum: acc, yNum: distTotal }}
        evaluateMission={() => {
          const ok = Math.abs(distTotal - targetDist) < 0.5;
          return {
            ok,
            currentSummary: `s = ${v0}(4) + ½(${acc})(16) = ${distTotal} m (vt=${vtEnd} m/s)`,
            expectedSummary: `s = ${targetDist} m`,
            diagnosticMessage: ok
              ? `Tepat! Luas di bawah grafik v–t adalah s = v₀·t + ½·a·t² = ${distTotal} meter!`
              : `Jarak saat ini baru ${distTotal} m (target ${targetDist} m). Ingat s = v₀·4 + 8·a (misal v₀=4 dan a=2 menghasilkan 16+16=32 m)!`,
            successSpeech: `Presisi! Pada gerak lurus berubah beraturan, jarak tempuh selalu sama dengan luas trapesium di bawah grafik kecepatan terhadap waktu!`,
            misconceptionId: 'glbb_vt_area_vs_slope',
          };
        }}
        isSolved={solved}
        onSolvedChange={setSolvedLocal}
        onInteractionResult={onInteractionResult}
        locale={locale}
        xAxisLabel="Percepatan a"
        yAxisLabel="Jarak s"
      />
    </div>
  );
};

/* ============================================================================
 * 2. PHYSICS: HOOKE SPRING & SIMPLE PENDULUM (`spring_pendulum_lab`)
 * ============================================================================ */
export const SpringPendulumOscillatorLab: React.FC<SandboxLabProps> = ({
  step,
  locale,
  isCompletedByStudent,
  onInteractionResult,
}) => {
  const pal = resolveStepPalette(step);
  const [mode, setMode] = useState<'spring' | 'pendulum'>(
    String(step.sandboxParams?.oscMode || 'spring') === 'pendulum' ? 'pendulum' : 'spring'
  );
  const [massKg, setMassKg] = useState<number>(2);
  const [kConst, setKConst] = useState<number>(100); // N/m
  const [lenM, setLenM] = useState<number>(1.0);
  const [solvedLocal, setSolvedLocal] = useState(false);
  const solved = isCompletedByStudent || solvedLocal;

  const forceW = massKg * 10;
  const deltaXCm = Number(((forceW / kConst) * 100).toFixed(1)); // in cm
  const periodT = Number((2 * Math.PI * Math.sqrt(lenM / 10)).toFixed(2));

  // Build coil spring zigzag path
  const springBottomY = 42 + Math.min(82, deltaXCm * 1.4);
  const coils: string[] = ['180,18'];
  for (let i = 1; i <= 8; i++) {
    const cy = 18 + ((springBottomY - 18) * i) / 9;
    coils.push(`${i % 2 === 0 ? 166 : 194},${cy.toFixed(1)}`);
  }
  coils.push(`180,${springBottomY.toFixed(1)}`);

  return (
    <div data-testid="wb-experiment-spring-lab" className="rounded-2xl border-2 bg-white/95 p-3.5 sm:p-4 shadow-xs space-y-3" style={{ borderColor: `${pal.ink}40` }}>
      <div className="fz-handwriting-heading text-lg font-bold text-[#0F172A]">
        <MathText text={step.title || 'Lab Elastisitas Pegas Hukum Hooke (F = k·Δx) & Bandul'} active />
      </div>
      <div className="flex gap-1.5">
        <button type="button" onClick={() => setMode('spring')} className={`flex-1 py-1 rounded-xl text-xs font-extrabold border cursor-pointer ${mode === 'spring' ? 'bg-[#0F172A] text-white border-[#0F172A]' : 'bg-[#F8FAFC] border-[#CBD5E1]'}`}>Pegas Hooke (F = k·Δx)</button>
        <button type="button" onClick={() => setMode('pendulum')} className={`flex-1 py-1 rounded-xl text-xs font-extrabold border cursor-pointer ${mode === 'pendulum' ? 'bg-[#0F172A] text-white border-[#0F172A]' : 'bg-[#F8FAFC] border-[#CBD5E1]'}`}>Bandul (T = 2π√(L/g))</button>
      </div>
      <svg viewBox="0 0 360 162" className="w-full h-[156px] rounded-2xl border border-[#CBD5E1] bg-[#F8FAFC]">
        <line x1={120} y1={18} x2={240} y2={18} stroke="#334155" strokeWidth={4} />
        {mode === 'spring' ? (
          <>
            <polyline points={coils.join(' ')} fill="none" stroke="#0284C7" strokeWidth={2.6} strokeLinejoin="round" />
            <rect x={158} y={springBottomY} width={44} height={28} rx={6} fill="#F59E0B" stroke="#B45309" strokeWidth={2} />
            <text x={180} y={springBottomY + 18} textAnchor="middle" fontSize="10" fontWeight="800" fill="#FFFFFF">{forceW} N</text>
            <text x={265} y={84} fontSize="10.5" fontWeight="800" fill="#0F172A">Δx = {deltaXCm} cm</text>
          </>
        ) : (
          <>
            <line x1={180} y1={18} x2={218} y2={18 + lenM * 48} stroke="#475569" strokeWidth={2} />
            <circle cx={218} cy={18 + lenM * 48} r={12} fill="#7C3AED" stroke="#FFFFFF" strokeWidth={2} />
            <text x={180} y={148} textAnchor="middle" fontSize="10.5" fontWeight="800" fill="#4C1D95">
              Periode T = {periodT} s (massa TIDAK memengaruhi T!)
            </text>
          </>
        )}
      </svg>
      {mode === 'spring' ? (
        <div className="grid grid-cols-2 gap-2">
          <div className="rounded-xl bg-[#F8FAFC] border px-3 py-1.5">
            <div className="flex justify-between text-xs font-bold"><span>Massa (m):</span><span>{massKg} kg ({forceW} N)</span></div>
            <input type="range" min={1} max={6} value={massKg} onChange={(e) => setMassKg(Number(e.target.value))} className="w-full accent-[#D97706] cursor-pointer" />
          </div>
          <div className="rounded-xl bg-[#F8FAFC] border px-3 py-1.5">
            <div className="flex justify-between text-xs font-bold"><span>Konstanta k:</span><span>{kConst} N/m</span></div>
            <input type="range" min={50} max={250} step={50} value={kConst} onChange={(e) => setKConst(Number(e.target.value))} className="w-full accent-[#0284C7] cursor-pointer" />
          </div>
        </div>
      ) : (
        <div className="rounded-xl bg-[#F8FAFC] border px-3 py-1.5">
          <div className="flex justify-between text-xs font-bold"><span>Panjang Tali Bandul (L):</span><span>{lenM.toFixed(1)} m</span></div>
          <input type="range" min={0.4} max={2.4} step={0.2} value={lenM} onChange={(e) => setLenM(Number(e.target.value))} className="w-full accent-[#7C3AED] cursor-pointer" />
        </div>
      )}
      <ExperimentMissionConsole
        stepId={step.id}
        competencyId="stem_phys_hooke_oscillation"
        missionPrompt="Pada mode Pegas Hooke, atur beban (N) dan konstanta pegas (k) sehingga pertambahan panjang pegas tepat Δx = 20 cm (0,2 m)!"
        currentTrialSnapshot={{ inputLabel: `F=${forceW}N, k=${kConst}`, outputLabel: `Δx=${deltaXCm}cm`, xNum: forceW, yNum: deltaXCm }}
        evaluateMission={() => {
          const ok = mode === 'spring' && Math.abs(deltaXCm - 20) < 0.5;
          return {
            ok,
            currentSummary: `Δx = ${forceW}/${kConst} = ${(forceW / kConst).toFixed(2)} m (${deltaXCm} cm)`,
            expectedSummary: 'Δx = 20 cm (0,20 m)',
            diagnosticMessage: ok
              ? `Tepat! Sesuai Hukum Hooke Δx = F/k = ${forceW}/${kConst} = 0,20 m = 20 cm!`
              : `Pertambahan panjang saat ini ${deltaXCm} cm (target 20 cm = 0,2 m). Contoh: F = 40 N dengan k = 200 N/m!`,
            successSpeech: 'Tepat sekali! Pertambahan panjang pegas sebanding dengan gaya tarik dan berbanding terbalik dengan konstanta kekakuan pegas!',
            misconceptionId: 'hooke_cm_vs_meter_unit',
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
 * 3. PHYSICS: PASCAL HYDRAULIC LIFT (`pascal_hydraulic_lab`)
 * ============================================================================ */
export const PascalHydraulicLab: React.FC<SandboxLabProps> = ({
  step,
  locale,
  isCompletedByStudent,
  onInteractionResult,
}) => {
  const pal = resolveStepPalette(step);
  const [f1, setF1] = useState<number>(50);
  const [a2Ratio, setA2Ratio] = useState<number>(10); // A2 / A1
  const [solvedLocal, setSolvedLocal] = useState(false);
  const solved = isCompletedByStudent || solvedLocal;

  const liftForceF2 = f1 * a2Ratio;
  const targetCarWeight = 1200;
  const lifted = liftForceF2 >= targetCarWeight;

  return (
    <div data-testid="wb-experiment-pascal-lab" className="rounded-2xl border-2 bg-white/95 p-3.5 sm:p-4 shadow-xs space-y-3" style={{ borderColor: `${pal.ink}40` }}>
      <div className="fz-handwriting-heading text-lg font-bold text-[#0F172A]">
        <MathText text={step.title || 'Dongkrak Hidrolik Hukum Pascal (F₁/A₁ = F₂/A₂)'} active />
      </div>
      <svg viewBox="0 0 360 156" className="w-full h-[150px] rounded-2xl border border-[#CBD5E1] bg-[#F8FAFC]">
        {/* Connected U-Tube Fluid */}
        <path d="M 56 64 L 56 132 L 296 132 L 296 64 L 222 64 L 222 108 L 88 108 L 88 64 Z" fill="#38BDF8" stroke="#0369A1" strokeWidth={2.2} />
        {/* Left Small Piston A1 */}
        <rect x={58} y={54} width={28} height={12} fill="#475569" />
        <text x={72} y={44} textAnchor="middle" fontSize="9.5" fontWeight="800" fill="#1D4ED8">F₁={f1}N (A₁=1)</text>
        {/* Right Wide Piston A2 + Car */}
        <g transform={`translate(0, ${lifted ? -14 : 0})`} style={{ transition: 'transform 260ms ease-out' }}>
          <rect x={224} y={54} width={70} height={12} fill="#475569" />
          <rect x={232} y={32} width={54} height={22} rx={6} fill={lifted ? '#16A34A' : '#DC2626'} />
          <text x={259} y={47} textAnchor="middle" fontSize="9.5" fontWeight="800" fill="#FFFFFF">Mobil 1200N</text>
        </g>
        <text x={180} y={148} textAnchor="middle" fontSize="10.5" fontWeight="800" fill="#0F172A">
          Gaya Angkat F₂ = F₁ × (A₂/A₁) = {f1} × {a2Ratio} = {liftForceF2} N
        </text>
      </svg>
      <div className="grid grid-cols-2 gap-2">
        <div className="rounded-xl bg-[#F8FAFC] border px-3 py-1.5">
          <div className="flex justify-between text-xs font-bold"><span>Gaya Tekan F₁:</span><span>{f1} N</span></div>
          <input type="range" min={20} max={120} step={20} value={f1} onChange={(e) => setF1(Number(e.target.value))} className="w-full accent-[#0284C7] cursor-pointer" />
        </div>
        <div className="rounded-xl bg-[#F8FAFC] border px-3 py-1.5">
          <div className="flex justify-between text-xs font-bold"><span>Rasio Luas A₂/A₁:</span><span>{a2Ratio}×</span></div>
          <input type="range" min={5} max={25} step={5} value={a2Ratio} onChange={(e) => setA2Ratio(Number(e.target.value))} className="w-full accent-[#16A34A] cursor-pointer" />
        </div>
      </div>
      <ExperimentMissionConsole
        stepId={step.id}
        competencyId="stem_phys_pascal_hydraulic"
        missionPrompt="Atur F₁ (maks 80 N!) dan rasio penampang A₂/A₁ sehingga gaya angkat F₂ tepat sama dengan 1.200 N untuk mengangkat mobil secara efisien!"
        currentTrialSnapshot={{ inputLabel: `F₁=${f1}, Rasio=${a2Ratio}×`, outputLabel: `F₂=${liftForceF2}N`, xNum: a2Ratio, yNum: liftForceF2 }}
        evaluateMission={() => {
          const ok = f1 <= 80 && liftForceF2 === 1200;
          return {
            ok,
            currentSummary: `F₁=${f1}N, A₂/A₁=${a2Ratio} → F₂=${liftForceF2}N`,
            expectedSummary: 'F₁ ≤ 80N dan F₂ = 1200N (misal 60N × 20 atau 80N × 15)',
            diagnosticMessage: ok
              ? `Efisien & Tepat! Tekanan P = F₁/A₁ diteruskan sama besar ke segala arah sehingga F₁ = ${f1} N mampu mengangkat beban 1.200 N!`
              : ` Saat ini F₂ = ${liftForceF2} N dengan F₁ = ${f1} N. Pastikan F₁ ≤ 80 N dan hasil kali F₁ × (A₂/A₁) tepat 1.200 N!`,
            successSpeech: 'Hukum Pascal terbukti! Gaya kecil pada pengisap sempit dilipatgandakan sebanding rasio luas penampang pengisap besar!',
            misconceptionId: 'pascal_area_vs_diameter_ratio',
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
 * 4. PHYSICS: MAGNETISM & FARADAY ELECTROMAGNETIC INDUCTION (`magnet_faraday_lab`)
 * ============================================================================ */
export const MagnetFaradayInductionLab: React.FC<SandboxLabProps> = ({
  step,
  locale,
  isCompletedByStudent,
  onInteractionResult,
}) => {
  const pal = resolveStepPalette(step);
  const [magX, setMagX] = useState<number>(48);
  const [turnsN, setTurnsN] = useState<number>(4);
  const [emfVolt, setEmfVolt] = useState<number>(0);
  const [peakEmf, setPeakEmf] = useState<number>(0);
  const [solvedLocal, setSolvedLocal] = useState(false);
  const solved = isCompletedByStudent || solvedLocal;

  const handleSlideMagnet = (nextX: number) => {
    const delta = nextX - magX;
    setMagX(nextX);
    const induced = Number(((delta * turnsN) * 0.14).toFixed(1));
    setEmfVolt(induced);
    setPeakEmf((p) => Math.max(p, Math.abs(induced)));
    window.setTimeout(() => setEmfVolt(0), 420);
  };

  return (
    <div data-testid="wb-experiment-faraday-lab" className="rounded-2xl border-2 bg-white/95 p-3.5 sm:p-4 shadow-xs space-y-3" style={{ borderColor: `${pal.ink}40` }}>
      <div className="fz-handwriting-heading text-lg font-bold text-[#0F172A]">
        <MathText text={step.title || 'Lab Induksi Elektromagnetik Faraday (Gerak Magnet → Listrik!)'} active />
      </div>
      <svg viewBox="0 0 360 156" className="w-full h-[150px] rounded-2xl border border-[#CBD5E1] bg-[#0F172A]">
        {/* Copper Coil Loops */}
        {Array.from({ length: turnsN }).map((_, i) => (
          <ellipse key={i} cx={196 + i * 14} cy={82} rx={9} ry={34} fill="none" stroke="#F59E0B" strokeWidth={3} />
        ))}
        {/* Bar Magnet N-S */}
        <g transform={`translate(${magX}, 68)`}>
          <rect x={0} y={0} width={38} height={28} fill="#2563EB" />
          <rect x={38} y={0} width={38} height={28} fill="#DC2626" />
          <text x={19} y={18} textAnchor="middle" fontSize="11" fontWeight="800" fill="#FFFFFF">S</text>
          <text x={57} y={18} textAnchor="middle" fontSize="11" fontWeight="800" fill="#FFFFFF">U (N)</text>
        </g>
        {/* Galvanometer & Bulb */}
        <circle cx={316} cy={52} r={18} fill={Math.abs(emfVolt) > 0.5 ? '#FEF08A' : '#1E293B'} stroke="#FBBF24" strokeWidth={2} />
        <text x={316} y={56} textAnchor="middle" fontSize="9.5" fontWeight="800" fill={Math.abs(emfVolt) > 0.5 ? '#78350F' : '#94A3B8'}>
          {emfVolt.toFixed(1)}V
        </text>
        <text x={180} y={142} textAnchor="middle" fontSize="9.8" fontWeight="800" fill="#F8FAFC">
          {Math.abs(emfVolt) > 0.2
            ? `Fluks Berubah! GGL Induksi = ${emfVolt} V`
            : `Magnet Diam → ΔΦ/Δt = 0 → Arus Induksi = 0 V (Rekor Puncak: ${peakEmf.toFixed(1)} V)`}
        </text>
      </svg>
      <div className="grid grid-cols-2 gap-2">
        <div className="rounded-xl bg-[#F8FAFC] border px-3 py-1.5">
          <div className="flex items-center justify-between gap-1 text-xs font-bold"><span>Posisi Magnet:</span><span className="shrink-0 text-[#DC2626]">x={magX}</span></div>
          <input type="range" min={20} max={180} step={15} value={magX} onChange={(e) => handleSlideMagnet(Number(e.target.value))} className="w-full accent-[#DC2626] cursor-pointer" />
        </div>
        <div className="rounded-xl bg-[#F8FAFC] border px-3 py-1.5">
          <div className="flex items-center justify-between gap-1 text-xs font-bold"><span>Lilitan (N):</span><span className="shrink-0 text-[#B45309]">{turnsN} lilitan</span></div>
          <input type="range" min={2} max={8} step={2} value={turnsN} onChange={(e) => setTurnsN(Number(e.target.value))} className="w-full accent-[#D97706] cursor-pointer" />
        </div>
      </div>
      <ExperimentMissionConsole
        stepId={step.id}
        competencyId="stem_phys_faraday_induction"
        missionPrompt="Naikkan jumlah lilitan kumparan ke 8 lilitan lalu gerakkan magnet keluar-masuk dengan cepat hingga GGL Induksi puncak mencapai ≥ 12 Volt!"
        currentTrialSnapshot={{ inputLabel: `N=${turnsN}`, outputLabel: `Peak=${peakEmf.toFixed(1)}V`, xNum: turnsN, yNum: peakEmf }}
        evaluateMission={() => {
          const ok = peakEmf >= 12;
          return {
            ok,
            currentSummary: `Lilitan N=${turnsN}, GGL Puncak=${peakEmf.toFixed(1)} V`,
            expectedSummary: 'GGL Puncak ≥ 12 V',
            diagnosticMessage: ok
              ? `Terbukti! Makin banyak lilitan N dan makin cepat perubahan fluks magnetik (ΔΦ/Δt), GGL induksi makin besar (${peakEmf.toFixed(1)} V)!`
              : `Rekor GGL puncak baru ${peakEmf.toFixed(1)} V (target ≥ 12 V). Perbesar jumlah lilitan N ke 8 lalu geser tuas magnet dengan lompatan lebar!`,
            successSpeech: 'Hukum Induksi Faraday terbukti: arus listrik hanya muncul saat medan magnet bergerak berubah terhadap kumparan!',
            misconceptionId: 'static_magnet_induces_current',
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
 * 5. CHEMISTRY: IONIC VS COVALENT BONDING (`chem_bonding_lab`)
 * ============================================================================ */
export const ChemBondingLab: React.FC<SandboxLabProps> = ({
  step,
  locale,
  isCompletedByStudent,
  onInteractionResult,
}) => {
  const pal = resolveStepPalette(step);
  const [bondMode, setBondMode] = useState<'ionic' | 'covalent'>(
    String(step.sandboxParams?.bondMode || 'ionic') === 'covalent' ? 'covalent' : 'ionic'
  );
  const [transferred, setTransferred] = useState<boolean>(false);
  const [sharedDist, setSharedDist] = useState<number>(90); // 90 apart -> 42 overlapped
  const [solvedLocal, setSolvedLocal] = useState(false);
  const solved = isCompletedByStudent || solvedLocal;

  return (
    <div data-testid="wb-experiment-bonding-lab" className="rounded-2xl border-2 bg-white/95 p-3.5 sm:p-4 shadow-xs space-y-3" style={{ borderColor: `${pal.ink}40` }}>
      <div className="fz-handwriting-heading text-lg font-bold text-[#0F172A]">
        <MathText text={step.title || 'Lab Ikatan Ion (Serah-Terima Elektron) vs Kovalen (Pakai Bersama)'} active />
      </div>
      <div className="flex gap-1.5">
        <button type="button" onClick={() => setBondMode('ionic')} className={`flex-1 py-1 rounded-xl text-xs font-extrabold border cursor-pointer ${bondMode === 'ionic' ? 'bg-[#1D4ED8] text-white border-[#1D4ED8]' : 'bg-[#F8FAFC] border-[#CBD5E1]'}`}>Ikatan Ion (Na⁺ + Cl⁻)</button>
        <button type="button" onClick={() => setBondMode('covalent')} className={`flex-1 py-1 rounded-xl text-xs font-extrabold border cursor-pointer ${bondMode === 'covalent' ? 'bg-[#15803D] text-white border-[#15803D]' : 'bg-[#F8FAFC] border-[#CBD5E1]'}`}>Ikatan Kovalen (H₂ / H₂O)</button>
      </div>
      <svg viewBox="0 0 360 156" className="w-full h-[150px] rounded-2xl border border-[#CBD5E1] bg-[#0F172A]">
        {bondMode === 'ionic' ? (
          <>
            <circle cx={112} cy={78} r={42} fill="none" stroke="#38BDF8" strokeDasharray="4 3" />
            <circle cx={112} cy={78} r={18} fill="#2563EB" />
            <text x={112} y={82} textAnchor="middle" fontSize="11" fontWeight="800" fill="#FFFFFF">{transferred ? 'Na⁺' : 'Na'}</text>

            <circle cx={248} cy={78} r={42} fill="none" stroke="#4ADE80" strokeDasharray="4 3" />
            <circle cx={248} cy={78} r={18} fill="#16A34A" />
            <text x={248} y={82} textAnchor="middle" fontSize="11" fontWeight="800" fill="#FFFFFF">{transferred ? 'Cl⁻' : 'Cl'}</text>

            {/* Moving Valence Electron */}
            <circle cx={transferred ? 206 : 154} cy={78} r={6} fill="#FACC15" stroke="#FFFFFF" strokeWidth={1.5} />
            <text x={180} y={142} textAnchor="middle" fontSize="10" fontWeight="800" fill="#FDE68A">
              {transferred ? '✓ Na melepas 1e⁻ ke Cl → Keduanya mencapai Oktet Stabil (2-8 & 2-8-8)!' : 'Na (2-8-1) punya 1 elektron sisa · Cl (2-8-7) kurang 1 elektron'}
            </text>
          </>
        ) : (
          <>
            <circle cx={180 - sharedDist / 2} cy={78} r={38} fill="rgba(56,189,248,0.18)" stroke="#38BDF8" strokeWidth={2} />
            <text x={180 - sharedDist / 2 - 12} y={82} fontSize="12" fontWeight="800" fill="#FFFFFF">H</text>
            <circle cx={180 + sharedDist / 2} cy={78} r={38} fill="rgba(74,222,128,0.18)" stroke="#4ADE80" strokeWidth={2} />
            <text x={180 + sharedDist / 2 + 4} y={82} fontSize="12" fontWeight="800" fill="#FFFFFF">H</text>
            <circle cx={180} cy={70} r={5} fill="#FACC15" />
            <circle cx={180} cy={86} r={5} fill="#FACC15" />
            <text x={180} y={142} textAnchor="middle" fontSize="10" fontWeight="800" fill="#A7F3D0">
              {sharedDist <= 50 ? '✓ Kulit Beririsan: Sepasang elektron dipakai bersama (Duplet H–H Stabil)!' : 'Dekatkan kedua atom non-logam agar kulit valensinya beririsan!'}
            </text>
          </>
        )}
      </svg>

      {bondMode === 'ionic' ? (
        <button type="button" onClick={() => setTransferred((v) => !v)} className="w-full py-2 rounded-xl text-xs font-extrabold bg-[#F59E0B] text-[#0F172A] cursor-pointer">
          {transferred ? 'Kembalikan Elektron ke Na' : 'Pindahkan 1 Elektron Valensi Na → Cl!'}
        </button>
      ) : (
        <input type="range" min={36} max={100} value={sharedDist} onChange={(e) => setSharedDist(Number(e.target.value))} className="w-full accent-[#16A34A] cursor-pointer" />
      )}

      <ExperimentMissionConsole
        stepId={step.id}
        competencyId="stem_chem_ionic_covalent_bonding"
        missionPrompt={bondMode === 'ionic' ? 'Bentuk kristal garam Na⁺Cl⁻ yang oktet stabil melalui serah-terima elektron!' : 'Dekatkan jarak kedua atom Hidrogen hingga kulit elektronnya tumpang-tindih memakai pasangan elektron bersama!'}
        currentTrialSnapshot={{ inputLabel: bondMode, outputLabel: bondMode === 'ionic' ? (transferred ? 'Na⁺Cl⁻' : 'Belum') : `d=${sharedDist}`, xNum: sharedDist, yNum: transferred ? 1 : 0 }}
        evaluateMission={() => {
          const ok = bondMode === 'ionic' ? transferred : sharedDist <= 50;
          return {
            ok,
            currentSummary: bondMode === 'ionic' ? (transferred ? 'Ion Na⁺Cl⁻ terbentuk' : 'Elektron belum berpindah') : `Jarak inti = ${sharedDist}`,
            expectedSummary: 'Konfigurasi oktet/duplet stabil tercapai',
            diagnosticMessage: ok
              ? 'Stabil sempurna! Logam + Non-logam membentuk Ikatan Ion lewat serah-terima elektron, sedangkan sesama Non-logam membentuk Ikatan Kovalen lewat pemakaian bersama!'
              : bondMode === 'ionic'
                ? 'Tekan tombol pemindah elektron terlebih dulu agar Na berubah menjadi kation Na⁺ dan Cl menjadi anion Cl⁻!'
                : 'Geser slider jarak atom lebih rapat (≤ 50) agar kedua orbital saling tumpang-tindih!',
            successSpeech: 'Tepat! Ikatan kimia terbentuk demi mencapai kestabilan gas mulia duplet atau oktet!',
            misconceptionId: 'ionic_vs_covalent_sharing_confusion',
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
 * 6. CHEMISTRY: REACTION RATE COLLISION & MIXTURE SEPARATION (`chem_kinetics_separation_lab`)
 * ============================================================================ */
export const ChemKineticsSeparationLab: React.FC<SandboxLabProps> = ({
  step,
  locale,
  isCompletedByStudent,
  onInteractionResult,
}) => {
  const pal = resolveStepPalette(step);
  const [tempC, setTempC] = useState<number>(25);
  const [concM, setConcM] = useState<number>(1);
  const [useCatalyst, setUseCatalyst] = useState<boolean>(false);
  const [solvedLocal, setSolvedLocal] = useState(false);
  const solved = isCompletedByStudent || solvedLocal;

  // Effective collision frequency model (Arrhenius-inspired)
  const eaFactor = useCatalyst ? 2.2 : 1.0;
  const tempFactor = Math.pow(2, (tempC - 25) / 15);
  const collisionsPerSec = Math.round(4 * concM * tempFactor * eaFactor);

  return (
    <div data-testid="wb-experiment-kinetics-lab" className="rounded-2xl border-2 bg-white/95 p-3.5 sm:p-4 shadow-xs space-y-3" style={{ borderColor: `${pal.ink}40` }}>
      <div className="fz-handwriting-heading text-lg font-bold text-[#0F172A]">
        <MathText text={step.title || 'Lab Teori Tumbukan Laju Reaksi & Energi Aktivasi (Ea)'} active />
      </div>
      <svg viewBox="0 0 360 154" className="w-full h-[148px] rounded-2xl border border-[#CBD5E1] bg-[#FFFDF9]">
        {/* Activation Energy Hill Left */}
        <line x1={24} y1={132} x2={176} y2={132} stroke="#64748B" />
        <path d="M 30 112 Q 100 14 170 122" fill="none" stroke="#94A3B8" strokeWidth={2} strokeDasharray="4 3" />
        <path d={`M 30 112 Q 100 ${useCatalyst ? 58 : 14} 170 122`} fill="none" stroke="#DC2626" strokeWidth={2.8} />
        <text x={100} y={useCatalyst ? 52 : 22} textAnchor="middle" fontSize="9" fontWeight="800" fill="#991B1B">
          {useCatalyst ? 'Ea Turun (Katalis!)' : 'Puncak Ea Tinggi'}
        </text>
        {/* Particle Collision Chamber Right */}
        <rect x={202} y={22} width={136} height={110} rx={10} fill="#0F172A" />
        {Array.from({ length: Math.min(16, concM * 4) }).map((_, i) => (
          <circle
            key={i}
            cx={222 + ((i * 29 + tempC) % 98)}
            cy={40 + ((i * 19 + tempC) % 74)}
            r={5}
            fill={i % 2 === 0 ? '#38BDF8' : '#FACC15'}
          />
        ))}
        <text x={270} y={146} textAnchor="middle" fontSize="9.5" fontWeight="800" fill="#15803D">
          Tumbukan Efektif: {collisionsPerSec}/dtk
        </text>
      </svg>
      <div className="grid grid-cols-3 gap-1.5">
        <div className="rounded-xl bg-[#F8FAFC] border px-2 py-1.5">
          <div className="text-[10.5px] font-bold">Suhu: {tempC}°C</div>
          <input type="range" min={25} max={70} step={15} value={tempC} onChange={(e) => setTempC(Number(e.target.value))} className="w-full accent-[#DC2626] cursor-pointer" />
        </div>
        <div className="rounded-xl bg-[#F8FAFC] border px-2 py-1.5">
          <div className="text-[10.5px] font-bold">Konsentrasi: {concM}M</div>
          <input type="range" min={1} max={4} value={concM} onChange={(e) => setConcM(Number(e.target.value))} className="w-full accent-[#0284C7] cursor-pointer" />
        </div>
        <button type="button" onClick={() => setUseCatalyst((c) => !c)} className={`rounded-xl text-[11px] font-extrabold border cursor-pointer ${useCatalyst ? 'bg-[#15803D] text-white border-[#15803D]' : 'bg-[#FEF3C7] text-[#92400E] border-[#F59E0B]'}`}>
          {useCatalyst ? '✓ Katalis Aktif' : '+ Tambah Katalis'}
        </button>
      </div>
      <ExperimentMissionConsole
        stepId={step.id}
        competencyId="stem_chem_reaction_rate"
        missionPrompt="Capai laju ≥ 40 tumbukan efektif/detik TANPA melampaui suhu 40°C (gunakan kombinasi Konsentrasi & Katalis penurun Ea)!"
        currentTrialSnapshot={{ inputLabel: `T=${tempC}°, ${concM}M, Kat=${useCatalyst ? 'Ya' : 'Tdk'}`, outputLabel: `${collisionsPerSec}/s`, xNum: concM, yNum: collisionsPerSec }}
        evaluateMission={() => {
          const ok = tempC <= 40 && collisionsPerSec >= 40;
          return {
            ok,
            currentSummary: `Suhu ${tempC}°C, Laju ${collisionsPerSec}/dtk`,
            expectedSummary: 'Suhu ≤ 40°C dan Laju ≥ 40/dtk',
            diagnosticMessage: ok
              ? `Cerdas! Dengan mengaktifkan Katalis (menurunkan bukit energi aktivasi Ea) dan menaikkan konsentrasi, reaksi melesat ${collisionsPerSec}/dtk tanpa perlu pemanasan ekstrem!`
              : tempC > 40
                ? `Suhu terlalu tinggi (${tempC}°C > batas 40°C)! Turunkan suhu ke ≤ 40°C lalu aktifkan Katalis & naikkan Konsentrasi!`
                : `Laju baru ${collisionsPerSec}/dtk (target ≥ 40/dtk). Aktifkan Katalis dan perbesar Konsentrasi reaktan!`,
            successSpeech: 'Tepat sekali! Katalis mempercepat reaksi dengan menyediakan jalur berenergi aktivasi lebih rendah tanpa ikut habis bereaksi!',
            misconceptionId: 'catalyst_increases_temperature_myth',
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
 * 7. BIOLOGY: 4-CHAMBER HEART & DOUBLE CIRCULATION (`bio_heart_circulation_lab`)
 * ============================================================================ */
export const BioHeartCirculationLab: React.FC<SandboxLabProps> = ({
  step,
  locale,
  isCompletedByStudent,
  onInteractionResult,
}) => {
  const pal = resolveStepPalette(step);
  const [bpm, setBpm] = useState<number>(72);
  const [selectedChamber, setSelectedChamber] = useState<'ra' | 'rv' | 'la' | 'lv'>('lv');
  const [tick, setTick] = useState<number>(0);
  const [solvedLocal, setSolvedLocal] = useState(false);
  const solved = isCompletedByStudent || solvedLocal;

  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    const run = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      setTick((p) => (p + dt * bpm * 0.65) % 240);
      raf = requestAnimationFrame(run);
    };
    raf = requestAnimationFrame(run);
    return () => cancelAnimationFrame(raf);
  }, [bpm]);

  const CHAMBERS = {
    ra: { name: 'Serambi Kanan (Atrium Dextra)', info: 'Menerima darah kotor kaya CO₂ dari seluruh tubuh lewat Vena Kava.' },
    rv: { name: 'Bilik Kanan (Ventrikel Dextra)', info: 'Memompa darah kaya CO₂ menuju Paru-Paru lewat Arteri Pulmonalis!' },
    la: { name: 'Serambi Kiri (Atrium Sinistra)', info: 'Menerima darah bersih kaya O₂ dari Paru-Paru lewat Vena Pulmonalis!' },
    lv: { name: 'Bilik Kiri (Ventrikel Sinistra · Dinding Paling Tebal!)', info: 'Memompa darah bersih kaya O₂ ke SELURUH TUBUH lewat pembuluh Aorta!' },
  };

  const cardiacOutputL = Number(((bpm * 0.07)).toFixed(1)); // ~70 mL stroke volume

  return (
    <div data-testid="wb-experiment-heart-lab" className="rounded-2xl border-2 bg-white/95 p-3.5 sm:p-4 shadow-xs space-y-3" style={{ borderColor: `${pal.ink}40` }}>
      <div className="fz-handwriting-heading text-lg font-bold text-[#0F172A]">
        <MathText text={step.title || 'Simulator Jantung 4 Ruang & Peredaran Darah Ganda'} active />
      </div>
      <svg viewBox="0 0 360 176" className="w-full h-[170px] rounded-2xl border border-[#CBD5E1] bg-[#0F172A]">
        {/* Lungs Top */}
        <rect x={126} y={10} width={108} height={26} rx={10} fill="#1E293B" stroke="#38BDF8" />
        <text x={180} y={27} textAnchor="middle" fontSize="9.5" fontWeight="800" fill="#BAE6FD">PARU-PARU (Tukar CO₂ → O₂)</text>
        {/* Body Bottom */}
        <rect x={118} y={140} width={124} height={26} rx={10} fill="#1E293B" stroke="#FB7185" />
        <text x={180} y={157} textAnchor="middle" fontSize="9.5" fontWeight="800" fill="#FECDD3">SELURUH TUBUH (Pakai O₂)</text>

        {/* Right Side Loop (Blue CO2) & Left Side Loop (Red O2) */}
        <path d="M 118 152 C 44 152 44 24 126 24" fill="none" stroke="#38BDF8" strokeWidth={3.5} strokeDasharray="6 10" strokeDashoffset={-tick} />
        <path d="M 234 24 C 316 24 316 152 242 152" fill="none" stroke="#EF4444" strokeWidth={3.5} strokeDasharray="6 10" strokeDashoffset={-tick} />

        {/* 4 Clickable Heart Chambers (anatomical view: Right heart on viewer's left, Left heart on viewer's right!) */}
        {[
          { id: 'ra', x: 122, y: 52, lbl: 'SK (CO₂)', col: '#0284C7' },
          { id: 'la', x: 184, y: 52, lbl: 'SKi (O₂)', col: '#E11D48' },
          { id: 'rv', x: 122, y: 90, lbl: 'BK (CO₂)', col: '#0369A1' },
          { id: 'lv', x: 184, y: 90, lbl: 'BKi (O₂)', col: '#BE123C' },
        ].map((ch) => (
          <g key={ch.id} className="cursor-pointer" onClick={() => setSelectedChamber(ch.id as 'ra' | 'rv' | 'la' | 'lv')}>
            <rect
              x={ch.x}
              y={ch.y}
              width={54}
              height={32}
              rx={8}
              fill={ch.col}
              stroke={selectedChamber === ch.id ? '#FACC15' : '#FFFFFF'}
              strokeWidth={selectedChamber === ch.id ? 3 : 1.4}
            />
            <text x={ch.x + 27} y={ch.y + 20} textAnchor="middle" fontSize="9.5" fontWeight="800" fill="#FFFFFF">{ch.lbl}</text>
          </g>
        ))}
      </svg>

      <div className="px-3 py-2 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#881337]">
        <div className="font-extrabold">{CHAMBERS[selectedChamber].name}</div>
        <div>{CHAMBERS[selectedChamber].info}</div>
      </div>

      <div className="rounded-xl bg-[#F8FAFC] border px-3 py-1.5">
        <div className="flex justify-between text-xs font-bold">
          <span>Denyut Jantung: {bpm} BPM</span>
          <span className="text-[#BE123C]">Curah Jantung: {cardiacOutputL} L/menit</span>
        </div>
        <input type="range" min={60} max={160} step={10} value={bpm} onChange={(e) => setBpm(Number(e.target.value))} className="w-full accent-[#E11D48] cursor-pointer" />
      </div>

      <ExperimentMissionConsole
        stepId={step.id}
        competencyId="stem_bio_heart_circulation"
        missionPrompt="Pilih ruang jantung yang memompa darah kotor (CO₂) menuju Paru-Paru, DAN atur denyut jantung olahraga hingga curah jantung mencapai ≥ 9,5 L/menit!"
        currentTrialSnapshot={{ inputLabel: `${selectedChamber.toUpperCase()}, ${bpm}BPM`, outputLabel: `${cardiacOutputL} L/m`, xNum: bpm, yNum: cardiacOutputL }}
        evaluateMission={() => {
          const ok = selectedChamber === 'rv' && cardiacOutputL >= 9.5;
          return {
            ok,
            currentSummary: `Ruang=${CHAMBERS[selectedChamber].name.split('(')[0].trim()}, Curah=${cardiacOutputL} L/m`,
            expectedSummary: 'Bilik Kanan (BK) + Curah Jantung ≥ 9,5 L/menit',
            diagnosticMessage: ok
              ? `Tepat! Bilik Kanan (BK) memompa darah kaya CO₂ lewat Arteri Pulmonalis ke paru-paru, dan pada ${bpm} BPM jantung mengalirkan ${cardiacOutputL} liter darah/menit!`
              : selectedChamber !== 'rv'
                ? `Ruang yang dipilih saat ini ${CHAMBERS[selectedChamber].name.split('(')[0].trim()}. Ketuk kotak BK (Bilik Kanan) yang bertugas memompa darah CO₂ ke paru-paru!`
                : `Curah jantung baru ${cardiacOutputL} L/menit (target ≥ 9,5 L/menit). Naikkan frekuensi denyut jantung saat olahraga!`,
            successSpeech: 'Sempurna! Jangan terbalik: Arteri Pulmonalis dari Bilik Kanan adalah satu-satunya arteri yang membawa darah kaya karbon dioksida ke paru-paru!',
            misconceptionId: 'heart_chamber_pulmonary_confusion',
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
 * 8. BIOLOGY: FOOD WEB TROPHIC CASCADE & 10% ENERGY PYRAMID (`bio_food_web_lab`)
 * ============================================================================ */
export const BioFoodWebCascadeLab: React.FC<SandboxLabProps> = ({
  step,
  locale,
  isCompletedByStudent,
  onInteractionResult,
}) => {
  const pal = resolveStepPalette(step);
  const [snakePct, setSnakePct] = useState<number>(100); // 0 = Hunted to extinction .. 200
  const [prodEnergy, setProdEnergy] = useState<number>(10000); // kcal
  const [solvedLocal, setSolvedLocal] = useState(false);
  const solved = isCompletedByStudent || solvedLocal;

  // Trophic cascade dynamics:
  // Fewer snakes => Mouse explodes => Rice collapses & Eagle starves!
  const mousePop = Math.round(100 + (100 - snakePct) * 0.85);
  const ricePop = Math.max(15, Math.round(100 - (mousePop - 100) * 0.75));
  const eaglePop = Math.max(10, Math.round(snakePct * 0.9));

  return (
    <div data-testid="wb-experiment-foodweb-lab" className="rounded-2xl border-2 bg-white/95 p-3.5 sm:p-4 shadow-xs space-y-3" style={{ borderColor: `${pal.ink}40` }}>
      <div className="fz-handwriting-heading text-lg font-bold text-[#0F172A]">
        <MathText text={step.title || 'Simulator Jaring Makanan & Hukum Piramida Energi 10%'} active />
      </div>

      {/* Population Cascade Bars */}
      <div className="grid grid-cols-4 gap-2 items-end h-[126px] pt-4 px-3 pb-2 rounded-2xl bg-[#F0FDF4] border border-[#86EFAC] text-center">
        {[
          { name: 'Padi', pop: ricePop, kcal: prodEnergy, col: '#16A34A' },
          { name: 'Tikus', pop: mousePop, kcal: prodEnergy * 0.1, col: '#D97706' },
          { name: 'Ular', pop: snakePct, kcal: prodEnergy * 0.01, col: '#7C3AED' },
          { name: 'Elang', pop: eaglePop, kcal: prodEnergy * 0.001, col: '#DC2626' },
        ].map((sp) => (
          <div key={sp.name} className="flex flex-col items-center gap-0.5">
            <span className="text-[9.5px] font-extrabold text-[#0F172A]">{sp.pop}%</span>
            <div className="w-full rounded-t-lg transition-all duration-300" style={{ height: `${Math.max(10, Math.min(72, sp.pop * 0.42))}px`, backgroundColor: sp.col }} />
            <span className="text-[10px] font-extrabold">{sp.name}</span>
            <span className="text-[8.5px] font-bold text-[#475569]">{sp.kcal} kkal</span>
          </div>
        ))}
      </div>

      <div className="rounded-xl bg-[#F8FAFC] border px-3 py-1.5">
        <div className="flex justify-between text-xs font-bold">
          <span>Populasi Predator Ular (Konsumen II):</span>
          <span className={snakePct < 40 ? 'text-[#DC2626]' : 'text-[#15803D]'}>{snakePct}% {snakePct === 0 ? '(PUNAH!)' : ''}</span>
        </div>
        <input type="range" min={0} max={150} step={25} value={snakePct} onChange={(e) => setSnakePct(Number(e.target.value))} className="w-full accent-[#7C3AED] cursor-pointer" />
      </div>

      <ExperimentMissionConsole
        stepId={step.id}
        competencyId="stem_bio_food_web_ecology"
        missionPrompt="Simulasikan perburuan liar hingga Ular punah (0%) untuk membuktikan ledakan hama Tikus (>170%) dan gagal panen Padi!"
        currentTrialSnapshot={{ inputLabel: `Ular=${snakePct}%`, outputLabel: `Tikus=${mousePop}%, Padi=${ricePop}%`, xNum: snakePct, yNum: mousePop }}
        evaluateMission={() => {
          const ok = snakePct === 0;
          return {
            ok,
            currentSummary: `Ular ${snakePct}% → Tikus ${mousePop}%, Padi ${ricePop}%, Elang ${eaglePop}%`,
            expectedSummary: 'Ular 0% (Efek Domino Ledakan Tikus)',
            diagnosticMessage: ok
              ? `Terbukti! Saat Ular diburu habis (0%), populasi Tikus meledak ke ${mousePop}%, panen Padi anjlok ke ${ricePop}%, dan Elang kehilangan makanan!`
              : `Populasi Ular masih ${snakePct}%. Turunkan ke 0% untuk mengamati efek berantai (trophic cascade) pada Padi, Tikus, dan Elang!`,
            successSpeech: 'Tepat sekali! Setiap trofik di rantai makanan saling mengunci keseimbangan, dan hanya 10 persen energi yang berpindah ke trofik di atasnya!',
            misconceptionId: 'trophic_cascade_direction_error',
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
 * 9. BIOLOGY: OSMOSIS, DNA PROTEIN SYNTHESIS, ENZYMES & REFLEX (`bio_osmosis_dna_system_lab`)
 * ============================================================================ */
export const BioOsmosisDnaSystemLab: React.FC<SandboxLabProps> = ({
  step,
  locale,
  isCompletedByStudent,
  onInteractionResult,
}) => {
  const pal = resolveStepPalette(step);
  const initSub = String(step.sandboxParams?.bioSysMode || 'osmosis');
  const [sub, setSub] = useState<'osmosis' | 'dna'>(initSub === 'dna' ? 'dna' : 'osmosis');
  const [solConc, setSolConc] = useState<number>(0.9); // 0.9% NaCl isotonic; <0.9 hypotonic; >0.9 hypertonic
  const [mrnaBuilt, setMrnaBuilt] = useState<string>('');
  const [solvedLocal, setSolvedLocal] = useState(false);
  const solved = isCompletedByStudent || solvedLocal;

  const templateDna = ['T', 'A', 'C', 'G', 'A', 'T'];
  const targetMrna = 'AUGCUA';

  if (sub === 'dna') {
    return (
      <div data-testid="wb-experiment-dna-lab" className="rounded-2xl border-2 bg-white/95 p-3.5 sm:p-4 shadow-xs space-y-3" style={{ borderColor: `${pal.ink}40` }}>
        <div className="fz-handwriting-heading text-lg font-bold text-[#0F172A]">
          <MathText text={step.title || 'Lab Transkripsi DNA → Kodon mRNA (A→U, T→A, C→G, G→C)'} active />
        </div>
        <div className="rounded-2xl bg-[#0F172A] p-3.5 text-center space-y-2">
          <div className="text-[10px] font-extrabold text-[#94A3B8]">RANTAI CETAKAN DNA (3&apos; → 5&apos;):</div>
          <div className="flex justify-center gap-2">
            {templateDna.map((b, i) => (
              <span key={i} className="w-9 h-9 rounded-lg bg-[#1E293B] border border-[#38BDF8] text-[#38BDF8] font-extrabold flex items-center justify-center">
                {b}
              </span>
            ))}
          </div>
          <div className="text-[10px] font-extrabold text-[#FDE68A] pt-1">HASIL TRANSKRIPSI mRNA (5&apos; → 3&apos;):</div>
          <div className="flex justify-center gap-2">
            {templateDna.map((_, i) => (
              <span key={i} className="w-9 h-9 rounded-lg bg-[#334155] border border-[#4ADE80] text-[#4ADE80] font-extrabold flex items-center justify-center">
                {mrnaBuilt[i] || '?'}
              </span>
            ))}
          </div>
        </div>
        <div className="flex justify-center gap-2">
          {['A', 'U', 'G', 'C'].map((base) => (
            <button
              key={base}
              type="button"
              onClick={() => {
                if (mrnaBuilt.length < 6) setMrnaBuilt((s) => s + base);
              }}
              className="px-3.5 py-1.5 rounded-xl text-xs font-extrabold bg-[#1D4ED8] text-white cursor-pointer"
            >
              + Basa {base}
            </button>
          ))}
          <button type="button" onClick={() => setMrnaBuilt('')} className="px-3 py-1.5 rounded-xl text-xs font-bold border border-[#CBD5E1] cursor-pointer">Reset</button>
        </div>
        <ExperimentMissionConsole
          stepId={step.id}
          competencyId="stem_bio_dna_transcription"
          missionPrompt="Susun 6 basa mRNA komplemen dari cetakan DNA T-A-C-G-A-T (ingat pada RNA tidak ada Timin T, diganti Urasil U)!"
          currentTrialSnapshot={{ inputLabel: 'TACGAT', outputLabel: mrnaBuilt || '-', xNum: mrnaBuilt.length, yNum: mrnaBuilt === targetMrna ? 1 : 0 }}
          evaluateMission={() => {
            const ok = mrnaBuilt === targetMrna;
            return {
              ok,
              currentSummary: `mRNA = ${mrnaBuilt || '(kosong)'}`,
              expectedSummary: `mRNA = ${targetMrna} (AUG = Start Metionin, CUA = Leusin)`,
              diagnosticMessage: ok
                ? 'Sempurna! T→A, A→U, C→G, G→C, A→U, T→A membentuk kodon start AUG dan CUA!'
                : `Urutan mRNA saat ini "${mrnaBuilt}". Ingat aturan pasangan transkripsi: T→A, A→U (bukan T!), C→G, G→C!`,
              successSpeech: 'Transkripsi akurat! Pada rantai mRNA, Adenin dari DNA selalu berpasangan dengan Urasil, membentuk kodon start AUG!',
              misconceptionId: 'rna_thymine_vs_uracil_trap',
            };
          }}
          isSolved={solved}
          onSolvedChange={setSolvedLocal}
          onInteractionResult={onInteractionResult}
          locale={locale}
        />
      </div>
    );
  }

  // Osmosis Tonicity Lab
  const stateDesc =
    Math.abs(solConc - 0.9) < 0.05
      ? 'ISOTONIK (0,9% NaCl): Air keluar = masuk, sel darah merah berbentuk cakram normal!'
      : solConc < 0.9
        ? 'HIPOTONIK (Larutan Encer): Air menyerbu MASUK ke dalam sel → sel membengkak (Hemolisis / Turgid)!'
        : 'HIPERTONIK (Larutan Pekat): Air tersedot KELUAR dari sel → sel mengkerut (Krenasi / Plasmolisis)!';
  const cellRadius = solConc < 0.9 ? 42 : solConc > 0.9 ? 22 : 32;

  return (
    <div data-testid="wb-experiment-osmosis-lab" className="rounded-2xl border-2 bg-white/95 p-3.5 sm:p-4 shadow-xs space-y-3" style={{ borderColor: `${pal.ink}40` }}>
      <div className="flex justify-between items-center">
        <div className="fz-handwriting-heading text-lg font-bold text-[#0F172A]">
          <MathText text={step.title || 'Lab Osmosis Membran Semipermeabel (Hipotonik · Isotonik · Hipertonik)'} active />
        </div>
        <button type="button" onClick={() => setSub('dna')} className="px-2.5 py-1 rounded-lg text-[11px] font-extrabold bg-[#FAF5FF] border border-[#C084FC] text-[#6B21A8] cursor-pointer">Mode DNA</button>
      </div>
      <svg viewBox="0 0 360 154" className="w-full h-[148px] rounded-2xl border border-[#CBD5E1] bg-[#E0F2FE]">
        <circle cx={180} cy={72} r={cellRadius} fill="#FB7185" stroke="#BE123C" strokeWidth={3} style={{ transition: 'all 280ms ease-out' }} />
        <text x={180} y={76} textAnchor="middle" fontSize="9.5" fontWeight="800" fill="#FFFFFF">Sel 0,9%</text>
        <text x={180} y={142} textAnchor="middle" fontSize="9.5" fontWeight="800" fill="#0F172A">{stateDesc}</text>
      </svg>
      <div className="rounded-xl bg-[#F8FAFC] border px-3 py-1.5">
        <div className="flex justify-between text-xs font-bold"><span>Kadar Garam Larutan Luar:</span><span>{solConc.toFixed(1)}% NaCl</span></div>
        <input type="range" min={0.1} max={2.5} step={0.4} value={solConc} onChange={(e) => setSolConc(Number(e.target.value))} className="w-full accent-[#0284C7] cursor-pointer" />
      </div>
      <ExperimentMissionConsole
        stepId={step.id}
        competencyId="stem_bio_osmosis_transport"
        missionPrompt="Ubah konsentrasi larutan luar ke kondisi HIPERTONIK pekat (≥ 1,7% NaCl) untuk mengamati peristiwa pengerutan sel (Krenasi/Plasmolisis)!"
        currentTrialSnapshot={{ inputLabel: `${solConc.toFixed(1)}%`, outputLabel: `r=${cellRadius}px`, xNum: solConc, yNum: cellRadius }}
        evaluateMission={() => {
          const ok = solConc >= 1.7;
          return {
            ok,
            currentSummary: `Larutan luar ${solConc.toFixed(1)}%`,
            expectedSummary: 'Hipertonik ≥ 1,7% NaCl',
            diagnosticMessage: ok
              ? 'Terbukti! Pada larutan hipertonik pekat, molekul air bergerak keluar menembus membran semipermeabel sehingga sel mengkerut!'
              : `Konsentrasi luar saat ini ${solConc.toFixed(1)}%. Naikkan hingga ≥ 1,7% untuk menguji kondisi Hipertonik!`,
            successSpeech: 'Tepat! Osmosis adalah perpindahan pelarut air dari larutan encer hipotonik menuju larutan pekat hipertonik melalui selaput semipermeabel!',
            misconceptionId: 'osmosis_solute_vs_water_direction',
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
 * 10. EARTH & SPACE: 23.5° SEASONS, WATER CYCLE & EARTH LAYERS (`earth_seasons_kepler_cycle_lab`)
 * ============================================================================ */
export const EarthSeasonsKeplerCycleLab: React.FC<SandboxLabProps> = ({
  step,
  locale,
  isCompletedByStudent,
  onInteractionResult,
}) => {
  const pal = resolveStepPalette(step);
  const initTab = String(step.sandboxParams?.earthCycleMode || 'seasons') as 'seasons' | 'water' | 'layers';
  const [tab, setTab] = useState<'seasons' | 'water' | 'layers'>(initTab);
  const [monthIdx, setMonthIdx] = useState<number>(0); // 0=Juni, 1=Sept, 2=Des, 3=Maret
  const [sunHeat, setSunHeat] = useState<number>(50);
  const [solvedLocal, setSolvedLocal] = useState(false);
  const solved = isCompletedByStudent || solvedLocal;

  const SEASONS = [
    { label: '21 Juni', north: 'Musim Panas (Condong ke Matahari)', south: 'Musim Dingin', x: 68, y: 78 },
    { label: '23 September', north: 'Musim Gugur (Ekuinoks)', south: 'Musim Semi', x: 180, y: 132 },
    { label: '22 Desember', north: 'Musim Dingin (Menjauhi Matahari)', south: 'Musim Panas', x: 292, y: 78 },
    { label: '21 Maret', north: 'Musim Semi (Ekuinoks)', south: 'Musim Gugur', x: 180, y: 26 },
  ];
  const curS = SEASONS[monthIdx];

  return (
    <div data-testid="wb-experiment-seasons-earth-lab" className="rounded-2xl border-2 bg-white/95 p-3.5 sm:p-4 shadow-xs space-y-3" style={{ borderColor: `${pal.ink}40` }}>
      <div className="fz-handwriting-heading text-lg font-bold text-[#0F172A]">
        <MathText text={step.title || 'Simulator Kemiringan Bumi 23,5° (4 Musim), Siklus Air & Lapisan Bumi'} active />
      </div>
      <div className="flex gap-1.5">
        <button type="button" onClick={() => setTab('seasons')} className={`flex-1 py-1 rounded-xl text-xs font-extrabold border cursor-pointer ${tab === 'seasons' ? 'bg-[#0F172A] text-white' : 'bg-[#F8FAFC]'}`}>4 Musim (23,5°)</button>
        <button type="button" onClick={() => setTab('water')} className={`flex-1 py-1 rounded-xl text-xs font-extrabold border cursor-pointer ${tab === 'water' ? 'bg-[#0F172A] text-white' : 'bg-[#F8FAFC]'}`}>Siklus Air</button>
        <button type="button" onClick={() => setTab('layers')} className={`flex-1 py-1 rounded-xl text-xs font-extrabold border cursor-pointer ${tab === 'layers' ? 'bg-[#0F172A] text-white' : 'bg-[#F8FAFC]'}`}>Lapisan Bumi</button>
      </div>

      {tab === 'seasons' && (
        <>
          <svg viewBox="0 0 360 164" className="w-full h-[158px] rounded-2xl border border-[#CBD5E1] bg-[#090D16]">
            <ellipse cx={180} cy={78} rx={114} ry={52} fill="none" stroke="#334155" strokeDasharray="4 4" />
            <circle cx={180} cy={78} r={20} fill="#FACC15" />
            {/* Tilted Earth (always tilted +23.5° to the right!) */}
            <g transform={`translate(${curS.x}, ${curS.y})`}>
              <line x1={-8} y1={18} x2={8} y2={-18} stroke="#F87171" strokeWidth={2} />
              <circle cx={0} cy={0} r={13} fill="#2563EB" stroke="#60A5FA" strokeWidth={1.8} />
            </g>
            <text x={180} y={154} textAnchor="middle" fontSize="9.5" fontWeight="800" fill="#FDE68A">
              {curS.label}: Utara = {curS.north} · Selatan = {curS.south}
            </text>
          </svg>
          <div className="grid grid-cols-4 gap-1">
            {SEASONS.map((s, idx) => (
              <button key={s.label} type="button" onClick={() => setMonthIdx(idx)} className={`py-1.5 rounded-lg text-[10.5px] font-extrabold border cursor-pointer ${monthIdx === idx ? 'bg-[#2563EB] text-white border-[#2563EB]' : 'bg-[#F8FAFC] border-[#CBD5E1]'}`}>
                {s.label}
              </button>
            ))}
          </div>
        </>
      )}

      {tab === 'water' && (
        <div className="space-y-2">
          <svg viewBox="0 0 360 150" className="w-full h-[144px] rounded-2xl border border-[#CBD5E1] bg-gradient-to-b from-[#BAE6FD] to-[#E0F2FE]">
            <circle cx={52} cy={34} r={16} fill="#FACC15" />
            <rect x={0} y={114} width={180} height={36} fill="#0284C7" />
            <polygon points="180,114 270,48 360,114 360,150 180,150" fill="#15803D" />
            <text x={82} y={82} fontSize="9.5" fontWeight="800" fill="#0369A1">↑ Evaporasi ({sunHeat}%)</text>
            <ellipse cx={186} cy={34} rx={42} ry={16} fill={sunHeat >= 70 ? '#64748B' : '#FFFFFF'} />
            <text x={186} y={38} textAnchor="middle" fontSize="9" fontWeight="800" fill={sunHeat >= 70 ? '#FFFFFF' : '#334155'}>Kondensasi</text>
            {sunHeat >= 70 && <text x={246} y={78} fontSize="10" fontWeight="800" fill="#1E3A8A">Presipitasi!</text>}
          </svg>
          <input type="range" min={20} max={100} step={10} value={sunHeat} onChange={(e) => setSunHeat(Number(e.target.value))} className="w-full accent-[#F59E0B] cursor-pointer" />
        </div>
      )}

      {tab === 'layers' && (
        <svg viewBox="0 0 360 150" className="w-full h-[144px] rounded-2xl border border-[#CBD5E1] bg-[#0F172A]">
          <circle cx={110} cy={75} r={60} fill="#16A34A" />
          <circle cx={110} cy={75} r={52} fill="#EA580C" />
          <circle cx={110} cy={75} r={32} fill="#F59E0B" />
          <circle cx={110} cy={75} r={15} fill="#FEF08A" />
          <text x={192} y={42} fontSize="9.5" fontWeight="800" fill="#4ADE80">1. Kerak Bumi (5–70 km, Padat)</text>
          <text x={192} y={66} fontSize="9.5" fontWeight="800" fill="#FB923C">2. Mantel / Astenosfer (2.900 km)</text>
          <text x={192} y={90} fontSize="9.5" fontWeight="800" fill="#FBBF24">3. Inti Luar (Fe-Ni Cair → Magnet!)</text>
          <text x={192} y={114} fontSize="9.5" fontWeight="800" fill="#FEF08A">4. Inti Dalam (~5.500°C, Padat)</text>
        </svg>
      )}

      <ExperimentMissionConsole
        stepId={step.id}
        competencyId="stem_earth_seasons_hydrology"
        missionPrompt={tab === 'water' ? 'Naikkan intensitas panas matahari hingga ≥ 70% untuk memicu Kondensasi jenuh dan hujan Presipitasi!' : 'Pada mode 4 Musim, pilih posisi revolusi Bumi saat Belahan Bumi Selatan mengalami Musim Panas (22 Desember)!'}
        currentTrialSnapshot={{ inputLabel: tab === 'water' ? `Panas ${sunHeat}%` : curS.label, outputLabel: tab === 'water' ? (sunHeat >= 70 ? 'Hujan' : 'Uap') : curS.south, xNum: monthIdx, yNum: sunHeat }}
        evaluateMission={() => {
          const ok = tab === 'water' ? sunHeat >= 70 : monthIdx === 2;
          return {
            ok,
            currentSummary: tab === 'water' ? `Panas ${sunHeat}%` : `Posisi ${curS.label} (Selatan: ${curS.south})`,
            expectedSummary: tab === 'water' ? 'Panas ≥ 70% (Presipitasi)' : '22 Desember (Selatan Musim Panas)',
            diagnosticMessage: ok
              ? 'Tepat! Pergantian musim disebabkan oleh revolusi Bumi dengan sumbu miring 23,5° sehingga pada 22 Desember kutub selatan condong menghadap Matahari!'
              : tab === 'water'
                ? `Panas matahari baru ${sunHeat}%. Naikkan ke ≥ 70% agar uap air jenuh menjadi presipitasi hujan!`
                : `Pada ${curS.label}, Belahan Selatan sedang mengalami ${curS.south}. Pilih tanggal saat Kutub Selatan menghadap Matahari!`,
            successSpeech: 'Akurat! Kemiringan sumbu rotasi Bumi 23,5 derajat saat mengelilingi Matahari adalah penyebab terjadinya perbedaan musim di Utara dan Selatan!',
            misconceptionId: 'seasons_distance_vs_axial_tilt',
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
