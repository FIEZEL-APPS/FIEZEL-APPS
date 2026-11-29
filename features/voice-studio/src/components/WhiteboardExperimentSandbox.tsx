import React, { useEffect, useMemo, useRef, useState } from 'react';
import type {
  ExperimentSandboxKind,
  LearnerLocale,
  TargetLang,
  WhiteboardStepCommand,
} from '../types/voiceCall';
import { MathText } from './MathText';
import { wbPick } from '../lib/i18n';
import { resolveStepPalette } from './RoughScratchEngine';
import { ExperimentMissionConsole } from './ExperimentMissionConsole';
import type { SocraticInteractionEvent } from './WhiteboardInteractiveManipulatives';
import {
  BioCellMitosisExplorer,
  BioGeneticsPunnettLab,
  BioProcessOrganLab,
  ChemAcidBasePhLab,
  ChemAtomBohrBuilder,
  ChemEquationBalancerLab,
  EarthSpaceIpaLab,
  ElectricitySeriesParallelLab,
  MechanicsMultiLab,
  OpticsRayWaveLab,
  ParametricFormulaLab,
  ThermoPhaseGasLab,
} from './WhiteboardScienceIpaSandboxes';
import { AppliedMathMultiLab, GeometricTransformationsLab } from './WhiteboardMathAdvancedLabs';
import {
  BioFoodWebCascadeLab,
  BioHeartCirculationLab,
  BioOsmosisDnaSystemLab,
  ChemBondingLab,
  ChemKineticsSeparationLab,
  EarthSeasonsKeplerCycleLab,
  GlbbKinematicsGraphLab,
  MagnetFaradayInductionLab,
  PascalHydraulicLab,
  SpringPendulumOscillatorLab,
} from './WhiteboardBioChemEarthAdvancedLabs';
import {
  EnglishSpatialPrepositionLab,
  EnglishTenseAspectTimelineLab,
  EnglishVoiceConditionalLab,
  JapaneseConjugationGearLab,
  JapaneseKanjiPitchStudioLab,
  JapaneseParticlePhysicsLab,
  MandarinHanziRadicalMiziLab,
  MandarinSyntaxClassifierLab,
  MandarinToneSandhiOscillatorLab,
} from './WhiteboardLanguageLabs';

export interface SandboxLabProps {
  step: WhiteboardStepCommand & { id: string };
  locale?: LearnerLocale;
  targetLang?: TargetLang;
  isCompletedByStudent: boolean;
  isWaitingOnStudent: boolean;
  onInteractionResult: (ev: SocraticInteractionEvent) => void;
  onSkipContinue?: () => void;
}

function loc(locale: LearnerLocale | undefined, en: string, id: string, th?: string): string {
  return wbPick(en, id, th || en, locale);
}

/* ============================================================================
 * 1. COMPLETE 7-SOLID 3D GEOMETRY & PAPER FOLDING STUDIO (`cube_3d_net`)
 *    Supports ALL 7 School Solids:
 *    `cube` | `cuboid` | `pyramid` | `prism_tri` | `cylinder` | `cone` | `sphere`
 *    + Dynamic Solid Badge Label + Strict Mission Mode!
 * ============================================================================ */
type HingeDir = 'N' | 'S' | 'E' | 'W';
type Solid3DKind = 'cube' | 'cuboid' | 'pyramid' | 'prism_tri' | 'cylinder' | 'cone' | 'sphere';

interface NetFaceNode {
  id: number;
  label: string;
  color: string;
  parentId: number | null;
  dir?: HingeDir;
}

const CUBE_NET_PRESETS = [
  {
    key: 'cross',
    nameId: 'Pola Salib (1-4-1)',
    nameEn: 'Cross Net (1-4-1)',
    isValidCube: true,
    faces: [
      { id: 1, label: '1 · Alas', color: '#3B82F6', parentId: null },
      { id: 2, label: '2 · Depan', color: '#10B981', parentId: 1, dir: 'S' as HingeDir },
      { id: 3, label: '3 · Belakang', color: '#14B8A6', parentId: 1, dir: 'N' as HingeDir },
      { id: 4, label: '4 · Kiri', color: '#F59E0B', parentId: 1, dir: 'W' as HingeDir },
      { id: 5, label: '5 · Kanan', color: '#F97316', parentId: 1, dir: 'E' as HingeDir },
      { id: 6, label: '6 · Tutup', color: '#8B5CF6', parentId: 5, dir: 'E' as HingeDir },
    ],
  },
  {
    key: 't_shape',
    nameId: 'Pola Huruf T',
    nameEn: 'T-Shape Net',
    isValidCube: true,
    faces: [
      { id: 1, label: '1 · Alas', color: '#3B82F6', parentId: null },
      { id: 2, label: '2 · Kiri', color: '#F59E0B', parentId: 1, dir: 'W' as HingeDir },
      { id: 3, label: '3 · Kanan', color: '#F97316', parentId: 1, dir: 'E' as HingeDir },
      { id: 4, label: '4 · Belakang', color: '#14B8A6', parentId: 1, dir: 'N' as HingeDir },
      { id: 5, label: '5 · Depan', color: '#10B981', parentId: 1, dir: 'S' as HingeDir },
      { id: 6, label: '6 · Tutup', color: '#8B5CF6', parentId: 5, dir: 'S' as HingeDir },
    ],
  },
  {
    key: 'stairs',
    nameId: 'Pola Tangga Zigzag',
    nameEn: 'Zigzag Stairs Net',
    isValidCube: true,
    faces: [
      { id: 1, label: '1 · Alas', color: '#3B82F6', parentId: null },
      { id: 2, label: '2 · Kanan', color: '#F97316', parentId: 1, dir: 'E' as HingeDir },
      { id: 3, label: '3 · Depan', color: '#10B981', parentId: 2, dir: 'S' as HingeDir },
      { id: 4, label: '4 · Tutup', color: '#8B5CF6', parentId: 3, dir: 'E' as HingeDir },
      { id: 5, label: '5 · Belakang', color: '#14B8A6', parentId: 1, dir: 'N' as HingeDir },
      { id: 6, label: '6 · Kiri', color: '#F59E0B', parentId: 5, dir: 'W' as HingeDir },
    ],
  },
  {
    key: 'trap_overlap',
    nameId: 'Uji Jaring Gagal (Tabrakan!)',
    nameEn: 'Invalid Net (Overlap Trap!)',
    isValidCube: false,
    faces: [
      { id: 1, label: '1 · Alas', color: '#3B82F6', parentId: null },
      { id: 2, label: '2 · Belakang', color: '#14B8A6', parentId: 1, dir: 'N' as HingeDir },
      { id: 3, label: '3 · Lipat Kanan A', color: '#EF4444', parentId: 2, dir: 'E' as HingeDir },
      { id: 4, label: '4 · Lipat Kanan B', color: '#F97316', parentId: 1, dir: 'E' as HingeDir },
      { id: 5, label: '5 · Depan', color: '#10B981', parentId: 1, dir: 'S' as HingeDir },
      { id: 6, label: '6 · Kiri', color: '#F59E0B', parentId: 1, dir: 'W' as HingeDir },
    ],
  },
];

type Vec3 = [number, number, number];

function transformLocalChildToParent(p: Vec3, dir: HingeDir, thetaRad: number, pX = 1, pY = 1, cX = 1, cY = 1): Vec3 {
  const [x, y, z] = p;
  const c = Math.cos(thetaRad);
  const s = Math.sin(thetaRad);
  if (dir === 'E') { const dx = x + cX / 2; return [pX / 2 + dx * c - z * s, y, dx * s + z * c]; }
  if (dir === 'W') { const dx = x - cX / 2; return [-pX / 2 + dx * c + z * s, y, -dx * s + z * c]; }
  if (dir === 'S') { const dy = y + cY / 2; return [x, pY / 2 + dy * c - z * s, dy * s + z * c]; }
  const dy = y - cY / 2;
  return [x, -pY / 2 + dy * c + z * s, -dy * s + z * c];
}

function computeWorldPoint(nodeId: number, localPt: Vec3, faces: NetFaceNode[], foldRad: number): Vec3 {
  const byId = new Map(faces.map((f) => [f.id, f]));
  let pt: Vec3 = [...localPt];
  let cur = byId.get(nodeId);
  while (cur && cur.parentId !== null && cur.dir) {
    pt = transformLocalChildToParent(pt, cur.dir, foldRad);
    cur = byId.get(cur.parentId);
  }
  return pt;
}

function rotateOrbit(pt: Vec3, yawDeg: number, pitchDeg: number): Vec3 {
  const [x, y, z] = pt;
  const yaw = (yawDeg * Math.PI) / 180;
  const pitch = (pitchDeg * Math.PI) / 180;
  const cy = Math.cos(yaw), sy = Math.sin(yaw);
  const cp = Math.cos(pitch), sp = Math.sin(pitch);
  const x1 = x * cy - y * sy;
  const y1 = x * sy + y * cy;
  return [x1, y1 * cp - z * sp, y1 * sp + z * cp];
}

function project3DToSvg(ptRot: Vec3, scale = 58, cx = 185, cy = 122): { sx: number; sy: number; depth: number } {
  const [x, y, z] = ptRot;
  const camDist = 5.6;
  const persp = camDist / Math.max(2.2, camDist + y * 0.48);
  return { sx: cx + x * scale * persp, sy: cy - z * scale * persp, depth: y };
}

const SOLID_NAMES_ID: Record<Solid3DKind, string> = {
  cube: 'Kubus 3D',
  cuboid: 'Balok 3D',
  pyramid: 'Limas Segiempat 3D',
  prism_tri: 'Prisma Segitiga 3D',
  cylinder: 'Tabung 3D',
  cone: 'Kerucut 3D',
  sphere: 'Bola 3D',
};

