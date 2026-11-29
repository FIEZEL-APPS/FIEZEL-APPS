import React, { useEffect, useMemo, useState } from 'react';
import type { LearnerLocale } from '../types/voiceCall';
import { MathText } from './MathText';
import { wbPick } from '../lib/i18n';
import { resolveStepPalette } from './RoughScratchEngine';
import { ExperimentMissionConsole } from './ExperimentMissionConsole';
import type { SandboxLabProps } from './WhiteboardExperimentSandbox';

function loc(locale: LearnerLocale | undefined, en: string, id: string, th?: string): string {
  return wbPick(en, id, th || en, locale);
}

function SandboxHeader({
  badge,
  ink,
  solved,
  solvedLabel,
  locale,
  onSkipContinue,
}: {
  badge: string;
  ink: string;
  solved: boolean;
  solvedLabel?: string;
  locale?: LearnerLocale;
  onSkipContinue?: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="flex items-center gap-2 min-w-0">
        <span
          className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider text-white shrink-0"
          style={{ backgroundColor: ink }}
        >
          {badge}
        </span>
        {solved && (
          <span className="px-2 py-0.5 rounded-full bg-[#DCFCE7] text-[#166534] text-[10px] font-extrabold">
            ✓ {solvedLabel || loc(locale, 'Mission Verified!', 'Misi Terbukti!')}
          </span>
        )}
      </div>
      {onSkipContinue && !solved && (
        <button
          type="button"
          onClick={onSkipContinue}
          className="px-2.5 py-1 rounded-xl text-[11px] font-bold border border-[#CBD5E1] text-[#475569] hover:bg-[#F8FAFC] cursor-pointer"
        >
          {loc(locale, 'Next ›', 'Lanjut ›')}
        </button>
      )}
    </div>
  );
}

/* ============================================================================
 * 1. PHYSICS MECHANICS MULTI-LAB (`newton_motion_track`)
 *    All 5 submodes use strict Mission Mode + Scientific Trial Notebook!
 * ============================================================================ */
