export type LearnerLocale = 'en' | 'id' | 'th' | 'ja' | 'zh' | 'vi' | 'ms' | 'fil' | 'km' | 'ru' | 'ko' | (string & {});
export type TargetLang = 'en' | 'ja' | 'zh';
export type MasteryStateName =
  | 'NOT_EXPOSED'
  | 'EXPOSED'
  | 'PRACTICING'
  | 'DEVELOPING'
  | 'MASTERED'
  | 'RETAINED'
  | 'TRANSFERRED';

export interface VoicePersona {
  id: string;
  name: string;
  roleId: string;
  roleTh: string;
  geminiVoice: 'Puck' | 'Kore' | 'Charon' | 'Fenrir' | 'Zephyr' | 'Aoede';
  edgeVoice: string;
  targetLang: TargetLang;
  levelRange: string;
  avatarUrl: string;
  accentLabel: string;
  speakingStyle: string;
  ttsStylePrompt?: string;
  systemPrompt: string;
  personalityTagId?: string;
  personalityTagTh?: string;
  openingGreeting?: string;
  openingGreetingTranslationId?: string;
  openingGreetingTranslationTh?: string;
  openingGreetingTranslationEn?: string;
  roastStyleId?: string;
  roastStyleTh?: string;
}

export type CallMode = 'tutor_coach' | 'casual_chat';

export interface VoiceUiAction {
  actionType:
    | 'none'
    | 'open_learning_popup'
    | 'close_learning_popup'
    | 'reroll_quiz'
    | 'switch_exercise_mode'
    | 'navigate_app'
    | 'switch_call_mode';
  destination?: string;
  callMode?: CallMode;
  exerciseMode?: 'multiple_choice' | 'cloze_gap' | 'sentence_blocks';
  course?: TargetLang;
  /** Layer 1 Fiezel Bank ID (e.g. 'en_since_for', 'en_did_does', 'ja_ni_de') or 'custom_dynamic' for Layer 2 AI */
  bankTopicId?: string;
  sourceLayer?: 'bank' | 'ai_dynamic' | 'live_ws_native';
  topicTitle?: string;
  focusType?:
    | 'grammar'
    | 'vocab'
    | 'kanji_hanzi'
    | 'pronunciation'
    | 'kanji'
    | 'kana'
    | 'sentence_drill'
    | 'pte_read_aloud'
    | 'pte_describe_image'
    | 'pte_scorecard'
    | 'ssw_tactical_board'
    | string;
  explanationText?: string;
  patternFormula?: string;
  drillInstruction?: string;
  sampleTarget?: string;
  /** Dynamic AI Whiteboard Spotlight fields, generated on the fly for ANY learner question */
  coachSpokenScript?: string;
  leadText?: string;
  triggerWord?: string;
  triggerTag?: string;
  wrongWord?: string;
  wrongTag?: string;
  rightWord?: string;
  rightTag?: string;
  tailText?: string;
  trapWrongSentence?: string;
  trapWrongToken?: string;
  trapWrongReason?: string;
  drillMeaningPrompt?: string;
  drillTargetSentence?: string;
  drillTrapSentence?: string;
  drillBlocks?: string[];
  drillDistractors?: string[];
  /** Contoh ke-2 (Analogi Lebih Simpel) saat user klik "Masih bingung, kasih contoh lain" */
  secondCoachScript?: string;
  secondLeadText?: string;
  secondTriggerWord?: string;
  secondTriggerTag?: string;
  secondWrongWord?: string;
  secondWrongTag?: string;
  secondRightWord?: string;
  secondRightTag?: string;
  secondTailText?: string;
  misconceptionId?: string;
  whyFailsId?: string;
  whyFailsTh?: string;
  trapReasonId?: string;
  learnerWeaknesses?: string[];
  /** Structured stroke-by-stroke AI Whiteboard Director commands */
  whiteboardSteps?: WhiteboardStepCommand[];
  /** Custom AI-generated phase labels for the board scrubber */
  phaseLabels?: string[];
  /** Authoritative language code used for whiteboard explanations & TTS (native learner locale unless explicitly overridden to course target language) */
  explanationLocale?: LearnerLocale;
}