export const CubeNet3DFoldingLab: React.FC<SandboxLabProps> = ({
  step,
  locale,
  isCompletedByStudent,
  onInteractionResult,
  onSkipContinue,
}) => {
  const pal = resolveStepPalette(step);
  const initSolid = String(step.sandboxParams?.solidMode || 'cube') as Solid3DKind;
  const [solidMode, setSolidMode] = useState<Solid3DKind>(initSolid);
  const [presetKey, setPresetKey] = useState<string>('cross');
  const [foldPct, setFoldPct] = useState<number>(initSolid === 'sphere' ? 100 : 18);
  const [yawDeg, setYawDeg] = useState<number>(-34);
  const [pitchDeg, setPitchDeg] = useState<number>(58);

  const [sideCm, setSideCm] = useState<number>(Math.max(2, Math.min(15, Number(step.sandboxParams?.sideCm || 4))));
  const [lenP, setLenP] = useState<number>(Math.max(2, Math.min(14, Number(step.sandboxParams?.lenP || 6))));
  const [widL, setWidL] = useState<number>(Math.max(2, Math.min(12, Number(step.sandboxParams?.widL || 4))));
  const [heiT, setHeiT] = useState<number>(Math.max(2, Math.min(14, Number(step.sandboxParams?.heiT || 4))));
  const [cylR, setCylR] = useState<number>(Math.max(2, Math.min(14, Number(step.sandboxParams?.cylR || 7))));

  const [animTarget, setAnimTarget] = useState<number | null>(null);
  const [solvedLocal, setSolvedLocal] = useState<boolean>(false);
  const dragRef = useRef<{ startX: number; startY: number; baseYaw: number; basePitch: number } | null>(null);

  const solved = isCompletedByStudent || solvedLocal;
  const preset = useMemo(() => CUBE_NET_PRESETS.find((p) => p.key === presetKey) || CUBE_NET_PRESETS[0], [presetKey]);

  useEffect(() => {
    if (animTarget === null) return;
    let raf = 0;
    const tick = () => {
      setFoldPct((prev) => {
        const diff = animTarget - prev;
        if (Math.abs(diff) < 1.2) {
          setAnimTarget(null);
          return animTarget;
        }
        return prev + diff * 0.16;
      });
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [animTarget]);

  const foldFrac = Math.max(0, Math.min(1, foldPct / 100));
  const foldRad = foldFrac * (Math.PI / 2);

  const renderedFaces = useMemo(() => {
    const dynamicScale = solidMode === 'cylinder' || solidMode === 'cone' || solidMode === 'sphere' ? 48 + foldFrac * 24 : 50 + foldFrac * 30;
    const rawPolys: Array<{ id: number; color: string; pts3D: Vec3[]; center3D: Vec3; hideBadge?: boolean }> = [];

    if (solidMode === 'cone') {
      // Cone sector (juring lingkaran) rolling smoothly into 3D Cone!
      const rCone = 0.78;
      const hCone = 1.32;
      const slantS = Math.hypot(rCone, hCone);
      const sectorTotalAng = (2 * Math.PI * rCone) / slantS; // flat sector angle
      const strips = 14;
      const apex3D: Vec3 = [0, 0, hCone * foldFrac];
      for (let i = 0; i < strips; i++) {
        const u0 = i / strips - 0.5;
        const u1 = (i + 1) / strips - 0.5;
        const rimPt = (u: number): Vec3 => {
          const flatAng = u * sectorTotalAng - Math.PI / 2;
          const fx = Math.cos(flatAng) * slantS;
          const fy = Math.sin(flatAng) * slantS + slantS * 0.45;
          const cAng = u * Math.PI * 2;
          const cx3 = Math.cos(cAng) * rCone;
          const cy3 = Math.sin(cAng) * rCone;
          return [fx * (1 - foldFrac) + cx3 * foldFrac, fy * (1 - foldFrac) + cy3 * foldFrac, 0];
        };
        const p1 = rimPt(u0);
        const p2 = rimPt(u1);
        const mc: Vec3 = [(apex3D[0] + p1[0] + p2[0]) / 3, (apex3D[1] + p1[1] + p2[1]) / 3, (apex3D[2] + p1[2] + p2[2]) / 3];
        rawPolys.push({ id: i + 1, color: i % 2 === 0 ? '#8B5CF6' : '#A78BFA', pts3D: [apex3D, p1, p2], center3D: mc, hideBadge: true });
      }
    } else if (solidMode === 'sphere') {
      // 3D Parametric Lat-Lon Sphere Patch Mesh
      const R = 0.96;
      const latBands = 6;
      const lonBands = 10;
      let pid = 1;
      for (let i = 0; i < latBands; i++) {
        const phi0 = -Math.PI / 2 + (i / latBands) * Math.PI * (0.35 + 0.65 * foldFrac);
        const phi1 = -Math.PI / 2 + ((i + 1) / latBands) * Math.PI * (0.35 + 0.65 * foldFrac);
        for (let j = 0; j < lonBands; j++) {
          const th0 = (j / lonBands) * Math.PI * 2;
          const th1 = ((j + 1) / lonBands) * Math.PI * 2;
          const sph = (ph: number, th: number): Vec3 => [R * Math.cos(ph) * Math.cos(th), R * Math.cos(ph) * Math.sin(th), R * Math.sin(ph)];
          const a = sph(phi0, th0), b = sph(phi0, th1), c = sph(phi1, th1), d = sph(phi1, th0);
          const mc = sph((phi0 + phi1) / 2, (th0 + th1) / 2);
          rawPolys.push({ id: pid++, color: (i + j) % 2 === 0 ? '#0EA5E9' : '#38BDF8', pts3D: [a, b, c, d], center3D: mc, hideBadge: true });
        }
      }
    } else if (solidMode === 'prism_tri') {
      // Triangular Prism: rectangular base + 2 folding side rectangles (60° equilateral) + 2 end triangles!
      const w = 1.0, len = 1.25;
      const flapAngle = foldFrac * ((2 * Math.PI) / 3); // 0 -> 120° external (= 60° internal equilateral triangle!)
      rawPolys.push({ id: 1, color: '#3B82F6', pts3D: [[-w / 2, -len / 2, 0], [w / 2, -len / 2, 0], [w / 2, len / 2, 0], [-w / 2, len / 2, 0]], center3D: [0, 0, 0] });
      const rxTop = w / 2 + w * Math.cos(Math.PI - flapAngle);
      const rzTop = w * Math.sin(Math.PI - flapAngle);
      rawPolys.push({ id: 2, color: '#10B981', pts3D: [[w / 2, -len / 2, 0], [w / 2, len / 2, 0], [rxTop, len / 2, rzTop], [rxTop, -len / 2, rzTop]], center3D: [(w / 2 + rxTop) / 2, 0, rzTop / 2] });
      const lxTop = -w / 2 - w * Math.cos(Math.PI - flapAngle);
      rawPolys.push({ id: 3, color: '#F59E0B', pts3D: [[-w / 2, len / 2, 0], [-w / 2, -len / 2, 0], [lxTop, -len / 2, rzTop], [lxTop, len / 2, rzTop]], center3D: [(-w / 2 + lxTop) / 2, 0, rzTop / 2] });
      const hTri = (Math.sqrt(3) / 2) * w;
      const endAng = foldRad;
      rawPolys.push({ id: 4, color: '#8B5CF6', pts3D: [[-w / 2, len / 2, 0], [w / 2, len / 2, 0], [0, len / 2 + hTri * Math.cos(endAng), hTri * Math.sin(endAng)]], center3D: [0, len / 2 + 0.2, 0.2] });
      rawPolys.push({ id: 5, color: '#EC4899', pts3D: [[w / 2, -len / 2, 0], [-w / 2, -len / 2, 0], [0, -len / 2 - hTri * Math.cos(endAng), hTri * Math.sin(endAng)]], center3D: [0, -len / 2 - 0.2, 0.2] });
    } else if (solidMode === 'pyramid') {
      const sNorm = 1.1;
      const hNorm = Math.max(0.6, (heiT / Math.max(1, sideCm)) * sNorm);
      const half = sNorm / 2;
      const slant = Math.hypot(half, hNorm);
      const alpha = foldFrac * (Math.PI - Math.acos(half / slant));
      const ca = Math.cos(alpha), sa = Math.sin(alpha);
      rawPolys.push({ id: 1, color: '#3B82F6', pts3D: [[-half, -half, 0], [half, -half, 0], [half, half, 0], [-half, half, 0]], center3D: [0, 0, 0] });
      const flaps: Array<{ id: number; color: string; p1: Vec3; p2: Vec3; tip: Vec3 }> = [
        { id: 2, color: '#10B981', p1: [half, -half, 0], p2: [half, half, 0], tip: [half + slant * ca, 0, slant * sa] },
        { id: 3, color: '#F59E0B', p1: [-half, half, 0], p2: [-half, -half, 0], tip: [-half - slant * ca, 0, slant * sa] },
        { id: 4, color: '#8B5CF6', p1: [-half, half, 0], p2: [half, half, 0], tip: [0, half + slant * ca, slant * sa] },
        { id: 5, color: '#F97316', p1: [half, -half, 0], p2: [-half, -half, 0], tip: [0, -half - slant * ca, slant * sa] },
      ];
      flaps.forEach((fl) => rawPolys.push({ id: fl.id, color: fl.color, pts3D: [fl.p1, fl.p2, fl.tip], center3D: [(fl.p1[0] + fl.p2[0] + fl.tip[0]) / 3, (fl.p1[1] + fl.p2[1] + fl.tip[1]) / 3, (fl.p1[2] + fl.p2[2] + fl.tip[2]) / 3] }));
    } else if (solidMode === 'cuboid') {
      const maxDim = Math.max(lenP, widL, heiT, 1);
      const sx = (lenP / maxDim) * 1.15, sy = (widL / maxDim) * 1.15, sz = (heiT / maxDim) * 1.15;
      const rectLocal = (w: number, h: number): Vec3[] => [[-w / 2, -h / 2, 0], [w / 2, -h / 2, 0], [w / 2, h / 2, 0], [-w / 2, h / 2, 0]];
      rawPolys.push({ id: 1, color: '#3B82F6', pts3D: rectLocal(sx, sy), center3D: [0, 0, 0] });
      rawPolys.push({ id: 2, color: '#10B981', pts3D: rectLocal(sx, sz).map((p) => transformLocalChildToParent(p, 'S', foldRad, sx, sy, sx, sz)), center3D: transformLocalChildToParent([0, 0, 0], 'S', foldRad, sx, sy, sx, sz) });
      rawPolys.push({ id: 3, color: '#14B8A6', pts3D: rectLocal(sx, sz).map((p) => transformLocalChildToParent(p, 'N', foldRad, sx, sy, sx, sz)), center3D: transformLocalChildToParent([0, 0, 0], 'N', foldRad, sx, sy, sx, sz) });
      rawPolys.push({ id: 4, color: '#F59E0B', pts3D: rectLocal(sz, sy).map((p) => transformLocalChildToParent(p, 'W', foldRad, sx, sy, sz, sy)), center3D: transformLocalChildToParent([0, 0, 0], 'W', foldRad, sx, sy, sz, sy) });
      rawPolys.push({ id: 5, color: '#F97316', pts3D: rectLocal(sz, sy).map((p) => transformLocalChildToParent(p, 'E', foldRad, sx, sy, sz, sy)), center3D: transformLocalChildToParent([0, 0, 0], 'E', foldRad, sx, sy, sz, sy) });
      rawPolys.push({ id: 6, color: '#8B5CF6', pts3D: rectLocal(sx, sy).map((p) => transformLocalChildToParent(transformLocalChildToParent(p, 'E', foldRad, sz, sy, sx, sy), 'E', foldRad, sx, sy, sz, sy)), center3D: transformLocalChildToParent(transformLocalChildToParent([0, 0, 0], 'E', foldRad, sz, sy, sx, sy), 'E', foldRad, sx, sy, sz, sy) });
    } else if (solidMode === 'cylinder') {
      const rN = 0.68, hN = 1.25, strips = 12, sheetW = 2 * Math.PI * rN;
      for (let i = 0; i < strips; i++) {
        const u0 = i / strips - 0.5, u1 = (i + 1) / strips - 0.5;
        const ptOnBlanket = (u: number, zVal: number): Vec3 => {
          const ang = u * Math.PI * 2;
          return [u * sheetW * (1 - foldFrac) + Math.sin(ang) * rN * foldFrac, ((1 - Math.cos(ang)) * rN - rN) * foldFrac, zVal];
        };
        rawPolys.push({ id: i + 1, color: i % 2 === 0 ? '#0EA5E9' : '#38BDF8', pts3D: [ptOnBlanket(u0, -hN / 2), ptOnBlanket(u1, -hN / 2), ptOnBlanket(u1, hN / 2), ptOnBlanket(u0, hN / 2)], center3D: ptOnBlanket((u0 + u1) / 2, 0), hideBadge: true });
      }
    } else {
      const half = 0.488;
      const localCorners: Vec3[] = [[-half, -half, 0], [half, -half, 0], [half, half, 0], [-half, half, 0]];
      preset.faces.forEach((f) => {
        rawPolys.push({ id: f.id, color: f.color, pts3D: localCorners.map((c) => computeWorldPoint(f.id, c, preset.faces, foldRad)), center3D: computeWorldPoint(f.id, [0, 0, 0], preset.faces, foldRad) });
      });
    }

    const centroid: Vec3 = [0, 0, 0];
    rawPolys.forEach(({ center3D }) => {
      centroid[0] += center3D[0] / rawPolys.length;
      centroid[1] += center3D[1] / rawPolys.length;
      centroid[2] += center3D[2] / rawPolys.length;
    });

    const worldFaces = rawPolys.map(({ id, color, pts3D, center3D, hideBadge }) => {
      const cCorners = pts3D.map((wc): Vec3 => [wc[0] - centroid[0], wc[1] - centroid[1], wc[2] - centroid[2]]);
      const cCenter: Vec3 = [center3D[0] - centroid[0], center3D[1] - centroid[1], center3D[2] - centroid[2]];
      const rCorners = cCorners.map((wc) => rotateOrbit(wc, yawDeg, pitchDeg));
      const rCenter = rotateOrbit(cCenter, yawDeg, pitchDeg);
      return { id, color, hideBadge, wCenter: center3D, proj: rCorners.map((rc) => project3DToSvg(rc, dynamicScale)), projCenter: project3DToSvg(rCenter, dynamicScale), depth: rCenter[1] };
    });

    const collidingIds = new Set<number>();
    if (solidMode === 'cube' && foldPct >= 78) {
      for (let i = 0; i < worldFaces.length; i++) {
        for (let j = i + 1; j < worldFaces.length; j++) {
          const a = worldFaces[i].wCenter, b = worldFaces[j].wCenter;
          if (Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < 0.22) {
            collidingIds.add(worldFaces[i].id);
            collidingIds.add(worldFaces[j].id);
          }
        }
      }
    }

    return { sorted: [...worldFaces].sort((a, b) => b.depth - a.depth), collidingIds, centroid };
  }, [solidMode, preset, foldRad, foldFrac, foldPct, yawDeg, pitchDeg, lenP, widL, heiT, sideCm]);

  const isClosedCleanly = foldPct >= 94 && (solidMode !== 'cube' || (preset.isValidCube && renderedFaces.collidingIds.size === 0));
  const hasCollisionTrap = solidMode === 'cube' && foldPct >= 82 && renderedFaces.collidingIds.size > 0;

  const metricsText = useMemo(() => {
    if (solidMode === 'cone') {
      const s = Math.hypot(cylR, heiT).toFixed(1);
      const v = ((Math.PI * cylR * cylR * heiT) / 3).toFixed(1);
      return `Kerucut (r=${cylR}, t=${heiT}, pelukis s=${s}) → V = ⅓πr²t ≈ ${v} cm³`;
    }
    if (solidMode === 'sphere') {
      const l = (4 * Math.PI * cylR * cylR).toFixed(1);
      const v = ((4 / 3) * Math.PI * cylR ** 3).toFixed(1);
      return `Bola (r=${cylR} cm) → L = 4πr² ≈ ${l} cm² · V = 4/3 πr³ ≈ ${v} cm³`;
    }
    if (solidMode === 'prism_tri') {
      return `Prisma Segitiga (alas a=${sideCm}, t_prisma=${heiT}) → 5 Sisi, 9 Rusuk, 6 Titik Sudut`;
    }
    if (solidMode === 'cuboid') {
      return `Balok (${lenP}×${widL}×${heiT}) → L = ${2 * (lenP * widL + lenP * heiT + widL * heiT)} cm² · V = ${lenP * widL * heiT} cm³`;
    }
    if (solidMode === 'pyramid') {
      return `Limas (Alas ${sideCm}×${sideCm}, t=${heiT}) → V = ⅓×${sideCm * sideCm}×${heiT} = ${((sideCm * sideCm * heiT) / 3).toFixed(1)} cm³`;
    }
    if (solidMode === 'cylinder') {
      return `Tabung (r=${cylR}, t=${heiT}) → V = πr²t ≈ ${(Math.PI * cylR * cylR * heiT).toFixed(1)} cm³`;
    }
    return `6 Sisi · 12 Rusuk · 8 Sudut | L = ${6 * sideCm * sideCm} cm² · V = ${sideCm ** 3} cm³`;
  }, [solidMode, sideCm, lenP, widL, heiT, cylR]);

  return (
    <div data-testid="wb-experiment-cube-3d-lab" className="rounded-2xl border-2 bg-white/95 p-3.5 sm:p-4 shadow-xs space-y-3" style={{ borderColor: `${pal.ink}40` }}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5 min-w-0">
          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider text-white shrink-0" style={{ backgroundColor: pal.ink }}>
            STUDIO 7 BANGUN RUANG & JARING-JARING 3D
          </span>
          {(solved || isClosedCleanly) && (
            <span className="px-2 py-0.5 rounded-full bg-[#DCFCE7] text-[#166534] text-[10px] font-extrabold">
              ✓ {SOLID_NAMES_ID[solidMode]} Terbentuk!
            </span>
          )}
        </div>
        {onSkipContinue && !solved && (
          <button type="button" onClick={onSkipContinue} className="px-2.5 py-1 rounded-xl text-[11px] font-bold border border-[#CBD5E1] text-[#475569] cursor-pointer">Lanjut ›</button>
        )}
      </div>

      <div className="fz-handwriting-heading text-lg font-bold text-[#0F172A]">
        <MathText text={step.title || `Eksperimen Lipat & Putar ${SOLID_NAMES_ID[solidMode]}`} active />
      </div>

      {/* Complete 7-Solid Switcher */}
      <div className="flex flex-wrap gap-1">
        {([
          { id: 'cube', label: 'Kubus' },
          { id: 'cuboid', label: 'Balok' },
          { id: 'pyramid', label: 'Limas' },
          { id: 'prism_tri', label: 'Prisma' },
          { id: 'cylinder', label: 'Tabung' },
          { id: 'cone', label: 'Kerucut' },
          { id: 'sphere', label: 'Bola' },
        ] as const).map((m) => (
          <button
            key={m.id}
            type="button"
            data-testid={`solid-mode-${m.id}`}
            onClick={() => { setSolidMode(m.id); setFoldPct(m.id === 'sphere' ? 100 : 22); }}
            className={`px-2 py-1 rounded-xl text-[11px] font-extrabold border cursor-pointer ${
              solidMode === m.id ? 'bg-[#0F172A] text-white border-[#0F172A]' : 'bg-[#F8FAFC] text-[#334155] border-[#CBD5E1]'
            }`}
          >
            {m.label}
          </button>
        ))}
      </div>

      {solidMode === 'cube' && (
        <div className="flex flex-wrap gap-1.5">
          {CUBE_NET_PRESETS.map((p) => (
            <button
              key={p.key}
              type="button"
              data-testid={`cube-net-preset-${p.key}`}
              onClick={() => { setPresetKey(p.key); setAnimTarget(null); setFoldPct(22); }}
              className={`px-2.5 py-1 rounded-xl text-[11px] font-extrabold border cursor-pointer ${
                presetKey === p.key ? (p.isValidCube ? 'bg-[#1E3A8A] text-white' : 'bg-[#B91C1C] text-white') : 'bg-[#F8FAFC]'
              }`}
            >
              {p.nameId}
            </button>
          ))}
        </div>
      )}

      <div
        className="relative rounded-2xl border border-[#CBD5E1] bg-gradient-to-b from-[#F8FAFC] to-[#EFF6FF]/65 overflow-hidden select-none touch-none cursor-grab active:cursor-grabbing"
        onPointerDown={(e) => {
          (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
          dragRef.current = { startX: e.clientX, startY: e.clientY, baseYaw: yawDeg, basePitch: pitchDeg };
        }}
        onPointerMove={(e) => {
          if (!dragRef.current) return;
          setYawDeg(dragRef.current.baseYaw + (e.clientX - dragRef.current.startX) * 0.65);
          setPitchDeg(Math.max(15, Math.min(82, dragRef.current.basePitch - (e.clientY - dragRef.current.startY) * 0.45)));
        }}
        onPointerUp={() => { dragRef.current = null; }}
      >
        <div className="absolute top-2 left-2.5 z-10 flex items-center gap-1.5 pointer-events-none">
          <span className="px-2 py-0.5 rounded-md bg-white/90 border border-[#CBD5E1] text-[10px] font-bold text-[#334155]">↻ Putar 3D</span>
          <span className="px-2 py-0.5 rounded-md bg-white/90 border border-[#CBD5E1] text-[10px] font-extrabold text-[#1D4ED8]">{Math.round(foldFrac * 90)}°</span>
        </div>

        <svg viewBox="0 0 370 226" className="w-full h-[214px] block" data-testid="cube-3d-viewport-svg">
          {renderedFaces.sorted.map(({ id, color, hideBadge, proj, projCenter }) => {
            const isColliding = renderedFaces.collidingIds.has(id);
            return (
              <g key={id}>
                <polygon
                  points={proj.map((p) => `${p.sx.toFixed(1)},${p.sy.toFixed(1)}`).join(' ')}
                  fill={isColliding ? '#EF4444' : color}
                  fillOpacity={0.85}
                  stroke={isColliding ? '#7F1D1D' : '#FFFFFF'}
                  strokeWidth={hideBadge ? 0.8 : 1.8}
                  strokeLinejoin="round"
                />
                {!hideBadge && (
                  <>
                    <circle cx={projCenter.sx} cy={projCenter.sy} r="9.5" fill="rgba(255,255,255,0.92)" stroke="#1E293B" strokeWidth="1.2" />
                    <text x={projCenter.sx} y={projCenter.sy + 3.5} textAnchor="middle" fontSize="9.5" fontWeight="800" fill="#0F172A">{id}</text>
                  </>
                )}
              </g>
            );
          })}
        </svg>

        {hasCollisionTrap && (
          <div className="mx-2.5 mb-2 px-3 py-1.5 rounded-xl bg-[#FEF2F2] border border-[#F87171] text-[11px] font-bold text-[#991B1B]">
            ✕ Tabrakan Kertas! Sisi #3 dan #4 menumpuk di dinding kanan yang sama, sehingga tutup atas kubus bolong!
          </div>
        )}
      </div>

      <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-2.5 space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-extrabold text-[#1E293B]">Lipatan 3D: <span className="text-[#1D4ED8]">{Math.round(foldPct)}%</span></span>
          <div className="flex items-center gap-1.5">
            <button type="button" data-testid="cube-unfold-btn" onClick={() => setAnimTarget(0)} className="px-2.5 py-1 rounded-lg text-[11px] font-extrabold bg-white border border-[#CBD5E1] cursor-pointer">Buka Rata</button>
            <button type="button" data-testid="cube-autofold-btn" onClick={() => setAnimTarget(100)} className="px-3 py-1 rounded-lg text-[11px] font-extrabold bg-[#15803D] text-white cursor-pointer">Lipat Utuh (100%)</button>
          </div>
        </div>
        <input data-testid="cube-fold-slider" type="range" min={0} max={100} value={Math.round(foldPct)} onChange={(e) => { setAnimTarget(null); setFoldPct(Number(e.target.value)); }} className="w-full accent-[#1D4ED8] cursor-pointer" />
      </div>

      <div className="px-3 py-1.5 rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] text-xs font-bold text-[#065F46]">{metricsText}</div>

      <ExperimentMissionConsole
        stepId={step.id}
        competencyId="stem_math_3d_solids"
        missionPrompt={`Lipat jaring-jaring ${SOLID_NAMES_ID[solidMode]} hingga menutup rapat sempurna (≥ 95% TANPA tabrakan sisi!), lalu tekan Uji Target Misi!`}
        currentTrialSnapshot={{ inputLabel: `${SOLID_NAMES_ID[solidMode]} ${Math.round(foldPct)}%`, outputLabel: hasCollisionTrap ? 'Tabrakan!' : isClosedCleanly ? 'Tertutup' : 'Terbuka', xNum: foldPct, yNum: isClosedCleanly ? 1 : 0 }}
        evaluateMission={() => {
          return {
            ok: isClosedCleanly,
            currentSummary: `${SOLID_NAMES_ID[solidMode]} lipatan ${Math.round(foldPct)}%`,
            expectedSummary: `${SOLID_NAMES_ID[solidMode]} tertutup utuh ≥ 95% tanpa tabrakan`,
            diagnosticMessage: isClosedCleanly
              ? `Sempurna! Jaring-jaring terlipat menutup rapat menjadi ${SOLID_NAMES_ID[solidMode]} utuh tanpa celah maupun tumpang-tindih!`
              : hasCollisionTrap
                ? 'Pola jaring ini GAGAL karena sisi #3 dan #4 bertabrakan di dinding kanan yang sama! Pilih pola Salib, Huruf T, atau Tangga Zigzag lalu lipat 100%!'
                : `Kertas baru terlipat ${Math.round(foldPct)}%. Lipat hingga ≥ 95% (atau tekan Lipat Utuh) sebelum memverifikasi!`,
            successSpeech: `Jaring-jaring ${SOLID_NAMES_ID[solidMode]} terbukti menutup rapat secara tiga dimensi!`,
            misconceptionId: 'cube_net_face_collision',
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
 * 2. 2D INTERACTIVE GEOMETRY (`geometry_2d_morph`) WITH MISSION CONSOLE
 * ============================================================================ */
export const Geometry2DVertexSandbox: React.FC<SandboxLabProps> = ({
  step,
  locale,
  isCompletedByStudent,
  onInteractionResult,
  onSkipContinue,
}) => {
  const pal = resolveStepPalette(step);
  const shapeMode = String(step.sandboxParams?.shape || 'triangle');
  const targetBase = Number(step.sandboxParams?.targetBase || 8);
  const targetHeight = Number(step.sandboxParams?.targetHeight || 6);

  const [baseUnits, setBaseUnits] = useState<number>(Math.max(3, Math.min(12, targetBase)));
  const [heightUnits, setHeightUnits] = useState<number>(Math.max(3, Math.min(9, targetHeight)));
  const [apexSkew, setApexSkew] = useState<number>(shapeMode === 'pythagoras' ? 0 : 2);
  const [showGhostRect, setShowGhostRect] = useState<boolean>(false);
  const [slideCut, setSlideCut] = useState<number>(0);
  const [angleDeg, setAngleDeg] = useState<number>(60);
  const [radiusUnits, setRadiusUnits] = useState<number>(5);
  const [unrollCircle, setUnrollCircle] = useState<boolean>(false);
  const [dragHandle, setDragHandle] = useState<'apex' | 'base' | null>(null);
  const [solvedLocal, setSolvedLocal] = useState<boolean>(false);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const solved = isCompletedByStudent || solvedLocal;

  if (shapeMode === 'angles') {
    const rad = (angleDeg * Math.PI) / 180;
    const rx = 180 + Math.cos(rad) * 102, ry = 152 - Math.sin(rad) * 102;
    const pelurus = 180 - angleDeg;
    return (
      <div data-testid="wb-experiment-geometry-2d-lab" className="rounded-2xl border-2 bg-white/95 p-3.5 sm:p-4 shadow-xs space-y-3" style={{ borderColor: `${pal.ink}40` }}>
        <svg viewBox="0 0 360 168" className="w-full h-[160px] rounded-2xl border border-[#CBD5E1] bg-[#FFFDF8]">
          <path d="M 65 152 A 115 115 0 0 1 295 152 Z" fill="#F1F5F9" stroke="#94A3B8" strokeWidth={1.8} />
          <line x1={50} y1={152} x2={310} y2={152} stroke="#1E293B" strokeWidth={2.8} />
          <line x1={180} y1={152} x2={rx} y2={ry} stroke="#DC2626" strokeWidth={3.5} strokeLinecap="round" />
          <text x={222} y={138} fontSize="11.5" fontWeight="800" fill="#B91C1C">θ = {angleDeg}°</text>
          <text x={110} y={138} fontSize="11.5" fontWeight="800" fill="#0369A1">Pelurus = {pelurus}°</text>
        </svg>
        <input type="range" min={15} max={165} step={5} value={angleDeg} onChange={(e) => setAngleDeg(Number(e.target.value))} className="w-full accent-[#DC2626] cursor-pointer" />
        <ExperimentMissionConsole
          stepId={step.id}
          competencyId="stem_math_angles_protractor"
          missionPrompt="Atur sinar sudut θ sehingga sudut pelurusnya tepat 3 kali besar sudut θ itu sendiri (Pelurus = 3θ, total 180°)!"
          currentTrialSnapshot={{ inputLabel: `θ=${angleDeg}°`, outputLabel: `Pelurus=${pelurus}°`, xNum: angleDeg, yNum: pelurus }}
          evaluateMission={() => {
            const ok = angleDeg === 45;
            return {
              ok,
              currentSummary: `θ=${angleDeg}°, Pelurus=${pelurus}°`,
              expectedSummary: 'θ = 45° dan Pelurus = 135° (135 = 3 × 45)',
              diagnosticMessage: ok ? 'Tepat! θ + 3θ = 180° → 4θ = 180° → θ = 45° dan pelurusnya 135°!' : `Saat ini Pelurus (${pelurus}°) belum sama dengan 3×θ (${3 * angleDeg}°). Hitung 4θ = 180°!`,
              successSpeech: 'Aljabar sudut berpelurus terbukti tepat di 45 derajat dan 135 derajat!',
              misconceptionId: 'supplementary_vs_complementary_90_trap',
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

  if (shapeMode === 'parallelogram') {
    const shiftX = -(slideCut / 100) * 150;
    return (
      <div data-testid="wb-experiment-geometry-2d-lab" className="rounded-2xl border-2 bg-white/95 p-3.5 sm:p-4 shadow-xs space-y-3" style={{ borderColor: `${pal.ink}40` }}>
        <svg viewBox="0 0 360 156" className="w-full h-[150px] rounded-2xl border border-[#CBD5E1] bg-[#FFFDF8]">
          <polygon points="95,34 205,34 205,126 55,126" fill="#BAE6FD" stroke="#0284C7" strokeWidth={2.5} />
          <g transform={`translate(${shiftX}, 0)`}><polygon points="205,34 245,34 205,126" fill="#FDE68A" stroke="#D97706" strokeWidth={2.5} /></g>
          <text x={150} y={146} textAnchor="middle" fontSize="10.5" fontWeight="800" fill="#0F172A">Jajar Genjang → Persegi Panjang Utuh (L = a × t)</text>
        </svg>
        <input type="range" min={0} max={100} value={slideCut} onChange={(e) => setSlideCut(Number(e.target.value))} className="w-full accent-[#D97706] cursor-pointer" />
        <ExperimentMissionConsole
          stepId={step.id}
          competencyId="stem_math_2d_area_proofs"
          missionPrompt="Geser potongan segitiga siku-siku di kanan hingga menempel rapat 100% di sisi kiri membentuk persegi panjang utuh!"
          currentTrialSnapshot={{ inputLabel: `Geser ${slideCut}%`, outputLabel: slideCut === 100 ? 'Persegi Panjang' : 'Miring', xNum: slideCut, yNum: 40 }}
          evaluateMission={() => ({
            ok: slideCut >= 98,
            currentSummary: `Pergeseran potongan ${slideCut}%`,
            expectedSummary: '100% Persegi Panjang Utuh',
            diagnosticMessage: slideCut >= 98 ? 'Terbukti! Jajar genjang berubah persis menjadi persegi panjang a × t!' : 'Geser potongan segitiga sampai penuh 100% ke sisi kiri!',
            successSpeech: 'Bukti potong-geser luas jajar genjang selesai dengan sempurna!',
          })}
          isSolved={solved}
          onSolvedChange={setSolvedLocal}
          onInteractionResult={onInteractionResult}
          locale={locale}
        />
      </div>
    );
  }

  if (shapeMode === 'circle') {
    const circum = (2 * Math.PI * radiusUnits).toFixed(1);
    const rPx = radiusUnits * 9.5;
    return (
      <div data-testid="wb-experiment-geometry-2d-lab" className="rounded-2xl border-2 bg-white/95 p-3.5 sm:p-4 shadow-xs space-y-3" style={{ borderColor: `${pal.ink}40` }}>
        <svg viewBox="0 0 360 176" className="w-full h-[168px] rounded-xl border border-[#CBD5E1] bg-[#F8FAFC]">
          <circle cx={108} cy={82} r={rPx} fill="#DBEAFE" fillOpacity={0.65} stroke="#1D4ED8" strokeWidth={2.5} />
          <line x1={108} y1={82} x2={108 + rPx} y2={82} stroke="#DC2626" strokeWidth={2.5} />
          <text x={108 + rPx / 2} y={74} textAnchor="middle" fontSize="10.5" fontWeight="800" fill="#991B1B">r={radiusUnits}</text>
          {unrollCircle && <line x1={26} y1={156} x2={26 + Math.min(310, Number(circum) * 5.8)} y2={156} stroke="#15803D" strokeWidth={5} strokeLinecap="round" />}
        </svg>
        <div className="flex items-center gap-2">
          <input type="range" min={2} max={7} value={radiusUnits} onChange={(e) => setRadiusUnits(Number(e.target.value))} className="flex-1 accent-[#0284C7] cursor-pointer" />
          <button type="button" onClick={() => setUnrollCircle((u) => !u)} className="px-3 py-1.5 rounded-xl text-xs font-extrabold bg-[#15803D] text-white cursor-pointer">Bentangkan Keliling</button>
        </div>
        <ExperimentMissionConsole
          stepId={step.id}
          competencyId="stem_math_circle_pi"
          missionPrompt="Atur jari-jari lingkaran ke kelipatan 7 (r = 7 cm) dan bentangkan kelilingnya untuk membuktikan K = 2 × 22/7 × 7 = 44 cm bulat!"
          currentTrialSnapshot={{ inputLabel: `r=${radiusUnits}cm`, outputLabel: `K≈${circum}cm`, xNum: radiusUnits, yNum: Number(circum) }}
          evaluateMission={() => ({
            ok: radiusUnits === 7 && unrollCircle,
            currentSummary: `r=${radiusUnits} cm, bentang=${unrollCircle ? 'Ya' : 'Belum'}`,
            expectedSummary: 'r = 7 cm + Keliling dibentangkan (44 cm)',
            diagnosticMessage: radiusUnits === 7 && unrollCircle ? 'Tepat! Pada r = 7 cm, keliling 2πr = 44 cm dan luas πr² = 154 cm² bulat sempurna!' : 'Atur jari-jari ke r = 7 cm lalu klik tombol "Bentangkan Keliling"!',
            successSpeech: 'Keliling dan luas lingkaran berjari-jari 7 cm terbukti bulat menggunakan pi 22 per 7!',
          })}
          isSolved={solved}
          onSolvedChange={setSolvedLocal}
          onInteractionResult={onInteractionResult}
          locale={locale}
        />
      </div>
    );
  }

  const isPyth = shapeMode === 'pythagoras';
  const x0 = isPyth ? 105 : 44, y0 = isPyth ? 148 : 186, ux = isPyth ? 16 : 22, uy = isPyth ? 16 : 18;
  const bU = isPyth ? Math.min(6, baseUnits) : baseUnits;
  const hU = isPyth ? Math.min(5, heightUnits) : heightUnits;
  const ax = x0, ay = y0, bx = x0 + bU * ux, by = y0;
  const cx = x0 + (isPyth ? 0 : Math.max(0, Math.min(bU, apexSkew))) * ux, cy = y0 - hU * uy;
  const dxHyp = bx - cx, dyHyp = by - cy;
  const hyp = Math.hypot(bU, hU);
  const triArea = (bU * hU) / 2;

  return (
    <div data-testid="wb-experiment-geometry-2d-lab" className="rounded-2xl border-2 bg-white/95 p-3.5 sm:p-4 shadow-xs space-y-3" style={{ borderColor: `${pal.ink}40` }}>
      <div className="fz-handwriting-heading text-lg font-bold text-[#0F172A]">
        <MathText text={step.title || (isPyth ? 'Lab Pembuktian 3 Persegi Pythagoras' : 'Meja Eksperimen Geser Sudut Segitiga')} active />
      </div>
      <svg
        ref={svgRef}
        viewBox="0 0 360 212"
        data-testid="geometry-2d-svg"
        className="w-full h-[200px] rounded-2xl border border-[#CBD5E1] bg-[#FFFDF8] touch-none select-none"
        onPointerMove={(e) => {
          if (!dragHandle || !svgRef.current) return;
          const r = svgRef.current.getBoundingClientRect();
          const gx = Math.round((((e.clientX - r.left) / Math.max(1, r.width)) * 360 - x0) / ux);
          const gy = Math.round((y0 - ((e.clientY - r.top) / Math.max(1, r.height)) * 212) / uy);
          if (dragHandle === 'apex') {
            setHeightUnits(Math.max(2, Math.min(isPyth ? 5 : 9, gy)));
            if (!isPyth) setApexSkew(Math.max(0, Math.min(bU, gx)));
          } else {
            setBaseUnits(Math.max(3, Math.min(isPyth ? 6 : 12, gx)));
          }
        }}
        onPointerUp={() => setDragHandle(null)}
      >
        {isPyth && (
          <g>
            <rect x={ax - hU * uy} y={cy} width={hU * uy} height={hU * uy} fill="#FCA5A5" fillOpacity={0.45} stroke="#DC2626" strokeWidth={1.6} />
            <text x={ax - (hU * uy) / 2} y={(ay + cy) / 2 + 4} textAnchor="middle" fontSize="10" fontWeight="800" fill="#991B1B">{hU * hU}</text>
            <rect x={ax} y={ay} width={bU * ux} height={bU * ux} fill="#93C5FD" fillOpacity={0.45} stroke="#2563EB" strokeWidth={1.6} />
            <text x={(ax + bx) / 2} y={ay + Math.min(54, (bU * ux) / 2 + 4)} textAnchor="middle" fontSize="10" fontWeight="800" fill="#1E3A8A">{bU * bU}</text>
            <polygon points={`${cx},${cy} ${bx},${by} ${bx + dyHyp},${by - dxHyp} ${cx + dyHyp},${cy - dxHyp}`} fill="#DDD6FE" fillOpacity={0.55} stroke="#7C3AED" strokeWidth={1.8} />
            <text x={(cx + bx + dyHyp) / 2} y={(cy + by - dxHyp) / 2 + 4} textAnchor="middle" fontSize="10.5" fontWeight="800" fill="#5B21B6">c² = {bU * bU + hU * hU}</text>
          </g>
        )}
        {showGhostRect && !isPyth && <rect x={ax} y={cy} width={bU * ux} height={hU * uy} fill="#FDE68A" fillOpacity={0.38} stroke="#D97706" strokeWidth={2} strokeDasharray="5 4" />}
        <polygon points={`${ax},${ay} ${bx},${by} ${cx},${cy}`} fill="#BAE6FD" fillOpacity={0.76} stroke="#0284C7" strokeWidth={2.8} />
        <circle cx={cx} cy={cy} r={10.5} data-testid="geometry-apex-handle" fill="#DC2626" stroke="#FFFFFF" strokeWidth={2.5} className="cursor-move" onPointerDown={(e) => { (e.currentTarget as SVGCircleElement).ownerSVGElement?.setPointerCapture?.(e.pointerId); setDragHandle('apex'); }} />
        <circle cx={bx} cy={by} r={10.5} data-testid="geometry-base-handle" fill="#0284C7" stroke="#FFFFFF" strokeWidth={2.5} className="cursor-ew-resize" onPointerDown={(e) => { (e.currentTarget as SVGCircleElement).ownerSVGElement?.setPointerCapture?.(e.pointerId); setDragHandle('base'); }} />
      </svg>

      {!isPyth && (
        <button type="button" data-testid="geometry-toggle-ghost-rect" onClick={() => setShowGhostRect((v) => !v)} className="w-full py-1.5 rounded-xl text-xs font-extrabold border border-[#F59E0B] bg-[#FFFBEB] text-[#92400E] cursor-pointer">
          {showGhostRect ? 'Sembunyikan Persegi Panjang Utuh' : 'Uji Bukti: Munculkan Persegi Panjang Utuh (Kenapa ½?)'}
        </button>
      )}

      <ExperimentMissionConsole
        stepId={step.id}
        competencyId="stem_math_2d_geometry_pythagoras"
        missionPrompt={isPyth ? 'Geser titik sudut biru & merah agar membentuk Tripel Pythagoras bulat 3 – 4 – 5 (c² = 25)!' : `Aktifkan bukti Persegi Panjang Utuh dan pastikan luas segitiga = ${(targetBase * targetHeight) / 2} cm²!`}
        currentTrialSnapshot={{ inputLabel: `a=${bU}, t=${hU}`, outputLabel: isPyth ? `c=${hyp.toFixed(2)}` : `L=${triArea}`, xNum: bU, yNum: isPyth ? hyp : triArea }}
        evaluateMission={() => {
          const ok = isPyth ? Math.abs(hyp - 5) < 0.05 : showGhostRect && Math.abs(triArea - (targetBase * targetHeight) / 2) < 0.5;
          return {
            ok,
            currentSummary: isPyth ? `a=${hU}, b=${bU} → c=${hyp.toFixed(2)}` : `L=${triArea} cm², Bukti=${showGhostRect ? 'Aktif' : 'Belum'}`,
            expectedSummary: isPyth ? 'Tripel 3-4-5 (c = 5)' : `Bukti Persegi Panjang aktif & L = ${(targetBase * targetHeight) / 2} cm²`,
            diagnosticMessage: ok ? 'Terbukti secara geometris di atas petak satuan!' : isPyth ? 'Atur kedua sisi siku-siku ke 3 dan 4 sehingga c² = 9 + 16 = 25 (c = 5)!' : 'Tekan tombol Persegi Panjang Utuh terlebih dulu dan sesuaikan alas/tinggi!',
            successSpeech: 'Pembuktian geometri dua dimensi berhasil diverifikasi!',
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
 * 3. CARTESIAN GRAPH: LINEAR, QUADRATIC (UNCLIPPED!), SPLDV INTERSECTION,
 *    EXPONENT/LOGARITHM, UNIT CIRCLE TRIG & CALCULUS (`cartesian_graph_lab`)
 * ============================================================================ */
export const CartesianGraphCalculusLab: React.FC<SandboxLabProps> = ({
  step,
  locale,
  isCompletedByStudent,
  onInteractionResult,
}) => {
  const pal = resolveStepPalette(step);
  const initMode = String(step.sandboxParams?.graphMode || 'quadratic');
  const [graphMode, setGraphMode] = useState<string>(initMode);
  const [solvedLocal, setSolvedLocal] = useState(false);
  const solved = isCompletedByStudent || solvedLocal;

  const [mSlope, setMSlope] = useState<number>(Number(step.sandboxParams?.m ?? 1));
  const [cInt, setCInt] = useState<number>(Number(step.sandboxParams?.c ?? 0));
  const [qa, setQa] = useState<number>(Number(step.sandboxParams?.a ?? 1));
  const [qb, setQb] = useState<number>(Number(step.sandboxParams?.b ?? -4));
  const [qc, setQc] = useState<number>(Number(step.sandboxParams?.c ?? 5)); // start D = -4 so student adjusts to hit 2 real roots or vertex!
  const [spldvSum, setSpldvSum] = useState<number>(Number(step.sandboxParams?.sumXY ?? 8)); // x + y = S
  const [spldvDiff, setSpldvDiff] = useState<number>(Number(step.sandboxParams?.diffXY ?? 2)); // x - y = D
  const [expBase, setExpBase] = useState<number>(2);
  const [trigDeg, setTrigDeg] = useState<number>(30);
  const [calcX0, setCalcX0] = useState<number>(1.0);
  const [riemannN, setRiemannN] = useState<number>(4);
  const [calcSub, setCalcSub] = useState<'derivative' | 'integral'>(String(step.sandboxParams?.calcSub || 'derivative') === 'integral' ? 'integral' : 'derivative');

  if (graphMode === 'spldv') {
    // Line 1: x + y = spldvSum => y = spldvSum - x
    // Line 2: x - y = spldvDiff => y = x - spldvDiff
    const xSol = (spldvSum + spldvDiff) / 2;
    const ySol = spldvSum - xSol;
    const ox = 110, oy = 136, u = 14;
    return (
      <div data-testid="wb-experiment-spldv-lab" className="rounded-2xl border-2 bg-white/95 p-3.5 sm:p-4 shadow-xs space-y-3" style={{ borderColor: `${pal.ink}40` }}>
        <div className="fz-handwriting-heading text-lg font-bold text-[#0F172A]">
          <MathText text={step.title || 'Lab Grafik SPLDV: Titik Potong Dua Garis Lurus'} active />
        </div>
        <svg viewBox="0 0 360 176" className="w-full h-[168px] rounded-2xl border border-[#CBD5E1] bg-[#FFFDF9]">
          <defs><clipPath id="spldv-clip"><rect x="16" y="8" width="328" height="160" /></clipPath></defs>
          <line x1={16} y1={oy} x2={344} y2={oy} stroke="#64748B" strokeWidth={1.5} />
          <line x1={ox} y1={8} x2={ox} y2={168} stroke="#64748B" strokeWidth={1.5} />
          <g clipPath="url(#spldv-clip)">
            <line x1={ox - 6 * u} y1={oy - (spldvSum + 6) * u} x2={ox + 14 * u} y2={oy - (spldvSum - 14) * u} stroke="#2563EB" strokeWidth={2.6} />
            <line x1={ox - 6 * u} y1={oy - (-6 - spldvDiff) * u} x2={ox + 14 * u} y2={oy - (14 - spldvDiff) * u} stroke="#16A34A" strokeWidth={2.6} />
            <circle cx={ox + xSol * u} cy={oy - ySol * u} r={6.5} fill="#DC2626" stroke="#FFFFFF" strokeWidth={2} />
          </g>
          <rect x={182} y={12} width={162} height={42} rx={8} fill="rgba(255,255,255,0.93)" stroke="#CBD5E1" />
          <text x={190} y={27} fontSize="9.5" fontWeight="800" fill="#1D4ED8">x + y = {spldvSum} · x - y = {spldvDiff}</text>
          <text x={190} y={44} fontSize="10.5" fontWeight="800" fill="#DC2626">Titik Potong = ({xSol}, {ySol})</text>
        </svg>
        <div className="grid grid-cols-2 gap-2">
          <div className="rounded-xl bg-[#F8FAFC] border px-3 py-1.5">
            <div className="flex justify-between text-xs font-bold"><span>x + y =</span><span>{spldvSum}</span></div>
            <input type="range" min={4} max={14} step={2} value={spldvSum} onChange={(e) => setSpldvSum(Number(e.target.value))} className="w-full accent-[#2563EB] cursor-pointer" />
          </div>
          <div className="rounded-xl bg-[#F8FAFC] border px-3 py-1.5">
            <div className="flex justify-between text-xs font-bold"><span>x - y =</span><span>{spldvDiff}</span></div>
            <input type="range" min={0} max={8} step={2} value={spldvDiff} onChange={(e) => setSpldvDiff(Number(e.target.value))} className="w-full accent-[#16A34A] cursor-pointer" />
          </div>
        </div>
        <ExperimentMissionConsole
          stepId={step.id}
          competencyId="stem_math_spldv_graph"
          missionPrompt="Geser konstanta kedua persamaan garis sehingga kedua garis berpotongan tepat di titik solusi (7, 3)!"
          currentTrialSnapshot={{ inputLabel: `S=${spldvSum}, D=${spldvDiff}`, outputLabel: `(${xSol},${ySol})`, xNum: xSol, yNum: ySol }}
          evaluateMission={() => {
            const ok = xSol === 7 && ySol === 3;
            return {
              ok,
              currentSummary: `Titik potong saat ini (${xSol}, ${ySol})`,
              expectedSummary: 'Titik potong (7, 3) → x+y=10 dan x-y=4',
              diagnosticMessage: ok ? 'Tepat! 7 + 3 = 10 dan 7 - 3 = 4 sehingga kedua garis berpotongan tepat di (7, 3)!' : `Titik potong masih di (${xSol}, ${ySol}). Hitung 7+3 untuk x+y dan 7-3 untuk x-y!`,
              successSpeech: 'Solusi grafik SPLDV adalah koordinat titik potong yang memenuhi kedua persamaan garis sekaligus!',
              misconceptionId: 'spldv_intersection_swap_xy',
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

  if (graphMode === 'exp_log') {
    const ox = 150, oy = 116, u = 20;
    const expPts: string[] = [];
    const logPts: string[] = [];
    for (let x = -3; x <= 3.2; x += 0.2) {
      const y = Math.pow(expBase, x);
      expPts.push(`${(ox + x * u).toFixed(1)},${(oy - y * u).toFixed(1)}`);
      logPts.push(`${(ox + y * u).toFixed(1)},${(oy - x * u).toFixed(1)}`);
    }
    return (
      <div data-testid="wb-experiment-explog-lab" className="rounded-2xl border-2 bg-white/95 p-3.5 sm:p-4 shadow-xs space-y-3" style={{ borderColor: `${pal.ink}40` }}>
        <div className="fz-handwriting-heading text-lg font-bold text-[#0F172A]">
          <MathText text={step.title || `Cermin Fungsi Invers: Eksponen y = ${expBase}ˣ vs Logaritma y = ᵃlog x`} active />
        </div>
        <svg viewBox="0 0 360 176" className="w-full h-[168px] rounded-2xl border border-[#CBD5E1] bg-[#FFFDF9]">
          <defs><clipPath id="explog-clip"><rect x="16" y="8" width="328" height="160" /></clipPath></defs>
          <line x1={16} y1={oy} x2={344} y2={oy} stroke="#64748B" />
          <line x1={ox} y1={8} x2={ox} y2={168} stroke="#64748B" />
          <g clipPath="url(#explog-clip)">
            <line x1={ox - 5 * u} y1={oy + 5 * u} x2={ox + 5 * u} y2={oy - 5 * u} stroke="#94A3B8" strokeDasharray="4 4" />
            <polyline points={expPts.join(' ')} fill="none" stroke="#2563EB" strokeWidth={2.6} />
            <polyline points={logPts.join(' ')} fill="none" stroke="#16A34A" strokeWidth={2.6} />
          </g>
          <text x={22} y={24} fontSize="9.5" fontWeight="800" fill="#1D4ED8">Biru: y = {expBase}ˣ (Lewat 0,1) · Hijau: y = log_{expBase}(x) (Lewat 1,0)</text>
        </svg>
        <input type="range" min={2} max={4} step={0.5} value={expBase} onChange={(e) => setExpBase(Number(e.target.value))} className="w-full accent-[#2563EB] cursor-pointer" />
        <ExperimentMissionConsole
          stepId={step.id}
          competencyId="stem_math_exponents_logarithms"
          missionPrompt="Atur basis a sehingga nilai eksponen di x = 2 tepat bernilai y = 9 (yakni ᵃlog 9 = 2)!"
          currentTrialSnapshot={{ inputLabel: `a=${expBase}`, outputLabel: `a²=${expBase * expBase}`, xNum: expBase, yNum: expBase * expBase }}
          evaluateMission={() => ({
            ok: expBase === 3,
            currentSummary: `Basis a = ${expBase} → a² = ${expBase * expBase}`,
            expectedSummary: 'Basis a = 3 (3² = 9 dan ³log 9 = 2)',
            diagnosticMessage: expBase === 3 ? 'Tepat! Eksponen 3² = 9 berkebalikan langsung dengan ³log 9 = 2 sebagai cermin terhadap garis y = x!' : `Pada basis ${expBase}, a² = ${expBase * expBase} (belum 9)!`,
            successSpeech: 'Hubungan saling invers antara eksponen dan logaritma terbukti sempurna!',
          })}
          isSolved={solved}
          onSolvedChange={setSolvedLocal}
          onInteractionResult={onInteractionResult}
          locale={locale}
        />
      </div>
    );
  }

  if (graphMode === 'trig_unit_circle') {
    const rad = (trigDeg * Math.PI) / 180;
    const sinV = Math.sin(rad), cosV = Math.cos(rad);
    const wavePts: string[] = [];
    for (let d = 0; d <= 360; d += 8) wavePts.push(`${(158 + (d / 360) * 184).toFixed(1)},${(86 - Math.sin((d * Math.PI) / 180) * 50).toFixed(1)}`);
    return (
      <div data-testid="wb-experiment-trig-lab" className="rounded-2xl border-2 bg-white/95 p-3.5 sm:p-4 shadow-xs space-y-3" style={{ borderColor: `${pal.ink}40` }}>
        <svg viewBox="0 0 360 168" className="w-full h-[160px] rounded-2xl border border-[#CBD5E1] bg-[#0F172A]">
          <circle cx={76} cy={86} r={50} fill="none" stroke="#475569" strokeWidth={1.8} />
          <line x1={76} y1={86} x2={76 + cosV * 50} y2={86} stroke="#38BDF8" strokeWidth={3} />
          <line x1={76 + cosV * 50} y1={86} x2={76 + cosV * 50} y2={86 - sinV * 50} stroke="#FB7185" strokeWidth={3} />
          <line x1={158} y1={86} x2={342} y2={86} stroke="#475569" />
          <polyline points={wavePts.join(' ')} fill="none" stroke="#FB7185" strokeWidth={2.4} />
          <circle cx={158 + (trigDeg / 360) * 184} cy={86 - sinV * 50} r={5.5} fill="#FACC15" />
          <text x={180} y={156} textAnchor="middle" fontSize="9.8" fontWeight="800" fill="#F8FAFC">θ = {trigDeg}° → sin θ = {sinV.toFixed(3)} · cos θ = {cosV.toFixed(3)}</text>
        </svg>
        <input type="range" min={0} max={360} step={15} value={trigDeg} onChange={(e) => setTrigDeg(Number(e.target.value))} className="w-full accent-[#0284C7] cursor-pointer" />
        <ExperimentMissionConsole
          stepId={step.id}
          competencyId="stem_math_trigonometry_unit_circle"
          missionPrompt="Putar sudut di Kuadran II (90° < θ < 180°) pada titik di mana nilai sin θ positif +0,500 sedangkan cos θ bernilai negatif!"
          currentTrialSnapshot={{ inputLabel: `θ=${trigDeg}°`, outputLabel: `sin=${sinV.toFixed(2)}`, xNum: trigDeg, yNum: sinV }}
          evaluateMission={() => ({
            ok: trigDeg === 150,
            currentSummary: `θ=${trigDeg}° (sin=${sinV.toFixed(3)}, cos=${cosV.toFixed(3)})`,
            expectedSummary: 'θ = 150° (sin 150° = +0,5 dan cos 150° = -½√3)',
            diagnosticMessage: trigDeg === 150 ? 'Tepat! Di Kuadran II (180° - 30° = 150°), proyeksi tegak sin bernilai +0,5 sedangkan proyeksi mendatar cos di kiri sumbu-Y bernilai negatif!' : 'Cari sudut di antara 90° dan 180° yang memiliki sin θ = 0,500 (relasi 180° - 30°)!',
            successSpeech: 'Tanda kuadran lingkaran satuan trigonometri terbukti akurat!',
          })}
          isSolved={solved}
          onSolvedChange={setSolvedLocal}
          onInteractionResult={onInteractionResult}
          locale={locale}
        />
      </div>
    );
  }

  if (graphMode === 'calculus') {
    const cx0 = 56, cy0 = 148, sx = 82, sy = 14;
    const curvePts: string[] = [];
    for (let x = 0; x <= 3.1; x += 0.1) curvePts.push(`${(cx0 + x * sx).toFixed(1)},${(cy0 - x * x * sy).toFixed(1)}`);
    const y0 = calcX0 * calcX0, slope = 2 * calcX0, dxR = 3 / riemannN;
    let riemannSum = 0;
    for (let i = 0; i < riemannN; i++) { const xm = (i + 0.5) * dxR; riemannSum += xm * xm * dxR; }

    return (
      <div data-testid="wb-experiment-calculus-lab" className="rounded-2xl border-2 bg-white/95 p-3.5 sm:p-4 shadow-xs space-y-3" style={{ borderColor: `${pal.ink}40` }}>
        <div className="flex gap-1.5">
          <button type="button" onClick={() => setCalcSub('derivative')} className={`px-3 py-1 rounded-xl text-xs font-extrabold border cursor-pointer ${calcSub === 'derivative' ? 'bg-[#1D4ED8] text-white' : 'bg-[#F8FAFC]'}`}>Turunan f&apos;(x)</button>
          <button type="button" onClick={() => setCalcSub('integral')} className={`px-3 py-1 rounded-xl text-xs font-extrabold border cursor-pointer ${calcSub === 'integral' ? 'bg-[#15803D] text-white' : 'bg-[#F8FAFC]'}`}>Integral Riemann</button>
        </div>
        <svg viewBox="0 0 360 166" className="w-full h-[160px] rounded-2xl border border-[#CBD5E1] bg-[#FFFDF9]">
          <line x1={40} y1={cy0} x2={330} y2={cy0} stroke="#475569" strokeWidth={1.8} />
          <line x1={cx0} y1={16} x2={cx0} y2={156} stroke="#475569" strokeWidth={1.8} />
          {calcSub === 'integral' && Array.from({ length: riemannN }).map((_, i) => {
            const xm = (i + 0.5) * dxR, h = xm * xm * sy;
            return <rect key={i} x={cx0 + i * dxR * sx} y={cy0 - h} width={dxR * sx} height={h} fill="#86EFAC" fillOpacity={0.55} stroke="#16A34A" strokeWidth={0.8} />;
          })}
          <polyline points={curvePts.join(' ')} fill="none" stroke="#1D4ED8" strokeWidth={2.8} />
          {calcSub === 'derivative' && (
            <>
              <line x1={cx0 + (calcX0 - 0.8) * sx} y1={cy0 - (y0 - slope * 0.8) * sy} x2={cx0 + (calcX0 + 0.8) * sx} y2={cy0 - (y0 + slope * 0.8) * sy} stroke="#DC2626" strokeWidth={2.4} />
              <circle cx={cx0 + calcX0 * sx} cy={cy0 - y0 * sy} r={5.5} fill="#DC2626" />
            </>
          )}
          <text x={180} y={24} textAnchor="middle" fontSize="10" fontWeight="800" fill="#0F172A">
            {calcSub === 'derivative' ? `f(x)=x² di x=${calcX0.toFixed(1)} → Gradien Singgung f'(${calcX0.toFixed(1)}) = ${slope.toFixed(1)}` : `∫₀³ x² dx = 9,00 · Poligon Riemann (N=${riemannN}) ≈ ${riemannSum.toFixed(2)}`}
          </text>
        </svg>
        {calcSub === 'derivative' ? (
          <input type="range" min={0.2} max={2.8} step={0.2} value={calcX0} onChange={(e) => setCalcX0(Number(e.target.value))} className="w-full accent-[#DC2626] cursor-pointer" />
        ) : (
          <input type="range" min={2} max={30} step={2} value={riemannN} onChange={(e) => setRiemannN(Number(e.target.value))} className="w-full accent-[#16A34A] cursor-pointer" />
        )}
        <ExperimentMissionConsole
          stepId={step.id}
          competencyId="stem_math_calculus_derivative_integral"
          missionPrompt={calcSub === 'integral' ? 'Perhalus jumlah persegi panjang Riemann hingga galat luas terhadap nilai eksak 9,00 kurang dari 0,03 (N ≥ 24)!' : 'Geser titik singgung x₀ pada kurva f(x) = x² hingga gradien garis singgungnya tepat bernilai m = 4,0!'}
          currentTrialSnapshot={{ inputLabel: calcSub === 'integral' ? `N=${riemannN}` : `x=${calcX0.toFixed(1)}`, outputLabel: calcSub === 'integral' ? riemannSum.toFixed(2) : `m=${slope.toFixed(1)}`, xNum: calcSub === 'integral' ? riemannN : calcX0, yNum: calcSub === 'integral' ? riemannSum : slope }}
          evaluateMission={() => ({
            ok: calcSub === 'integral' ? riemannN >= 24 : Math.abs(slope - 4) < 0.05,
            currentSummary: calcSub === 'integral' ? `N=${riemannN}, Luas≈${riemannSum.toFixed(2)}` : `x=${calcX0.toFixed(1)}, f'(x)=${slope.toFixed(1)}`,
            expectedSummary: calcSub === 'integral' ? 'N ≥ 24 (mendekati 9,00)' : 'x = 2,0 → f\'(2) = 4,0',
            diagnosticMessage: (calcSub === 'integral' ? riemannN >= 24 : Math.abs(slope - 4) < 0.05) ? 'Konsep limit kalkulus terbukti secara visual!' : calcSub === 'integral' ? 'Perbanyak partisi N hingga ≥ 24!' : 'Karena f\'(x) = 2x, geser x ke angka 2,0 agar gradien 2(2) = 4,0!',
            successSpeech: 'Inti kalkulus diferensial dan integral Riemann berhasil dibuktikan!',
          })}
          isSolved={solved}
          onSolvedChange={setSolvedLocal}
          onInteractionResult={onInteractionResult}
          locale={locale}
        />
      </div>
    );
  }

  // Linear or Quadratic Plotter (with dynamic auto-scaling + clean SVG <clipPath> so parabola NEVER clips awkwardly!)
  const isLin = graphMode === 'linear';
  const ox = 180, oy = 112, u = 14;
  const fn = (x: number) => (isLin ? mSlope * x + cInt : qa * x * x + qb * x + qc);
  const pts: string[] = [];
  for (let x = -11; x <= 11; x += 0.2) {
    const y = fn(x);
    pts.push(`${(ox + x * u).toFixed(1)},${Math.max(-40, Math.min(240, oy - y * u)).toFixed(1)}`);
  }
  const disc = qb * qb - 4 * qa * qc;
  const xp = qa !== 0 ? -qb / (2 * qa) : 0, yp = fn(xp);

  return (
    <div data-testid="wb-experiment-cartesian-lab" className="rounded-2xl border-2 bg-white/95 p-3.5 sm:p-4 shadow-xs space-y-3" style={{ borderColor: `${pal.ink}40` }}>
      <div className="flex flex-wrap gap-1">
        {[
          { id: 'quadratic', label: 'Parabola Kuadrat' },
          { id: 'linear', label: 'Garis Lurus' },
          { id: 'spldv', label: 'SPLDV 2 Garis' },
          { id: 'exp_log', label: 'Eksponen & Log' },
        ].map((b) => (
          <button key={b.id} type="button" onClick={() => setGraphMode(b.id)} className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold border cursor-pointer ${graphMode === b.id ? 'bg-[#0F172A] text-white' : 'bg-[#F8FAFC]'}`}>{b.label}</button>
        ))}
      </div>

      <svg viewBox="0 0 360 184" className="w-full h-[176px] rounded-2xl border border-[#CBD5E1] bg-[#FFFDF9]">
        <defs><clipPath id="quad-frame-clip"><rect x="16" y="8" width="328" height="168" rx="8" /></clipPath></defs>
        <line x1={16} y1={oy} x2={344} y2={oy} stroke="#475569" strokeWidth={1.6} />
        <line x1={ox} y1={8} x2={ox} y2={176} stroke="#475569" strokeWidth={1.6} />
        <g clipPath="url(#quad-frame-clip)">
          <polyline points={pts.join(' ')} fill="none" stroke="#7C3AED" strokeWidth={2.8} />
          {!isLin && <circle cx={ox + xp * u} cy={oy - yp * u} r={5} fill="#DC2626" stroke="#FFFFFF" strokeWidth={1.8} />}
        </g>
        <rect x={14} y={10} width={186} height={24} rx={7} fill="rgba(255,255,255,0.93)" stroke="#CBD5E1" />
        <text x={20} y={26} fontSize="9.8" fontWeight="800" fill="#4C1D95">
          {isLin ? `y = ${mSlope}x ${cInt >= 0 ? `+ ${cInt}` : `- ${Math.abs(cInt)}`}` : `D = b²-4ac = ${disc} (${disc > 0 ? '2 Akar Real' : disc === 0 ? '1 Akar Kembar!' : 'Melayang D<0'})`}
        </text>
      </svg>

      {isLin ? (
        <div className="grid grid-cols-2 gap-2">
          <div className="rounded-xl bg-[#F8FAFC] border px-3 py-1.5">
            <div className="flex justify-between text-xs font-bold"><span>Gradien m:</span><span>{mSlope}</span></div>
            <input type="range" min={-4} max={4} step={0.5} value={mSlope} onChange={(e) => setMSlope(Number(e.target.value))} className="w-full accent-[#7C3AED] cursor-pointer" />
          </div>
          <div className="rounded-xl bg-[#F8FAFC] border px-3 py-1.5">
            <div className="flex justify-between text-xs font-bold"><span>Potong Y (c):</span><span>{cInt}</span></div>
            <input type="range" min={-5} max={5} step={1} value={cInt} onChange={(e) => setCInt(Number(e.target.value))} className="w-full accent-[#0284C7] cursor-pointer" />
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-3 gap-1.5">
          {[
            { lbl: 'a', v: qa, min: -2, max: 2, set: (n: number) => setQa(n === 0 ? 1 : n) },
            { lbl: 'b', v: qb, min: -6, max: 6, set: setQb },
            { lbl: 'c', v: qc, min: -6, max: 6, set: setQc },
          ].map((it) => (
            <div key={it.lbl} className="rounded-xl bg-[#F8FAFC] border px-2.5 py-1.5">
              <div className="flex justify-between text-xs font-extrabold"><span>{it.lbl}:</span><span>{it.v}</span></div>
              <input type="range" min={it.min} max={it.max} step={1} value={it.v} onChange={(e) => it.set(Number(e.target.value))} className="w-full accent-[#7C3AED] cursor-pointer" />
            </div>
          ))}
        </div>
      )}

      <ExperimentMissionConsole
        stepId={step.id}
        competencyId="stem_math_functions_quadratic_linear"
        missionPrompt={isLin ? 'Atur persamaan garis agar melalui titik (0, 2) dengan kemiringan turun m = -2!' : 'Ubah koefisien fungsi kuadrat agar kurva tepat MENYINGGUNG sumbu-X di 1 titik akar kembar (Diskriminan D = b² - 4ac = 0)!'}
        currentTrialSnapshot={{ inputLabel: isLin ? `m=${mSlope}, c=${cInt}` : `${qa},${qb},${qc}`, outputLabel: isLin ? `y(1)=${mSlope + cInt}` : `D=${disc}`, xNum: isLin ? mSlope : qc, yNum: isLin ? cInt : disc }}
        evaluateMission={() => {
          const ok = isLin ? mSlope === -2 && cInt === 2 : disc === 0;
          return {
            ok,
            currentSummary: isLin ? `y = ${mSlope}x + ${cInt}` : `D = (${qb})² - 4(${qa})(${qc}) = ${disc}`,
            expectedSummary: isLin ? 'y = -2x + 2' : 'D = 0 (Menyinggung sumbu-X / Akar Kembar)',
            diagnosticMessage: ok ? 'Presisi! Saat D = 0 titik puncak parabola tepat menyentuh sumbu-X!' : isLin ? 'Atur m = -2 dan c = 2!' : `Diskriminan saat ini D = ${disc} (belum 0). Contoh untuk a=1, b=-4 maka c harus bernilai 4 agar (-4)² - 4(1)(4) = 0!`,
            successSpeech: 'Hubungan nilai diskriminan terhadap titik potong kurva kuadrat terbukti akurat!',
            misconceptionId: 'quadratic_discriminant_sign_error',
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
 * 4. STATISTICS & PROBABILITY LAB (`stats_prob_lab`) WITH MISSION CONSOLE
 * ============================================================================ */
export const StatsProbabilityLab: React.FC<SandboxLabProps> = ({
  step,
  locale,
  isCompletedByStudent,
  onInteractionResult,
}) => {
  const pal = resolveStepPalette(step);
  const isProb = String(step.sandboxParams?.mode || 'statistics') === 'probability';
  const [targetSum, setTargetSum] = useState<number>(4);
  const [dataVals, setDataVals] = useState<number[]>([4, 6, 7, 8, 10]);
  const [solvedLocal, setSolvedLocal] = useState(false);
  const solved = isCompletedByStudent || solvedLocal;

  if (isProb) {
    let favCount = 0;
    for (let d1 = 1; d1 <= 6; d1++) for (let d2 = 1; d2 <= 6; d2++) if (d1 + d2 === targetSum) favCount++;
    return (
      <div data-testid="wb-experiment-probability-lab" className="rounded-2xl border-2 bg-white/95 p-3.5 sm:p-4 shadow-xs space-y-3" style={{ borderColor: `${pal.ink}40` }}>
        <div className="grid grid-cols-6 gap-1 max-w-[270px] mx-auto text-center text-[10px] font-extrabold">
          {Array.from({ length: 36 }).map((_, idx) => {
            const d1 = Math.floor(idx / 6) + 1, d2 = (idx % 6) + 1;
            const hit = d1 + d2 === targetSum;
            return <div key={idx} className={`py-1 rounded-md border ${hit ? 'bg-[#16A34A] text-white border-[#15803D]' : 'bg-[#F8FAFC] text-[#64748B]'}`}>{d1},{d2}</div>;
          })}
        </div>
        <input type="range" min={2} max={12} value={targetSum} onChange={(e) => setTargetSum(Number(e.target.value))} className="w-full accent-[#16A34A] cursor-pointer" />
        <ExperimentMissionConsole
          stepId={step.id}
          competencyId="stem_math_probability_sample_space"
          missionPrompt="Temukan jumlah dua mata dadu yang memiliki peluang PALING BESAR muncul di ruang sampel 36 (yakni P = 6/36 = 1/6)!"
          currentTrialSnapshot={{ inputLabel: `Jumlah=${targetSum}`, outputLabel: `${favCount}/36`, xNum: targetSum, yNum: favCount }}
          evaluateMission={() => ({
            ok: targetSum === 7,
            currentSummary: `Jumlah ${targetSum} → ${favCount}/36`,
            expectedSummary: 'Jumlah = 7 (6 pasangan / 36 = 1/6)',
            diagnosticMessage: targetSum === 7 ? 'Tepat! Diagonal (1,6)..(6,1) memiliki 6 pasangan sehingga jumlah 7 paling sering muncul!' : `Jumlah ${targetSum} hanya memiliki ${favCount} pasangan dari 36!`,
            successSpeech: 'Ruang sampel dua dadu terbukti memiliki puncak peluang pada jumlah 7!',
          })}
          isSolved={solved}
          onSolvedChange={setSolvedLocal}
          onInteractionResult={onInteractionResult}
          locale={locale}
        />
      </div>
    );
  }

  const sorted = [...dataVals].sort((a, b) => a - b);
  const mean = Number((sorted.reduce((s, v) => s + v, 0) / sorted.length).toFixed(1));
  const median = sorted[2];
  return (
    <div data-testid="wb-experiment-stats-lab" className="rounded-2xl border-2 bg-white/95 p-3.5 sm:p-4 shadow-xs space-y-3" style={{ borderColor: `${pal.ink}40` }}>
      <div className="grid grid-cols-5 gap-2 items-end h-[116px] pt-3 px-3 rounded-2xl bg-[#F8FAFC] border border-[#CBD5E1]">
        {dataVals.map((v, idx) => (
          <div key={idx} className="flex flex-col items-center gap-1">
            <span className="text-xs font-extrabold text-[#1E3A8A]">{v}</span>
            <div className="w-full rounded-t-lg bg-[#3B82F6]" style={{ height: `${Math.max(12, v * 4.5)}px` }} />
            <div className="flex gap-0.5">
              <button type="button" onClick={() => setDataVals((arr) => arr.map((x, i) => (i === idx ? Math.max(1, x - 1) : x)))} className="w-5 h-5 rounded-sm bg-white border text-xs font-bold cursor-pointer">-</button>
              <button type="button" onClick={() => setDataVals((arr) => arr.map((x, i) => (i === idx ? Math.min(20, x + 1) : x)))} className="w-5 h-5 rounded-sm bg-white border text-xs font-bold cursor-pointer">+</button>
            </div>
          </div>
        ))}
      </div>
      <div className="px-3 py-1.5 rounded-xl bg-[#EFF6FF] text-xs font-extrabold text-[#1E3A8A] flex justify-between">
        <span>Urut: {sorted.join(', ')}</span>
        <span>Mean = {mean} · Median = {median}</span>
      </div>
      <ExperimentMissionConsole
        stepId={step.id}
        competencyId="stem_math_statistics_central"
        missionPrompt="Ubah batang data ke-5 (pencilan atas) sehingga Mean naik menjadi ≥ 8,0 TANPA mengubah nilai Median (Median tetap 7)!"
        currentTrialSnapshot={{ inputLabel: sorted.join(','), outputLabel: `Mean=${mean}, Med=${median}`, xNum: mean, yNum: median }}
        evaluateMission={() => ({
          ok: mean >= 8.0 && median === 7,
          currentSummary: `Mean = ${mean}, Median = ${median}`,
          expectedSummary: 'Mean ≥ 8,0 dan Median tetap 7',
          diagnosticMessage: mean >= 8.0 && median === 7 ? 'Terbukti! Nilai ekstrem (outlier) menarik rata-rata Mean ke atas sementara Median di tengah tetap kebal di angka 7!' : 'Pastikan angka urutan tengah tetap 7 dan naikkan batang paling kanan agar total jumlah ≥ 40 (Mean ≥ 8,0)!',
          successSpeech: 'Ketahanan Median terhadap pencilan ekstrem dibanding Mean terbukti nyata!',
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
 * 5. NUMBER SEQUENCE LAB (`number_sequence_lab`) WITH MISSION CONSOLE
 * ============================================================================ */
export const NumberSequenceLab: React.FC<SandboxLabProps> = ({
  step,
  locale,
  isCompletedByStudent,
  onInteractionResult,
}) => {
  const pal = resolveStepPalette(step);
  const [seqType, setSeqType] = useState<'arith' | 'geom'>(String(step.sandboxParams?.seqType || 'arith') === 'geom' ? 'geom' : 'arith');
  const [a1, setA1] = useState<number>(2);
  const [stepDiff, setStepDiff] = useState<number>(3);
  const [solvedLocal, setSolvedLocal] = useState(false);
  const solved = isCompletedByStudent || solvedLocal;

  const terms = Array.from({ length: 5 }).map((_, i) => (seqType === 'arith' ? a1 + i * stepDiff : a1 * Math.pow(Math.min(3, stepDiff), i)));
  const maxT = Math.max(...terms, 10);

  return (
    <div data-testid="wb-experiment-sequence-lab" className="rounded-2xl border-2 bg-white/95 p-3.5 sm:p-4 shadow-xs space-y-3" style={{ borderColor: `${pal.ink}40` }}>
      <div className="flex gap-1.5">
        <button type="button" onClick={() => setSeqType('arith')} className={`flex-1 py-1 rounded-xl text-xs font-extrabold border cursor-pointer ${seqType === 'arith' ? 'bg-[#0284C7] text-white' : 'bg-[#F8FAFC]'}`}>Aritmatika (+b)</button>
        <button type="button" onClick={() => setSeqType('geom')} className={`flex-1 py-1 rounded-xl text-xs font-extrabold border cursor-pointer ${seqType === 'geom' ? 'bg-[#7C3AED] text-white' : 'bg-[#F8FAFC]'}`}>Geometri (×r)</button>
      </div>
      <div className="grid grid-cols-5 gap-2 items-end h-[108px] px-3 pt-3 pb-1 rounded-2xl bg-[#F8FAFC] border border-[#CBD5E1]">
        {terms.map((t, i) => (
          <div key={i} className="flex flex-col items-center gap-0.5">
            <span className="text-[10px] font-extrabold">{t}</span>
            <div className="w-full rounded-t-md bg-[#6366F1]" style={{ height: `${Math.max(10, (t / maxT) * 68)}px` }} />
            <span className="text-[9px] font-bold text-[#64748B]">U{i + 1}</span>
          </div>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-2">
        <div className="rounded-xl bg-[#F8FAFC] border px-3 py-1.5">
          <div className="flex justify-between text-xs font-bold"><span>Suku Awal a:</span><span>{a1}</span></div>
          <input type="range" min={1} max={6} value={a1} onChange={(e) => setA1(Number(e.target.value))} className="w-full accent-[#0284C7] cursor-pointer" />
        </div>
        <div className="rounded-xl bg-[#F8FAFC] border px-3 py-1.5">
          <div className="flex justify-between text-xs font-bold"><span>{seqType === 'arith' ? 'Beda b:' : 'Rasio r:'}</span><span>{seqType === 'geom' ? Math.min(3, stepDiff) : stepDiff}</span></div>
          <input type="range" min={2} max={seqType === 'geom' ? 3 : 6} value={stepDiff} onChange={(e) => setStepDiff(Number(e.target.value))} className="w-full accent-[#7C3AED] cursor-pointer" />
        </div>
      </div>
      <ExperimentMissionConsole
        stepId={step.id}
        competencyId="stem_math_sequences_series"
        missionPrompt="Atur Barisan Geometri (pembelahan bakteri ×2) mulai dari 3 bakteri awal sehingga suku ke-5 tepat berjumlah U₅ = 48!"
        currentTrialSnapshot={{ inputLabel: `a=${a1}, b/r=${stepDiff}`, outputLabel: `U₅=${terms[4]}`, xNum: a1, yNum: terms[4] }}
        evaluateMission={() => ({
          ok: seqType === 'geom' && terms[4] === 48,
          currentSummary: `${seqType.toUpperCase()} → U₅ = ${terms[4]}`,
          expectedSummary: 'Geometri a=3, r=2 → U₅ = 3 × 2⁴ = 48',
          diagnosticMessage: seqType === 'geom' && terms[4] === 48 ? 'Tepat! U₅ = 3 × 2^(5-1) = 3 × 16 = 48!' : 'Pilih mode Geometri lalu atur a = 3 dan rasio r = 2!',
          successSpeech: 'Pertumbuhan barisan geometri terbukti tepat pada suku ke-5 sama dengan 48!',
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
 * 6. VISUAL FRACTION GRID SLICER (DENOMINATORS UP TO 12 + MULTIPLICATION OVERLAP!)
 * ============================================================================ */
function gcd(a: number, b: number): number {
  return b === 0 ? Math.abs(a) : gcd(b, a % b);
}

export const FractionGridVisualMixer: React.FC<SandboxLabProps> = ({
  step,
  locale,
  isCompletedByStudent,
  onInteractionResult,
}) => {
  const pal = resolveStepPalette(step);
  const a = Number(step.sandboxParams?.n1 || 2);
  const b = Math.max(2, Math.min(12, Number(step.sandboxParams?.d1 || 3)));
  const c = Number(step.sandboxParams?.n2 || 1);
  const d = Math.max(2, Math.min(12, Number(step.sandboxParams?.d2 || 4)));
  const [op, setOp] = useState<'+' | '-' | '×'>(String(step.sandboxParams?.op || '+') === '-' ? '-' : String(step.sandboxParams?.op) === '*' ? '×' : '+');

  const [crossSliced, setCrossSliced] = useState<boolean>(false);
  const [combined, setCombined] = useState<boolean>(false);
  const [solvedLocal, setSolvedLocal] = useState<boolean>(false);
  const solved = isCompletedByStudent || solvedLocal;

  const lcd = op === '×' ? b * d : (b * d) / gcd(b, d);
  const eq1 = a * (lcd / b);
  const eq2 = c * (lcd / d);
  const resNum = op === '×' ? a * c : op === '+' ? eq1 + eq2 : Math.max(0, eq1 - eq2);

  return (
    <div data-testid="wb-experiment-fraction-mixer-lab" className="rounded-2xl border-2 bg-white/95 p-3.5 sm:p-4 shadow-xs space-y-3" style={{ borderColor: `${pal.ink}40` }}>
      <div className="flex items-center justify-between gap-2">
        <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider text-white" style={{ backgroundColor: pal.ink }}>
          LAB PECAHAN VISUAL (PENYEBUT HINGGA 12)
        </span>
        <div className="flex gap-1">
          {(['+', '-', '×'] as const).map((o) => (
            <button key={o} type="button" onClick={() => { setOp(o); setCrossSliced(false); setCombined(false); }} className={`w-7 h-7 rounded-lg text-xs font-extrabold border cursor-pointer ${op === o ? 'bg-[#0F172A] text-white' : 'bg-[#F8FAFC]'}`}>{o}</button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-3 gap-2 items-center text-center">
        <div className="space-y-1">
          <div className="text-xs font-extrabold text-[#0369A1]">{crossSliced && op !== '×' ? `${eq1}/${lcd}` : `${a}/${b}`}</div>
          <div className="grid border-2 border-[#0284C7] rounded-xl overflow-hidden aspect-square bg-white" style={{ gridTemplateColumns: `repeat(${Math.min(6, b)}, minmax(0, 1fr))` }}>
            {Array.from({ length: Math.min(12, b) }).map((_, idx) => <div key={idx} className={`border border-[#93C5FD]/60 ${idx < a ? 'bg-[#38BDF8]' : 'bg-white'}`} />)}
          </div>
        </div>
        <div className="space-y-1">
          <div className="text-xs font-extrabold text-[#15803D]">{op} {crossSliced && op !== '×' ? `${eq2}/${lcd}` : `${c}/${d}`}</div>
          <div className="grid border-2 border-[#16A34A] rounded-xl overflow-hidden aspect-square bg-white" style={{ gridTemplateRows: `repeat(${Math.min(6, d)}, minmax(0, 1fr))` }}>
            {Array.from({ length: Math.min(12, d) }).map((_, idx) => <div key={idx} className={`border border-[#86EFAC]/60 ${idx < c ? 'bg-[#4ADE80]' : 'bg-white'}`} />)}
          </div>
        </div>
        <div className="space-y-1">
          <div className="text-xs font-extrabold text-[#6D28D9]">= {combined ? `${resNum}/${lcd}` : '?'}</div>
          <div className="grid border-2 border-dashed border-[#7C3AED] rounded-xl overflow-hidden aspect-square bg-[#FAF5FF]" style={{ gridTemplateColumns: `repeat(${Math.min(6, b)}, minmax(0, 1fr))` }}>
            {Array.from({ length: Math.min(24, lcd) }).map((_, idx) => <div key={idx} className={`border border-[#DDD6FE] ${combined && idx < resNum ? 'bg-[#7C3AED]' : 'bg-transparent'}`} />)}
          </div>
        </div>
      </div>

      <div className="flex gap-2">
        <button type="button" data-testid="fraction-slice-kpk-btn" onClick={() => setCrossSliced(true)} className="flex-1 py-2 px-3 rounded-xl text-xs font-extrabold bg-[#0284C7] text-white cursor-pointer">
          1. Samakan Petak (Per {lcd})
        </button>
        <button type="button" data-testid="fraction-combine-btn" disabled={!crossSliced} onClick={() => setCombined(true)} className={`flex-1 py-2 px-3 rounded-xl text-xs font-extrabold cursor-pointer ${!crossSliced ? 'bg-[#E2E8F0] text-[#94A3B8]' : 'bg-[#15803D] text-white'}`}>
          2. Hitung Petak Hasil
        </button>
      </div>

      <ExperimentMissionConsole
        stepId={step.id}
        competencyId="stem_math_fractions_operations"
        missionPrompt={`Selesaikan langkah 1 (Samakan Petak KPK per ${lcd}) DAN langkah 2 (Gabungkan) untuk membuktikan hasil ${resNum}/${lcd}!`}
        currentTrialSnapshot={{ inputLabel: `${a}/${b} ${op} ${c}/${d}`, outputLabel: combined ? `${resNum}/${lcd}` : 'Belum', xNum: lcd, yNum: resNum }}
        evaluateMission={() => ({
          ok: crossSliced && combined,
          currentSummary: combined ? `${resNum}/${lcd}` : 'Belum digabung',
          expectedSummary: `${resNum}/${lcd}`,
          diagnosticMessage: crossSliced && combined ? `Tepat! Setelah penyebut disamakan ke ${lcd}, hasil akhirnya adalah ${resNum}/${lcd}!` : 'Lakukan langkah 1 (Samakan Petak) lalu langkah 2 (Hitung Petak Hasil) terlebih dulu!',
          successSpeech: `Operasi pecahan terbukti menghasilkan ${resNum} per ${lcd}!`,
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
 * 7. ALGEBRA TWO-PAN BALANCE (`algebra_live_scale`) WITH MISSION CONSOLE
 * ============================================================================ */
export const AlgebraLiveScaleLab: React.FC<SandboxLabProps> = ({
  step,
  locale,
  isCompletedByStudent,
  onInteractionResult,
}) => {
  const pal = resolveStepPalette(step);
  const initA = Math.max(1, Number(step.sandboxParams?.a || 3));
  const initB = Number(step.sandboxParams?.b ?? -5);
  const initC = Number(step.sandboxParams?.c ?? 16);
  const trueX = (initC - initB) / initA;

  const [coefX, setCoefX] = useState<number>(initA);
  const [constLeft, setConstLeft] = useState<number>(initB);
  const [constRight, setConstRight] = useState<number>(initC);
  const [tiltDeg, setTiltDeg] = useState<number>(0);
  const [solvedLocal, setSolvedLocal] = useState<boolean>(false);
  const solved = isCompletedByStudent || solvedLocal;

  const applyBothSides = (kind: 'addConst' | 'divCoef', val: number) => {
    setTiltDeg(0);
    if (kind === 'addConst') {
      setConstLeft(constLeft + val);
      setConstRight(constRight + val);
    } else if (kind === 'divCoef' && constLeft === 0 && coefX > 0) {
      setCoefX(1);
      setConstRight(Number((constRight / val).toFixed(2)));
    }
  };

  const fmtLeft = `${coefX === 1 ? 'x' : `${coefX}x`}${constLeft === 0 ? '' : constLeft > 0 ? ` + ${constLeft}` : ` - ${Math.abs(constLeft)}`}`;

  return (
    <div data-testid="wb-experiment-algebra-scale-lab" className="rounded-2xl border-2 bg-white/95 p-3.5 sm:p-4 shadow-xs space-y-3" style={{ borderColor: `${pal.ink}40` }}>
      <svg viewBox="0 0 360 140" className="w-full h-[134px] rounded-2xl border border-[#CBD5E1] bg-[#F8FAFC]">
        <polygon points="180,92 162,130 198,130" fill="#475569" />
        <g transform={`rotate(${tiltDeg}, 180, 92)`} style={{ transition: 'transform 260ms ease-out' }}>
          <line x1={52} y1={92} x2={308} y2={92} stroke="#1E293B" strokeWidth={5} strokeLinecap="round" />
          <rect x={30} y={48} width={108} height={38} rx={10} fill="#EDE9FE" stroke="#7C3AED" strokeWidth={2.2} />
          <text x={84} y={72} textAnchor="middle" fontSize="14" fontWeight="800" fill="#4C1D95">{fmtLeft}</text>
          <rect x={222} y={48} width={108} height={38} rx={10} fill="#DCFCE7" stroke="#16A34A" strokeWidth={2.2} />
          <text x={276} y={72} textAnchor="middle" fontSize="14" fontWeight="800" fill="#14532D">{constRight}</text>
        </g>
      </svg>
      <div className="flex flex-wrap gap-1.5">
        {constLeft !== 0 && (
          <button type="button" data-testid="algebra-op-cancel-const" onClick={() => applyBothSides('addConst', -constLeft)} className="px-3 py-1.5 rounded-xl text-xs font-extrabold bg-[#1D4ED8] text-white cursor-pointer">
            {constLeft < 0 ? `+ ${Math.abs(constLeft)} Kedua Ruas` : `- ${constLeft} Kedua Ruas`}
          </button>
        )}
        {constLeft === 0 && coefX > 1 && (
          <button type="button" data-testid="algebra-op-div-coef" onClick={() => applyBothSides('divCoef', coefX)} className="px-3 py-1.5 rounded-xl text-xs font-extrabold bg-[#15803D] text-white cursor-pointer">
            ÷ {coefX} Kedua Ruas
          </button>
        )}
        <button type="button" onClick={() => setTiltDeg(-11)} className="px-3 py-1.5 rounded-xl text-xs font-bold bg-[#FEF3C7] text-[#92400E] border border-[#F59E0B] cursor-pointer">Uji Tambah Kiri Saja</button>
        <button type="button" onClick={() => { setCoefX(initA); setConstLeft(initB); setConstRight(initC); setTiltDeg(0); }} className="px-2.5 py-1.5 rounded-xl text-xs font-bold bg-white border border-[#CBD5E1] cursor-pointer">Reset</button>
      </div>
      <ExperimentMissionConsole
        stepId={step.id}
        competencyId="stem_math_linear_algebra_balance"
        missionPrompt="Isolasi variabel x hingga berdiri sendiri (1x = nilai akhir) dengan timbangan tetap mendatar seimbang!"
        currentTrialSnapshot={{ inputLabel: fmtLeft, outputLabel: `=${constRight}`, xNum: coefX, yNum: constRight }}
        evaluateMission={() => ({
          ok: coefX === 1 && constLeft === 0 && tiltDeg === 0,
          currentSummary: `${fmtLeft} = ${constRight}`,
          expectedSummary: `x = ${trueX}`,
          diagnosticMessage: coefX === 1 && constLeft === 0 && tiltDeg === 0 ? `Seimbang sempurna! Variabel x terisolasi bernilai ${constRight}!` : tiltDeg !== 0 ? 'Timbangan sedang miring! Tekan Reset lalu lakukan operasi yang sama pada kedua ruas!' : 'Selesaikan operasi eliminasi konstanta dan pembagian koefisien hingga tersisa x saja di kiri!',
          successSpeech: `Persamaan aljabar terpecahkan seimbang menghasilkan x sama dengan ${constRight}!`,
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
 * 8. GRAMMAR & TENSE LIVE SENTENCE MORPHER (`grammar_time_morph`)
 * ============================================================================ */
export const GrammarTimeMorphSandbox: React.FC<SandboxLabProps> = ({
  step,
  locale,
  isCompletedByStudent,
  onInteractionResult,
  onSkipContinue,
}) => {
  const pal = resolveStepPalette(step);
  const tenseMode = String(step.sandboxParams?.tenseMode || 'simple_past');
  const [polarity, setPolarity] = useState<'pos' | 'neg' | 'q'>('pos');
  const [verbKey, setVerbKey] = useState<'go' | 'watch' | 'eat'>('go');
  const [trapTested, setTrapTested] = useState<boolean>(false);
  const [solvedLocal, setSolvedLocal] = useState<boolean>(false);
  const solved = isCompletedByStudent || solvedLocal;

  const VERBS = {
    go: { v1: 'go', v2: 'went', v3: 'gone', obj: 'to Bali', idMeaning: 'pergi ke Bali', kind: 'Irregular' },
    watch: { v1: 'watch', v2: 'watched', v3: 'watched', obj: 'the movie', idMeaning: 'menonton film itu', kind: 'Regular (+ed)' },
    eat: { v1: 'eat', v2: 'ate', v3: 'eaten', obj: 'sushi', idMeaning: 'makan sushi', kind: 'Irregular' },
  };
  const v = VERBS[verbKey];

  const recordExplore = (nextPol: 'pos' | 'neg' | 'q', nextTrap = false) => {
    setTrapTested(nextTrap);
    setPolarity(nextPol);
    if (!solved && !nextTrap && (nextPol === 'neg' || nextPol === 'q')) {
      setSolvedLocal(true);
      onInteractionResult({
        stepId: step.id,
        isCorrect: true,
        userAnswer: `${nextPol.toUpperCase()} (${v.v1}/${v.v2})`,
        expectedAnswer: 'did + Verb 1',
        competencyId: 'grammar_en_simple_past_aux',
        feedbackToSpeak: `Lihat mutasinya! Begitu kata bantu "did" masuk, magnet lampaunya pindah ke "did" sehingga "${v.v2}" kembali ke bentuk dasar "${v.v1}"!`,
      });
    }
  };

  const tokens = trapTested
    ? [
        { word: 'She', badge: 'Subjek', color: '#E0F2FE', text: '#0369A1' },
        { word: 'did not', badge: 'LAMPAU #1', color: '#FEE2E2', text: '#991B1B' },
        { word: v.v2, badge: 'TABRAKAN V2!', color: '#EF4444', text: '#FFFFFF' },
        { word: `${v.obj} yesterday.`, badge: 'Waktu Lampau', color: '#F1F5F9', text: '#334155' },
      ]
    : polarity === 'pos'
      ? [
          { word: 'She', badge: 'Subjek', color: '#E0F2FE', text: '#0369A1' },
          { word: v.v2, badge: `Verb 2 (${v.kind})`, color: '#DCFCE7', text: '#14532D' },
          { word: `${v.obj} yesterday.`, badge: 'Titik Lampau', color: '#FEF3C7', text: '#92400E' },
        ]
      : polarity === 'neg'
        ? [
            { word: 'She', badge: 'Subjek', color: '#E0F2FE', text: '#0369A1' },
            { word: 'did not', badge: 'Magnet Lampau', color: '#FDE68A', text: '#92400E' },
            { word: v.v1, badge: 'Kembali Verb 1!', color: '#DCFCE7', text: '#15803D' },
            { word: `${v.obj} yesterday.`, badge: 'Titik Lampau', color: '#F1F5F9', text: '#334155' },
          ]
        : [
            { word: 'Did', badge: 'Magnet Lampau', color: '#FDE68A', text: '#92400E' },
            { word: 'she', badge: 'Subjek', color: '#E0F2FE', text: '#0369A1' },
            { word: v.v1, badge: 'Kembali Verb 1!', color: '#DCFCE7', text: '#15803D' },
            { word: `${v.obj} yesterday?`, badge: 'Titik Lampau', color: '#F1F5F9', text: '#334155' },
          ];

  return (
    <div data-testid="wb-experiment-grammar-morph-lab" className="rounded-2xl border-2 bg-white/95 p-3.5 sm:p-4 shadow-xs space-y-3" style={{ borderColor: `${pal.ink}40` }} data-tense={tenseMode}>
      <div className="flex items-center justify-between gap-2">
        <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider text-white" style={{ backgroundColor: pal.ink }}>
          MESIN EKSPERIMEN MUTASI KALIMAT
        </span>
        {onSkipContinue && !solved && (
          <button type="button" onClick={onSkipContinue} className="px-2.5 py-1 rounded-xl text-[11px] font-bold border border-[#CBD5E1] text-[#475569] cursor-pointer">Lanjut ›</button>
        )}
      </div>
      <div className="flex flex-wrap gap-1.5">
        <button type="button" data-testid="morph-btn-pos" onClick={() => recordExplore('pos', false)} className={`px-3 py-1.5 rounded-xl text-xs font-extrabold border cursor-pointer ${!trapTested && polarity === 'pos' ? 'bg-[#15803D] text-white' : 'bg-[#F8FAFC]'}`}>(+) Positif</button>
        <button type="button" data-testid="morph-btn-neg" onClick={() => recordExplore('neg', false)} className={`px-3 py-1.5 rounded-xl text-xs font-extrabold border cursor-pointer ${!trapTested && polarity === 'neg' ? 'bg-[#D97706] text-white' : 'bg-[#F8FAFC]'}`}>(-) Negatif</button>
        <button type="button" data-testid="morph-btn-q" onClick={() => recordExplore('q', false)} className={`px-3 py-1.5 rounded-xl text-xs font-extrabold border cursor-pointer ${!trapTested && polarity === 'q' ? 'bg-[#6D28D9] text-white' : 'bg-[#F8FAFC]'}`}>(?) Tanya</button>
        <button type="button" data-testid="morph-btn-trap" onClick={() => recordExplore('neg', true)} className={`px-3 py-1.5 rounded-xl text-xs font-extrabold border cursor-pointer ${trapTested ? 'bg-[#DC2626] text-white' : 'bg-[#FEF2F2] text-[#991B1B]'}`}>Uji Tabrakan Salah (did not {v.v2})</button>
      </div>
      <div className="flex items-center gap-1.5 flex-wrap text-xs">
        <span className="font-bold text-[#64748B]">{loc(locale, 'Swap Verb:', 'Ganti Kata Kerja:')}</span>
        {(['go', 'watch', 'eat'] as const).map((vk) => (
          <button key={vk} type="button" onClick={() => setVerbKey(vk)} className={`px-2.5 py-1 rounded-lg font-extrabold border cursor-pointer ${verbKey === vk ? 'bg-[#1E293B] text-white' : 'bg-white'}`}>{VERBS[vk].v1} → {VERBS[vk].v2}</button>
        ))}
      </div>
      <div className="rounded-2xl border-2 border-[#E2E8F0] bg-[#FFFDF9] p-3 space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          {tokens.map((tk, i) => (
            <div key={`${tk.word}-${i}`} className="rounded-xl px-3 py-1.5 border" style={{ backgroundColor: tk.color, color: tk.text, borderColor: `${tk.text}40` }}>
              <div className="text-[9px] font-extrabold uppercase">{tk.badge}</div>
              <div className="text-base font-extrabold">{tk.word}</div>
            </div>
          ))}
        </div>
        <div className="text-xs font-bold text-[#334155]">
          {trapTested ? `✕ Tabrakan lampau ganda! "did" sudah lampau, jadi "${v.v2}" wajib kembali ke Verb 1 "${v.v1}"!` : polarity === 'pos' ? `Kalimat positif memakai Verb 2 (${v.v2}) — artinya: "Dia ${v.idMeaning} kemarin."` : `Perhatikan: penanda lampau ditarik oleh "did" sehingga "${v.v2}" berubah kembali menjadi Verb 1 "${v.v1}"!`}
        </div>
      </div>
    </div>
  );
};

export const PhysicsLiveSimulatorLab = ElectricitySeriesParallelLab;

/* ============================================================================
 * COMPLETE 33-ENGINE EXPERIMENT SANDBOX ROUTER (`ExperimentSandboxRouter`)
 * ============================================================================ */
export const ExperimentSandboxRouter: React.FC<SandboxLabProps> = (props) => {
  const kind: ExperimentSandboxKind = props.step.sandboxKind || 'grammar_time_morph';
  switch (kind) {
    case 'cube_3d_net':
      return <CubeNet3DFoldingLab {...props} />;
    case 'geometry_2d_morph':
      return <Geometry2DVertexSandbox {...props} />;
    case 'cartesian_graph_lab':
      return <CartesianGraphCalculusLab {...props} />;
    case 'math_transform_lab':
      return <GeometricTransformationsLab {...props} />;
    case 'math_applied_lab':
      return <AppliedMathMultiLab {...props} />;
    case 'stats_prob_lab':
      return <StatsProbabilityLab {...props} />;
    case 'number_sequence_lab':
      return <NumberSequenceLab {...props} />;
    case 'fraction_grid_mixer':
      return <FractionGridVisualMixer {...props} />;
    case 'algebra_live_scale':
      return <AlgebraLiveScaleLab {...props} />;
    case 'circuit_ohm_live':
      return <ElectricitySeriesParallelLab {...props} />;
    case 'newton_motion_track':
      return <MechanicsMultiLab {...props} />;
    case 'glbb_kinematics_graph':
      return <GlbbKinematicsGraphLab {...props} />;
    case 'spring_pendulum_lab':
      return <SpringPendulumOscillatorLab {...props} />;
    case 'pascal_hydraulic_lab':
      return <PascalHydraulicLab {...props} />;
    case 'magnet_faraday_lab':
      return <MagnetFaradayInductionLab {...props} />;
    case 'optics_wave_lab':
      return <OpticsRayWaveLab {...props} />;
    case 'thermo_matter_lab':
      return <ThermoPhaseGasLab {...props} />;
    case 'chem_atom_bohr':
      return <ChemAtomBohrBuilder {...props} />;
    case 'chem_bonding_lab':
      return <ChemBondingLab {...props} />;
    case 'chem_reaction_balancer':
      return <ChemEquationBalancerLab {...props} />;
    case 'chem_kinetics_separation_lab':
      return <ChemKineticsSeparationLab {...props} />;
    case 'chem_acid_base_ph':
      return <ChemAcidBasePhLab {...props} />;
    case 'bio_cell_mitosis':
      return <BioCellMitosisExplorer {...props} />;
    case 'bio_photosynthesis_organ':
      return <BioProcessOrganLab {...props} />;
    case 'bio_heart_circulation_lab':
      return <BioHeartCirculationLab {...props} />;
    case 'bio_food_web_lab':
      return <BioFoodWebCascadeLab {...props} />;
    case 'bio_osmosis_dna_system_lab':
      return <BioOsmosisDnaSystemLab {...props} />;
    case 'bio_genetics_punnett':
      return <BioGeneticsPunnettLab {...props} />;
    case 'earth_space_simulator':
      return <EarthSpaceIpaLab {...props} />;
    case 'earth_seasons_kepler_cycle_lab':
      return <EarthSeasonsKeplerCycleLab {...props} />;
    case 'parametric_formula_lab':
      return <ParametricFormulaLab {...props} />;
    case 'en_tense_timeline_lab':
      return <EnglishTenseAspectTimelineLab {...props} />;
    case 'en_voice_clause_lab':
      return <EnglishVoiceConditionalLab {...props} />;
    case 'en_spatial_preposition_lab':
      return <EnglishSpatialPrepositionLab {...props} />;
    case 'ja_particle_physics_lab':
      return <JapaneseParticlePhysicsLab {...props} />;
    case 'ja_conjugation_gear_lab':
      return <JapaneseConjugationGearLab {...props} />;
    case 'ja_kanji_pitch_lab':
      return <JapaneseKanjiPitchStudioLab {...props} />;
    case 'zh_tone_sandhi_lab':
      return <MandarinToneSandhiOscillatorLab {...props} />;
    case 'zh_hanzi_radical_lab':
      return <MandarinHanziRadicalMiziLab {...props} />;
    case 'zh_syntax_classifier_lab':
      return <MandarinSyntaxClassifierLab {...props} />;
    case 'grammar_time_morph':
    default:
      return <GrammarTimeMorphSandbox {...props} />;
  }
};
