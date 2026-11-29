import React, { useState } from 'react';
import type { LearnerLocale } from '../types/voiceCall';
import type { SocraticInteractionEvent } from './WhiteboardInteractiveManipulatives';
import { wbPick } from '../lib/i18n';

export interface ExperimentTrialEntry {
  inputLabel: string;
  outputLabel: string;
  xNum: number;
  yNum: number;
}

export interface MissionCheckVerdict {
  ok: boolean;
  currentSummary: string;
  expectedSummary: string;
  diagnosticMessage: string;
  successSpeech: string;
  misconceptionId?: string;
}

export interface ExperimentMissionConsoleProps {
  stepId: string;
  competencyId: string;
  missionPrompt: string;
  currentTrialSnapshot: ExperimentTrialEntry;
  evaluateMission: () => MissionCheckVerdict;
  isSolved: boolean;
  onSolvedChange: (solved: boolean) => void;
  onInteractionResult: (ev: SocraticInteractionEvent) => void;
  locale?: LearnerLocale;
  xAxisLabel?: string;
  yAxisLabel?: string;
}

/**
 * Konsol Ilmiah Terpadu untuk seluruh Lab Matematika & Sains/IPA:
 * 1. Menampilkan Misi Target Eksperimen yang terukur (DILARANG auto-lulus hanya karena geser slider acak!).
 * 2. Buku Catatan Pengamatan Ilmiah: murid dapat mencatat hasil percobaan ke Tabel + Grafik Tren otomatis.
 * 3. Tombol "Uji Target Misi": mengalirkan hasil benar/salah + miskonsepsi spesifik langsung ke Braincore BKT!
 */
