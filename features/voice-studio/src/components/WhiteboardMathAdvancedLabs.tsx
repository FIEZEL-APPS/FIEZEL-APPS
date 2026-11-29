import React, { useMemo, useState } from 'react';
import { MathText } from './MathText';
import { resolveStepPalette } from './RoughScratchEngine';
import { ExperimentMissionConsole } from './ExperimentMissionConsole';
import type { SandboxLabProps } from './WhiteboardExperimentSandbox';

/* ============================================================================
 * 1. GEOMETRIC TRANSFORMATIONS LAB (`math_transform_lab`)
 *    Translasi (+dx, +dy), Refleksi (X, Y, y=x), Rotasi (90°, 180°, 270°), Dilatasi (k)
 * ============================================================================ */
export const GeometricTransformationsLab: React.FC<SandboxLabProps> = ({
  step,
  locale,
  isCompletedByStudent,
  onInteractionResult,
  onSkipContinue,
}) => {
  const pal = resolveStepPalette(step);
  const initKind = String(step.sandboxParams?.transKind || 'translation') as 'translation' | 'reflection' | 'rotation' | 'dilation';
  const [transKind, setTransKind] = useState<'translation' | 'reflection' | 'rotation' | 'dilation'>(initKind);
  const [dx, setDx] = useState<number>(1);
  const [dy, setDy] = useState<number>(1);
  const [mirrorAxis, setMirrorAxis] = useState<'x' | 'y' | 'yx'>('y');
  const [rotDeg, setRotDeg] = useState<number>(90);
  const [scaleK, setScaleK] = useState<number>(1.5);
  const [solvedLocal, setSolvedLocal] = useState(false);
  const solved = isCompletedByStudent || solvedLocal;

  const targetDx = Number(step.sandboxParams?.targetDx ?? 3);
  const targetDy = Number(step.sandboxParams?.targetDy ?? -2);

  const origPts: Array<[number, number]> = [
    [1, 1],
    [3, 1],
    [1, 3],
  ];

  const imgPts = useMemo<Array<[number, number]>>(() => {
    return origPts.map(([x, y]) => {
      if (transKind === 'translation') return [x + dx, y + dy];
      if (transKind === 'reflection') {
        if (mirrorAxis === 'x') return [x, -y];
        if (mirrorAxis === 'y') return [-x, y];
        return [y, x];
      }
      if (transKind === 'rotation') {
        if (rotDeg === 90) return [-y, x];
        if (rotDeg === 180) return [-x, -y];
        return [y, -x];
      }
      return [Number((x * scaleK).toFixed(1)), Number((y * scaleK).toFixed(1))];
    });
  }, [transKind, dx, dy, mirrorAxis, rotDeg, scaleK]);

  const ox = 180;
  const oy = 96;
  const u = 16;
  const toSvg = (pts: Array<[number, number]>) => pts.map(([x, y]) => `${ox + x * u},${oy - y * u}`).join(' ');

  const aPrime = imgPts[0];
  const missionText =
    transKind === 'translation'
      ? `Atur vektor translasi T(dx, dy) sehingga titik A(1, 1) berpindah tepat ke A'(${1 + targetDx}, ${1 + targetDy})!`
      : transKind === 'reflection'
        ? 'Ubah sumbu cermin ke garis y = x lalu periksa koordinat A\'(y, x) dengan Uji Target Misi!'
        : transKind === 'rotation'
          ? 'Putar bangun sebesar 180° terhadap titik pusat O(0,0) sehingga A(1,1) berpindah ke A\'(-1,-1)!'
          : 'Perbesar bangun dengan faktor skala dilatasi k = 2 sehingga A(1,1) menjadi A\'(2,2)!';

  return (
    <div data-testid="wb-experiment-transform-lab" className="rounded-2xl border-2 bg-white/95 p-3.5 sm:p-4 shadow-xs space-y-3" style={{ borderColor: `${pal.ink}40` }}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider text-white" style={{ backgroundColor: pal.ink }}>
          LAB TRANSFORMASI GEOMETRI KOORDINAT
        </span>
        {onSkipContinue && !solved && (
          <button type="button" onClick={onSkipContinue} className="px-2.5 py-1 rounded-xl text-[11px] font-bold border border-[#CBD5E1] text-[#475569] cursor-pointer">
            Lanjut ›
          </button>
        )}
      </div>
      <div className="fz-handwriting-heading text-lg font-bold text-[#0F172A]">
        <MathText text={step.title || 'Eksperimen Translasi, Refleksi, Rotasi & Dilatasi'} active />
      </div>

      <div className="flex flex-wrap gap-1.5">
        {([
          { id: 'translation', label: 'Translasi (Geser)' },
          { id: 'reflection', label: 'Refleksi (Cermin)' },
          { id: 'rotation', label: 'Rotasi (Putar)' },
          { id: 'dilation', label: 'Dilatasi (Skala)' },
        ] as const).map((m) => (
          <button
            key={m.id}
            type="button"
            onClick={() => setTransKind(m.id)}
            className={`px-2.5 py-1 rounded-xl text-xs font-extrabold border cursor-pointer ${
              transKind === m.id ? 'bg-[#0F172A] text-white border-[#0F172A]' : 'bg-[#F8FAFC] text-[#334155] border-[#CBD5E1]'
            }`}
          >
            {m.label}
          </button>
        ))}
      </div>

      <svg viewBox="0 0 360 192" className="w-full h-[184px] rounded-2xl border border-[#CBD5E1] bg-[#FFFDF9]">
        {Array.from({ length: 19 }).map((_, i) => (
          <line key={`tx-${i}`} x1={ox + (i - 9) * u} y1={8} x2={ox + (i - 9) * u} y2={184} stroke="#F1F5F9" />
        ))}
        {Array.from({ length: 11 }).map((_, j) => (
          <line key={`ty-${j}`} x1={20} y1={oy + (j - 5) * u} x2={340} y2={oy + (j - 5) * u} stroke="#F1F5F9" />
        ))}
        <line x1={20} y1={oy} x2={340} y2={oy} stroke="#64748B" strokeWidth={1.5} />
        <line x1={ox} y1={8} x2={ox} y2={184} stroke="#64748B" strokeWidth={1.5} />
        {transKind === 'reflection' && mirrorAxis === 'yx' && (
          <line x1={ox - 5 * u} y1={oy + 5 * u} x2={ox + 5 * u} y2={oy - 5 * u} stroke="#F59E0B" strokeWidth={1.8} strokeDasharray="4 4" />
        )}
        {/* Original Triangle ABC */}
        <polygon points={toSvg(origPts)} fill="#93C5FD" fillOpacity={0.55} stroke="#1D4ED8" strokeWidth={2.2} />
        {/* Transformed Image A'B'C' */}
        <polygon points={toSvg(imgPts)} fill="#DDD6FE" fillOpacity={0.75} stroke="#7C3AED" strokeWidth={2.5} />
        <line x1={ox + origPts[0][0] * u} y1={oy - origPts[0][1] * u} x2={ox + aPrime[0] * u} y2={oy - aPrime[1] * u} stroke="#DC2626" strokeDasharray="3 3" strokeWidth={1.5} />
        <text x={14} y={22} fontSize="10" fontWeight="800" fill="#1E3A8A">Asal A(1, 1) → Bayangan A&apos;({aPrime[0]}, {aPrime[1]})</text>
      </svg>

      {transKind === 'translation' && (
        <div className="grid grid-cols-2 gap-2">
          <div className="rounded-xl bg-[#F8FAFC] border px-3 py-1.5">
            <div className="flex justify-between text-xs font-bold"><span>Geser X (dx):</span><span>{dx >= 0 ? `+${dx}` : dx}</span></div>
            <input type="range" min={-5} max={5} step={1} value={dx} onChange={(e) => setDx(Number(e.target.value))} className="w-full accent-[#1D4ED8] cursor-pointer" />
          </div>
          <div className="rounded-xl bg-[#F8FAFC] border px-3 py-1.5">
            <div className="flex justify-between text-xs font-bold"><span>Geser Y (dy):</span><span>{dy >= 0 ? `+${dy}` : dy}</span></div>
            <input type="range" min={-4} max={4} step={1} value={dy} onChange={(e) => setDy(Number(e.target.value))} className="w-full accent-[#7C3AED] cursor-pointer" />
          </div>
        </div>
      )}
      {transKind === 'reflection' && (
        <div className="flex gap-1.5">
          {([
            { id: 'x', label: 'Sumbu-X (x, -y)' },
            { id: 'y', label: 'Sumbu-Y (-x, y)' },
            { id: 'yx', label: 'Garis y = x (y, x)' },
          ] as const).map((ax) => (
            <button key={ax.id} type="button" onClick={() => setMirrorAxis(ax.id)} className={`flex-1 py-1.5 rounded-xl text-xs font-extrabold border cursor-pointer ${mirrorAxis === ax.id ? 'bg-[#7C3AED] text-white border-[#7C3AED]' : 'bg-[#F8FAFC] border-[#CBD5E1]'}`}>
              {ax.label}
            </button>
          ))}
        </div>
      )}
      {transKind === 'rotation' && (
        <div className="flex gap-1.5">
          {[90, 180, 270].map((deg) => (
            <button key={deg} type="button" onClick={() => setRotDeg(deg)} className={`flex-1 py-1.5 rounded-xl text-xs font-extrabold border cursor-pointer ${rotDeg === deg ? 'bg-[#7C3AED] text-white border-[#7C3AED]' : 'bg-[#F8FAFC] border-[#CBD5E1]'}`}>
              +{deg}° Berlawanan Jarum Jam
            </button>
          ))}
        </div>
      )}
      {transKind === 'dilation' && (
        <div className="rounded-xl bg-[#F8FAFC] border px-3 py-1.5">
          <div className="flex justify-between text-xs font-bold"><span>Faktor Skala Dilatasi (k):</span><span>{scaleK}×</span></div>
          <input type="range" min={0.5} max={2.5} step={0.5} value={scaleK} onChange={(e) => setScaleK(Number(e.target.value))} className="w-full accent-[#7C3AED] cursor-pointer" />
        </div>
      )}

      <ExperimentMissionConsole
        stepId={step.id}
        competencyId="stem_math_transformations"
        missionPrompt={missionText}
        currentTrialSnapshot={{
          inputLabel: transKind === 'translation' ? `T(${dx},${dy})` : transKind,
          outputLabel: `A'(${aPrime[0]},${aPrime[1]})`,
          xNum: aPrime[0],
          yNum: aPrime[1],
        }}
        evaluateMission={() => {
          const ok =
            transKind === 'translation'
              ? dx === targetDx && dy === targetDy
              : transKind === 'reflection'
                ? mirrorAxis === 'yx'
                : transKind === 'rotation'
                  ? rotDeg === 180
                  : Math.abs(scaleK - 2) < 0.05;
          return {
            ok,
            currentSummary: `A'(${aPrime[0]}, ${aPrime[1]})`,
            expectedSummary: transKind === 'translation' ? `A'(${1 + targetDx}, ${1 + targetDy})` : 'Target Transformasi',
            diagnosticMessage: ok
              ? `Presisi! Titik A(1, 1) tepat bertransformasi ke A'(${aPrime[0]}, ${aPrime[1]}) sesuai matriks geometri!`
              : `Bayangan saat ini baru di A'(${aPrime[0]}, ${aPrime[1]}). Sesuaikan parameter ${transKind} hingga mencapai target di atas!`,
            successSpeech: `Tepat sekali! Koordinat bayangan A aksen berada di (${aPrime[0]}, ${aPrime[1]}) sesuai rumus transformasi!`,
            misconceptionId: 'geometry_transform_coord_sign',
          };
        }}
        isSolved={solved}
        onSolvedChange={setSolvedLocal}
        onInteractionResult={onInteractionResult}
        locale={locale}
        xAxisLabel="Transformasi"
        yAxisLabel="Bayangan A'"
      />
    </div>
  );
};