export interface WhiteboardVectorShape {
  op: 'rect' | 'circle' | 'ellipse' | 'line' | 'arrow' | 'polygon' | 'curve' | 'text';
  x?: number;
  y?: number;
  cx?: number;
  cy?: number;
  w?: number;
  h?: number;
  r?: number;
  x1?: number;
  y1?: number;
  x2?: number;
  y2?: number;
  points?: number[][] | string;
  pointsText?: string;
  stroke?: string;
  color?: string;
  fill?: string;
  strokeWidth?: number;
  dashed?: boolean;
  arrowHead?: boolean;
  label?: string;
  sublabel?: string;
  text?: string;
  size?: 'sm' | 'md' | 'lg';
  icon?: string;
  badge?: string;
  cardStyle?: 'card' | 'sticky' | 'pill' | 'cloud' | 'banner';
  highlight?: boolean;
}

export type WhiteboardMetaphorTheme =
  | 'camera_vs_video'
  | 'battery_meter'
  | 'bridge_timeline'
  | 'stage_spotlight'
  | 'rpg_stats'
  | 'locomotive_train'
  | 'traffic_light'
  | 'key_and_lock';

export type WhiteboardDomainType =
  | 'language'
  | 'math'
  | 'physics'
  | 'science'
  | 'character'
  | 'exam';

export interface SocraticSliderStop {
  value: number;
  tag?: string;
  label?: string;
  expression?: string;
  example?: string;
  formula?: string;
  subnote?: string;
  voiceFeedback?: string;
  spokenHint?: string;
}

export interface StepDerivationLine {
  expr?: string;
  latex?: string;
  sideOp?: string;
  isInteractiveBlank?: boolean;
  expectedValue?: string;
  choices?: string[];
  hint?: string;
}

export interface SocraticQuickChoice {
  id?: string;
  label: string;
  isCorrect: boolean;
  socraticHint?: string;
}

export type InteractiveMechanicKind =
  | 'experiment_sandbox'
  | 'balance_seesaw'
  | 'scratch_reveal'
  | 'venn_bucket_sorter'
  | 'wire_node_connector'
  | 'rotary_dial_gauge'
  | 'fraction_slice_shader'
  | 'direct_2d_canvas_lab'
  | 'magnetic_slot_builder'
  | 'wave_pendulum_oscillator'
  | 'surgical_ink_strike'
  | 'step_derivation';

export type ExperimentSandboxKind =
  | 'cube_3d_net'
  | 'geometry_2d_morph'
  | 'cartesian_graph_lab'
  | 'math_transform_lab'
  | 'math_applied_lab'
  | 'fraction_grid_mixer'
  | 'algebra_live_scale'
  | 'stats_prob_lab'
  | 'number_sequence_lab'
  | 'circuit_ohm_live'
  | 'newton_motion_track'
  | 'glbb_kinematics_graph'
  | 'spring_pendulum_lab'
  | 'pascal_hydraulic_lab'
  | 'magnet_faraday_lab'
  | 'optics_wave_lab'
  | 'thermo_matter_lab'
  | 'chem_atom_bohr'
  | 'chem_bonding_lab'
  | 'chem_reaction_balancer'
  | 'chem_kinetics_separation_lab'
  | 'chem_acid_base_ph'
  | 'bio_cell_mitosis'
  | 'bio_photosynthesis_organ'
  | 'bio_heart_circulation_lab'
  | 'bio_food_web_lab'
  | 'bio_osmosis_dna_system_lab'
  | 'bio_genetics_punnett'
  | 'earth_space_simulator'
  | 'earth_seasons_kepler_cycle_lab'
  | 'parametric_formula_lab'
  | 'grammar_time_morph'
  | 'en_tense_timeline_lab'
  | 'en_voice_clause_lab'
  | 'en_spatial_preposition_lab'
  | 'ja_particle_physics_lab'
  | 'ja_conjugation_gear_lab'
  | 'ja_kanji_pitch_lab'
  | 'zh_tone_sandhi_lab'
  | 'zh_hanzi_radical_lab'
  | 'zh_syntax_classifier_lab';

export type InkPaletteId =
  | 'cobalt_blueprint'
  | 'terracotta_atelier'
  | 'violet_prism'
  | 'crimson_scalpel'
  | 'amber_fulcrum'
  | 'teal_oscillator'
  | 'indigo_constellation'
  | 'emerald_botanical';

export type RoughHatchKind =
  | 'hachure'
  | 'cross-hatch'
  | 'zigzag'
  | 'dots'
  | 'dashed';

export interface SeesawItemToken {
  id: string;
  label: string;
  weight: number;
  side?: 'left' | 'right' | 'tray';
}

export interface BucketZoneSpec {
  id: string;
  label: string;
  sublabel?: string;
}

export interface BucketSortableChip {
  id: string;
  label: string;
  targetZoneId: string;
  hint?: string;
}