export const ExperimentMissionConsole: React.FC<ExperimentMissionConsoleProps> = ({
  stepId,
  competencyId,
  missionPrompt,
  currentTrialSnapshot,
  evaluateMission,
  isSolved,
  onSolvedChange,
  onInteractionResult,
  locale,
  xAxisLabel = 'Input',
  yAxisLabel = 'Hasil',
}) => {
  const [trials, setTrials] = useState<ExperimentTrialEntry[]>([]);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [showNotebook, setShowNotebook] = useState<boolean>(false);

  const handleLogTrial = () => {
    setShowNotebook(true);
    setTrials((prev) => {
      const next = [...prev, currentTrialSnapshot];
      return next.slice(-6);
    });
  };

  const handleVerifyMission = () => {
    const v = evaluateMission();
    if (v.ok) {
      setFeedback({ ok: true, text: v.diagnosticMessage });
      if (!isSolved) {
        onSolvedChange(true);
      }
      onInteractionResult({
        stepId,
        isCorrect: true,
        userAnswer: v.currentSummary,
        expectedAnswer: v.expectedSummary,
        feedbackToSpeak: v.successSpeech,
        competencyId,
      });
    } else {
      // ZERO FALSE PRAISE INVARIANT: laporkan alasan kegagalan secara presisi + rekam miskonsepsi ke Braincore!
      setFeedback({ ok: false, text: v.diagnosticMessage });
      onInteractionResult({
        stepId,
        isCorrect: false,
        userAnswer: v.currentSummary,
        expectedAnswer: v.expectedSummary,
        feedbackToSpeak: v.diagnosticMessage,
        competencyId,
        misconceptionId: v.misconceptionId || `${competencyId}_target_miss`,
      });
    }
  };

  // Compute normalized coordinates for logged trials trend sparkline
  const chartPoints = (() => {
    if (trials.length < 2) return null;
    const xs = trials.map((t) => t.xNum);
    const ys = trials.map((t) => t.yNum);
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const minY = Math.min(...ys);
    const maxY = Math.max(...ys);
    const spanX = Math.max(0.001, maxX - minX);
    const spanY = Math.max(0.001, maxY - minY);
    const sorted = [...trials].sort((a, b) => a.xNum - b.xNum);
    return sorted.map((t) => ({
      sx: 24 + ((t.xNum - minX) / spanX) * 192,
      sy: 52 - ((t.yNum - minY) / spanY) * 38,
      raw: t,
    }));
  })();

  return (
    <div
      data-testid="wb-mission-console"
      className="rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] p-2.5 space-y-2"
    >
      {/* Mission Target Banner */}
      <div className="flex items-start justify-between gap-2">
        <div className="text-[11.5px] font-bold text-[#1E293B] leading-snug">
          <span className="inline-block px-1.5 py-0.5 mr-1.5 rounded bg-[#FEF3C7] border border-[#F59E0B] text-[9.5px] font-extrabold uppercase tracking-wider text-[#92400E]">
            {wbPick('Mission', 'Misi Lab', undefined, locale)}
          </span>
          {missionPrompt}
        </div>
      </div>

      {/* Action Buttons: Log Observation + Verify Mission */}
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          data-testid="lab-log-trial-btn"
          onClick={handleLogTrial}
          className="px-2.5 py-1.5 rounded-xl text-[11px] font-extrabold border border-[#94A3B8] bg-white text-[#334155] hover:bg-[#EFF6FF] cursor-pointer min-h-[34px]"
        >
          {wbPick('Log Data', 'Catat Data', undefined, locale)} ({trials.length})
        </button>
        <button
          type="button"
          data-testid="lab-verify-mission-btn"
          onClick={handleVerifyMission}
          className={`flex-1 py-1.5 px-3 rounded-xl text-xs font-extrabold cursor-pointer min-h-[34px] shadow-2xs transition-colors ${
            isSolved
              ? 'bg-[#15803D] text-white'
              : 'bg-[#1D4ED8] hover:bg-[#1E40AF] text-white'
          }`}
        >
          {isSolved
            ? `✓ ${wbPick('Mission Achieved!', 'Misi Terbukti!', undefined, locale)}`
            : `${wbPick('Verify Mission Target', 'Uji Target Misi', undefined, locale)}`}
        </button>
      </div>

      {/* Precise Diagnostic Feedback (Zero False Praise on Error!) */}
      {feedback && (
        <div
          data-testid={feedback.ok ? 'lab-mission-pass-banner' : 'lab-mission-fail-banner'}
          className={`px-3 py-2 rounded-xl border text-[11.5px] font-bold leading-snug ${
            feedback.ok
              ? 'bg-[#ECFDF5] border-[#6EE7B7] text-[#065F46]'
              : 'bg-[#FEF2F2] border-[#FCA5A5] text-[#991B1B]'
          }`}
        >
          {feedback.ok ? '✓ ' : '✕ '}
          {feedback.text}
        </div>
      )}

      {/* Scientific Observation Notebook: Trial Table + Auto-Plotted Trend Graph */}
      {showNotebook && trials.length > 0 && (
        <div
          data-testid="lab-observation-notebook"
          className="rounded-xl border border-[#CBD5E1] bg-white p-2.5 space-y-2"
        >
          <div className="flex items-center justify-between text-[10px] font-extrabold uppercase tracking-wider text-[#475569]">
            <span>Buku Catatan Pengamatan Ilmiah</span>
            <button
              type="button"
              onClick={() => setTrials([])}
              className="text-[#64748B] hover:text-[#DC2626] cursor-pointer"
            >
              Bersihkan
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 items-center">
            <div className="overflow-x-auto">
              <table className="w-full text-[10.5px] text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E2E8F0] text-[#64748B]">
                    <th className="py-0.5 pr-2">#</th>
                    <th className="py-0.5 pr-2">{xAxisLabel}</th>
                    <th className="py-0.5">{yAxisLabel}</th>
                  </tr>
                </thead>
                <tbody>
                  {trials.map((t, idx) => (
                    <tr key={idx} className="border-b border-[#F1F5F9] font-bold text-[#0F172A]">
                      <td className="py-0.5 pr-2 text-[#64748B]">{idx + 1}</td>
                      <td className="py-0.5 pr-2">{t.inputLabel}</td>
                      <td className="py-0.5 text-[#0284C7]">{t.outputLabel}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {chartPoints ? (
              <svg viewBox="0 0 240 64" className="w-full h-[62px] rounded-lg bg-[#F8FAFC] border border-[#E2E8F0]">
                <line x1={20} y1={56} x2={224} y2={56} stroke="#94A3B8" strokeWidth={1.2} />
                <line x1={20} y1={10} x2={20} y2={56} stroke="#94A3B8" strokeWidth={1.2} />
                <polyline
                  points={chartPoints.map((p) => `${p.sx.toFixed(1)},${p.sy.toFixed(1)}`).join(' ')}
                  fill="none"
                  stroke="#0284C7"
                  strokeWidth={2}
                />
                {chartPoints.map((p, i) => (
                  <circle key={i} cx={p.sx} cy={p.sy} r={3.2} fill="#1D4ED8" />
                ))}
              </svg>
            ) : (
              <div className="text-[10px] text-[#64748B] italic px-2">
                Catat minimal 2 variasi nilai berbeda untuk memunculkan grafik kurva hubungan variabel secara otomatis!
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