export const MechanicsMultiLab: React.FC<SandboxLabProps> = ({
  step,
  locale,
  isCompletedByStudent,
  onInteractionResult,
  onSkipContinue,
}) => {
  const pal = resolveStepPalette(step);
  const physMode = String(step.sandboxParams?.physMode || 'newton');
  const [solvedLocal, setSolvedLocal] = useState(false);
  const solved = isCompletedByStudent || solvedLocal;

  // Projectile state (start off-target at 30° / 16 m/s so student must solve mission!)
  const [angleDeg, setAngleDeg] = useState<number>(Number(step.sandboxParams?.initAngle ?? 30));
  const [v0, setV0] = useState<number>(Number(step.sandboxParams?.v0 || 20));
  const [projTime, setProjTime] = useState<number>(1);
  const [firing, setFiring] = useState<boolean>(false);
  const targetRange = Number(step.sandboxParams?.targetRange || 40);

  const gAcc = 10;
  const rad = (angleDeg * Math.PI) / 180;
  const vx = v0 * Math.cos(rad);
  const vy0 = v0 * Math.sin(rad);
  const tTotal = Math.max(0.2, (2 * vy0) / gAcc);
  const maxHeight = (vy0 * vy0) / (2 * gAcc);
  const maxRange = vx * tTotal;

  useEffect(() => {
    if (physMode !== 'projectile' || !firing) return;
    let raf = 0;
    const tStart = performance.now();
    const tick = (now: number) => {
      const frac = Math.min(1, (now - tStart) / 1200);
      setProjTime(frac);
      if (frac < 1) raf = requestAnimationFrame(tick);
      else setFiring(false);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [physMode, firing]);

  // Energy Coaster state
  const [coasterU, setCoasterU] = useState<number>(-0.85);
  const [coasterPlaying, setCoasterPlaying] = useState<boolean>(false);
  const coasterMass = Number(step.sandboxParams?.massKg || 2);
  const maxRampH = Number(step.sandboxParams?.heightM || 10);

  useEffect(() => {
    if (physMode !== 'energy_coaster' || !coasterPlaying) return;
    let raf = 0;
    const t0 = performance.now();
    const loop = (now: number) => {
      const sec = (now - t0) / 1000;
      setCoasterU(-0.92 * Math.cos(sec * 2.1));
      if (sec < 4.5) raf = requestAnimationFrame(loop);
      else setCoasterPlaying(false);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [physMode, coasterPlaying]);

  // Archimedes state
  const [objDensity, setObjDensity] = useState<number>(Number(step.sandboxParams?.objDensity || 0.6));
  const [fluidDensity, setFluidDensity] = useState<number>(Number(step.sandboxParams?.fluidDensity || 1.0));

  // Lever state
  const [loadW] = useState<number>(Number(step.sandboxParams?.loadW || 120));
  const [armB] = useState<number>(Number(step.sandboxParams?.armB || 2));
  const [armK, setArmK] = useState<number>(Number(step.sandboxParams?.armK || 4));
  const [effortF, setEffortF] = useState<number>(40);

  // Newton Cart state
  const [forceN, setForceN] = useState<number>(8);
  const [massKg, setMassKg] = useState<number>(Number(step.sandboxParams?.massKg || 3));
  const [hasFriction, setHasFriction] = useState<boolean>(false);
  const [cartX, setCartX] = useState<number>(0);
  const [isLaunching, setIsLaunching] = useState<boolean>(false);
  const targetAccel = Number(step.sandboxParams?.targetAccel || 4);
  const frictionForce = hasFriction ? Math.min(forceN, massKg * 2) : 0;
  const netForce = Math.max(0, forceN - frictionForce);
  const accel = Number((netForce / Math.max(1, massKg)).toFixed(2));

  useEffect(() => {
    if (physMode !== 'newton' || !isLaunching) return;
    let raf = 0;
    const t0 = performance.now();
    const run = (now: number) => {
      const tSec = (now - t0) / 1000;
      const dist = Math.min(230, 0.5 * Math.max(0.4, accel) * tSec * tSec * 36);
      setCartX(dist);
      if (dist < 230 && tSec < 3.6) raf = requestAnimationFrame(run);
      else setIsLaunching(false);
    };
    raf = requestAnimationFrame(run);
    return () => cancelAnimationFrame(raf);
  }, [physMode, isLaunching, accel]);

  if (physMode === 'projectile') {
    const scalePx = 3.1;
    const pts: string[] = [];
    const maxStep = Math.max(2, Math.round(projTime * 32));
    for (let i = 0; i <= maxStep; i++) {
      const ti = (i / 32) * tTotal;
      const px = 34 + vx * ti * scalePx;
      const py = 162 - (vy0 * ti - 0.5 * gAcc * ti * ti) * scalePx * 1.45;
      pts.push(`${Math.min(346, px).toFixed(1)},${Math.max(14, py).toFixed(1)}`);
    }
    const curT = projTime * tTotal;
    const ballX = Math.min(346, 34 + vx * curT * scalePx);
    const ballY = Math.max(14, 162 - (vy0 * curT - 0.5 * gAcc * curT * curT) * scalePx * 1.45);
    const targetPinX = Math.min(340, 34 + targetRange * scalePx);

    return (
      <div data-testid="wb-experiment-projectile-lab" className="rounded-2xl border-2 bg-white/95 p-3.5 sm:p-4 shadow-xs space-y-3" style={{ borderColor: `${pal.ink}40` }}>
        <SandboxHeader badge="LAB GERAK PARABOLA (GLB + GLBB)" ink={pal.ink} solved={solved} solvedLabel="Sasaran Tepat!" locale={locale} onSkipContinue={onSkipContinue} />
        <div className="fz-handwriting-heading text-lg font-bold text-[#0F172A]">
          <MathText text={step.title || 'Simulasi Sudut Tembak & Lintasan Parabola'} active />
        </div>
        <svg viewBox="0 0 360 184" className="w-full h-[176px] rounded-2xl border border-[#CBD5E1] bg-gradient-to-b from-[#EFF6FF] to-[#F8FAFC]">
          <line x1={18} y1={162} x2={348} y2={162} stroke="#15803D" strokeWidth={3.5} />
          {/* Target Bullseye Pin */}
          <circle cx={targetPinX} cy={162} r={8} fill="#FEF08A" stroke="#DC2626" strokeWidth={2.5} />
          <text x={targetPinX} y={176} textAnchor="middle" fontSize="8.5" fontWeight="800" fill="#991B1B">{targetRange}m</text>

          <g transform={`translate(34, 162) rotate(${-angleDeg})`}>
            <rect x={0} y={-5} width={26} height={10} rx={3} fill="#1E293B" />
          </g>
          <circle cx={34} cy={162} r={7} fill="#475569" />
          {pts.length > 1 && <polyline points={pts.join(' ')} fill="none" stroke="#EA580C" strokeWidth={2.8} strokeDasharray="5 3" />}
          <circle cx={ballX} cy={ballY} r={7} fill="#DC2626" stroke="#FFFFFF" strokeWidth={2} />
          <rect x={182} y={10} width={166} height={46} rx={9} fill="rgba(255,255,255,0.92)" stroke="#CBD5E1" />
          <text x={192} y={27} fontSize="10" fontWeight="800" fill="#0369A1">Tinggi Maks (h): {maxHeight.toFixed(1)} m</text>
          <text x={192} y={44} fontSize="10" fontWeight="800" fill="#15803D">Jarak Jangkau (R): {maxRange.toFixed(1)} m</text>
        </svg>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] px-3 py-2">
            <div className="flex justify-between text-xs font-bold text-[#1E293B]">
              <span>Sudut Elevasi (θ):</span>
              <span className="text-[#EA580C]">{angleDeg}°</span>
            </div>
            <input type="range" min={15} max={75} step={5} value={angleDeg} onChange={(e) => { setAngleDeg(Number(e.target.value)); setProjTime(1); }} className="w-full accent-[#EA580C] cursor-pointer" />
          </div>
          <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] px-3 py-2">
            <div className="flex justify-between text-xs font-bold text-[#1E293B]">
              <span>Kecepatan Awal (v₀):</span>
              <span className="text-[#0284C7]">{v0} m/s</span>
            </div>
            <input type="range" min={10} max={30} step={2} value={v0} onChange={(e) => { setV0(Number(e.target.value)); setProjTime(1); }} className="w-full accent-[#0284C7] cursor-pointer" />
          </div>
        </div>
        <button type="button" data-testid="projectile-fire-btn" onClick={() => { setProjTime(0); setFiring(true); }} className="w-full py-1.5 rounded-xl text-xs font-extrabold bg-[#EA580C] text-white cursor-pointer">
          Simulasikan Tembakan Meriam
        </button>
        <ExperimentMissionConsole
          stepId={step.id}
          competencyId="stem_phys_projectile_parabola"
          missionPrompt={`Atur sudut elevasi θ dan kecepatan v₀ agar peluru mendarat tepat mengenai sasaran R = ${targetRange} m (toleransi ±1,2 m)!`}
          currentTrialSnapshot={{ inputLabel: `θ=${angleDeg}°, v₀=${v0}`, outputLabel: `R=${maxRange.toFixed(1)}m`, xNum: angleDeg, yNum: Number(maxRange.toFixed(1)) }}
          evaluateMission={() => {
            const ok = Math.abs(maxRange - targetRange) <= 1.2;
            return {
              ok,
              currentSummary: `θ=${angleDeg}°, v₀=${v0} m/s → R=${maxRange.toFixed(1)} m`,
              expectedSummary: `R = ${targetRange} m`,
              diagnosticMessage: ok
                ? `Sasaran kena tepat! Pada θ = ${angleDeg}° dan v₀ = ${v0} m/s, R = v₀²·sin(2θ)/g = ${maxRange.toFixed(1)} m!`
                : `Peluru jatuh di ${maxRange.toFixed(1)} m (meleset ${(maxRange - targetRange).toFixed(1)} m dari target ${targetRange} m). Ingat R = v₀²·sin(2θ)/10 (pada v₀=20 m/s dan θ=45°, sin 90°=1 menghasilkan R=40 m)!`,
              successSpeech: `Tembakan akurat! Pada sudut 45 derajat nilai sinus dua teta mencapai maksimum 1 sehingga jangkauan mendatarnya tepat ${maxRange.toFixed(0)} meter!`,
              misconceptionId: 'parabola_angle_range_mismatch',
            };
          }}
          isSolved={solved}
          onSolvedChange={setSolvedLocal}
          onInteractionResult={onInteractionResult}
          locale={locale}
          xAxisLabel="Sudut θ"
          yAxisLabel="Jarak R"
        />
      </div>
    );
  }

  if (physMode === 'energy_coaster') {
    const hCur = Number((maxRampH * coasterU * coasterU).toFixed(2));
    const emTotal = coasterMass * gAcc * maxRampH;
    const epCur = Math.round(coasterMass * gAcc * hCur);
    const ekCur = Math.max(0, emTotal - epCur);
    const vCur = Math.sqrt((2 * ekCur) / Math.max(0.5, coasterMass)).toFixed(1);
    const ballSvgX = 180 + coasterU * 125;
    const ballSvgY = 144 - coasterU * coasterU * 104;

    return (
      <div data-testid="wb-experiment-energy-lab" className="rounded-2xl border-2 bg-white/95 p-3.5 sm:p-4 shadow-xs space-y-3" style={{ borderColor: `${pal.ink}40` }}>
        <SandboxHeader badge="LAB KEKEKALAN ENERGI MEKANIK" ink={pal.ink} solved={solved} locale={locale} onSkipContinue={onSkipContinue} />
        <div className="fz-handwriting-heading text-lg font-bold text-[#0F172A]">
          <MathText text={step.title || 'Lintasan Konversi Energi Potensial ↔ Kinetik'} active />
        </div>
        <svg viewBox="0 0 360 176" className="w-full h-[170px] rounded-2xl border border-[#CBD5E1] bg-[#F8FAFC]">
          <path d="M 48 34 Q 180 254 312 34" fill="none" stroke="#334155" strokeWidth={4.5} strokeLinecap="round" />
          <circle cx={ballSvgX} cy={ballSvgY} r={10} fill="#EF4444" stroke="#FFFFFF" strokeWidth={2.5} />
          <g transform="translate(16, 14)">
            <rect x={0} y={0} width={114} height={64} rx={8} fill="rgba(255,255,255,0.92)" stroke="#CBD5E1" />
            <text x={8} y={15} fontSize="9" fontWeight="800" fill="#0284C7">EP: {epCur} J</text>
            <rect x={58} y={7} width={Math.max(2, (epCur / Math.max(1, emTotal)) * 46)} height={8} rx={3} fill="#0284C7" />
            <text x={8} y={33} fontSize="9" fontWeight="800" fill="#16A34A">EK: {ekCur} J</text>
            <rect x={58} y={25} width={Math.max(2, (ekCur / Math.max(1, emTotal)) * 46)} height={8} rx={3} fill="#16A34A" />
            <text x={8} y={51} fontSize="9" fontWeight="800" fill="#7C3AED">EM: {emTotal} J</text>
            <rect x={58} y={43} width={46} height={8} rx={3} fill="#7C3AED" />
          </g>
          <text x={246} y={164} fontSize="10.5" fontWeight="800" fill="#0F172A">h = {hCur.toFixed(1)} m · v = {vCur} m/s</text>
        </svg>
        <input type="range" min={-100} max={100} step={5} value={Math.round(coasterU * 100)} onChange={(e) => { setCoasterPlaying(false); setCoasterU(Number(e.target.value) / 100); }} className="w-full accent-[#7C3AED] cursor-pointer" />
        <ExperimentMissionConsole
          stepId={step.id}
          competencyId="stem_phys_mechanical_energy"
          missionPrompt={`Geser bola tepat ke titik dasar terendah lintasan di mana seluruh Energi Potensial berubah 100% menjadi Energi Kinetik maksimum (${emTotal} Joule)!`}
          currentTrialSnapshot={{ inputLabel: `h=${hCur.toFixed(1)}m`, outputLabel: `EK=${ekCur}J`, xNum: hCur, yNum: ekCur }}
          evaluateMission={() => {
            const ok = hCur <= 0.15;
            return {
              ok,
              currentSummary: `h=${hCur.toFixed(1)} m → EP=${epCur} J, EK=${ekCur} J`,
              expectedSummary: `h = 0 m → EK Maksimum = ${emTotal} J`,
              diagnosticMessage: ok
                ? `Tepat! Di dasar lintasan (h = 0 m), EP = 0 J sehingga seluruh energi mekanik menjelma menjadi EK maksimum = ${emTotal} J dengan laju tercepat!`
                : `Bola masih berada di ketinggian h = ${hCur.toFixed(1)} m (EK baru ${ekCur} J). Geser bola tepat ke dasar tengah lintasan (h = 0 m)!`,
              successSpeech: `Hukum Kekekalan Energi Mekanik terbukti! Di titik terendah ketinggian bernilai nol sehingga kecepatan dan energi kinetik mencapai nilai maksimum!`,
              misconceptionId: 'energy_bottom_velocity_zero_trap',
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

  if (physMode === 'archimedes') {
    const ratio = objDensity / Math.max(0.1, fluidDensity);
    const isSuspended = Math.abs(objDensity - fluidDensity) < 0.05;
    const stateLabel = isSuspended
      ? 'MELAYANG (ρ benda = ρ zat cair)'
      : objDensity < fluidDensity
        ? 'TERAPUNG (ρ benda < ρ zat cair)'
        : 'TENGGELAM (ρ benda > ρ zat cair)';
    const blockY =
      objDensity < fluidDensity - 0.04
        ? 56 - 34 * (1 - Math.min(0.95, ratio))
        : isSuspended
          ? 90
          : 114;

    return (
      <div data-testid="wb-experiment-archimedes-lab" className="rounded-2xl border-2 bg-white/95 p-3.5 sm:p-4 shadow-xs space-y-3" style={{ borderColor: `${pal.ink}40` }}>
        <SandboxHeader badge="LAB HUKUM ARCHIMEDES & HIDROSTATIS" ink={pal.ink} solved={solved} locale={locale} onSkipContinue={onSkipContinue} />
        <div className="fz-handwriting-heading text-lg font-bold text-[#0F172A]">
          <MathText text={step.title || 'Uji Terapung, Melayang & Tenggelam'} active />
        </div>
        <svg viewBox="0 0 360 166" className="w-full h-[160px] rounded-2xl border border-[#CBD5E1] bg-[#F8FAFC]">
          <rect x={54} y={56} width={252} height={90} rx={8} fill="#BAE6FD" fillOpacity={0.75} />
          <path d="M 54 24 L 54 146 L 306 146 L 306 24" fill="none" stroke="#334155" strokeWidth={3.5} />
          <g style={{ transition: 'transform 320ms ease-out' }} transform={`translate(152, ${blockY})`}>
            <rect x={0} y={0} width={56} height={34} rx={6} fill="#F59E0B" stroke="#92400E" strokeWidth={2} />
            <text x={28} y={21} textAnchor="middle" fontSize="10" fontWeight="800" fill="#FFFFFF">{objDensity.toFixed(1)}</text>
          </g>
          <text x={180} y={160} textAnchor="middle" fontSize="10.5" fontWeight="800" fill="#0F172A">{stateLabel}</text>
        </svg>
        <div className="grid grid-cols-2 gap-2">
          <div className="rounded-xl bg-[#F8FAFC] border px-3 py-1.5">
            <div className="flex justify-between text-xs font-bold"><span>ρ Benda:</span><span>{objDensity.toFixed(1)} g/cm³</span></div>
            <input type="range" min={0.4} max={2.0} step={0.2} value={objDensity} onChange={(e) => setObjDensity(Number(e.target.value))} className="w-full accent-[#D97706] cursor-pointer" />
          </div>
          <div className="rounded-xl bg-[#F8FAFC] border px-3 py-1.5">
            <div className="flex justify-between text-xs font-bold"><span>ρ Cairan:</span><span>{fluidDensity.toFixed(1)} g/cm³</span></div>
            <input type="range" min={0.8} max={1.6} step={0.2} value={fluidDensity} onChange={(e) => setFluidDensity(Number(e.target.value))} className="w-full accent-[#0284C7] cursor-pointer" />
          </div>
        </div>
        <ExperimentMissionConsole
          stepId={step.id}
          competencyId="stem_phys_archimedes_buoyancy"
          missionPrompt="Buat benda berada tepat dalam keadaan MELAYANG di tengah cairan (Gaya Apung FA = Berat W, yakni saat ρ benda = ρ cairan ≥ 1,2 g/cm³ seperti telur di air garam)!"
          currentTrialSnapshot={{ inputLabel: `ρb=${objDensity.toFixed(1)}, ρc=${fluidDensity.toFixed(1)}`, outputLabel: stateLabel.split(' ')[0], xNum: objDensity, yNum: fluidDensity }}
          evaluateMission={() => {
            const ok = isSuspended && fluidDensity >= 1.2;
            return {
              ok,
              currentSummary: `ρ benda=${objDensity.toFixed(1)}, ρ cairan=${fluidDensity.toFixed(1)} (${stateLabel.split(' ')[0]})`,
              expectedSummary: 'MELAYANG pada ρ benda = ρ cairan ≥ 1,2 g/cm³',
              diagnosticMessage: ok
                ? `Tepat! Saat massa jenis cairan garam (${fluidDensity.toFixed(1)}) menyamai massa jenis benda (${objDensity.toFixed(1)}), benda melayang seimbang!`
                : `Saat ini benda masih ${stateLabel.split(' ')[0]}. Atur ρ cairan ke ≥ 1,2 g/cm³ dan samakan persis ρ benda = ρ cairan!`,
              successSpeech: 'Hukum Archimedes terbukti! Benda melayang tepat ketika massa jenis rata-rata benda sama dengan massa jenis zat cair!',
              misconceptionId: 'buoyancy_mass_vs_density_trap',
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

  if (physMode === 'lever_torque') {
    const torqueLeft = loadW * armB;
    const torqueRight = effortF * armK;
    const tilt = Math.max(-14, Math.min(14, (torqueRight - torqueLeft) * 0.06));
    const km = (armK / Math.max(0.5, armB)).toFixed(2);
    const balanced = Math.abs(torqueLeft - torqueRight) < 1;

    return (
      <div data-testid="wb-experiment-lever-lab" className="rounded-2xl border-2 bg-white/95 p-3.5 sm:p-4 shadow-xs space-y-3" style={{ borderColor: `${pal.ink}40` }}>
        <SandboxHeader badge="LAB PESAWAT SEDERHANA TUAS / TORSI" ink={pal.ink} solved={solved} locale={locale} onSkipContinue={onSkipContinue} />
        <div className="fz-handwriting-heading text-lg font-bold text-[#0F172A]">
          <MathText text={step.title || 'Seimbangkan Pengungkit: W × lb = F × lk'} active />
        </div>
        <svg viewBox="0 0 360 150" className="w-full h-[144px] rounded-2xl border border-[#CBD5E1] bg-[#F8FAFC]">
          {(() => {
            const fulcrumX = 80 + (armB / (armB + armK)) * 200;
            return (
              <>
                <polygon points={`${fulcrumX},100 ${fulcrumX - 16},136 ${fulcrumX + 16},136`} fill="#475569" />
                <g transform={`rotate(${tilt}, ${fulcrumX}, 100)`} style={{ transition: 'transform 220ms ease-out' }}>
                  <line x1={46} y1={100} x2={314} y2={100} stroke="#1E293B" strokeWidth={5} strokeLinecap="round" />
                  <rect x={50} y={64} width={54} height={34} rx={6} fill="#FEE2E2" stroke="#DC2626" strokeWidth={2} />
                  <text x={77} y={85} textAnchor="middle" fontSize="10.5" fontWeight="800" fill="#991B1B">W={loadW}N</text>
                  <rect x={256} y={64} width={54} height={34} rx={6} fill="#DCFCE7" stroke="#16A34A" strokeWidth={2} />
                  <text x={283} y={85} textAnchor="middle" fontSize="10.5" fontWeight="800" fill="#14532D">F={effortF}N</text>
                </g>
                <text x={180} y={24} textAnchor="middle" fontSize="10.5" fontWeight="800" fill="#0F172A">
                  W×lb = {torqueLeft} Nm {balanced ? '=' : '≠'} F×lk = {torqueRight} Nm · KM = {km}×
                </text>
              </>
            );
          })()}
        </svg>
        <div className="grid grid-cols-2 gap-2">
          <div className="rounded-xl bg-[#F8FAFC] border px-3 py-1.5">
            <div className="flex justify-between text-xs font-bold"><span>Lengan Kuasa lk:</span><span>{armK} m</span></div>
            <input type="range" min={2} max={8} step={1} value={armK} onChange={(e) => setArmK(Number(e.target.value))} className="w-full accent-[#15803D] cursor-pointer" />
          </div>
          <div className="rounded-xl bg-[#F8FAFC] border px-3 py-1.5">
            <div className="flex justify-between text-xs font-bold"><span>Gaya Kuasa F:</span><span>{effortF} N</span></div>
            <input type="range" min={20} max={120} step={10} value={effortF} onChange={(e) => setEffortF(Number(e.target.value))} className="w-full accent-[#0284C7] cursor-pointer" />
          </div>
        </div>
        <ExperimentMissionConsole
          stepId={step.id}
          competencyId="stem_phys_lever_torque"
          missionPrompt="Seimbangkan beban W = 120 N (lb = 2 m) dengan Keuntungan Mekanis KM ≥ 3× (artinya gaya F maksimal 40 N)!"
          currentTrialSnapshot={{ inputLabel: `lk=${armK}m, F=${effortF}N`, outputLabel: `${torqueRight}Nm`, xNum: armK, yNum: effortF }}
          evaluateMission={() => {
            const ok = balanced && Number(km) >= 3;
            return {
              ok,
              currentSummary: `W·lb=${torqueLeft} Nm vs F·lk=${torqueRight} Nm (KM=${km}×)`,
              expectedSummary: 'Seimbang 240 Nm dengan KM ≥ 3× (lk=6m, F=40N atau lk=8m, F=30N)',
              diagnosticMessage: ok
                ? `Seimbang & ringan! Dengan lengan kuasa ${armK} m (KM = ${km}×), beban 120 N cukup ditahan dengan gaya ${effortF} N!`
                : !balanced
                  ? `Pengungkit masih miring karena momen kiri (${torqueLeft} Nm) ≠ momen kanan (${torqueRight} Nm)!`
                  : `Sudah seimbang, tetapi Keuntungan Mekanis baru ${km}× (< 3×). Perpanjang lengan kuasa lk ke ≥ 6 m!`,
              successSpeech: 'Tepat sekali! Keseimbangan rotasi tercapai saat torsi kiri sama dengan torsi kanan!',
              misconceptionId: 'lever_arm_inverse_proportion_error',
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

  // Default: NEWTON II CART (`newton`)
  return (
    <div data-testid="wb-experiment-newton-lab" className="rounded-2xl border-2 bg-white/95 p-3.5 sm:p-4 shadow-xs space-y-3" style={{ borderColor: `${pal.ink}40` }}>
      <SandboxHeader badge="LINTASAN EKSPERIMEN GAYA NEWTON" ink={pal.ink} solved={solved} locale={locale} onSkipContinue={onSkipContinue} />
      <div className="fz-handwriting-heading text-lg font-bold text-[#0F172A]">
        <MathText text={step.title || 'Atur Gaya & Massa Beban, Lalu Uji Percepatan Target!'} active />
      </div>
      <svg viewBox="0 0 360 150" className="w-full h-[144px] rounded-2xl border border-[#CBD5E1] bg-gradient-to-b from-[#F8FAFC] to-[#E2E8F0]/55">
        <line x1={18} y1={120} x2={342} y2={120} stroke={hasFriction ? '#78350F' : '#38BDF8'} strokeWidth={4} strokeDasharray={hasFriction ? '6 3' : undefined} />
        <g transform={`translate(${36 + cartX}, 74)`}>
          <rect x={0} y={8} width={58} height={28} rx={7} fill="#2563EB" stroke="#1E3A8A" strokeWidth={2} />
          <rect x={12} y={-12} width={34} height={20} rx={4} fill="#F59E0B" stroke="#B45309" strokeWidth={1.8} />
          <text x={29} y={2} textAnchor="middle" fontSize="9.5" fontWeight="800" fill="#FFFFFF">{massKg} kg</text>
          <circle cx={14} cy={40} r={6} fill="#1E293B" />
          <circle cx={44} cy={40} r={6} fill="#1E293B" />
        </g>
        <rect x={228} y={12} width={120} height={36} rx={9} fill="#FFFFFF" stroke="#CBD5E1" />
        <text x={288} y={27} textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#64748B">PERCEPATAN (a = ΣF/m)</text>
        <text x={288} y={41} textAnchor="middle" fontSize="12" fontWeight="800" fill="#0F172A">{accel} m/s²</text>
      </svg>
      <div className="grid grid-cols-2 gap-2">
        <div className="rounded-xl bg-[#F8FAFC] border px-3 py-1.5">
          <div className="flex justify-between text-xs font-bold"><span>Gaya F:</span><span>{forceN} N</span></div>
          <input type="range" min={4} max={36} step={2} value={forceN} onChange={(e) => { setCartX(0); setForceN(Number(e.target.value)); }} className="w-full accent-[#16A34A] cursor-pointer" />
        </div>
        <div className="rounded-xl bg-[#F8FAFC] border px-3 py-1.5">
          <div className="flex justify-between text-xs font-bold"><span>Massa m:</span><span>{massKg} kg</span></div>
          <input type="range" min={1} max={10} step={1} value={massKg} onChange={(e) => { setCartX(0); setMassKg(Number(e.target.value)); }} className="w-full accent-[#D97706] cursor-pointer" />
        </div>
      </div>
      <div className="flex justify-between gap-2">
        <button type="button" onClick={() => setHasFriction((f) => !f)} className="px-3 py-1 rounded-xl text-xs font-bold border border-[#CBD5E1] bg-[#F8FAFC] cursor-pointer">
          {hasFriction ? 'Permukaan: Aspal Kasar' : 'Permukaan: Es Licin'}
        </button>
        <button type="button" data-testid="newton-launch-btn" onClick={() => { setCartX(0); setIsLaunching(true); }} className="px-3.5 py-1 rounded-xl text-xs font-extrabold bg-[#15803D] text-white cursor-pointer">
          ▶ Luncurkan Kereta
        </button>
      </div>
      <ExperimentMissionConsole
        stepId={step.id}
        competencyId="stem_phys_newton_second_law"
        missionPrompt={`Atur kombinasi Gaya (F) dan Massa (m) agar kereta tepat melesat dengan percepatan a = ${targetAccel} m/s²!`}
        currentTrialSnapshot={{ inputLabel: `F=${forceN}N, m=${massKg}kg`, outputLabel: `a=${accel} m/s²`, xNum: forceN, yNum: accel }}
        evaluateMission={() => {
          const ok = Math.abs(accel - targetAccel) < 0.05;
          return {
            ok,
            currentSummary: `ΣF=${netForce}N, m=${massKg}kg → a=${accel} m/s²`,
            expectedSummary: `a = ${targetAccel} m/s²`,
            diagnosticMessage: ok
              ? `Presisi! ΣF / m = ${netForce} / ${massKg} = ${accel} m/s²!`
              : `Percepatan saat ini ${accel} m/s² (belum ${targetAccel} m/s²). Gunakan a = ΣF / m (contoh: F = ${targetAccel * massKg} N untuk massa ${massKg} kg di es licin)!`,
            successSpeech: `Hukum II Newton terbukti! Percepatan sebanding dengan resultan gaya dan berbanding terbalik dengan massa benda!`,
            misconceptionId: 'newton_f_times_m_instead_of_div',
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
 * 2. ELECTRICITY: OHM + SERIES VS PARALLEL BULB UNPLUGGER (`circuit_ohm_live`)
 * ============================================================================ */
export const ElectricitySeriesParallelLab: React.FC<SandboxLabProps> = ({
  step,
  locale,
  isCompletedByStudent,
  onInteractionResult,
  onSkipContinue,
}) => {
  const pal = resolveStepPalette(step);
  const initTopology = String(step.sandboxParams?.topology || 'single') as 'single' | 'series' | 'parallel';
  const targetV = Number(step.sandboxParams?.targetV || 12);
  const targetR = Number(step.sandboxParams?.targetR || 4);
  const targetI = Number((targetV / Math.max(1, targetR)).toFixed(2));

  const [topology, setTopology] = useState<'single' | 'series' | 'parallel'>(initTopology);
  const [voltage, setVoltage] = useState<number>(6);
  const [resistance, setResistance] = useState<number>(targetR);
  const [bulb1Unplugged, setBulb1Unplugged] = useState<boolean>(false);
  const [phase, setPhase] = useState<number>(0);
  const [solvedLocal, setSolvedLocal] = useState<boolean>(false);
  const solved = isCompletedByStudent || solvedLocal;

  const rTotal = useMemo(() => {
    if (topology === 'single') return bulb1Unplugged ? Infinity : resistance;
    if (topology === 'series') return bulb1Unplugged ? Infinity : resistance * 2;
    return bulb1Unplugged ? resistance : resistance / 2;
  }, [topology, resistance, bulb1Unplugged]);

  const currentAmp = Number.isFinite(rTotal) ? Number((voltage / Math.max(0.5, rTotal)).toFixed(2)) : 0;

  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      setPhase((p) => (p + dt * currentAmp * 40) % 440);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [currentAmp]);

  const bulb1Lit = !bulb1Unplugged && currentAmp > 0;
  const bulb2Lit = topology === 'series' ? !bulb1Unplugged && currentAmp > 0 : currentAmp > 0;
  const glow = Math.min(1, currentAmp / 5);

  return (
    <div data-testid="wb-experiment-ohm-circuit-lab" className="rounded-2xl border-2 bg-white/95 p-3.5 sm:p-4 shadow-xs space-y-3" style={{ borderColor: `${pal.ink}40` }}>
      <SandboxHeader badge="LAB RANGKAIAN LISTRIK HIDUP" ink={pal.ink} solved={solved} locale={locale} onSkipContinue={onSkipContinue} />
      <div className="fz-handwriting-heading text-lg font-bold text-[#0F172A]">
        <MathText text={step.title || 'Lab Hukum Ohm, Rangkaian Seri & Paralel'} active />
      </div>

      <div className="flex flex-wrap gap-1.5">
        {([
          { id: 'single', label: '1 Lampu (Ohm)' },
          { id: 'series', label: '2 Lampu SERI' },
          { id: 'parallel', label: '2 Lampu PARALEL' },
        ] as const).map((t) => (
          <button
            key={t.id}
            type="button"
            data-testid={`circuit-mode-${t.id}`}
            onClick={() => {
              setTopology(t.id);
              setBulb1Unplugged(false);
            }}
            className={`px-2.5 py-1 rounded-xl text-xs font-extrabold border cursor-pointer ${
              topology === t.id ? 'bg-[#0F172A] text-white border-[#0F172A]' : 'bg-[#F8FAFC] text-[#334155] border-[#CBD5E1]'
            }`}
          >
            {t.label}
          </button>
        ))}
        {topology !== 'single' && (
          <button
            type="button"
            data-testid="circuit-unplug-bulb1-btn"
            onClick={() => setBulb1Unplugged((v) => !v)}
            className={`px-2.5 py-1 rounded-xl text-xs font-extrabold border cursor-pointer ${
              bulb1Unplugged ? 'bg-[#DC2626] text-white border-[#DC2626]' : 'bg-[#FEF3C7] text-[#92400E] border-[#F59E0B]'
            }`}
          >
            {bulb1Unplugged ? 'Pasang Lagi Lampu 1' : 'Eksperimen: Lepas Lampu 1!'}
          </button>
        )}
      </div>

      <svg viewBox="0 0 360 166" className="w-full h-[160px] rounded-2xl border border-[#CBD5E1] bg-[#0F172A]">
        <rect x={46} y={30} width={268} height={108} rx={18} fill="none" stroke="#475569" strokeWidth={5} />
        {currentAmp > 0 && (
          <rect x={46} y={30} width={268} height={108} rx={18} fill="none" stroke="#38BDF8" strokeWidth={3.2} strokeDasharray="6 16" strokeDashoffset={-phase} />
        )}
        {topology === 'parallel' && (
          <>
            <line x1={88} y1={84} x2={272} y2={84} stroke="#475569" strokeWidth={4.5} />
            {bulb2Lit && <line x1={88} y1={84} x2={272} y2={84} stroke="#38BDF8" strokeWidth={3} strokeDasharray="6 14" strokeDashoffset={-phase} />}
          </>
        )}
        <rect x={22} y={64} width={46} height={42} rx={8} fill="#1E293B" stroke="#F59E0B" strokeWidth={2} />
        <text x={45} y={81} textAnchor="middle" fontSize="9" fontWeight="800" fill="#FCD34D">BATERAI</text>
        <text x={45} y={96} textAnchor="middle" fontSize="11.5" fontWeight="800" fill="#FFFFFF">{voltage} V</text>

        <g transform={`translate(${topology === 'series' ? 142 : 180}, 30)`}>
          {bulb1Lit && <circle cx={0} cy={0} r={16 + glow * 14} fill="#FACC15" opacity={0.22 + glow * 0.4} />}
          <circle cx={0} cy={0} r={12.5} fill={bulb1Lit ? '#FEF08A' : '#334155'} stroke={bulb1Unplugged ? '#EF4444' : '#F59E0B'} strokeWidth={2} />
          <text x={0} y={4} textAnchor="middle" fontSize="9" fontWeight="800" fill={bulb1Lit ? '#78350F' : '#CBD5E1'}>{bulb1Unplugged ? '✕' : 'L1'}</text>
        </g>

        {topology !== 'single' && (
          <g transform={`translate(${topology === 'series' ? 218 : 180}, ${topology === 'series' ? 30 : 84})`}>
            {bulb2Lit && <circle cx={0} cy={0} r={16 + glow * 14} fill="#FACC15" opacity={0.22 + glow * 0.4} />}
            <circle cx={0} cy={0} r={12.5} fill={bulb2Lit ? '#FEF08A' : '#334155'} stroke="#F59E0B" strokeWidth={2} />
            <text x={0} y={4} textAnchor="middle" fontSize="9" fontWeight="800" fill={bulb2Lit ? '#78350F' : '#CBD5E1'}>L2</text>
          </g>
        )}

        <rect x={132} y={126} width={96} height={22} rx={6} fill="#FEF3C7" stroke="#D97706" strokeWidth={2} />
        <text x={180} y={141} textAnchor="middle" fontSize="10" fontWeight="800" fill="#78350F">Rtot = {Number.isFinite(rTotal) ? rTotal : '∞'} Ω</text>

        <rect x={282} y={62} width={66} height={46} rx={10} fill="#064E3B" stroke="#10B981" strokeWidth={2} />
        <text x={315} y={78} textAnchor="middle" fontSize="9" fontWeight="800" fill="#A7F3D0">ARUS (I)</text>
        <text x={315} y={96} textAnchor="middle" fontSize="13" fontWeight="800" fill="#FFFFFF">{currentAmp} A</text>
      </svg>

      <div className="grid grid-cols-2 gap-2">
        <div className="rounded-xl bg-[#F8FAFC] border px-3 py-1.5">
          <div className="flex justify-between text-xs font-bold"><span>Tegangan (V):</span><span className="text-[#B45309]">{voltage} V</span></div>
          <input data-testid="ohm-voltage-slider" type="range" min={2} max={24} step={2} value={voltage} onChange={(e) => setVoltage(Number(e.target.value))} className="w-full accent-[#D97706] cursor-pointer" />
        </div>
        <div className="rounded-xl bg-[#F8FAFC] border px-3 py-1.5">
          <div className="flex justify-between text-xs font-bold"><span>Hambatan (R):</span><span className="text-[#1D4ED8]">{resistance} Ω</span></div>
          <input data-testid="ohm-resistance-slider" type="range" min={1} max={12} step={1} value={resistance} onChange={(e) => setResistance(Number(e.target.value))} className="w-full accent-[#2563EB] cursor-pointer" />
        </div>
      </div>

      <ExperimentMissionConsole
        stepId={step.id}
        competencyId="stem_phys_electricity_ohm_circuits"
        missionPrompt={
          initTopology !== 'single'
            ? 'Aktifkan mode 2 Lampu PARALEL dan tekan "Lepas Lampu 1" untuk membuktikan Lampu 2 tetap menyala mandiri!'
            : `Atur Tegangan (V) dan Hambatan (R) hingga kuat arus mencapai tepat I = ${targetI} A!`
        }
        currentTrialSnapshot={{ inputLabel: `${topology} ${voltage}V/${resistance}Ω`, outputLabel: `I=${currentAmp}A`, xNum: voltage, yNum: currentAmp }}
        evaluateMission={() => {
          const ok = initTopology !== 'single' ? topology === 'parallel' && bulb1Unplugged && bulb2Lit : Math.abs(currentAmp - targetI) < 0.06;
          return {
            ok,
            currentSummary: `${topology.toUpperCase()} V=${voltage}V, Rtot=${Number.isFinite(rTotal) ? rTotal : '∞'}Ω → I=${currentAmp}A`,
            expectedSummary: initTopology !== 'single' ? 'Paralel + Lampu 1 dilepas + Lampu 2 menyala' : `I = ${targetI} A`,
            diagnosticMessage: ok
              ? initTopology !== 'single'
                ? 'Terbukti! Pada rangkaian Paralel tiap cabang mendapat tegangan baterai secara mandiri sehingga mencabut Lampu 1 tidak memadamkan Lampu 2!'
                : `Tepat! Sesuai Hukum Ohm I = V/R = ${voltage}/${rTotal} = ${currentAmp} A!`
              : initTopology !== 'single'
                ? 'Pilih tab "2 Lampu PARALEL" lalu tekan tombol "Eksperimen: Lepas Lampu 1!" terlebih dulu!'
                : `Kuat arus saat ini ${currentAmp} A (target ${targetI} A). Ingat I = V / R!`,
            successSpeech: 'Eksperimen rangkaian listrik terbukti akurat!',
            misconceptionId: 'series_parallel_current_confusion',
          };
        }}
        isSolved={solved}
        onSolvedChange={setSolvedLocal}
        onInteractionResult={onInteractionResult}
        locale={locale}
        xAxisLabel="Tegangan V"
        yAxisLabel="Arus I"
      />
    </div>
  );
};

/* ============================================================================
 * 3. OPTICS: LENS, MIRROR (CEKUNG/CEMBUNG) & RAINBOW PRISM + WAVE (`optics_wave_lab`)
 * ============================================================================ */
export const OpticsRayWaveLab: React.FC<SandboxLabProps> = ({
  step,
  locale,
  isCompletedByStudent,
  onInteractionResult,
  onSkipContinue,
}) => {
  const pal = resolveStepPalette(step);
  const initWaveMode = String(step.sandboxParams?.waveMode || 'lens_mirror_ray');
  const [subMode, setSubMode] = useState<'lens' | 'mirror' | 'prism' | 'wave'>(
    initWaveMode === 'transverse_wave'
      ? 'wave'
      : initWaveMode === 'prism_dispersion'
        ? 'prism'
        : initWaveMode === 'mirror_ray'
          ? 'mirror'
          : 'lens'
  );
  const [solvedLocal, setSolvedLocal] = useState(false);
  const solved = isCompletedByStudent || solvedLocal;

  const [converging, setConverging] = useState<boolean>(String(step.sandboxParams?.lensType || 'convex') !== 'concave');
  const focalAbs = Number(step.sandboxParams?.focalCm || 6);
  const [objDist, setObjDist] = useState<number>(Number(step.sandboxParams?.objDistCm || 15));
  const [prismIndex, setPrismIndex] = useState<number>(1.52);

  const [freqHz, setFreqHz] = useState<number>(2);
  const [ampCm, setAmpCm] = useState<number>(3);
  const [waveTick, setWaveTick] = useState<number>(0);

  useEffect(() => {
    if (subMode !== 'wave') return;
    let raf = 0;
    const t0 = performance.now();
    const run = (now: number) => {
      setWaveTick(((now - t0) / 1000) * freqHz * Math.PI * 2);
      raf = requestAnimationFrame(run);
    };
    raf = requestAnimationFrame(run);
    return () => cancelAnimationFrame(raf);
  }, [subMode, freqHz]);

  if (subMode === 'prism') {
    const spread = (prismIndex - 1.3) * 52;
    const RAINBOW = ['#EF4444', '#F97316', '#FACC15', '#22C55E', '#3B82F6', '#6366F1', '#A855F7'];
    return (
      <div data-testid="wb-experiment-optics-lab" className="rounded-2xl border-2 bg-white/95 p-3.5 sm:p-4 shadow-xs space-y-3" style={{ borderColor: `${pal.ink}40` }}>
        <SandboxHeader badge="LAB DISPERSI CAHAYA PRISMA PELANGI" ink={pal.ink} solved={solved} locale={locale} onSkipContinue={onSkipContinue} />
        <div className="fz-handwriting-heading text-lg font-bold text-[#0F172A]">
          <MathText text={step.title || 'Penguraian Cahaya Polikromatik Putih → Me-Ji-Ku-Hi-Bi-Ni-U'} active />
        </div>
        <svg viewBox="0 0 360 166" className="w-full h-[160px] rounded-2xl border border-[#CBD5E1] bg-[#090D16]">
          {/* White Incident Ray */}
          <line x1={20} y1={108} x2={146} y2={78} stroke="#FFFFFF" strokeWidth={4} />
          {/* Glass Prism */}
          <polygon points="180,26 122,136 238,136" fill="rgba(186,230,253,0.22)" stroke="#7DD3FC" strokeWidth={2.2} />
          {/* 7 Dispersed Monochromatic Rays (Red bends least, Violet bends most!) */}
          {RAINBOW.map((col, idx) => (
            <line key={col} x1={206} y1={82 + idx * 1.6} x2={342} y2={78 + spread * 0.4 + idx * (spread * 0.22)} stroke={col} strokeWidth={2.6} />
          ))}
          <text x={180} y={156} textAnchor="middle" fontSize="9.5" fontWeight="800" fill="#F8FAFC">
            Merah (λ panjang, deviasi terkecil) · Ungu (λ pendek, deviasi terbesar!)
          </text>
        </svg>
        <div className="rounded-xl bg-[#F8FAFC] border px-3 py-1.5">
          <div className="flex justify-between text-xs font-bold"><span>Indeks Bias Prisma (n):</span><span>{prismIndex.toFixed(2)}</span></div>
          <input type="range" min={1.35} max={1.75} step={0.05} value={prismIndex} onChange={(e) => setPrismIndex(Number(e.target.value))} className="w-full accent-[#7C3AED] cursor-pointer" />
        </div>
        <ExperimentMissionConsole
          stepId={step.id}
          competencyId="stem_phys_optics_dispersion"
          missionPrompt="Naikkan indeks bias kaca prisma ke bahan kaca flinta rapat (n ≥ 1,65) agar sudut tebaran spektrum pelangi terbuka lebar!"
          currentTrialSnapshot={{ inputLabel: `n=${prismIndex.toFixed(2)}`, outputLabel: `Δθ=${spread.toFixed(1)}°`, xNum: prismIndex, yNum: spread }}
          evaluateMission={() => {
            const ok = prismIndex >= 1.65;
            return {
              ok,
              currentSummary: `Indeks bias n = ${prismIndex.toFixed(2)}`,
              expectedSummary: 'n ≥ 1,65 (Kaca Flinta)',
              diagnosticMessage: ok
                ? 'Terbukti! Semakin besar indeks bias prisma, perbedaan sudut deviasi antara sinar Merah dan Ungu makin lebar!'
                : `Indeks bias baru ${prismIndex.toFixed(2)}. Geser ke ≥ 1,65 untuk mengamati dispersi sudut lebar!`,
              successSpeech: 'Tepat! Sinar ungu memiliki panjang gelombang terpendek sehingga dibelokkan paling tajam oleh prisma!',
              misconceptionId: 'prism_red_bends_most_myth',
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

  if (subMode === 'wave') {
    const waveSpeed = 12;
    const lambda = Number((waveSpeed / Math.max(0.5, freqHz)).toFixed(2));
    const pts: string[] = [];
    for (let x = 20; x <= 340; x += 4) {
      const u = (x - 20) / 320;
      const y = 80 - Math.sin(u * freqHz * Math.PI * 2 - waveTick) * (ampCm * 10);
      pts.push(`${x},${y.toFixed(1)}`);
    }
    return (
      <div data-testid="wb-experiment-wave-lab" className="rounded-2xl border-2 bg-white/95 p-3.5 sm:p-4 shadow-xs space-y-3" style={{ borderColor: `${pal.ink}40` }}>
        <SandboxHeader badge="LAB GELOMBANG & BUNYI (v = λ × f)" ink={pal.ink} solved={solved} locale={locale} onSkipContinue={onSkipContinue} />
        <svg viewBox="0 0 360 156" className="w-full h-[150px] rounded-2xl border border-[#CBD5E1] bg-[#0F172A]">
          <line x1={20} y1={80} x2={340} y2={80} stroke="#475569" strokeDasharray="4 4" />
          <polyline points={pts.join(' ')} fill="none" stroke="#2DD4BF" strokeWidth={3.2} />
          <text x={24} y={24} fontSize="10.5" fontWeight="800" fill="#FDE68A">f = {freqHz} Hz · A = {ampCm} cm · λ = {lambda} m (v = {waveSpeed} m/s)</text>
        </svg>
        <div className="grid grid-cols-2 gap-2">
          <div className="rounded-xl bg-[#F8FAFC] border px-3 py-1.5">
            <div className="flex justify-between text-xs font-bold"><span>Frekuensi f:</span><span>{freqHz} Hz</span></div>
            <input type="range" min={1} max={6} step={0.5} value={freqHz} onChange={(e) => setFreqHz(Number(e.target.value))} className="w-full accent-[#0D9488] cursor-pointer" />
          </div>
          <div className="rounded-xl bg-[#F8FAFC] border px-3 py-1.5">
            <div className="flex justify-between text-xs font-bold"><span>Amplitudo A:</span><span>{ampCm} cm</span></div>
            <input type="range" min={1} max={5} step={0.5} value={ampCm} onChange={(e) => setAmpCm(Number(e.target.value))} className="w-full accent-[#D97706] cursor-pointer" />
          </div>
        </div>
        <ExperimentMissionConsole
          stepId={step.id}
          competencyId="stem_phys_waves_sound"
          missionPrompt="Pada cepat rambat medium v = 12 m/s, atur frekuensi gelombang agar panjang satu gelombang tepat λ = 3 m!"
          currentTrialSnapshot={{ inputLabel: `f=${freqHz}Hz`, outputLabel: `λ=${lambda}m`, xNum: freqHz, yNum: lambda }}
          evaluateMission={() => {
            const ok = Math.abs(lambda - 3) < 0.05;
            return {
              ok,
              currentSummary: `f = ${freqHz} Hz → λ = 12 / ${freqHz} = ${lambda} m`,
              expectedSummary: 'λ = 3 m (saat f = 4 Hz)',
              diagnosticMessage: ok
                ? 'Tepat! λ = v / f = 12 / 4 = 3 meter!'
                : `Panjang gelombang saat ini ${lambda} m (target 3 m). Gunakan λ = v / f = 12 / f!`,
              successSpeech: 'Akurat! Pada medium yang sama, frekuensi berbanding terbalik dengan panjang gelombang!',
              misconceptionId: 'wave_speed_frequency_confusion',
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

  // Optical Bench: Supports BOTH Lens (Refraction to right when s'>0) AND Spherical Mirror (Reflection back to left when s'>0!)
  const isMirror = subMode === 'mirror';
  const fSigned = converging ? focalAbs : -focalAbs;
  const denom = objDist - fSigned;
  const sPrime = Math.abs(denom) < 0.15 ? Infinity : (objDist * fSigned) / denom;
  const mag = Number.isFinite(sPrime) ? -sPrime / objDist : Infinity;
  const cx = 180;
  const cy = 90;
  const pxPerCm = 6.8;
  const objX = cx - objDist * pxPerCm;
  const objH = 32;
  // Crucial physical distinction: for a MIRROR, real image (s' > 0) forms IN FRONT (left of mirror, cx - sPrime)! For a LENS, real image forms BEHIND (cx + sPrime)!
  const rawImgX = isMirror ? cx - sPrime * pxPerCm : cx + sPrime * pxPerCm;
  const imgX = Number.isFinite(sPrime) ? Math.max(12, Math.min(348, rawImgX)) : 350;
  const imgH = Number.isFinite(mag) ? Math.max(-64, Math.min(64, objH * mag)) : 0;

  const natureText = !Number.isFinite(sPrime)
    ? 'Bayangan di Tak Hingga (Sinar Sejajar!)'
    : sPrime > 0
      ? `NYATA · TERBALIK · ${Math.abs(mag) > 1.05 ? 'DIPERBESAR' : Math.abs(mag) < 0.95 ? 'DIPERKECIL' : 'SAMA BESAR'} (s' = ${sPrime.toFixed(1)} cm)`
      : `MAYA · TEGAK · ${Math.abs(mag) > 1.02 ? 'DIPERBESAR' : 'DIPERKECIL'} (s' = ${sPrime.toFixed(1)} cm)`;

  return (
    <div data-testid="wb-experiment-optics-lab" className="rounded-2xl border-2 bg-white/95 p-3.5 sm:p-4 shadow-xs space-y-3" style={{ borderColor: `${pal.ink}40` }}>
      <SandboxHeader badge={isMirror ? 'MEJA OPTIK CERMIN CEKUNG & CEMBUNG' : 'MEJA OPTIK LENSA CEMBUNG & CEKUNG'} ink={pal.ink} solved={solved} locale={locale} onSkipContinue={onSkipContinue} />
      <div className="flex flex-wrap gap-1">
        <button type="button" onClick={() => setSubMode('lens')} className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold border cursor-pointer ${subMode === 'lens' ? 'bg-[#0F172A] text-white' : 'bg-[#F8FAFC]'}`}>Lensa</button>
        <button type="button" onClick={() => setSubMode('mirror')} className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold border cursor-pointer ${subMode === 'mirror' ? 'bg-[#0F172A] text-white' : 'bg-[#F8FAFC]'}`}>Cermin</button>
        <button type="button" onClick={() => setSubMode('prism')} className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold border cursor-pointer bg-[#F8FAFC]`}>Prisma</button>
        <button type="button" onClick={() => setConverging((c) => !c)} className="px-2.5 py-1 rounded-lg text-[11px] font-extrabold bg-[#EFF6FF] text-[#1D4ED8] border border-[#93C5FD] cursor-pointer">
          {isMirror ? (converging ? 'Cermin Cekung (+f)' : 'Cermin Cembung (-f)') : (converging ? 'Lensa Cembung (+f)' : 'Lensa Cekung (-f)')}
        </button>
      </div>

      <svg viewBox="0 0 360 176" className="w-full h-[168px] rounded-2xl border border-[#CBD5E1] bg-[#0F172A]">
        <line x1={8} y1={cy} x2={352} y2={cy} stroke="#64748B" strokeWidth={1.5} />
        {isMirror ? (
          <path d={converging ? 'M 174 26 Q 188 90 174 154' : 'M 186 26 Q 172 90 186 154'} fill="none" stroke="#E2E8F0" strokeWidth={4} />
        ) : (
          <ellipse cx={cx} cy={cy} rx={converging ? 9 : 5} ry={62} fill="#38BDF8" fillOpacity={0.32} stroke="#7DD3FC" strokeWidth={2} />
        )}
        {[-2, -1, 1, 2].map((k) => (
          <g key={k}>
            <circle cx={cx + k * focalAbs * pxPerCm} cy={cy} r={2.8} fill="#FBBF24" />
            <text x={cx + k * focalAbs * pxPerCm} y={cy + 13} textAnchor="middle" fontSize="8" fontWeight="800" fill="#FDE68A">{Math.abs(k) === 2 ? '2F' : 'F'}</text>
          </g>
        ))}
        <line x1={objX} y1={cy} x2={objX} y2={cy - objH} stroke="#4ADE80" strokeWidth={3.2} />
        <circle cx={objX} cy={cy - objH} r={4} fill="#4ADE80" />
        <line x1={objX} y1={cy - objH} x2={cx} y2={cy - objH} stroke="#FACC15" strokeWidth={1.5} />
        {Number.isFinite(sPrime) && (
          <>
            <line x1={cx} y1={cy - objH} x2={imgX} y2={cy - imgH} stroke="#FACC15" strokeWidth={1.5} strokeDasharray={sPrime < 0 ? '4 3' : undefined} />
            <line x1={imgX} y1={cy} x2={imgX} y2={cy - imgH} stroke="#F472B6" strokeWidth={3.2} strokeDasharray={sPrime < 0 ? '4 2' : undefined} />
            <circle cx={imgX} cy={cy - imgH} r={4} fill="#F472B6" />
          </>
        )}
        <text x={180} y={168} textAnchor="middle" fontSize="9.5" fontWeight="800" fill="#F8FAFC">{natureText}</text>
      </svg>

      <div className="rounded-xl bg-[#F8FAFC] border px-3 py-1.5">
        <div className="flex justify-between text-xs font-bold">
          <span>Jarak Benda (s):</span>
          <span className="text-[#0284C7]">{objDist} cm (f = {fSigned} cm · M = {Number.isFinite(mag) ? `${Math.abs(mag).toFixed(2)}×` : '∞'})</span>
        </div>
        <input data-testid="optics-object-slider" type="range" min={3} max={22} step={1} value={objDist} onChange={(e) => setObjDist(Number(e.target.value))} className="w-full accent-[#0284C7] cursor-pointer" />
      </div>

      <ExperimentMissionConsole
        stepId={step.id}
        competencyId="stem_phys_geometric_optics"
        missionPrompt={`Geser benda pada sistem konvergen (+f = ${focalAbs} cm) agar terbentuk bayangan MAYA, TEGAK, DIPERBESAR (prinsip kaca pembesar Lup: s < f)!`}
        currentTrialSnapshot={{ inputLabel: `s=${objDist}cm`, outputLabel: Number.isFinite(sPrime) ? `s'=${sPrime.toFixed(1)}` : '∞', xNum: objDist, yNum: Number.isFinite(sPrime) ? sPrime : 0 }}
        evaluateMission={() => {
          const ok = converging && sPrime < 0 && Math.abs(mag) > 1.05;
          return {
            ok,
            currentSummary: `s = ${objDist} cm → ${natureText}`,
            expectedSummary: `Ruang I (s < ${focalAbs} cm) → MAYA, TEGAK, DIPERBESAR`,
            diagnosticMessage: ok
              ? `Tepat sekali! Saat benda diletakkan di Ruang I (s = ${objDist} cm < f = ${focalAbs} cm), sinar menyebar sehingga mata melihat bayangan Maya, Tegak, dan Diperbesar ${Math.abs(mag).toFixed(1)}×!`
              : `Saat ini bayangan bersifat ${natureText.split('(')[0].trim()}. Geser benda lebih dekat ke alat optik hingga s < ${focalAbs} cm pada mode Konvergen (+f)!`,
            successSpeech: 'Prinsip kaca pembesar Lup terbukti! Benda di antara titik pusat optik dan titik fokus menghasilkan bayangan maya, tegak, dan diperbesar!',
            misconceptionId: 'optics_focal_zone_inversion_error',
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
 * 4. THERMODYNAMICS: PHASE-CHANGE HEATING CURVE (`thermo_matter_lab`)
 * ============================================================================ */
export const ThermoPhaseGasLab: React.FC<SandboxLabProps> = ({
  step,
  locale,
  isCompletedByStudent,
  onInteractionResult,
  onSkipContinue,
}) => {
  const pal = resolveStepPalette(step);
  const [heatKcal, setHeatKcal] = useState<number>(10);
  const [solvedLocal, setSolvedLocal] = useState(false);
  const solved = isCompletedByStudent || solvedLocal;

  const { tempC, phaseName, formulaTag } = useMemo(() => {
    if (heatKcal < 20) return { tempC: Math.round(-20 + heatKcal), phaseName: 'Padat (Es Memanas)', formulaTag: 'Q = m · c_es · ΔT' };
    if (heatKcal <= 60) return { tempC: 0, phaseName: 'Melebur (Es → Air, Suhu Tetap 0°C!)', formulaTag: 'Q = m · L (Kalor Lebur)' };
    if (heatKcal < 110) return { tempC: Math.round(((heatKcal - 60) / 50) * 100), phaseName: 'Cair (Air Memanas)', formulaTag: 'Q = m · c_air · ΔT' };
    if (heatKcal <= 145) return { tempC: 100, phaseName: 'Mendidih (Air → Uap, Suhu Tetap 100°C!)', formulaTag: 'Q = m · U (Kalor Uap)' };
    return { tempC: Math.round(100 + (heatKcal - 145) * 2), phaseName: 'Gas (Uap Air Panas)', formulaTag: 'Q = m · c_uap · ΔT' };
  }, [heatKcal]);

  const dotX = 36 + (heatKcal / 160) * 176;
  const dotY = 142 - ((tempC + 20) / 150) * 114;

  return (
    <div data-testid="wb-experiment-thermo-lab" className="rounded-2xl border-2 bg-white/95 p-3.5 sm:p-4 shadow-xs space-y-3" style={{ borderColor: `${pal.ink}40` }}>
      <SandboxHeader badge="LAB KALOR & GRAFIK PERUBAHAN WUJUD" ink={pal.ink} solved={solved} locale={locale} onSkipContinue={onSkipContinue} />
      <svg viewBox="0 0 360 164" className="w-full h-[158px] rounded-2xl border border-[#CBD5E1] bg-[#FFFDF9]">
        <line x1={36} y1={18} x2={36} y2={148} stroke="#475569" strokeWidth={1.8} />
        <line x1={36} y1={148} x2={220} y2={148} stroke="#475569" strokeWidth={1.8} />
        <polyline points="36,142 58,126.8 102,126.8 157,50.8 195.5,50.8 212,28" fill="none" stroke="#CBD5E1" strokeWidth={3} />
        <circle cx={dotX} cy={dotY} r={6.5} fill="#EF4444" stroke="#FFFFFF" strokeWidth={2} />
        <rect x={242} y={36} width={96} height={92} rx={10} fill="#EFF6FF" stroke="#334155" strokeWidth={2.5} />
        {Array.from({ length: 9 }).map((_, idx) => {
          const spread = heatKcal > 110 ? 25 : heatKcal > 50 ? 18 : 13;
          const baseY = heatKcal > 125 ? 50 : 84;
          return <circle key={idx} cx={266 + (idx % 3) * spread} cy={baseY + Math.floor(idx / 3) * (heatKcal > 125 ? 20 : 13)} r={5} fill={tempC <= 0 ? '#38BDF8' : tempC >= 100 ? '#FB7185' : '#2563EB'} />;
        })}
        <text x={290} y={148} textAnchor="middle" fontSize="10.5" fontWeight="800" fill="#B91C1C">{tempC}°C</text>
      </svg>
      <div className="rounded-xl bg-[#FEF2F2] border border-[#FECACA] px-3 py-1.5 space-y-1">
        <div className="flex justify-between text-xs font-extrabold text-[#991B1B]"><span>{phaseName}</span><span>{formulaTag}</span></div>
        <input data-testid="thermo-heat-slider" type="range" min={0} max={160} step={5} value={heatKcal} onChange={(e) => setHeatKcal(Number(e.target.value))} className="w-full accent-[#DC2626] cursor-pointer" />
      </div>
      <ExperimentMissionConsole
        stepId={step.id}
        competencyId="stem_phys_heat_phase_change"
        missionPrompt="Tempatkan pemanas tepat pada dataran Kalor Laten Uap (saat air mendidih menjadi uap pada suhu konstan 100°C, Q antara 115–140 kkal)!"
        currentTrialSnapshot={{ inputLabel: `Q=${heatKcal}kkal`, outputLabel: `${tempC}°C`, xNum: heatKcal, yNum: tempC }}
        evaluateMission={() => {
          const ok = heatKcal >= 110 && heatKcal <= 145;
          return {
            ok,
            currentSummary: `Q=${heatKcal} kkal, T=${tempC}°C (${phaseName})`,
            expectedSummary: 'Fase Mendidih Laten 100°C (Q = m·U)',
            diagnosticMessage: ok
              ? 'Tepat! Pada segmen mendatar 100°C ini, seluruh kalor dipakai memutus gaya tarik antarmolekul air menjadi uap (Q = m·U) sehingga suhu tidak naik!'
              : `Saat ini berada di fase "${phaseName}". Geser ke garis mendatar atas tepat saat air mendidih di 100°C!`,
            successSpeech: 'Tepat sekali! Selama perubahan wujud berlangsung, suhu zat tetap konstan karena kalor bekerja sebagai kalor laten!',
            misconceptionId: 'boiling_temperature_keeps_rising_myth',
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
 * 5. CHEMISTRY: BOHR ATOM & ION BUILDER (`chem_atom_bohr`)
 * ============================================================================ */
const ELEMENTS_1_20 = [
  { z: 1, sym: 'H', name: 'Hidrogen' }, { z: 2, sym: 'He', name: 'Helium' }, { z: 3, sym: 'Li', name: 'Litium' },
  { z: 4, sym: 'Be', name: 'Berilium' }, { z: 5, sym: 'B', name: 'Boron' }, { z: 6, sym: 'C', name: 'Karbon' },
  { z: 7, sym: 'N', name: 'Nitrogen' }, { z: 8, sym: 'O', name: 'Oksigen' }, { z: 9, sym: 'F', name: 'Fluorin' },
  { z: 10, sym: 'Ne', name: 'Neon' }, { z: 11, sym: 'Na', name: 'Natrium' }, { z: 12, sym: 'Mg', name: 'Magnesium' },
  { z: 13, sym: 'Al', name: 'Aluminium' }, { z: 14, sym: 'Si', name: 'Silikon' }, { z: 15, sym: 'P', name: 'Fosfor' },
  { z: 16, sym: 'S', name: 'Belerang' }, { z: 17, sym: 'Cl', name: 'Klorin' }, { z: 18, sym: 'Ar', name: 'Argon' },
  { z: 19, sym: 'K', name: 'Kalium' }, { z: 20, sym: 'Ca', name: 'Kalsium' },
];

export const ChemAtomBohrBuilder: React.FC<SandboxLabProps> = ({
  step,
  locale,
  isCompletedByStudent,
  onInteractionResult,
  onSkipContinue,
}) => {
  const pal = resolveStepPalette(step);
  const targetZ = Math.max(1, Math.min(20, Number(step.sandboxParams?.protons || 8)));
  // Start with neutral Carbon (6) or off-ion so student actively builds target element/ion!
  const [protons, setProtons] = useState<number>(targetZ);
  const [neutrons, setNeutrons] = useState<number>(Number(step.sandboxParams?.neutrons || targetZ));
  const [electrons, setElectrons] = useState<number>(targetZ);
  const [solvedLocal, setSolvedLocal] = useState(false);
  const solved = isCompletedByStudent || solvedLocal;

  const elem = ELEMENTS_1_20[protons - 1] || ELEMENTS_1_20[5];
  const massA = protons + neutrons;
  const charge = protons - electrons;

  const shells = useMemo(() => {
    const caps = [2, 8, 8, 2];
    let rem = electrons;
    return caps.map((cap) => {
      const n = Math.min(cap, Math.max(0, rem));
      rem -= n;
      return n;
    }).filter((n) => n > 0);
  }, [electrons]);

  const valence = shells.length > 0 ? shells[shells.length - 1] : 0;
  // Target: reach noble-gas octet/duplet ion stability OR exact target ion!
  const targetElectrons = targetZ <= 4 ? 2 : targetZ >= 15 || (targetZ >= 7 && targetZ <= 9) ? (targetZ <= 9 ? 10 : 18) : targetZ >= 11 && targetZ <= 13 ? 10 : targetZ;
  const targetChargeDesc =
    targetElectrons === targetZ
      ? `atom netral ${elem.name} (Z=${targetZ}, e⁻=${targetZ})`
      : `ion oktet stabil dari ${ELEMENTS_1_20[targetZ - 1]?.name} (Z=${targetZ} proton, ubah elektron menjadi ${targetElectrons} e⁻ agar kulit terluar penuh 8!)`;

  return (
    <div data-testid="wb-experiment-atom-bohr-lab" className="rounded-2xl border-2 bg-white/95 p-3.5 sm:p-4 shadow-xs space-y-3" style={{ borderColor: `${pal.ink}40` }}>
      <SandboxHeader badge="LAB PERAKIT ATOM BOHR & ION" ink={pal.ink} solved={solved} locale={locale} onSkipContinue={onSkipContinue} />
      <svg viewBox="0 0 360 176" className="w-full h-[170px] rounded-2xl border border-[#CBD5E1] bg-[#0F172A]">
        {[30, 50, 70, 84].slice(0, Math.max(1, shells.length)).map((r, sIdx) => {
          const count = shells[sIdx] || 0;
          return (
            <g key={r}>
              <circle cx={116} cy={88} r={r} fill="none" stroke="#334155" strokeWidth={1.4} strokeDasharray="3 3" />
              {Array.from({ length: count }).map((_, eIdx) => {
                const ang = (eIdx / Math.max(1, count)) * Math.PI * 2 - Math.PI / 2;
                return <circle key={eIdx} cx={116 + Math.cos(ang) * r} cy={88 + Math.sin(ang) * r} r={4} fill={sIdx === shells.length - 1 ? '#38BDF8' : '#94A3B8'} />;
              })}
            </g>
          );
        })}
        <circle cx={116} cy={88} r={15} fill="#EF4444" stroke="#FCA5A5" strokeWidth={2} />
        <text x={116} y={92} textAnchor="middle" fontSize="9.5" fontWeight="800" fill="#FFFFFF">{protons}p⁺</text>

        <rect x={224} y={18} width={120} height={140} rx={12} fill="#1E293B" stroke="#38BDF8" strokeWidth={2} />
        <text x={240} y={42} fontSize="12" fontWeight="800" fill="#FDE68A">{massA}</text>
        <text x={240} y={92} fontSize="12" fontWeight="800" fill="#F87171">{protons}</text>
        <text x={284} y={80} textAnchor="middle" fontSize="32" fontWeight="900" fill="#FFFFFF">{elem.sym}</text>
        {charge !== 0 && <text x={318} y={48} fontSize="12" fontWeight="800" fill="#4ADE80">{charge > 0 ? `${charge}+` : `${Math.abs(charge)}-`}</text>}
        <text x={284} y={110} textAnchor="middle" fontSize="11" fontWeight="800" fill="#38BDF8">{elem.name}</text>
        <text x={284} y={128} textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#CBD5E1">Kulit: {shells.join('-')} (Val: {valence})</text>
        <text x={284} y={146} textAnchor="middle" fontSize="9.5" fontWeight="800" fill={charge === 0 ? '#4ADE80' : '#FBBF24'}>
          {charge === 0 ? 'Atom Netral' : charge > 0 ? `Kation (+${charge})` : `Anion (${charge})`}
        </text>
      </svg>

      <div className="grid grid-cols-3 gap-2 text-center">
        {[
          { label: 'Proton (Z)', val: protons, color: '#DC2626', set: (v: number) => setProtons(Math.max(1, Math.min(20, v))) },
          { label: 'Neutron (n⁰)', val: neutrons, color: '#475569', set: (v: number) => setNeutrons(Math.max(0, Math.min(24, v))) },
          { label: 'Elektron (e⁻)', val: electrons, color: '#0284C7', set: (v: number) => setElectrons(Math.max(1, Math.min(20, v))) },
        ].map((ctrl) => (
          <div key={ctrl.label} className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-2 space-y-1">
            <div className="text-[10px] font-extrabold" style={{ color: ctrl.color }}>{ctrl.label}</div>
            <div className="flex items-center justify-center gap-1.5">
              <button type="button" onClick={() => ctrl.set(ctrl.val - 1)} className="w-6 h-6 rounded-md bg-white border border-[#CBD5E1] font-extrabold cursor-pointer">-</button>
              <span className="text-sm font-extrabold min-w-[20px]">{ctrl.val}</span>
              <button type="button" data-testid={`atom-inc-${ctrl.label.slice(0, 4).toLowerCase()}`} onClick={() => ctrl.set(ctrl.val + 1)} className="w-6 h-6 rounded-md bg-white border border-[#CBD5E1] font-extrabold cursor-pointer">+</button>
            </div>
          </div>
        ))}
      </div>

      <ExperimentMissionConsole
        stepId={step.id}
        competencyId="stem_chem_atomic_structure"
        missionPrompt={`Rakit ${targetChargeDesc} (JANGAN ubah jumlah Proton Z=${targetZ} karena mengubah proton akan mengganti jenis unsurnya!)`}
        currentTrialSnapshot={{ inputLabel: `Z=${protons}, e⁻=${electrons}`, outputLabel: `${elem.sym}(q=${charge})`, xNum: electrons, yNum: charge }}
        evaluateMission={() => {
          const ok = protons === targetZ && electrons === targetElectrons;
          return {
            ok,
            currentSummary: `${elem.sym} (Z=${protons}, e⁻=${electrons}, muatan=${charge})`,
            expectedSummary: `Z=${targetZ}, e⁻=${targetElectrons}`,
            diagnosticMessage: ok
              ? `Stabil sempurna! Dengan Z = ${targetZ} proton dan ${electrons} elektron (konfigurasi ${shells.join('-')}), tercapai kestabilan kulit penuh!`
              : protons !== targetZ
                ? `Hati-hati! Kamu mengubah Proton menjadi ${protons} (${elem.name}). Kembalikan Proton ke Z = ${targetZ}, lalu sesuaikan Elektronnya saja!`
                : `Elektron saat ini ${electrons} (valensi ${valence}). Sesuaikan jumlah Elektron menjadi ${targetElectrons} agar mencapai oktet/duplet stabil!`,
            successSpeech: 'Tepat sekali! Ion terbentuk hanya dari pelepasan atau penangkapan elektron, sedangkan proton di inti tidak pernah berubah!',
            misconceptionId: 'ion_changes_proton_count_trap',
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
 * 6. CHEMISTRY: EQUATION BALANCER (`chem_reaction_balancer`)
 * ============================================================================ */
const REACTION_PRESETS = [
  { key: 'water', label: 'H₂ + O₂ → H₂O', reactants: [{ formula: 'H₂', atoms: { H: 2 } }, { formula: 'O₂', atoms: { O: 2 } }], products: [{ formula: 'H₂O', atoms: { H: 2, O: 1 } }] },
  { key: 'ammonia', label: 'N₂ + H₂ → NH₃', reactants: [{ formula: 'N₂', atoms: { N: 2 } }, { formula: 'H₂', atoms: { H: 2 } }], products: [{ formula: 'NH₃', atoms: { N: 1, H: 3 } }] },
  { key: 'methane', label: 'CH₄ + O₂ → CO₂ + H₂O', reactants: [{ formula: 'CH₄', atoms: { C: 1, H: 4 } }, { formula: 'O₂', atoms: { O: 2 } }], products: [{ formula: 'CO₂', atoms: { C: 1, O: 2 } }, { formula: 'H₂O', atoms: { H: 2, O: 1 } }] },
];

export const ChemEquationBalancerLab: React.FC<SandboxLabProps> = ({
  step,
  locale,
  isCompletedByStudent,
  onInteractionResult,
  onSkipContinue,
}) => {
  const pal = resolveStepPalette(step);
  const initRxKey = String(step.sandboxParams?.reactionKey || 'water');
  const [rxKey, setRxKey] = useState<string>(REACTION_PRESETS.some((r) => r.key === initRxKey) ? initRxKey : 'water');
  const rx = useMemo(() => REACTION_PRESETS.find((r) => r.key === rxKey) || REACTION_PRESETS[0], [rxKey]);

  const [rCoefs, setRCoefs] = useState<number[]>([1, 1]);
  const [pCoefs, setPCoefs] = useState<number[]>([1, 1]);
  const [solvedLocal, setSolvedLocal] = useState(false);
  const solved = isCompletedByStudent || solvedLocal;

  const atomBalance = useMemo(() => {
    const elements = Array.from(new Set([...rx.reactants.flatMap((m) => Object.keys(m.atoms)), ...rx.products.flatMap((m) => Object.keys(m.atoms))]));
    return elements.map((el) => {
      const left = rx.reactants.reduce((s, m, i) => s + (m.atoms[el] || 0) * (rCoefs[i] || 1), 0);
      const right = rx.products.reduce((s, m, i) => s + (m.atoms[el] || 0) * (pCoefs[i] || 1), 0);
      return { el, left, right, ok: left === right && left > 0 };
    });
  }, [rx, rCoefs, pCoefs]);

  const isBalanced = atomBalance.every((a) => a.ok);

  return (
    <div data-testid="wb-experiment-chem-balancer-lab" className="rounded-2xl border-2 bg-white/95 p-3.5 sm:p-4 shadow-xs space-y-3" style={{ borderColor: `${pal.ink}40` }}>
      <SandboxHeader badge="LAB PENYETARAAN REAKSI KIMIA" ink={pal.ink} solved={solved || isBalanced} solvedLabel="Reaksi Setara!" locale={locale} onSkipContinue={onSkipContinue} />
      <div className="flex flex-wrap gap-1.5">
        {REACTION_PRESETS.map((p) => (
          <button key={p.key} type="button" onClick={() => { setRxKey(p.key); setRCoefs([1, 1]); setPCoefs([1, 1]); }} className={`px-2.5 py-1 rounded-xl text-[11px] font-extrabold border cursor-pointer ${rxKey === p.key ? 'bg-[#0F172A] text-white' : 'bg-[#F8FAFC]'}`}>
            {p.label}
          </button>
        ))}
      </div>

      <div className="rounded-2xl border border-[#CBD5E1] bg-[#F8FAFC] p-3 flex flex-wrap items-center justify-center gap-2">
        {rx.reactants.map((m, idx) => (
          <React.Fragment key={`r-${m.formula}`}>
            {idx > 0 && <span className="font-extrabold text-[#64748B]">+</span>}
            <div className="flex items-center gap-1 bg-white px-2.5 py-1.5 rounded-xl border border-[#93C5FD]">
              <button type="button" onClick={() => setRCoefs((c) => c.map((v, i) => (i === idx ? Math.max(1, v - 1) : v)))} className="w-5 h-5 rounded-sm bg-[#EFF6FF] font-extrabold text-xs cursor-pointer">-</button>
              <span className="font-extrabold text-sm text-[#1D4ED8] min-w-[16px] text-center">{rCoefs[idx] || 1}</span>
              <button type="button" data-testid={`chem-r-inc-${idx}`} onClick={() => setRCoefs((c) => c.map((v, i) => (i === idx ? Math.min(6, v + 1) : v)))} className="w-5 h-5 rounded-sm bg-[#EFF6FF] font-extrabold text-xs cursor-pointer">+</button>
              <span className="font-extrabold text-sm text-[#0F172A] ml-0.5">{m.formula}</span>
            </div>
          </React.Fragment>
        ))}
        <span className="font-extrabold text-base text-[#0F172A]">→</span>
        {rx.products.map((m, idx) => (
          <React.Fragment key={`p-${m.formula}`}>
            {idx > 0 && <span className="font-extrabold text-[#64748B]">+</span>}
            <div className="flex items-center gap-1 bg-white px-2.5 py-1.5 rounded-xl border border-[#86EFAC]">
              <button type="button" onClick={() => setPCoefs((c) => c.map((v, i) => (i === idx ? Math.max(1, v - 1) : v)))} className="w-5 h-5 rounded-sm bg-[#ECFDF5] font-extrabold text-xs cursor-pointer">-</button>
              <span className="font-extrabold text-sm text-[#15803D] min-w-[16px] text-center">{pCoefs[idx] || 1}</span>
              <button type="button" data-testid={`chem-p-inc-${idx}`} onClick={() => setPCoefs((c) => c.map((v, i) => (i === idx ? Math.min(6, v + 1) : v)))} className="w-5 h-5 rounded-sm bg-[#ECFDF5] font-extrabold text-xs cursor-pointer">+</button>
              <span className="font-extrabold text-sm text-[#0F172A] ml-0.5">{m.formula}</span>
            </div>
          </React.Fragment>
        ))}
      </div>

      <div className="space-y-1">
        {atomBalance.map((ab) => (
          <div key={ab.el} className={`flex items-center justify-between px-3 py-1 rounded-xl border text-xs font-extrabold ${ab.ok ? 'bg-[#ECFDF5] border-[#86EFAC] text-[#14532D]' : 'bg-[#FEF2F2] border-[#FCA5A5] text-[#991B1B]'}`}>
            <span>Atom {ab.el}</span>
            <span>Kiri: {ab.left} {ab.ok ? '=' : '≠'} Kanan: {ab.right} {ab.ok ? '✓ Setara' : '✕ Belum Sama'}</span>
          </div>
        ))}
      </div>

      <ExperimentMissionConsole
        stepId={step.id}
        competencyId="stem_chem_stoichiometry_balance"
        missionPrompt={`Setarakan koefisien reaksi ${rx.label} hingga seluruh jenis atom di ruas kiri tepat sama dengan ruas kanan, lalu tekan Uji Target Misi!`}
        currentTrialSnapshot={{ inputLabel: rCoefs.join(':'), outputLabel: isBalanced ? 'Setara' : 'Belum', xNum: rCoefs[0], yNum: isBalanced ? 1 : 0 }}
        evaluateMission={() => {
          const mismatch = atomBalance.find((a) => !a.ok);
          return {
            ok: isBalanced,
            currentSummary: atomBalance.map((a) => `${a.el}:${a.left}/${a.right}`).join(', '),
            expectedSummary: 'Seluruh atom kiri = kanan',
            diagnosticMessage: isBalanced
              ? 'Reaksi Setara Sempurna sesuai Hukum Kekekalan Massa Lavoisier!'
              : `Belum setara: jumlah Atom ${mismatch?.el} di kiri (${mismatch?.left}) masih berbeda dengan di kanan (${mismatch?.right})!`,
            successSpeech: 'Setara sempurna! Hukum Lavoisier terpenuhi dengan jumlah atom reaktan tepat sama dengan produk!',
            misconceptionId: 'unbalanced_stoichiometry_atoms',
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
 * 7. CHEMISTRY: ACID-BASE pH & NEUTRALIZATION TITRATION (`chem_acid_base_ph`)
 * ============================================================================ */
export const ChemAcidBasePhLab: React.FC<SandboxLabProps> = ({
  step,
  locale,
  isCompletedByStudent,
  onInteractionResult,
  onSkipContinue,
}) => {
  const pal = resolveStepPalette(step);
  const [phVal, setPhVal] = useState<number>(2.5);
  const [solvedLocal, setSolvedLocal] = useState(false);
  const solved = isCompletedByStudent || solvedLocal;

  const kindLabel = phVal < 6.8 ? 'ASAM (pH < 7 · H⁺ Dominan)' : phVal > 7.2 ? 'BASA (pH > 7 · OH⁻ Dominan)' : 'TITIK EKIVALEN NETRAL (pH = 7,0)!';
  const redLitmusAfter = phVal > 7.2 ? '#2563EB' : '#EF4444';
  const blueLitmusAfter = phVal < 6.8 ? '#EF4444' : '#2563EB';
  const beakerColor = phVal < 6.8 ? '#FDE68A' : phVal <= 7.4 ? '#FBCFE8' : '#C084FC'; // Phenolphthalein faint pink at equivalence!

  return (
    <div data-testid="wb-experiment-acid-base-lab" className="rounded-2xl border-2 bg-white/95 p-3.5 sm:p-4 shadow-xs space-y-3" style={{ borderColor: `${pal.ink}40` }}>
      <SandboxHeader badge="LAB TITRASI ASAM-BASA & LAKMUS" ink={pal.ink} solved={solved} locale={locale} onSkipContinue={onSkipContinue} />
      <svg viewBox="0 0 360 156" className="w-full h-[150px] rounded-2xl border border-[#CBD5E1] bg-[#F8FAFC]">
        <rect x={92} y={66} width={176} height={70} rx={8} fill={beakerColor} fillOpacity={0.78} />
        <path d="M 92 32 L 92 136 L 268 136 L 268 32" fill="none" stroke="#334155" strokeWidth={3} />
        <g transform="translate(136, 22)">
          <rect x={0} y={0} width={22} height={44} fill="#EF4444" stroke="#991B1B" />
          <rect x={0} y={44} width={22} height={34} fill={redLitmusAfter} stroke="#991B1B" />
        </g>
        <g transform="translate(202, 22)">
          <rect x={0} y={0} width={22} height={44} fill="#2563EB" stroke="#1E3A8A" />
          <rect x={0} y={44} width={22} height={34} fill={blueLitmusAfter} stroke="#1E3A8A" />
        </g>
        <text x={180} y={150} textAnchor="middle" fontSize="10" fontWeight="800" fill="#0F172A">pH = {phVal.toFixed(1)} · {kindLabel}</text>
      </svg>
      <div className="flex items-center gap-2">
        <input type="range" min={1} max={13} step={0.5} value={phVal} onChange={(e) => setPhVal(Number(e.target.value))} className="flex-1 accent-[#7C3AED] cursor-pointer" />
        <button type="button" onClick={() => setPhVal((p) => Math.min(13, Number((p + 0.5).toFixed(1))))} className="px-3 py-1.5 rounded-xl text-xs font-extrabold bg-[#0284C7] text-white cursor-pointer">
          +Tetes NaOH
        </button>
      </div>
      <ExperimentMissionConsole
        stepId={step.id}
        competencyId="stem_chem_acid_base_titration"
        missionPrompt="Teteskan basa NaOH ke dalam larutan asam hingga mencapai TITIK EKIVALEN NETRALISASI tepat pada pH = 7,0 (kedua lakmus tidak berubah warna)!"
        currentTrialSnapshot={{ inputLabel: 'Titrasi NaOH', outputLabel: `pH=${phVal.toFixed(1)}`, xNum: phVal, yNum: phVal }}
        evaluateMission={() => {
          const ok = Math.abs(phVal - 7.0) < 0.25;
          return {
            ok,
            currentSummary: `pH saat ini = ${phVal.toFixed(1)}`,
            expectedSummary: 'Titik Netralisasi pH = 7,0',
            diagnosticMessage: ok
              ? 'Titik ekivalen tercapai! Mol ion H⁺ tepat habis dinetralkan oleh OH⁻ membentuk garam + H₂O pada pH = 7,0!'
              : phVal < 7
                ? `Larutan masih bersifat Asam (pH ${phVal.toFixed(1)} < 7). Tambahkan tetesan NaOH lagi!`
                : `Kelebihan basa (over-titration, pH ${phVal.toFixed(1)} > 7)! Geser kembali tepat ke pH 7,0!`,
            successSpeech: 'Netralisasi sempurna! Reaksi asam kuat dan basa kuat tepat ekivalen pada pH 7!',
            misconceptionId: 'acid_base_neutralization_overshoot',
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
 * 8. BIOLOGY: CELL ORGANELLE MICROSCOPE & MITOSIS (`bio_cell_mitosis`)
 * ============================================================================ */
export const BioCellMitosisExplorer: React.FC<SandboxLabProps> = ({
  step,
  locale,
  isCompletedByStudent,
  onInteractionResult,
  onSkipContinue,
}) => {
  const pal = resolveStepPalette(step);
  const isMitosisInit = String(step.sandboxParams?.bioSubmode || 'cell') === 'mitosis';
  const [tab, setTab] = useState<'plant' | 'animal' | 'mitosis'>(isMitosisInit ? 'mitosis' : 'plant');
  const [selectedOrg, setSelectedOrg] = useState<string>('nukleus');
  const [mitosisStage, setMitosisStage] = useState<number>(0);
  const [solvedLocal, setSolvedLocal] = useState(false);
  const solved = isCompletedByStudent || solvedLocal;

  const ORGANELLES: Record<string, { title: string; role: string }> = {
    nukleus: { title: 'Inti Sel (Nukleus)', role: 'Pusat kendali aktivitas sel dan penyimpan materi genetik DNA.' },
    mitokondria: { title: 'Mitokondria (The Powerhouse)', role: 'Tempat respirasi seluler aerob penghasil energi ATP.' },
    kloroplas: { title: 'Kloroplas (Khusus Tumbuhan!)', role: 'Mengandung klorofil untuk fotosintesis pengubah cahaya + CO₂ + H₂O menjadi glukosa.' },
    vakuola: { title: 'Vakuola Sentral Besar', role: 'Menyimpan cadangan air dan menjaga tekanan turgor sel tumbuhan.' },
    dinding: { title: 'Dinding Sel Selulosa (Kaku)', role: 'Memberi bentuk kaku bersegi pada sel tumbuhan.' },
    sentriol: { title: 'Sentriol & Lisosom (Khusus Hewan!)', role: 'Sentriol mengatur benang spindel; Lisosom mencerna benda asing intrasel.' },
  };

  const MITOSIS_STAGES = [
    { name: '1. Profase', desc: 'Kromatin memadat jadi kromosom X, membran inti melebur.' },
    { name: '2. Metafase', desc: 'Kromosom berjajar rapi tepat di bidang tengah (ekuator) sel!' },
    { name: '3. Anafase', desc: 'Kromatid saudara ditarik berpisah menuju kutub berlawanan.' },
    { name: '4. Telofase', desc: 'Terbentuk 2 sel anakan diploid (2n) yang identik!' },
  ];

  return (
    <div data-testid="wb-experiment-bio-cell-lab" className="rounded-2xl border-2 bg-white/95 p-3.5 sm:p-4 shadow-xs space-y-3" style={{ borderColor: `${pal.ink}40` }}>
      <SandboxHeader badge="MIKROSKOP INTERAKTIF SEL & MITOSIS" ink={pal.ink} solved={solved} locale={locale} onSkipContinue={onSkipContinue} />
      <div className="flex flex-wrap gap-1.5">
        {[
          { id: 'plant', label: 'Sel Tumbuhan' },
          { id: 'animal', label: 'Sel Hewan' },
          { id: 'mitosis', label: 'Fase Mitosis (P-M-A-T)' },
        ].map((b) => (
          <button key={b.id} type="button" onClick={() => { setTab(b.id as 'plant' | 'animal' | 'mitosis'); setSelectedOrg(b.id === 'animal' ? 'sentriol' : 'nukleus'); }} className={`px-2.5 py-1 rounded-xl text-xs font-extrabold border cursor-pointer ${tab === b.id ? 'bg-[#15803D] text-white' : 'bg-[#F8FAFC]'}`}>
            {b.label}
          </button>
        ))}
      </div>

      {tab === 'mitosis' ? (
        <div className="space-y-2">
          <svg viewBox="0 0 360 144" className="w-full h-[138px] rounded-2xl border border-[#CBD5E1] bg-[#FAF5FF]">
            {mitosisStage < 3 ? (
              <ellipse cx={180} cy={72} rx={mitosisStage === 2 ? 102 : 80} ry={54} fill="#F3E8FF" stroke="#7C3AED" strokeWidth={2.5} />
            ) : (
              <>
                <circle cx={124} cy={72} r={46} fill="#F3E8FF" stroke="#7C3AED" strokeWidth={2.5} />
                <circle cx={236} cy={72} r={46} fill="#F3E8FF" stroke="#7C3AED" strokeWidth={2.5} />
              </>
            )}
            {[-20, 0, 20].map((dy, idx) =>
              mitosisStage === 1 ? (
                <text key={idx} x={180} y={76 + dy} textAnchor="middle" fontSize="17" fontWeight="900" fill="#BE185D">✕</text>
              ) : (
                <text key={idx} x={mitosisStage === 2 ? (idx % 2 === 0 ? 138 : 222) : 168 + idx * 12} y={76 + dy * 0.6} textAnchor="middle" fontSize="16" fontWeight="900" fill="#BE185D">✕</text>
              )
            )}
          </svg>
          <div className="flex flex-wrap gap-1">
            {MITOSIS_STAGES.map((ms, i) => (
              <button key={ms.name} type="button" onClick={() => setMitosisStage(i)} className={`px-2.5 py-1 rounded-lg text-xs font-extrabold border cursor-pointer ${mitosisStage === i ? 'bg-[#7C3AED] text-white' : 'bg-white'}`}>{ms.name}</button>
            ))}
          </div>
          <div className="px-3 py-1.5 rounded-xl bg-[#FAF5FF] border border-[#DDD6FE] text-xs font-bold text-[#4C1D95]">{MITOSIS_STAGES[mitosisStage].desc}</div>
        </div>
      ) : (
        <div className="space-y-2">
          <svg viewBox="0 0 360 152" className="w-full h-[146px] rounded-2xl border border-[#CBD5E1] bg-[#F0FDF4]">
            {tab === 'plant' ? (
              <polygon points="70,18 290,18 322,76 290,134 70,134 38,76" fill="#DCFCE7" stroke="#22C55E" strokeWidth={4.5} className="cursor-pointer" onClick={() => setSelectedOrg('dinding')} />
            ) : (
              <ellipse cx={180} cy={76} rx={124} ry={56} fill="#FFE4E6" stroke="#FB7185" strokeWidth={3.5} />
            )}
            {tab === 'plant' && <rect x={178} y={36} width={92} height={72} rx={22} fill="#BAE6FD" stroke="#0284C7" strokeWidth={2} className="cursor-pointer" onClick={() => setSelectedOrg('vakuola')} />}
            <g className="cursor-pointer" onClick={() => setSelectedOrg('nukleus')}>
              <circle cx={116} cy={72} r={22} fill="#DDD6FE" stroke="#7C3AED" strokeWidth={2.5} />
              <circle cx={116} cy={72} r={7} fill="#6D28D9" />
            </g>
            <g className="cursor-pointer" onClick={() => setSelectedOrg('mitokondria')}>
              <ellipse cx={154} cy={114} rx={18} ry={10} fill="#FED7AA" stroke="#EA580C" strokeWidth={2} />
            </g>
            {tab === 'plant' ? (
              <g className="cursor-pointer" onClick={() => setSelectedOrg('kloroplas')}>
                <ellipse cx={82} cy={112} rx={18} ry={10} fill="#4ADE80" stroke="#15803D" strokeWidth={2} />
              </g>
            ) : (
              <circle cx={238} cy={72} r={14} fill="#FDE68A" stroke="#D97706" strokeWidth={2} className="cursor-pointer" onClick={() => setSelectedOrg('sentriol')} />
            )}
          </svg>
          <div className="px-3 py-1.5 rounded-xl bg-[#ECFDF5] border border-[#86EFAC] text-xs text-[#064E3B]">
            <div className="font-extrabold">{ORGANELLES[selectedOrg]?.title}</div>
            <div>{ORGANELLES[selectedOrg]?.role}</div>
          </div>
        </div>
      )}

      <ExperimentMissionConsole
        stepId={step.id}
        competencyId="stem_bio_cell_mitosis"
        missionPrompt={isMitosisInit ? 'Pada tab Fase Mitosis, pilih fase tepat ketika seluruh kromosom berjajar rapi di bidang ekuator tengah sel!' : 'Temukan dan ketuk langsung organel hijau pada Sel Tumbuhan yang berfungsi melangsungkan Fotosintesis!'}
        currentTrialSnapshot={{ inputLabel: tab, outputLabel: tab === 'mitosis' ? MITOSIS_STAGES[mitosisStage].name : selectedOrg, xNum: mitosisStage, yNum: 1 }}
        evaluateMission={() => {
          const ok = isMitosisInit ? tab === 'mitosis' && mitosisStage === 1 : tab === 'plant' && selectedOrg === 'kloroplas';
          return {
            ok,
            currentSummary: tab === 'mitosis' ? MITOSIS_STAGES[mitosisStage].name : ORGANELLES[selectedOrg]?.title || selectedOrg,
            expectedSummary: isMitosisInit ? '2. Metafase (Berjajar di Ekuator)' : 'Kloroplas pada Sel Tumbuhan',
            diagnosticMessage: ok
              ? isMitosisInit
                ? 'Tepat! Metafase mudah dikenali karena kromosom berbaris rapi di bidang tengah ekuator!'
                : 'Tepat! Kloroplas adalah plastida hijau berklorofil tempat reaksi terang dan siklus Calvin fotosintesis!'
              : isMitosisInit
                ? 'Buka tab Mitosis lalu pilih fase saat kromosom berbaris tepat di tengah sel (Metafase)!'
                : `Organel aktif saat ini adalah ${ORGANELLES[selectedOrg]?.title}. Ketuk organel elips hijau di kiri bawah Sel Tumbuhan (Kloroplas)!`,
            successSpeech: 'Identifikasi mikroskop biologi tepat sasaran!',
            misconceptionId: 'mitochondria_vs_chloroplast_confusion',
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
 * 9. BIOLOGY: PHOTOSYNTHESIS (TRUE BLACKMAN LIMITING FACTOR + ENZYME DENATURATION!)
 * ============================================================================ */
export const BioProcessOrganLab: React.FC<SandboxLabProps> = ({
  step,
  locale,
  isCompletedByStudent,
  onInteractionResult,
  onSkipContinue,
}) => {
  const pal = resolveStepPalette(step);
  const bioMode = String(step.sandboxParams?.bioMode || 'photosynthesis');
  const [lightPct, setLightPct] = useState<number>(80);
  const [co2Pct, setCo2Pct] = useState<number>(15); // Intentionally CO2-limited at start!
  const [tempC, setTempC] = useState<number>(30);
  const [inhalePct, setInhalePct] = useState<number>(30);
  const [solvedLocal, setSolvedLocal] = useState(false);
  const solved = isCompletedByStudent || solvedLocal;

  if (bioMode === 'respiration_lungs') {
    const lungScale = 0.78 + (inhalePct / 100) * 0.36;
    const diaphDrop = (inhalePct / 100) * 24;
    return (
      <div data-testid="wb-experiment-lungs-lab" className="rounded-2xl border-2 bg-white/95 p-3.5 sm:p-4 shadow-xs space-y-3" style={{ borderColor: `${pal.ink}40` }}>
        <SandboxHeader badge="SIMULATOR PERNAPASAN DIAFRAGMA" ink={pal.ink} solved={solved} locale={locale} onSkipContinue={onSkipContinue} />
        <svg viewBox="0 0 360 162" className="w-full h-[156px] rounded-2xl border border-[#CBD5E1] bg-[#FFFDF9]">
          <rect x={173} y={12} width={14} height={40} fill="#CBD5E1" stroke="#475569" />
          <g transform={`translate(180, 82) scale(${lungScale})`}>
            <ellipse cx={-34} cy={0} rx={28} ry={38} fill="#FDA4AF" stroke="#E11D48" strokeWidth={2.2} />
            <ellipse cx={34} cy={0} rx={28} ry={38} fill="#FDA4AF" stroke="#E11D48" strokeWidth={2.2} />
          </g>
          <path d={`M 96 140 Q 180 ${110 + diaphDrop} 264 140`} fill="none" stroke="#B45309" strokeWidth={5} strokeLinecap="round" />
        </svg>
        <input type="range" min={0} max={100} value={inhalePct} onChange={(e) => setInhalePct(Number(e.target.value))} className="w-full accent-[#E11D48] cursor-pointer" />
        <ExperimentMissionConsole
          stepId={step.id}
          competencyId="stem_bio_respiration_mechanics"
          missionPrompt="Kontraksikan otot diafragma mendatar penuh (≥ 80%) untuk memicu INSPIRASI maksimum!"
          currentTrialSnapshot={{ inputLabel: `Kontraksi ${inhalePct}%`, outputLabel: inhalePct >= 55 ? 'Inspirasi' : 'Ekspirasi', xNum: inhalePct, yNum: lungScale }}
          evaluateMission={() => {
            const ok = inhalePct >= 80;
            return {
              ok,
              currentSummary: `Kontraksi diafragma ${inhalePct}%`,
              expectedSummary: 'Inspirasi penuh ≥ 80%',
              diagnosticMessage: ok
                ? 'Tepat! Kontraksi diafragma memperbesar volume rongga dada sehingga tekanan udara paru turun di bawah atmosfer dan O₂ masuk!'
                : 'Tarik tuas kontraksi diafragma ke ≥ 80% untuk melihat ekspansi paru penuh!',
              successSpeech: 'Mekanisme Hukum Boyle pada pernapasan perut terbukti!',
              misconceptionId: 'air_pushes_lungs_instead_of_pressure_drop',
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

  // Scientific Blackman's Law of Limiting Factors + Rubisco Thermal Denaturation Model!
  const fLight = lightPct / (lightPct + 25);
  const fCo2 = co2Pct / (co2Pct + 25);
  const fTemp = tempC >= 50 ? 0 : tempC <= 32 ? Math.max(0.1, (tempC - 5) / 27) : Math.max(0, 1 - Math.pow((tempC - 32) / 18, 2));
  const rate = Math.round(32 * Math.min(fLight, fCo2) * fTemp);
  const limitingFactor =
    tempC >= 44
      ? '⚠ Enzim Rubisco Terdenaturasi Panas (>42°C)!'
      : fLight < fCo2
        ? 'Faktor Pembatas: Intensitas Cahaya'
        : 'Faktor Pembatas: Kadar CO₂';

  return (
    <div data-testid="wb-experiment-photosynthesis-lab" className="rounded-2xl border-2 bg-white/95 p-3.5 sm:p-4 shadow-xs space-y-3" style={{ borderColor: `${pal.ink}40` }}>
      <SandboxHeader badge="LAB FOTOSINTESIS HUKUM FAKTOR PEMBATAS BLACKMAN" ink={pal.ink} solved={solved} locale={locale} onSkipContinue={onSkipContinue} />
      <svg viewBox="0 0 360 156" className="w-full h-[150px] rounded-2xl border border-[#CBD5E1] bg-gradient-to-b from-[#FEF9C3]/55 to-[#E0F2FE]">
        <circle cx={48} cy={34} r={12 + (lightPct / 100) * 10} fill="#FACC15" opacity={0.35 + (lightPct / 100) * 0.65} />
        <ellipse cx={165} cy={118} rx={46} ry={16} fill={tempC >= 46 ? '#A16207' : '#16A34A'} stroke="#14532D" strokeWidth={2} />
        {Array.from({ length: Math.min(14, Math.floor(rate / 1.5)) }).map((_, idx) => (
          <circle key={idx} cx={142 + ((idx * 17) % 48)} cy={96 - idx * 5.6} r={3.4} fill="#FFFFFF" stroke="#0284C7" strokeWidth={1.3} />
        ))}
        <rect x={202} y={12} width={148} height={52} rx={9} fill="rgba(255,255,255,0.94)" stroke="#86EFAC" />
        <text x={210} y={29} fontSize="9.5" fontWeight="800" fill="#15803D">Laju O₂: {rate} gelembung/mnt</text>
        <text x={210} y={46} fontSize="8.5" fontWeight="800" fill={tempC >= 44 ? '#DC2626' : '#0369A1'}>{limitingFactor}</text>
      </svg>
      <div className="grid grid-cols-3 gap-1.5">
        <div className="rounded-xl bg-[#F8FAFC] border px-2 py-1.5">
          <div className="text-[10px] font-bold">Cahaya: {lightPct}%</div>
          <input type="range" min={0} max={100} step={10} value={lightPct} onChange={(e) => setLightPct(Number(e.target.value))} className="w-full accent-[#D97706] cursor-pointer" />
        </div>
        <div className="rounded-xl bg-[#F8FAFC] border px-2 py-1.5">
          <div className="text-[10px] font-bold">CO₂: {co2Pct}%</div>
          <input type="range" min={0} max={100} step={10} value={co2Pct} onChange={(e) => setCo2Pct(Number(e.target.value))} className="w-full accent-[#0284C7] cursor-pointer" />
        </div>
        <div className="rounded-xl bg-[#F8FAFC] border px-2 py-1.5">
          <div className="text-[10px] font-bold">Suhu: {tempC}°C</div>
          <input type="range" min={10} max={55} step={5} value={tempC} onChange={(e) => setTempC(Number(e.target.value))} className="w-full accent-[#DC2626] cursor-pointer" />
        </div>
      </div>
      <ExperimentMissionConsole
        stepId={step.id}
        competencyId="stem_bio_photosynthesis_limiting"
        missionPrompt="Capai laju optimum ≥ 20 gelembung O₂/menit dengan mengatasi Faktor Pembatas CO₂ dan menjaga suhu enzim Rubisco tetap optimum (28°C–35°C)!"
        currentTrialSnapshot={{ inputLabel: `L=${lightPct}%, CO₂=${co2Pct}%, ${tempC}°`, outputLabel: `${rate}/mnt`, xNum: co2Pct, yNum: rate }}
        evaluateMission={() => {
          const ok = rate >= 20;
          return {
            ok,
            currentSummary: `Cahaya ${lightPct}%, CO₂ ${co2Pct}%, Suhu ${tempC}°C → ${rate} gelembung/mnt`,
            expectedSummary: '≥ 20 gelembung O₂/menit',
            diagnosticMessage: ok
              ? `Hukum Faktor Pembatas Blackman terbukti! Saat Cahaya, CO₂ (NaHCO₃), dan Suhu optimum (≈30°C) terpenuhi serentak, laju mencapai ${rate} gelembung/menit!`
              : tempC >= 44
                ? `Suhu terlalu panas (${tempC}°C)! Enzim fotosintesis rusak (denaturasi) di atas 42°C. Turunkan suhu ke sekitar 30°C!`
                : `Laju baru ${rate}/mnt karena tertahan oleh ${limitingFactor}. Naikkan variabel pembatas tersebut!`,
            successSpeech: 'Sangat ilmiah! Sesuai Hukum Blackman, laju fotosintesis dikendalikan oleh faktor yang paling minimum dan akan anjlok jika suhu merusak enzim!',
            misconceptionId: 'limiting_factor_ignored',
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
 * 10. BIOLOGY: MENDELIAN PUNNETT SQUARE LAB (`bio_genetics_punnett`)
 * ============================================================================ */
export const BioGeneticsPunnettLab: React.FC<SandboxLabProps> = ({
  step,
  locale,
  isCompletedByStudent,
  onInteractionResult,
  onSkipContinue,
}) => {
  const pal = resolveStepPalette(step);
  const [p1, setP1] = useState<'BB' | 'Bb' | 'bb'>('BB');
  const [p2, setP2] = useState<'BB' | 'Bb' | 'bb'>('BB');
  const [solvedLocal, setSolvedLocal] = useState(false);
  const solved = isCompletedByStudent || solvedLocal;

  const g1 = [p1[0], p1[1]];
  const g2 = [p2[0], p2[1]];
  const combine = (a: string, b: string) => (a === 'B' || b === 'B' ? (a === 'B' && b === 'B' ? 'BB' : 'Bb') : 'bb');
  const cells = [combine(g1[0], g2[0]), combine(g1[0], g2[1]), combine(g1[1], g2[0]), combine(g1[1], g2[1])];
  const dominantPct = Math.round((cells.filter((c) => c.includes('B')).length / 4) * 100);

  return (
    <div data-testid="wb-experiment-punnett-lab" className="rounded-2xl border-2 bg-white/95 p-3.5 sm:p-4 shadow-xs space-y-3" style={{ borderColor: `${pal.ink}40` }}>
      <SandboxHeader badge="SIMULATOR PERSILANGAN GENETIKA MENDEL" ink={pal.ink} solved={solved} locale={locale} onSkipContinue={onSkipContinue} />
      <div className="flex flex-wrap items-center gap-2 text-xs font-extrabold">
        <span>Induk 1:</span>
        {(['BB', 'Bb', 'bb'] as const).map((g) => (
          <button key={`p1-${g}`} type="button" onClick={() => setP1(g)} className={`px-2.5 py-1 rounded-lg border cursor-pointer ${p1 === g ? 'bg-[#7C3AED] text-white' : 'bg-white'}`}>{g}</button>
        ))}
        <span className="ml-2">× Induk 2:</span>
        {(['BB', 'Bb', 'bb'] as const).map((g) => (
          <button key={`p2-${g}`} type="button" onClick={() => setP2(g)} className={`px-2.5 py-1 rounded-lg border cursor-pointer ${p2 === g ? 'bg-[#0284C7] text-white' : 'bg-white'}`}>{g}</button>
        ))}
      </div>
      <div className="grid grid-cols-3 gap-1.5 max-w-[280px] mx-auto text-center text-xs font-extrabold">
        <div className="p-1.5 rounded-lg bg-[#F1F5F9] text-[#64748B]">Gamet</div>
        <div className="p-1.5 rounded-lg bg-[#E0F2FE] text-[#0369A1]">{g2[0]}</div>
        <div className="p-1.5 rounded-lg bg-[#E0F2FE] text-[#0369A1]">{g2[1]}</div>
        <div className="p-1.5 rounded-lg bg-[#EDE9FE] text-[#5B21B6] flex items-center justify-center">{g1[0]}</div>
        {[0, 1].map((i) => (
          <div key={i} className={`p-2 rounded-xl border-2 ${cells[i].includes('B') ? 'bg-[#F3E8FF] border-[#A855F7]' : 'bg-white border-[#CBD5E1]'}`}>
            <div>{cells[i]}</div>
            <div className="text-[9.5px]">{cells[i].includes('B') ? 'Ungu' : 'Putih'}</div>
          </div>
        ))}
        <div className="p-1.5 rounded-lg bg-[#EDE9FE] text-[#5B21B6] flex items-center justify-center">{g1[1]}</div>
        {[2, 3].map((i) => (
          <div key={i} className={`p-2 rounded-xl border-2 ${cells[i].includes('B') ? 'bg-[#F3E8FF] border-[#A855F7]' : 'bg-white border-[#CBD5E1]'}`}>
            <div>{cells[i]}</div>
            <div className="text-[9.5px]">{cells[i].includes('B') ? 'Ungu' : 'Putih'}</div>
          </div>
        ))}
      </div>
      <ExperimentMissionConsole
        stepId={step.id}
        competencyId="stem_bio_mendelian_genetics"
        missionPrompt="Temukan pasangan genotipe kedua induk yang menghasilkan rasio fenotipe anakan 50% Ungu : 50% Putih (Uji Silang / Test Cross 1 : 1)!"
        currentTrialSnapshot={{ inputLabel: `${p1}×${p2}`, outputLabel: `${dominantPct}%:${100 - dominantPct}%`, xNum: dominantPct, yNum: 100 - dominantPct }}
        evaluateMission={() => {
          const ok = dominantPct === 50;
          return {
            ok,
            currentSummary: `${p1} × ${p2} → ${dominantPct}% Ungu : ${100 - dominantPct}% Putih`,
            expectedSummary: '50% Ungu : 50% Putih (Bb × bb)',
            diagnosticMessage: ok
              ? 'Tepat! Persilangan heterozigot Bb dengan resesif homozigot bb (Test Cross) menghasilkan rasio 2 Bb : 2 bb (50% : 50%)!'
              : `Persilangan ${p1} × ${p2} menghasilkan ${dominantPct}% Ungu : ${100 - dominantPct}% Putih. Uji kombinasi heterozigot × resesif!`,
            successSpeech: 'Hukum Segregasi Mendel terbukti akurat melalui uji silang Bb dikali bb!',
            misconceptionId: 'mendel_heterozygote_ratio_confusion',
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
 * 11. EARTH & SPACE IPA: MOON PHASES, ECLIPSE & TECTONICS (`earth_space_simulator`)
 * ============================================================================ */
export const EarthSpaceIpaLab: React.FC<SandboxLabProps> = ({
  step,
  locale,
  isCompletedByStudent,
  onInteractionResult,
  onSkipContinue,
}) => {
  const pal = resolveStepPalette(step);
  const earthMode = String(step.sandboxParams?.earthMode || 'moon_eclipse');
  const [orbitDeg, setOrbitDeg] = useState<number>(45);
  const [plateAction, setPlateAction] = useState<'convergent' | 'divergent' | 'transform'>('divergent');
  const [solvedLocal, setSolvedLocal] = useState(false);
  const solved = isCompletedByStudent || solvedLocal;

  if (earthMode === 'tectonic_plates') {
    const desc =
      plateAction === 'convergent'
        ? 'KONVERGEN: Tumbukan subduksi membentuk palung laut & gunung api!'
        : plateAction === 'divergent'
          ? 'DIVERGEN: Lempeng menjauh membentuk punggung tengah samudra!'
          : 'TRANSFORM: Pergeseran sejajar memicu gempa bumi sesar dangkal!';
    return (
      <div data-testid="wb-experiment-tectonic-lab" className="rounded-2xl border-2 bg-white/95 p-3.5 sm:p-4 shadow-xs space-y-3" style={{ borderColor: `${pal.ink}40` }}>
        <SandboxHeader badge="SIMULATOR LEMPENG TEKTONIK BUMI" ink={pal.ink} solved={solved} locale={locale} onSkipContinue={onSkipContinue} />
        <div className="flex flex-wrap gap-1.5">
          {([
            { id: 'convergent', label: '→ ← Konvergen' },
            { id: 'divergent', label: '← → Divergen' },
            { id: 'transform', label: '⇅ Transform' },
          ] as const).map((b) => (
            <button key={b.id} type="button" onClick={() => setPlateAction(b.id)} className={`px-3 py-1 rounded-xl text-xs font-extrabold border cursor-pointer ${plateAction === b.id ? 'bg-[#92400E] text-white' : 'bg-[#F8FAFC]'}`}>{b.label}</button>
          ))}
        </div>
        <svg viewBox="0 0 360 144" className="w-full h-[138px] rounded-2xl border border-[#CBD5E1] bg-gradient-to-b from-[#BAE6FD] to-[#7C2D12]">
          <rect x={0} y={92} width={360} height={52} fill="#DC2626" />
          <rect x={plateAction === 'divergent' ? 18 : 44} y={60} width={126} height={32} rx={4} fill="#78350F" />
          <rect x={plateAction === 'divergent' ? 216 : 190} y={plateAction === 'transform' ? 52 : 60} width={126} height={32} rx={4} fill="#57534E" />
          {plateAction === 'convergent' && <polygon points="164,60 182,26 202,60" fill="#78350F" stroke="#DC2626" strokeWidth={2} />}
        </svg>
        <ExperimentMissionConsole
          stepId={step.id}
          competencyId="stem_earth_plate_tectonics"
          missionPrompt="Pilih pergerakan batas lempeng yang membentuk deretan Gunung Berapi Busur Kepulauan Indonesia (Subduksi)!"
          currentTrialSnapshot={{ inputLabel: plateAction, outputLabel: desc.split(':')[0], xNum: 1, yNum: 1 }}
          evaluateMission={() => {
            const ok = plateAction === 'convergent';
            return {
              ok,
              currentSummary: plateAction,
              expectedSummary: 'Konvergen (Subduksi)',
              diagnosticMessage: ok
                ? 'Tepat! Indonesia berada di zona tumbukan Konvergen Indo-Australia dan Eurasia yang melahirkan cincin gunung api!'
                : `Mode saat ini ${plateAction}. Pilih batas lempeng saling bertumbukan (Konvergen)!`,
              successSpeech: 'Tepat sekali! Zona subduksi konvergen membentuk palung laut dan deretan gunung berapi!',
              misconceptionId: 'divergent_vs_convergent_volcano_arc',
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

  const rad = (orbitDeg * Math.PI) / 180;
  const mx = 165 - Math.cos(rad) * 58;
  const my = 84 - Math.sin(rad) * 58;
  const litFraction = Math.round(((1 - Math.cos(rad)) / 2) * 100);
  const isLunarEclipse = Math.abs(orbitDeg - 180) <= 12;
  const isSolarEclipse = orbitDeg <= 12 || orbitDeg >= 348;
  const phaseLabel = isSolarEclipse
    ? 'Bulan Baru / Gerhana Matahari (Umbra ke Bumi!)'
    : isLunarEclipse
      ? 'Bulan Purnama / Gerhana Bulan (Masuk Umbra Bumi!)'
      : `Fase Bulan (${litFraction}% Terang)`;

  return (
    <div data-testid="wb-experiment-astronomy-lab" className="rounded-2xl border-2 bg-white/95 p-3.5 sm:p-4 shadow-xs space-y-3" style={{ borderColor: `${pal.ink}40` }}>
      <SandboxHeader badge="SIMULATOR ORBIT BULAN & GERHANA" ink={pal.ink} solved={solved} locale={locale} onSkipContinue={onSkipContinue} />
      <svg viewBox="0 0 360 168" className="w-full h-[162px] rounded-2xl border border-[#CBD5E1] bg-[#090D16]">
        <circle cx={-12} cy={84} r={36} fill="#FACC15" />
        <polygon points="165,65 300,76 300,92 165,103" fill="rgba(255,255,255,0.09)" />
        <circle cx={165} cy={84} r={58} fill="none" stroke="#334155" strokeDasharray="4 4" />
        <circle cx={165} cy={84} r={18} fill="#2563EB" stroke="#60A5FA" strokeWidth={2} />
        <circle cx={mx} cy={my} r={8.5} fill={isLunarEclipse ? '#B91C1C' : '#E2E8F0'} />
        {isSolarEclipse && <polygon points={`${mx},${my - 8} 165,81 165,87 ${mx},${my + 8}`} fill="rgba(239,68,68,0.48)" />}
        <rect x={266} y={18} width={82} height={82} rx={10} fill="#1E293B" stroke="#475569" />
        <text x={307} y={32} textAnchor="middle" fontSize="8" fontWeight="800" fill="#94A3B8">DARI BUMI</text>
        <circle cx={307} cy={60} r={18} fill="#334155" />
        <circle cx={307} cy={60} r={18} fill={isLunarEclipse ? '#EF4444' : '#FEF9C3'} opacity={litFraction / 100} />
        <text x={180} y={158} textAnchor="middle" fontSize="9.5" fontWeight="800" fill="#F8FAFC">{phaseLabel}</text>
      </svg>
      <input data-testid="astronomy-orbit-slider" type="range" min={0} max={360} step={15} value={orbitDeg} onChange={(e) => setOrbitDeg(Number(e.target.value))} className="w-full accent-[#F59E0B] cursor-pointer" />
      <ExperimentMissionConsole
        stepId={step.id}
        competencyId="stem_earth_eclipses_moon_phases"
        missionPrompt="Posisikan Bulan tepat pada garis lurus terjadinya GERHANA BULAN TOTAL (Matahari — Bumi — Bulan masuk ke kerucut Umbra Bumi)!"
        currentTrialSnapshot={{ inputLabel: `θ=${orbitDeg}°`, outputLabel: `${litFraction}%`, xNum: orbitDeg, yNum: litFraction }}
        evaluateMission={() => {
          return {
            ok: isLunarEclipse,
            currentSummary: `Sudut orbit ${orbitDeg}° (${phaseLabel})`,
            expectedSummary: '180° (Matahari — Bumi — Bulan / Gerhana Bulan)',
            diagnosticMessage: isLunarEclipse
              ? 'Tepat! Pada sudut 180° (fase Purnama), Bumi menghalangi cahaya Matahari sehingga Bulan masuk ke bayangan inti Umbra Bumi!'
              : isSolarEclipse
                ? 'Itu posisi Gerhana MATAHARI (Bulan di tengah)! Geser Bulan ke belakang Bumi (180°) untuk Gerhana BULAN!'
                : `Sudut saat ini ${orbitDeg}°. Geser Bulan hingga segaris tepat di belakang bayangan Umbra Bumi (180°)!`,
            successSpeech: 'Tepat sekali! Gerhana Bulan hanya dapat terjadi pada fase Bulan Purnama ketika Bumi berada tepat di antara Matahari dan Bulan!',
            misconceptionId: 'solar_vs_lunar_eclipse_alignment',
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
 * 12. UNIVERSAL PARAMETRIC FORMULA LAB (`parametric_formula_lab`)
 * ============================================================================ */
export const ParametricFormulaLab: React.FC<SandboxLabProps> = ({
  step,
  locale,
  isCompletedByStudent,
  onInteractionResult,
  onSkipContinue,
}) => {
  const pal = resolveStepPalette(step);
  const mode = String(step.sandboxParams?.opMode || 'div') as 'mul' | 'div';
  const outSym = String(step.sandboxParams?.outSym || 'v');
  const outLabel = String(step.sandboxParams?.outLabel || 'Kecepatan (v)');
  const outUnit = String(step.sandboxParams?.outUnit || 'm/s');
  const aLabel = String(step.sandboxParams?.aLabel || 'Jarak Tempuh (s)');
  const aUnit = String(step.sandboxParams?.aUnit || 'm');
  const bLabel = String(step.sandboxParams?.bLabel || 'Waktu Tempuh (t)');
  const bUnit = String(step.sandboxParams?.bUnit || 's');
  const targetA = Number(step.sandboxParams?.initA || 60);
  const targetB = Math.max(1, Number(step.sandboxParams?.initB || 3));
  const targetOut = mode === 'mul' ? targetA * targetB : targetA / targetB;

  const [valA, setValA] = useState<number>(Math.max(2, Math.round(targetA / 2)));
  const [valB, setValB] = useState<number>(targetB);
  const [solvedLocal, setSolvedLocal] = useState(false);
  const solved = isCompletedByStudent || solvedLocal;

  const outVal = mode === 'mul' ? valA * valB : valA / Math.max(0.1, valB);
  const outClean = Number.isInteger(outVal) ? String(outVal) : outVal.toFixed(2);

  return (
    <div data-testid="wb-experiment-parametric-formula-lab" className="rounded-2xl border-2 bg-white/95 p-3.5 sm:p-4 shadow-xs space-y-3" style={{ borderColor: `${pal.ink}40` }}>
      <SandboxHeader badge="SIMULATOR VARIABEL & PROPORSI RUMUS" ink={pal.ink} solved={solved} locale={locale} onSkipContinue={onSkipContinue} />
      <div className="rounded-2xl border border-[#CBD5E1] bg-[#F8FAFC] p-3.5 space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-xs font-extrabold text-[#475569]">{outLabel}:</span>
          <span className="px-3 py-1 rounded-xl bg-[#0F172A] text-white text-sm font-extrabold">
            {outSym} = {valA} {mode === 'mul' ? '×' : '÷'} {valB} = {outClean} {outUnit}
          </span>
        </div>
        <div className="w-full h-3.5 rounded-full bg-[#E2E8F0] overflow-hidden">
          <div className="h-full rounded-full transition-all duration-200" style={{ width: `${Math.max(6, Math.min(100, (outVal / Math.max(1, targetOut * 1.5)) * 100))}%`, backgroundColor: pal.ink }} />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <div className="rounded-xl bg-[#F8FAFC] border px-3 py-1.5">
          <div className="flex justify-between text-xs font-bold"><span>{aLabel}:</span><span>{valA} {aUnit}</span></div>
          <input type="range" min={1} max={Math.max(20, targetA * 2)} value={valA} onChange={(e) => setValA(Number(e.target.value))} className="w-full accent-[#0284C7] cursor-pointer" />
        </div>
        <div className="rounded-xl bg-[#F8FAFC] border px-3 py-1.5">
          <div className="flex justify-between text-xs font-bold"><span>{bLabel}:</span><span>{valB} {bUnit}</span></div>
          <input type="range" min={1} max={Math.max(10, targetB * 2)} value={valB} onChange={(e) => setValB(Number(e.target.value))} className="w-full accent-[#15803D] cursor-pointer" />
        </div>
      </div>
      <ExperimentMissionConsole
        stepId={step.id}
        competencyId="stem_parametric_formula_reasoning"
        missionPrompt={`Atur variabel input hingga menghasilkan nilai tepat ${outSym} = ${Number.isInteger(targetOut) ? targetOut : targetOut.toFixed(2)} ${outUnit}!`}
        currentTrialSnapshot={{ inputLabel: `${valA}, ${valB}`, outputLabel: `${outClean} ${outUnit}`, xNum: valA, yNum: outVal }}
        evaluateMission={() => {
          const ok = Math.abs(outVal - targetOut) < 0.05;
          return {
            ok,
            currentSummary: `${outSym} = ${outClean} ${outUnit}`,
            expectedSummary: `${outSym} = ${targetOut} ${outUnit}`,
            diagnosticMessage: ok
              ? `Tepat! Kombinasi ${valA} ${aUnit} dan ${valB} ${bUnit} menghasilkan ${outClean} ${outUnit}!`
              : `Nilai saat ini baru ${outClean} ${outUnit} (target ${targetOut} ${outUnit}). Sesuaikan ${aLabel} dan ${bLabel}!`,
            successSpeech: `Hubungan proporsi rumus ${outLabel} terbukti akurat!`,
            misconceptionId: 'formula_direct_inverse_confusion',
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