export interface WirePairSpec {
  id: string;
  leftLabel: string;
  rightLabel: string;
}

export interface DialSectorStop {
  angleDeg: number;
  label: string;
  expression: string;
  note?: string;
}

export interface WhiteboardStepCommand {
  id?: string;
  kind:
    | 'heading'
    | 'note'
    | 'highlight_callout'
    | 'rough_scene'
    | 'metaphor_scene'
    | 'mind_map'
    | 'timeline_track'
    | 'formula_blocks'
    | 'contrast_scale'
    | 'syntax_flow'
    | 'table'
    | 'trap_vs_fix'
    | 'kanji_grid'
    | 'tone_wave'
    | 'socratic_slider'
    | 'surgical_strike'
    | 'step_derivation'
    | 'interactive_mechanic'
    | 'student_question'
    | 'checkpoint';
  domainType?: WhiteboardDomainType;
  mechanic?: InteractiveMechanicKind;
  sandboxKind?: ExperimentSandboxKind;
  sandboxParams?: Record<string, number | string | boolean>;
  inkPalette?: InkPaletteId;
  roughHatch?: RoughHatchKind;
  variantSeed?: number;
  /** Pauses lockstep audio & writing at the end of this step until the learner interacts or answers */
  pauseForInteraction?: boolean;
  socraticPrompt?: string;
  successVoiceFeedback?: string;
  quickChoices?: SocraticQuickChoice[];
  /** Seesaw Balance Lab (`mechanic === 'balance_seesaw'`) */
  seesawLeftFixedLabel?: string;
  seesawLeftWeight?: number;
  seesawRightFixedLabel?: string;
  seesawRightBaseWeight?: number;
  seesawTokens?: SeesawItemToken[];
  /** Scratch-Off Foil Mystery (`mechanic === 'scratch_reveal'`) */
  scratchClueHeader?: string;
  scratchHiddenFormula?: string;
  scratchHiddenSubnote?: string;
  scratchSketchKind?: 'arch_bridge' | 'prism_split' | 'vector_burst' | 'venn_core';
  /** Venn / Concentric Zone Sorter (`mechanic === 'venn_bucket_sorter'`) */
  bucketLayout?: 'concentric' | 'dual_rings' | 'triple_bins';
  bucketZones?: BucketZoneSpec[];
  bucketChips?: BucketSortableChip[];
  /** Bezier Wire Node Connector (`mechanic === 'wire_node_connector'`) */
  wirePairs?: WirePairSpec[];
  /** Rotary Compass / Protractor Dial (`mechanic === 'rotary_dial_gauge'`) */
  dialTargetDeg?: number;
  dialInitialDeg?: number;
  dialUnit?: string;
  dialStops?: DialSectorStop[];
  /** Fraction / Sector Hachure Slicer (`mechanic === 'fraction_slice_shader'`) */
  sliceTotal?: number;
  sliceTargetCount?: number;
  sliceShape?: 'circle' | 'bar_grid';
  sliceCaptionUnit?: string;
  /** Magnetic Blueprint Slot Builder (`mechanic === 'magnetic_slot_builder'`) */
  magnetTargetTokens?: string[];
  magnetDistractors?: string[];
  magnetSlotRoles?: string[];
  /** Wave / Pendulum Live Oscillator (`mechanic === 'wave_pendulum_oscillator'`) */
  waveMode?: 'sine_frequency' | 'tone_pitch' | 'pendulum_arc';
  waveTargetLevel?: number;
  waveInitialLevel?: number;
  waveUnitLabel?: string;
  /** Interactive Slider Lab fields (`kind === 'socratic_slider'`) */
  sliderDomain?: 'tense_timeline' | 'math_graph' | 'physics_vector' | 'degree_scale';
  mathFnType?: 'linear' | 'quadratic' | 'pythagoras' | 'circle_area';
  sliderLabel?: string;
  sliderMin?: number;
  sliderMax?: number;
  sliderStep?: number;
  sliderInitial?: number;
  sliderTarget?: number;
  sliderUnit?: string;
  sliderStops?: SocraticSliderStop[];
  /** Tap-to-Fix Surgical Strike fields (`kind === 'surgical_strike'`) */
  strikeTokens?: string[];
  bugTokenIndex?: number;
  fixedToken?: string;
  wrongTapHint?: string;
  /** Step-by-step STEM / Logic Derivation fields (`kind === 'step_derivation'`) */
  derivationSteps?: StepDerivationLine[];
  sceneTheme?: WhiteboardMetaphorTheme;
  highlightTerms?: string[];
  leftPanel?: {
    badge?: string;
    title: string;
    subtitle?: string;
    example?: string;
    icon?: string;
    accentColor?: string;
    bgColor?: string;
  };
  rightPanel?: {
    badge?: string;
    title: string;
    subtitle?: string;
    example?: string;
    icon?: string;
    accentColor?: string;
    bgColor?: string;
  };
  metaphorMeterPct?: number;
  metaphorCenterLabel?: string;
  branches?: Array<{
    label: string;
    sublabel?: string;
    example?: string;
    icon?: string;
    color?: string;
  }>;
  timelineEvents?: Array<{
    timeLabel: string;
    title: string;
    example?: string;
    icon?: string;
    isActive?: boolean;
    color?: string;
  }>;
  blocks?: Array<{
    role: string;
    token: string;
    note?: string;
    color?: string;
  }>;
  column?: 'left' | 'right';
  phaseIndex?: number;
  title?: string;
  text?: string;
  bullets?: string[];
  highlightPhrase?: string;
  highlightColor?: string;
  width?: number;
  height?: number;
  caption?: string;
  shapes?: WhiteboardVectorShape[];
  graphDirection?: 'LR' | 'TB';
  graphNodes?: Array<{
    id: string;
    label: string;
    sublabel?: string;
    fill?: string;
    stroke?: string;
  }>;
  graphEdges?: Array<{
    from: string;
    to: string;
    label?: string;
    dashed?: boolean;
  }>;
  termA?: string;
  descA?: string;
  termB?: string;
  descB?: string;
  analogy?: string;
  wrongText?: string;
  rightText?: string;
  reason?: string;
  tableHeaders?: string[];
  tableRows?: string[][];
  nodes?: Array<{ role: string; word: string; color?: string }>;
  character?: string;
  reading?: string;
  meaning?: string;
  strokeCount?: number;
  spokenNarration?: string;
  mnemonic?: string;
  strokePaths?: Array<{
    order?: number;
    d: string;
    start?: [number, number];
    numPos?: [number, number];
    hint?: string;
    kvgType?: string;
    type?: string;
    verifiedAuthority?: boolean;
  }>;
}