/* ============================================================================
 * 2. APPLIED MATH MULTI-LAB (`math_applied_lab`)
 *    Modes:
 *    - `fpb_kpk_tree`: Prime Factor Tree & Venn Intersection for FPB & KPK
 *    - `ratio_discount_scale`: Discount %, Tax, Interest & Map Scale
 *    - `unit_stairs`: 7-Step Metric Conversion Ladder (km..mm, m², m³)
 *    - `vector_matrix`: 2D Vector Resultant (Rx, Ry) & 2x2 Matrix Area
 *    - `integer_line`: Signed Number Line Frog Jumper (a ± (-b))
 * ============================================================================ */
function primeFactors(n: number): number[] {
  let rem = Math.max(2, Math.round(n));
  const out: number[] = [];
  for (let d = 2; d * d <= rem; d++) {
    while (rem % d === 0) {
      out.push(d);
      rem /= d;
    }
  }
  if (rem > 1) out.push(rem);
  return out;
}

function gcdInt(a: number, b: number): number {
  return b === 0 ? a : gcdInt(b, a % b);
}

export const AppliedMathMultiLab: React.FC<SandboxLabProps> = ({
  step,
  locale,
  isCompletedByStudent,
  onInteractionResult,
  onSkipContinue,
}) => {
  const pal = resolveStepPalette(step);
  const sub = String(step.sandboxParams?.appliedMode || 'fpb_kpk_tree');
  const [solvedLocal, setSolvedLocal] = useState(false);
  const solved = isCompletedByStudent || solvedLocal;

  // FPB / KPK state
  const [numA, setNumA] = useState<number>(Number(step.sandboxParams?.numA || 12));
  const [numB, setNumB] = useState<number>(Number(step.sandboxParams?.numB || 18));
  const [userGuessKpk, setUserGuessKpk] = useState<number>(24);

  // Discount & Scale state
  const [origPrice, setOrigPrice] = useState<number>(Number(step.sandboxParams?.price || 200));
  const [discPct, setDiscPct] = useState<number>(10);
  const targetPay = Number(step.sandboxParams?.targetPay || 150);

  // Unit Stairs state
  const UNITS = ['km', 'hm', 'dam', 'm', 'dm', 'cm', 'mm'];
  const [fromIdx, setFromIdx] = useState<number>(0); // km
  const [toIdx, setToIdx] = useState<number>(3); // m
  const [dimPower, setDimPower] = useState<1 | 2 | 3>(1);

  // Vector state
  const [vx1, setVx1] = useState<number>(3);
  const [vy1, setVy1] = useState<number>(0);
  const [vx2, setVx2] = useState<number>(0);
  const [vy2, setVy2] = useState<number>(4);

  // Integer Line state
  const [startInt, setStartInt] = useState<number>(Number(step.sandboxParams?.startInt ?? -3));
  const [deltaInt, setDeltaInt] = useState<number>(Number(step.sandboxParams?.deltaInt ?? 5));

  if (sub === 'ratio_discount_scale') {
    const cutVal = Math.round((origPrice * discPct) / 100);
    const finalPay = origPrice - cutVal;
    return (
      <div data-testid="wb-experiment-discount-lab" className="rounded-2xl border-2 bg-white/95 p-3.5 sm:p-4 shadow-xs space-y-3" style={{ borderColor: `${pal.ink}40` }}>
        <div className="fz-handwriting-heading text-lg font-bold text-[#0F172A]">
          <MathText text={step.title || 'Lab Persentase Diskon, Potongan Harga & Perbandingan'} active />
        </div>
        <div className="rounded-2xl border border-[#CBD5E1] bg-[#FFFDF9] p-3.5 space-y-2">
          <div className="flex justify-between text-xs font-extrabold">
            <span className="text-[#0F172A]">Harga Awal: Rp{origPrice}.000</span>
            <span className="text-[#DC2626]">Potongan ({discPct}%): -Rp{cutVal}.000</span>
          </div>
          <div className="w-full h-7 rounded-xl overflow-hidden flex border border-[#94A3B8]">
            <div className="bg-[#16A34A] text-white text-[10.5px] font-extrabold flex items-center justify-center transition-all" style={{ width: `${100 - discPct}%` }}>
              Bayar Rp{finalPay}.000
            </div>
            {discPct > 0 && (
              <div className="bg-[#FCA5A5] text-[#991B1B] text-[10px] font-extrabold flex items-center justify-center transition-all" style={{ width: `${discPct}%` }}>
                -{discPct}%
              </div>
            )}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div className="rounded-xl bg-[#F8FAFC] border px-3 py-1.5">
            <div className="flex justify-between text-xs font-bold"><span>Harga (Ribu):</span><span>{origPrice}k</span></div>
            <input type="range" min={100} max={400} step={50} value={origPrice} onChange={(e) => setOrigPrice(Number(e.target.value))} className="w-full accent-[#0284C7] cursor-pointer" />
          </div>
          <div className="rounded-xl bg-[#F8FAFC] border px-3 py-1.5">
            <div className="flex justify-between text-xs font-bold"><span>Diskon (%):</span><span>{discPct}%</span></div>
            <input type="range" min={5} max={60} step={5} value={discPct} onChange={(e) => setDiscPct(Number(e.target.value))} className="w-full accent-[#DC2626] cursor-pointer" />
          </div>
        </div>
        <ExperimentMissionConsole
          stepId={step.id}
          competencyId="stem_math_percentage_ratio"
          missionPrompt={`Atur persentase diskon pada barang Rp200.000 agar harga bayar akhir tepat menjadi Rp${targetPay}.000!`}
          currentTrialSnapshot={{ inputLabel: `Diskon ${discPct}%`, outputLabel: `Rp${finalPay}k`, xNum: discPct, yNum: finalPay }}
          evaluateMission={() => {
            const ok = origPrice === 200 && finalPay === targetPay;
            return {
              ok,
              currentSummary: `Rp${origPrice}k diskon ${discPct}% → Rp${finalPay}k`,
              expectedSummary: `Rp${targetPay}k`,
              diagnosticMessage: ok
                ? `Tepat! Diskon 25% memotong Rp50.000 dari Rp200.000 sehingga yang dibayar tepat Rp${targetPay}.000!`
                : `Harga bayar saat ini Rp${finalPay}.000 (bukan Rp${targetPay}.000). Ingat: Harga Bayar = (100% - Diskon%) × Harga Awal!`,
              successSpeech: `Tepat sekali! Potongan 25 persen dari 200 ribu adalah 50 ribu, menyisakan harga bayar 150 ribu!`,
              misconceptionId: 'percent_discount_vs_final_price',
            };
          }}
          isSolved={solved}
          onSolvedChange={setSolvedLocal}
          onInteractionResult={onInteractionResult}
          locale={locale}
          xAxisLabel="Diskon %"
          yAxisLabel="Harga Bayar"
        />
      </div>
    );
  }

  if (sub === 'unit_stairs') {
    const stepsDiff = toIdx - fromIdx; // > 0 turun tangga (kali), < 0 naik tangga (bagi)
    const multPerStep = Math.pow(10, dimPower);
    const factor = Math.pow(multPerStep, Math.abs(stepsDiff));
    const sup = dimPower === 1 ? '' : dimPower === 2 ? '²' : '³';
    return (
      <div data-testid="wb-experiment-unit-stairs-lab" className="rounded-2xl border-2 bg-white/95 p-3.5 sm:p-4 shadow-xs space-y-3" style={{ borderColor: `${pal.ink}40` }}>
        <div className="fz-handwriting-heading text-lg font-bold text-[#0F172A]">
          <MathText text={step.title || 'Tangga Konversi Satuan Panjang, Luas (m²) & Volume (m³)'} active />
        </div>
        <div className="flex gap-1.5">
          {([
            { p: 1, label: 'Panjang (×10)' },
            { p: 2, label: 'Luas m² (×100)' },
            { p: 3, label: 'Volume m³ (×1000)' },
          ] as const).map((d) => (
            <button key={d.p} type="button" onClick={() => setDimPower(d.p)} className={`flex-1 py-1 rounded-xl text-xs font-extrabold border cursor-pointer ${dimPower === d.p ? 'bg-[#0F172A] text-white border-[#0F172A]' : 'bg-[#F8FAFC] border-[#CBD5E1]'}`}>
              {d.label}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-7 gap-1 items-end pt-3 px-2 pb-2 rounded-2xl bg-[#F8FAFC] border border-[#CBD5E1]">
          {UNITS.map((uName, idx) => {
            const active = idx === fromIdx || idx === toIdx;
            return (
              <button
                key={uName}
                type="button"
                onClick={() => setToIdx(idx)}
                style={{ height: `${112 - idx * 12}px` }}
                className={`rounded-t-lg text-[10.5px] font-extrabold border flex flex-col items-center justify-center cursor-pointer ${
                  idx === fromIdx
                    ? 'bg-[#2563EB] text-white border-[#1D4ED8]'
                    : idx === toIdx
                      ? 'bg-[#16A34A] text-white border-[#15803D]'
                      : active
                        ? 'bg-[#DBEAFE]'
                        : 'bg-white text-[#334155] border-[#CBD5E1]'
                }`}
              >
                {uName}{sup}
              </button>
            );
          })}
        </div>
        <div className="px-3 py-2 rounded-xl bg-[#ECFDF5] border border-[#86EFAC] text-xs font-extrabold text-[#065F46]">
          1 {UNITS[fromIdx]}{sup} = {stepsDiff >= 0 ? `1 × ${factor.toLocaleString('id-ID')} = ${factor.toLocaleString('id-ID')}` : `1 ÷ ${factor.toLocaleString('id-ID')}`} {UNITS[toIdx]}{sup} ({Math.abs(stepsDiff)} anak tangga {stepsDiff >= 0 ? 'turun' : 'naik'})
        </div>
        <ExperimentMissionConsole
          stepId={step.id}
          competencyId="stem_math_unit_conversion"
          missionPrompt="Pindah ke mode Volume m³ (×1000) lalu ketuk anak tangga dm³ (= Liter) untuk membuktikan 1 m³ = 1.000 dm³ (Liter)!"
          currentTrialSnapshot={{ inputLabel: `1 ${UNITS[fromIdx]}${sup}`, outputLabel: `${stepsDiff >= 0 ? factor : `1/${factor}`} ${UNITS[toIdx]}${sup}`, xNum: toIdx, yNum: factor }}
          evaluateMission={() => {
            // Set fromIdx to m (3) if needed or check ratio 1000
            const isThousandCube = dimPower === 3 && Math.abs(toIdx - fromIdx) === 1;
            return {
              ok: isThousandCube,
              currentSummary: `Dimensi pangkat ${dimPower}, lompatan ${Math.abs(stepsDiff)} tangga (faktor ${factor})`,
              expectedSummary: 'Mode Volume m³ dengan lompatan 1 tangga (×1.000)',
              diagnosticMessage: isThousandCube
                ? 'Tepat! Pada satuan kubik (pangkat 3), turun 1 anak tangga berarti dikali 1.000 sehingga 1 m³ = 1.000 dm³ (1.000 Liter)!'
                : 'Pilih tab "Volume m³ (×1000)" di atas dan pastikan jarak asal ke tujuan adalah 1 anak tangga (misal km³ ke hm³ atau m³ ke dm³)!',
              successSpeech: 'Benar! Karena volume memiliki tiga dimensi panjang, lebar, dan tinggi, satu lompatan tangga bernilai 10 pangkat 3 yaitu seribu!',
              misconceptionId: 'cubic_unit_times_10_trap',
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

  if (sub === 'vector_matrix') {
    const rx = vx1 + vx2;
    const ry = vy1 + vy2;
    const mag = Math.hypot(rx, ry);
    const det = vx1 * vy2 - vy1 * vx2;
    const ox = 70;
    const oy = 148;
    const sc = 20;
    return (
      <div data-testid="wb-experiment-vector-lab" className="rounded-2xl border-2 bg-white/95 p-3.5 sm:p-4 shadow-xs space-y-3" style={{ borderColor: `${pal.ink}40` }}>
        <div className="fz-handwriting-heading text-lg font-bold text-[#0F172A]">
          <MathText text={step.title || 'Lab Resultan Vektor 2D & Luas Determinan Matriks'} active />
        </div>
        <svg viewBox="0 0 360 172" className="w-full h-[164px] rounded-2xl border border-[#CBD5E1] bg-[#FFFDF9]">
          <polygon
            points={`${ox},${oy} ${ox + vx1 * sc},${oy - vy1 * sc} ${ox + rx * sc},${oy - ry * sc} ${ox + vx2 * sc},${oy - vy2 * sc}`}
            fill="#EDE9FE"
            fillOpacity={0.55}
            stroke="#A855F7"
            strokeDasharray="4 3"
          />
          <line x1={ox} y1={oy} x2={ox + vx1 * sc} y2={oy - vy1 * sc} stroke="#2563EB" strokeWidth={3} />
          <line x1={ox} y1={oy} x2={ox + vx2 * sc} y2={oy - vy2 * sc} stroke="#16A34A" strokeWidth={3} />
          <line x1={ox} y1={oy} x2={ox + rx * sc} y2={oy - ry * sc} stroke="#DC2626" strokeWidth={3.5} />
          <text x={188} y={32} fontSize="10.5" fontWeight="800" fill="#991B1B">
            Resultan R = ({rx}, {ry}) · |R| = {mag.toFixed(2)}
          </text>
          <text x={188} y={50} fontSize="10" fontWeight="800" fill="#5B21B6">
            Luas Jajar Genjang |det| = {Math.abs(det)}
          </text>
        </svg>
        <div className="grid grid-cols-2 gap-2">
          <div className="rounded-xl bg-[#F8FAFC] border px-3 py-1.5">
            <div className="flex justify-between text-xs font-bold"><span>Vektor Aₓ:</span><span>{vx1}</span></div>
            <input type="range" min={1} max={8} value={vx1} onChange={(e) => setVx1(Number(e.target.value))} className="w-full accent-[#2563EB] cursor-pointer" />
          </div>
          <div className="rounded-xl bg-[#F8FAFC] border px-3 py-1.5">
            <div className="flex justify-between text-xs font-bold"><span>Vektor Bᵧ:</span><span>{vy2}</span></div>
            <input type="range" min={1} max={6} value={vy2} onChange={(e) => setVy2(Number(e.target.value))} className="w-full accent-[#16A34A] cursor-pointer" />
          </div>
        </div>
        <ExperimentMissionConsole
          stepId={step.id}
          competencyId="stem_math_vectors_matrices"
          missionPrompt="Atur komponen vektor tegak lurus Aₓ dan Bᵧ sehingga panjang resultan |R| tepat bernilai bulat 10 satuan (tripel 6 dan 8)!"
          currentTrialSnapshot={{ inputLabel: `(${vx1}, ${vy2})`, outputLabel: `|R|=${mag.toFixed(1)}`, xNum: vx1, yNum: mag }}
          evaluateMission={() => {
            const ok = Math.abs(mag - 10) < 0.05;
            return {
              ok,
              currentSummary: `|R| = √(${rx}² + ${ry}²) = ${mag.toFixed(2)}`,
              expectedSummary: '|R| = 10',
              diagnosticMessage: ok
                ? `Sempurna! √(6² + 8²) = √(36 + 64) = √100 = 10 satuan!`
                : `Panjang resultan saat ini ${mag.toFixed(2)} (belum 10). Petunjuk: gunakan pasangan tripel Pythagoras 6 dan 8!`,
              successSpeech: 'Tepat! Resultan dua vektor saling tegak lurus 6 dan 8 menghasilkan 10 satuan!',
              misconceptionId: 'vector_scalar_sum_trap',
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

  if (sub === 'integer_line') {
    const endPos = startInt + deltaInt;
    return (
      <div data-testid="wb-experiment-integer-lab" className="rounded-2xl border-2 bg-white/95 p-3.5 sm:p-4 shadow-xs space-y-3" style={{ borderColor: `${pal.ink}40` }}>
        <div className="fz-handwriting-heading text-lg font-bold text-[#0F172A]">
          <MathText text={step.title || 'Lompatan Garis Bilangan Bulat Positif & Negatif'} active />
        </div>
        <svg viewBox="0 0 360 124" className="w-full h-[120px] rounded-2xl border border-[#CBD5E1] bg-[#FFFDF9]">
          <line x1={16} y1={82} x2={344} y2={82} stroke="#1E293B" strokeWidth={2.2} />
          {Array.from({ length: 17 }).map((_, i) => {
            const val = i - 8;
            const px = 180 + val * 19;
            return (
              <g key={val}>
                <line x1={px} y1={77} x2={px} y2={87} stroke="#475569" strokeWidth={val === 0 ? 2.5 : 1.2} />
                {val % 2 === 0 && <text x={px} y={102} textAnchor="middle" fontSize="9.5" fontWeight="800" fill="#334155">{val}</text>}
              </g>
            );
          })}
          {/* Jump Arc */}
          {(() => {
            const x1 = 180 + Math.max(-8, Math.min(8, startInt)) * 19;
            const x2 = 180 + Math.max(-8, Math.min(8, endPos)) * 19;
            return (
              <>
                <path d={`M ${x1} 76 Q ${(x1 + x2) / 2} 28 ${x2} 76`} fill="none" stroke="#16A34A" strokeWidth={2.8} />
                <circle cx={x1} cy={82} r={5} fill="#2563EB" />
                <circle cx={x2} cy={82} r={6.5} fill="#DC2626" stroke="#FFFFFF" strokeWidth={2} />
              </>
            );
          })()}
          <text x={180} y={22} textAnchor="middle" fontSize="11" fontWeight="800" fill="#0F172A">
            {startInt} {deltaInt >= 0 ? `+ ${deltaInt}` : `- ${Math.abs(deltaInt)}`} = {endPos}
          </text>
        </svg>
        <div className="grid grid-cols-2 gap-2">
          <div className="rounded-xl bg-[#F8FAFC] border px-3 py-1.5">
            <div className="flex justify-between text-xs font-bold"><span>Titik Awal:</span><span>{startInt}</span></div>
            <input type="range" min={-7} max={5} value={startInt} onChange={(e) => setStartInt(Number(e.target.value))} className="w-full accent-[#2563EB] cursor-pointer" />
          </div>
          <div className="rounded-xl bg-[#F8FAFC] border px-3 py-1.5">
            <div className="flex justify-between text-xs font-bold"><span>Lompatan:</span><span>{deltaInt >= 0 ? `+${deltaInt}` : deltaInt}</span></div>
            <input type="range" min={-7} max={7} value={deltaInt} onChange={(e) => setDeltaInt(Number(e.target.value))} className="w-full accent-[#16A34A] cursor-pointer" />
          </div>
        </div>
        <ExperimentMissionConsole
          stepId={step.id}
          competencyId="stem_math_signed_integers"
          missionPrompt="Peragakan operasi -3 - (-5) (= mulai di -3 lalu melompat maju +5) sehingga mendarat tepat di +2!"
          currentTrialSnapshot={{ inputLabel: `${startInt} → ${deltaInt}`, outputLabel: `=${endPos}`, xNum: deltaInt, yNum: endPos }}
          evaluateMission={() => {
            const ok = startInt === -3 && endPos === 2;
            return {
              ok,
              currentSummary: `${startInt} + (${deltaInt}) = ${endPos}`,
              expectedSummary: '-3 + 5 = 2',
              diagnosticMessage: ok
                ? 'Tepat! Mengurangi negatif (-(-5)) sama artinya berbalik melompat maju +5 ke kanan menuju +2!'
                : `Posisi akhir saat ini ${endPos}. Atur titik awal di -3 dan lompatan +5 agar mendarat di +2!`,
              successSpeech: 'Mantap! Mengurangi hutang negatif sama dengan bergerak maju ke arah positif!',
              misconceptionId: 'double_negative_integer_sign',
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

  // Default: FPB & KPK Prime Factor Venn (`fpb_kpk_tree`)
  const facA = primeFactors(numA);
  const facB = primeFactors(numB);
  const fpb = gcdInt(numA, numB);
  const kpk = (numA * numB) / fpb;

  return (
    <div data-testid="wb-experiment-fpb-kpk-lab" className="rounded-2xl border-2 bg-white/95 p-3.5 sm:p-4 shadow-xs space-y-3" style={{ borderColor: `${pal.ink}40` }}>
      <div className="fz-handwriting-heading text-lg font-bold text-[#0F172A]">
        <MathText text={step.title || `Pohon Faktor Prima & Diagram Venn FPB / KPK (${numA} & ${numB})`} active />
      </div>
      <div className="grid grid-cols-2 gap-2 text-xs font-extrabold">
        <div className="rounded-xl bg-[#EFF6FF] border border-[#93C5FD] p-2.5">
          <div className="text-[#1E3A8A]">Faktor Prima {numA}:</div>
          <div className="text-sm text-[#0F172A] mt-0.5">{facA.join(' × ')}</div>
        </div>
        <div className="rounded-xl bg-[#ECFDF5] border border-[#86EFAC] p-2.5">
          <div className="text-[#065F46]">Faktor Prima {numB}:</div>
          <div className="text-sm text-[#0F172A] mt-0.5">{facB.join(' × ')}</div>
        </div>
      </div>
      <div className="rounded-xl bg-[#FAF5FF] border border-[#DDD6FE] px-3 py-2 text-xs font-extrabold text-[#4C1D95] flex justify-between items-center">
        <span>FPB (Irisan Sekutu) = {fpb}</span>
        <span>Tebak KPK ({numA}, {numB}): <strong>{userGuessKpk}</strong></span>
      </div>
      <input
        type="range"
        min={Math.max(numA, numB)}
        max={numA * numB}
        step={2}
        value={userGuessKpk}
        onChange={(e) => setUserGuessKpk(Number(e.target.value))}
        className="w-full accent-[#7C3AED] cursor-pointer"
      />
      <ExperimentMissionConsole
        stepId={step.id}
        competencyId="stem_math_fpb_kpk"
        missionPrompt={`Geser nilai kelipatan hingga menemukan KPK terkecil yang habis dibagi ${numA} DAN ${numB}!`}
        currentTrialSnapshot={{ inputLabel: `${numA} & ${numB}`, outputLabel: `Uji=${userGuessKpk}`, xNum: userGuessKpk, yNum: userGuessKpk % kpk === 0 ? 1 : 0 }}
        evaluateMission={() => {
          const ok = userGuessKpk === kpk;
          return {
            ok,
            currentSummary: `Tebakan KPK = ${userGuessKpk}`,
            expectedSummary: `KPK = ${kpk}`,
            diagnosticMessage: ok
              ? `Tepat! ${kpk} adalah kelipatan persekutuan TERKECIL (${kpk}÷${numA}=${kpk / numA} dan ${kpk}÷${numB}=${kpk / numB})!`
              : userGuessKpk % numA === 0 && userGuessKpk % numB === 0
                ? `${userGuessKpk} memang habis dibagi keduanya, tetapi belum yang TERKECIL! Perkecil lagi nilainya.`
                : `${userGuessKpk} belum habis dibagi oleh ${numA} dan ${numB} sekaligus (${numA}×... dan ${numB}×...)!`,
            successSpeech: `Mantap! KPK dari ${numA} dan ${numB} adalah ${kpk}, sedangkan FPB-nya adalah ${fpb}!`,
            misconceptionId: 'fpb_kpk_product_vs_lcm',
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