export interface VocabPrereqItem {
  id: string;
  term: string;
  reading?: string;
  meaningId: string;
  meaningTh: string;
  exampleSentence: string;
}

export interface CallScenario {
  id: string;
  titleId: string;
  titleTh: string;
  subtitleId: string;
  subtitleTh: string;
  targetLang: TargetLang;
  level: string;
  difficultyB: number; // IRT 3PL item difficulty (-1.0 .. +5.0)
  competencyId: string;
  competencyNameId: string;
  competencyNameTh: string;
  prereqCompetencyId?: string;
  personaId: string;
  isMeasureExam: boolean; // If true, Anti-Leak Exam Purity applies (zero hints/peek)
  situationId: string;
  situationTh: string;
  openingLine: string;
  openingTranslationId: string;
  openingTranslationTh: string;
  missionGoalsId: string[];
  missionGoalsTh: string[];
  targetPatterns: string[];
  vocabPrereqs: VocabPrereqItem[];
  sampleUtterances: {
    labelId: string;
    labelTh: string;
    text: string;
    intent: 'accurate' | 'misconception' | 'incomplete';
  }[];
}

export interface TurnDiagnosis {
  ok: boolean;
  accuracyScore: number; // 0..100
  grammarScore: number; // 0..100
  fluencyScore: number; // 0..100
  vocabUsageScore: number; // 0..100
  userExactTranscript: string; // Zero-Loss Input: exact student text
  misconceptionId: string | null;
  whyFailsId: string | null;
  whyFailsTh: string | null;
  missingTokens: string[];
  syntacticCorrection: string | null;
  naturalReformulation: string;
  pedagogicalFeedbackId: string;
  pedagogicalFeedbackTh: string;
  bktBefore: number;
  bktAfter: number;
  thetaAfter: number;
  masteryStateAfter: MasteryStateName;
}

export interface CallTurn {
  id: string;
  speaker: 'ai' | 'user';
  text: string;
  translationId?: string;
  translationTh?: string;
  translationJa?: string;
  translationZh?: string;
  translationEn?: string;
  translationLocale?: string;
  timestamp: number;
  audioBase64?: string;
  audioMimeType?: string;
  confidence?: number;
  hintsUsed?: number;
  speakingDurationSec?: number;
  diagnosis?: TurnDiagnosis;
  /** Provenance of an AI line: strictly online AI ('ai' via 16-key pool or 'ai-gemini-key' via learner key). */
  replySource?: 'ai' | 'ai-gemini-key';
}

export interface SpeakingSessionMetric {
  id: string;
  turnLabel: string;
  timestamp: number;
  scenarioId: string;
  competencyId: string;
  targetLang: TargetLang;
  ok: boolean;
  grammarScore: number;
  fluencyScore: number;
  vocabUsageScore: number;
  accuracyScore: number;
  bktMasteryPct: number;
  speakingDurationSec: number;
  userExactTranscript: string;
}

export interface CompetencyRecord {
  competencyId: string;
  pMastery: number;
  pMasteryDecayed: number;
  state: MasteryStateName;
  exposures: number;
  attempts: number;
  correct: number;
  streak: number;
  hintsUsed: number;
  stabilityDays: number;
  lastAt: number | null;
  masteredAt: number | null;
  retainedAt: number | null;
  transferredAt: number | null;
}

export interface MisconceptionLedgerEntry {
  competencyId: string;
  misconceptionId: string;
  frequency: number;
  firstAt: number;
  lastAt: number;
  resolved: boolean;
  lastUtterance: string;
  correctionPattern: string;
}

export interface BrainSyncQueueItem {
  id: string;
  timestamp: number;
  competencyId: string;
  scenarioId: string;
  userTranscript: string;
  ok: boolean;
  pMasteryBefore: number;
  pMasteryAfter: number;
  misconceptionId: string | null;
  hintsUsed: number;
  confidence: number;
  measureMode: boolean;
}

export type LearnerCharacterArchetype =
  | 'hesitant_shy'
  | 'fast_careless'
  | 'stiff_textbook'
  | 'balanced_growing'
  | 'confident_natural';

export interface ChronicGrammarWeakness {
  misconceptionId: string;
  labelId: string;
  labelTh: string;
  hits: number;
  resolvedHits: number;
  lastBrokenUtterance: string;
  targetFixPattern: string;
  lastSeenAt: number;
  active: boolean;
}

export interface MentorSessionMemoryEntry {
  sessionId: string;
  timestamp: number;
  scenarioId: string;
  personaId: string;
  targetLang: TargetLang;
  turnCount: number;
  durationSec: number;
  mistakesCaught: string[];
  strengthsObserved: string[];
  topicsDiscussed: string[];
  mentorTakeaway: string;
}

export interface DualBrainMemoryState {
  userBrain: {
    learnerName: string;
    activeCourseLevel: string;
    characterArchetype: LearnerCharacterArchetype;
    characterNoteId: string;
    characterNoteTh: string;
    personalFacts: string[];
    verifiedStrengths: string[];
    chronicWeaknesses: Record<string, ChronicGrammarWeakness>;
    updatedAt: number;
  };
  mentorBrain: {
    totalMentoredTurns: number;
    activeFocusAssignment: string;
    lastRoastTheme: string;
    rapportNotes: string[];
    sessionSummaries: MentorSessionMemoryEntry[];
    updatedAt: number;
  };
}

export interface BraincoreStoreState {
  version: number;
  updatedAt: number;
  tabId: string;
  learnerLocale: LearnerLocale;
  targetLang: TargetLang;
  competencies: Record<string, CompetencyRecord>;
  misconceptionLedger: Record<string, MisconceptionLedgerEntry>;
  syncQueue: BrainSyncQueueItem[];
  speakingHistory: SpeakingSessionMetric[];
  totalVoiceMinutes: number;
  totalSpeakingSeconds: number;
  completedCallSessions: number;
  dualBrainMemory?: DualBrainMemoryState;
}

export interface PteMasterScorecard {
  stage: number; // 1: DI, 2: RA, 3: RS, 4: WFD
  taskName: string;
  fluency: number; // 1 to 5
  pronunciation: number; // 1 to 5
  content: number; // 0 to 3
  pearsonScore: number; // 10 to 90
  passed: boolean;
  missedWords: string[];
  feedback: string;
  timestamp: number;
}

export interface PteMasterState {
  version: number;
  activeStage: number; // 1 to 4
  targetScore: number; // 42 or 58
  overallEstimate: number; // Pearson 10-90
  completedStages: number[];
  scorecards: PteMasterScorecard[];
  chronicMisconceptions: Array<{
    word: string;
    expected: string;
    stage: number;
    missCount: number;
    lastSeen: number;
  }>;
  lastUpdated: number;
}
