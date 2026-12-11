import type {
  CallScenario,
  LearnerLocale,
  TargetLang,
  VoicePersona,
  VoiceUiAction,
} from '../types/voiceCall.ts';
import {
  type BeginnerReplyCard,
  approximateEnglishPhoneticId,
  ensureSharedAnonSession,
  generateDynamicContextualAiReply,
  resolveUnifiedPronunciation,
  cacheLiveTranslation,
  translateAndPhoneticizeLiveText,
} from './liveCallHelper.ts';
import { stripEmojisAndEmotWords, toPhoneticRomaji } from './japanesePhonetics.js';
import { toPhoneticPinyin, containsHanzi, stripHanzi } from './mandarinPhonetics.ts';
import {
  evaluateConversationalOralFluency,
  type TurnAcousticTelemetry,
} from './braincore.ts';
import {
  alignSpokenToTargetPassage,
  type SpeechAlignmentResult,
} from './speechAlignment.ts';
import {
  buildSswCompactGroundedDossier,
  buildSswContextualReplyCards,
} from './sswSenseiEngine.ts';
import { buildSswTurnDossierForHttp } from './sswSenseiTeacher.ts';
import { wbPick, wbFmt } from './i18n.ts';
import { openerSpokenText } from './boardSpeechText.ts';
import { clampSpeechRate, timeStretchPcmWsola } from './wsolaTimeStretch.ts';
import {
  didAiOfferFurtherExplanation,
  evaluateWhiteboardTriggerGate,
} from './whiteboardConsentGate.ts';

export type LiveTransportMode = 'ws-duplex' | 'turn-by-turn-fallback';

export interface FlexibleTurnEvaluationResult {
  ok: boolean;
  accuracyScore: number;
  grammarScore: number;
  fluencyScore: number;
  vocabUsageScore: number;
  userExactTranscript: string;
  misconceptionId: string | null;
  whyFailsId: string | null;
  whyFailsTh: string | null;
  whyFailsEn?: string | null;
  missingTokens: string[];
  syntacticCorrection: string | null;
  naturalReformulation: string;
  pedagogicalFeedbackId: string;
  pedagogicalFeedbackTh: string;
  pedagogicalFeedbackEn?: string;
  aiReply: string;
  aiReplyTranslationId: string;
  aiReplyTranslationTh: string;
  userTranslation?: string;
  userTranslationId?: string;
  userTranslationTh?: string;
  nextSuggestedReplies?: BeginnerReplyCard[];
  audioBase64?: string | null;
  audioMimeType?: string | null;
  ttsEngine?: string;
  /**
   * Provenance of `aiReply`: strictly online AI ('ai' = production AI partner,
   * 'ai-gemini-key' = learner's own Gemini key). Zero offline templates.
   */
  replySource?: 'ai' | 'ai-gemini-key';
  uiAction?: VoiceUiAction;
  readAloudAlignment?: SpeechAlignmentResult;
  serverDiagnosis?: {
    ok: boolean;
    misconceptionCode: string | null;
    canonicalCode?: string | null;
    whyFailsId?: string;
    correction?: string;
    source?: string;
  } | null;
}

declare global {
  interface Window {
    FIEZEL_TTS_CONFIG?: {
      enabled?: boolean;
      endpoint?: string;
      personasEndpoint?: string;
    };
    FIEZEL_CF_CONFIG?: {
      enabled?: boolean;
      base?: string;
      endpoints?: Record<string, string>;
    };
    FIEZEL_VOICE_STUDIO_CONFIG?: {
      wsUrl?: string;
      turnApiUrl?: string;
      ttsApiUrl?: string;
    };
  }
}

/**
 * Encodes Web Audio Float32 samples (-1.0 to 1.0) into 16-bit little-endian PCM base64.
 */
export function float32ToPcm16Base64(float32: Float32Array): string {
  const int16 = new Int16Array(float32.length);
  for (let i = 0; i < float32.length; i++) {
    const s = Math.max(-1, Math.min(1, float32[i]));
    int16[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
  }
  const bytes = new Uint8Array(int16.buffer);
  let binary = '';
  const len = bytes.byteLength;
  for (let i = 0; i < len; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

/**
 * Resamples Float32 audio samples from native device rate (e.g. 48kHz / 44.1kHz)
 * down to target rate (16kHz standard for Gemini Multimodal Live API) using
 * linear interpolation, and encodes to little-endian 16-bit PCM base64.
 */
export function resampleAndConvertToPcm16Base64(
  float32: Float32Array,
  fromSampleRate: number,
  toSampleRate = 16000
): string {
  if (!fromSampleRate || fromSampleRate <= 0) fromSampleRate = toSampleRate;
  if (fromSampleRate === toSampleRate) {
    return float32ToPcm16Base64(float32);
  }
  const ratio = fromSampleRate / toSampleRate;
  const newLength = Math.max(1, Math.floor(float32.length / ratio));
  const int16 = new Int16Array(newLength);
  for (let i = 0; i < newLength; i++) {
    const originIdx = i * ratio;
    const low = Math.floor(originIdx);
    const high = Math.min(low + 1, float32.length - 1);
    const weight = originIdx - low;
    const sample = (1 - weight) * float32[low] + weight * float32[high];
    const s = Math.max(-1, Math.min(1, sample));
    int16[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
  }
  const bytes = new Uint8Array(int16.buffer);
  let binary = '';
  const len = bytes.byteLength;
  for (let i = 0; i < len; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

/**
 * Decodes 16-bit little-endian PCM base64 string into a Web Audio AudioBuffer (typically 24kHz).
 * Safe against odd byte lengths and endian mismatch.
 */
export function pcm16Base64ToAudioBuffer(
  audioCtx: AudioContext,
  base64: string,
  sampleRate = 24000
): AudioBuffer {
  const binary = atob(base64);
  const len = binary.length;
  const samples = Math.floor(len / 2);
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, samples * 2);
  const float32 = new Float32Array(samples);
  for (let i = 0; i < samples; i++) {
    float32[i] = view.getInt16(i * 2, true) / 32768.0;
  }
  const buffer = audioCtx.createBuffer(1, samples, sampleRate);
  buffer.getChannelData(0).set(float32);
  return buffer;
}

/**
 * High-performance scheduled audio playback buffer for 24kHz PCM chunks.
 * Guarantees jitter-free, seamless chunk stitching (no clicks/pops) and
 * microsecond-level interruption (barge-in) queue flushing.
 */
export class PcmQueueAudioPlayer {
  private ctx: AudioContext | null = null;
  private nextStartTime: number = 0;
  private activeSources: AudioBufferSourceNode[] = [];
  private onPlaybackStateChange?: (isPlaying: boolean) => void;

  constructor(options?: {
    audioContext?: AudioContext;
    onPlaybackStateChange?: (isPlaying: boolean) => void;
  }) {
    if (options?.audioContext) {
      this.ctx = options.audioContext;
    }
    this.onPlaybackStateChange = options?.onPlaybackStateChange;
  }

  public getContext(): AudioContext {
    if (!this.ctx || this.ctx.state === 'closed') {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx({ sampleRate: 24000 });
      this.nextStartTime = this.ctx.currentTime;
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public enqueueChunk(pcmBase64: string, sampleRate = 24000): void {
    if (!pcmBase64) return;
    const ctx = this.getContext();
    const buffer = pcm16Base64ToAudioBuffer(ctx, pcmBase64, sampleRate);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(ctx.destination);

    const startAt = Math.max(ctx.currentTime, this.nextStartTime);
    source.start(startAt);
    this.nextStartTime = startAt + buffer.duration;
    this.activeSources.push(source);

    this.onPlaybackStateChange?.(true);

    source.onended = () => {
      this.activeSources = this.activeSources.filter((s) => s !== source);
      if (this.activeSources.length === 0) {
        this.onPlaybackStateChange?.(false);
      }
    };
  }

  /**
   * Instantly stops all in-flight playback and clears the playback queue (barge-in).
   */
  public clearQueue(): void {
    for (const src of this.activeSources) {
      try {
        src.stop();
        src.disconnect();
      } catch {
        // Ignore already stopped
      }
    }
    this.activeSources = [];
    if (this.ctx) {
      this.nextStartTime = this.ctx.currentTime;
    }
    this.onPlaybackStateChange?.(false);
  }

  public close(): void {
    this.clearQueue();
    if (this.ctx && this.ctx.state !== 'closed') {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}

/**
 * Resolves the prioritized WebSocket endpoints for Gemini Live (`gemini-3.8-live` / PCM16 duplex).
 * Only returns active WebSocket URLs when a Gemini API key or explicit custom `wsUrl` is configured,
 * avoiding 1.8s+ connection timeouts to non-existent endpoints.
 */
export function resolveLiveCallWebSocketUrls(): string[] {
  const urls: string[] = [];

  if (typeof window !== 'undefined' && window.FIEZEL_VOICE_STUDIO_CONFIG?.wsUrl) {
    urls.push(window.FIEZEL_VOICE_STUDIO_CONFIG.wsUrl);
  }

  return Array.from(new Set(urls));
}

export interface GeminiLiveSessionInfo {
  ok: boolean;
  token?: string;
  model?: string;
  endpoint?: string;
  keyIndex?: number;
  totalKeys?: number;
  fallback?: boolean;
}

/**
 * Resolves ordered API base URLs for Voice Studio real-time endpoints.
 * On localhost/127.0.0.1 preview server, tries same-origin (`""`) first so local
 * 16-key Gemini endpoints respond directly without cross-origin blocks; in production,
 * routes directly to Cloudflare Worker (`api.fiezel.my.id`).
 * Strict Invariant: NEVER routes to same-origin `""` in remote production because
 * static cPanel hosts return 404 HTML pages for `/api/*` endpoints.
 */
export function resolveVoiceApiCandidateBases(): string[] {
  const isLocalHost =
    typeof window !== 'undefined' &&
    /^(localhost|127\.0\.0\.1|0\.0\.0\.0)$/i.test(window.location?.hostname || '');
  if (isLocalHost) {
    return [''];
  }
  const cfBase =
    resolveCfApiBase() ||
    (typeof window !== 'undefined' && window.FIEZEL_CF_CONFIG?.base
      ? window.FIEZEL_CF_CONFIG.base
      : 'https://api.fiezel.my.id');

  return cfBase ? [cfBase.replace(/\/$/, '')] : ['https://api.fiezel.my.id'];
}

let _prewarmedLiveSession: { info: GeminiLiveSessionInfo; ts: number } | null = null;
let _prewarmInflight: Promise<GeminiLiveSessionInfo> | null = null;

/**
 * Ensures an authenticated/anonymous Worker `fz_id` session cookie exists before
 * calling cookie-protected `/api/voice/*` and `/api/braincore/sync` routes.
 */
export async function ensureVoiceWorkerSession(base: string, force = false): Promise<boolean> {
  return ensureSharedAnonSession(base, force);
}

async function fetchFreshGeminiLiveSessionToken(): Promise<GeminiLiveSessionInfo> {
  for (const base of resolveVoiceApiCandidateBases()) {
    await ensureVoiceWorkerSession(base);
    const url = `${base}/api/voice/live-session`;
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 12000);
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
        credentials: 'include',
        mode: 'cors',
        signal: controller.signal,
      });
      clearTimeout(timer);

      if (res.ok) {
        const data = await res.json();
        if (data && data.ok && data.token) {
          return {
            ok: true,
            token: data.token,
            model: data.model || 'gemini-3.8-live',
            endpoint:
              data.endpoint ||
              'wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1alpha.GenerativeService.BidiGenerateContentConstrained',
            keyIndex: data.keyIndex,
            totalKeys: data.totalKeys,
          };
        }
      }
    } catch {
      // Try next base candidate
    }
  }
  return { ok: false, fallback: true };
}

export function prewarmGeminiLiveSessionToken(): Promise<GeminiLiveSessionInfo> {
  if (_prewarmedLiveSession && Date.now() - _prewarmedLiveSession.ts < 90000) {
    return Promise.resolve(_prewarmedLiveSession.info);
  }
  if (_prewarmInflight) return _prewarmInflight;
  _prewarmInflight = fetchFreshGeminiLiveSessionToken()
    .then((info) => {
      _prewarmInflight = null;
      if (info.ok && info.token) {
        _prewarmedLiveSession = { info, ts: Date.now() };
      }
      return info;
    })
    .catch(() => {
      _prewarmInflight = null;
      return { ok: false, fallback: true };
    });
  return _prewarmInflight;
}

/**
 * Requests an ephemeral session token from the Cloudflare Worker / Local 16-key pool.
 * Uses prewarmed token if fresh (<90s) for 0ms latency, and refills in background.
 */
export async function requestGeminiLiveSessionToken(): Promise<GeminiLiveSessionInfo> {
  if (_prewarmedLiveSession && Date.now() - _prewarmedLiveSession.ts < 90000) {
    const ready = _prewarmedLiveSession.info;
    _prewarmedLiveSession = null;
    return ready;
  }
  if (_prewarmInflight) {
    const inflightRes = await _prewarmInflight;
    if (inflightRes.ok && inflightRes.token) {
      _prewarmedLiveSession = null;
      return inflightRes;
    }
  }
  return fetchFreshGeminiLiveSessionToken();
}

/**
 * Reports a mid-call WebSocket drop or quota limit back to Worker to rotate the key.
 */
export async function reportGeminiLiveSessionDrop(
  reason: string,
  code?: number,
  keyIndex?: number
): Promise<void> {
  if (code === 1000 || code === 1005 || code === 1007) {
    return;
  }
  const base = resolveVoiceApiCandidateBases()[0] ?? 'https://api.fiezel.my.id';
  try {
    await ensureVoiceWorkerSession(base);
    await fetch(`${base}/api/voice/report-drop`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reason, code, keyIndex }),
      credentials: 'include',
      mode: 'cors',
    });
  } catch {
    // Ignore
  }
}

export interface RealtimeCopilotAssistResult {
  ok: boolean;
  source: 'ai-realtime';
  aiMeaningId: string;
  aiMeaningTh: string;
  replies: BeginnerReplyCard[];
  cards: BeginnerReplyCard[];
}

const COPILOT_CACHE_MAX = 60;
const _copilotTurnCache = new Map<string, RealtimeCopilotAssistResult>();
function buildCopilotTurnCacheKey(opts: {
  locale?: string;
  targetLang: TargetLang;
  aiText: string;
  lastUserText?: string;
  isSswSensei?: boolean;
  isCambridge?: boolean;
  cefrLevel?: string;
  activePopupTargetText?: string;
  activePopupMode?: string;
}): string {
  const popupKey = opts.activePopupTargetText
    ? `popup:${opts.activePopupMode || ''}:${opts.activePopupTargetText.slice(0, 48).toLowerCase()}::`
    : '';
  const modeKey = opts.isSswSensei
    ? 'ssw::'
    : opts.isCambridge
      ? `cambridge_${opts.cefrLevel || 'B1'}::`
      : '';
  return `${opts.locale || 'en'}::${opts.targetLang}::${popupKey}${modeKey}${opts.aiText.trim().toLowerCase()}::${(opts.lastUserText || '').trim().toLowerCase()}`;
}

function copilotCacheSet(key: string, value: RealtimeCopilotAssistResult): void {
  if (_copilotTurnCache.has(key)) _copilotTurnCache.delete(key);
  _copilotTurnCache.set(key, value);
  while (_copilotTurnCache.size > COPILOT_CACHE_MAX) {
    const oldest = _copilotTurnCache.keys().next().value;
    if (oldest === undefined) break;
    _copilotTurnCache.delete(oldest);
  }
}

export function peekCachedCopilotAssist(opts: {
  aiText: string;
  lastUserText?: string;
  targetLang: TargetLang;
  locale?: LearnerLocale;
  persona?: VoicePersona;
  scenario?: CallScenario;
  cefrLevel?: string;
  activePopupTargetText?: string;
  activePopupMode?: string;
}): RealtimeCopilotAssistResult | null {
  const cleanAi = stripEmojisAndEmotWords(opts.aiText || '').trim();
  if (!cleanAi) return null;
  const isSswSensei =
    opts.persona?.id === 'ssw_sensei' ||
    opts.scenario?.personaId === 'ssw_sensei' ||
    Boolean(opts.scenario?.id?.startsWith('scen_ssw_'));
  const isCambridge =
    !isSswSensei &&
    (opts.persona?.id === 'cambridge_examiner' ||
      opts.scenario?.personaId === 'cambridge_examiner' ||
      Boolean(opts.scenario?.id?.startsWith('scen_ielts')) ||
      opts.persona?.id === 'dr_julian' ||
      opts.scenario?.personaId === 'dr_julian' ||
      Boolean(opts.scenario?.id?.startsWith('scen_pte')));
  const cefrLevel =
    opts.cefrLevel ||
    (typeof localStorage !== 'undefined' ? localStorage.getItem('fz_user_cefr_level') || 'B1' : 'B1');
  const key = buildCopilotTurnCacheKey({
    locale: opts.locale || 'en',
    targetLang: opts.targetLang,
    aiText: cleanAi,
    lastUserText: opts.lastUserText,
    isSswSensei,
    isCambridge,
    cefrLevel,
    activePopupTargetText: opts.activePopupTargetText,
    activePopupMode: opts.activePopupMode,
  });
  const cached = _copilotTurnCache.get(key);
  return cached && cached.replies.length > 0 ? cached : null;
}

let _copilotServerCooldownUntil = 0;
let _partnerServerCooldownUntil = 0;

export type CopilotSpeechAct =
  | 'echo_redemption'
  | 'clarification_repeat'
  | 'whiteboard_offer'
  | 'grammar_trouble_check'
  | 'wh_whats_new'
  | 'readiness_continue'
  | 'wh_what_past_action'
  | 'wh_what_action'
  | 'invitation'
  | 'choice'
  | 'wh_how_long'
  | 'wh_how_often'
  | 'wh_how_many'
  | 'wh_how_feel_day'
  | 'wh_how_method'
  | 'wh_where_origin'
  | 'wh_where_action'
  | 'wh_what_food'
  | 'wh_what_talk'
  | 'wh_what_general'
  | 'wh_why'
  | 'wh_when'
  | 'wh_who'
  | 'yesno_are'
  | 'yesno_can'
  | 'yesno_have'
  | 'yesno_did'
  | 'yesno_would'
  | 'yesno_do'
  | 'casual_reaction'
  | 'coaching_advice'
  | 'greeting'
  | 'statement';

export interface FocalClauseResult {
  fullText: string;
  focalText: string;
  isEchoRedemption: boolean;
  echoCorrectionTarget?: string;
  choiceOptionA?: string;
  choiceOptionB?: string;
  extractedTopic?: string;
  adviceActionPhrase?: string;
}

/**
 * Extracts a concise, first-person practice/action commitment from a tutor/partner
 * coaching statement (e.g. "The best approach is to practice with daily sentences and
 * read consistently-you'll pick them up faster..." -> "practice with daily sentences and read consistently").
 */
function extractCoachingAdviceAction(
  focalText: string,
  targetLang: TargetLang
): string | undefined {
  const clean = (focalText || '').trim();
  if (!clean) return undefined;

  if (targetLang === 'en') {
    const enMatch =
      clean.match(
        /\b(?:best\s+(?:approach|way|method|habit|tip|strategy|trick)\s+is\s+(?:just\s+)?to|important\s+to|key\s+is\s+to|helps?\s+to|try\s+to|remember\s+to|make\s+sure\s+(?:you|to)|don't\s+forget\s+to|you\s+(?:should|can|could|need\s+to|might\s+want\s+to)|start\s+(?:by|with)|focus\s+on|practice)\s+([^.?!;\u2013\u2014]+)/i
      ) ||
      clean.match(
        /\bwhen\s+you\s+[^,]+,\s*((?:just\s+|always\s+)?(?:watch|research|practice|read|speak|listen|write|review|repeat|study|focus|keep|try|take|record|use|teach)\b[^.?!;\u2013\u2014]+)/i
      ) ||
      clean.match(
        /(?:^|[,;]\s*)(?:just\s+|always\s+|try\s+and\s+)?((?:watch\s+carefully|research\s+consistently|teach\s+yourself|practicing|reading|speaking|listening|recording\s+yourself|reviewing)\b[^.?!;\u2013\u2014]*)/i
      ) ||
      clean.match(
        /\b(practicing\s+[^.?!;\u2013\u2014]+|reading\s+[^.?!;\u2013\u2014]+|speaking\s+[^.?!;\u2013\u2014]+|listening\s+[^.?!;\u2013\u2014]+)/i
      );
    if (!enMatch) return undefined;

    const fullCapture = enMatch[0].toLowerCase().trim();
    let rawAction = (
      fullCapture.startsWith('practice ') ||
      fullCapture.startsWith('focus on')
        ? enMatch[0]
        : enMatch[1] || ''
    ).trim();

    // Strip causal/consequence tails attached via hyphen or dash (e.g. "-you'll pick them up...")
    rawAction = rawAction
      .split(/\s*[-\u2013\u2014]+\s*(?:you(?:'ll|'re|\s+will|\s+can)|it(?:'ll|\s+will)|that\s+way|so\s+you)\b/i)[0]
      .replace(/^(?:is\s+to|to|by)\s+/i, '')
      .replace(/\s*,\s*(?:so|and\s+then|because|until)\b.*$/i, '')
      .replace(/["'\u201c\u201d\u2018\u2019]+/g, '')
      .replace(/\s{2,}/g, ' ')
      .trim();

    // Flip second-person possessives/pronouns to natural learner first-person
    rawAction = rawAction
      .replace(/\byourself\b/gi, 'myself')
      .replace(/\byour\b/gi, 'my')
      .replace(/\byou're\b/gi, 'I am')
      .replace(/\byou\b/gi, 'me');

    // Limit overly long clause cleanly while preserving dual coordinated actions ("practice X and read Y")
    const words = rawAction.split(/\s+/).filter(Boolean);
    if (words.length < 2) return undefined;
    if (words.length > 11) {
      rawAction = words.slice(0, 11).join(' ');
    }
    return rawAction.replace(/[.,;:!?-]+$/g, '').trim() || undefined;
  }

  if (targetLang === 'ja') {
    const jaMatch = clean.match(
      /([^、。！？]{2,26}(?:てみて(?:ください)?|ほうがいい|方?がいい|ことが(?:大切|大事|コツ)|を心がけ|を意識し|を続け|を練習し|毎日[^、。！？]{2,18}))/u
    );
    if (jaMatch?.[1]) {
      return jaMatch[1]
        .replace(/(?:てください|てみて(?:ください)?|ほうがいい|方がいい|ことが(?:大切|大事|コツ)です?|を心がけましょう|を意識しましょう).*$/u, '')
        .trim() || jaMatch[1].trim();
    }
    return undefined;
  }

  const zhMatch = clean.match(
    /(?:最好|建议(?:你)?|试着|可以多|每天坚持?|一定要|关键是)([^，。！？]{2,22})/u
  );
  if (zhMatch?.[1]) {
    return zhMatch[1]
      .replace(/你/g, '我')
      .replace(/[。！？，、]+$/g, '')
      .trim();
  }
  return undefined;
}

function buildIndonesianAdviceHint(actionPhrase: string): string {
  const phrase = actionPhrase
    .replace(/\bpractice with daily sentences\b/gi, 'berlatih dengan kalimat sehari-hari')
    .replace(/\bpractice daily sentences\b/gi, 'berlatih kalimat sehari-hari')
    .replace(/\bread consistently\b/gi, 'membaca secara konsisten')
    .replace(/\bwatch carefully\b/gi, 'memperhatikan dengan cermat')
    .replace(/\bresearch consistently\b/gi, 'mencari tahu secara konsisten')
    .replace(/\bteach myself\b/gi, 'belajar mandiri')
    .replace(/\bat lunch\b/gi, 'saat istirahat siang')
    .replace(/\bstep by step\b/gi, 'selangkah demi selangkah')
    .replace(/\bpractice\b/gi, 'berlatih')
    .replace(/\bpracticing\b/gi, 'berlatih')
    .replace(/\bdaily sentences\b/gi, 'kalimat sehari-hari')
    .replace(/\bconsistently\b/gi, 'secara konsisten')
    .replace(/\bcarefully\b/gi, 'dengan cermat')
    .replace(/\bresearch\b/gi, 'mencari tahu')
    .replace(/\bwatch\b/gi, 'memperhatikan')
    .replace(/\bteach\b/gi, 'belajar')
    .replace(/\bstudy\b/gi, 'mempelajari')
    .replace(/\breview\b/gi, 'mengulang')
    .replace(/\brepeat\b/gi, 'mengulangi')
    .replace(/\bmyself\b/gi, 'diriku sendiri')
    .replace(/\blunch\b/gi, 'makan siang')
    .replace(/\bevery day\b/gi, 'setiap hari')
    .replace(/\bfocus on\b/gi, 'fokus pada')
    .replace(/\bspeak\b/gi, 'berbicara')
    .replace(/\bspeaking\b/gi, 'berbicara')
    .replace(/\blisten\b/gi, 'mendengarkan')
    .replace(/\blistening\b/gi, 'mendengarkan')
    .replace(/\bread\b/gi, 'membaca')
    .replace(/\breading\b/gi, 'membaca')
    .replace(/\bwrite\b/gi, 'menulis')
    .replace(/\bvocabulary\b/gi, 'kosakata')
    .replace(/\bgrammar\b/gi, 'tata bahasa')
    .replace(/\bpronunciation\b/gi, 'pelafalan')
    .replace(/\bslowly\b/gi, 'pelan-pelan')
    .replace(/\bout loud\b/gi, 'dengan lantang')
    .replace(/\bwith my\b/gi, 'dengan')
    .replace(/\bwith\b/gi, 'dengan')
    .replace(/\band\b/gi, 'dan')
    .replace(/\bmy\b/gi, 'ku')
    .replace(/\s{2,}/g, ' ')
    .trim();
  const hasUntranslatedEnglish =
    /\b(?:the|to|and|with|you|your|myself|watch|research|teach|lunch|approach|pick|them|faster|than|think)\b/i.test(
      phrase
    );
  if (phrase && !hasUntranslatedEnglish) {
    return `Baik, aku akan ${phrase.replace(/^ku\s+/i, '')}!`;
  }
  return 'Baik, aku akan langsung mempraktikkan saran itu!';
}

export function extractFocalClause(aiText: string, targetLang: TargetLang): FocalClauseResult {
  const clean = stripEmojisAndEmotWords(aiText || '').trim();
  if (!clean) {
    return { fullText: '', focalText: '', isEchoRedemption: false };
  }

  // 1. Check for Echo Redemption correction request
  const echoMatchEn =
    clean.match(
      /(?:repeat|say (?:it|this)?(?:\s+back)?(?:\s+to me)?(?:\s+cleanly|\s+out loud|\s+like this)?|say after me|repeat after me|should say|gotta say|try saying)[:\s,]+["'“‘『「]([^"'”’』」]+)["'”’』」]/i
    ) ||
    clean.match(
      /["'“‘『「]([^"'”’』」]{2,120})["'”’』」][.!,?\s]*(?:come on[,!\s]*|now[,!\s]*)?(?:repeat|say it(?:\s+again|\s+back|\s+with me|\s+after me)?|try saying it)/i
    );
  const echoMatchJa =
    clean.match(
      /(?:[「『"“])([^」』"”]+)[」』"”](?:と|って)?[、。！!\s]*(?:ほら[、\s]*|さあ[、\s]*)?(?:もう一度|もう一回)?(?:言って(?:みて|ごらん|み)?|リピートして|読ん(?:でみて)?|言い直して)/u
    ) ||
    clean.match(
      /(?:(?:もう一度|もう一回|リピートして|言ってみて|言ってごらん|こう言う(?:んだ|のよ|ねん)|正しくは)[:：、\s]*(?:[「『"“])([^」』"”]+)[」』"”])/u
    );
  const echoMatchZh =
    clean.match(
      /(?:[“"「『])([^”"」』]+)[”"」』][，。！!\s]*(?:来[，\s]*|快[，\s]*)?(?:跟我(?:重新)?(?:读|说|念|重复)(?:一遍)?|(?:重新|再)(?:说|读|念|重复)一遍|重复一遍|读一遍|说一遍)/u
    ) ||
    clean.match(
      /(?:(?:跟我(?:重新)?(?:读|说|念|重复)(?:一遍)?|(?:再|重新)?(?:说|读|念|重复)一遍|重复一遍|读一遍|(?:得|要|应该|该)这么说|正确(?:的)?说法是)[:：，\s]*(?:[“"「『])([^”"」』]+)[”"」』])/u
    );
  const echoTarget = (echoMatchEn?.[1] || echoMatchJa?.[1] || echoMatchZh?.[1])?.trim();
  if (echoTarget) {
    return {
      fullText: clean,
      focalText: echoTarget,
      isEchoRedemption: true,
      echoCorrectionTarget: echoTarget,
    };
  }

  // 2. Split into sentences (and dash/colon WH transitions) to isolate terminal speech act
  const isCjk = targetLang === 'ja' || targetLang === 'zh';
  const splitRe = isCjk ? /([。！？!?\n]+)/ : /([.?!;\n]+)/;
  const rawParts = clean.split(splitRe).map((p) => p.trim()).filter(Boolean);
  const sentences: string[] = [];
  const whLeadRe = isCjk
    ? /(?:何|なに|どこ|いつ|誰|どう|什么|哪里|哪儿|怎么|为什么)/u
    : /^(?:what|where|when|why|how|who)\b/i;
  const dashSplitRe = isCjk
    ? /\s*(?:——|—|–|-|:|：)\s*/
    : /(?:\s+[—–-]{1,2}\s+|(?<![\s])[—–](?![\s])|:\s+)/;
  const pushWithDashSplit = (seg: string) => {
    const trimmed = seg.trim();
    if (!trimmed) return;
    const subParts = trimmed.split(dashSplitRe).map((p) => p.trim()).filter(Boolean);
    if (subParts.length >= 2) {
      const tail = subParts[subParts.length - 1];
      if (whLeadRe.test(tail)) {
        const head = subParts.slice(0, -1).join(' ').trim();
        if (head) sentences.push(head);
        sentences.push(tail);
        return;
      }
    }
    sentences.push(trimmed);
  };
  for (let i = 0; i < rawParts.length; i++) {
    if (splitRe.test(rawParts[i])) {
      if (sentences.length > 0) sentences[sentences.length - 1] += rawParts[i];
    } else {
      pushWithDashSplit(rawParts[i]);
    }
  }

  const parseDetails = (focalText: string): FocalClauseResult => {
    let choiceOptionA: string | undefined;
    let choiceOptionB: string | undefined;

    if (targetLang === 'ja') {
      const mChoice = focalText.match(
        /([^、。？！?]+?)(?:、?\s*それとも|\s*か、?\s*)([^、。？！?]+?)(?:のどちら|のどっち|ですか|がいい|[？?])/u
      );
      if (mChoice) {
        choiceOptionA = mChoice[1].replace(/^(?:店内|お持ち帰り|アイス|ホット)/, (m) => m).trim();
        choiceOptionB = mChoice[2].trim();
      }
    } else if (targetLang === 'zh') {
      const mChoice = focalText.match(/([^，。？！?]+?)\s*还是\s*([^，。？！?]+?)(?:[？?]?)$/u);
      if (mChoice) {
        choiceOptionA = mChoice[1].replace(/^(?:你想(?:喝|吃|要)?|你(?:要|喜欢)?|想(?:喝|吃)?|喜欢)\s*/u, '').trim();
        choiceOptionB = mChoice[2].replace(/[？?]$/u, '').trim();
      }
    } else {
      const mChoice =
        focalText.match(
          /(?:(?:do you|would you)?\s*(?:prefer|rather|choose between|like|have|want))\s+([a-zA-Z\s]{2,20}?)\s+or\s+([a-zA-Z\s]{2,20}?)(?:[?.!]|$)/i
        ) || focalText.match(/([a-zA-Z\s]{2,20}?)\s+or\s+([a-zA-Z\s]{2,20}?)(?:[?.!]|$)/i);
      const invalidChoiceRe = /\b(anything|something|nothing|anyone|someone|everyone|either|neither|happen|happened|lately|crazy|else|so far|maybe|ever|before)\b/i;
      if (mChoice && !invalidChoiceRe.test(mChoice[1]) && !invalidChoiceRe.test(mChoice[2])) {
        choiceOptionA = mChoice[1].replace(/^(?:do you|would you|prefer|like|have|want|a|an|the)\s+/i, '').trim();
        choiceOptionB = mChoice[2].replace(/^(?:a|an|the)\s+/i, '').trim();
      }
    }

    let extractedTopic: string | undefined;
    if (targetLang === 'ja') {
      const jaStop = new Set([
        '今日', '明日', '昨日', '今週末', '今週', '毎日', '最近', '普段', 'いつも', '他に', 'ほか',
        'あなた', 'わたし', '私', '僕', '俺', '君', 'お前', '先生', '後輩',
        'ところ', 'なに', '何', 'どこ', 'いつ', 'だれ', '誰', 'どう', 'それ', 'これ', 'あれ',
        '変な日本語', '日本語', '直訳',
      ]);
      const rawTopic = focalText.match(
        /(?:^|[、。？！\sはがをにでとの])([一-龯ァ-ン]{2,6})(?:について|のこと|は|が|を)/u
      )?.[1];
      extractedTopic = rawTopic && !jaStop.has(rawTopic) ? rawTopic : undefined;
    } else if (targetLang === 'zh') {
      const zhStop = new Set([
        '今天', '明天', '昨天', '最近', '平时', '现在', '我们', '你们', '他们',
        '什么', '点儿', '点什么', '哪里', '怎么', '为什么', '今天你想', '你想', '想聊', '小糯米', '声调', '生词',
      ]);
      const rawTopic =
        focalText.match(/(?:关于|喜欢|觉得|对|聊聊|谈谈)([\u4e00-\u9fff]{2,4})/u)?.[1] ||
        focalText.match(/([\u4e00-\u9fff]{2,4})(?:方面|的话)/u)?.[1];
      extractedTopic = rawTopic && !zhStop.has(rawTopic) ? rawTopic : undefined;
    } else {
      const stop = new Set([
        'the', 'a', 'an', 'your', 'you', 'do', 'does', 'did', 'what', 'where', 'how', 'why', 'when',
        'who', 'whom', 'whose', 'which', 'is', 'are', 'about', 'like', 'this', 'that', 'there', 'here',
        'today', 'and', 'or', 'to', 'of', 'in', 'on', 'for', 'with', 'it', 'me', 'my', 'we', 'so', 'any',
        'some', 'usually', 'would', 'lately', 'recently', 'been', 'tripping', 'part', 'english', 'japanese',
        'mandarin', 'chinese', 'real', 'talk', 'door', 'spot', 'voice', 'robot', 'textbook', 'leave', 'stiff',
        'slips', 'calling', 'think', 'thought', 'know', 'knew', 'feel', 'felt', 'want', 'wanted', 'need',
        'needed', 'mean', 'meant', 'make', 'made', 'take', 'took', 'give', 'gave', 'pick', 'picked', 'faster',
        'fast', 'better', 'best', 'good', 'great', 'well', 'more', 'most', 'much', 'many', 'very', 'really',
        'just', 'only', 'also', 'even', 'still', 'always', 'never', 'often', 'sometimes', 'maybe', 'perhaps',
        'then', 'than', 'while', 'yourself', 'myself', 'themselves', 'them', 'they', 'their', 'ours', 'have',
        'having', 'going', 'coming', 'doing', 'saying', 'getting', 'trying', 'working', 'looking', 'using',
        'able', 'possible', 'important', 'consistent', 'careful', 'step', 'approach', 'method', 'habit',
        'thing', 'things', 'stuff', 'something', 'anything', 'everything', 'nothing', 'someone', 'anyone',
        'everyone', 'watch', 'teach', 'research', 'lunch', 'time', 'times', "you'll", "don't", "didn't",
        'else', 'energy', 'moving', 'keep', 'keeps', 'kept', 'structure', 'sentence', 'sounds', 'boom', 'right',
        'latest', 'world', 'feat', 'kind', 'type', 'sort', 'side', 'point', 'mind', 'head', 'headache',
        'line', 'whiteboard', 'board', 'break', 'down', 'chatting', 'talking', 'conversation', 'ready',
        'practice', 'fluency', 'happens', 'flow', 'cool', 'nice', 'putting', 'work', 'happen', 'happening',
        'crazy', 'juggling', 'impressive', 'quite', 'rule', 'rules', 'slip', 'slips', 'biggest', 'start',
        'started', 'dive', 'week', 'weeks', 'today', 'yesterday', 'tomorrow', 'morning', 'night', 'evening',
        'aren', 'isn', 'wasn', 'weren', 'haven', 'hasn', 'wouldn', 'couldn', 'shouldn', 'won',
        'friend', 'friends', 'best', 'perfect', 'cozy', 'bliss', 'awesome', 'amazing', 'fun', 'hang', 'hanging',
      ]);
      const words = focalText
        .toLowerCase()
        .replace(/[^a-z\s']/g, ' ')
        .split(/\s+/)
        .filter((w) => w.length > 3 && !/['’]/.test(w) && !w.endsWith('ly') && !stop.has(w));
      extractedTopic = words.length ? words[words.length - 1] : undefined;
    }

    const adviceActionPhrase =
      extractCoachingAdviceAction(focalText, targetLang) ||
      extractCoachingAdviceAction(clean, targetLang);

    return {
      fullText: clean,
      focalText,
      isEchoRedemption: false,
      choiceOptionA,
      choiceOptionB,
      extractedTopic,
      adviceActionPhrase,
    };
  };

  if (sentences.length <= 1) {
    return parseDetails(clean);
  }

  // Look backwards for the last sentence containing a question or proposal/invitation
  for (let i = sentences.length - 1; i >= 0; i--) {
    const s = sentences[i];
    if (
      /[?？]/.test(s) ||
      /\b(why don't|shall we|let's|what about|how about|would you like|do you want|can we)\b/i.test(s) ||
      /(?:ませんか|ない[？?]|ましょう|どうですか|いかがですか)/u.test(s) ||
      /(?:要不要|好吗|怎么样|吧[？?]?)/u.test(s)
    ) {
      return parseDetails(s);
    }
  }

  return parseDetails(sentences[sentences.length - 1]);
}

export function detectAiIntent(aiText: string, targetLang: TargetLang): CopilotSpeechAct {
  const focal = extractFocalClause(aiText, targetLang);
  if (focal.isEchoRedemption) return 'echo_redemption';

  const s = focal.focalText.toLowerCase();

  // 0. Clarification / Repeat request (e.g. "could you say that again?", "repeat that?")
  if (targetLang === 'ja') {
    if (/(?:もう一度|もう一回|聞き取れ|電波が.*途切れ|言って(?:いただけますか|ください|みて))/u.test(focal.focalText)) {
      return 'clarification_repeat';
    }
  } else if (targetLang === 'zh') {
    if (/(?:再说一遍|信号.*断|刚才没听清|能重复一遍吗|再说一次|重新说一遍)/u.test(focal.focalText)) {
      return 'clarification_repeat';
    }
  } else {
    if (
      /\b(?:could you|can you|would you|please)?\s*(?:say that again|repeat that|say again|speak again|one more time)\b/i.test(s) ||
      /\b(?:pardon|what did you say|line glitched)\b/i.test(s)
    ) {
      return 'clarification_repeat';
    }
  }

  // 0.2. Whiteboard / Explanation Offer ("Want me to break that down on the whiteboard, or keep chatting?")
  if (
    didAiOfferFurtherExplanation(focal.focalText) ||
    /\b(?:on the whiteboard|open the whiteboard|break (?:it|that) down|want me to (?:explain|show|teach)|would you like (?:me to explain|a quick breakdown))\b/i.test(
      s
    ) ||
    /(?:ホワイトボードで|もっと詳しく説明しようか|詳しく教えようか|需要我用白板|要不要我详细讲讲)/u.test(
      focal.focalText
    )
  ) {
    return 'whiteboard_offer';
  }

  // 0.3. Grammar / Language Trouble Check ("What part of English has been tripping you up lately?")
  if (targetLang === 'ja') {
    if (/(?:文法|助詞|活用|発音).*(?:モヤモヤ|ムズい|難しい|苦手|つまず)/u.test(focal.focalText)) {
      return 'grammar_trouble_check';
    }
  } else if (targetLang === 'zh') {
    if (/(?:哪块儿|语法|声调|发音|中文).*(?:头疼|最难|不顺|困惑)/u.test(focal.focalText)) {
      return 'grammar_trouble_check';
    }
  } else {
    if (
      /\b(?:tripping you up|messin'?\s+with your head|biggest headache|(?:grammar|rule|part of english).*?(?:headache|tricky|hard|difficult|confusing|struggle))\b/i.test(
        s
      )
    ) {
      return 'grammar_trouble_check';
    }
  }

  // 0.35. Life Update / "What's the latest with you?" / "What's new?"
  if (targetLang === 'ja') {
    if (/(?:最近どう(?:なん)?|何か面白いことあった|何かハマってること)/u.test(focal.focalText)) {
      return 'wh_whats_new';
    }
  } else if (targetLang === 'zh') {
    if (/(?:最近忙啥|刚才在忙啥|最近有什么新鲜事)/u.test(focal.focalText)) {
      return 'wh_whats_new';
    }
  } else {
    if (
      /\bwhat(?:'s| is)\s+(?:the\s+latest|new|popping|good|happening)\b/i.test(s) ||
      /\bwhat(?:'s| has)\s+been\s+happening\b/i.test(s) ||
      /\banything\s+(?:fun|new|exciting|crazy|interesting)(?:\s+or\s+(?:fun|new|exciting|crazy|interesting))?\s+happen/i.test(s)
    ) {
      return 'wh_whats_new';
    }
  }

  // 0.4. Readiness / Continuation Check ("Ready to keep this conversation going?")
  if (targetLang === 'ja') {
    if (/(?:準備はいい|続けてもいい|次に進もうか|始めようか)[？?]?$/u.test(focal.focalText)) {
      return 'readiness_continue';
    }
  } else if (targetLang === 'zh') {
    if (/(?:准备好了吗|继续下一句吧|我们开始吧)[？?]?$/u.test(focal.focalText)) {
      return 'readiness_continue';
    }
  } else {
    if (
      /\b(?:ready to (?:keep|start|dive|go|practice|roll|continue)|are you ready|shall we (?:dive|keep going|get started))\b/i.test(
        s
      )
    ) {
      return 'readiness_continue';
    }
  }

  // 0.45. Past What-Action / Activity (e.g. "what else did you do today?", "what did you eat?", "今日は他に何をした？")
  if (targetLang === 'ja') {
    if (/(?:他に何をし|何をした|何をしてた|何をしました|何を食べた|何を見た)/u.test(focal.focalText)) {
      return 'wh_what_past_action';
    }
  } else if (targetLang === 'zh') {
    if (/(?:还做了什么|做了什么|干了什么|吃了什么|看了什么)/u.test(focal.focalText)) {
      return 'wh_what_past_action';
    }
  } else {
    if (
      /\bwhat(?:\s+else)?\s+(?:did you (?:do|eat|drink|watch|make|say|buy|learn|see|try|read)|were you doing|have you (?:done|been doing|been up to))\b/i.test(
        s
      )
    ) {
      return 'wh_what_past_action';
    }
  }

  // 0.5. What Action / Activity (e.g. "what are you doing?", "what are you watching?")
  if (targetLang === 'ja') {
    if (/(?:何をしている|何をしてる|今何してる|何を見てる|何やってる|何をしていらっしゃ)/u.test(focal.focalText)) {
      return 'wh_what_action';
    }
  } else if (targetLang === 'zh') {
    if (/(?:在干嘛|在做什么|在干什么|在看什么|在忙什么)/u.test(focal.focalText)) {
      return 'wh_what_action';
    }
  } else {
    if (
      /\bwhat(?:\s+else)?\s+(?:are you doing|are you up to|is going on|do you do now)\b/i.test(s) ||
      /\bwhat(?:\s+else)?\s+(?:are you watching|are you eating|are you working on)\b/i.test(s)
    ) {
      return 'wh_what_action';
    }
  }

  // 1. Invitations & Proposals (guarded against WH-questions like "what else did you do today?")
  if (targetLang === 'ja') {
    if (
      !/(?:他に?何|どこ|いつ|誰|どう|なぜ|なんで)/u.test(focal.focalText) &&
      /(?:ませんか|ない[？?]|ましょう(?:か)?|どうですか|いかがですか)/u.test(focal.focalText)
    ) {
      return 'invitation';
    }
  } else if (targetLang === 'zh') {
    if (
      !/(?:什么|哪里|哪儿|怎么|为什么|谁|几点)/u.test(focal.focalText) &&
      /(?:要不要|我们一起|好吗|怎么样|吧[？?]?)/u.test(focal.focalText)
    ) {
      return 'invitation';
    }
  } else {
    const hasWhOverride = /\b(what|where|when|how|who)\b/i.test(s);
    if (
      (!hasWhOverride &&
        (/\b(why don't (?:we|you)|shall we|let's|how about|what about|care to join)\b/i.test(s) ||
          /\b(would you like to|do you want to)\b/i.test(s))) ||
      /\bwhy don't (?:we|you)\b/i.test(s)
    ) {
      return 'invitation';
    }
  }

  // 2. Choice Questions (A or B)
  if (targetLang === 'ja') {
    if (/(?:それとも|どっち|どちら)/u.test(focal.focalText) || /か、?[^？?]*か[？?]/u.test(focal.focalText)) {
      return 'choice';
    }
  } else if (targetLang === 'zh') {
    if (/(?:还是|哪个|哪一个)/u.test(focal.focalText)) {
      return 'choice';
    }
  } else {
    if ((focal.choiceOptionA && focal.choiceOptionB) || /\b(which one|prefer|rather)\b.*\?/i.test(s)) {
      return 'choice';
    }
  }

  // 3. WH-Questions
  // How long (Duration)
  if (targetLang === 'ja') {
    if (/(?:どのくらい|どれくらい|何年間|何ヶ月|何時間)/u.test(focal.focalText)) return 'wh_how_long';
  } else if (targetLang === 'zh') {
    if (/(?:多久|多长时间|多长)/u.test(focal.focalText)) return 'wh_how_long';
  } else {
    if (/\bhow long\b/i.test(s)) return 'wh_how_long';
  }

  // How often (Frequency)
  if (targetLang === 'ja') {
    if (/(?:頻度|何回|週に|月に)/u.test(focal.focalText)) return 'wh_how_often';
  } else if (targetLang === 'zh') {
    if (/(?:多久一次|经常|常常|几次)/u.test(focal.focalText)) return 'wh_how_often';
  } else {
    if (/\bhow often\b/i.test(s) || /\bhow many times\b/i.test(s)) return 'wh_how_often';
  }

  // How many / How much (Quantity)
  if (targetLang === 'ja') {
    if (/(?:いくつ|何人|いくら|何個|何枚|何本)/u.test(focal.focalText)) return 'wh_how_many';
  } else if (targetLang === 'zh') {
    if (/(?:多少|几个|几位|多少钱)/u.test(focal.focalText)) return 'wh_how_many';
  } else {
    if (/\bhow (many|much)\b/i.test(s)) return 'wh_how_many';
  }

  // How feel / day / state
  if (targetLang === 'ja') {
    if (/(?:どんな一日|調子はどう|元気(?:ですか)?|いかがお過ごし)/u.test(focal.focalText))
      return 'wh_how_feel_day';
  } else if (targetLang === 'zh') {
    if (/(?:今天怎么样|过得怎么样|最近好吗|心情怎么样)/u.test(focal.focalText)) return 'wh_how_feel_day';
  } else {
    if (
      /\bhow (was|is|has been) your (day|weekend|trip|morning|evening)\b/i.test(s) ||
      /\bhow are you\b/i.test(s) ||
      /\bhow('s| is) it going\b/i.test(s)
    )
      return 'wh_how_feel_day';
  }

  // How method
  if (targetLang === 'ja') {
    if (/(?:どうやって|どのように|どうすれば)/u.test(focal.focalText)) return 'wh_how_method';
  } else if (targetLang === 'zh') {
    if (/(?:怎么|如何|怎样)/u.test(focal.focalText)) return 'wh_how_method';
  } else {
    if (/\bhow (do|can|could|did|would) you\b/i.test(s) || /\bhow to\b/i.test(s)) return 'wh_how_method';
  }

  const hasQMark = /[?？]/.test(focal.focalText);

  // Coaching Advice statements (non-question statements giving concrete study advice must run BEFORE loose WH words like "When you teach...")
  if (focal.adviceActionPhrase && !hasQMark) {
    return 'coaching_advice';
  }

  // Where (Origin vs Action)
  if (targetLang === 'ja') {
    if (/(?:出身はどこ|どこから来ました|どこ出身)/u.test(focal.focalText)) return 'wh_where_origin';
    if (/どこ/.test(focal.focalText)) return 'wh_where_action';
  } else if (targetLang === 'zh') {
    if (/(?:哪里人|从哪里来|家乡在哪里)/u.test(focal.focalText)) return 'wh_where_origin';
    if (/(?:哪里|哪儿|什么地方)/u.test(focal.focalText)) return 'wh_where_action';
  } else {
    if (/\bwhere (are you|do you come) from\b/i.test(s) || /\bwhere were you born\b/i.test(s))
      return 'wh_where_origin';
    if (
      (hasQMark && /\bwhere\b/i.test(s)) ||
      /^(?:and\s+|so\s+)?where\s+(?:do|did|does|are|is|were|was|can|could|will|would|have|has|should)\b/i.test(s)
    )
      return 'wh_where_action';
  }

  // What (Food vs Open Conversation Topic vs General)
  if (targetLang === 'ja') {
    if (/(?:何にしますか|何を食べ|何を飲み|ご注文|おすすめ)/u.test(focal.focalText)) return 'wh_what_food';
    if (/(?:何から話す|何の話|何を話|どんな話|話したい)/u.test(focal.focalText)) return 'wh_what_talk';
    if (/(?:なに|何)/u.test(focal.focalText)) return 'wh_what_general';
  } else if (targetLang === 'zh') {
    if (/(?:想喝什么|吃什么|点什么|要点什么)/u.test(focal.focalText)) return 'wh_what_food';
    if (/(?:聊点儿什么|聊点什么|聊什么|想聊|谈什么|说说什么)/u.test(focal.focalText)) return 'wh_what_talk';
    if (/什么/.test(focal.focalText)) return 'wh_what_general';
  } else {
    if (
      /\bwhat\s+(?:can i|shall i|would you|do you)?\s*(?:get|get started|like|order|have)\b/i.test(s) ||
      /\bwhat\s+(?:to drink|to eat|kind of (?:coffee|tea|food|drink))\b/i.test(s) ||
      /\b(coffee|tea|order|drink|food|lunch|dinner|latte)\b.*\?/i.test(s)
    )
      return 'wh_what_food';
    if (
      /\bwhat(?:'s| is) on your mind\b/i.test(s) ||
      /\bwhat (?:do you want|would you like|shall we) (?:to )?talk about\b/i.test(s) ||
      /\bwhat challenge did you tackle\b/i.test(s)
    )
      return 'wh_what_talk';
    if (
      (hasQMark && /\bwhat\b/i.test(s)) ||
      /^(?:and\s+|so\s+)?what(?:'s|'re)?\s+(?:is|are|was|were|do|did|does|can|could|will|would|should|kind|type|time|color|food|drink|movie|book|hobby|name)\b/i.test(s)
    )
      return 'wh_what_general';
  }

  // Why
  if (targetLang === 'ja') {
    if (/(?:なぜ|どうして|なんで)/u.test(focal.focalText)) return 'wh_why';
  } else if (targetLang === 'zh') {
    if (/(?:为什么|为何|怎么会)/u.test(focal.focalText)) return 'wh_why';
  } else {
    if (
      (hasQMark && /\bwhy\b/i.test(s)) ||
      /^(?:and\s+|so\s+)?why\s+(?:do|did|does|are|is|were|was|can|could|will|would|should|not|don't|didn't|aren't|isn't)\b/i.test(s)
    )
      return 'wh_why';
  }

  // When
  if (targetLang === 'ja') {
    if (/(?:いつ|何時)/u.test(focal.focalText)) return 'wh_when';
  } else if (targetLang === 'zh') {
    if (/(?:什么时候|几点)/u.test(focal.focalText)) return 'wh_when';
  } else {
    if (
      (hasQMark && (/\bwhen\b/i.test(s) || /\bwhat time\b/i.test(s))) ||
      /^(?:and\s+|so\s+)?(?:when\s+(?:do|did|does|are|is|were|was|can|could|will|would|have|has|should)|what time\s+(?:do|did|does|is|was|will|would))\b/i.test(s)
    )
      return 'wh_when';
  }

  // Who
  if (targetLang === 'ja') {
    if (/(?:だれ|誰)/u.test(focal.focalText)) return 'wh_who';
  } else if (targetLang === 'zh') {
    if (/(?:谁|跟谁)/u.test(focal.focalText)) return 'wh_who';
  } else {
    if (
      (hasQMark && (/\bwho\b/i.test(s) || /\bwith whom\b/i.test(s))) ||
      /^(?:and\s+|so\s+)?who(?:'s|'re)?\s+(?:is|are|was|were|do|did|does|can|could|will|would|should)\b/i.test(s)
    )
      return 'wh_who';
  }

  // 4. Yes/No Questions with Auxiliary Matching
  if (targetLang === 'ja') {
    if (/(?:ましたか|でしたか)/u.test(focal.focalText)) return 'yesno_did';
    if (/(?:ありますか|いますか)/u.test(focal.focalText)) return 'yesno_are';
    if (/(?:ですか|でしょうか)/u.test(focal.focalText)) return 'yesno_are';
    if (/(?:ますか)/u.test(focal.focalText)) return 'yesno_do';
    if (/か[？?]|の[？?]/.test(focal.focalText)) return 'yesno_do';
  } else if (targetLang === 'zh') {
    if (/(?:有没有|有.*吗)/u.test(focal.focalText)) return 'yesno_have';
    if (/(?:会不会|能.*吗|可以.*吗)/u.test(focal.focalText)) return 'yesno_can';
    if (/(?:是不是|是.*吗)/u.test(focal.focalText)) return 'yesno_are';
    if (/(?:去了吗|做了吗|过.*吗)/u.test(focal.focalText)) return 'yesno_did';
    if (/(?:想不想|愿意.*吗)/u.test(focal.focalText)) return 'yesno_would';
    if (/[吗不]/.test(focal.focalText)) return 'yesno_do';
  } else {
    if (/\b(are you|is it|is that|are they|aren't you|isn't it)\b/i.test(s)) return 'yesno_are';
    if (/\b(can you|could you|can we|could we)\b/i.test(s)) return 'yesno_can';
    if (/\b(have you|has it|haven't you)\b/i.test(s)) return 'yesno_have';
    if (/\b(did you|were you|was it|didn't you)\b/i.test(s)) return 'yesno_did';
    if (/\b(would you|will you|would it|won't you)\b/i.test(s)) return 'yesno_would';
    if (/\b(do you|does it|don't you|doesn't it)\b/i.test(s)) return 'yesno_do';
    if (
      /\b(aren't they|isn't it|isn't that|right\?|no way\b|seriously\??!|sounds like|must be)\b/i.test(s) ||
      /\?\s*[^?]*!$/.test(s) ||
      /\?/.test(s)
    ) {
      return 'casual_reaction';
    }
  }

  // 5. Coaching Advice / Strategy / Practice Recommendation (non-question statements giving concrete study advice)
  if (focal.adviceActionPhrase) {
    return 'coaching_advice';
  }

  // 6. Greeting (only if focal sentence itself is a greeting)
  if (targetLang === 'ja') {
    if (/^(?:こんにちは|おはよう(?:ございます)?|こんばんは|はじめまして)\b/u.test(focal.focalText))
      return 'greeting';
  } else if (targetLang === 'zh') {
    if (/^(?:你好|早上好|下午好|晚上好|很高兴认识你)\b/u.test(focal.focalText)) return 'greeting';
  } else {
    if (/^(?:hi|hello|hey|good (?:morning|afternoon|evening)|nice to meet you)\b/i.test(s))
      return 'greeting';
  }

  return 'statement';
}

function capitalizeWord(w: string): string {
  if (!w) return '';
  return w.charAt(0).toUpperCase() + w.slice(1);
}

function resolveCandidateName(): { fullName: string; shortName: string } {
  try {
    if (typeof window !== 'undefined') {
      const parentWin = window.parent as any;
      if (parentWin && parentWin !== window && parentWin.state) {
        const pName = String(parentWin.state.userName || parentWin.state.name || parentWin.state.learnerName || '').trim();
        if (pName && pName.length <= 40) {
          const parts = pName.split(/\s+/).filter(Boolean);
          return { fullName: pName, shortName: parts[0] || pName };
        }
      }
    }
    if (typeof localStorage !== 'undefined') {
      const rawLname = localStorage.getItem('fiezel-lname-sync-v1');
      if (rawLname) {
        try {
          const parsed = JSON.parse(rawLname);
          const nameStr = typeof parsed === 'string' ? parsed : String(parsed?.name || parsed?.userName || '');
          if (nameStr.trim() && nameStr.trim().length <= 40) {
            const trimmed = nameStr.trim();
            const parts = trimmed.split(/\s+/).filter(Boolean);
            return { fullName: trimmed, shortName: parts[0] || trimmed };
          }
        } catch {
          if (rawLname.trim().length <= 40 && !rawLname.trim().startsWith('{')) {
            const trimmed = rawLname.trim();
            const parts = trimmed.split(/\s+/).filter(Boolean);
            return { fullName: trimmed, shortName: parts[0] || trimmed };
          }
        }
      }
      const rawAuth = localStorage.getItem('fiezel-auth-v1');
      if (rawAuth) {
        try {
          const auth = JSON.parse(rawAuth);
          const nameStr = String(auth?.user?.displayName || auth?.user?.name || auth?.displayName || auth?.name || '').trim();
          if (nameStr && !nameStr.includes('@') && nameStr.length <= 40) {
            const parts = nameStr.split(/\s+/).filter(Boolean);
            return { fullName: nameStr, shortName: parts[0] || nameStr };
          }
        } catch {}
      }
      const rawOb = localStorage.getItem('fiezel-onboarding-v1');
      if (rawOb) {
        try {
          const ob = JSON.parse(rawOb);
          const nameStr = String(ob?.name || ob?.userName || '').trim();
          if (nameStr && !nameStr.includes('@') && nameStr.length <= 40) {
            const parts = nameStr.split(/\s+/).filter(Boolean);
            return { fullName: nameStr, shortName: parts[0] || nameStr };
          }
        } catch {}
      }
    }
  } catch {}
  return { fullName: 'Candidate', shortName: 'Candidate' };
}

/**
 * Fallback khusus Cambridge & PTE Senior Examiner (Dr. Alistair Vance / Dr. Julian):
 * Menghasilkan TEPAT 1 JAWABAN TERBAIK (Single Best Model Answer) yang 100% RELEVAN
 * dengan topik pertanyaan examiner, dikalibrasi sesuai level target CEFR murid (default: B1 / PTE 42),
 * bebas dari jargon esai C2 yang rumit, dan menggunakan ejaan fonetis manusiawi.
 */
export function buildCambridgeModelAnswerFallback(
  rawAi: string,
  locale: LearnerLocale,
  variationSeed: number = 0,
  cefrLevel: string = 'B1'
): BeginnerReplyCard[] {
  const q = rawAi.toLowerCase();
  const isA1 = cefrLevel === 'A1';
  const isA2 = cefrLevel === 'A2';
  const isHigherLevel = cefrLevel === 'C1' || cefrLevel === 'C2';
  const isB2 = cefrLevel === 'B2';

  let text = '';
  let hintId = '';
  let hintTh = '';
  let pronunciation = '';

  // 1. Candidate Details / Name / ID
  if (/\b(name|call you|identification|id|passport)\b/i.test(q)) {
    const { fullName, shortName } = resolveCandidateName();
    const hasSpecificName = shortName !== 'Candidate';
    if (isA1) {
      text = hasSpecificName
        ? `My name is ${fullName}. You can call me ${shortName}.`
        : 'My name is on my official candidate identification card.';
      hintId = hasSpecificName
        ? `Nama saya ${fullName}. Anda bisa memanggil saya ${shortName}.`
        : 'Nama saya tercantum di kartu identitas resmi ujian saya.';
      hintTh = hasSpecificName
        ? `ชื่อของฉันคือ ${fullName} คุณสามารถเรียกฉันว่า ${shortName} ได้`
        : 'ชื่อของฉันอยู่บนบัตรประจำตัวผู้เข้าสอบอย่างเป็นทางการ';
      pronunciation = hasSpecificName
        ? `mai neim iz ${fullName}. yu ken kol mi ${shortName}.`
        : 'mai neim iz on mai o-fi-syel ken-di-deit ai-den-ti-fi-kei-syen kard.';
    } else if (isA2) {
      text = hasSpecificName
        ? `My full name is ${fullName}, but please call me ${shortName}.`
        : 'My full name is stated on my registration document, and you may address me directly.';
      hintId = hasSpecificName
        ? `Nama lengkap saya adalah ${fullName}, tapi silakan panggil saya ${shortName}.`
        : 'Nama lengkap saya tercantum di dokumen pendaftaran saya, dan Anda bisa langsung memanggil saya.';
      hintTh = hasSpecificName
        ? `ชื่อเต็มของฉันคือ ${fullName} แต่โปรดเรียกฉันว่า ${shortName}`
        : 'ชื่อเต็มของฉันระบุไว้ในเอกสารลงทะเบียน และคุณสามารถเรียกฉันได้โดยตรง';
      pronunciation = hasSpecificName
        ? `mai ful neim iz ${fullName}, bat pliz kol mi ${shortName}.`
        : 'mai ful neim iz stei-tid on mai re-jis-trei-syen do-kyu-ment.';
    } else {
      text = hasSpecificName
        ? `My full name is ${fullName}, though you may simply address me as ${shortName}. Here is my identification document for your verification.`
        : 'My full name is stated on my official registration passport. Here is my identification document for your verification.';
      hintId = hasSpecificName
        ? `Nama lengkap saya adalah ${fullName}, namun Anda cukup memanggil saya ${shortName}. Ini dokumen identitas saya untuk verifikasi Anda.`
        : 'Nama lengkap saya tertera pada paspor pendaftaran resmi saya. Ini dokumen identitas saya untuk verifikasi Anda.';
      hintTh = hasSpecificName
        ? `ชื่อเต็มของฉันคือ ${fullName} แต่คุณสามารถเรียกฉันว่า ${shortName} ได้ นี่คือเอกสารระบุตัวตนของฉันสำหรับการตรวจสอบ`
        : 'ชื่อเต็มของฉันระบุไว้ในหนังสือเดินทางลงทะเบียนอย่างเป็นทางการ นี่คือเอกสารระบุตัวตนของฉันสำหรับการตรวจสอบ';
      pronunciation = hasSpecificName
        ? `mai ful neim iz ${fullName}, dou yu mei simp-li ed-res mi ez ${shortName}.`
        : 'mai ful neim iz stei-tid on mai o-fi-syel re-jis-trei-syen pas-port. hir iz mai ai-den-ti-fi-kei-syen do-kyu-ment for yor ve-ri-fi-kei-syen.';
    }
  }
  // 2. FOCUS, PRIORITIES, ADAPTABILITY, TIME MANAGEMENT (Kasus Pengujian Nyata)
  else if (/\b(focus|priorit|adapt|task|pressure|time management|deadline|multitask)\b/i.test(q)) {
    if (isHigherLevel) {
      text = "When priorities shift abruptly, I maintain operational focus through structured time-blocking and systematic triage of urgent deliverables.";
      hintId = "Saat prioritas bergeser tiba-tiba, saya menjaga fokus kerja melalui alokasi waktu terstruktur dan pemilahan sistematis terhadap tugas-tugas mendesak.";
      hintTh = "เมื่อลำดับความสำคัญเปลี่ยนไปอย่างกะทันหัน ฉันจะรักษาโฟกัสผ่านการจัดสรรเวลาอย่างเป็นระบบและจัดการงานเร่งด่วนก่อน";
      pronunciation = "wen prai-OR-i-tiz shift eb-RAPT-li, ai mein-TEIN op-er-EI-syen-el FO-kes tru strak-tserd taim-blo-king.";
    } else if (isB2) {
      text = "I maintain focus by reprioritizing my daily workflow and setting clear boundaries for critical tasks when circumstances change.";
      hintId = "Saya menjaga fokus dengan menyusun ulang alur kerja harian dan menetapkan batasan yang jelas untuk tugas-tugas penting saat situasi berubah.";
      hintTh = "ฉันรักษาโฟกัสโดยจัดลำดับความสำคัญของงานใหม่และกำหนดกรอบที่ชัดเจนสำหรับงานสำคัญเมื่อสถานการณ์เปลี่ยน";
      pronunciation = "ai mein-TEIN FO-kes bai ri-prai-OR-i-tai-zing mai dei-li werk-flou end se-ting klir baun-der-iz.";
    } else if (isA1) {
      text = "I make a short to-do list.";
      hintId = "Saya membuat daftar tugas yang pendek.";
      hintTh = "ฉันทำรายการสิ่งที่ต้องทำสั้นๆ";
      pronunciation = "ai meik e syort tu-du list.";
    } else if (isA2) {
      text = "When tasks change, I do the most urgent work first.";
      hintId = "Ketika tugas berubah, saya fokus pada pekerjaan mendesak lebih dulu.";
      hintTh = "เมื่องานเปลี่ยนไป ฉันจะทำงานด่วนที่สุดก่อน";
      pronunciation = "wen tesks tyeindz, ai du de most ER-dzend werk ferst.";
    } else {
      // Level B1 (Target PTE 42 / IELTS 5.0-5.5) - Alami, Nyambung, Mudah Dipahami & Diucapkan!
      text = "To maintain focus when priorities change, I quickly list my urgent tasks and tackle the most important items first.";
      hintId = "Untuk menjaga fokus saat prioritas berubah, saya segera mencatat tugas-tugas mendesak dan menyelesaikan hal yang paling penting terlebih dahulu.";
      hintTh = "เพื่อรักษาโฟกัสเมื่อความสำคัญเปลี่ยนไป ฉันจะจดรายการงานด่วนอย่างรวดเร็วและลงมือทำงานที่สำคัญที่สุดก่อน";
      pronunciation = "tu mein-TEIN FO-kes wen prai-OR-i-tiz tyeindz, ai KWIK-li list mai er-dzend tesks end tek-el de most im-POR-tent ai-temz ferst.";
    }
  }
  // 3. Managing Stress, Burnout & Relaxation
  else if (/\b(stress|relax|balance|unwind|burnout|mental|pressure)\b/i.test(q)) {
    if (isA1) {
      text = "I take a short walk to relax.";
      hintId = "Saya jalan-jalan sebentar untuk bersantai.";
      hintTh = "ฉันออกไปเดินเล่นสั้นๆ เพื่อผ่อนคลาย";
      pronunciation = "ai teik e syort wok tu ri-leks.";
    } else if (isA2) {
      text = "When I feel stressed, I take a rest and organize my day.";
      hintId = "Ketika saya merasa stres, saya beristirahat dan menata hari saya.";
      hintTh = "เมื่อรู้สึกเครียด ฉันจะพักผ่อนและจัดระเบียบวันใหม่";
      pronunciation = "wen ai fil strest, ai teik e rest end or-gen-aiz mai dei.";
    } else {
      text = "When feeling under pressure, I take a short brisk walk and organize my schedule to stay calm and productive.";
      hintId = "Saat merasa tertekan, saya berjalan santai sejenak dan menata jadwal saya agar tetap tenang dan produktif.";
      hintTh = "เมื่อรู้สึกกดดัน ฉันจะออกไปเดินเล่นสั้นๆ และจัดตารางเวลาใหม่เพื่อรักษาความสงบและทำงานได้ดีขึ้น";
      pronunciation = "wen fi-ling an-der PRE-syer, ai teik e syort brisk wok end OR-gen-aiz mai SKE-dzul tu stei kam end pro-DAK-tiv.";
    }
  }
  // 4. Opinions, Agreement, Disagreement
  else if (/\b(agree|disagree|opinion|think|believe|perspective|viewpoint)\b/i.test(q)) {
    if (isA1) {
      text = "I agree. A clear plan is very helpful.";
      hintId = "Saya setuju. Rencana yang jelas sangat membantu.";
      hintTh = "ฉันเห็นด้วย แผนงานที่ชัดเจนช่วยได้มาก";
      pronunciation = "ai e-gri. e klir plen iz ve-ri help-ful.";
    } else if (isA2) {
      text = "In my opinion, having a simple plan helps us make progress.";
      hintId = "Menurut pendapat saya, memiliki rencana sederhana membantu kita maju.";
      hintTh = "ในมุมมองของฉัน การมีแผนง่ายๆ ช่วยให้เราก้าวหน้าได้";
      pronunciation = "in mai o-pin-yen, he-ving e sim-pel plen helps as meik pro-gres.";
    } else {
      text = "In my view, having a clear and practical plan is the best way to make steady progress without unnecessary confusion.";
      hintId = "Menurut pandangan saya, memiliki rencana yang jelas dan praktis adalah cara terbaik untuk mencapai kemajuan stabil tanpa kebingungan yang tak perlu.";
      hintTh = "ในมุมมองของฉัน การมีแผนงานที่ชัดเจนและปฏิบัติได้จริงเป็นวิธีที่ดีที่สุดในการก้าวหน้าอย่างมั่นคงโดยไม่สับสน";
      pronunciation = "in mai vyu, he-ving e klir end PREK-ti-kel plen iz de best wei tu meik STE-di PRO-gres.";
    }
  }
  // 5. Advantages & Disadvantages
  else if (/\b(advantage|disadvantage|benefit|drawback|better|prefer|pros|cons)\b/i.test(q)) {
    if (isA1) {
      text = "It helps us save a lot of time.";
      hintId = "Itu membantu kita menghemat banyak waktu.";
      hintTh = "มันช่วยให้เราประหยัดเวลาได้มาก";
      pronunciation = "it helps as seiv e lot ov taim.";
    } else if (isA2) {
      text = "The main benefit is saving time, but we need practice.";
      hintId = "Manfaat utamanya adalah menghemat waktu, tapi kita perlu latihan.";
      hintTh = "ประโยชน์หลักคือช่วยประหยัดเวลา แต่เราต้องฝึกฝน";
      pronunciation = "de mein be-ne-fit iz sei-ving taim, bat wi nid prek-tis.";
    } else {
      text = "One major advantage is that it saves valuable time, although it does require a bit more patience and practice at the start.";
      hintId = "Salah satu keuntungan utamanya adalah menghemat waktu berharga, kendati memang butuh sedikit kesabaran dan latihan di awal.";
      hintTh = "ข้อดีที่สำคัญอย่างหนึ่งคือช่วยประหยัดเวลาอันมีค่า แม้ว่าจะต้องใช้ความอดทนและการฝึกฝนมากขึ้นเล็กน้อยในช่วงเริ่มต้น";
      pronunciation = "wan MEI-dzor ed-VEN-tidz iz det it seivz VEL-yu-bel taim, ol-dou it daz ri-KWAIR e bit mor pei-syens.";
    }
  }
  // 6. Problems, Difficulties & Solutions
  else if (/\b(problem|difficult|challenge|issue|solv|solution|trouble|overcome)\b/i.test(q)) {
    if (isA1) {
      text = "We can solve it step by step.";
      hintId = "Kita bisa menyelesaikannya langkah demi langkah.";
      hintTh = "เราแก้ปัญหาได้ทีละขั้นตอน";
      pronunciation = "wi ken solv it step bai step.";
    } else if (isA2) {
      text = "Breaking the problem into small steps is the best way.";
      hintId = "Memecah masalah menjadi langkah kecil adalah cara terbaik.";
      hintTh = "การแบ่งปัญหาออกเป็นขั้นตอนเล็กๆ เป็นวิธีที่ดีที่สุด";
      pronunciation = "brei-king de prob-lem in-tu smol steps iz de best wei.";
    } else {
      text = "The most effective way to solve this difficulty is by breaking the problem down into smaller, manageable steps.";
      hintId = "Cara paling efektif untuk mengatasi kesulitan ini adalah dengan memecah masalah menjadi langkah-langkah yang lebih kecil dan mudah dikelola.";
      hintTh = "วิธีที่มีประสิทธิภาพที่สุดในการแก้ปัญหานี้คือการแบ่งปัญหาออกเป็นขั้นตอนย่อยๆ ที่จัดการได้ง่าย";
      pronunciation = "de most if-FEK-tiv wei tu solv dis DIF-i-kel-ti iz bai brei-king de PRO-blem daun in-tu smol-er steps.";
    }
  }
  // 7. Work, Study, Career, Major
  else if (/\b(work or study|job|occupation|major|career|profession|field of study)\b/i.test(q)) {
    if (isA1) {
      text = "I study English every day for my future.";
      hintId = "Saya belajar bahasa Inggris setiap hari untuk masa depan saya.";
      hintTh = "ฉันเรียนภาษาอังกฤษทุกวันเพื่ออนาคต";
      pronunciation = "ai sta-di ing-glisy ev-ri dei for mai fyu-tsyer.";
    } else if (isA2) {
      text = "I work hard every day and practice English with my team.";
      hintId = "Saya bekerja keras setiap hari dan berlatih bahasa Inggris dengan tim saya.";
      hintTh = "ฉันทำงานหนักทุกวันและฝึกภาษาอังกฤษกับทีม";
      pronunciation = "ai werk hard ev-ri dei end prek-tis ing-glisy wid mai tim.";
    } else {
      text = "Presently, I work in software engineering, where I enjoy solving practical problems and collaborating closely with my teammates.";
      hintId = "Saat ini, saya bekerja di bidang rekayasa perangkat lunak, di mana saya menikmati menyelesaikan masalah praktis dan berkolaborasi erat dengan rekan tim saya.";
      hintTh = "ปัจจุบัน ฉันทำงานด้านวิศวกรรมซอฟต์แวร์ ซึ่งฉันชอบแก้ปัญหาเชิงปฏิบัติและร่วมงานอย่างใกล้ชิดกับเพื่อนร่วมทีม";
      pronunciation = "PRE-zent-li, ai werk in SOFT-wer en-dzi-NI-ring, wer ai en-DZOI sol-ving PREK-ti-kel PRO-blemz.";
    }
  }
  // 8. Hometown & Countryside
  else if (/\b(hometown|where (?:do )?you (?:live|come from)|city|neighbourhood|countryside)\b/i.test(q)) {
    if (isA1) {
      text = "I live in Jakarta, Indonesia. It is very lively.";
      hintId = "Saya tinggal di Jakarta, Indonesia. Kotanya sangat hidup.";
      hintTh = "ฉันอาศัยอยู่ที่จาการ์ตา ประเทศอินโดนีเซีย มันมีชีวิตชีวามาก";
      pronunciation = "ai liv in Dze-kar-ta, in-do-ni-sya. it iz ve-ri laiv-li.";
    } else if (isA2) {
      text = "I come from Jakarta, Indonesia, but now I live in a quiet area.";
      hintId = "Saya berasal dari Jakarta, Indonesia, tapi sekarang tinggal di area yang tenang.";
      hintTh = "ฉันมาจากจาการ์ตา ประเทศอินโดนีเซีย แต่ตอนนี้อาศัยอยู่ในย่านที่เงียบสงบ";
      pronunciation = "ai kam from Dze-kar-ta, in-do-ni-sya, bat nau ai liv in e kwai-et e-ri-a.";
    } else {
      text = "I originally come from Jakarta, Indonesia, but I currently live in a quieter suburban neighborhood with great green spaces.";
      hintId = "Saya aslinya berasal dari Jakarta, Indonesia, namun saat ini saya tinggal di lingkungan pinggiran kota yang lebih tenang dengan banyak ruang hijau.";
      hintTh = "เดิมทีฉันมาจากจาการ์ตา ประเทศอินโดนีเซีย แต่ปัจจุบันฉันอาศัยอยู่ในย่านชานเมืองที่เงียบสงบและมีพื้นที่สีเขียวที่ยอดเยี่ยม";
      pronunciation = "ai o-RIDZ-i-nel-li kam from Dze-KAR-ta, in-do-NI-sya, bat ai KA-rent-li liv in e KWAI-et-er sa-BER-ben nei-bor-hud.";
    }
  }
  // 9. Hobbies & Leisure Time
  else if (/\b(leisure|free time|spare time|hobb(?:y|ies)|relax|weekends|unwind)\b/i.test(q)) {
    if (isA1) {
      text = "In my free time, I like reading books.";
      hintId = "Di waktu luang, saya suka membaca buku.";
      hintTh = "ในเวลาว่าง ฉันชอบอ่านหนังสือ";
      pronunciation = "in mai fri taim, ai laik ri-ding buks.";
    } else if (isA2) {
      text = "In my free time, I like running and cooking simple food.";
      hintId = "Di waktu luang, saya suka berlari dan memasak makanan sederhana.";
      hintTh = "ในเวลาว่าง ฉันชอบวิ่งและทำอาหารง่ายๆ";
      pronunciation = "in mai fri taim, ai laik ra-ning end ku-king sim-pel fud.";
    } else {
      text = "In my free time, I really enjoy distance running and reading practical books because they help me relax and refresh my mind.";
      hintId = "Di waktu luang, saya sangat menikmati lari jarak jauh dan membaca buku-buku praktis karena itu membantu saya relaks dan menyegarkan pikiran.";
      hintTh = "ในเวลาว่าง ฉันชอบวิ่งระยะไกลและอ่านหนังสือเชิงปฏิบัติมาก เพราะช่วยให้ฉันผ่อนคลายและเติมความสดชื่นให้จิตใจ";
      pronunciation = "in mai fri taim, ai RI-li en-DZOI DIS-tens RA-ning end RI-ding PREK-ti-kel buks bi-KOS dei help mi ri-LEKS.";
    }
  }
  // 10. Technology, AI & Tools
  else if (/\b(technolog|artificial intelligence|\bai\b|digital|comput|automat|smartphone)\b/i.test(q)) {
    if (isA1) {
      text = "Smartphones help us learn new words easily.";
      hintId = "Ponsel pintar membantu kita belajar kata baru dengan mudah.";
      hintTh = "สมาร์ทโฟนช่วยให้เราเรียนรู้คำศัพท์ใหม่ๆ ได้ง่าย";
      pronunciation = "smart-founz help as lern nyu werds i-zi-li.";
    } else if (isA2) {
      text = "Technology makes communication faster and helps us study anywhere.";
      hintId = "Teknologi membuat komunikasi lebih cepat dan membantu kita belajar di mana saja.";
      hintTh = "เทคโนโลยีทำให้การสื่อสารเร็วขึ้นและช่วยให้เราเรียนรู้ได้ทุกที่";
      pronunciation = "tek-no-lo-dzi meiks kom-yu-ni-kei-syen fas-ter end helps as sta-di e-ni-wer.";
    } else {
      text = "Digital tools have made our communication much faster, but we still need to balance screen time with real-life activities.";
      hintId = "Alat-alat digital telah membuat komunikasi kita jauh lebih cepat, namun kita tetap perlu menyeimbangkan waktu layar dengan aktivitas di dunia nyata.";
      hintTh = "เครื่องมือดิจิทัลทำให้การสื่อสารของพวกเราเร็วขึ้นมาก แต่เรายังต้องสร้างสมดุลระหว่างเวลาหน้าจอกับกิจกรรมในชีวิตจริง";
      pronunciation = "DI-dzi-tel tulz hev meid aur kom-yu-ni-KEI-syen maty FAS-ter, bat wi stil nid tu BE-lens skrin taim.";
    }
  }
  // 11. Environment & Global Issues
  else if (/\b(environment|climate|sustainab|pollut|global warming|green|planet)\b/i.test(q)) {
    if (isA1) {
      text = "We must save water and reduce plastic.";
      hintId = "Kita harus menghemat air dan mengurangi plastik.";
      hintTh = "เราต้องประหยัดน้ำและลดการใช้พลาสติก";
      pronunciation = "wi mast seiv wo-ter end ri-dyus ples-tik.";
    } else if (isA2) {
      text = "We should protect nature by saving electricity and planting trees.";
      hintId = "Kita sebaiknya menjaga alam dengan menghemat listrik dan menanam pohon.";
      hintTh = "เราควรปกป้องธรรมชาติด้วยการประหยัดไฟและปลูกต้นไม้";
      pronunciation = "wi syud pro-tekt nei-tsyer bai sei-ving i-lek-tri-si-ti end plen-ting triz.";
    } else {
      text = "Protecting the environment requires simple everyday habits, like reducing plastic waste and saving electricity at home.";
      hintId = "Melindungi lingkungan memerlukan kebiasaan sederhana sehari-hari, seperti mengurangi sampah plastik dan menghemat listrik di rumah.";
      hintTh = "การปกป้องสิ่งแวดล้อมเริ่มต้นจากนิสัยง่ายๆ ในชีวิตประจำวัน เช่น การลดขยะพลาสติกและการประหยัดไฟที่บ้าน";
      pronunciation = "pro-TEK-ting di en-VAI-ren-ment ri-KWAIRZ SIM-pel EV-ri-dei HE-bits, laik ri-DYU-sing PLES-tik weist.";
    }
  }
  // 12. Education & Practical Learning
  else if (/\b(educat|school|curriculum|critical thinking|child(?:ren)?|teach|academic|learn)\b/i.test(q)) {
    if (isA1) {
      text = "Daily practice helps us learn English quickly.";
      hintId = "Latihan setiap hari membantu kita belajar bahasa Inggris dengan cepat.";
      hintTh = "การฝึกฝนทุกวันช่วยให้เราเรียนภาษาอังกฤษได้เร็ว";
      pronunciation = "dei-li prek-tis helps as lern ing-glisy kwik-li.";
    } else if (isA2) {
      text = "Real speaking practice is better than only reading books.";
      hintId = "Latihan bicara langsung lebih baik daripada sekadar membaca buku.";
      hintTh = "การฝึกพูดจริงดีกว่าแค่อ่านหนังสือ";
      pronunciation = "ri-el spi-king prek-tis iz bet-ter den oun-li ri-ding buks.";
    } else {
      text = "Learning practical skills through real practice is far more effective than just memorizing theory from textbooks.";
      hintId = "Mempelajari keterampilan praktis melalui latihan nyata jauh lebih efektif daripada sekadar menghafal teori dari buku pelajaran.";
      hintTh = "การเรียนรู้ทักษะเชิงปฏิบัติผ่านการลงมือทำจริงมีประสิทธิภาพมากกว่าการท่องจำทฤษฎีจากตำราเรียนเพียงอย่างเดียว";
      pronunciation = "LER-ning PREK-ti-kel skilz tru ri-el PREK-tis iz far mor if-FEK-tiv den dzast ME-mo-rai-zing ti-o-ri.";
    }
  }
  // 13. General Contextual Fallback (Clean, Direct, B1, Menjawab Penuh Topik Pembicaraan!)
  else {
    if (isA1) {
      text = "I understand. That is a good point.";
      hintId = "Saya paham. Itu poin yang bagus.";
      hintTh = "ฉันเข้าใจ นั่นเป็นประเด็นที่ดี";
      pronunciation = "ai an-der-stend. det iz e gud point.";
    } else if (isA2) {
      text = "I agree with you, and practice helps us improve.";
      hintId = "Saya setuju dengan Anda, dan latihan membantu kita berkembang.";
      hintTh = "ฉันเห็นด้วยกับคุณ และการฝึกฝนช่วยให้เราพัฒนาขึ้น";
      pronunciation = "ai e-gri wid yu, end prek-tis helps as im-pruv.";
    } else {
      if (variationSeed % 2 === 1) {
        text = "That is an important question. In my personal experience, taking consistent small steps every day always produces the most reliable result.";
        hintId = "Itu pertanyaan yang penting. Dalam pengalaman pribadi saya, mengambil langkah-langkah kecil yang konsisten setiap hari selalu membuahkan hasil yang paling dapat diandalkan.";
        hintTh = "นั่นเป็นคำถามที่สำคัญ จากประสบการณ์ส่วนตัวของฉัน การทำสิ่งเล็กๆ อย่างสม่ำเสมอทุกวันมักให้ผลลัพธ์ที่เชื่อถือได้มากที่สุด";
        pronunciation = "det iz en im-POR-tent KWES-tyen. in mai PER-sen-el ik-SPI-ri-ens, tei-king ken-SIS-tent smol steps ev-ri dei ol-weiz pro-DYU-sez de best ri-ZALT.";
      } else {
        text = "From what I have observed, keeping our daily communication simple and open is the most practical way to resolve misunderstandings.";
        hintId = "Dari apa yang saya amati, menjaga komunikasi harian kita tetap sederhana dan terbuka adalah cara paling praktis untuk menyelesaikan kesalahpahaman.";
        hintTh = "จากสิ่งที่ฉันได้สังเกต การสื่อสารในชีวิตประจำวันอย่างตรงไปตรงมาและเปิดกว้างเป็นวิธีที่ได้ผลที่สุดในการแก้ไขความเข้าใจผิด";
        pronunciation = "from wat ai hev ob-ZERVD, KI-ping aur dei-li kom-yu-ni-KEI-syen SIM-pel end OU-pen iz de most PREK-ti-kel wei tu ri-ZOLV mis-an-der-STEN-dingz.";
      }
    }
  }

  const badgeLevel = isHigherLevel
    ? 'Band 9.0 · Advanced'
    : isB2
    ? 'Level B2 · PTE 58'
    : isA1
    ? wbPick('Level A1 · Beginner', 'Level A1 · Pemula Dasar', undefined, locale)
    : isA2
    ? wbPick('Level A2 · Everyday Conversation', 'Level A2 · Percakapan Simpel', undefined, locale)
    : 'Level B1 · Target PTE 42';

  const card: BeginnerReplyCard = {
    id: `cambridge_model_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
    tier: 'cambridge_model',
    badgeId: wbFmt('Best Answer ({level})', 'Jawaban Terbaik ({level})', 'คำตอบแนะนำ ({level})', { level: badgeLevel }, locale),
    badgeTh: `คำตอบแนะนำ (${badgeLevel})`,
    tierLabelId: `${badgeLevel} Model Answer`,
    tierLabelTh: `${badgeLevel} Model Answer`,
    text,
    pronunciation,
    hintId,
    hintTh,
    hintEn: '',
    meaningId: hintId,
    meaningTh: hintTh,
    isRealtimeAi: false,
    isOfflineFallback: true,
    wordBreakdown: [],
  };

  return [card];
}

/**
 * Fallback kontekstual lokal presisi: dipilih dari speech act kalimat AI penutup
 * + topik/pilihan yang diekstrak secara spesifik.
 * Menjamin kartu 1 · Singkat selalu menjawab pertanyaan/ajakan secara 100% nyambung.
 */
export function buildContextualFallbackCards(params: {
  aiText: string;
  targetLang: TargetLang;
  locale: LearnerLocale;
  lastUserText?: string;
  variationSeed?: number;
  excludeTexts?: string[];
  isCambridge?: boolean;
  personaId?: string;
  cefrLevel?: string;
  activePopupTargetText?: string;
  activePopupMode?: string;
}): BeginnerReplyCard[] {
  const rawAi = String(params.aiText || '');
  const th = params.locale === 'th';
  const isIdLoc = params.locale === 'id';
  const variationSeed = Number(params.variationSeed || 0);
  const popupTarget = String(params.activePopupTargetText || '').trim();
  const popupMode = String(params.activePopupMode || '').trim();

  if (params.personaId === 'ssw_sensei') {
    return buildSswContextualReplyCards(rawAi, params.lastUserText || '', variationSeed);
  }

  // Contextual Read Aloud grounding: whenever a Read Aloud sentence is visible on screen,
  // align Copilot directly with the exact on-screen target passage and its hardest word!
  if (popupMode === 'pte_read_aloud' && popupTarget.length >= 6) {
    const cleanTarget = popupTarget.replace(/\s+/g, ' ').trim();
    const targetPron = resolveUnifiedPronunciation(cleanTarget, params.targetLang) || cleanTarget;
    const hardWord =
      cleanTarget
        .replace(/[^a-zA-Z0-9\u3040-\u30FF\u4E00-\u9FFF\s-]/g, ' ')
        .split(/\s+/)
        .filter((w) => w.length >= 5)
        .sort((a, b) => b.length - a.length)[0] || '';
    if (params.targetLang === 'ja') {
      return [
        {
          id: 'ctx_ra_ja_1',
          tier: 'easy',
          badgeId: isIdLoc ? 'Teks di Layar' : 'On-Screen Text',
          badgeTh: 'ข้อความบนหน้าจอ',
          tierLabelId: isIdLoc ? '1 · Baca Nyaring' : '1 · Read Aloud',
          tierLabelTh: '1 · อ่านออกเสียง',
          text: cleanTarget,
          pronunciation: targetPron,
          hintId: 'Bacakan kalimat target di layar ini dengan jelas.',
          hintTh: 'อ่านประโยคเป้าหมายบนหน้าจอให้ชัดเจน',
          hintEn: 'Read the on-screen target sentence clearly.',
          meaningId: 'Bacakan kalimat target di layar ini dengan jelas.',
          meaningTh: 'อ่านประโยคเป้าหมายบนหน้าจอให้ชัดเจน',
          isRealtimeAi: false,
          isOfflineFallback: true,
        },
        {
          id: 'ctx_ra_ja_2',
          tier: 'mission',
          badgeId: isIdLoc ? 'Tanya Pelafalan' : 'Ask Pronunciation',
          badgeTh: 'ถามการออกเสียง',
          tierLabelId: isIdLoc ? '2 · Tanya Cara Baca' : '2 · Pronunciation Check',
          tierLabelTh: '2 · ถามวิธีอ่าน',
          text: hardWord
            ? `「${hardWord}」の発音をもう一度ゆっくり教えてもらえますか？`
            : 'この文の区切り方と発音をゆっくり教えてもらえますか？',
          pronunciation: hardWord
            ? toPhoneticRomaji(`${hardWord} no hatsuon o mou ichido yukkuri oshiete moraemasu ka?`)
            : toPhoneticRomaji('Kono bun no kugirikata to hatsuon o yukkuri oshiete moraemasu ka?'),
          hintId: hardWord
            ? `Bisa ajari ulang pelafalan kata "${toPhoneticRomaji(hardWord)}" pelan-pelan?`
            : 'Bisa ajari ulang pemenggalan jeda dan pelafalan kalimat ini?',
          hintTh: 'ช่วยสอนวิธีออกเสียงคำนี้ช้าๆ อีกครั้งได้ไหม?',
          hintEn: hardWord
            ? `Could you teach me how to pronounce "${toPhoneticRomaji(hardWord)}" slowly again?`
            : 'Could you walk through the phrasing breaks and pronunciation slowly?',
          meaningId: hardWord
            ? `Bisa ajari ulang pelafalan kata "${toPhoneticRomaji(hardWord)}" pelan-pelan?`
            : 'Bisa ajari ulang pemenggalan jeda dan pelafalan kalimat ini?',
          meaningTh: 'ช่วยสอนวิธีออกเสียงคำนี้ช้าๆ อีกครั้งได้ไหม?',
          isRealtimeAi: false,
          isOfflineFallback: true,
        },
        {
          id: 'ctx_ra_ja_3',
          tier: 'rescue',
          badgeId: isIdLoc ? 'Minta Koreksi / Soal Baru' : 'Check / Next Line',
          badgeTh: 'ขอคำแนะนำ / ประโยคถัดไป',
          tierLabelId: isIdLoc ? '3 · + Tanya Balik' : '3 · + Follow-up',
          tierLabelTh: '3 · + ถามกลับ',
          text: '今の読み方で大丈夫でしたか？次の文も練習したいです。',
          pronunciation: 'Ima no yomikata de daijoubu deshita ka? Tsugi no bun mo renshuu shitai desu.',
          hintId: 'Apakah bacaanku tadi sudah tepat? Aku mau latihan kalimat berikutnya juga.',
          hintTh: 'เมื่อกี้อ่านถูกต้องไหม? อยากฝึกประโยคถัดไปด้วย',
          hintEn: 'Was my reading okay just now? I would like to practice the next sentence too.',
          meaningId: 'Apakah bacaanku tadi sudah tepat? Aku mau latihan kalimat berikutnya juga.',
          meaningTh: 'เมื่อกี้อ่านถูกต้องไหม? อยากฝึกประโยคถัดไปด้วย',
          isRealtimeAi: false,
          isOfflineFallback: true,
        },
      ];
    }
    if (params.targetLang === 'zh') {
      return [
        {
          id: 'ctx_ra_zh_1',
          tier: 'easy',
          badgeId: isIdLoc ? 'Teks di Layar' : 'On-Screen Text',
          badgeTh: 'ข้อความบนหน้าจอ',
          tierLabelId: isIdLoc ? '1 · Baca Nyaring' : '1 · Read Aloud',
          tierLabelTh: '1 · อ่านออกเสียง',
          text: cleanTarget,
          pronunciation: targetPron,
          hintId: 'Bacakan kalimat target di layar ini dengan nada jelas.',
          hintTh: 'อ่านประโยคเป้าหมายบนหน้าจอให้ชัดเจน',
          hintEn: 'Read the on-screen target sentence clearly with steady tones.',
          meaningId: 'Bacakan kalimat target di layar ini dengan nada jelas.',
          meaningTh: 'อ่านประโยคเป้าหมายบนหน้าจอให้ชัดเจน',
          isRealtimeAi: false,
          isOfflineFallback: true,
        },
        {
          id: 'ctx_ra_zh_2',
          tier: 'mission',
          badgeId: isIdLoc ? 'Tanya Pelafalan' : 'Ask Pronunciation',
          badgeTh: 'ถามการออกเสียง',
          tierLabelId: isIdLoc ? '2 · Tanya Nada' : '2 · Ask Tones',
          tierLabelTh: '2 · ถามวรรณยุกต์',
          text: hardWord
            ? `请问“${hardWord}”这个词的声调怎么读才最标准？`
            : '请问这句话哪里应该停顿一下再读？',
          pronunciation: hardWord
            ? toPhoneticPinyin(`Qingwen ${hardWord} zhege ci de shengdiao zenme du cai zui biaozhun?`)
            : toPhoneticPinyin('Qingwen zhe ju hua nali yinggai tingdun yixia zai du?'),
          hintId: hardWord
            ? `Bagaimana nada standar untuk membaca "${toPhoneticPinyin(hardWord)}"?`
            : 'Di bagian mana kalimat ini sebaiknya diberi jeda?',
          hintTh: 'ช่วยบอกเสียงวรรณยุกต์ที่ถูกต้องของคำนี้หน่อยได้ไหม?',
          hintEn: hardWord
            ? `How should the tones for "${toPhoneticPinyin(hardWord)}" be pronounced accurately?`
            : 'Where is the natural pause in this sentence?',
          meaningId: hardWord
            ? `Bagaimana nada standar untuk membaca "${toPhoneticPinyin(hardWord)}"?`
            : 'Di bagian mana kalimat ini sebaiknya diberi jeda?',
          meaningTh: 'ช่วยบอกเสียงวรรณยุกต์ที่ถูกต้องของคำนี้หน่อยได้ไหม?',
          isRealtimeAi: false,
          isOfflineFallback: true,
        },
        {
          id: 'ctx_ra_zh_3',
          tier: 'rescue',
          badgeId: isIdLoc ? 'Minta Koreksi / Soal Baru' : 'Check / Next Line',
          badgeTh: 'ขอคำแนะนำ / ประโยคถัดไป',
          tierLabelId: isIdLoc ? '3 · + Tanya Balik' : '3 · + Follow-up',
          tierLabelTh: '3 · + ถามกลับ',
          text: '我刚才读得准确吗？我们可以试下一句吗？',
          pronunciation: 'Wo gangcai du de zhunque ma? Women keyi shi xia yi ju ma?',
          hintId: 'Apakah bacaanku barusan akurat? Bisa kita coba kalimat berikutnya?',
          hintTh: 'เมื่อกี้ฉันอ่านแม่นยำไหม? ลองประโยคถัดไปได้ไหม?',
          hintEn: 'Was my reading accurate just now? Can we try the next sentence?',
          meaningId: 'Apakah bacaanku barusan akurat? Bisa kita coba kalimat berikutnya?',
          meaningTh: 'เมื่อกี้ฉันอ่านแม่นยำไหม? ลองประโยคถัดไปได้ไหม?',
          isRealtimeAi: false,
          isOfflineFallback: true,
        },
      ];
    }
    return [
      {
        id: 'ctx_ra_en_1',
        tier: 'easy',
        badgeId: isIdLoc ? 'Baca Teks di Layar' : 'Read On-Screen Text',
        badgeTh: 'อ่านข้อความบนจอ',
        tierLabelId: isIdLoc ? '1 · Teks Target' : '1 · Target Text',
        tierLabelTh: '1 · เป้าหมายบนหน้าจอ',
        text: cleanTarget,
        pronunciation: targetPron,
        hintId: 'Bacakan kalimat ini sesuai teks di layar dengan artikulasi jelas.',
        hintTh: 'อ่านประโยคนี้ตามข้อความบนหน้าจอให้ชัดเจน',
        hintEn: 'Read this sentence clearly following the on-screen text.',
        meaningId: 'Bacakan kalimat ini sesuai teks di layar dengan artikulasi jelas.',
        meaningTh: 'อ่านประโยคนี้ตามข้อความบนหน้าจอให้ชัดเจน',
        isRealtimeAi: false,
        isOfflineFallback: true,
      },
      {
        id: 'ctx_ra_en_2',
        tier: 'mission',
        badgeId: isIdLoc ? 'Tanya Pelafalan' : 'Ask Pronunciation',
        badgeTh: 'ถามการออกเสียง',
        tierLabelId: isIdLoc ? '2 · Cek Artikulasi' : '2 · Articulation Check',
        tierLabelTh: '2 · เช็กการออกเสียง',
        text: hardWord
          ? `How should I pronounce the word "${hardWord}" clearly in this passage?`
          : 'Which words in this sentence should I stress when reading aloud?',
        pronunciation: hardWord
          ? approximateEnglishPhoneticId(`How should I pronounce the word ${hardWord} clearly in this passage?`)
          : approximateEnglishPhoneticId('Which words in this sentence should I stress when reading aloud?'),
        hintId: hardWord
          ? `Bagaimana cara melafalkan kata "${hardWord}" dengan jelas di bacaan ini?`
          : 'Kata mana saja di kalimat ini yang perlu penekanan saat dibaca nyaring?',
        hintTh: hardWord
          ? `ฉันควรออกเสียงคำว่า "${hardWord}" อย่างไรให้ชัดเจน?`
          : 'คำไหนในประโยคนี้ที่ควรเน้นเสียงเวลาอ่านออกเสียง?',
        hintEn: hardWord
          ? `How do I pronounce "${hardWord}" clearly here?`
          : 'Which words should carry stress when reading aloud?',
        meaningId: hardWord
          ? `Bagaimana cara melafalkan kata "${hardWord}" dengan jelas di bacaan ini?`
          : 'Kata mana saja di kalimat ini yang perlu penekanan saat dibaca nyaring?',
        meaningTh: hardWord
          ? `ฉันควรออกเสียงคำว่า "${hardWord}" อย่างไรให้ชัดเจน?`
          : 'คำไหนในประโยคนี้ที่ควรเน้นเสียงเวลาอ่านออกเสียง?',
        isRealtimeAi: false,
        isOfflineFallback: true,
      },
      {
        id: 'ctx_ra_en_3',
        tier: 'rescue',
        badgeId: isIdLoc ? 'Minta Koreksi / Lanjut' : 'Check / Next Line',
        badgeTh: 'ขอคำแนะนำ / ต่อเลย',
        tierLabelId: isIdLoc ? '3 · + Tanya Balik' : '3 · + Follow-up',
        tierLabelTh: '3 · + ถามกลับ',
        text: 'Did I mispronounce or skip any words? Can we move to the next sentence?',
        pronunciation: approximateEnglishPhoneticId('Did I mispronounce or skip any words? Can we move to the next sentence?'),
        hintId: 'Apakah ada kata yang salah ucap atau terlewat? Bisa lanjut kalimat berikutnya?',
        hintTh: 'ฉันออกเสียงผิดหรือข้ามคำไหนไปไหม? ไปประโยคถัดไปได้เลยไหม?',
        hintEn: 'Ask if any word was mispronounced or skipped and move on.',
        meaningId: 'Apakah ada kata yang salah ucap atau terlewat? Bisa lanjut kalimat berikutnya?',
        meaningTh: 'ฉันออกเสียงผิดหรือข้ามคำไหนไปไหม? ไปประโยคถัดไปได้เลยไหม?',
        isRealtimeAi: false,
        isOfflineFallback: true,
      },
    ];
  }

  // If Cambridge Senior Examiner or PTE Academic mode, ALWAYS return EXACTLY ONE single best model answer!
  const isCambridge =
    Boolean(params.isCambridge) ||
    params.personaId === 'cambridge_examiner' ||
    params.personaId === 'dr_julian' ||
    (params.targetLang === 'en' && /\b(cambridge|ielts|pte|band\s*9|examiner|academic)\b/i.test(rawAi));
  if (isCambridge) {
    return buildCambridgeModelAnswerFallback(rawAi, params.locale, variationSeed, params.cefrLevel || 'B1');
  }

  // Special handler for proactive struggle diagnosis questions ("what part been tripping you up", "モヤモヤ", "头疼")
  if (
    /\b(tripping you up|struggl|confus|hardest part|messing you up|bothering you)\b/i.test(rawAi) ||
    /(?:モヤモヤ|苦手|難しい|つまず|ややこしい|引っかか)/u.test(rawAi) ||
    /(?:头疼|难懂|卡壳|搞混|最难)/u.test(rawAi)
  ) {
    if (params.targetLang === 'ja') {
      if (variationSeed % 2 === 1) {
        return [
          {
            id: 'ctx_struggle_ja_v2_1',
            tier: 'easy',
            badgeId: isIdLoc ? 'Singkat & Mudah' : 'Short & Easy',
            badgeTh: 'สั้นและง่าย',
            tierLabelId: isIdLoc ? '1 · Singkat' : '1 · Short',
            tierLabelTh: '1 · สั้นและง่าย',
            text: '動詞の活用と敬語の使い分けが一番難しいです。',
            pronunciation: 'Doushi no katsuyou to keigo no tsukaiwake ga ichiban muzukashii desu.',
            hintId: 'Konjugasi kata kerja dan penggunaan keigo yang paling sulit bagiku.',
            hintTh: 'การผันคำกริยาและการใช้คำสุภาพเป็นสิ่งที่ยากที่สุดสำหรับฉัน',
            hintEn: 'Verb conjugations and keigo polite forms are hardest for me.',
            meaningId: 'Konjugasi kata kerja dan penggunaan keigo yang paling sulit bagiku.',
            meaningTh: 'การผันคำกริยาและการใช้คำสุภาพเป็นสิ่งที่ยากที่สุดสำหรับฉัน',
            isRealtimeAi: false,
            isOfflineFallback: true,
          },
          {
            id: 'ctx_struggle_ja_v2_2',
            tier: 'mission',
            badgeId: isIdLoc ? 'Alami & Kontekstual' : 'Natural & Contextual',
            badgeTh: 'เป็นธรรมชาติ',
            tierLabelId: isIdLoc ? '2 · Alami' : '2 · Natural',
            tierLabelTh: '2 · เป็นธรรมชาติ',
            text: '頭では分かっていても、早口で話されると聞き取れなくなります。',
            pronunciation: 'Atama de wa wakatte itemo, hayakuchi de hanasareru to kikitorenaku narimasu.',
            hintId: 'Di kepala paham, tapi kalau diajak bicara cepat aku jadi tidak bisa menangkap artinya.',
            hintTh: 'ในหัวเข้าใจนะ แต่พอพูดเร็วๆ ฉันฟังไม่ทันเลย',
            hintEn: 'I understand it mentally, but once people speak fast I lose track.',
            meaningId: 'Di kepala paham, tapi kalau diajak bicara cepat aku jadi tidak bisa menangkap artinya.',
            meaningTh: 'ในหัวเข้าใจนะ แต่พอพูดเร็วๆ ฉันฟังไม่ทันเลย',
            isRealtimeAi: false,
            isOfflineFallback: true,
          },
          {
            id: 'ctx_struggle_ja_v2_3',
            tier: 'rescue',
            badgeId: isIdLoc ? 'Jawab + Tanya Balik' : 'Reply + Follow-up',
            badgeTh: 'ตอบและถามกลับ',
            tierLabelId: isIdLoc ? '3 · + Tanya Balik' : '3 · + Follow-up',
            tierLabelTh: '3 · + ถามกลับ',
            text: '言いたい単語がすぐに出てきません。ゆっくり話してもらえますか？',
            pronunciation: 'Iitai tango ga sugu ni dete kimasen. Yukkuri hanashite moraemasu ka?',
            hintId: 'Kata yang mau kuucapkan tidak langsung keluar. Bisakah bicara lebih pelan?',
            hintTh: 'คำที่อยากพูดยังนึกไม่ออกทันที ช่วยพูดช้าลงหน่อยได้ไหมครับ/ค่ะ?',
            hintEn: "The words I want don't come out quickly. Could you speak more slowly?",
            meaningId: 'Kata yang mau kuucapkan tidak langsung keluar. Bisakah bicara lebih pelan?',
            meaningTh: 'คำที่อยากพูดยังนึกไม่ออกทันที ช่วยพูดช้าลงหน่อยได้ไหมครับ/ค่ะ?',
            isRealtimeAi: false,
            isOfflineFallback: true,
          },
        ];
      }
      return [
        {
          id: 'ctx_struggle_ja_1',
          tier: 'easy',
          badgeId: isIdLoc ? 'Singkat & Mudah' : 'Short & Easy',
          badgeTh: 'สั้นและง่าย',
          tierLabelId: isIdLoc ? '1 · Singkat' : '1 · Short',
          tierLabelTh: '1 · สั้นและง่าย',
          text: '助詞の「は」と「が」の使い分けが一番モヤモヤしています。',
          pronunciation: 'Joshi no "wa" to "ga" no tsukaiwake ga ichiban moyamoya shite imasu.',
          hintId: 'Perbedaan partikel "wa" dan "ga" yang paling bikin aku bingung.',
          hintTh: 'การใช้คำช่วย "wa" กับ "ga" คือสิ่งที่ฉันสับสนที่สุด',
          hintEn: 'Telling the difference between particles "wa" and "ga" confuses me most.',
          meaningId: 'Perbedaan partikel "wa" dan "ga" yang paling bikin aku bingung.',
          meaningTh: 'การใช้คำช่วย "wa" กับ "ga" คือสิ่งที่ฉันสับสนที่สุด',
          isRealtimeAi: false,
          isOfflineFallback: true,
        },
        {
          id: 'ctx_struggle_ja_2',
          tier: 'mission',
          badgeId: isIdLoc ? 'Alami & Kontekstual' : 'Natural & Contextual',
          badgeTh: 'เป็นธรรมชาติ',
          tierLabelId: isIdLoc ? '2 · Alami' : '2 · Natural',
          tierLabelTh: '2 · เป็นธรรมชาติ',
          text: '正直、動詞のて形と過去形の活用をすぐ口に出すのがまだ難しいです。',
          pronunciation: 'Shoujiki, doushi no te-kei to kakokei no katsuyou o sugu kuchi ni dasu no ga mada muzukashii desu.',
          hintId: 'Jujur, konjugasi kata kerja bentuk Te dan bentuk lampau masih sulit langsung kuucapkan.',
          hintTh: 'พูดตามตรง การผันกริยารูป Te และรูปอดีตให้พูดออกมาได้ทันทียังยากอยู่',
          hintEn: 'Honestly, saying Te-form and past verb conjugations on the spot is still hard.',
          meaningId: 'Jujur, konjugasi kata kerja bentuk Te dan bentuk lampau masih sulit langsung kuucapkan.',
          meaningTh: 'พูดตามตรง การผันกริยารูป Te และรูปอดีตให้พูดออกมาได้ทันทียังยากอยู่',
          isRealtimeAi: false,
          isOfflineFallback: true,
        },
        {
          id: 'ctx_struggle_ja_3',
          tier: 'rescue',
          badgeId: isIdLoc ? 'Jawab + Tanya Balik' : 'Reply + Follow-up',
          badgeTh: 'ตอบและถามกลับ',
          tierLabelId: isIdLoc ? '3 · + Tanya Balik' : '3 · + Follow-up',
          tierLabelTh: '3 · + ถามกลับ',
          text: '「に」と「で」の助詞でよく迷います。今すぐ一緒に練習できますか？',
          pronunciation: '"Ni" to "de" no joshi de yoku mayoimasu. Ima sugu issho ni renshuu dekimasu ka?',
          hintId: 'Aku sering bingung antara partikel "ni" dan "de". Bisa kita latih sekarang juga?',
          hintTh: 'ฉันมักจะสับสนระหว่างคำช่วย "ni" กับ "de" เราฝึกด้วยกันตอนนี้เลยได้ไหม?',
          hintEn: 'I often mix up particles "ni" and "de". Can we drill that right now?',
          meaningId: 'Aku sering bingung antara partikel "ni" dan "de". Bisa kita latih sekarang juga?',
          meaningTh: 'ฉันมักจะสับสนระหว่างคำช่วย "ni" กับ "de" เราฝึกด้วยกันตอนนี้เลยได้ไหม?',
          isRealtimeAi: false,
          isOfflineFallback: true,
        },
      ];
    }
    if (params.targetLang === 'zh') {
      if (variationSeed % 2 === 1) {
        return [
          {
            id: 'ctx_struggle_zh_v2_1',
            tier: 'easy',
            badgeId: isIdLoc ? 'Singkat & Mudah' : 'Short & Easy',
            badgeTh: 'สั้นและง่าย',
            tierLabelId: isIdLoc ? '1 · Singkat' : '1 · Short',
            tierLabelTh: '1 · สั้นและง่าย',
            text: '生词太多了，我经常记不住。',
            pronunciation: 'Shēngcí tài duō le, wǒ jīngcháng jì bù zhù.',
            hintId: 'Kosakata baru terlalu banyak, aku sering tidak ingat.',
            hintTh: 'คำศัพท์ใหม่เยอะมาก ฉันมักจำไม่ค่อยได้',
            hintEn: 'There are too many new words and I keep forgetting them.',
            meaningId: 'Kosakata baru terlalu banyak, aku sering tidak ingat.',
            meaningTh: 'คำศัพท์ใหม่เยอะมาก ฉันมักจำไม่ค่อยได้',
            isRealtimeAi: false,
            isOfflineFallback: true,
          },
          {
            id: 'ctx_struggle_zh_v2_2',
            tier: 'mission',
            badgeId: isIdLoc ? 'Alami & Kontekstual' : 'Natural & Contextual',
            badgeTh: 'เป็นธรรมชาติ',
            tierLabelId: isIdLoc ? '2 · Alami' : '2 · Natural',
            tierLabelTh: '2 · เป็นธรรมชาติ',
            text: '听中国人说话语速太快，我有点反应不过来。',
            pronunciation: 'Tīng Zhōngguórén shuōhuà yǔsù tài kuài, wǒ yǒudiǎn fǎnyìng bù guòlái.',
            hintId: 'Mendengar orang Tiongkok bicara terlalu cepat, refleksku agak lambat.',
            hintTh: 'ฟังคนจีนพูดเร็วมาก ฉันตามไม่ค่อยทันเลย',
            hintEn: 'Native speakers talk very fast, so my reaction time lags behind.',
            meaningId: 'Mendengar orang Tiongkok bicara terlalu cepat, refleksku agak lambat.',
            meaningTh: 'ฟังคนจีนพูดเร็วมาก ฉันตามไม่ค่อยทันเลย',
            isRealtimeAi: false,
            isOfflineFallback: true,
          },
          {
            id: 'ctx_struggle_zh_v2_3',
            tier: 'rescue',
            badgeId: isIdLoc ? 'Jawab + Tanya Balik' : 'Reply + Follow-up',
            badgeTh: 'ตอบและถามกลับ',
            tierLabelId: isIdLoc ? '3 · + Tanya Balik' : '3 · + Follow-up',
            tierLabelTh: '3 · + ถามกลับ',
            text: '我能听懂一点，但是不知道怎么回答。你能教我吗？',
            pronunciation: 'Wǒ néng tīng dǒng yīdiǎn, dànshì bù zhīdào zěnme huídá. Nǐ néng jiāo wǒ ma?',
            hintId: 'Aku paham sedikit tapi bingung bagaimana menjawabnya. Bisakah kamu ajari aku?',
            hintTh: 'ฉันฟังเข้าใจนิดหน่อยแต่ไม่รู้จะตอบยังไง ช่วยสอนฉันหน่อยได้ไหม?',
            hintEn: 'I understand a little, but I am not sure how to reply. Can you teach me?',
            meaningId: 'Aku paham sedikit tapi bingung bagaimana menjawabnya. Bisakah kamu ajari aku?',
            meaningTh: 'ฉันฟังเข้าใจนิดหน่อยแต่ไม่รู้จะตอบยังไง ช่วยสอนฉันหน่อยได้ไหม?',
            isRealtimeAi: false,
            isOfflineFallback: true,
          },
        ];
      }
      return [
        {
          id: 'ctx_struggle_zh_1',
          tier: 'easy',
          badgeId: isIdLoc ? 'Singkat & Mudah' : 'Short & Easy',
          badgeTh: 'สั้นและง่าย',
          tierLabelId: isIdLoc ? '1 · Singkat' : '1 · Short',
          tierLabelTh: '1 · สั้นและง่าย',
          text: '我最头疼的是四个声调和“了”的用法。',
          pronunciation: 'Wǒ zuì tóuténg de shì sì gè shēngdiào hé "le" de yòngfǎ.',
          hintId: 'Yang paling bikin aku pusing itu empat nada dan cara pakai partikel "le".',
          hintTh: 'สิ่งที่ฉันปวดหัวที่สุดคือวรรณยุกต์ทั้งสี่เสียงและการใช้ "le"',
          hintEn: 'My biggest headache is the four tones and how to use "le".',
          meaningId: 'Yang paling bikin aku pusing itu empat nada dan cara pakai partikel "le".',
          meaningTh: 'สิ่งที่ฉันปวดหัวที่สุดคือวรรณยุกต์ทั้งสี่เสียงและการใช้ "le"',
          isRealtimeAi: false,
          isOfflineFallback: true,
        },
        {
          id: 'ctx_struggle_zh_2',
          tier: 'mission',
          badgeId: isIdLoc ? 'Alami & Kontekstual' : 'Natural & Contextual',
          badgeTh: 'เป็นธรรมชาติ',
          tierLabelId: isIdLoc ? '2 · Alami' : '2 · Natural',
          tierLabelTh: '2 · เป็นธรรมชาติ',
          text: '说实话，我经常把时间词放错位置，还容易用错量词。',
          pronunciation: 'Shuō shíhuà, wǒ jīngcháng bǎ shíjiāncí fàng cuò wèizhì, hái róngyì yòng cuò liàngcí.',
          hintId: 'Jujur, aku sering salah taruh posisi keterangan waktu dan salah pakai kata bantu bilangan.',
          hintTh: 'พูดตามตรง ฉันมักวางคำบอกเวลาผิดตำแหน่งและใช้ลักษณนามผิดบ่อยๆ',
          hintEn: 'Honestly, I often misplace time words and mix up measure words.',
          meaningId: 'Jujur, aku sering salah taruh posisi keterangan waktu dan salah pakai kata bantu bilangan.',
          meaningTh: 'พูดตามตรง ฉันมักวางคำบอกเวลาผิดตำแหน่งและใช้ลักษณนามผิดบ่อยๆ',
          isRealtimeAi: false,
          isOfflineFallback: true,
        },
        {
          id: 'ctx_struggle_zh_3',
          tier: 'rescue',
          badgeId: isIdLoc ? 'Jawab + Tanya Balik' : 'Reply + Follow-up',
          badgeTh: 'ตอบและถามกลับ',
          tierLabelId: isIdLoc ? '3 · + Tanya Balik' : '3 · + Follow-up',
          tierLabelTh: '3 · + ถามกลับ',
          text: '“不”和“没”的区别老是搞混，你能带我练一下吗？',
          pronunciation: '"Bù" hé "méi" de qūbié lǎoshì gǎohùn, nǐ néng dài wǒ liàn yīxià ma?',
          hintId: 'Bedanya "bù" dan "méi" sering ketukar terus, bisa bantu latih aku sebentar?',
          hintTh: 'ฉันสับสนความแตกต่างระหว่าง "bù" กับ "méi" ตลอดเลย ช่วยพาฉันฝึกหน่อยได้ไหม?',
          hintEn: 'I keep mixing up "bù" and "méi", could you drill that with me briefly?',
          meaningId: 'Bedanya "bù" dan "méi" sering ketukar terus, bisa bantu latih aku sebentar?',
          meaningTh: 'ฉันสับสนความแตกต่างระหว่าง "bù" กับ "méi" ตลอดเลย ช่วยพาฉันฝึกหน่อยได้ไหม?',
          isRealtimeAi: false,
          isOfflineFallback: true,
        },
      ];
    }
    if (variationSeed % 2 === 1) {
      return [
        {
          id: 'ctx_struggle_en_v2_1',
          tier: 'easy',
          badgeId: isIdLoc ? 'Singkat & Mudah' : 'Short & Easy',
          badgeTh: 'สั้นและง่าย',
          tierLabelId: isIdLoc ? '1 · Singkat' : '1 · Short',
          tierLabelTh: '1 · สั้นและง่าย',
          text: 'Vocabulary and word order are my biggest obstacles.',
          pronunciation: 'vokebyuleri end werd order ar mai bigest obstakels',
          hintId: th
            ? 'คำศัพท์และลำดับคำเป็นอุปสรรคที่ใหญ่ที่สุดของฉัน'
            : 'Kosakata dan urutan kata adalah rintangan terbesarku.',
          hintTh: 'คำศัพท์และลำดับคำเป็นอุปสรรคที่ใหญ่ที่สุดของฉัน',
          hintEn: '',
          meaningId: th
            ? 'คำศัพท์และลำดับคำเป็นอุปสรรคที่ใหญ่ที่สุดของฉัน'
            : 'Kosakata dan urutan kata adalah rintangan terbesarku.',
          meaningTh: 'คำศัพท์และลำดับคำเป็นอุปสรรคที่ใหญ่ที่สุดของฉัน',
          isRealtimeAi: false,
          isOfflineFallback: true,
        },
        {
          id: 'ctx_struggle_en_v2_2',
          tier: 'mission',
          badgeId: isIdLoc ? 'Alami & Kontekstual' : 'Natural & Contextual',
          badgeTh: 'เป็นธรรมชาติ',
          tierLabelId: isIdLoc ? '2 · Alami' : '2 · Natural',
          tierLabelTh: '2 · เป็นธรรมชาติ',
          text: 'I hesitate a lot when forming questions under pressure.',
          pronunciation: 'ai heziteit e lot wen forming kwescens ander presyer',
          hintId: th
            ? 'ฉันลังเลบ่อยมากเวลาสร้างประโยคคำถามตอนกดดัน'
            : 'Aku sering ragu-ragu saat menyusun pertanyaan di bawah tekanan.',
          hintTh: 'ฉันลังเลบ่อยมากเวลาสร้างประโยคคำถามตอนกดดัน',
          hintEn: '',
          meaningId: th
            ? 'ฉันลังเลบ่อยมากเวลาสร้างประโยคคำถามตอนกดดัน'
            : 'Aku sering ragu-ragu saat menyusun pertanyaan di bawah tekanan.',
          meaningTh: 'ฉันลังเลบ่อยมากเวลาสร้างประโยคคำถามตอนกดดัน',
          isRealtimeAi: false,
          isOfflineFallback: true,
        },
        {
          id: 'ctx_struggle_en_v2_3',
          tier: 'rescue',
          badgeId: isIdLoc ? 'Jawab + Tanya Balik' : 'Reply + Follow-up',
          badgeTh: 'ตอบและถามกลับ',
          tierLabelId: isIdLoc ? '3 · + Tanya Balik' : '3 · + Follow-up',
          tierLabelTh: '3 · + ถามกลับ',
          text: "I know the words in my head, but can't speak fast enough. Can you help me?",
          pronunciation: 'ai nou de werds in mai hed, bat kent spik fast inaf. ken yu help mi?',
          hintId: th
            ? 'ฉันรู้คำศัพท์ในหัวแต่ยังพูดไม่เร็วพอ คุณช่วยฝึกให้ฉันหน่อยได้ไหม?'
            : 'Aku tahu kata-katanya di kepala tapi belum bisa bicara cepat. Bisa bantu latih aku?',
          hintTh: 'ฉันรู้คำศัพท์ในหัวแต่ยังพูดไม่เร็วพอ คุณช่วยฝึกให้ฉันหน่อยได้ไหม?',
          hintEn: '',
          meaningId: th
            ? 'ฉันรู้คำศัพท์ในหัวแต่ยังพูดไม่เร็วพอ คุณช่วยฝึกให้ฉันหน่อยได้ไหม?'
            : 'Aku tahu kata-katanya di kepala tapi belum bisa bicara cepat. Bisa bantu latih aku?',
          meaningTh: 'ฉันรู้คำศัพท์ในหัวแต่ยังพูดไม่เร็วพอ คุณช่วยฝึกให้ฉันหน่อยได้ไหม?',
          isRealtimeAi: false,
          isOfflineFallback: true,
        },
      ];
    }
    return [
      {
        id: 'ctx_struggle_en_1',
        tier: 'easy',
        badgeId: isIdLoc ? 'Singkat & Mudah' : 'Short & Easy',
        badgeTh: 'สั้นและง่าย',
        tierLabelId: isIdLoc ? '1 · Singkat' : '1 · Short',
        tierLabelTh: '1 · สั้นและง่าย',
        text: 'Honestly, past tense and prepositions trip me up the most.',
        pronunciation: 'onestli, past tens end prepozisyens trip mi ap de moust',
        hintId: th
          ? 'พูดตามตรง รูปอดีตและคำบุพบททำให้ฉันสับสนที่สุด'
          : 'Jujur, past tense dan preposisi yang paling sering bikin aku kepleset.',
        hintTh: 'พูดตามตรง รูปอดีตและคำบุพบททำให้ฉันสับสนที่สุด',
        hintEn: '',
        meaningId: th
          ? 'พูดตามตรง รูปอดีตและคำบุพบททำให้ฉันสับสนที่สุด'
          : 'Jujur, past tense dan preposisi yang paling sering bikin aku kepleset.',
        meaningTh: 'พูดตามตรง รูปอดีตและคำบุพบททำให้ฉันสับสนที่สุด',
        isRealtimeAi: false,
        isOfflineFallback: true,
      },
      {
        id: 'ctx_struggle_en_2',
        tier: 'mission',
        badgeId: isIdLoc ? 'Alami & Kontekstual' : 'Natural & Contextual',
        badgeTh: 'เป็นธรรมชาติ',
        tierLabelId: isIdLoc ? '2 · Alami' : '2 · Natural',
        tierLabelTh: '2 · เป็นธรรมชาติ',
        text: 'For real, I always mix up when to use "am/is/are" versus action verbs.',
        pronunciation: 'for ril, ai olweiz miks ap wen tu yuz em iz ar verses eksyen verbs',
        hintId: th
          ? 'เอาจริงๆ ฉันมักสับสนว่าเมื่อไหร่ควรใช้ am/is/are กับกริยาแท้'
          : 'Serius, aku sering ketukar kapan harus pakai "am/is/are" lawan kata kerja langsung.',
        hintTh: 'เอาจริงๆ ฉันมักสับสนว่าเมื่อไหร่ควรใช้ am/is/are กับกริยาแท้',
        hintEn: '',
        meaningId: th
          ? 'เอาจริงๆ ฉันมักสับสนว่าเมื่อไหร่ควรใช้ am/is/are กับกริยาแท้'
          : 'Serius, aku sering ketukar kapan harus pakai "am/is/are" lawan kata kerja langsung.',
        meaningTh: 'เอาจริงๆ ฉันมักสับสนว่าเมื่อไหร่ควรใช้ am/is/are กับกริยาแท้',
        isRealtimeAi: false,
        isOfflineFallback: true,
      },
      {
        id: 'ctx_struggle_en_3',
        tier: 'rescue',
        badgeId: isIdLoc ? 'Jawab + Tanya Balik' : 'Reply + Follow-up',
        badgeTh: 'ตอบและถามกลับ',
        tierLabelId: isIdLoc ? '3 · + Tanya Balik' : '3 · + Follow-up',
        tierLabelTh: '3 · + ถามกลับ',
        text: 'Grammar tenses mess me up when I speak fast. Can we drill that right now?',
        pronunciation: 'gremer tenses mes mi ap wen ai spik fast. ken wi dril det rait nau?',
        hintId: th
          ? 'เทนส์ไวยากรณ์ทำให้ฉันรวนเวลาพูดเร็วๆ เราฝึกเรื่องนี้กันตอนนี้เลยได้ไหม?'
          : 'Tenses grammar bikin aku kacau pas ngomong cepat. Bisa kita latih itu sekarang?',
        hintTh: 'เทนส์ไวยากรณ์ทำให้ฉันรวนเวลาพูดเร็วๆ เราฝึกเรื่องนี้กันตอนนี้เลยได้ไหม?',
        hintEn: '',
        meaningId: th
          ? 'เทนส์ไวยากรณ์ทำให้ฉันรวนเวลาพูดเร็วๆ เราฝึกเรื่องนี้กันตอนนี้เลยได้ไหม?'
          : 'Tenses grammar bikin aku kacau pas ngomong cepat. Bisa kita latih itu sekarang?',
        meaningTh: 'เทนส์ไวยากรณ์ทำให้ฉันรวนเวลาพูดเร็วๆ เราฝึกเรื่องนี้กันตอนนี้เลยได้ไหม?',
        isRealtimeAi: false,
        isOfflineFallback: true,
      },
    ];
  }

  // Special handler when AI opens the interactive learning popup / explains a grammar rule or particle
  // Only hijack with generic whiteboard ack when the AI did NOT ask a specific WH / choice / echo question!
  const previewFocal = extractFocalClause(rawAi, params.targetLang);
  const previewAct = detectAiIntent(rawAi, params.targetLang);
  const hasSpecificQuestionIntent =
    Boolean(previewFocal.echoCorrectionTarget) ||
    (previewAct !== 'statement' &&
      previewAct !== 'coaching_advice' &&
      previewAct !== 'greeting');
  if (
    !hasSpecificQuestionIntent &&
    (/\b(popped up|on your screen|writing drill|latihan.*layar|papan tulis|partikel)\b/i.test(rawAi) ||
      /(?:画面に.*カード|練習.*画面|書いてみて)/u.test(rawAi) ||
      /(?:屏幕上|练习卡片|试着写|的用法)/u.test(rawAi))
  ) {
    if (params.targetLang === 'zh') {
      return [
        {
          id: 'ctx_wb_zh_1',
          tier: 'easy',
          badgeId: isIdLoc ? 'Singkat & Mudah' : 'Short & Easy',
          badgeTh: 'สั้นและง่าย',
          tierLabelId: isIdLoc ? '1 · Singkat' : '1 · Short',
          tierLabelTh: '1 · สั้นและง่าย',
          text: '好的，我现在就试着造一个句子！',
          pronunciation: 'Hǎo de, wǒ xiànzài jiù shìzhe zào yī gè jùzi!',
          hintId: 'Baik, aku coba buat satu kalimat sekarang juga!',
          hintTh: 'โอเค ฉันจะลองแต่งประโยคดูเดี๋ยวนี้เลย!',
          hintEn: 'Okay, I will try making a sentence right now!',
          meaningId: 'Baik, aku coba buat satu kalimat sekarang juga!',
          meaningTh: 'โอเค ฉันจะลองแต่งประโยคดูเดี๋ยวนี้เลย!',
          isRealtimeAi: false,
          isOfflineFallback: true,
        },
        {
          id: 'ctx_wb_zh_2',
          tier: 'mission',
          badgeId: isIdLoc ? 'Alami & Kontekstual' : 'Natural & Contextual',
          badgeTh: 'เป็นธรรมชาติ',
          tierLabelId: isIdLoc ? '2 · Alami' : '2 · Natural',
          tierLabelTh: '2 · เป็นธรรมชาติ',
          text: '我看懂屏幕上的规则了，比如：这是我的中文书。',
          pronunciation: 'Wǒ kàn dǒng píngmù shàng de guīzé le, bǐrú: zhè shì wǒ de Zhōngwén shū.',
          hintId: 'Aku sudah paham aturan di layar, misalnya: ini adalah buku bahasa Mandarinku.',
          hintTh: 'ฉันเข้าใจกฎบนหน้าจอแล้ว เช่น นี่คือหนังสือภาษาจีนของฉัน',
          hintEn: 'I see the rule on screen now, for example: this is my Chinese book.',
          meaningId: 'Aku sudah paham aturan di layar, misalnya: ini adalah buku bahasa Mandarinku.',
          meaningTh: 'ฉันเข้าใจกฎบนหน้าจอแล้ว เช่น นี่คือหนังสือภาษาจีนของฉัน',
          isRealtimeAi: false,
          isOfflineFallback: true,
        },
        {
          id: 'ctx_wb_zh_3',
          tier: 'rescue',
          badgeId: isIdLoc ? 'Jawab + Tanya Balik' : 'Reply + Follow-up',
          badgeTh: 'ตอบและถามกลับ',
          tierLabelId: isIdLoc ? '3 · + Tanya Balik' : '3 · + Follow-up',
          tierLabelTh: '3 · + ถามกลับ',
          text: '原来是这样用的！你觉得我刚才的发音标准吗？',
          pronunciation: 'Yuánlái shì zhèyàng yòng de! Nǐ juéde wǒ gāngcái de fāyīn biāozhǔn ma?',
          hintId: 'Ternyata begini cara pakainya! Menurutmu pelafalanku barusan sudah tepat?',
          hintTh: 'ใช้แบบนี้เองเหรอ! คุณคิดว่าการออกเสียงของฉันเมื่อกี้ชัดเจนไหม?',
          hintEn: 'So that is how it is used! How accurate was my pronunciation just now?',
          meaningId: 'Ternyata begini cara pakainya! Menurutmu pelafalanku barusan sudah tepat?',
          meaningTh: 'ใช้แบบนี้เองเหรอ! คุณคิดว่าการออกเสียงของฉันเมื่อกี้ชัดเจนไหม?',
          isRealtimeAi: false,
          isOfflineFallback: true,
        },
      ];
    }
    if (params.targetLang === 'ja') {
      return [
        {
          id: 'ctx_wb_ja_1',
          tier: 'easy',
          badgeId: isIdLoc ? 'Singkat & Mudah' : 'Short & Easy',
          badgeTh: 'สั้นและง่าย',
          tierLabelId: isIdLoc ? '1 · Singkat' : '1 · Short',
          tierLabelTh: '1 · สั้นและง่าย',
          text: 'わかりました、今すぐ文を作ってみます！',
          pronunciation: 'Wakarimashita, ima sugu bun o tsukutte mimasu!',
          hintId: 'Mengerti, aku coba buat kalimatnya sekarang juga!',
          hintTh: 'เข้าใจแล้ว ฉันจะลองแต่งประโยคดูเดี๋ยวนี้เลย!',
          hintEn: 'Got it, I will try making a sentence right now!',
          meaningId: 'Mengerti, aku coba buat kalimatnya sekarang juga!',
          meaningTh: 'เข้าใจแล้ว ฉันจะลองแต่งประโยคดูเดี๋ยวนี้เลย!',
          isRealtimeAi: false,
          isOfflineFallback: true,
        },
        {
          id: 'ctx_wb_ja_2',
          tier: 'mission',
          badgeId: isIdLoc ? 'Alami & Kontekstual' : 'Natural & Contextual',
          badgeTh: 'เป็นธรรมชาติ',
          tierLabelId: isIdLoc ? '2 · Alami' : '2 · Natural',
          tierLabelTh: '2 · เป็นธรรมชาติ',
          text: '画面の解説でスッキリ分かりました、練習してみますね。',
          pronunciation: 'Gamen no kaisetsu de sukkiri wakarimashita, renshuu shite mimasu ne.',
          hintId: 'Penjelasan di layar bikin langsung paham, aku coba latihannya ya.',
          hintTh: 'คำอธิบายบนหน้าจอทำให้เข้าใจชัดเจนเลย เดี๋ยวลองฝึกดูนะ',
          hintEn: 'The on-screen breakdown made it clear, I will practice it now.',
          meaningId: 'Penjelasan di layar bikin langsung paham, aku coba latihannya ya.',
          meaningTh: 'คำอธิบายบนหน้าจอทำให้เข้าใจชัดเจนเลย เดี๋ยวลองฝึกดูนะ',
          isRealtimeAi: false,
          isOfflineFallback: true,
        },
        {
          id: 'ctx_wb_ja_3',
          tier: 'rescue',
          badgeId: isIdLoc ? 'Jawab + Tanya Balik' : 'Reply + Follow-up',
          badgeTh: 'ตอบและถามกลับ',
          tierLabelId: isIdLoc ? '3 · + Tanya Balik' : '3 · + Follow-up',
          tierLabelTh: '3 · + ถามกลับ',
          text: 'なるほど、そういう使い分けなんですね！もう一つ例文を教えてくれますか？',
          pronunciation: 'Naruhodo, sou iu tsukaiwake nan desu ne! Mou hitotsu reibun o oshiete kuremasu ka?',
          hintId: 'Begitu toh perbedaannya! Bisa kasih satu contoh kalimat lagi?',
          hintTh: 'อ๋อ แยกใช้อย่างนี้นี่เอง! ช่วยยกตัวอย่างประโยคอีกสักอันได้ไหม?',
          hintEn: 'Ah, so that is the distinction! Could you share one more example sentence?',
          meaningId: 'Begitu toh perbedaannya! Bisa kasih satu contoh kalimat lagi?',
          meaningTh: 'อ๋อ แยกใช้อย่างนี้นี่เอง! ช่วยยกตัวอย่างประโยคอีกสักอันได้ไหม?',
          isRealtimeAi: false,
          isOfflineFallback: true,
        },
      ];
    }
    return [
      {
        id: 'ctx_wb_en_1',
        tier: 'easy',
        badgeId: isIdLoc ? 'Singkat & Mudah' : 'Short & Easy',
        badgeTh: 'สั้นและง่าย',
        tierLabelId: isIdLoc ? '1 · Singkat' : '1 · Short',
        tierLabelTh: '1 · สั้นและง่าย',
        text: 'Got it, let me try writing a sentence right now!',
        pronunciation: 'got it, let mi trai raiting e sentens rait nau!',
        hintId: 'Mengerti, coba aku tulis kalimatnya sekarang!',
        hintTh: 'เข้าใจแล้ว ขอฉันลองเขียนประโยคดูเดี๋ยวนี้เลย!',
        hintEn: '',
        meaningId: 'Mengerti, coba aku tulis kalimatnya sekarang!',
        meaningTh: 'เข้าใจแล้ว ขอฉันลองเขียนประโยคดูเดี๋ยวนี้เลย!',
        isRealtimeAi: false,
        isOfflineFallback: true,
      },
      {
        id: 'ctx_wb_en_2',
        tier: 'mission',
        badgeId: isIdLoc ? 'Alami & Kontekstual' : 'Natural & Contextual',
        badgeTh: 'เป็นธรรมชาติ',
        tierLabelId: isIdLoc ? '2 · Alami' : '2 · Natural',
        tierLabelTh: '2 · เป็นธรรมชาติ',
        text: 'The formula on screen makes total sense, I see the difference now.',
        pronunciation: 'de formula on skrin meiks toutal sens, ai si de diferens nau',
        hintId: 'Rumus di layar masuk akal banget, sekarang aku paham bedanya.',
        hintTh: 'สูตรบนหน้าจอเข้าใจง่ายมาก ตอนนี้ฉันเห็นความแตกต่างแล้ว',
        hintEn: '',
        meaningId: 'Rumus di layar masuk akal banget, sekarang aku paham bedanya.',
        meaningTh: 'สูตรบนหน้าจอเข้าใจง่ายมาก ตอนนี้ฉันเห็นความแตกต่างแล้ว',
        isRealtimeAi: false,
        isOfflineFallback: true,
      },
      {
        id: 'ctx_wb_en_3',
        tier: 'rescue',
        badgeId: isIdLoc ? 'Jawab + Tanya Balik' : 'Reply + Follow-up',
        badgeTh: 'ตอบและถามกลับ',
        tierLabelId: isIdLoc ? '3 · + Tanya Balik' : '3 · + Follow-up',
        tierLabelTh: '3 · + ถามกลับ',
        text: 'That clears it up! Can you give me one more situation to test it?',
        pronunciation: 'det klirs it ap! ken yu giv mi wan mor sicuesyen tu test it?',
        hintId: 'Itu bikin jelas! Bisa kasih satu situasi lagi buat mengujinya?',
        hintTh: 'ชัดเจนเลย! ช่วยยกอีกสักสถานการณ์ให้ฉันลองทดสอบหน่อยได้ไหม?',
        hintEn: '',
        meaningId: 'Itu bikin jelas! Bisa kasih satu situasi lagi buat mengujinya?',
        meaningTh: 'ชัดเจนเลย! ช่วยยกอีกสักสถานการณ์ให้ฉันลองทดสอบหน่อยได้ไหม?',
        isRealtimeAi: false,
        isOfflineFallback: true,
      },
    ];
  }

  const focal = extractFocalClause(params.aiText || '', params.targetLang);
  const act = detectAiIntent(params.aiText || '', params.targetLang);
  const topic = focal.extractedTopic || '';
  const advicePhrase = focal.adviceActionPhrase || '';
  const optA = focal.choiceOptionA ? capitalizeWord(focal.choiceOptionA) : '';
  const optB = focal.choiceOptionB ? capitalizeWord(focal.choiceOptionB) : '';
  const chosenOpt = variationSeed % 2 === 1 && optB ? optB : optA;
  const echo = focal.echoCorrectionTarget || '';

  type CardRow = [string, string, string, string]; // [text, pronunciation, hintId, hintTh]
  type Tpl = { easy: CardRow; mission: CardRow; rescue: CardRow };
  const rawUserEcho = (params.lastUserText || '')
    .trim()
    .replace(/^["'“‘「『]+|["'”’」』]+$/g, '')
    .trim();
  const reformulatedUserEcho = rawUserEcho
    ? synthesizeNaturalReformulation(rawUserEcho, params.targetLang) || rawUserEcho
    : '';
  const safeUserEcho =
    reformulatedUserEcho && replyLooksLikeTargetLanguage(reformulatedUserEcho, params.targetLang)
      ? reformulatedUserEcho
      : '';
  const safeUserTrans = safeUserEcho
    ? translateAndPhoneticizeLiveText(safeUserEcho, params.targetLang, undefined, undefined, undefined, {
        syncOnly: true,
      })
    : null;
  const safeEchoPronEn = echo ? approximateEnglishPhoneticId(echo) : '';
  const enAdviceIsGerund = Boolean(
    advicePhrase &&
      /^(?:practicing|reading|speaking|listening|focusing|building|writing|reviewing|using|talking|making)\b/i.test(
        advicePhrase
      )
  );
  const enAdviceEasy = advicePhrase
    ? variationSeed % 2 === 1
      ? enAdviceIsGerund
        ? `Got it, let me try ${advicePhrase}!`
        : `Got it, let me ${advicePhrase}!`
      : enAdviceIsGerund
        ? `Okay, I'll try ${advicePhrase}!`
        : `Okay, I will ${advicePhrase}!`
    : 'Got it, I will follow your advice!';
  const enAdviceMission = advicePhrase
    ? enAdviceIsGerund
      ? `That helps a lot! Starting today, I'll focus on ${advicePhrase} every day.`
      : `That helps a lot! Starting today, I will ${advicePhrase} every day.`
    : 'Thank you for the tip! I will start practicing that habit every day.';
  const enAdviceRescue = advicePhrase
    ? enAdviceIsGerund
      ? `Sounds helpful! Should I try ${advicePhrase} for ten minutes a day?`
      : `Sounds good! How often should I ${advicePhrase} each day?`
    : 'Thanks for the tip! How many minutes a day should I practice that?';
  const enAdviceHintId = advicePhrase
    ? buildIndonesianAdviceHint(advicePhrase)
    : 'Baik, aku akan langsung mempraktikkan saran itu!';

  const EN: Record<CopilotSpeechAct, Tpl> = {
    echo_redemption: {
      easy: [echo, safeEchoPronEn, `Coba sebutkan: "${echo}"`, `ลองพูดว่า: "${echo}"`],
      mission: [`${echo}, got it.`, `${safeEchoPronEn}, got it.`, `Mengerti: "${echo}"`, `เข้าใจแล้ว: "${echo}"`],
      rescue: [`${echo}. Did I say that right?`, `${safeEchoPronEn}. Did ai sei det rait?`, `"${echo}". Apakah pengucapanku sudah tepat?`, `"${echo}". ฉันออกเสียงถูกต้องไหม?`],
    },
    clarification_repeat: {
      easy: [
        safeUserEcho || "I said I'm practicing my English with you!",
        safeUserEcho
          ? approximateEnglishPhoneticId(safeUserEcho)
          : approximateEnglishPhoneticId("I said I'm practicing my English with you!"),
        safeUserEcho
          ? safeUserTrans?.translationId || `Maksudku: "${safeUserEcho}"`
          : "Maksudku aku sedang berlatih bahasa Inggris bersamamu!",
        safeUserEcho
          ? safeUserTrans?.translationTh || `ฉันหมายถึง: "${safeUserEcho}"`
          : "ฉันหมายถึงฉันกำลังฝึกภาษาอังกฤษกับคุณอยู่!",
      ],
      mission: [
        safeUserEcho ? `Sorry about that, I meant: "${safeUserEcho}".` : "Sorry about that! Let me say that more clearly.",
        safeUserEcho
          ? approximateEnglishPhoneticId(`Sorry about that, I meant: "${safeUserEcho}".`)
          : approximateEnglishPhoneticId("Sorry about that! Let me say that more clearly."),
        safeUserEcho ? `Maaf ya, maksudku: "${safeUserEcho}".` : "Maaf ya! Biar kuucapkan sekali lagi dengan lebih jelas.",
        safeUserEcho ? `ขอโทษทีนะ ฉันหมายถึง: "${safeUserEcho}"` : "ขอโทษทีนะ เดี๋ยวฉันพูดใหม่อีกครั้งให้ชัดขึ้น",
      ],
      rescue: [
        "Can you hear me clearly now? Let's keep going!",
        approximateEnglishPhoneticId("Can you hear me clearly now? Let's keep going!"),
        "Apakah sekarang sudah terdengar jelas? Ayo kita lanjut!",
        "ตอนนี้คุณได้ยินฉันชัดเจนไหม? มาคุยกันต่อนะ!",
      ],
    },
    whiteboard_offer: {
      easy: [
        "Let's keep chatting for now!",
        approximateEnglishPhoneticId("Let's keep chatting for now!"),
        "Kita lanjut ngobrol dulu saja!",
        "เราคุยกันต่อก่อนดีกว่าครับ/ค่ะ!",
      ],
      mission: [
        "Yes, please break it down on the whiteboard so I remember the rule.",
        approximateEnglishPhoneticId("Yes, please break it down on the whiteboard so I remember the rule."),
        "Boleh, tolong jelaskan di papan tulis supaya aku ingat rumusnya.",
        "ได้เลย ช่วยอธิบายบนกระดานให้ฉันจำกฎได้แม่นขึ้นหน่อยนะ",
      ],
      rescue: [
        safeUserEcho
          ? `Let me repeat it cleanly first: "${safeUserEcho}". Is that right?`
          : "Let me try repeating the corrected sentence first, is that right?",
        approximateEnglishPhoneticId(
          safeUserEcho
            ? `Let me repeat it cleanly first: "${safeUserEcho}". Is that right?`
            : "Let me try repeating the corrected sentence first, is that right?"
        ),
        safeUserEcho
          ? `Biar kucoba ulangi kalimat yang benar dulu: "${safeUserEcho}". Sudah tepat?`
          : "Biar kucoba ulangi kalimat yang benar dulu, apakah sudah tepat?",
        "ขอฉันลองพูดทวนประโยคที่ถูกต้องก่อนนะ แบบนี้ถูกไหม?",
      ],
    },
    grammar_trouble_check: {
      easy: [
        "Past tense verbs still trip me up sometimes.",
        approximateEnglishPhoneticId("Past tense verbs still trip me up sometimes."),
        "Kata kerja lampau (past tense) kadang masih bikin aku keliru.",
        "กริยารูปอดีตยังทำให้ฉันสับสนอยู่บ้างครับ/ค่ะ",
      ],
      mission: [
        "Honestly, I often mix up past tense verbs and prepositions when speaking fast.",
        approximateEnglishPhoneticId("Honestly, I often mix up past tense verbs and prepositions when speaking fast."),
        "Jujur, aku sering tertukar kata kerja lampau dan preposisi saat bicara cepat.",
        "บอกตามตรง เวลาพูดเร็วๆ ฉันมักสับสนกริยาช่อง 2 กับคำบุพบท",
      ],
      rescue: [
        "Past tense is tricky for me. Can we practice it while talking about my week?",
        approximateEnglishPhoneticId("Past tense is tricky for me. Can we practice it while talking about my week?"),
        "Past tense masih agak sulit buatku. Bisa kita latih sambil cerita mingguku?",
        "เรื่องอดีตกาลยังยากสำหรับฉัน เราฝึกเรื่องนี้ไปพร้อมกับเล่าเรื่องสัปดาห์นี้ได้ไหม?",
      ],
    },
    wh_whats_new: {
      easy: [
        "Not much, just busy with study and daily routines!",
        approximateEnglishPhoneticId("Not much, just busy with study and daily routines!"),
        "Nggak banyak sih, cuma sibuk belajar dan rutinitas harian!",
        "ไม่มีอะไรมาก แค่ยุ่งกับการเรียนและกิจวัตรประจำวันครับ/ค่ะ!",
      ],
      mission: [
        "Things have been good! Yesterday I hung out at a coffee shop with my best friend.",
        approximateEnglishPhoneticId("Things have been good! Yesterday I hung out at a coffee shop with my best friend."),
        "Semuanya lancar! Kemarin aku nongkrong di kedai kopi bareng sahabatku.",
        "ช่วงนี้ดีเลย! เมื่อวานฉันเพิ่งไปนั่งร้านกาแฟกับเพื่อนสนิทมา",
      ],
      rescue: [
        "Everything is going smoothly this week. What's new with you?",
        approximateEnglishPhoneticId("Everything is going smoothly this week. What's new with you?"),
        "Minggu ini semuanya berjalan lancar. Kalau kamu sendiri lagi sibuk apa?",
        "สัปดาห์นี้ทุกอย่างราบรื่นดี แล้วทางคุณมีอะไรอัปเดตบ้าง?",
      ],
    },
    readiness_continue: {
      easy: [
        "Yes, I'm ready! Let's keep going.",
        approximateEnglishPhoneticId("Yes, I'm ready! Let's keep going."),
        "Ya, aku siap! Ayo kita lanjutkan.",
        "พร้อมแล้วครับ/ค่ะ! ไปต่อกันเลย",
      ],
      mission: [
        "Definitely! Let's keep talking naturally so I can build real fluency.",
        approximateEnglishPhoneticId("Definitely! Let's keep talking naturally so I can build real fluency."),
        "Tentu saja! Ayo lanjut ngobrol santai supaya bicaraku makin lancar.",
        "แน่นอน! มาคุยกันต่อแบบธรรมชาติเพื่อฝึกความคล่องแคล่วกันเถอะ",
      ],
      rescue: [
        "I'm totally ready! What topic would you like to ask me next?",
        approximateEnglishPhoneticId("I'm totally ready! What topic would you like to ask me next?"),
        "Aku siap banget! Topik apa yang mau kamu tanyakan berikutnya?",
        "พร้อมเต็มที่เลย! หัวข้อต่อไปคุณอยากถามเรื่องอะไรดี?",
      ],
    },
    wh_what_past_action: {
      easy: [
        "Not much, I just practiced a little and rested at home.",
        "not mac, ai jast prektist e litl end rested et houm",
        "Nggak banyak sih, tadi cuma latihan sebentar lalu istirahat di rumah.",
        "ไม่มากหรอก แค่ฝึกนิดหน่อยแล้วก็พักผ่อนอยู่ที่บ้านครับ/ค่ะ",
      ],
      mission: [
        "Earlier today I finished some errands, cooked dinner, and reviewed my notes.",
        "erlier tudei ai finist sam erends, kukt diner, end rivyud mai nouts",
        "Tadi aku menyelesaikan beberapa urusan, masak makan malam, lalu mengulas catatan.",
        "ก่อนหน้านี้ฉันทำธุระเสร็จ ทำอาหารเย็น แล้วก็ทบทวนโน้ตที่จดไว้",
      ],
      rescue: [
        "I went out for a quick walk and caught up on reading. What about you?",
        "ai went aut for e kwik wok end kot ap on riding. wat abaut yu?",
        "Tadi aku sempat jalan sebentar dan lanjut baca-baca. Kalau kamu gimana?",
        "เมื่อกี้ฉันออกไปเดินเล่นแป๊บหนึ่งแล้วก็อ่านหนังสือต่อ แล้วคุณล่ะครับ/ค่ะ?",
      ],
    },
    wh_what_action: {
      easy: [
        "I'm just relaxing at home right now.",
        "aim jast rileksing et houm rait nau",
        "Aku lagi santai di rumah sekarang.",
        "ตอนนี้ฉันแค่พักผ่อนอยู่ที่บ้านครับ/ค่ะ",
      ],
      mission: [
        "I'm watching a good show and chilling out today.",
        "aim wocing e gud syou end ciling aut tudei",
        "Hari ini aku lagi nonton acara seru dan bersantai.",
        "วันนี้ฉันกำลังดูรายการสนุกๆ และพักผ่อนอยู่",
      ],
      rescue: [
        "Just resting at home. What about you, what are you doing?",
        "jast resting et houm. wat abaut yu, wat ar yu duing?",
        "Lagi santai di rumah. Kalau kamu lagi ngapain?",
        "แค่พักผ่อนอยู่บ้าน แล้วคุณล่ะครับ/ค่ะ กำลังทำอะไรอยู่?",
      ],
    },
    invitation: {
      easy: ['Sure, I would love to!', 'syur, ai wud lav tu!', 'Tentu, aku mau banget!', 'ได้เลย ฉันอยากไปมาก!'],
      mission: ["That sounds great, let's do it this week!", 'det saunds greit, lets du it dis wik!', 'Kedengarannya bagus, ayo minggu ini!', 'ฟังดูดีมาก ไปสัปดาห์นี้กันเถอะ!'],
      rescue: ["I'd love to join! What time works best for you?", 'aid lav tu join! wat taim werks best for yu?', 'Aku mau ikut! Jam berapa yang cocok untukmu?', 'ฉันอยากไปด้วยจัง! คุณสะดวกกี่โมงดี?'],
    },
    choice: (() => {
      const isFoodOpt = Boolean(
        chosenOpt &&
          /\b(coffee|tea|latte|espresso|cappuccino|matcha|water|juice|milk|cake|bread|ramen|noodle|rice|food|drink|hot|iced|sweet|spicy|dish|meal)\b/i.test(
            chosenOpt
          )
      );
      return {
        easy: [
          chosenOpt ? `${chosenOpt}, please.` : 'The first option, please.',
          chosenOpt ? approximateEnglishPhoneticId(`${chosenOpt}, please.`) : 'de ferst opsyen, pliz',
          chosenOpt ? `${chosenOpt}, tolong.` : 'Pilihan yang pertama saja.',
          chosenOpt ? `ขอเป็น${chosenOpt}ครับ/ค่ะ` : 'ขอตัวเลือกแรกครับ/ค่ะ',
        ],
        mission: [
          chosenOpt
            ? isFoodOpt
              ? `I'd prefer ${chosenOpt}, because I really like the taste.`
              : `I'd prefer ${chosenOpt} for now, actually.`
            : "I'd prefer the first option, actually.",
          chosenOpt
            ? approximateEnglishPhoneticId(
                isFoodOpt
                  ? `I'd prefer ${chosenOpt}, because I really like the taste.`
                  : `I'd prefer ${chosenOpt} for now, actually.`
              )
            : 'aid prifer de ferst opsyen, ekcuali',
          chosenOpt
            ? isFoodOpt
              ? `Aku lebih pilih ${chosenOpt}, karena suka rasanya.`
              : `Untuk sekarang aku lebih pilih ${chosenOpt}.`
            : 'Aku lebih pilih opsi yang pertama sih.',
          chosenOpt
            ? isFoodOpt
              ? `ฉันชอบ${chosenOpt}มากกว่า เพราะชอบรสชาตินี้`
              : `ตอนนี้ฉันขอเลือก${chosenOpt}มากกว่านะ`
            : 'ฉันขอเลือกอันแรกมากกว่านะ',
        ],
        rescue: [
          chosenOpt ? `I'll go with ${chosenOpt}. Which one do you prefer?` : "I'm not sure. Which one do you recommend?",
          chosenOpt ? approximateEnglishPhoneticId(`I'll go with ${chosenOpt}. Which one do you prefer?`) : 'aim not syur. wich wan du yu rekomand?',
          chosenOpt ? `Aku pilih ${chosenOpt}. Kalau kamu lebih suka yang mana?` : 'Aku belum yakin. Menurutmu mana yang kamu rekomendasikan?',
          chosenOpt ? `ฉันเลือก${chosenOpt}นะ แล้วคุณชอบอันไหนมากกว่าล่ะ?` : 'ฉันยังไม่แน่ใจ คุณแนะนำอันไหนเหรอ?',
        ],
      };
    })(),
    wh_how_long: {
      easy: ['For about two years now.', 'for abaut tu yirs nau', 'Sudah sekitar dua tahun sekarang.', 'ประมาณสองปีแล้วครับ/ค่ะ'],
      mission: ["I've been working on it for about two years now.", 'aiv bin werking on it for abaut tu yirs nau', 'Aku sudah mengerjakannya sekitar dua tahun.', 'ฉันทำสิ่งนี้มาประมาณสองปีแล้ว'],
      rescue: ['About two years. How long have you been doing it?', 'abaut tu yirs. hau long hev yu bin duing it?', 'Sekitar dua tahun. Kamu sendiri sudah berapa lama?', 'ประมาณสองปี แล้วคุณทำมานานแค่ไหนแล้วเหรอ?'],
    },
    wh_how_often: {
      easy: ['Usually two or three times a week.', 'yuzuali tu or tri taims e wik', 'Biasanya dua atau tiga kali seminggu.', 'ปกติสองถึงสามครั้งต่อสัปดาห์ครับ/ค่ะ'],
      mission: ['I try to do it two or three times a week.', 'ai trai tu du it tu or tri taims e wik', 'Aku usahakan dua atau tiga kali dalam seminggu.', 'ฉันพยายามทำให้ได้สองถึงสามครั้งต่อสัปดาห์'],
      rescue: ['Two or three times a week. How often do you go?', 'tu or tri taims e wik. hau often du yu gou?', 'Dua atau tiga kali seminggu. Kamu sendiri seberapa sering?', 'สองถึงสามครั้งต่อสัปดาห์ แล้วคุณไปบ่อยแค่ไหนเหรอ?'],
    },
    wh_how_many: {
      easy: ['Just a couple of them, actually.', 'jast e kapel of dem, ekcuali', 'Hanya beberapa saja sebenarnya.', 'แค่สองสามอันเท่านั้นเองครับ/ค่ะ'],
      mission: ['Usually around two or three items is enough.', 'yuzuali eraund tu or tri aitems iz inaf', 'Biasanya sekitar dua atau tiga barang sudah cukup.', 'ปกติประมาณสองถึงสามอย่างก็พอแล้ว'],
      rescue: ['Just two or three. How many do you usually need?', 'jast tu or tri. hau meni du yu yuzuali nid?', 'Cuma dua atau tiga. Kamu biasanya butuh berapa banyak?', 'แค่สองหรือสามอัน แล้วปกติคุณต้องใช้เท่าไหร่เหรอ?'],
    },
    wh_how_feel_day: {
      easy: ['My day was pretty good, thanks!', 'mai dei waz priti gud, teng-ks!', 'Hariku menyenangkan, terima kasih!', 'วันนี้ของฉันราบรื่นดีมาก ขอบคุณนะ!'],
      mission: ["It's been a busy but very productive day.", 'its bin e bizi bat veri produktiv dei', 'Hari yang sibuk tapi sangat produktif.', 'เป็นวันที่ยุ่งแต่มีประสิทธิภาพมากเลย'],
      rescue: ['Pretty good so far! How has your day been?', 'priti gud sou far! hau hez yor dei bin?', 'Sejauh ini baik! Bagaimana dengan harimu?', 'จนถึงตอนนี้ก็ดีมากเลย! แล้ววันของคุณเป็นยังไงบ้าง?'],
    },
    wh_how_method: {
      easy: ["I usually take the train, it's very convenient.", 'ai yuzuali teik de trein, its veri konvinient', 'Aku biasanya naik kereta, sangat praktis.', 'ฉันมักจะนั่งรถไฟไป สะดวกมากเลย'],
      mission: ['I take the public train, which takes about twenty minutes.', 'ai teik de pablik trein, wich teiks abaut twenti minits', 'Aku naik kereta umum, sekitar dua puluh menit.', 'ฉันนั่งรถไฟ ใช้เวลาประมาณยี่สิบนาที'],
      rescue: ['I usually go by train. How do you usually get there?', 'ai yuzuali gou bai trein. hau du yu yuzuali get der?', 'Biasanya naik kereta. Kamu biasanya ke sana naik apa?', 'ปกติฉันนั่งรถไฟ แล้วคุณเดินทางไปที่นั่นยังไงเหรอ?'],
    },
    wh_where_origin: {
      easy: ["I'm from Indonesia.", 'aim from indonisia', 'Aku dari Indonesia.', 'ฉันมาจากประเทศอินโดนีเซีย'],
      mission: ["I was born and raised in Indonesia.", 'ai waz born end reizd in indonisia', 'Aku lahir dan dibesarkan di Indonesia.', 'ฉันเกิดและเติบโตที่ประเทศอินโดนีเซีย'],
      rescue: ["I'm from Indonesia. Have you ever visited there?", 'aim from indonisia. hev yu ever vizited der?', 'Aku dari Indonesia. Apakah kamu pernah berkunjung ke sana?', 'ฉันมาจากอินโดนีเซีย คุณเคยไปเที่ยวที่นั่นไหม?'],
    },
    wh_where_action: {
      easy: ['At a quiet cafe near my house.', 'et e kwaiet kafei nir mai haus', 'Di kafe yang tenang dekat rumahku.', 'ที่คาเฟ่เงียบๆ แถวบ้านฉัน'],
      mission: ['I usually go to a cozy place near the city center.', 'ai yuzuali gou tu e kouzi pleis nir de siti senter', 'Biasanya aku ke tempat nyaman dekat pusat kota.', 'ปกติฉันชอบไปร้านบรรยากาศสบายๆ แถวใจกลางเมือง'],
      rescue: ['Near my neighborhood. Where do you usually like to go?', 'nir mai neiborhud. wer du yu yuzuali laik tu gou?', 'Dekat lingkunganku. Kamu sendiri biasanya suka ke mana?', 'แถวๆ บ้านฉัน แล้วปกติคุณชอบไปที่ไหนเหรอ?'],
    },
    wh_what_food: {
      easy: ['Hot coffee, please.', 'hot kofi, pliz', 'Kopi panas, tolong.', 'ขอกาแฟร้อนครับ/ค่ะ'],
      mission: ["I'd like an iced latte with less sugar, please.", 'aid laik en aist late wid les syugar, pliz', 'Saya mau es latte sedikit gula, tolong.', 'ขอลาเต้เย็นหวานน้อยครับ/ค่ะ'],
      rescue: ["I'll have an iced latte. What drink do you recommend?", 'ail hev en aist late. wat drink du yu rekomand?', 'Aku pesan es latte. Minuman apa yang kamu rekomendasikan?', 'ฉันเอาลาเต้เย็น แล้วคุณแนะนำเครื่องดื่มอะไรเหรอ?'],
    },
    wh_what_talk: {
      easy: ["I'd like to talk about my daily routine.", 'aid laik tu tok abaut mai deili rutin', 'Aku ingin ngobrol tentang rutinitasku sehari-hari.', 'ฉันอยากคุยเรื่องกิจวัตรประจำวันของฉันครับ/ค่ะ'],
      mission: ['Actually, I had a really busy week and want to practice talking about it.', 'ekcuali, ai hed e rili bizi wik end wont tu praktis toking abaut it', 'Sebenarnya mingguku sangat padat dan aku ingin latihan menceritakannya.', 'ความจริงสัปดาห์นี้ฉันยุ่งมาก เลยอยากฝึกเล่าเรื่องนี้ดู'],
      rescue: ["Let's talk about weekend plans! What do you usually do on weekends?", 'lets tok abaut wikend plenz! wat du yu yuzuali du on wikendz?', 'Ayo bahas rencana akhir pekan! Kamu biasanya ngapain saat akhir pekan?', 'มาคุยเรื่องแผนวันหยุดกันเถอะ! ปกติวันหยุดสุดสัปดาห์คุณทำอะไรเหรอ?'],
    },
    wh_what_general: {
      easy: [topic ? `I really enjoy ${topic}.` : 'I enjoy learning new things.', topic ? `ai rili enjoy ${topic}` : 'ai enjoy lerning nyu tings', topic ? `Aku sangat menikmati ${topic}.` : 'Aku suka belajar hal-hal baru.', topic ? `ฉันชอบ${topic}มากเลย` : 'ฉันชอบเรียนรู้สิ่งใหม่ๆ'],
      mission: [topic ? `My favorite thing is ${topic}, because it relaxes me.` : 'I love practicing languages because it opens my horizons.', topic ? `mai feivrit ting iz ${topic}, bikoz it rilekses mi` : 'ai lav praktising lenggwijez bikoz it opens mai horaizons', topic ? `Hal favoritku adalah ${topic}, karena bikin rileks.` : 'Aku suka latihan bahasa karena membuka wawasan.', topic ? `สิ่งที่ฉันชอบที่สุดคือ${topic} เพราะทำให้ผ่อนคลาย` : 'ฉันชอบฝึกภาษาเพราะช่วยเปิดโลกทัศน์'],
      rescue: ["That's an interesting topic. What do you think about it?", 'dets en intresting topik. wat du yu tink abaut it?', 'Topik yang menarik. Bagaimana menurutmu tentang hal itu?', 'หัวข้อน่าสนใจมาก แล้วคุณคิดเห็นอย่างไรเกี่ยวกับเรื่องนี้?'],
    },
    wh_why: {
      easy: ['Because it helps me improve my speaking skills.', 'bikoz it helps mi impruv mai spiking skilz', 'Karena itu membantuku meningkatkan kemampuan bicara.', 'เพราะช่วยให้ฉันพัฒนาทักษะการพูดได้ดีขึ้น'],
      mission: ['Because I want to communicate fluently with people around the world.', 'bikoz ai wont tu komyunikeit fluently wid pipel eraund de werld', 'Karena aku ingin berkomunikasi lancar dengan orang dari berbagai negara.', 'เพราะฉันอยากสื่อสารกับผู้คนทั่วโลกได้อย่างคล่องแคล่ว'],
      rescue: ["Because it's very useful for my future. Why do you ask?", 'bikoz its veri yusful for mai fyucur. wai du yu ask?', 'Karena sangat berguna untuk masa depanku. Kenapa kamu bertanya?', 'เพราะมันมีประโยชน์มากสำหรับอนาคตของฉัน ทำไมคุณถึงถามเหรอ?'],
    },
    wh_when: {
      easy: ['Usually in the evening after work.', 'yuzuali in di ivning efter werk', 'Biasanya di malam hari sepulang kerja.', 'ปกติช่วงเย็นหลังเลิกงานครับ/ค่ะ'],
      mission: ['I prefer doing it on weekends when I have more free time.', 'ai prifer duing it on wikendz wen ai hev mor fri taim', 'Aku lebih suka akhir pekan saat punya lebih banyak waktu luang.', 'ฉันชอบทำช่วงวันหยุดสุดสัปดาห์เพราะมีเวลาว่างมากกว่า'],
      rescue: ['Mostly on weekends. When is the best time for you?', 'moustli on wikendz. wen iz de best taim for yu?', 'Kebanyakan di akhir pekan. Kapan waktu terbaik buatmu?', 'ส่วนใหญ่จะเป็นช่วงวันหยุด แล้วเวลาไหนสะดวกที่สุดสำหรับคุณเหรอ?'],
    },
    wh_who: {
      easy: ['Usually with my friends or classmates.', 'yuzuali wid mai frendz or klasmeits', 'Biasanya bersama teman atau rekan sekelas.', 'ปกติไปกับเพื่อนหรือเพื่อนร่วมชั้นครับ/ค่ะ'],
      mission: ['I often go with my close friends from school.', 'ai often gou wid mai klous frendz from skul', 'Aku sering pergi bersama teman dekat dari sekolah.', 'ฉันมักจะไปกับเพื่อนสนิทที่โรงเรียน'],
      rescue: ['With my best friend. Who do you usually hang out with?', 'wid mai best frend. hu du yu yuzuali heng aut wid?', 'Bersama sahabatku. Kamu sendiri biasanya berkumpul dengan siapa?', 'ไปกับเพื่อนสนิท แล้วปกติคุณไปเที่ยวกับใครเหรอ?'],
    },
    yesno_are: {
      easy: ['Yes, I am.', 'yes, ai em', 'Ya, betul.', 'ใช่ครับ/ค่ะ'],
      mission: ['Yes, definitely. Everything is going smoothly.', 'yes, definitli. evriting iz gouing smudli', 'Ya, tentu saja. Semuanya berjalan lancar.', 'ใช่แน่นอน ทุกอย่างกำลังดำเนินไปด้วยดี'],
      rescue: ['Yes, I am. Are you having a good day too?', 'yes, ai em. ar yu heving e gud dei tu?', 'Ya, betul. Apakah harimu juga menyenangkan?', 'ใช่เลย วันนี้ของคุณโอเคดีเหมือนกันไหม?'],
    },
    yesno_can: {
      easy: ['Yes, I can do that.', 'yes, ai ken du det', 'Ya, saya bisa melakukannya.', 'ใช่ ฉันทำได้ครับ/ค่ะ'],
      mission: ['Yes, I have some practice with that.', 'yes, ai hev sam praktis wid det', 'Ya, saya sudah beberapa kali melatihnya.', 'ใช่ ฉันเคยฝึกทำเรื่องนี้มาบ้างแล้ว'],
      rescue: ['I think I can! Can you give me a quick tip?', 'ai tink ai ken! ken yu giv mi e kwik tip?', 'Kurasa bisa! Bisakah kamu beri sedikit tips?', 'คิดว่าทำได้นะ! คุณช่วยให้คำแนะนำสั้นๆ ได้ไหม?'],
    },
    yesno_have: {
      easy: ['Yes, I have tried it before.', 'yes, ai hev traid it bifor', 'Ya, saya sudah pernah mencobanya.', 'ใช่ ฉันเคยลองมาก่อนแล้วครับ/ค่ะ'],
      mission: ['Yes, I tried it a while ago and really enjoyed it.', 'yes, ai traid it e wail egou end rili enjoyd it', 'Ya, saya mencobanya beberapa waktu lalu dan sangat menikmatinya.', 'ใช่ ฉันเคยลองทำเมื่อไม่นานมานี้และชอบมากเลย'],
      rescue: ['Yes, I have. Have you had a chance to try it?', 'yes, ai hev. hev yu hed e chens tu trai it?', 'Ya, sudah. Apakah kamu sudah sempat mencobanya?', 'ใช่ เคยแล้ว แล้วคุณมีโอกาสได้ลองหรือยัง?'],
    },
    yesno_did: {
      easy: ['Yes, I did that recently.', 'yes, ai did det risentli', 'Ya, saya melakukannya baru-baru ini.', 'ใช่ ฉันเพิ่งทำสิ่งนั้นไปเมื่อเร็วๆ นี้'],
      mission: ['Yes, I went there last week and it was great.', 'yes, ai went der last wik end it waz greit', 'Ya, saya pergi ke sana minggu lalu dan seru sekali.', 'ใช่ ฉันเพิ่งไปที่นั่นเมื่อสัปดาห์ก่อน และมันยอดเยี่ยมมาก'],
      rescue: ['Yes, I did! Did you also do something fun?', 'yes, ai did! did yu olso du samting fan?', 'Ya, benar! Apakah kamu juga melakukan sesuatu yang seru?', 'ใช่ ฉันทำ! แล้วคุณได้ทำอะไรสนุกๆ บ้างไหม?'],
    },
    yesno_would: {
      easy: ['Yes, I would really like that.', 'yes, ai wud rili laik det', 'Ya, saya sangat menyukainya.', 'ใช่ ฉันชอบแบบนั้นมากเลยครับ/ค่ะ'],
      mission: ['Yes, I would love to, that sounds like a great plan.', 'yes, ai wud lav tu, det saunds laik e greit plen', 'Ya, saya ingin sekali, kedengarannya rencana bagus.', 'ใช่ อยากมากเลย ฟังดูเป็นแผนที่ยอดเยี่ยมมาก'],
      rescue: ["I'd love to! Would that time work for you?", 'aid lav tu! wud det taim werk for yu?', 'Aku mau sekali! Apakah waktu itu pas untukmu?', 'ฉันอยากมากเลย! แล้วเวลานั้นสะดวกสำหรับคุณไหม?'],
    },
    yesno_do: {
      easy: ['Yes, I do.', 'yes, ai du', 'Ya, tentu.', 'ใช่ครับ/ค่ะ'],
      mission: [topic ? `Yes, I really enjoy ${topic}.` : 'Yes, I really enjoy it.', topic ? `yes, ai rili enjoy ${topic}` : 'yes, ai rili enjoy it', topic ? `Ya, aku suka banget ${topic}.` : 'Ya, aku sangat menyukainya.', topic ? `ใช่ ฉันชอบ${topic}มากเลย` : 'ใช่ ฉันชอบสิ่งนี้มากเลย'],
      rescue: ['Yes, I do! Do you enjoy it as well?', 'yes, ai du! du yu enjoy it ez wel?', 'Ya, tentu! Apakah kamu juga menyukainya?', 'ใช่แน่นอน! แล้วคุณชอบเหมือนกันไหม?'],
    },
    casual_reaction: (() => {
      const safeTopic =
        topic &&
        /^(?:coffee|tea|latte|lattes|music|reading|cooking|coding|travel|traveling|practice|practicing|gaming|photography|sports|movies|books|cafes|apps|food|study|studying)$/i.test(
          topic
        )
          ? topic
          : '';
      const copula = safeTopic.endsWith('s') ? 'are' : 'is';
      return {
        easy: [
          safeTopic ? `Right?! ${capitalizeWord(safeTopic)} ${copula} the best!` : "Right?! I'm really excited about it!",
          safeTopic
            ? approximateEnglishPhoneticId(`Right?! ${capitalizeWord(safeTopic)} ${copula} the best!`)
            : approximateEnglishPhoneticId("Right?! I'm really excited about it!"),
          safeTopic ? `Benar banget! Soal ${safeTopic} itu memang seru!` : 'Benar banget! Aku juga senang banget membahas itu!',
          safeTopic ? `ใช่เลย! เรื่อง${safeTopic}นี่สุดยอดที่สุดแล้ว!` : 'ใช่เลย! ฉันตื่นเต้นกับเรื่องนี้มากเลย!',
        ],
        mission: [
          safeTopic ? `Yes! Talking about ${safeTopic} always makes my day so much better.` : 'Yes, for sure! It really was such a fun experience.',
          safeTopic
            ? approximateEnglishPhoneticId(`Yes! Talking about ${safeTopic} always makes my day so much better.`)
            : approximateEnglishPhoneticId('Yes, for sure! It really was such a fun experience.'),
          safeTopic ? `Iya banget! Ngobrol tentang ${safeTopic} selalu bikin hariku makin seru.` : 'Pastinya! Pengalaman itu benar-benar menyenangkan buatku.',
          safeTopic ? `แน่นอนเลย! การพูดคุยเรื่อง${safeTopic}ทำให้วันของฉันสดใสขึ้นเสมอ` : 'แน่นอนเลย! มันเป็นประสบการณ์ที่สนุกมากจริงๆ',
        ],
        rescue: [
          safeTopic ? `Totally! Are you also a big fan of ${safeTopic}?` : 'Totally! What about you, what have you been enjoying lately?',
          safeTopic
            ? approximateEnglishPhoneticId(`Totally! Are you also a big fan of ${safeTopic}?`)
            : approximateEnglishPhoneticId('Totally! What about you, what have you been enjoying lately?'),
          safeTopic ? `Setuju banget! Apakah kamu juga penggemar berat ${safeTopic}?` : 'Setuju banget! Kalau kamu sendiri, akhir-akhir ini lagi suka apa?',
          safeTopic ? `เห็นด้วยเลย! แล้วคุณเองก็ชอบ${safeTopic}เหมือนกันใช่ไหม?` : 'เห็นด้วยเลย! แล้วช่วงนี้คุณชอบทำอะไรเป็นพิเศษบ้างไหม?',
        ],
      };
    })(),
    coaching_advice: {
      easy: [
        enAdviceEasy,
        approximateEnglishPhoneticId(enAdviceEasy),
        enAdviceHintId,
        'โอเค ฉันจะทำตามคำแนะนำนั้นเลย!',
      ],
      mission: [
        enAdviceMission,
        approximateEnglishPhoneticId(enAdviceMission),
        `${enAdviceHintId.replace(/!$/, '')} mulai hari ini secara rutin.`,
        'ช่วยได้มากเลย! ตั้งแต่วันนี้ฉันจะทำตามวิธีนี้ทุกวัน',
      ],
      rescue: [
        enAdviceRescue,
        approximateEnglishPhoneticId(enAdviceRescue),
        `${enAdviceHintId.replace(/!$/, '')} Berapa lama sebaiknya kulakukan setiap hari?`,
        'ฟังดูดีเลย! ฉันควรฝึกวิธีนี้วันละกี่นาทีดี?',
      ],
    },
    greeting: {
      easy: ['Hi! Good to see you today.', 'hai! gud tu si yu tudei', 'Hai! Senang bertemu denganmu hari ini.', 'สวัสดี! ดีใจที่ได้พบคุณวันนี้'],
      mission: ["Hello! I'm feeling great and ready to practice.", 'helo! aim fiiling greit end redi tu praktis', 'Halo! Aku merasa prima dan siap berlatih.', 'สวัสดี! ฉันรู้สึกสดชื่นและพร้อมฝึกแล้ว'],
      rescue: ['Hi there! How are you doing today?', 'hai der! hau ar yu duing tudei?', 'Hai! Bagaimana kabarmu hari ini?', 'สวัสดี! วันนี้คุณเป็นอย่างไรบ้าง?'],
    },
    statement: {
      easy: [
        topic ? `Got it! Let's focus more on ${topic}.` : 'Got it, let us keep going!',
        topic
          ? approximateEnglishPhoneticId(`Got it! Let's focus more on ${topic}.`)
          : approximateEnglishPhoneticId('Got it, let us keep going!'),
        topic ? `Mengerti! Ayo kita fokus lebih dalam soal ${topic}.` : 'Mengerti, ayo kita lanjutkan latihannya!',
        topic ? `เข้าใจแล้ว! มาโฟกัสเรื่อง ${topic} กันต่อเลย` : 'เข้าใจแล้ว มาฝึกกันต่อเลย!',
      ],
      mission: [
        topic
          ? `That makes sense! I want to get better at ${topic} step by step.`
          : 'That is really helpful, let me keep practicing that step by step.',
        topic
          ? approximateEnglishPhoneticId(`That makes sense! I want to get better at ${topic} step by step.`)
          : approximateEnglishPhoneticId('That is really helpful, let me keep practicing that step by step.'),
        topic
          ? `Masuk akal! Aku ingin makin lancar soal ${topic} selangkah demi selangkah.`
          : 'Itu sangat membantu, biar kulatih terus selangkah demi selangkah.',
        topic
          ? `สมเหตุสมผลเลย! ฉันอยากเก่งเรื่อง ${topic} ทีละขั้นเลย`
          : 'ช่วยได้มากเลย เดี๋ยวฉันจะฝึกไปทีละขั้นนะ',
      ],
      rescue: [
        topic
          ? `Got it! Could you give me one short example about ${topic}?`
          : 'That makes sense! Could you give me a quick example to try?',
        topic
          ? approximateEnglishPhoneticId(`Got it! Could you give me one short example about ${topic}?`)
          : approximateEnglishPhoneticId('That makes sense! Could you give me a quick example to try?'),
        topic
          ? `Siap! Bisakah kamu beri satu contoh singkat tentang ${topic}?`
          : 'Masuk akal! Bisakah kamu beri satu contoh singkat untuk kucoba?',
        topic
          ? `ได้เลย! ช่วยยกตัวอย่างสั้นๆ เกี่ยวกับ ${topic} ให้หน่อยได้ไหม?`
          : 'เข้าใจเลย! ช่วยยกตัวอย่างสั้นๆ ให้ฉันลองพูดได้ไหม?',
      ],
    },
  };

  const JA: Record<CopilotSpeechAct, Tpl> = {
    echo_redemption: {
      easy: [echo, toPhoneticRomaji(echo), `Coba ucapkan: "${toPhoneticRomaji(echo)}"`, `ลองพูดว่า: "${toPhoneticRomaji(echo)}"`],
      mission: [`${echo}、ですね。`, toPhoneticRomaji(`${echo}、ですね。`), `Mengerti: "${toPhoneticRomaji(echo)}"`, `เข้าใจแล้ว: "${toPhoneticRomaji(echo)}"`],
      rescue: [`${echo}。これで合っていますか？`, toPhoneticRomaji(`${echo}。これで合っていますか？`), `"${toPhoneticRomaji(echo)}". Apakah pengucapan ini sudah benar?`, `"${toPhoneticRomaji(echo)}" ถูกต้องไหมครับ/ค่ะ?`],
    },
    clarification_repeat: {
      easy: [
        safeUserEcho || "もう一度ゆっくり言いますね！",
        safeUserEcho ? toPhoneticRomaji(safeUserEcho) : toPhoneticRomaji("もう一度ゆっくり言いますね！"),
        safeUserEcho
          ? safeUserTrans?.translationId || `Maksud saya: "${toPhoneticRomaji(safeUserEcho)}"`
          : "Saya ucapkan sekali lagi dengan perlahan ya!",
        safeUserEcho
          ? safeUserTrans?.translationTh || `ฉันหมายถึง: "${toPhoneticRomaji(safeUserEcho)}"`
          : "ฉันจะพูดช้าๆ อีกรอบนะ!",
      ],
      mission: [
        safeUserEcho ? `すみません、さっき「${safeUserEcho}」と言いたかったです。` : "すみません、もう一度はっきり話しますね。",
        safeUserEcho
          ? toPhoneticRomaji(`すみません、さっき「${safeUserEcho}」と言いたかったです。`)
          : toPhoneticRomaji("すみません、もう一度はっきり話しますね。"),
        safeUserEcho ? `Maaf, tadi maksudku: "${toPhoneticRomaji(safeUserEcho)}".` : "Maaf, biar saya ucapkan lagi dengan lebih jelas.",
        safeUserEcho ? `ขอโทษที เมื่อกี้ฉันหมายถึง: "${toPhoneticRomaji(safeUserEcho)}"` : "ขอโทษที เดี๋ยวฉันพูดใหม่อีกครั้งให้ชัดขึ้นครับ/ค่ะ",
      ],
      rescue: [
        "今はっきり聞こえますか？続けましょう！",
        toPhoneticRomaji("今はっきり聞こえますか？続けましょう！"),
        "Sekarang sudah terdengar jelas? Ayo kita lanjut!",
        "ตอนนี้ได้ยินชัดเจนไหมครับ/ค่ะ? มาคุยกันต่อเถอะ!",
      ],
    },
    whiteboard_offer: {
      easy: [
        'まずはこのままおしゃべりを続けましょう！',
        toPhoneticRomaji('まずはこのままおしゃべりを続けましょう！'),
        'Kita lanjut ngobrol dulu saja!',
        'คุยกันต่อแบบนี้ก่อนเถอะครับ/ค่ะ!',
      ],
      mission: [
        'はい、ホワイトボードで詳しく教えてください！',
        toPhoneticRomaji('はい、ホワイトボードで詳しく教えてください！'),
        'Boleh, tolong jelaskan detailnya di papan tulis!',
        'ได้เลย ช่วยอธิบายละเอียดๆ บนกระดานหน่อยครับ/ค่ะ!',
      ],
      rescue: [
        'まずは正しい文をもう一度言ってみてもいいですか？',
        toPhoneticRomaji('まずは正しい文をもう一度言ってみてもいいですか？'),
        'Boleh aku coba ucapkan ulang kalimat yang benar dulu?',
        'ขอฉันลองพูดประโยคที่ถูกต้องซ้ำอีกครั้งก่อนได้ไหม?',
      ],
    },
    grammar_trouble_check: {
      easy: [
        '助詞の使い分けがまだ少し苦手です。',
        toPhoneticRomaji('助詞の使い分けがまだ少し苦手です。'),
        'Membedakan partikel masih agak sulit buatku.',
        'การแยกใช้คำช่วยยังยากอยู่นิดหน่อยครับ/ค่ะ',
      ],
      mission: [
        '急いで話すと、過去形や助詞をよく間違えてしまいます。',
        toPhoneticRomaji('急いで話すと、過去形や助詞をよく間違えてしまいます。'),
        'Kalau bicara cepat, aku sering keliru bentuk lampau dan partikel.',
        'พอพูดเร็วๆ มักจะใช้รูปอดีตและคำช่วยผิดอยู่บ่อยๆ',
      ],
      rescue: [
        '動詞の活用が難しいです。会話しながら練習できますか？',
        toPhoneticRomaji('動詞の活用が難しいです。会話しながら練習できますか？'),
        'Konjugasi kata kerja masih sulit. Bisa kita latih sambil ngobrol?',
        'การผันกริยายังยากอยู่ เราฝึกไปพร้อมกับคุยกันได้ไหม?',
      ],
    },
    wh_whats_new: {
      easy: [
        '最近は勉強や毎日のことで少し忙しいです。',
        toPhoneticRomaji('最近は勉強や毎日のことで少し忙しいです。'),
        'Belakangan ini lumayan sibuk belajar dan urusan harian.',
        'ช่วงนี้ค่อนข้างยุ่งกับการเรียนและกิจวัตรประจำวันครับ/ค่ะ',
      ],
      mission: [
        '元気ですよ！昨日、親友と一緒にカフェへ行きました。',
        toPhoneticRomaji('元気ですよ！昨日、親友と一緒にカフェへ行きました。'),
        'Baik kok! Kemarin aku pergi ke kafe bareng sahabatku.',
        'สบายดีเลย! เมื่อวานเพิ่งไปคาเฟ่กับเพื่อนสนิทมา',
      ],
      rescue: [
        '今週は順調です。そちらは最近どうですか？',
        toPhoneticRomaji('今週は順調です。そちらは最近どうですか？'),
        'Minggu ini lancar. Kalau kamu belakangan ini bagaimana?',
        'สัปดาห์นี้ราบรื่นดี แล้วทางคุณช่วงนี้เป็นยังไงบ้าง?',
      ],
    },
    readiness_continue: {
      easy: [
        'はい、準備バッチリです！続けましょう。',
        toPhoneticRomaji('はい、準備バッチリです！続けましょう。'),
        'Ya, aku sudah siap! Ayo kita lanjut.',
        'พร้อมเต็มที่แล้วครับ/ค่ะ! ไปต่อกันเลย',
      ],
      mission: [
        'もちろん！もっと自然に話せるように練習したいです。',
        toPhoneticRomaji('もちろん！もっと自然に話せるように練習したいです。'),
        'Tentu! Aku ingin terus latihan supaya bicaraku makin natural.',
        'แน่นอน! อยากฝึกพูดให้เป็นธรรมชาติมากขึ้นครับ/ค่ะ',
      ],
      rescue: [
        '準備OKです！次はどんな話題で話しますか？',
        toPhoneticRomaji('準備OKです！次はどんな話題で話しますか？'),
        'Siap! Berikutnya kita mau ngobrol topik apa?',
        'พร้อมแล้ว! หัวข้อต่อไปเราจะคุยเรื่องอะไรกันดี?',
      ],
    },
    wh_what_past_action: {
      easy: [
        "少し勉強してから、家でゆっくり休みました。",
        "Sukoshi benkyou shite kara, ie de yukkuri yasumimashita.",
        "Setelah belajar sebentar, tadi aku istirahat santai di rumah.",
        "หลังจากเรียนนิดหน่อย ฉันก็พักผ่อนสบายๆ อยู่ที่บ้านครับ/ค่ะ",
      ],
      mission: [
        "友達と少し話して、それから晩ご飯を作りました。",
        "Tomodachi to sukoshi hanashite, sorekara bangohan o tsukurimashita.",
        "Tadi ngobrol sebentar sama teman, terus masak makan malam.",
        "คุยกับเพื่อนสักพัก แล้วก็ทำอาหารเย็นครับ/ค่ะ",
      ],
      rescue: [
        "家の用事を済ませて、少し散歩しました。先生は何かしましたか？",
        "Ie no youji o sumasete, sukoshi sanpo shimashita. Sensei wa nanika shimashita ka?",
        "Aku beresin urusan rumah lalu jalan santai sebentar. Kalau Sensei ngapain aja?",
        "ทำธุระที่บ้านเสร็จแล้วก็ออกไปเดินเล่นนิดหน่อย แล้วคุณครูทำอะไรบ้างเหรอครับ/ค่ะ?",
      ],
    },
    wh_what_action: {
      easy: [
        "今は家でのんびり休んでいます。",
        "Ima wa ie de nonbiri yasunde imasu.",
        "Sekarang aku lagi santai istirahat di rumah.",
        "ตอนนี้ฉันกำลังพักผ่อนสบายๆ อยู่ที่บ้านครับ/ค่ะ",
      ],
      mission: [
        "アニメを見ながら、少しリラックスしています。",
        "Anime o minagara, sukoshi rirakkusu shite imasu.",
        "Aku lagi santai sambil nonton anime.",
        "กำลังดูอนิเมะและผ่อนคลายอยู่นิดหน่อย",
      ],
      rescue: [
        "家でくつろいでいます。先生は何をしているんですか？",
        "Ie de kutsuroide imasu. Sensei wa nani o shite iru n desu ka?",
        "Aku lagi santai di rumah. Kalau Sensei lagi ngapain?",
        "พักผ่อนอยู่บ้าน แล้วคุณครูกำลังทำอะไรอยู่เหรอครับ/ค่ะ?",
      ],
    },
    invitation: {
      easy: ['はい、ぜひ一緒にお願いします！', 'hai, zehi issho ni onegai shimasu!', 'Ya, mari kita lakukan bersama!', 'ได้เลย ไปด้วยกันนะ!'],
      mission: ['いいですね！ちょうど時間が空いていますよ。', 'ii desu ne! choudo jikan ga aite imasu yo.', 'Bagus sekali! Pas banget aku ada waktu luang.', 'ดีเลย! ฉันกำลังว่างอยู่พอดีเลย'],
      rescue: ['ぜひ行きたいです！何時ごろが都合がいいですか？', 'zehi ikitai desu! nanji goro ga tsugou ga ii desu ka?', 'Pasti mau ikut! Jam berapa yang cocok untukmu?', 'อยากไปมากเลย! คุณสะดวกประมาณกี่โมงดี?'],
    },
    choice: {
      easy: [chosenOpt ? `${chosenOpt}をお願いします。` : '一つ目をお願いします。', chosenOpt ? `${toPhoneticRomaji(chosenOpt)} o onegai shimasu` : 'hitotsume o onegai shimasu', chosenOpt ? `Minta ${chosenOpt}, tolong.` : 'Yang pertama saja, tolong.', chosenOpt ? `ขอเป็น${chosenOpt}ครับ/ค่ะ` : 'ขอตัวเลือกแรกครับ/ค่ะ'],
      mission: [chosenOpt ? `${chosenOpt}のほうが好きなので、そちらにします。` : '二つ目のほうがいいです。', chosenOpt ? `${toPhoneticRomaji(chosenOpt)} no hou ga suki na no de, sochira ni shimasu` : 'futatsume no hou ga ii desu', chosenOpt ? `Karena lebih suka ${chosenOpt}, aku pilih itu.` : 'Yang kedua lebih baik.', chosenOpt ? `ฉันชอบ${chosenOpt}มากกว่า เลยขอเลือกอันนี้นะ` : 'ฉันว่าอันที่สองดีกว่านะ'],
      rescue: ['うーん、迷いますね。どちらがおすすめですか？', 'uun, mayoimasu ne. dochira ga osusume desu ka?', 'Hmm, bingung ya. Yang mana yang kamu rekomendasikan?', 'อืม เลือกยากจัง คุณแนะนำอันไหนเหรอ?'],
    },
    wh_how_long: {
      easy: ['だいたい二年ぐらいになります。', 'daitai ninen gurai ni narimasu.', 'Kira-kira sudah dua tahun.', 'ประมาณสองปีแล้วครับ/ค่ะ'],
      mission: ['二年ぐらい前からずっと続けていますよ。', 'ninen gurai mae kara zutto tsuzukete imasu yo.', 'Sudah terus menekuninya sejak dua tahun lalu.', 'ฉันทำต่อเนื่องมาตั้งแต่ประมาณสองปีก่อนแล้ว'],
      rescue: ['二年ほどです。あなたはどのくらい続けていますか？', 'ninen hodo desu. anata wa dono kurai tsuzukete imasu ka?', 'Kira-kira dua tahun. Kalau kamu sudah berapa lama?', 'ประมาณสองปี แล้วคุณทำมานานแค่ไหนแล้วเหรอ?'],
    },
    wh_how_often: {
      easy: ['週に二、三回ぐらいです。', 'shuu ni ni, sankai gurai desu.', 'Kira-kira dua atau tiga kali seminggu.', 'ประมาณสองถึงสามครั้งต่อสัปดาห์ครับ/ค่ะ'],
      mission: ['だいたい週に二回か三回は行くようにしています。', 'daitai shuu ni nikai ka sankai wa iku you ni shite imasu.', 'Biasanya aku usahakan pergi 2-3 kali seminggu.', 'ปกติฉันพยายามไปให้ได้สัปดาห์ละสองหรือสามครั้ง'],
      rescue: ['週に二回ほどです。あなたはどのくらいのペースですか？', 'shuu ni nikai hodo desu. anata wa dono kurai no peesu desu ka?', 'Sekitar dua kali seminggu. Kalau kamu bagaimana temponya?', 'ประมาณสองครั้งต่อสัปดาห์ แล้วคุณไปบ่อยแค่ไหนเหรอ?'],
    },
    wh_how_many: {
      easy: ['二、三個ぐらいですね。', 'ni, sanko gurai desu ne.', 'Kira-kira dua atau tiga buah ya.', 'ประมาณสองหรือสามอันครับ/ค่ะ'],
      mission: ['だいたい二つか三つぐらいを用意しています。', 'daitai futatsu ka mittsu gurai o youi shite imasu.', 'Biasanya saya siapkan sekitar dua atau tiga buah.', 'ปกติฉันเตรียมไว้ประมาณสองถึงสามอัน'],
      rescue: ['二、三個です。あなたは普段どのくらい必要ですか？', 'ni, sanko desu. anata wa fudan dono kurai hitsuyou desu ka?', 'Dua atau tiga. Kamu biasanya perlu berapa banyak?', 'สองหรือสามอัน แล้วปกติคุณต้องใช้เท่าไหร่เหรอ?'],
    },
    wh_how_feel_day: {
      easy: ['今日はとてもいい一日でしたよ。', 'kyou wa totemo ii ichinichi deshita yo.', 'Hari ini hari yang sangat menyenangkan.', 'วันนี้เป็นวันที่ดีมากเลยครับ/ค่ะ'],
      mission: ['少し忙しかったですが、とても充実した一日でした。', 'sukoshi isogashikatta desu ga, totemo juujitsu shita ichinichi deshita.', 'Agak sibuk tapi hari yang sangat produktif.', 'ค่อนข้างยุ่งนิดหน่อยแต่ก็เป็นวันที่คุ้มค่ามากเลย'],
      rescue: ['とても元気です！あなたの一日はどうでしたか？', 'totemo genki desu! anata no ichinichi wa dou deshita ka?', 'Sangat bersemangat! Bagaimana harimu?', 'ฉันสบายดีมากเลย! แล้ววันของคุณเป็นยังไงบ้าง?'],
    },
    wh_how_method: {
      easy: ['いつも電車を使っています。とても便利ですよ。', 'itsumo densha o tsukatte imasu. totemo benri desu yo.', 'Selalu naik kereta. Sangat praktis lho.', 'ปกติฉันนั่งรถไฟไป สะดวกมากเลย'],
      mission: ['電車で二十分くらいかけて通っています。', 'densha de nijuppun kurai kakete kayotte imasu.', 'Pergi naik kereta memakan waktu sekitar 20 menit.', 'ฉันนั่งรถไฟไป ใช้เวลาเดินทางประมาณยี่สิบนาที'],
      rescue: ['電車で行きます。あなたはどうやって行きますか？', 'densha de ikimasu. anata wa dou yatte ikimasu ka?', 'Naik kereta. Kamu sendiri ke sana bagaimana caranya?', 'ฉันไปโดยรถไฟ แล้วคุณเดินทางไปอย่างไรเหรอ?'],
    },
    wh_where_origin: {
      easy: ['インドネシアから来ました。', 'indoneshia kara kimashita.', 'Aku dari Indonesia.', 'ฉันมาจากประเทศอินโดนีเซีย'],
      mission: ['インドネシアの生まれで、日本が大好きです。', 'indoneshia no umare de, nihon ga daisuki desu.', 'Lahir di Indonesia, dan sangat suka Jepang.', 'ฉันเกิดที่อินโดนีเซีย และชอบประเทศญี่ปุ่นมาก'],
      rescue: ['インドネシアからです。行ったことがありますか？', 'indoneshia kara desu. itta koto ga arimasu ka?', 'Dari Indonesia. Pernahkah kamu ke sana?', 'มาจากอินโดนีเซียครับ/ค่ะ คุณเคยไปเที่ยวที่นั่นไหม?'],
    },
    wh_where_action: {
      easy: ['家の近くの静かなカフェに行きます。', 'ie no chikaku no shizuka na kafe ni ikimasu.', 'Pergi ke kafe tenang dekat rumah.', 'ไปคาเฟ่เงียบๆ แถวบ้านครับ/ค่ะ'],
      mission: ['駅の近くにある落ち着いたお店によく行きますよ。', 'eki no chikaku ni aru ochitsuita omise ni yoku ikimasu yo.', 'Sering pergi ke tempat nyaman dekat stasiun.', 'ฉันมักจะไปร้านบรรยากาศสงบๆ แถวสถานีรถไฟ'],
      rescue: ['家の近くです。あなたは普段どこに行きますか？', 'ie no chikaku desu. anata wa fudan doko ni ikimasu ka?', 'Dekat rumahku. Kalau kamu biasanya ke mana?', 'แถวบ้านฉัน แล้วปกติคุณไปไหนเหรอ?'],
    },
    wh_what_food: {
      easy: ['ホットコーヒーをお願いします。', 'hotto koohii o onegai shimasu.', 'Minta kopi panas, tolong.', 'ขอกาแฟร้อนครับ/ค่ะ'],
      mission: ['アイスラテを一つ、テイクアウトでお願いします。', 'aisu rate o hitotsu, teikuauto de onegai shimasu.', 'Minta satu es latte, dibungkus (takeaway).', 'ขอลาเต้เย็นหนึ่งแก้ว สั่งกลับบ้านครับ/ค่ะ'],
      rescue: ['アイスラテにします。一番人気は何ですか？', 'aisu rate ni shimasu. ichiban ninki wa nan desu ka?', 'Aku pilih es latte. Yang paling populer apa ya?', 'ฉันเอาลาเต้เย็น แล้วเมนูยอดนิยมที่สุดคืออะไรเหรอ?'],
    },
    wh_what_talk: {
      easy: ['最近の出来事について話したいです。', 'saikin no dekigoto ni tsuite hanashitai desu.', 'Aku ingin cerita tentang kejadian belakangan ini.', 'อยากเล่าเรื่องราวที่เกิดขึ้นช่วงนี้ครับ/ค่ะ'],
      mission: ['今週は仕事や勉強が忙しかったので、その話を聞いてほしいです。', 'konshuu wa shigoto ya benkyou ga isogashikatta no de, sono hanashi o kiite hoshii desu.', 'Minggu ini kerjaan dan belajar cukup padat, jadi ingin cerita soal itu.', 'สัปดาห์นี้ทั้งงานและการเรียนยุ่งมาก เลยอยากเล่าเรื่องนี้ให้ฟังครับ/ค่ะ'],
      rescue: ['週末の予定について話しましょう！休みの日は何をしますか？', 'shuumatsu no yotei ni tsuite hanashimashou! yasumi no hi wa nani o shimasu ka?', 'Ayo bahas rencana akhir pekan! Saat hari libur kamu biasanya ngapain?', 'มาคุยเรื่องแผนสุดสัปดาห์กันเถอะ! วันหยุดปกติคุณทำอะไรเหรอ?'],
    },
    wh_what_general: {
      easy: [topic ? `${topic}がとても好きです。` : '新しいことを学ぶのが好きです。', topic ? `${toPhoneticRomaji(topic)} ga totemo suki desu.` : 'atarashii koto o manabu no ga suki desu.', topic ? `Sangat suka "${toPhoneticRomaji(topic)}".` : 'Suka belajar hal-hal baru.', topic ? `ฉันชอบ "${toPhoneticRomaji(topic)}" มากเลย` : 'ฉันชอบเรียนรู้สิ่งใหม่ๆ'],
      mission: [topic ? `一番好きなのは${topic}です。リラックスできますから。` : '会話の練習をするのが一番楽しいですね。', topic ? `ichiban suki na no wa ${toPhoneticRomaji(topic)} desu. rirakkusu dekimasu kara.` : 'kaiwa no renshuu o suru no ga ichiban tanoshii desu ne.', topic ? `Yang paling kusuka "${toPhoneticRomaji(topic)}", karena bikin santai.` : 'Paling menyenangkan melatih percakapan.', topic ? `สิ่งที่ชอบที่สุดคือ "${toPhoneticRomaji(topic)}" เพราะทำให้ผ่อนคลาย` : 'การฝึกสนทนาเป็นสิ่งที่สนุกที่สุดเลย'],
      rescue: ['面白いですね。あなたは何が一番おすすめですか？', 'omoshiroi desu ne. anata wa nani ga ichiban osusume desu ka?', 'Menarik ya. Menurutmu apa yang paling direkomendasikan?', 'น่าสนใจจัง แล้วคุณมีอะไรแนะนำเป็นพิเศษไหม?'],
    },
    wh_why: {
      easy: ['会話の練習になって楽しいからです。', 'kaiwa no renshuu ni natte tanoshii kara desu.', 'Karena menyenangkan melatih percakapan.', 'เพราะได้ฝึกสนทนาแล้วสนุกดีครับ/ค่ะ'],
      mission: ['世界中の人と自然に話せるようになりたいからです。', 'sekaijuu no hito to shizen ni hanaseru you ni naritai kara desu.', 'Karena ingin bisa bicara natural dengan orang sedunia.', 'เพราะฉันอยากพูดคุยกับผู้คนทั่วโลกได้อย่างเป็นธรรมชาติ'],
      rescue: ['将来の役に立つからです。どうしてそう思ったのですか？', 'shourai no yaku ni tatsu kara desu. doushite sou omotta no desu ka?', 'Karena berguna untuk masa depan. Kenapa kamu bertanya?', 'เพราะมันมีประโยชน์ต่ออนาคต ทำไมคุณถึงคิดแบบนั้นเหรอ?'],
    },
    wh_when: {
      easy: ['普段は仕事の後の夜です。', 'fudan wa shigoto no ato no yoru desu.', 'Biasanya malam hari sepulang kerja.', 'ปกติช่วงค่ำหลังเลิกงานครับ/ค่ะ'],
      mission: ['時間がある週末にゆっくりやることが多いですね。', 'jikan ga aru shuumatsu ni yukkuri yaru koto ga ooi desu ne.', 'Sering melakukan santai di akhir pekan saat senggang.', 'ฉันมักจะทำอย่างสบายๆ ในช่วงวันหยุดสุดสัปดาห์'],
      rescue: ['週末が多いです。あなたはいつ頃が一番いいですか？', 'shuumatsu ga ooi desu. anata wa itsugoro ga ichiban ii desu ka?', 'Banyakan akhir pekan. Kalau kamu kapan yang paling pas?', 'ส่วนใหญ่เป็นวันหยุดสุดสัปดาห์ แล้วคุณสะดวกช่วงไหนที่สุดเหรอ?'],
    },
    wh_who: {
      easy: ['学校の友だちと一緒です。', 'gakkou no tomodachi to issho desu.', 'Bersama teman-teman sekolah.', 'ไปกับเพื่อนที่โรงเรียนครับ/ค่ะ'],
      mission: ['仲のいい友だちや同僚と行くことが多いですね。', 'naka no ii tomodachi ya douryou to iku koto ga ooi desu ne.', 'Sering pergi dengan kawan akrab atau rekan kerja.', 'ฉันมักจะไปกับเพื่อนสนิทหรือเพื่อนร่วมงาน'],
      rescue: ['親しい友だちとです。あなたは誰と過ごすことが多いですか？', 'shitashii tomodachi to desu. anata wa dare to sugosu koto ga ooi desu ka?', 'Dengan teman akrab. Kamu biasanya bersama siapa?', 'ไปกับเพื่อนสนิท แล้วปกติคุณมักจะใช้เวลาร่วมกับใครเหรอ?'],
    },
    yesno_are: {
      easy: ['はい、その通りです。', 'hai, sono toori desu.', 'Ya, tepat sekali.', 'ใช่ เป็นไปตามนั้นเลยครับ/ค่ะ'],
      mission: ['はい、順調に進んでいますよ。', 'hai, junchou ni susunde imasu yo.', 'Ya, berjalan lancar kok.', 'ใช่ ทุกอย่างกำลังดำเนินไปด้วยดี'],
      rescue: ['はい、そうです！あなたはどうですか？', 'hai, sou desu! anata wa dou desu ka?', 'Ya, benar! Kalau kamu bagaimana?', 'ใช่เลยครับ/ค่ะ! แล้วคุณล่ะเป็นยังไงบ้าง?'],
    },
    yesno_can: {
      easy: ['はい、大丈夫です、できますよ。', 'hai, daijoubu desu, dekimasu yo.', 'Ya, tidak apa-apa, saya bisa.', 'ใช่ ไม่เป็นไร ทำได้แน่นอนครับ/ค่ะ'],
      mission: ['はい、少し練習したのでできますよ。', 'hai, sukoshi renshuu shita no de dekimasu yo.', 'Ya, karena sudah sedikit latihan, saya bisa.', 'ใช่ เพราะได้ฝึกมาบ้างแล้วเลยพอทำได้ครับ/ค่ะ'],
      rescue: ['できると思います！何かコツはありますか？', 'dekiru to omoimasu! nanika kotsu wa arimasu ka?', 'Kurasa bisa! Ada tips atau kiatnya?', 'คิดว่าทำได้นะ! พอมีเคล็ดลับอะไรแนะนำไหม?'],
    },
    yesno_have: {
      easy: ['はい、前に行ったことがあります。', 'hai, mae ni itta koto ga arimasu.', 'Ya, saya pernah ke sana sebelumnya.', 'ใช่ เคยไปมาก่อนแล้วครับ/ค่ะ'],
      mission: ['はい、以前に体験してとても楽しかったですよ。', 'hai, izen ni taiken shite totemo tanoshikatta desu yo.', 'Ya, dulu pernah mencobanya dan menyenangkan sekali.', 'ใช่ เคยลองเมื่อก่อนและรู้สึกสนุกมากเลย'],
      rescue: ['はい、ありますよ。あなたも試したことがありますか？', 'hai, arimasu yo. anata mo tameshita koto ga arimasu ka?', 'Ya, pernah. Apakah kamu juga pernah mencobanya?', 'ใช่ เคยนะ แล้วคุณเคยลองดูบ้างหรือยัง?'],
    },
    yesno_did: {
      easy: ['はい、最近そうしましたよ。', 'hai, saikin sou shimashita yo.', 'Ya, baru-baru ini saya melakukannya.', 'ใช่ ฉันเพิ่งทำอย่างนั้นไปเมื่อเร็วๆ นี้ครับ/ค่ะ'],
      mission: ['はい、先週行ってみてすごく良かったです。', 'hai, senshuu itte mite sugoku yokatta desu.', 'Ya, minggu lalu saya coba pergi dan bagus sekali.', 'ใช่ สัปดาห์ก่อนฉันลองไปดูแล้วรู้สึกดีมากๆ เลย'],
      rescue: ['はい、そうでした！あなたもどこか行きましたか？', 'hai, sou deshita! anata mo dokoka ikimashita ka?', 'Ya, begitu! Kamu sendiri pergi ke suatu tempat juga?', 'ใช่ เป็นอย่างนั้นเลย! แล้วคุณได้ไปเที่ยวที่ไหนมาบ้างไหม?'],
    },
    yesno_would: {
      easy: ['はい、ぜひお願いしたいです。', 'hai, zehi onegai shitai desu.', 'Ya, tentu saja saya ingin.', 'ใช่ อยากให้เป็นอย่างนั้นมากเลยครับ/ค่ะ'],
      mission: ['はい、とても良さそうですね。ぜひそうしたいです。', 'hai, totemo yosasou desu ne. zehi sou shitai desu.', 'Ya, kedengarannya sangat bagus. Saya pasti ingin.', 'ใช่ ดูดีมากๆ เลย อยากทำแบบนั้นแน่นอนครับ/ค่ะ'],
      rescue: ['ぜひ！その時間でご都合はよろしいですか？', 'zehi! sono jikan de go-tsugou wa yoroshii desu ka?', 'Tentu! Apakah di jam itu kamu ada waktu?', 'ยินดีเลย! แล้วเวลานั้นคุณสะดวกใช่ไหมครับ/ค่ะ?'],
    },
    yesno_do: {
      easy: ['はい、よくそうします。', 'hai, yoku sou shimasu.', 'Ya, sering kali begitu.', 'ใช่ มักจะเป็นอย่างนั้นครับ/ค่ะ'],
      mission: [topic ? `はい、${topic}が大好きです。` : 'はい、とても楽しんでやっていますよ。', topic ? `hai, ${toPhoneticRomaji(topic)} ga daisuki desu.` : 'hai, totemo tanoshinde yatte imasu yo.', topic ? `Ya, aku sangat suka "${toPhoneticRomaji(topic)}".` : 'Ya, aku sangat menikmatinya.', topic ? `ใช่ ฉันชอบ "${toPhoneticRomaji(topic)}" มากเลย` : 'ใช่ ฉันสนุกกับมันมากเลย'],
      rescue: ['はい、そうです！あなたもよくしますか？', 'hai, sou desu! anata mo yoku shimasu ka?', 'Ya, benar! Kamu juga sering melakukannya?', 'ใช่เลย! แล้วคุณทำบ่อยเหมือนกันไหม?'],
    },
    casual_reaction: {
      easy: ['そうなんです！本当に楽しいんですよ。', 'sou nan desu! hontou ni tanoshii n desu yo.', 'Betul sekali! Itu memang seru banget.', 'ใช่เลย! มันสนุกมากจริงๆ นะ'],
      mission: ['ええ、本当にその通りだと思います！とてもワクワクしますね。', 'ee, hontou ni sono toori da to omoimasu! totemo wakuwaku shimasu ne.', 'Ya, aku setuju banget! Rasanya bikin bersemangat sekali.', 'ใช่เลย ฉันเห็นด้วยมากๆ รู้สึกตื่นเต้นสุดๆ เลย'],
      rescue: ['ですよね！あなたもそういうのがお好きですか？', 'desu yo ne! anata mo sou iu no ga osuki desu ka?', 'Iya kan! Kamu juga suka hal seperti itu ya?', 'ใช่ไหมล่ะ! คุณเองก็ชอบอะไรแบบนี้เหมือนกันเหรอ?'],
    },
    coaching_advice: {
      easy: [
        advicePhrase ? `わかりました、これから${advicePhrase}ようにしてみます！` : 'なるほど、そのコツをやってみます！',
        advicePhrase ? toPhoneticRomaji(`わかりました、これから${advicePhrase}ようにしてみます！`) : 'Naruhodo, sono kotsu o yatte mimasu!',
        advicePhrase ? `Baik, mulai sekarang aku coba tips "${toPhoneticRomaji(advicePhrase)}" itu!` : 'Baik, aku coba tips bagus itu sekarang!',
        'เข้าใจแล้ว ฉันจะลองทำตามเคล็ดลับนั้นดูนะ!',
      ],
      mission: [
        'アドバイスありがとうございます！今日から意識して毎日練習してみますね。',
        'Adobaisu arigatou gozaimasu! Kyou kara ishiki shite mainichi renshuu shite mimasu ne.',
        'Terima kasih sarannya! Mulai hari ini aku akan membiasakan latihan itu setiap hari.',
        'ขอบคุณสำหรับคำแนะนำนะ! ตั้งแต่วันนี้ฉันจะตั้งใจฝึกทุกวันเลย',
      ],
      rescue: [
        'なるほど、意識してみます！具体的には毎日どのくらい練習すればいいですか？',
        'Naruhodo, ishiki shite mimasu! Gutaiteki ni wa mainichi dono kurai renshuu sureba ii desu ka?',
        'Begitu ya, akan kuperhatikan! Kira-kira setiap hari sebaiknya berlatih berapa lama?',
        'เข้าใจแล้ว เดี๋ยวจะจำไว้ใช้! ปกติควรฝึกวันละนานแค่ไหนดีครับ/ค่ะ?',
      ],
    },
    greeting: {
      easy: ['こんにちは！よろしくお願いします。', 'konnichiwa! yoroshiku onegai shimasu.', 'Halo! Senang bisa berbincang denganmu.', 'สวัสดี! ยินดีที่ได้คุยกันนะ'],
      mission: ['こんにちは！今日も元気いっぱいですよ。', 'konnichiwa! kyou mo genki ippai desu yo.', 'Halo! Hari ini aku sangat bersemangat.', 'สวัสดี! วันนี้ฉันสดชื่นเต็มที่เลย'],
      rescue: ['こんにちは！調子はいかがですか？', 'konnichiwa! choushi wa ikaga desu ka?', 'Halo! Bagaimana kabarmu?', 'สวัสดี! คุณสบายดีไหมวันนี้?'],
    },
    statement: {
      easy: ['なるほど、よく分かります！', 'naruhodo, yoku wakarimasu!', 'Begitu rupanya, aku sangat paham!', 'อย่างนี้นี่เอง เข้าใจแจ่มแจ้งเลย!'],
      mission: ['それは面白い視点ですね。とても勉強になります。', 'sore wa omoshiroi shiten desu ne. totemo benkyou ni narimasu.', 'Itu sudut pandang yang menarik, banyak belajar darinya.', 'เป็นมุมมองที่น่าสนใจมาก ได้ความรู้เพิ่มขึ้นเลย'],
      rescue: ['そうなんですか？ぜひもっと詳しく聞かせてください。', 'sou nan desu ka? zehi motto kuwashiku kikasete kudasai.', 'Begitukah? Tolong ceritakan lebih detail lagi.', 'อย่างนั้นเหรอ? ช่วยเล่ารายละเอียดให้ฟังหน่อยได้ไหม?'],
    },
  };

  const ZH: Record<CopilotSpeechAct, Tpl> = {
    echo_redemption: {
      easy: [echo, toPhoneticPinyin(echo), `Coba ucapkan: "${toPhoneticPinyin(echo)}"`, `ลองพูดว่า: "${toPhoneticPinyin(echo)}"`],
      mission: [`${echo}，对吧？`, toPhoneticPinyin(`${echo}，对吧？`), `Mengerti: "${toPhoneticPinyin(echo)}"`, `เข้าใจแล้ว: "${toPhoneticPinyin(echo)}"`],
      rescue: [`${echo}。我读得对吗？`, toPhoneticPinyin(`${echo}。我读得对吗？`), `"${toPhoneticPinyin(echo)}". Apakah pengucapanku sudah benar?`, `"${toPhoneticPinyin(echo)}" ฉันอ่านถูกต้องไหม?`],
    },
    clarification_repeat: {
      easy: [
        safeUserEcho || "我再慢慢说一遍吧！",
        safeUserEcho ? toPhoneticPinyin(safeUserEcho) : toPhoneticPinyin("我再慢慢说一遍吧！"),
        safeUserEcho
          ? safeUserTrans?.translationId || `Maksudku: "${toPhoneticPinyin(safeUserEcho)}"`
          : "Biar saya ucapkan sekali lagi pelan-pelan ya!",
        safeUserEcho
          ? safeUserTrans?.translationTh || `ฉันหมายถึง: "${toPhoneticPinyin(safeUserEcho)}"`
          : "เดี๋ยวฉันพูดช้าๆ อีกรอบนะ!",
      ],
      mission: [
        safeUserEcho ? `不好意思，我刚才想说的是：“${safeUserEcho}”。` : "不好意思，我再说得更清楚一点。",
        safeUserEcho
          ? toPhoneticPinyin(`不好意思，我刚才想说的是：“${safeUserEcho}”。`)
          : toPhoneticPinyin("不好意思，我再说得更清楚一点。"),
        safeUserEcho ? `Maaf ya, tadi maksudku: "${toPhoneticPinyin(safeUserEcho)}".` : "Maaf ya, biar kuucapkan lebih jelas sekali lagi.",
        safeUserEcho ? `ขอโทษที เมื่อกี้ฉันหมายถึง: "${toPhoneticPinyin(safeUserEcho)}"` : "ขอโทษที เดี๋ยวฉันพูดให้ชัดขึ้นอีกครั้งนะ",
      ],
      rescue: [
        "现在能听清楚了吗？我们继续聊吧！",
        toPhoneticPinyin("现在能听清楚了吗？我们继续聊吧！"),
        "Sekarang sudah terdengar jelas? Ayo kita lanjut ngobrol!",
        "ตอนนี้ได้ยินชัดเจนไหม? มาคุยกันต่อนะ!",
      ],
    },
    whiteboard_offer: {
      easy: [
        '我们先继续聊天吧！',
        toPhoneticPinyin('我们先继续聊天吧！'),
        'Kita lanjut ngobrol dulu saja!',
        'เราคุยกันต่อก่อนดีกว่าครับ/ค่ะ!',
      ],
      mission: [
        '好的，请用白板给我详细讲一下吧！',
        toPhoneticPinyin('好的，请用白板给我详细讲一下吧！'),
        'Boleh, tolong jelaskan detailnya di papan tulis!',
        'ได้เลย ช่วยอธิบายละเอียดๆ บนกระดานหน่อยนะ!',
      ],
      rescue: [
        '我先把正确的句子重说一遍可以吗？',
        toPhoneticPinyin('我先把正确的句子重说一遍可以吗？'),
        'Boleh aku ulangi dulu kalimat yang benar sekali lagi?',
        'ขอฉันลองพูดทวนประโยคที่ถูกต้องก่อนได้ไหม?',
      ],
    },
    grammar_trouble_check: {
      easy: [
        '中文的声调和语序对我来说还有点难。',
        toPhoneticPinyin('中文的声调和语序对我来说还有点难。'),
        'Nada dan urutan kata Mandarin masih agak sulit buatku.',
        'วรรณยุกต์และลำดับคำภาษาจีนยังยากสำหรับฉันนิดหน่อย',
      ],
      mission: [
        '说快的时候，我经常把时间词和地点词的位置放错。',
        toPhoneticPinyin('说快的时候，我经常把时间词和地点词的位置放错。'),
        'Saat bicara cepat, aku sering salah menaruh posisi keterangan waktu dan tempat.',
        'เวลาพูดเร็วๆ ฉันมักวางตำแหน่งคำบอกเวลาและสถานที่สลับกัน',
      ],
      rescue: [
        '量词和声调最让我头疼。我们可以边聊天边练吗？',
        toPhoneticPinyin('量词和声调最让我头疼。我们可以边聊天边练吗？'),
        'Kata penggolong dan nada paling bikin pusing. Bisa kita latih sambil ngobrol?',
        'คำลักษณนามและวรรณยุกต์ยากสุดเลย เราฝึกไปพร้อมกับคุยกันได้ไหม?',
      ],
    },
    wh_whats_new: {
      easy: [
        '最近就是忙着学习和处理日常的事情！',
        toPhoneticPinyin('最近就是忙着学习和处理日常的事情！'),
        'Belakangan ini cuma sibuk belajar dan urusan sehari-hari!',
        'ช่วงนี้ก็ยุ่งกับการเรียนและธุระประจำวันครับ/ค่ะ!',
      ],
      mission: [
        '挺不错的！昨天我和好朋友一起去咖啡馆喝了冰拿铁。',
        toPhoneticPinyin('挺不错的！昨天我和好朋友一起去咖啡馆喝了冰拿铁。'),
        'Cukup baik! Kemarin aku pergi ke kafe minum es latte bareng sahabatku.',
        'ดีเลย! เมื่อวานฉันไปร้านกาแฟดื่มลาเต้เย็นกับเพื่อนสนิทมา',
      ],
      rescue: [
        '这周一切都很顺利。你最近忙些什么呢？',
        toPhoneticPinyin('这周一切都很顺利。你最近忙些什么呢？'),
        'Minggu ini semuanya lancar. Kamu sendiri belakangan sibuk apa?',
        'สัปดาห์นี้ทุกอย่างราบรื่นดี แล้วช่วงนี้คุณยุ่งเรื่องอะไรอยู่บ้าง?',
      ],
    },
    readiness_continue: {
      easy: [
        '我准备好了，我们继续聊吧！',
        toPhoneticPinyin('我准备好了，我们继续聊吧！'),
        'Aku sudah siap, ayo kita lanjut ngobrol!',
        'ฉันพร้อมแล้ว มาคุยกันต่อเถอะ!',
      ],
      mission: [
        '当然准备好了！我想多练习自然流畅的口语。',
        toPhoneticPinyin('当然准备好了！我想多练习自然流畅的口语。'),
        'Tentu siap! Aku ingin banyak latihan bicara yang alami dan lancar.',
        'พร้อมแน่นอน! ฉันอยากฝึกพูดให้คล่องและเป็นธรรมชาติมากขึ้น',
      ],
      rescue: [
        '完全准备好了！接下来我们聊什么话题？',
        toPhoneticPinyin('完全准备好了！接下来我们聊什么话题？'),
        'Siap banget! Berikutnya kita mau ngobrolin topik apa?',
        'พร้อมเต็มที่เลย! หัวข้อต่อไปเราจะคุยเรื่องอะไรกันดี?',
      ],
    },
    wh_what_past_action: {
      easy: [
        "今天我休息了一会儿，还复习了口语。",
        "Jīntiān wǒ xiūxi le yíhuìr, hái fùxí le kǒuyǔ.",
        "Hari ini aku istirahat sebentar, lalu mengulang latihan bicara.",
        "วันนี้ฉันพักผ่อนนิดหน่อย แล้วก็ทบทวนการพูดด้วยครับ/ค่ะ",
      ],
      mission: [
        "我忙完手头的事，出去散了会儿步，还做了晚饭。",
        "Wǒ mángwán shǒutóu de shì, chūqù sàn le huìr bù, hái zuò le wǎnfàn.",
        "Setelah menyelesaikan pekerjaan, aku jalan santai sebentar lalu masak makan malam.",
        "พอทำธุระเสร็จ ฉันก็ออกไปเดินเล่นสักพักแล้วก็ทำอาหารเย็นครับ/ค่ะ",
      ],
      rescue: [
        "我就处理了点日常事情，顺便听听音乐。你今天呢？",
        "Wǒ jiù chǔlǐ le diǎn rìcháng shìqing, shùnbiàn tīngting yīnyuè. Nǐ jīntiān ne?",
        "Aku cuma urus hal-hal harian sambil dengar musik. Kalau kamu hari ini gimana?",
        "ฉันแค่จัดการธุระประจำวันนิดหน่อยแล้วก็ฟังเพลงเพลินๆ แล้ววันนี้คุณล่ะครับ/ค่ะ?",
      ],
    },
    wh_what_action: {
      easy: [
        "我现在在家里休息呢。",
        "Wǒ xiànzài zài jiālǐ xiūxi ne.",
        "Sekarang aku lagi istirahat di rumah.",
        "ตอนนี้ฉันพักผ่อนอยู่ที่บ้านครับ/ค่ะ",
      ],
      mission: [
        "我正在看一部电影，顺便放松一下。",
        "Wǒ zhèngzài kàn yí bù diànyǐng, shùnbiàn fàngsōng yíxià.",
        "Aku lagi nonton film sambil santai.",
        "ฉันกำลังดูหนังและพักผ่อนอยู่",
      ],
      rescue: [
        "在家里休息。老师您在忙些什么呢？",
        "Zài jiālǐ xiūxi. Lǎoshī nín zài máng xiē shénme ne?",
        "Lagi santai di rumah. Kalau Laoshi lagi sibuk apa?",
        "พักผ่อนอยู่บ้าน แล้วคุณครูกำลังทำอะไรอยู่เหรอครับ/ค่ะ?",
      ],
    },
    invitation: {
      easy: ['好啊，我们一起去吧！', 'Hǎo a, wǒmen yīqǐ qù ba!', 'Boleh, ayo kita pergi sama-sama!', 'ดีเลย ไปด้วยกันเถอะ!'],
      mission: ['太好了！我这几天正好有空呢。', 'Tài hǎo le! Wǒ zhè jǐ tiān zhènghǎo yǒu kòng ne.', 'Bagus sekali! Beberapa hari ini aku lagi luang.', 'ยอดไปเลย! ช่วงสองสามวันนี้ฉันว่างพอดี'],
      rescue: ['好主意！你打算什么时候去呢？', 'Hǎo zhǔyì! Nǐ dǎsuàn shénme shíhòu qù ne?', 'Ide bagus! Kamu rencana kapan perginya?', 'ความคิดดีเลย! คุณตั้งใจจะไปตอนไหนเหรอ?'],
    },
    choice: {
      easy: [chosenOpt ? `我要${chosenOpt}，谢谢。` : '我选第一个吧。', chosenOpt ? `Wǒ yào ${toPhoneticPinyin(chosenOpt)}, xièxie.` : 'Wǒ xuǎn dì yī gè ba.', chosenOpt ? `Saya mau ${toPhoneticPinyin(chosenOpt)}, terima kasih.` : 'Saya pilih yang pertama saja.', chosenOpt ? `ขอเป็น${toPhoneticPinyin(chosenOpt)} ขอบคุณครับ/ค่ะ` : 'ขอเลือกอันแรกครับ/ค่ะ'],
      mission: [chosenOpt ? `我更喜欢${chosenOpt}，感觉味道很不错。` : '我选第一个，感觉挺好的。', chosenOpt ? `Wǒ gèng xǐhuān ${toPhoneticPinyin(chosenOpt)}, gǎnjué wèidào hěn bùcuò.` : 'Wǒ xuǎn dì yī gè, gǎnjué tǐng hǎo de.', chosenOpt ? `Aku lebih suka ${toPhoneticPinyin(chosenOpt)}, rasanya enak.` : 'Aku pilih yang pertama, rasanya oke.', chosenOpt ? `ฉันชอบ${toPhoneticPinyin(chosenOpt)}มากกว่า รู้สึกว่ารสชาติดีเลย` : 'ฉันเลือกอันแรก รู้สึกว่าน่าจะดี'],
      rescue: ['这两个都不错，你平时更喜欢哪一个？', 'Zhè liǎng gè dōu bùcuò, nǐ píngshí gèng xǐhuān nǎ yī gè?', 'Dua-duanya oke, kamu biasanya lebih suka yang mana?', 'ทั้งสองอย่างดูดีทั้งคู่เลย คุณชอบอันไหนมากกว่าเหรอ?'],
    },
    wh_how_long: {
      easy: ['大概有两年左右了。', 'Dàgài yǒu liǎng nián zuǒyòu le.', 'Kira-kira sudah dua tahun.', 'ประมาณสองปีแล้วครับ/ค่ะ'],
      mission: ['我已经学了大概两年了，感觉挺有收获的。', 'Wǒ yǐjīng xué le dàgài liǎng nián le, gǎnjué tǐng yǒu shōuhuò de.', 'Aku sudah belajar sekitar dua tahun, terasa banyak hasilnya.', 'ฉันเรียนมาประมาณสองปีแล้ว รู้สึกว่าได้อะไรเยอะเลย'],
      rescue: ['差不多两年了。你接触这个有多长时间了？', 'Chàbùduō liǎng nián le. Nǐ jiēchù zhè gè yǒu duō cháng shíjiān le?', 'Kurang lebih dua tahun. Kamu sudah berapa lama berkecimpung di hal ini?', 'เกือบสองปีแล้ว แล้วคุณสัมผัสกับสิ่งนี้มานานแค่ไหนแล้วเหรอ?'],
    },
    wh_how_often: {
      easy: ['大概一周两三次吧。', 'Dàgài yī zhōu liǎng sān cì ba.', 'Kira-kira seminggu dua atau tiga kali.', 'ประมาณสัปดาห์ละสองถึงสามครั้งครับ/ค่ะ'],
      mission: ['我一般一周去两到三次，尽量保持习惯。', 'Wǒ yībān yī zhōu qù liǎng dào sān cì, jǐnliàng bǎochí xíguàn.', 'Biasanya seminggu 2-3 kali, menjaga kebiasaan.', 'ปกติฉันพยายามไปสัปดาห์ละสองถึงสามครั้งเพื่อรักษาความเคยชิน'],
      rescue: ['差不多一周两三次。你一般多久去一次？', 'Chàbùduō yī zhōu liǎng sān cì. Nǐ yībān duōjiǔ qù yī cì?', 'Sekitar seminggu 2-3 kali. Kamu biasanya seberapa sering?', 'ประมาณสัปดาห์ละสองถึงสามครั้ง แล้วคุณไปบ่อยแค่ไหนเหรอ?'],
    },
    wh_how_many: {
      easy: ['大概两三个左右。', 'Dàgài liǎng sān gè zuǒyòu.', 'Kira-kira dua atau tiga buah.', 'ประมาณสองหรือสามอันครับ/ค่ะ'],
      mission: ['一般准备两三个就差不多够用了。', 'Yībān zhǔnbèi liǎng sān gè jiù chàbùduō gòuyòng le.', 'Biasanya siapkan 2-3 buah sudah cukup.', 'ปกติเตรียมไว้สองถึงสามอันก็เพียงพอแล้ว'],
      rescue: ['大概两三个吧。你一般需要多少？', 'Dàgài liǎng sān gè ba. Nǐ yībān xūyào duōshǎo?', 'Kira-kira dua atau tiga. Kamu biasanya perlu berapa?', 'ประมาณสองถึงสามอัน แล้วปกติคุณต้องใช้เท่าไหร่เหรอ?'],
    },
    wh_how_feel_day: {
      easy: ['我今天过得挺充实的，谢谢！', 'Wǒ jīntiān guò de tǐng chōngshí de, xièxie!', 'Hariku sangat memuaskan, terima kasih!', 'วันนี้ของฉันรู้สึกมีคุณค่ามาก ขอบคุณนะ!'],
      mission: ['今天稍微有点忙，不过整体挺顺利的。', 'Jīntiān shāowēi yǒudiǎn máng, bùguò zhěngtǐ tǐng shùnlì de.', 'Hari ini agak sibuk, tapi keseluruhannya lancar.', 'วันนี้ค่อนข้างยุ่งนิดหน่อย แต่โดยรวมราบรื่นดีมาก'],
      rescue: ['挺好的！你今天过得怎么样？', 'Tǐng hǎo de! Nǐ jīntiān guò de zěnmeyàng?', 'Cukup baik! Bagaimana harimu hari ini?', 'ดีมากเลย! แล้ววันนี้ของคุณเป็นอย่างไรบ้าง?'],
    },
    wh_how_method: {
      easy: ['我平时坐地铁去，挺方便的。', 'Wǒ píngshí zuò dìtiě qù, tǐng fāngbiàn de.', 'Biasanya naik kereta bawah tanah, praktis sekali.', 'ปกติฉันนั่งรถไฟใต้ดินไป สะดวกมากเลย'],
      mission: ['我一般坐地铁，大概二十分钟就能到。', 'Wǒ yībān zuò dìtiě, dàgài èrshí fēnzhōng jiù néng dào.', 'Biasanya naik kereta bawah tanah, sekitar 20 menit sampai.', 'ปกติฉันนั่งรถไฟใต้ดิน ประมาณยี่สิบนาทีก็ถึงแล้ว'],
      rescue: ['我坐地铁去。你平时是怎么过去的？', 'Wǒ zuò dìtiě qù. Nǐ píngshí shì zěnme guòqù de?', 'Naik kereta bawah tanah. Kamu sendiri biasanya ke sana naik apa?', 'ฉันนั่งรถไฟใต้ดินไป แล้วปกติคุณเดินทางไปอย่างไรเหรอ?'],
    },
    wh_where_origin: {
      easy: ['我来自印度尼西亚。', 'Wǒ láizì Yìndùníxīyà.', 'Saya berasal dari Indonesia.', 'ฉันมาจากประเทศอินโดนีเซีย'],
      mission: ['我是在印度尼西亚出生长大的。', 'Wǒ shì zài Yìndùníxīyà chūshēng zhǎngdà de.', 'Saya lahir dan besar di Indonesia.', 'ฉันเกิดและเติบโตที่ประเทศอินโดนีเซีย'],
      rescue: ['我是印尼人。你以前去过那里吗？', 'Wǒ shì Yìnní rén. Nǐ yǐqián qù guò nàlǐ ma?', 'Saya orang Indonesia. Apakah kamu pernah ke sana sebelumnya?', 'ฉันเป็นคนอินโดนีเซีย คุณเคยไปที่นั่นมาก่อนไหม?'],
    },
    wh_where_action: {
      easy: ['我平时常去家附近的一家小店。', 'Wǒ píngshí cháng qù jiā fùjìn de yī jiā xiǎodiàn.', 'Biasanya ke toko kecil dekat rumah.', 'ปกติฉันชอบไปร้านเล็กๆ แถวบ้าน'],
      mission: ['我喜欢去市中心一家挺舒服的咖啡馆坐坐。', 'Wǒ xǐhuān qù shì zhōngxīn yī jiā tǐng shūfú de kāfēiguǎn zuòzuò.', 'Aku suka duduk di kafe nyaman di pusat kota.', 'ฉันชอบไปนั่งคาเฟ่สบายๆ แถวใจกลางเมือง'],
      rescue: ['就在我家附近。你平时最喜欢去哪里？', 'Jiù zài wǒ jiā fùjìn. Nǐ píngshí zuì xǐhuān qù nǎlǐ?', 'Di dekat rumahku. Kamu sendiri paling suka ke mana?', 'อยู่ใกล้บ้านฉันเลย แล้วปกติคุณชอบไปที่ไหนที่สุดเหรอ?'],
    },
    wh_what_food: {
      easy: ['我要一杯热咖啡，谢谢。', 'Wǒ yào yī bēi rè kāfēi, xièxie.', 'Saya mau secangkir kopi panas, terima kasih.', 'ขอเป็นกาแฟร้อนหนึ่งแก้ว ขอบคุณครับ/ค่ะ'],
      mission: ['我要一杯冰拿铁，少糖少冰，谢谢。', 'Wǒ yào yī bēi bīng nátiě, shǎo táng shǎo bīng, xièxie.', 'Saya mau es latte, sedikit gula sedikit es, terima kasih.', 'ขอลาเต้เย็น หวานน้อยน้ำแข็งน้อย ขอบคุณครับ/ค่ะ'],
      rescue: ['我点一杯冰拿铁。你们这里最受欢迎的是什么？', 'Wǒ diǎn yī bēi bīng nátiě. Nǐmen zhèlǐ zuì shòu huānyíng de shì shénme?', 'Aku pesan es latte. Yang paling laris di sini apa ya?', 'ฉันสั่งลาเต้เย็นแก้วหนึ่ง แล้วที่นี่อะไรขายดีที่สุดเหรอ?'],
    },
    wh_what_talk: {
      easy: ['我想聊聊我最近的日常生活。', 'Wǒ xiǎng liáoliao wǒ zuìjìn de rìcháng shēnghuó.', 'Aku ingin ngobrol soal keseharianku belakangan ini.', 'ฉันอยากคุยเรื่องชีวิตประจำวันช่วงนี้ครับ/ค่ะ'],
      mission: ['这周我过得挺忙的，想用中文跟你分享一下。', 'Zhè zhōu wǒ guò de tǐng máng de, xiǎng yòng Zhōngwén gēn nǐ fēnxiǎng yīxià.', 'Minggu ini aku cukup sibuk, ingin menceritakannya pakai bahasa Mandarin.', 'สัปดาห์นี้ฉันยุ่งมาก อยากลองเล่าให้คุณฟังเป็นภาษาจีนดู'],
      rescue: ['我们聊聊周末的安排吧！你周末一般喜欢做什么？', 'Wǒmen liáoliao zhōumò de ānpái ba! Nǐ zhōumò yībān xǐhuān zuò shénme?', 'Ayo ngobrol soal rencana akhir pekan! Kamu biasanya suka ngapain saat akhir pekan?', 'มาคุยเรื่องแผนวันหยุดสุดสัปดาห์กันเถอะ! ปกติวันเสาร์อาทิตย์คุณชอบทำอะไรเหรอ?'],
    },
    wh_what_general: {
      easy: [topic ? `我挺喜欢${topic}的。` : '我挺喜欢学新东西的。', topic ? `Wǒ tǐng xǐhuān ${toPhoneticPinyin(topic)} de.` : 'Wǒ tǐng xǐhuān xué xīn dōngxi de.', topic ? `Aku suka sekali "${toPhoneticPinyin(topic)}".` : 'Aku suka belajar hal baru.', topic ? `ฉันชอบ "${toPhoneticPinyin(topic)}" มากเลย` : 'ฉันชอบเรียนรู้สิ่งใหม่ๆ'],
      mission: [topic ? `我最喜欢的就是${topic}，能让我放松下来。` : '平时最喜欢练练口语，很有成就感。', topic ? `Wǒ zuì xǐhuān de jiù shì ${toPhoneticPinyin(topic)}, néng ràng wǒ fàngsōng xiàlái.` : 'Píngshí zuì xǐhuān liànlian kǒuyǔ, hěn yǒu chéngjiùgǎn.', topic ? `Yang paling kusuka adalah "${toPhoneticPinyin(topic)}", bisa bikin rileks.` : 'Paling suka melatih percakapan, sangat memuaskan.', topic ? `สิ่งที่ฉันชอบที่สุดคือ "${toPhoneticPinyin(topic)}" เพราะทำให้ผ่อนคลาย` : 'ปกติชอบฝึกสนทนา รู้สึกว่าคุ้มค่ามากเลย'],
      rescue: ['这个挺有意思的。你平时最推荐什么？', 'Zhè gè tǐng yǒu yìsi de. Nǐ píngshí zuì tuījiàn shénme?', 'Menarik ya. Kalau kamu paling rekomendasikan apa?', 'น่าสนใจดีจัง แล้วปกติคุณแนะนำอะไรที่สุดเหรอ?'],
    },
    wh_why: {
      easy: ['因为这样能锻炼我的口语表达能力。', 'Yīnwèi zhèyàng néng duànliàn wǒ de kǒuyǔ biǎodá nénglì.', 'Karena ini melatih kemampuan bicaraku.', 'เพราะช่วยให้ฉันฝึกทักษะการพูดได้ดีขึ้น'],
      mission: ['因为我想更自然地跟不同国家的人交流。', 'Yīnwèi wǒ xiǎng gèng zìrán de gēn bùtóng guójiā de rén jiāoliú.', 'Karena ingin bisa ngobrol natural dengan orang berbagai negara.', 'เพราะฉันอยากพูดคุยกับผู้คนจากประเทศต่างๆ ได้อย่างเป็นธรรมชาติ'],
      rescue: ['因为这对我的未来很有帮助。你为什么这么问呢？', 'Yīnwèi zhè duì wǒ de wèilái hěn yǒu bāngzhù. Nǐ wèishénme zhème wèn ne?', 'Karena ini sangat membantu masa depanku. Kenapa kamu bertanya?', 'เพราะมันมีประโยชน์มากต่ออนาคตของฉัน ทำไมคุณถึงถามเหรอ?'],
    },
    wh_when: {
      easy: ['一般是下班之后的晚上。', 'Yībān shì xiàbān zhīhòu de wǎnshàng.', 'Biasanya malam hari setelah jam kerja.', 'ปกติช่วงค่ำหลังเลิกงานครับ/ค่ะ'],
      mission: ['我更喜欢周末有空的时候静下心来做。', 'Wǒ gèng xǐhuān zhōumò yǒu kòng de shíhòu jìng xià xīn lái zuò.', 'Lebih suka saat senggang di akhir pekan.', 'ฉันชอบทำช่วงวันหยุดสุดสัปดาห์ตอนมีเวลาว่าง'],
      rescue: ['大多数是在周末。你一般什么时候最方便？', 'Dàduōshù shì zài zhōumò. Nǐ yībān shénme shíhòu zuì fāngbiàn?', 'Kebanyakan saat akhir pekan. Kamu sendiri kapan paling senggang?', 'ส่วนใหญ่จะเป็นช่วงวันหยุด แล้วคุณสะดวกช่วงไหนที่สุดเหรอ?'],
    },
    wh_who: {
      easy: ['一般是和朋友或者同学一起。', 'Yībān shì hé péngyǒu huòzhě tóngxué yīqǐ.', 'Biasanya bersama teman atau rekan sekelas.', 'ปกติไปกับเพื่อนหรือเพื่อนร่วมชั้นครับ/ค่ะ'],
      mission: ['我经常和学校里关系挺好的朋友一块儿去。', 'Wǒ jīngcháng hé xuéxiào lǐ guānxì tǐng hǎo de péngyǒu yīkuàir qù.', 'Sering pergi dengan kawan akrab di sekolah.', 'ฉันมักจะไปกับเพื่อนสนิทที่โรงเรียน'],
      rescue: ['和我最好的朋友一起。你平时一般跟谁在一起？', 'Hé wǒ zuì hǎo de péngyǒu yīqǐ. Nǐ píngshí yībān gēn shéi zài yīqǐ?', 'Bersama sahabat terbaikku. Kamu sendiri biasanya kumpul sama siapa?', 'ไปกับเพื่อนสนิท แล้วปกติคุณชอบอยู่กับใครเหรอ?'],
    },
    yesno_are: {
      easy: ['是的，确实是这样。', 'Shì de, quèshí shì zhèyàng.', 'Ya, memang begitu.', 'ใช่ เป็นอย่างนั้นจริงๆ ครับ/ค่ะ'],
      mission: ['是的，目前一切都挺顺利的。', 'Shì de, mùqián yīqiè dōu tǐng shùnlì de.', 'Ya, saat ini semuanya berjalan lancar.', 'ใช่ ตอนนี้ทุกอย่างราบรื่นดีเลย'],
      rescue: ['是的！你今天也过得挺顺心的吗？', 'Shì de! Nǐ jīntiān yě guò de tǐng shùnxīn de ma?', 'Ya! Apakah harimu hari ini juga lancar menyenangkan?', 'ใช่เลย! วันนี้ของคุณราบรื่นดีเหมือนกันไหม?'],
    },
    yesno_can: {
      easy: ['没问题，我可以做到。', 'Méi wèntí, wǒ kěyǐ zuò dào.', 'Tidak masalah, saya bisa melakukannya.', 'ไม่มีปัญหา ฉันทำได้ครับ/ค่ะ'],
      mission: ['可以的，我之前稍微练习过这个。', 'Kěyǐ de, wǒ zhīqián shāowēi liànxí guò zhè gè.', 'Bisa kok, sebelumnya saya sudah sempat melatih ini.', 'ทำได้นะ ก่อนหน้านี้ฉันเคยฝึกเรื่องนี้มาบ้าง'],
      rescue: ['我想我可以！你有什么好建议吗？', 'Wǒ xiǎng wǒ kěyǐ! Nǐ yǒu shénme hǎo jiànyì ma?', 'Kurasa bisa! Kamu punya saran yang bagus?', 'ฉันคิดว่าทำได้นะ! คุณมีคำแนะนำดีๆ บ้างไหม?'],
    },
    yesno_have: {
      easy: ['有的，我之前尝试过。', 'Yǒu de, wǒ zhīqián chángshì guò.', 'Pernah, saya sudah pernah mencobanya.', 'เคยครับ/ค่ะ ฉันเคยลองมาก่อนแล้ว'],
      mission: ['有的，我之前去过一次，感觉印象很深。', 'Yǒu de, wǒ zhīqián qù guò yī cì, gǎnjué yìnxiàng hěn shēn.', 'Pernah, dulu pernah ke sana sekali dan sangat berkesan.', 'เคยนะ ฉันเคยไปครั้งหนึ่ง รู้สึกประทับใจมาก'],
      rescue: ['去过一次呢。你之前有去体验过吗？', 'Qù guò yī cì ne. Nǐ zhīqián yǒu qù tǐyàn guò ma?', 'Pernah sekali. Kamu sebelumnya sudah pernah mengalaminya?', 'เคยไปครั้งหนึ่ง แล้วก่อนหน้านี้คุณเคยไปสัมผัสดูไหม?'],
    },
    yesno_did: {
      easy: ['是的，我最近刚去过。', 'Shì de, wǒ zuìjìn gāng qù guò.', 'Ya, saya baru saja pergi baru-baru ini.', 'ใช่ ฉันเพิ่งไปมาเมื่อเร็วๆ นี้เองครับ/ค่ะ'],
      mission: ['对呀，我上周去了一趟，感觉特别棒。', 'Duì ya, wǒ shàng zhōu qù le yī tàng, gǎnjué tèbié bàng.', 'Betul, saya pergi minggu lalu dan rasanya mantap sekali.', 'ใช่เลย สัปดาห์ก่อนฉันไปมา รู้สึกสุดยอดมาก'],
      rescue: ['是的！你上周末过得也挺精彩吗？', 'Shì de! Nǐ shàng zhōumò guò de yě tǐng jīngcǎi ma?', 'Ya! Apakah akhir pekanmu juga seru?', 'ใช่เลย! แล้วสุดสัปดาห์ที่ผ่านมาของคุณสนุกสนานดีเหมือนกันไหม?'],
    },
    yesno_would: {
      easy: ['好的，我非常愿意。', 'Hǎo de, wǒ fēicháng yuànyì.', 'Baik, saya sangat bersedia.', 'ดีเลย ฉันยินดีเป็นอย่างยิ่งครับ/ค่ะ'],
      mission: ['太好了，听起来是一个非常好的提议。', 'Tài hǎo le, tīng qǐlái shì yī gè fēicháng hǎo de tíyì.', 'Mantap, kedengarannya usulan yang sangat bagus.', 'ยอดไปเลย ฟังดูเป็นข้อเสนอที่ยอดเยี่ยมมาก'],
      rescue: ['我挺乐意的！那个时间你方便吗？', 'Wǒ tǐng lèyì de! Nà gè shíjiān nǐ fāngbiàn ma?', 'Saya senang sekali! Apakah di waktu itu kamu senggang?', 'ฉันยินดีเลยนะ! แล้วเวลานั้นคุณสะดวกไหม?'],
    },
    yesno_do: {
      easy: ['是的，我挺喜欢的。', 'Shì de, wǒ tǐng xǐhuān de.', 'Ya, saya menyukainya.', 'ใช่ ฉันชอบสิ่งนี้ครับ/ค่ะ'],
      mission: [topic ? `是的，我非常喜欢${topic}。` : '是的，我觉得这非常有意思。', topic ? `Shì de, wǒ fēicháng xǐhuān ${toPhoneticPinyin(topic)}.` : 'Shì de, wǒ juéde zhè fēicháng yǒu yìsi.', topic ? `Ya, saya sangat suka "${toPhoneticPinyin(topic)}".` : 'Ya, kurasa ini sangat menarik.', topic ? `ใช่ ฉันชอบ "${toPhoneticPinyin(topic)}" มากเลย` : 'ใช่ ฉันคิดว่าสิ่งนี้น่าสนใจมาก'],
      rescue: ['是的！你平时也喜欢这个吗？', 'Shì de! Nǐ píngshí yě xǐhuān zhè gè ma?', 'Ya! Kamu sendiri biasanya suka ini juga?', 'ใช่เลย! แล้วปกติคุณชอบสิ่งนี้เหมือนกันไหม?'],
    },
    casual_reaction: {
      easy: ['是呀，真的特别棒！', 'Shì ya, zhēn de tèbié bàng!', 'Iya banget, beneran seru!', 'ใช่เลย ดีมากๆ จริงๆ!'],
      mission: ['没错！我也觉得这样特别开心，特别放松。', 'Méicuò! Wǒ yě juéde zhèyàng tèbié kāixīn, tèbié fàngsōng.', 'Betul! Aku juga merasa itu sangat seru dan bikin rileks.', 'ถูกต้องเลย! ฉันก็รู้สึกว่ามันสนุกและผ่อนคลายมากจริงๆ'],
      rescue: ['对吧！你平时也喜欢这样的安排吗？', 'Duì ba! Nǐ píngshí yě xǐhuān zhèyàng de ānpái ma?', 'Iya kan! Kamu juga suka hal seperti ini ya?', 'ใช่ไหมล่ะ! ปกติคุณชอบอะไรแบบนี้เหมือนกันไหม?'],
    },
    coaching_advice: {
      easy: [
        advicePhrase ? `好的，我试试${advicePhrase}！` : '好的，我这就照这个方法来练！',
        advicePhrase ? toPhoneticPinyin(`好的，我试试${advicePhrase}！`) : 'Hǎo de, wǒ zhè jiù zhào zhè gè fāngfǎ lái liàn!',
        advicePhrase ? `Baik, aku akan coba tips "${toPhoneticPinyin(advicePhrase)}" ini!` : 'Baik, aku akan langsung berlatih dengan cara itu!',
        'โอเค เดี๋ยวฉันจะลองฝึกตามวิธีนี้ดูนะ!',
      ],
      mission: [
        '谢谢您的建议！从今天起我会每天坚持按这个方法练习。',
        'Xièxie nín de jiànyì! Cóng jīntiān qǐ wǒ huì měi tiān jiānchí àn zhè gè fāngfǎ liànxí.',
        'Terima kasih sarannya! Mulai hari ini aku akan konsisten berlatih dengan metode itu setiap hari.',
        'ขอบคุณสำหรับคำแนะนำนะ! ตั้งแต่วันนี้ฉันจะฝึกตามวิธีนี้ทุกวันเลย',
      ],
      rescue: [
        '明白了！您觉得我每天花多少时间这样练习最合适？',
        'Míngbái le! Nín juéde wǒ měi tiān huā duōshǎo shíjiān zhèyàng liànxí zuì héshì?',
        'Mengerti! Menurutmu berapa menit sehari yang pas untuk melatih cara ini?',
        'เข้าใจแล้ว! คุณคิดว่าฉันควรฝึกวิธีนี้วันละกี่นาทีถึงจะดีที่สุด?',
      ],
    },
    greeting: {
      easy: ['你好！今天很高兴跟你聊天。', 'Nǐ hǎo! Jīntiān hěn gāoxìng gēn nǐ liáotiān.', 'Halo! Senang bisa mengobrol denganmu hari ini.', 'สวัสดี! วันนี้ยินดีที่ได้คุยกับคุณนะ'],
      mission: ['你好呀！我今天状态挺不错的，准备好练习了。', 'Nǐ hǎo ya! Wǒ jīntiān zhuàngtài tǐng bùcuò de, zhǔnbèi hǎo liànxí le.', 'Halo! Keadaanku prima hari ini, siap berlatih.', 'สวัสดี! วันนี้ฉันรู้สึกดีมาก พร้อมฝึกแล้ว'],
      rescue: ['你好！你今天过得怎么样？', 'Nǐ hǎo! Nǐ jīntiān guò de zěnmeyàng?', 'Halo! Bagaimana kabarmu hari ini?', 'สวัสดี! วันนี้ของคุณเป็นอย่างไรบ้าง?'],
    },
    statement: {
      easy: ['原来是这样，确实很有道理！', 'Yuánlái shì zhèyàng, quèshí hěn yǒu dàolǐ!', 'Begitu rupanya, memang sangat masuk akal!', 'อย่างนี้นี่เอง ฟังดูสมเหตุสมผลจริงๆ!'],
      mission: ['这个观点挺有意思的，我之前还真没这么想过。', 'Zhè gè guāndiǎn tǐng yǒu yìsi de, wǒ zhīqián hái zhēn méi zhème xiǎng guò.', 'Sudut pandang yang menarik, saya belum pernah terpikir begitu.', 'มุมมองนี้น่าสนใจมาก ฉันไม่เคยคิดแบบนี้มาก่อนเลย'],
      rescue: ['真的吗？能跟我多分享一些细节吗？', 'Zhēn de ma? Néng gēn wǒ duō fēnxiǎng yīxiē xìjié ma?', 'Benarkah? Bisakah berbagi lebih banyak detail denganku?', 'จริงเหรอ? คุณช่วยเล่ารายละเอียดเพิ่มเติมให้ฟังหน่อยได้ไหม?'],
    },
  };

  const table = params.targetLang === 'ja' ? JA : params.targetLang === 'zh' ? ZH : EN;
  const tpl = table[act] || table.statement;

  const meta: Array<{
    tier: 'easy' | 'mission' | 'rescue';
    badgeId: string;
    badgeTh: string;
    row: CardRow;
  }> = [
    { tier: 'easy', badgeId: wbPick('Short & Easy', 'Singkat & Mudah', 'สั้นและง่าย', params.locale), badgeTh: 'สั้นและง่าย', row: tpl.easy },
    { tier: 'mission', badgeId: wbPick('Natural & Contextual', 'Alami & Kontekstual', 'เป็นธรรมชาติ', params.locale), badgeTh: 'เป็นธรรมชาติ', row: tpl.mission },
    { tier: 'rescue', badgeId: wbPick('Reply + Follow-up', 'Jawab + Tanya Balik', 'ตอบและถามกลับ', params.locale), badgeTh: 'ตอบและถามกลับ', row: tpl.rescue },
  ];

  const stamp = Date.now();
  const sanitizePron = (p: string, lang: TargetLang, fallbackText: string) => {
    let cleanP = String(p || '').trim();
    if (lang === 'zh') {
      if (!cleanP || containsHanzi(cleanP)) {
        cleanP = toPhoneticPinyin(fallbackText);
      }
      return cleanP.replace(/[\u3400-\u4DBF\u4E00-\u9FFF]/g, '').trim();
    }
    if (lang === 'ja') {
      if (!cleanP || /[\u3040-\u30ff\u3400-\u4DBF\u4E00-\u9FFF]/.test(cleanP)) {
        cleanP = toPhoneticRomaji(fallbackText);
      }
      return cleanP.replace(/[\u3040-\u30ff\u3400-\u4DBF\u4E00-\u9FFF]/g, '').trim();
    }
    return approximateEnglishPhoneticId(fallbackText) || cleanP;
  };

  const sanitizeHint = (h: string, lang: TargetLang) => {
    if (!h) return '';
    return h
      .replace(/["'“‘「『]([\u4e00-\u9fff\u3040-\u30ff]+)["'”’」』]/g, (_m, inner) => {
        if (lang === 'zh') return `"${toPhoneticPinyin(inner)}"`;
        if (lang === 'ja') return `"${toPhoneticRomaji(inner)}"`;
        return inner;
      })
      .replace(/[\u4e00-\u9fff\u3040-\u30ff]+/g, (run) => {
        if (lang === 'zh') {
          const py = toPhoneticPinyin(run);
          return py ? `"${py}"` : '';
        }
        if (lang === 'ja') {
          const ro = toPhoneticRomaji(run);
          return ro ? `"${ro}"` : '';
        }
        return '';
      })
      .replace(/\s{2,}/g, ' ')
      .trim();
  };

  return meta.map((m, i) => ({
    id: `fb_ctx_${stamp}_${i}`,
    tier: m.tier,
    badgeId: m.badgeId,
    badgeTh: m.badgeTh,
    text: m.row[0],
    pronunciation: sanitizePron(m.row[1], params.targetLang, m.row[0]),
    hintId: isIdLoc ? sanitizeHint(m.row[2], params.targetLang) : '',
    hintTh: sanitizeHint(th ? m.row[3] : m.row[2], params.targetLang),
    hintEn: '',
    isRealtimeAi: false,
    isOfflineFallback: true,
    wordBreakdown: [],
  }));
}

function normalizeServerCopilotCards(
  rawList: unknown,
  targetLang: TargetLang,
  allowBilingualSsw = false,
  locale: LearnerLocale = 'en'
): BeginnerReplyCard[] {
  if (!Array.isArray(rawList)) return [];
  const isIdLoc = locale === 'id';
  const defaultMeta: Array<{ tier: 'easy' | 'mission' | 'rescue'; badgeId: string; badgeTh: string }> = [
    { tier: 'easy', badgeId: wbPick('Short & Easy', 'Singkat & Mudah', 'สั้นและง่าย', locale), badgeTh: 'สั้นและง่าย' },
    { tier: 'mission', badgeId: wbPick('Natural & Contextual', 'Alami & Kontekstual', 'เป็นธรรมชาติ', locale), badgeTh: 'เป็นธรรมชาติ' },
    { tier: 'rescue', badgeId: wbPick('Reply + Follow-up', 'Jawab + Tanya Balik', 'ตอบและถามกลับ', locale), badgeTh: 'ตอบและถามกลับ' },
  ];
  const out: BeginnerReplyCard[] = [];
  for (let i = 0; i < rawList.length && out.length < 3; i++) {
    const item = rawList[i] as Record<string, unknown> | null;
    if (!item || typeof item !== 'object') continue;
    const text = stripEmojisAndEmotWords(String(item.text || '')).trim();
    if (!text || !replyLooksLikeTargetLanguage(text, targetLang, allowBilingualSsw)) continue;
    const meta = defaultMeta[out.length] || defaultMeta[0];
    const rawPron = stripEmojisAndEmotWords(String(item.pronunciation || item.phonetic || '')).trim();

    // STRICT SANITIZATION & SINGLE SOURCE OF TRUTH FOR CARA BACA
    const safePron = resolveUnifiedPronunciation(text, targetLang, rawPron);

    const rawHintId = stripEmojisAndEmotWords(String(item.hintId || item.translationId || item.hint || '')).trim();
    const rawHintTh = stripEmojisAndEmotWords(String(item.hintTh || item.translationTh || item.hint || rawHintId)).trim();
    const rawHintEn = stripEmojisAndEmotWords(
      String(item.hintEn || item.translationEn || (!isIdLoc && locale !== 'th' ? item.hint : '') || '')
    ).trim();

    const sanitizeHint = (h: string) => {
      if (locale === 'ja' || locale === 'zh') return h;
      return h
        .replace(/["'“‘「『]([\u4e00-\u9fff\u3040-\u30ff]+)["'”’」』]/g, (_m, inner) => {
          if (targetLang === 'zh') return `"${toPhoneticPinyin(inner)}"`;
          if (targetLang === 'ja') return `"${toPhoneticRomaji(inner)}"`;
          return inner;
        })
        .replace(/[\u4e00-\u9fff\u3040-\u30ff]+/g, (run) => {
          if (targetLang === 'zh') {
            const py = toPhoneticPinyin(run);
            return py ? `"${py}"` : '';
          }
          if (targetLang === 'ja') {
            const ro = toPhoneticRomaji(run);
            return ro ? `"${ro}"` : '';
          }
          return '';
        })
        .replace(/\s{2,}/g, ' ')
        .trim();
    };

    out.push({
      id: String(item.id || `ai_rt_${Date.now()}_${out.length}`),
      tier:
        item.tier === 'easy' || item.tier === 'mission' || item.tier === 'rescue'
          ? item.tier
          : meta.tier,
      badgeId: stripEmojisAndEmotWords(String(item.badgeId || item.levelLabel || meta.badgeId)).trim() || meta.badgeId,
      badgeTh: stripEmojisAndEmotWords(String(item.badgeTh || meta.badgeTh)).trim() || meta.badgeTh,
      text,
      pronunciation: safePron,
      hintId: isIdLoc ? sanitizeHint(rawHintId) : '',
      hintTh: locale === 'th' ? sanitizeHint(rawHintTh) : '',
      hintEn: sanitizeHint(rawHintEn),
      isRealtimeAi: true,
      wordBreakdown: [],
    });
  }
  return out;
}

export async function requestRealtimeCopilotAssist(params: {
  aiText?: string;
  aiQuestionText?: string;
  lastUserText?: string;
  scenario: CallScenario;
  persona?: VoicePersona;
  targetLang: TargetLang;
  locale: LearnerLocale;
  cefrLevel?: string;
  history?: Array<{ speaker: 'ai' | 'user'; text: string }>;
  variationSeed?: number;
  excludeTexts?: string[];
  signal?: AbortSignal;
  budgetMs?: number;
  activePopupTargetText?: string;
  activePopupMode?: string;
}): Promise<RealtimeCopilotAssistResult> {
  const empty: RealtimeCopilotAssistResult = { ok: false, source: 'ai-realtime', aiMeaningId: '', aiMeaningTh: '', replies: [], cards: [] };
  const cleanAiText = stripEmojisAndEmotWords(params.aiText || params.aiQuestionText || '').trim();
  if (!cleanAiText || params.signal?.aborted) return empty;

  const variationSeed = params.variationSeed || 0;
  const isSswSensei =
    params.persona?.id === 'ssw_sensei' ||
    params.scenario.personaId === 'ssw_sensei' ||
    params.scenario.id.startsWith('scen_ssw_');

  const isCambridge =
    !isSswSensei &&
    (params.persona?.id === 'cambridge_examiner' ||
      params.scenario.personaId === 'cambridge_examiner' ||
      params.scenario.id.startsWith('scen_ielts') ||
      params.persona?.id === 'dr_julian' ||
      params.scenario.personaId === 'dr_julian' ||
      params.scenario.id.startsWith('scen_pte'));

  const cefrLevel =
    params.cefrLevel ||
    (typeof localStorage !== 'undefined' ? localStorage.getItem('fz_user_cefr_level') || 'B1' : 'B1');

  const cacheKey = buildCopilotTurnCacheKey({
    locale: params.locale || 'en',
    targetLang: params.targetLang,
    aiText: cleanAiText,
    lastUserText: params.lastUserText,
    isSswSensei,
    isCambridge,
    cefrLevel,
    activePopupTargetText: params.activePopupTargetText,
    activePopupMode: params.activePopupMode,
  });
  if (variationSeed === 0 && (!params.excludeTexts || params.excludeTexts.length === 0)) {
    const cached = _copilotTurnCache.get(cacheKey);
    if (cached && cached.replies.length > 0) return cached;
  }

  const fallback = (): RealtimeCopilotAssistResult => {
    const cards = buildContextualFallbackCards({
      aiText: cleanAiText,
      targetLang: params.targetLang,
      locale: params.locale,
      lastUserText: params.lastUserText,
      variationSeed,
      excludeTexts: params.excludeTexts,
      isCambridge,
      personaId: isSswSensei ? 'ssw_sensei' : params.persona?.id,
      cefrLevel,
      activePopupTargetText: params.activePopupTargetText,
      activePopupMode: params.activePopupMode,
    }).map((c) => ({
      ...c,
      isRealtimeAi: false,
      isOfflineFallback: true,
    }));
    const meaning = translateAndPhoneticizeLiveText(cleanAiText, params.targetLang);
    return {
      ok: false,
      source: 'ai-realtime',
      aiMeaningId: meaning.translationId || '',
      aiMeaningTh: meaning.translationTh || '',
      replies: cards,
      cards,
    };
  };

  const budgetMs = Math.max(1000, Math.min(params.budgetMs ?? 3000, 15000));
  const deadline = Date.now() + budgetMs;

  // 1) Server pool terautentikasi (/api/voice/copilot-assist), dilewati sementara bila baru saja menjawab 503/429 (circuit breaker 20 dtk)
  const payload = {
    aiText: cleanAiText,
    lastUserText: params.lastUserText || '',
    scenarioTitle: params.scenario.titleId,
    scenarioId: params.scenario.id,
    personaName: params.persona?.name || '',
    personaId: params.persona?.id || params.scenario.personaId || '',
    isCambridge,
    cefrLevel,
    targetLang: params.targetLang,
    locale: params.locale,
    history: (params.history || []).slice(-6),
    variationSeed,
    excludeTexts: params.excludeTexts || [],
    activePopupTargetText: params.activePopupTargetText || '',
    activePopupMode: params.activePopupMode || '',
  };

  if (Date.now() < _copilotServerCooldownUntil) {
    return fallback();
  }

  for (const base of resolveVoiceApiCandidateBases()) {
    if (params.signal?.aborted) return empty;
    await ensureVoiceWorkerSession(base);
    const remaining = deadline - Date.now();
    if (remaining < 600) break;
    const controller = new AbortController();
    const onAbort = () => controller.abort();
    params.signal?.addEventListener('abort', onAbort, { once: true });
    const timer = setTimeout(() => controller.abort(), remaining);
    try {
      const res = await fetch(`${base}/api/voice/copilot-assist`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        credentials: 'include',
        mode: 'cors',
        signal: controller.signal,
      });
      clearTimeout(timer);
      params.signal?.removeEventListener('abort', onAbort);
      if (!res.ok) {
        if (res.status === 429 || res.status === 503) {
          const ra = Number(res.headers.get('retry-after') || 0);
          const cooldownMs = ra > 0 ? Math.min(ra, 45) * 1000 : res.status === 503 ? 45000 : 12000;
          _copilotServerCooldownUntil = Date.now() + cooldownMs;
        }
        continue;
      }
      if (res.ok) {
        const data = await res.json();
        const cards = normalizeServerCopilotCards(data?.replies || data?.suggestions, params.targetLang, isSswSensei, params.locale);
        const finalCards = isCambridge && cards.length > 0
          ? cards.slice(0, 1).map((c) => ({
              ...c,
              tier: 'cambridge_model' as any,
              badgeId: c.badgeId || wbFmt('Best Answer (Level {level})', 'Jawaban Terbaik (Level {level})', 'คำตอบแนะนำ (Level {level})', { level: cefrLevel }, params.locale),
              badgeTh: c.badgeTh || `คำตอบแนะนำ (Level ${cefrLevel})`,
              tierLabelId: `Level ${cefrLevel} Model Answer`,
              tierLabelTh: `Level ${cefrLevel} Model Answer`,
            }))
          : cards;
        if (finalCards.length > 0) {
          const result: RealtimeCopilotAssistResult = {
            ok: true, source: 'ai-realtime',
            aiMeaningId: stripEmojisAndEmotWords(String(data?.aiMeaningId || '')).trim(),
            aiMeaningTh: stripEmojisAndEmotWords(String(data?.aiMeaningTh || '')).trim(),
            replies: finalCards, cards: finalCards,
          };
          if (variationSeed === 0) copilotCacheSet(cacheKey, result);
          return result;
        }
      }
    } catch {
      clearTimeout(timer);
      params.signal?.removeEventListener('abort', onAbort);
    }
  }

  // 3) Tidak ada AI realtime dalam budget → kartu kontekstual lokal (tidak pernah kosong).
  return fallback();
}

const ID_ITEM_TRANSLATION_MAP: Record<
  string,
  { en: string; enArt: string; ja: string; zh: string; zhMeasure?: string }
> = {
  teh: { en: 'tea', enArt: 'some tea', ja: 'お茶', zh: '茶', zhMeasure: '一杯茶' },
  'teh panas': { en: 'hot tea', enArt: 'a hot tea', ja: '温かいお茶', zh: '热茶', zhMeasure: '一杯热茶' },
  'teh hangat': { en: 'hot tea', enArt: 'a hot tea', ja: '温かいお茶', zh: '热茶', zhMeasure: '一杯热茶' },
  'teh manis': { en: 'sweet tea', enArt: 'some sweet tea', ja: '甘いお茶', zh: '甜茶', zhMeasure: '一杯甜茶' },
  'es teh': { en: 'iced tea', enArt: 'an iced tea', ja: 'アイスティー', zh: '冰茶', zhMeasure: '一杯冰茶' },
  'teh dingin': { en: 'iced tea', enArt: 'an iced tea', ja: 'アイスティー', zh: '冰茶', zhMeasure: '一杯冰茶' },
  'teh es': { en: 'iced tea', enArt: 'an iced tea', ja: 'アイスティー', zh: '冰茶', zhMeasure: '一杯冰茶' },
  kopi: { en: 'coffee', enArt: 'a coffee', ja: 'コーヒー', zh: '咖啡', zhMeasure: '一杯咖啡' },
  'kopi panas': { en: 'hot coffee', enArt: 'a hot coffee', ja: 'ホットコーヒー', zh: '热咖啡', zhMeasure: '一杯热咖啡' },
  'kopi hangat': { en: 'hot coffee', enArt: 'a hot coffee', ja: 'ホットコーヒー', zh: '热咖啡', zhMeasure: '一杯热咖啡' },
  'es kopi': { en: 'iced coffee', enArt: 'an iced coffee', ja: 'アイスコーヒー', zh: '冰咖啡', zhMeasure: '一杯冰咖啡' },
  'kopi dingin': { en: 'iced coffee', enArt: 'an iced coffee', ja: 'アイスコーヒー', zh: '冰咖啡', zhMeasure: '一杯冰咖啡' },
  'kopi susu': { en: 'latte', enArt: 'a latte', ja: 'カフェラテ', zh: '拿铁', zhMeasure: '一杯拿铁' },
  latte: { en: 'latte', enArt: 'a latte', ja: 'カフェラテ', zh: '拿铁', zhMeasure: '一杯拿铁' },
  air: { en: 'water', enArt: 'some water', ja: 'お水', zh: '水', zhMeasure: '一杯水' },
  'air putih': { en: 'water', enArt: 'some water', ja: 'お水', zh: '水', zhMeasure: '一杯水' },
  'air minum': { en: 'water', enArt: 'some water', ja: 'お水', zh: '水', zhMeasure: '一杯水' },
  susu: { en: 'milk', enArt: 'some milk', ja: '牛乳', zh: '牛奶', zhMeasure: '一杯牛奶' },
  jus: { en: 'juice', enArt: 'some juice', ja: 'ジュース', zh: '果汁', zhMeasure: '一杯果汁' },
  nasi: { en: 'rice', enArt: 'some rice', ja: 'ご飯', zh: '米饭', zhMeasure: '一碗米饭' },
  'nasi goreng': { en: 'fried rice', enArt: 'some fried rice', ja: 'チャーハン', zh: '炒饭', zhMeasure: '一份炒饭' },
  roti: { en: 'bread', enArt: 'some bread', ja: 'パン', zh: '面包', zhMeasure: '一点面包' },
  kue: { en: 'cake', enArt: 'a slice of cake', ja: 'ケーキ', zh: '蛋糕', zhMeasure: '一块蛋糕' },
  mie: { en: 'noodles', enArt: 'some noodles', ja: 'ラーメン', zh: '面条', zhMeasure: '一碗面条' },
  mi: { en: 'noodles', enArt: 'some noodles', ja: 'ラーメン', zh: '面条', zhMeasure: '一碗面条' },
  ramen: { en: 'ramen', enArt: 'some ramen', ja: 'ラーメン', zh: '拉面', zhMeasure: '一碗拉面' },
  ayam: { en: 'chicken', enArt: 'some chicken', ja: 'チキン', zh: '鸡肉', zhMeasure: '一份鸡肉' },
};

/**
 * Translates common Indonesian learner utterances (e.g. "aku mau teh") directly into natural
 * target-language expressions so the feedback board reflects what the learner actually meant.
 */
export function translateLearnerIndonesianIntent(
  rawText: string,
  targetLang: TargetLang
): { target: string; idMeaning: string } | null {
  const clean = String(rawText || '')
    .replace(/[.!?。！？,]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!clean) return null;
  const lower = clean.toLowerCase();

  // Do not misclassify utterances that are already primarily CJK or standard target English phrases
  if (/[\u3040-\u30ff\u4e00-\u9fff]/.test(clean)) return null;
  if (
    targetLang === 'en' &&
    /\b(i\s+(?:would\s+like|like|want|am|agree|went|ate|bought)|could\s+i|may\s+i|please|thank\s+you)\b/i.test(
      lower
    ) &&
    !/\b(aku|saya|mau|ingin|minta|boleh|harganya|belum|paham|terima\s+kasih|makasih)\b/i.test(lower)
  ) {
    return null;
  }

  // 1. Common learner conversational phrases
  if (/^(halo|hai|hai\s+kak|halo\s+kak)$/i.test(lower)) {
    return {
      target:
        targetLang === 'ja'
          ? 'こんにちは！元気ですか？'
          : targetLang === 'zh'
            ? '你好！最近怎么样？'
            : 'Hello! How are you doing today?',
      idMeaning: clean,
    };
  }
  if (/^(terima\s+kasih(?:\s+banyak)?|makasih(?:\s+banyak)?)$/i.test(lower)) {
    return {
      target:
        targetLang === 'ja'
          ? 'ありがとうございます。'
          : targetLang === 'zh'
            ? '非常感谢！'
            : 'Thank you very much!',
      idMeaning: clean,
    };
  }
  if (/^(permisi|maaf)$/i.test(lower)) {
    return {
      target:
        targetLang === 'ja' ? 'すみません。' : targetLang === 'zh' ? '不好意思。' : 'Excuse me.',
      idMeaning: clean,
    };
  }
  if (
    /^(?:aku|saya)?\s*(?:belum|tidak|gak|nggak|kurang)\s*(?:paham|mengerti|ngerti)/i.test(lower)
  ) {
    return {
      target:
        targetLang === 'ja'
          ? 'すみません、まだよく分かりません。もう少し教えていただけますか？'
          : targetLang === 'zh'
            ? '不好意思，我还没有听懂，可以再解释一下吗？'
            : "Sorry, I don't quite understand yet. Could you explain it again?",
      idMeaning: clean,
    };
  }
  if (/\b(ulangi|ulangi\s+lagi|bisa\s+diulang)\b/i.test(lower)) {
    return {
      target:
        targetLang === 'ja'
          ? 'すみません、もう一度お願いできますか？'
          : targetLang === 'zh'
            ? '请问可以再说一遍吗？'
            : 'Could you say that again, please?',
      idMeaning: clean,
    };
  }
  if (/\b(lebih\s+pelan|pelan\s+pelan)\b/i.test(lower)) {
    return {
      target:
        targetLang === 'ja'
          ? 'もう少しゆっくり話していただけますか？'
          : targetLang === 'zh'
            ? '请说慢一点好吗？'
            : 'Could you speak a little more slowly, please?',
      idMeaning: clean,
    };
  }
  if (/\b(berapa\s+harga(?:nya)?|harganya\s+berapa)\b/i.test(lower)) {
    return {
      target:
        targetLang === 'ja'
          ? 'これはいくらですか？'
          : targetLang === 'zh'
            ? '请问这个多少钱？'
            : 'How much does this cost?',
      idMeaning: clean,
    };
  }
  if (/\b(di\s+mana\s+(?:toilet|kamar\s+mandi)|(?:toilet|kamar\s+mandi)\s+di\s+mana)\b/i.test(lower)) {
    return {
      target:
        targetLang === 'ja'
          ? 'トイレはどこですか？'
          : targetLang === 'zh'
            ? '请问洗手间在哪里？'
            : 'Excuse me, where is the restroom?',
      idMeaning: clean,
    };
  }

  // 2. Self-introduction in Indonesian
  const nameMatch = lower.match(/^(?:nama\s+(?:saya|aku)|aku|saya)\s+(?:adalah\s+)?([a-z]{2,24})$/i);
  if (
    nameMatch &&
    !ID_ITEM_TRANSLATION_MAP[nameMatch[1]] &&
    !/^(mau|ingin|pesan|minta|minum|makan|pergi|belajar|tidur|pulang|paham|mengerti)$/i.test(
      nameMatch[1]
    )
  ) {
    const rawName = clean.split(/\s+/).pop() || nameMatch[1];
    const capName = rawName.charAt(0).toUpperCase() + rawName.slice(1);
    return {
      target:
        targetLang === 'ja'
          ? `私の名前は${capName}です。`
          : targetLang === 'zh'
            ? `我的名字是${capName}。`
            : `My name is ${capName}.`,
      idMeaning: clean,
    };
  }

  // 3. Indonesian desire/order patterns: "aku mau teh", "saya mau pesan kopi panas", "boleh minta air"
  const orderMatch = lower.match(
    /^(?:(?:aku|saya|gue|kita)\s+)?(?:mau|ingin|pengen|pingin|pesan|minta|boleh\s+minta|mau\s+pesan|mau\s+minum|mau\s+makan|kasih(?:\s+(?:aku|saya))?)\s+(.+)$/i
  );
  if (orderMatch) {
    const rawItem = orderMatch[1]
      .replace(/^(?:minum|makan|pesan|satu|segelas|secangkir|sebuah)\s+/i, '')
      .replace(/\s+(?:dong|ya|nih|tolong|please)$/i, '')
      .trim();

    if (/^(makan|makanan)$/i.test(rawItem)) {
      return {
        target:
          targetLang === 'ja'
            ? '何か食べ物をいただきたいです。'
            : targetLang === 'zh'
              ? '我想吃点东西。'
              : "I'd like something to eat, please.",
        idMeaning: clean,
      };
    }
    if (/^(minum|minuman)$/i.test(rawItem)) {
      return {
        target:
          targetLang === 'ja'
            ? '何か飲み物をお願いします。'
            : targetLang === 'zh'
              ? '我想喝点东西。'
              : "I'd like something to drink, please.",
        idMeaning: clean,
      };
    }
    if (/^(tidur|istirahat)$/i.test(rawItem)) {
      return {
        target:
          targetLang === 'ja'
            ? '少し休みたいです。'
            : targetLang === 'zh'
              ? '我想休息一下。'
              : 'I want to get some rest.',
        idMeaning: clean,
      };
    }
    if (/^(pulang|pulang\s+ke\s+rumah)$/i.test(rawItem)) {
      return {
        target:
          targetLang === 'ja'
            ? '家に帰りたいです。'
            : targetLang === 'zh'
              ? '我想回家。'
              : 'I want to go home.',
        idMeaning: clean,
      };
    }
    if (/^belajar(?:\s+(.+))?$/i.test(rawItem)) {
      return {
        target:
          targetLang === 'ja'
            ? '一緒に練習して勉強したいです。'
            : targetLang === 'zh'
              ? '我想练习和学习中文。'
              : 'I want to study and practice speaking.',
        idMeaning: clean,
      };
    }

    const mapped = ID_ITEM_TRANSLATION_MAP[rawItem];
    if (mapped) {
      return {
        target:
          targetLang === 'ja'
            ? `${mapped.ja}をお願いします。`
            : targetLang === 'zh'
              ? `我想要${mapped.zhMeasure || mapped.zh}，谢谢。`
              : `I'd like ${mapped.enArt}, please.`,
        idMeaning: clean,
      };
    }
  }

  // 4. Bare item with unambiguous Indonesian word when learner asks concisely ("teh", "kopi panas", "es teh")
  if (ID_ITEM_TRANSLATION_MAP[lower] && lower !== 'air' && lower !== 'ramen' && lower !== 'latte') {
    const mapped = ID_ITEM_TRANSLATION_MAP[lower];
    return {
      target:
        targetLang === 'ja'
          ? `${mapped.ja}をお願いします。`
          : targetLang === 'zh'
            ? `我想要${mapped.zhMeasure || mapped.zh}，谢谢。`
            : `I'd like ${mapped.enArt}, please.`,
      idMeaning: clean,
    };
  }

  return null;
}

const EN_PAST_VERB_MAP: Record<string, string> = {
  go: 'went',
  goes: 'went',
  eat: 'ate',
  eats: 'ate',
  drink: 'drank',
  drinks: 'drank',
  buy: 'bought',
  buys: 'bought',
  see: 'saw',
  sees: 'saw',
  meet: 'met',
  meets: 'met',
  come: 'came',
  comes: 'came',
  take: 'took',
  takes: 'took',
  make: 'made',
  makes: 'made',
  get: 'got',
  gets: 'got',
  have: 'had',
  has: 'had',
  do: 'did',
  does: 'did',
  say: 'said',
  says: 'said',
  tell: 'told',
  tells: 'told',
  speak: 'spoke',
  speaks: 'spoke',
  write: 'wrote',
  writes: 'wrote',
  sleep: 'slept',
  sleeps: 'slept',
  feel: 'felt',
  feels: 'felt',
  leave: 'left',
  leaves: 'left',
  spend: 'spent',
  spends: 'spent',
  send: 'sent',
  sends: 'sent',
  give: 'gave',
  gives: 'gave',
  find: 'found',
  finds: 'found',
  think: 'thought',
  thinks: 'thought',
  bring: 'brought',
  brings: 'brought',
  teach: 'taught',
  teaches: 'taught',
  catch: 'caught',
  catches: 'caught',
  pay: 'paid',
  pays: 'paid',
  run: 'ran',
  runs: 'ran',
  swim: 'swam',
  swims: 'swam',
  sing: 'sang',
  sings: 'sang',
  begin: 'began',
  begins: 'began',
  wake: 'woke',
  wakes: 'woke',
  wear: 'wore',
  wears: 'wore',
  drive: 'drove',
  drives: 'drove',
  ride: 'rode',
  rides: 'rode',
  fly: 'flew',
  flies: 'flew',
  know: 'knew',
  knows: 'knew',
  lose: 'lost',
  loses: 'lost',
  win: 'won',
  wins: 'won',
  sit: 'sat',
  sits: 'sat',
  stand: 'stood',
  stands: 'stood',
  understand: 'understood',
  understands: 'understood',
  forget: 'forgot',
  forgets: 'forgot',
  choose: 'chose',
  chooses: 'chose',
  break: 'broke',
  breaks: 'broke',
  hear: 'heard',
  hears: 'heard',
  walk: 'walked',
  walks: 'walked',
  play: 'played',
  plays: 'played',
  watch: 'watched',
  watches: 'watched',
  visit: 'visited',
  visits: 'visited',
  stay: 'stayed',
  stays: 'stayed',
  study: 'studied',
  studies: 'studied',
  work: 'worked',
  works: 'worked',
  cook: 'cooked',
  cooks: 'cooked',
  talk: 'talked',
  talks: 'talked',
  call: 'called',
  calls: 'called',
  try: 'tried',
  tries: 'tried',
  help: 'helped',
  helps: 'helped',
  finish: 'finished',
  finishes: 'finished',
  start: 'started',
  starts: 'started',
  clean: 'cleaned',
  cleans: 'cleaned',
  order: 'ordered',
  orders: 'ordered',
  want: 'wanted',
  wants: 'wanted',
  need: 'needed',
  needs: 'needed',
  like: 'liked',
  likes: 'liked',
  love: 'loved',
  loves: 'loved',
  enjoy: 'enjoyed',
  enjoys: 'enjoyed',
  arrive: 'arrived',
  arrives: 'arrived',
};

const EN_PAST_TO_BASE_MAP: Record<string, string> = {
  went: 'go',
  ate: 'eat',
  drank: 'drink',
  bought: 'buy',
  saw: 'see',
  met: 'meet',
  came: 'come',
  took: 'take',
  made: 'make',
  got: 'get',
  had: 'have',
  did: 'do',
  said: 'say',
  told: 'tell',
  spoke: 'speak',
  wrote: 'write',
  slept: 'sleep',
  felt: 'feel',
  left: 'leave',
  spent: 'spend',
  sent: 'send',
  gave: 'give',
  found: 'find',
  thought: 'think',
  brought: 'bring',
  taught: 'teach',
  caught: 'catch',
  paid: 'pay',
  ran: 'run',
  woke: 'wake',
  wore: 'wear',
  drove: 'drive',
  rode: 'ride',
  flew: 'fly',
  knew: 'know',
  lost: 'lose',
  won: 'win',
  sat: 'sit',
  stood: 'stand',
  forgot: 'forget',
  chose: 'choose',
  broke: 'break',
  heard: 'hear',
};

const EN_PAST_TIME_ANCHOR_RE =
  /\b(?:yesterday|last\s+(?:night|week|weekend|month|year|monday|tuesday|wednesday|thursday|friday|saturday|sunday|summer|winter|holiday|time)|(?:\d+|two|three|four|five|six|seven|eight|nine|ten|a\s+few|several)\s+(?:minutes?|hours?|days?|weeks?|months?|years?)\s+ago|the\s+other\s+day|earlier\s+today)\b/i;

function inflect3sgPresent(verbLower: string): string {
  if (verbLower === 'have') return 'has';
  if (verbLower === 'go') return 'goes';
  if (verbLower === 'do') return 'does';
  if (/[^aeiou]y$/.test(verbLower)) return `${verbLower.slice(0, -1)}ies`;
  if (/(?:s|sh|ch|x|z|o)$/.test(verbLower)) return `${verbLower}es`;
  return `${verbLower}s`;
}

function inflectPastAnchoredEnglish(input: string): string {
  if (!EN_PAST_TIME_ANCHOR_RE.test(input)) return input;
  // Split off any explicit present/future contrast clause ("... but right now ...", "... and tomorrow ...")
  const contrastIdx = input.search(
    /\b(?:but|and|while|whereas)\s+(?:now|right\s+now|today|tomorrow|next\s+\w+|usually|every\s+\w+)\b/i
  );
  const pastPart = contrastIdx > 0 ? input.slice(0, contrastIdx) : input;
  const restPart = contrastIdx > 0 ? input.slice(contrastIdx) : '';

  let out = pastPart;
  // Negations in past context: "I don't go" -> "I didn't go", "she doesn't eat" -> "she didn't eat"
  out = out.replace(
    /\b(i|we|you|they|he|she|it|(?:my|our|your|his|her|their|the)\s+(?:best\s+|close\s+)?(?:friend|friends|family|parents|mother|mom|father|dad|brother|sister|teacher|team))\s+(?:don't|doesn't|do\s+not|does\s+not)\b/gi,
    '$1 didn\'t'
  );
  // Copula in past context before adjectives/nouns (not progressive -ing that was intentionally added):
  out = out.replace(
    /\b(i|he|she|it)\s+(?:am|is)\s+(?!going\s+to\b)([a-zA-Z]+)\b/gi,
    (m, subj, nextWord) => {
      if (/ing$/i.test(nextWord)) return m;
      return `${subj} was ${nextWord}`;
    }
  );
  out = out.replace(
    /\b(we|you|they)\s+are\s+(?!going\s+to\b)([a-zA-Z]+)\b/gi,
    (m, subj, nextWord) => {
      if (/ing$/i.test(nextWord)) return m;
      return `${subj} were ${nextWord}`;
    }
  );

  // Subject pronoun or common NP subject + optional adverb + finite present verb -> V2
  const subjPattern =
    '(?:i|we|you|they|he|she|it|(?:my|our|your|his|her|their|the)\\s+(?:best\\s+|close\\s+|old\\s+)?(?:friend|friends|family|parents|mother|mom|father|dad|brother|sister|teacher|boss|team|classmate|classmates|colleague|colleagues|partner))';
  const advPattern = '(?:(?:really|just|also|only|even|almost|finally|quickly|together|actually)\\s+)?';
  const verbKeys = Object.keys(EN_PAST_VERB_MAP).join('|');
  const finiteSubjVerbRe = new RegExp(`\\b(${subjPattern})\\s+(${advPattern})(${verbKeys})\\b`, 'gi');

  out = out.replace(finiteSubjVerbRe, (_m, subj: string, adv: string, verb: string) => {
    const v2 = EN_PAST_VERB_MAP[verb.toLowerCase()];
    if (!v2) return _m;
    const cleanSubj = /^i$/i.test(subj) ? 'I' : subj;
    return `${cleanSubj} ${adv || ''}${v2}`;
  });

  // Coordinated subjectless second verb: "Yesterday I went to a cafe and drink iced latte" -> "and drank"
  const coordVerbRe = new RegExp(
    `\\b(and|then)\\s+(${advPattern})(${verbKeys})\\b(?!\\s+(?:shop|store|bar|cup|glass|menu|list|plan|break|time)\\b)`,
    'gi'
  );
  out = out.replace(coordVerbRe, (m, conj: string, adv: string, verb: string, offset: number, str: string) => {
    // Do not shift if preceded by "to X and Y" infinitive coordination ("wanted to sit and drink")
    const before = str.slice(Math.max(0, offset - 28), offset);
    if (/\bto\s+[a-z]+(?:\s+[a-z]+)?\s*$/i.test(before)) return m;
    const v2 = EN_PAST_VERB_MAP[verb.toLowerCase()];
    return v2 ? `${conj} ${adv || ''}${v2}` : m;
  });

  return out + restPart;
}

export interface GrammarTokenDiff {
  wrong: string;
  right: string;
}

/**
 * Extracts concise token-level replacements between the learner's raw utterance and the
 * surgical correction (e.g. `[{ wrong: 'go', right: 'went' }, { wrong: 'drink', right: 'drank' }]`)
 * so the UI can display instant visual diff pills without overwhelming prose.
 */
export function computeGrammarTokenDiffs(
  original: string,
  corrected: string,
  targetLang: TargetLang = 'en'
): GrammarTokenDiff[] {
  const cleanOrig = String(original || '').trim();
  const cleanCorr = String(corrected || '').trim();
  if (!cleanOrig || !cleanCorr || targetLang === 'ja' || targetLang === 'zh') return [];

  const tokenize = (s: string) =>
    s
      .replace(/^[,\s.!?]+|[,\s.!?]+$/g, '')
      .split(/\s+/)
      .map((w) => w.replace(/^[,"'“”()]+|[,"'“”().!?]+$/g, ''))
      .filter(Boolean);

  const a = tokenize(cleanOrig);
  const b = tokenize(cleanCorr);
  if (!a.length || !b.length) return [];

  // LCS dynamic programming table on word tokens (case-insensitive match)
  const m = a.length;
  const n = b.length;
  if (m > 48 || n > 48) return [];
  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      if (a[i].toLowerCase() === b[j].toLowerCase()) {
        dp[i][j] = 1 + dp[i + 1][j + 1];
      } else {
        dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }
  }

  const diffs: GrammarTokenDiff[] = [];
  let i = 0;
  let j = 0;
  while (i < m || j < n) {
    if (i < m && j < n && a[i].toLowerCase() === b[j].toLowerCase()) {
      i++;
      j++;
      continue;
    }
    const wrongChunk: string[] = [];
    const rightChunk: string[] = [];
    while (i < m || j < n) {
      if (i < m && j < n && a[i].toLowerCase() === b[j].toLowerCase()) break;
      if (i < m && (j >= n || dp[i + 1][j] >= dp[i][j + 1])) {
        wrongChunk.push(a[i++]);
      } else if (j < n) {
        rightChunk.push(b[j++]);
      }
    }
    const wStr = wrongChunk.join(' ').trim();
    const rStr = rightChunk.join(' ').trim();
    if ((wStr || rStr) && wStr.toLowerCase() !== rStr.toLowerCase()) {
      // Ignore pure hesitation removals like "ahem" -> ""
      if (!rStr && /^(?:ahem|ahm|uh|um|er|ah)$/i.test(wStr)) continue;
      diffs.push({ wrong: wStr || '∅', right: rStr || '(hapus)' });
    }
  }
  return diffs.slice(0, 4);
}

/**
 * Verifies that a proposed correction is genuinely anchored to the learner's own utterance
 * and NOT a canned or hallucinated unrelated sentence.
 */
export function isValidSurgicalCorrection(
  original: string,
  candidate: string,
  targetLang: TargetLang = 'en'
): boolean {
  const orig = String(original || '').trim();
  const cand = String(candidate || '').trim();
  if (!orig || !cand) return false;
  const norm = (s: string) => s.toLowerCase().replace(/[\s.,!?。、！？「」『』"'“”()（）\-]+/g, '');
  if (norm(orig) === norm(cand)) return false;

  if (targetLang === 'ja' || targetLang === 'zh') {
    const origChars = new Set(Array.from(norm(orig)));
    let shared = 0;
    for (const ch of Array.from(norm(cand))) {
      if (origChars.has(ch)) shared++;
    }
    return shared >= Math.min(2, Math.ceil(origChars.size * 0.3));
  }

  const tok = (s: string) =>
    s
      .toLowerCase()
      .replace(/[^a-z0-9'\s]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 2);
  const origTokens = tok(orig);
  const candSet = new Set(tok(cand));
  if (origTokens.length === 0 || candSet.size === 0) return false;
  let hits = 0;
  for (const w of origTokens) {
    if (candSet.has(w) || (EN_PAST_VERB_MAP[w] && candSet.has(EN_PAST_VERB_MAP[w]))) {
      hits++;
    }
  }
  return hits >= Math.max(1, Math.floor(origTokens.length * 0.35));
}

/**
 * Synthesizes a natural, grammatical reformulation of the student's EXACT words,
 * addressing their exact grammar/morphology/spelling misconception while strictly
 * preserving their original intended meaning and words.
 */
export function synthesizeNaturalReformulation(
  rawText: string,
  targetLang: TargetLang,
  _misconceptionId?: string
): string {
  let text = (rawText || '').trim();
  if (!text) return '';

  const idIntent = translateLearnerIndonesianIntent(text, targetLang);
  if (idIntent) {
    return idIntent.target;
  }

  if (targetLang === 'en') {
    // 1. Clean introductory hesitation sounds ("ahem", "ahm", "uh", "um", "ah")
    text = text.replace(/^\s*\b(ahem|ahm|uh|um|er|ah)\b\s*[,.]*\s*/i, '');

    // 2. Fix common spoken typos, uncountable plurals & possessive pronouns (e.g. "mine jobe" -> "my job")
    text = text.replace(/\bmine\s+([a-zA-Z]+)\b/gi, (_match, word) => {
      if (word.toLowerCase() === 'jobe') return 'my job';
      return `my ${word}`;
    });
    text = text.replace(/\bjobe\b/gi, 'job');
    text = text.replace(/\ban\s+apps\b/gi, 'an app');
    text = text.replace(/\ba\s+apps\b/gi, 'an app');
    text = text.replace(/\byour's\s+([a-zA-Z]+)\b/gi, 'your $1');
    text = text.replace(/\byours\s+([a-zA-Z]+)\b/gi, 'your $1');
    text = text.replace(/\binformations\b/gi, 'information');
    text = text.replace(/\badvices\b/gi, 'advice');
    text = text.replace(/\bhomeworks\b/gi, 'homework');
    text = text.replace(/\bequipments\b/gi, 'equipment');
    text = text.replace(/\bmuch\s+(people|friends|books|things|places|students)\b/gi, 'many $1');

    // 3. Fix Redundant 'Be' before Base Verb (e.g. "I'm agree" -> "I agree", "I am think" -> "I think", "I am want" -> "I want")
    const baseVerbsAfterBe =
      'agree|disagree|think|believe|want|need|prefer|like|know|understand|feel|go|eat|drink|buy|work|study|live|have|stay|visit';
    text = text.replace(new RegExp(`\\b(i|we|they|you)\\s+am\\s+(${baseVerbsAfterBe})\\b`, 'gi'), '$1 $2');
    text = text.replace(new RegExp(`\\bi'm\\s+(${baseVerbsAfterBe})\\b`, 'gi'), 'I $1');
    text = text.replace(new RegExp(`\\b(you|we|they)\\s+are\\s+(${baseVerbsAfterBe})\\b`, 'gi'), '$1 $2');
    text = text.replace(
      new RegExp(`\\b(he|she|it)\\s+is\\s+(${baseVerbsAfterBe})\\b`, 'gi'),
      (_m, subj: string, v: string) => `${subj} ${inflect3sgPresent(v.toLowerCase())}`
    );

    // 3b. Fix Clause Subject Drop ("because is delicious" -> "because it is delicious")
    text = text.replace(/\bbecause\s+(is|was|can|will|helps|saves|makes)\b/gi, 'because it $1');
    text = text.replace(/\bthink\s+is\b/gi, 'think it is');

    // 4. Fix Double Conjunctions (with or without comma): "Although A, but B" -> "Although A, B"
    text = text.replace(/\b(although|though)\b([^.?!]+?)(?:,\s*|\s+)but\s+/gi, (_m, conj, mid) => `${conj}${mid.trimEnd()}, `);
    text = text.replace(/\bbecause\b([^.?!]+?)(?:,\s*|\s+)so\s+/gi, (_m, mid) => `Because${mid.trimEnd()}, `);

    // 5. Fix Missing Auxiliary in Progressive: "I still figuring" -> "I am still figuring"
    text = text.replace(
      /\b(i)\s+still\s+(figuring|finding|working|trying|looking|learning)\b/gi,
      'I am still $2'
    );
    text = text.replace(
      /\b(i)\s+(meeting|going|studying|working|eating|drinking|buying|staying|visiting|reading|waiting)\b/gi,
      'I am $2'
    );
    text = text.replace(
      /\b(we|they|you)\s+(meeting|going|studying|working|eating|drinking|buying|staying|visiting|reading|waiting)\b/gi,
      '$1 are $2'
    );
    text = text.replace(
      /\b(he|she)\s+(meeting|going|studying|working|eating|drinking|buying|staying|visiting|reading|waiting)\b/gi,
      '$1 is $2'
    );

    // 6. Fix Modal + to: "can to do" -> "can do"
    text = text.replace(/\b(can|could|must|should|will|would)\s+to\s+([a-zA-Z]+)\b/gi, '$1 $2');

    // 6b. Fix Double Past after did/didn't: "didn't went" -> "didn't go", "did you ate" -> "did you eat"
    const pastKeys = Object.keys(EN_PAST_TO_BASE_MAP).join('|');
    text = text.replace(
      new RegExp(`\\b(didn't|did\\s+not)\\s+(${pastKeys})\\b`, 'gi'),
      (_m, aux: string, pv: string) => `${aux} ${EN_PAST_TO_BASE_MAP[pv.toLowerCase()] || pv}`
    );
    text = text.replace(
      new RegExp(`\\bdid\\s+(you|i|we|they|he|she|it)\\s+(${pastKeys})\\b`, 'gi'),
      (_m, subj: string, pv: string) => `did ${/^i$/i.test(subj) ? 'I' : subj} ${EN_PAST_TO_BASE_MAP[pv.toLowerCase()] || pv}`
    );

    // 7. Fix Overregularized Irregular Past Tense: "goed" -> "went", "drinked" -> "drank", etc.
    const overregPast: Array<[RegExp, string]> = [
      [/\bgoed\b/gi, 'went'],
      [/\bbuyed\b/gi, 'bought'],
      [/\beated\b/gi, 'ate'],
      [/\bdrinked\b/gi, 'drank'],
      [/\b(?:sawd|seed)\b/gi, 'saw'],
      [/\b(?:taked|tooked)\b/gi, 'took'],
      [/\bmaked\b/gi, 'made'],
      [/\bcomed\b/gi, 'came'],
      [/\bthinked\b/gi, 'thought'],
      [/\bbringed\b/gi, 'brought'],
      [/\bteached\b/gi, 'taught'],
      [/\bcatched\b/gi, 'caught'],
      [/\bsleeped\b/gi, 'slept'],
      [/\bfeeled\b/gi, 'felt'],
      [/\bleaved\b/gi, 'left'],
      [/\bspended\b/gi, 'spent'],
      [/\bsended\b/gi, 'sent'],
      [/\bgived\b/gi, 'gave'],
      [/\bfinded\b/gi, 'found'],
      [/\bknowed\b/gi, 'knew'],
      [/\brunned\b/gi, 'ran'],
      [/\bwinned\b/gi, 'won'],
      [/\blosed\b/gi, 'lost'],
      [/\bwrited\b/gi, 'wrote'],
      [/\bspeaked\b/gi, 'spoke'],
      [/\bchoosed\b/gi, 'chose'],
      [/\bbreaked\b/gi, 'broke'],
      [/\bforgetted\b/gi, 'forgot'],
      [/\bheared\b/gi, 'heard'],
      [/\bmetted\b/gi, 'met'],
    ];
    for (const [re, rep] of overregPast) {
      text = text.replace(re, rep);
    }

    // 7b. Surgical Past-Time Anchor Coordinated Clause Inflection ("Yesterday I go ... and we drink ..." -> "went ... drank")
    text = inflectPastAnchoredEnglish(text);

    // 7c. Fix 3rd-Person Singular Subject-Verb Agreement in Non-Past Clauses ("she don't" -> "she doesn't", "he have" -> "he has")
    if (!EN_PAST_TIME_ANCHOR_RE.test(text)) {
      text = text.replace(/\b(he|she|it)\s+don't\b/gi, "$1 doesn't");
      text = text.replace(/\b(he|she|it)\s+do\s+not\b/gi, '$1 does not');
      text = text.replace(
        /\b(doesn't|does\s+not)\s+(has|goes|does|likes|wants|needs|works|lives|eats|drinks|studies|plays|makes|takes)\b/gi,
        (_m, aux: string, v: string) => {
          const vl = v.toLowerCase();
          const base =
            vl === 'has'
              ? 'have'
              : vl === 'goes'
                ? 'go'
                : vl === 'does'
                  ? 'do'
                  : vl === 'studies'
                    ? 'study'
                    : vl.replace(/s$/, '');
          return `${aux} ${base}`;
        }
      );
      text = text.replace(
        /\b(he|she|it)\s+(?:(really|always|usually|often|never|just|also)\s+)?(have|go|do|like|love|want|need|work|live|eat|drink|study|play|prefer)\b/gi,
        (_m, subj: string, adv: string, v: string) =>
          `${subj} ${adv || ''}${inflect3sgPresent(v.toLowerCase())}`
      );
    }

    // 8. Fix Word Order, Double Comparatives & L1 Preposition Collocations
    text = text.replace(/\b(went|bought|ate|drank|visited|stayed)\s+i\b/gi, 'I $1');
    text = text.replace(/\b(went|go)\s+(bandung|jakarta|bali|tokyo|osaka|kyoto)\b/gi, '$1 to $2');
    text = text.replace(/\b(in|go)\s+library\b/gi, 'at the library');
    text = text.replace(/\bmore\s+(better|easier|faster|bigger|smaller|cheaper|harder|higher|lower|longer)\b/gi, '$1');
    text = text.replace(/\bmarried\s+with\b/gi, 'married to');
    text = text.replace(/\binterested\s+on\b/gi, 'interested in');
    text = text.replace(/\b(depend|depends|depended)\s+of\b/gi, '$1 on');
    text = text.replace(/\bgood\s+in\s+(english|japanese|mandarin|speaking|writing|reading|math|cooking|coding|sports)\b/gi, 'good at $1');
    text = text.replace(/\b(discuss|discussed|discussing)\s+about\b/gi, '$1');
    text = text.replace(/\b(listen|listening|listened)\s+music\b/gi, '$1 to music');

    // 8b. Fix Redundant Subject Pronoun after Noun: "this app it has" -> "this app has"
    text = text.replace(/\b(this\s+[a-zA-Z]+|the\s+[a-zA-Z]+|my\s+[a-zA-Z]+)\s+(it|he|she|they)\s+/gi, '$1 ');

    // 8c. Fix Copula before Sensory Verbs & "similar with": "it is look similar with" -> "it looks similar to"
    text = text.replace(/\b(it|this|that)\s+is\s+(look|seem|sound|taste|feel)s?\b/gi, '$1 $2s');
    text = text.replace(/\b(it|this|that)'s\s+(look|seem|sound|taste|feel)s?\b/gi, '$1 $2s');
    text = text.replace(/\bsimilar\s+with\b/gi, 'similar to');

    // 9. Fix Bare Want in Service Request Context
    text = text.replace(
      /\bi\s+want\s+(a\s+|an\s+)?(hot\s+|iced\s+)?(coffee|latte|tea|espresso|water)\b/gi,
      'I would like a $2$3, please'
    );

    // Clean spacing and formatting
    text = text.replace(/\s{2,}/g, ' ').trim();
    if (text.length > 0) {
      text = text.charAt(0).toUpperCase() + text.slice(1);
      if (!/[.!?]$/.test(text)) {
        text += '.';
      }
    }
    return text;
  }

  if (targetLang === 'ja') {
    // Clean hesitation sounds
    text = text.replace(/^(\s*(えっと|ええと|あの[ね]?|う[ー~]*ん|ああ|うん)\s*[,、]*\s*)+/, '');
    // Fix subject / object particle slip
    text = text.replace(/(私|僕|俺|君|あなた)を(行き|来|食べ|飲み|勉強し)/g, '$1は$2');
    // Fix wrong object particle に -> を on food/drink items before consume verbs
    text = text.replace(
      /(コーヒー|アイスコーヒー|ホットコーヒー|紅茶|水|お茶|ラテ|ケーキ|パン|サンドイッチ|ご飯|ラーメン|寿司)に([^。、]*?(?:飲み|飲む|食べ|ください|お願い))/g,
      '$1を$2'
    );
    // Fix verb dict + desu -> polite masu across N5/N4 core verbs
    const jaDictToMasu: Array<[RegExp, string]> = [
      [/飲む\s*です/g, '飲みます'],
      [/食べる\s*です/g, '食べます'],
      [/行く\s*です/g, '行きます'],
      [/来る\s*です/g, '来ます'],
      [/勉強する\s*です/g, '勉強します'],
      [/お願いする\s*です/g, 'お願いします'],
      [/する\s*です/g, 'します'],
      [/見る\s*です/g, '見ます'],
      [/買う\s*です/g, '買います'],
      [/読む\s*です/g, '読みます'],
      [/書く\s*です/g, '書きます'],
      [/話す\s*です/g, '話します'],
      [/帰る\s*です/g, '帰ります'],
      [/待つ\s*です/g, '待ちます'],
      [/遊ぶ\s*です/g, '遊びます'],
      [/休む\s*です/g, '休みます'],
      [/働く\s*です/g, '働きます'],
    ];
    for (const [re, rep] of jaDictToMasu) {
      text = text.replace(re, rep);
    }
    // Fix location particle: "図書館に勉強" -> "図書館で勉強"
    text = text.replace(/(図書館|カフェ|部屋|学校|うち|家|教室)に(勉強|練習|仕事|読書)(する|します|した|しました)/g, '$1で$2$3');

    // Fix past tense slips: "〜ますでした" -> "〜ました"
    text = text.replace(/(行き|食べ|飲み|見|言い|し|来|買い|読み|書き|話し|勉強し|遊び|休み|働き|帰り)ますでした/g, '$1ました');
    // Fix i-adjective past: "美味しいでした" -> "美味しかったです"
    text = text.replace(
      /(美味しい|おいしい|忙しい|楽しい|面白い|難しい|易しい|高い|安い|暑い|寒い)でした/g,
      (adj) => `${adj.slice(0, -4)}かったです`
    );
    text = text.replace(/(?:いい|良い)でした/g, 'よかったです');
    // Fix na-adjective / noun double copula
    text = text.replace(/静かでしたです/g, '静かでした');
    text = text.replace(/綺麗でしたです/g, '綺麗でした');
    // Fix conditional tara: "勉強するたら" -> "勉強したら"
    text = text.replace(/勉強するたら/g, '勉強したら');
    text = text.replace(/するたら/g, 'したら');
    text = text.replace(/くるたら|来るたら/g, '来たら');
    text = text.replace(/行くたら|いくたら/g, '行ったら');
    text = text.replace(/買うたら/g, '買ったら');
    text = text.replace(/飲むたら/g, '飲んだら');
    text = text.replace(/読むたら/g, '読んだら');
    text = text.replace(/食べるたら/g, '食べたら');

    text = text.replace(/\s{2,}/g, ' ').trim();
    return text;
  }

  if (targetLang === 'zh') {
    text = text.replace(/^(\s*(呃|嗯|那个|就是)\s*[,，]*\s*)+/u, '');
    text = text.replace(/(我|你|他|她|我们)是(喜欢|想|要|去|吃|喝|觉得|知道|学习|工作)/gu, '$1$2');
    text = text.replace(/一个(咖啡|拿铁|美式|奶茶|茶|水|牛奶|果汁)/gu, '一杯$1');
    text = text.replace(/不(吃|喝|去|看|买|做)了(昨天|刚才|上个)/gu, '$2没$1');
    text = text.replace(/很非常|非常很/gu, '非常');
    // Fix trailing location word-order trap: "我学习汉语在家里。" -> "我在家里学习汉语。"
    text = text.replace(
      /^(我|你|他|她|我们|大家)?([^\u3002\uff01\uff1f!?]+?)((?:在|到)(?:家里|家|图书馆|学校|咖啡馆|餐厅|公园|办公室|房间|宿舍))([。！？!?]*)$/u,
      (_m, subj = '', predicate: string, loc: string, punct = '') => {
        const cleanPred = String(predicate || '').trim();
        if (!cleanPred || cleanPred.startsWith('在')) {
          return `${subj}${cleanPred}${loc}${punct}`;
        }
        return `${subj}${loc}${cleanPred}${punct}`;
      }
    );
    text = text.replace(/\s{2,}/g, ' ').trim();
    return text;
  }

  return text;
}

/**
 * Acoustic & Script Sanitizer, Rejects Russian/Cyrillic and unrelated foreign-script ASR hallucinations
 * before they can pollute live transcripts, trigger Russian replies, or enter Braincore memory.
 */
export function sanitizeHallucinatedTranscript(
  rawText: string,
  targetLang: TargetLang = 'ja',
  locale: LearnerLocale = 'id'
): string {
  const text = String(rawText || '');
  if (!text.trim()) return '';

  const locCode = String(locale || 'id').toLowerCase().split(/[-_]/)[0];

  // Forbidden scripts that indicate unconstrained multilingual ASR misfire (unless matching the learner's UI locale)
  const baseForbiddenRegex =
    locCode === 'ru'
      ? /[\u0370-\u03FF\u0590-\u05FF\u0600-\u06FF\u0900-\u097F\uAC00-\uD7AF\u1100-\u11FF]/g
      : locCode === 'ko'
        ? /[\u0400-\u052F\u2DE0-\u2DFF\uA640-\uA69F\u0370-\u03FF\u0590-\u05FF\u0600-\u06FF\u0900-\u097F]/g
        : locCode === 'ar'
          ? /[\u0400-\u052F\u2DE0-\u2DFF\uA640-\uA69F\u0370-\u03FF\u0590-\u05FF\u0900-\u097F\uAC00-\uD7AF\u1100-\u11FF]/g
          : /[\u0400-\u052F\u2DE0-\u2DFF\uA640-\uA69F\u0370-\u03FF\u0590-\u05FF\u0600-\u06FF\u0900-\u097F\uAC00-\uD7AF\u1100-\u11FF]/g;
  const enCjkRegex = /[\u3040-\u30FF\u3400-\u4DBF\u4E00-\u9FFF]/g;

  const hadLeadSpace = /^\s/.test(text);
  const hadTrailSpace = /\s$/.test(text);
  const baseMatches = text.match(baseForbiddenRegex) || [];
  const enCjkMatches = targetLang === 'en' ? (text.match(enCjkRegex) || []) : [];
  const forbiddenCount = baseMatches.length + enCjkMatches.length;
  if (forbiddenCount > 0) {
    let stripped = text.replace(baseForbiddenRegex, ' ');
    if (targetLang === 'en') {
      stripped = stripped.replace(enCjkRegex, ' ');
    }
    stripped = stripped.replace(/\s{2,}/g, ' ').trim();
    const validScriptRegex =
      targetLang === 'ja'
        ? locCode === 'th'
          ? /[A-Za-zÀ-ÖØ-öø-ÿ\u1E00-\u1EFF\u3040-\u30FF\u4E00-\u9FAF\u0E00-\u0E7F]/g
          : locCode === 'km'
            ? /[A-Za-zÀ-ÖØ-öø-ÿ\u1E00-\u1EFF\u1780-\u17FF\u3040-\u30FF\u4E00-\u9FAF]/g
            : locCode === 'ru'
              ? /[A-Za-zÀ-ÖØ-öø-ÿ\u1E00-\u1EFF\u0400-\u04FF\u3040-\u30FF\u4E00-\u9FAF]/g
              : /[A-Za-zÀ-ÖØ-öø-ÿ\u1E00-\u1EFF\u3040-\u30FF\u4E00-\u9FAF]/g
        : targetLang === 'zh'
          ? locCode === 'th'
            ? /[A-Za-zÀ-ÖØ-öø-ÿ\u1E00-\u1EFF\u4E00-\u9FFF\u0E00-\u0E7F]/g
            : locCode === 'km'
              ? /[A-Za-zÀ-ÖØ-öø-ÿ\u1E00-\u1EFF\u1780-\u17FF\u4E00-\u9FFF]/g
              : locCode === 'ja'
                ? /[A-Za-zÀ-ÖØ-öø-ÿ\u1E00-\u1EFF\u3040-\u30FF\u4E00-\u9FFF]/g
                : locCode === 'ru'
                  ? /[A-Za-zÀ-ÖØ-öø-ÿ\u1E00-\u1EFF\u0400-\u04FF\u4E00-\u9FFF]/g
                  : /[A-Za-zÀ-ÖØ-öø-ÿ\u1E00-\u1EFF\u4E00-\u9FFF]/g
          : locCode === 'th'
            ? /[A-Za-zÀ-ÖØ-öø-ÿ\u1E00-\u1EFF\u0E00-\u0E7F]/g
            : locCode === 'km'
              ? /[A-Za-zÀ-ÖØ-öø-ÿ\u1E00-\u1EFF\u1780-\u17FF]/g
              : locCode === 'ja'
                ? /[A-Za-zÀ-ÖØ-öø-ÿ\u1E00-\u1EFF\u3040-\u30FF\u4E00-\u9FAF]/g
                : locCode === 'ru'
                  ? /[A-Za-zÀ-ÖØ-öø-ÿ\u1E00-\u1EFF\u0400-\u04FF]/g
                  : /[A-Za-zÀ-ÖØ-öø-ÿ\u1E00-\u1EFF]/g;
    const validMatches = stripped.match(validScriptRegex) || [];
    if (validMatches.length < 2 || forbiddenCount >= validMatches.length) {
      return '';
    }
    return `${hadLeadSpace ? ' ' : ''}${stripped}${hadTrailSpace ? ' ' : ''}`;
  }

  // If locale is not Thai ('th'), Thai script should also be stripped from ASR hallucinations
  if (locCode !== 'th' && /[\u0E00-\u0E7F]/.test(text)) {
    const stripped = text.replace(/[\u0E00-\u0E7F]+/g, ' ').replace(/\s{2,}/g, ' ').trim();
    return stripped.length >= 2 ? `${hadLeadSpace ? ' ' : ''}${stripped}${hadTrailSpace ? ' ' : ''}` : '';
  }

  return text;
}

/**
 * Classic TTS Sanitizer, Removes literal laugh tokens ("haha", "wkwk", "あはは") before sending
 * to classical `/api/tts/line` (Edge-TTS) so the synthesizer never spells out robotic laughter.
 */
export function sanitizeSpokenTextForClassicTts(
  rawText: string,
  targetLang: TargetLang
): string {
  let clean = stripEmojisAndEmotWords(rawText).trim();
  if (!clean) return '';
  if (targetLang === 'ja') {
    clean = clean
      .replace(/^(?:あはは+|アハハ+|ハハハ+|ふふふ+|フフフ+|えへへ+)[！!、,。\s]*/u, '')
      .replace(/[（(]\s*(?:笑|わら|w+)\s*[）)]/giu, '')
      .trim();
  } else {
    clean = clean
      .replace(/^(?:ha\s*ha(?:\s*ha)*|he\s*he|hahaha+|haha+|hehe+|wkwk(?:wk)*)[!,.\s—-]*/i, '')
      .replace(/\b(?:hahaha+|haha|hehe|wkwk(?:wk)*)\b[!,.\s]*/gi, '')
      .replace(/\s{2,}/g, ' ')
      .trim();
    if (clean.length > 0 && /^[a-z]/.test(clean)) {
      clean = clean.charAt(0).toUpperCase() + clean.slice(1);
    }
  }
  return clean || stripEmojisAndEmotWords(rawText).trim();
}

/**
 * Client-side pedagogical evaluator enforcing the FIEZEL Braincore Zero-Dumbing Invariant:
 * - Zero false praise (`ok: false` whenever morphological, syntactic, particle, or pragmatic misconceptions occur)
 * - Exact `misconceptionId`, `whyFailsId`, `whyFailsTh`, and `syntacticCorrection`
 * - Rejects off-topic or verb-less noun salads / gibberish
 */
export function evaluateUtteranceClientSide(params: {
  text: string;
  scenario: CallScenario;
  targetLang: TargetLang;
  history?: Array<{ speaker: 'ai' | 'user'; text: string }>;
  speakingDurationSec?: number;
  inputMode?: 'voice' | 'typed' | 'quick_chip';
  fluencyTelemetry?: Partial<TurnAcousticTelemetry> | null;
  expectedTargetText?: string;
  activePopupMode?: string;
}): FlexibleTurnEvaluationResult {
  const exact = params.text.trim();
  const lower = exact.toLowerCase();
  const { scenario, targetLang, history } = params;
  const scenarioId = scenario.id;
  const lastAiTurn = [...(history || [])].reverse().find((h) => h.speaker === 'ai');
  const computeDynamicFluency = (isTurnOk: boolean): number =>
    evaluateConversationalOralFluency({
      text: exact,
      targetLang,
      durationSec: params.speakingDurationSec,
      ok: isTurnOk,
      inputMode: params.inputMode || (params.speakingDurationSec && params.speakingDurationSec > 0 ? 'voice' : 'typed'),
      telemetry: params.fluencyTelemetry,
    }).fluencyScore;

  const idIntent = translateLearnerIndonesianIntent(exact, targetLang);
  if (idIntent && !(scenario.personaId === 'ssw_sensei' || scenarioId.startsWith('scen_ssw_'))) {
    const corr = idIntent.target;
    const whyId = `Kamu barusan mengucapkan bahasa Indonesia ("${exact}"). Dalam bahasa target, ungkapkan maksudmu dengan kalimat: "${corr}".`;
    const whyTh = `เมื่อสักครู่คุณพูดเป็นภาษาถิ่น ในภาษาเป้าหมายให้พูดว่า: "${corr}"`;
    const aiPrompt =
      targetLang === 'ja'
        ? `なるほど！「${exact}」と言いたいのね。日本語では「${corr}」って言うよ。一緒にもう一回言ってみて！`
        : targetLang === 'zh'
          ? `明白了！你想说“${exact}”对吧？用中文可以说：“${corr}”。来，跟我一起读一遍！`
          : `Got it! To say "${exact}" naturally in English, say: "${corr}". Try repeating that out loud!`;
    return {
      ok: false,
      accuracyScore: 68,
      grammarScore: 65,
      fluencyScore: computeDynamicFluency(false),
      vocabUsageScore: 70,
      userExactTranscript: exact,
      misconceptionId: 'ID_TO_TARGET_EXPRESS_HELP',
      whyFailsId: whyId,
      whyFailsTh: whyTh,
      missingTokens: [corr],
      syntacticCorrection: corr,
      naturalReformulation: corr,
      pedagogicalFeedbackId: whyId,
      pedagogicalFeedbackTh: whyTh,
      aiReply: aiPrompt,
      aiReplyTranslationId: `Paham! Untuk mengatakan "${exact}", ucapkan: "${corr}". Ayo coba ulangi bersama!`,
      aiReplyTranslationTh: `เข้าใจแล้ว! หากต้องการพูดว่า "${exact}" ให้พูดว่า: "${corr}" ลองพูดตามอีกครั้งนะ!`,
      nextSuggestedReplies: [],
    };
  }

  const targetPassage = (params.expectedTargetText || '').trim();
  const isPopupMetaQuestion =
    /^(?:apa\s+arti|artinya|terjemah(?:kan)?|maksudnya|jelaskan|kenapa\s+salah|yang\s+benar|opsi|pilihan|nomor\s+\d+|kata\s+(?:ini|itu|pertama|kedua|ketiga)|read\s+aloud|baca\s+ulang|contoh|explain|how\s+to\s+pronounce|cara\s+baca|ulangi|ganti\s+soal|soal\s+berikutnya|next\s+question|tutup|close|terima\s+kasih|makasih|ok\s+paham)\b/i.test(
      exact
    );
  if (
    targetPassage &&
    !isPopupMetaQuestion &&
    (params.activePopupMode === 'pte_read_aloud' ||
      scenarioId === 'scen_pte_ra_level2' ||
      scenario.competencyId === 'speak_pte_read_aloud')
  ) {
    const alignment = alignSpokenToTargetPassage(targetPassage, exact, targetLang);
    const wordPct = Math.round(alignment.wordAccuracy * 100);
    const phonPct = Math.round(alignment.phoneticAccuracy * 100);
    if (!alignment.passed) {
      const pairDetail = alignment.mispronouncedPairs
        .slice(0, 4)
        .map((p) => `"${p.heard || '?'}" -> seharusnya "${p.expected}"`)
        .join(', ');
      const missedDetail = alignment.missedWords.slice(0, 5).join(', ');
      const whyId = `Akurasi bacaanmu ${wordPct}% (fonetik ${phonPct}%).${pairDetail ? ` Pengucapan meleset: ${pairDetail}.` : ''}${missedDetail ? ` Kata terlewat: ${missedDetail}.` : ''} Baca ulang kalimat target di layar dengan artikulasi jelas.`;
      const whyTh = `ความแม่นยำในการอ่าน ${wordPct}% (โฟเนติกส์ ${phonPct}%)${pairDetail ? ` คำที่ออกเสียงผิด: ${pairDetail}` : ''}${missedDetail ? ` คำที่ข้าม: ${missedDetail}` : ''} กรุณาอ่านประโยคเป้าหมายบนหน้าจอใหม่อีกครั้ง`;
      const aiPrompt =
        targetLang === 'ja'
          ? `画面の文と少しズレているよ（一致率${wordPct}%）。「${pairDetail || missedDetail || targetPassage}」に気をつけて、もう一度ゆっくり読んでみよう！`
          : targetLang === 'zh'
            ? `读音和屏幕上的句子还有偏差（准确率${wordPct}%）。注意「${pairDetail || missedDetail || targetPassage}」，再清楚读一遍吧！`
            : `Wait, your reading accuracy was ${wordPct}% (${phonPct}% phonetic match).${pairDetail ? ` Watch out for: ${pairDetail}.` : ''}${missedDetail ? ` You skipped: ${missedDetail}.` : ''} Please read the passage on your screen again clearly!`;
      return {
        ok: false,
        accuracyScore: Math.max(12, phonPct),
        grammarScore: Math.max(15, wordPct),
        fluencyScore: computeDynamicFluency(false),
        vocabUsageScore: Math.max(15, wordPct),
        userExactTranscript: exact,
        misconceptionId: 'READ_ALOUD_PRONUNCIATION_MISMATCH',
        whyFailsId: whyId,
        whyFailsTh: whyTh,
        missingTokens: [
          ...alignment.missedWords,
          ...alignment.mispronouncedPairs.map((p) => p.expected),
        ],
        syntacticCorrection: targetPassage,
        naturalReformulation: targetPassage,
        pedagogicalFeedbackId: whyId,
        pedagogicalFeedbackTh: whyTh,
        aiReply: aiPrompt,
        aiReplyTranslationId: whyId,
        aiReplyTranslationTh: whyTh,
        nextSuggestedReplies: [],
        readAloudAlignment: alignment,
      };
    }

    const passId = `Tepat sekali! Akurasi bacaanmu ${wordPct}% (fonetik ${phonPct}%)${alignment.mispronouncedPairs.length > 0 ? `, tinggal haluskan: ${alignment.mispronouncedPairs.slice(0, 2).map((p) => p.expected).join(', ')}` : ''}.`;
    const passTh = `ยอดเยี่ยม! ความแม่นยำในการอ่าน ${wordPct}% (โฟเนติกส์ ${phonPct}%)`;
    return {
      ok: true,
      accuracyScore: Math.max(82, phonPct),
      grammarScore: Math.max(84, wordPct),
      fluencyScore: computeDynamicFluency(true),
      vocabUsageScore: Math.max(82, wordPct),
      userExactTranscript: exact,
      misconceptionId: null,
      whyFailsId: null,
      whyFailsTh: null,
      missingTokens: alignment.missedWords,
      syntacticCorrection: null,
      naturalReformulation: targetPassage,
      pedagogicalFeedbackId: passId,
      pedagogicalFeedbackTh: passTh,
      aiReply:
        targetLang === 'ja'
          ? `完璧！発音もリズムもとても綺麗だったよ（正確率${wordPct}%）。次の文に進もうか？`
          : targetLang === 'zh'
            ? `太棒了！发音和节奏都很准确（准确率${wordPct}%）。我们继续下一句吧？`
            : `Spot on! Your pronunciation and word alignment hit ${wordPct}% (${phonPct}% phonetic match). Ready for the next sentence?`,
      aiReplyTranslationId: passId,
      aiReplyTranslationTh: passTh,
      nextSuggestedReplies: [],
      readAloudAlignment: alignment,
    };
  }

  if (targetLang === 'en') {
    const hasSubjectDrop =
      /\b(because\s+is|think\s+is|very\s+convenient\s+because\s+is)\b/i.test(lower);
    const hasBePlusBaseVerb =
      /\b(i\s+am|you\s+are|he\s+is|she\s+is|we\s+are|they\s+are|i'm)\s+(want|agree|disagree|like|need|prefer|know|believe|think|go|eat|drink|buy|work|study|live|have|stay|visit)\b/i.test(
        lower
      );
    const hasDoubleConjunction =
      /\balthough\b[^.?!]+?\bbut\b|\bthough\b[^.?!]+?\bbut\b|\bbecause\b[^.?!]+?\bso\b/i.test(
        lower
      );
    const hasMissingAuxProgressive =
      /\b(i|you|we|they|he|she)\s+(meeting|going|studying|working|eating|drinking|buying|staying|visiting|reading|waiting)\b/i.test(
        lower
      );
    const hasBrokenWordOrderOrPrep =
      /^\s*(went|go|ate|eat|bought|buy|visited|stayed)\s+(i|we|he|she|they)\b/i.test(lower) ||
      /\b(in\s+library|go\s+library|went\s+i\s+yesterday|go\s+bandung|went\s+bandung)\b/i.test(
        lower
      );
    const pastAnchoredReform = EN_PAST_TIME_ANCHOR_RE.test(exact)
      ? inflectPastAnchoredEnglish(exact)
      : exact;
    const hasSurgicalPastShift =
      pastAnchoredReform.trim().toLowerCase() !== exact.trim().toLowerCase();
    const hasPastTenseError =
      hasSurgicalPastShift ||
      /\b(goed|buyed|eated|drinked|sawd|seed|taked|tooked|maked|comed|thinked|bringed|teached|catched|sleeped|feeled|leaved|spended|sended|gived|finded|knowed|runned|winned|losed|writed|speaked|choosed|breaked|forgetted|heared|metted)\b/i.test(
        lower
      ) ||
      ((scenarioId.includes('past') || scenarioId.includes('weekend')) &&
        /\b(i|we)\s+(go|eat|buy|drink|meet|see|take)\b/i.test(lower) &&
        !/\b(will|can|to|would|could|should|usually|always)\s+(go|eat|buy|drink|meet|see|take)\b/i.test(
          lower
        ));
    const hasDoublePastError =
      /\b(?:didn't|did\s+not|did\s+(?:you|i|we|they|he|she|it))\s+(?:went|ate|drank|bought|saw|met|came|took|made|got|had|said|told|spoke|wrote|slept|felt|left|spent|sent|gave|found|thought|brought|taught|caught|paid|ran|woke|drove|knew|lost|won|forgot|chose|broke|heard)\b/i.test(
        lower
      );
    const has3sgAgreementError =
      !EN_PAST_TIME_ANCHOR_RE.test(exact) &&
      (/\b(he|she|it)\s+(?:don't|do\s+not)\b/i.test(lower) ||
        /\b(?:doesn't|does\s+not)\s+(?:has|goes|does|likes|wants|needs|works|lives|eats|drinks|studies|plays|makes|takes)\b/i.test(
          lower
        ) ||
        /\b(he|she|it)\s+(?:(?:really|always|usually|often|never|just|also)\s+)?(have|go|do|like|love|want|need|work|live|eat|drink|study|play|prefer)\b/i.test(
          lower
        ));
    const hasDoubleComparativeOrUncountable =
      /\bmore\s+(?:better|easier|faster|bigger|smaller|cheaper|harder|higher|lower|longer)\b/i.test(
        lower
      ) ||
      /\b(?:informations|advices|homeworks|equipments|much\s+(?:people|friends|books|things|places|students))\b/i.test(
        lower
      );
    const hasModalToError = /\b(can\s+to|must\s+to|should\s+to|will\s+to|would\s+to|could\s+to)\b/i.test(
      lower
    );
    const hasPossessiveMineNoun =
      /\bmine\s+(job|jobe|work|house|home|friend|friends|family|brother|sister|car|school|office|hobby|life|name|team|project|idea)\b/i.test(
        lower
      );
    const hasItIsLookOrSimilarWith =
      /\b(it\s+is\s+look|it's\s+look|similar\s+with|married\s+with|interested\s+on|depend(?:s|ed)?\s+of|good\s+in\s+(?:english|japanese|mandarin|speaking|writing|reading|math|cooking|coding|sports)|discuss(?:ed|ing)?\s+about|listen(?:ing|ed)?\s+music)\b/i.test(
        lower
      );
    const hasBareWantRequest =
      /\b(i\s+want\s+(hot\s+|iced\s+|a\s+)?(coffee|tea|latte|water|cake|drink|food)|give\s+me\s+coffee)\b/i.test(
        lower
      );

    const isAffirmationEn =
      /^(yes|no|sure|ok|okay|hi|hello|yep|nope|thanks|thank you|of course|why not|me too|i agree|hot coffee|iced coffee|iced tea|black coffee)[.!?]?$/i.test(
        lower
      ) ||
      /^(yes please|no thank you|sounds great|sounds good|not really|not yet|hot coffee, please|hot coffee please|iced latte please|iced latte, please)[.!?]?$/i.test(
        lower
      ) ||
      /\b(coffee|tea|latte|water|espresso)\s*,?\s*please\b/i.test(lower);

    const hasFiniteVerbOrGreeting =
      isAffirmationEn ||
      /\b(am|is|are|was|were|be|been|have|has|had|do|does|did|will|would|could|should|can|may|might|must|like|love|prefer|want|need|live|stay|work|study|go|went|come|came|eat|ate|drink|drank|buy|bought|visit|visited|meet|met|see|saw|read|think|believe|agree|disagree|feel|felt|save|saves|help|helps|make|makes|take|took|order|have|had|hello|hi|good\s+morning|good\s+afternoon|thank\s+you|thanks|yes|sure|please|sounds|great|fine)\b/i.test(
        lower
      ) || /\b(i'd|i'm|i'll|we're|we've|it's|that's|there's|don't|doesn't|didn't)\b/i.test(lower);

    const hasScenarioRelevance = (() => {
      if (isAffirmationEn) {
        return true;
      }
      if (scenarioId.includes('free')) {
        return true;
      }
      if (scenarioId.includes('cafe')) {
        return /\b(coffee|tea|latte|espresso|cappuccino|mocha|water|juice|milk|cake|croissant|muffin|sandwich|bread|snack|cup|glass|hot|iced|cold|warm|small|medium|large|size|here|to\s+go|takeaway|card|cash|pay|table|menu|recommend|sugar|sweet|order|drink|have|like|please|library|friend|study|work|read)\b/i.test(
          lower
        );
      }
      if (scenarioId.includes('past') || scenarioId.includes('weekend')) {
        return /\b(weekend|yesterday|last|went|visited|stayed|ate|drank|watched|played|studied|worked|had|met|saw|bought|trip|vacation|holiday|family|friend|friends|market|beach|mountain|city|bandung|bali|jakarta|cafe|restaurant|movie|park|home|house|happy|fun|great|delicious|good|tired|relax)\b/i.test(
          lower
        );
      }
      if (scenarioId.includes('work') || scenarioId.includes('standup')) {
        return /\b(project|task|report|feature|bug|client|team|meeting|deadline|review|test|design|code|data|update|finish|finished|completed|working|today|yesterday|blocker|help|schedule|office|slide|presentation)\b/i.test(
          lower
        );
      }
      if (scenarioId.includes('ielts') || scenarioId.includes('academic')) {
        return /\b(remote|work|working|home|office|company|employee|employer|student|education|technology|society|environment|time|commute|balance|productive|productivity|collaboration|lonely|isolated|flexible|advantage|disadvantage|benefit|drawback|believe|think|opinion|agree|disagree|however|although|furthermore|moreover|because|therefore)\b/i.test(
          lower
        );
      }
      return true;
    })();

    const missingTokens: string[] = [];
    const isFirstTurn = !history || history.filter((h) => h.speaker === 'user').length === 0;
    if (isFirstTurn) {
      if (scenarioId.includes('free')) {
        // Free Talk mode: no rigid mandatory phrase required on opening turn
      } else if (scenarioId.includes('cafe')) {
        if (!/\b(would like|i'd like|could i|may i|can i|please)\b/i.test(lower)) {
          missingTokens.push("I'd like...", 'Could I have...');
        }
      } else if (scenarioId.includes('weekend') || scenarioId.includes('past')) {
        if (
          !/\b(went|visited|stayed|ate|drank|watched|played|studied|worked|had|met|saw|bought|was|were)\b/i.test(
            lower
          )
        ) {
          missingTokens.push('went to (V2)', 'ate / met (V2)');
        }
      } else if (scenarioId.includes('ielts')) {
        if (
          !/\b(although|however|while|on the other hand|furthermore|because|believe|think|in my opinion)\b/i.test(
            lower
          )
        ) {
          missingTokens.push('Although / However', 'because');
        }
      }
    }

    const wordCount = exact.split(/\s+/).filter(Boolean).length;
    const isTooShort = wordCount < 2 && !isAffirmationEn;
    const isOffTopicOrGibberish = !hasFiniteVerbOrGreeting || !hasScenarioRelevance;

    if (
      hasSubjectDrop ||
      hasBePlusBaseVerb ||
      hasDoubleConjunction ||
      hasMissingAuxProgressive ||
      hasBrokenWordOrderOrPrep ||
      hasPastTenseError ||
      hasDoublePastError ||
      has3sgAgreementError ||
      hasDoubleComparativeOrUncountable ||
      hasModalToError ||
      hasPossessiveMineNoun ||
      hasItIsLookOrSimilarWith ||
      hasBareWantRequest ||
      isTooShort ||
      isOffTopicOrGibberish
    ) {
      let misconceptionId = 'EN_INCOMPLETE_CLAUSE_01';
      let whyFailsId =
        'Kalimat masih terlalu singkat atau belum memuat struktur subjek + kata kerja yang utuh sesuai konteks situasi.';
      let whyFailsTh =
        'ประโยคยังสั้นเกินไปหรือยังไม่มีโครงสร้างประธาน + กริยาที่สมบูรณ์ตามบริบทของสถานการณ์';

      if (hasBePlusBaseVerb && hasDoubleConjunction) {
        misconceptionId = 'EN_STATIVE_BE_AND_DOUBLE_CONJ';
        whyFailsId =
          'Perhatikan 2 hal: (1) Kata kerja seperti "agree/want/think" tidak boleh didahului "am/is/are". (2) Jangan gunakan "Although" dan "but" bersamaan dalam satu kalimat.';
        whyFailsTh =
          'ข้อควรระวัง 2 จุด: (1) ห้ามใช้ am/is/are นำหน้ากริยา agree/want และ (2) ห้ามใช้ "Although" ร่วมกับ "but" ในประโยคเดียวกัน';
      } else if (hasBePlusBaseVerb && hasMissingAuxProgressive) {
        misconceptionId = 'EN_DOUBLE_VERB_AND_MISSING_AUX';
        whyFailsId =
          'Jangan gabungkan "am/is/are" dengan kata kerja dasar, namun sertakan "am/is/are" sebelum bentuk "-ing" (Present Continuous).';
        whyFailsTh =
          'ห้ามใช้ am/is/are หน้ากริยาช่อง 1 แต่ต้องใส่ am/is/are หน้ากริยาเติม -ing';
      } else if (hasBePlusBaseVerb) {
        misconceptionId = 'stative_verb_continuous';
        whyFailsId =
          'To Be + Kata Kerja Dasar: Jangan menaruh "am/is/are" di depan kata kerja murni seperti "want", "think", atau "agree". Gunakan langsung Subjek + Kata Kerja.';
        whyFailsTh =
          'ห้ามใส่ "am/is/are" หน้ากริยาแท้ เช่น want, think หรือ agree ให้ใช้ประธานตามด้วยกริยาได้เลย';
      } else if (hasDoubleConjunction) {
        misconceptionId = 'double_conjunction_although_but';
        whyFailsId =
          'Konjungsi Ganda: Kalimat dengan "Although" tidak boleh memakai "but" lagi (dan "Because" tidak boleh memakai "so"). Pilih salah satu.';
        whyFailsTh =
          'คำเชื่อมซ้อน: เมื่อใช้ "Although" แล้ว ห้ามใส่ "but" ซ้ำในประโยคหลัก';
      } else if (hasMissingAuxProgressive) {
        misconceptionId = 'missing_be_auxiliary_continuous';
        whyFailsId =
          'Present Continuous: Kata kerja berakhiran "-ing" membutuhkan to be ("am / is / are") di depannya.';
        whyFailsTh =
          'กริยาเติม -ing ใน Present Continuous ต้องมี am/is/are นำหน้าเสมอ';
      } else if (hasBrokenWordOrderOrPrep) {
        misconceptionId = 'EN_WORD_ORDER_SVO_AND_PREPOSITION';
        whyFailsId =
          'Urutan Kata & Preposisi: Gunakan urutan Subjek + Kata Kerja, tambahkan "to" sebelum nama kota tujuan, dan "at the" untuk lokasi seperti library.';
        whyFailsTh =
          'ลำดับคำและบุพบท: ต้องเรียง ประธาน + กริยา และใช้บุพบทบอกสถานที่ให้ถูกต้อง';
      } else if (hasDoublePastError) {
        misconceptionId = 'double_past_did_plus_v2';
        whyFailsId =
          'Double Past: Setelah kata bantu lampau "did / didn\'t", kata kerja wajib kembali ke bentuk dasar (V1), bukan V2.';
        whyFailsTh =
          'หลังกริยาช่วย "did / didn\'t" ต้องใช้กริยาช่องที่ 1 (V1) เสมอ ห้ามใช้กริยาช่องที่ 2 ซ้ำ';
      } else if (hasPastTenseError) {
        misconceptionId = 'past_tense_irregular_goed';
        whyFailsId =
          'Past Simple (Kejadian Lampau): Karena ada keterangan waktu lampau, ubah kata kerja ke bentuk kedua (V2).';
        whyFailsTh =
          'เมื่อเล่าเหตุการณ์ในอดีตที่มีคำบอกเวลาชัดเจน ต้องผันกริยาเป็นช่องที่ 2 (Past Simple)';
      } else if (has3sgAgreementError) {
        misconceptionId = 'subject_verb_agreement_3sg';
        whyFailsId =
          'Kesesuaian Subjek Tunggal (He/She/It): Gunakan "doesn\'t" (diikuti V1) untuk kalimat negatif, dan tambahkan akhiran -s/-es (atau "has") pada kalimat positif.';
        whyFailsTh =
          'ประธานเอกพจน์บุรุษที่ 3 (He/She/It): ต้องใช้ doesn\'t + V1 ในประโยคปฏิเสธ หรือเติม -s/-es ในประโยคบอกเล่า';
      } else if (hasDoubleComparativeOrUncountable) {
        misconceptionId = 'comparison_or_countability_slip';
        whyFailsId =
          'Bentuk Perbandingan & Kata Benda Tak Terhitung: Jangan tambahkan "more" sebelum kata berakhiran "-er" (cukup "better/easier"), dan kata seperti "information/advice/homework" tidak memakai "-s".';
        whyFailsTh =
          'ห้ามใช้ "more" ซ้อนหน้าคำขั้นกว่าที่ลงท้ายด้วย -er และคำนามนับไม่ได้ เช่น information/advice/homework ไม่เติม -s';
      } else if (hasPossessiveMineNoun) {
        misconceptionId = 'possessive_pronoun_mine_noun';
        whyFailsId =
          'Kata Ganti Kepemilikan: Jangan gunakan "mine" di depan kata benda; gunakan "my" sebelum kata benda.';
        whyFailsTh =
          'ห้ามใช้ "mine" หน้าคำนามโดยตรง ให้ใช้ "my" หน้าคำนาม';
      } else if (hasItIsLookOrSimilarWith) {
        misconceptionId = 'preposition_collocation_similar_with';
        whyFailsId =
          'Pasangan Kata (Collocation) & Preposisi: Gunakan pasangan preposisi bahasa Inggris yang alami (mis. "similar to", "interested in", "good at", "listen to music", "discuss" tanpa "about").';
        whyFailsTh =
          'การใช้กริยาและบุพบทคู่คำ: ควรใช้คู่บุพบทที่ถูกต้องตามธรรมชาติของภาษาอังกฤษ (เช่น similar to, interested in, good at)';
      } else if (hasBareWantRequest) {
        misconceptionId = 'EN_PRAGMATIC_BARE_WANT';
        whyFailsId =
          'Kesopanan Memesan: Mengucapkan "I want..." langsung saat memesan terdengar kurang sopan. Gunakan "I would like..., please".';
        whyFailsTh =
          'การใช้ "I want..." โดยตรงฟังดูห้วนเกินไป ควรใช้ "I would like..., please"';
      } else if (hasSubjectDrop || hasModalToError) {
        misconceptionId = hasModalToError ? 'modal_plus_to_infinitive' : 'EN_CLAUSE_SUBJECT_OMISSION';
        whyFailsId =
          'Sintaksis Klausa & Modal: Kata hubung "because" wajib diikuti Subjek ("because it is..."), dan modal ("can/should/must") langsung diikuti V1 tanpa "to".';
        whyFailsTh =
          'หลัง "because" ต้องมีประธานชัดเจน และหลังกริยาช่วย (can/should/must) ไม่ต้องใส่ "to"';
      } else if (isOffTopicOrGibberish) {
        misconceptionId = 'EN_OFF_TOPIC_OR_NO_PREDICATE';
        whyFailsId =
          'Kalimat belum memiliki kata kerja (predikat) yang utuh. Gunakan pola Subjek + Kata Kerja + Objek.';
        whyFailsTh =
          'ประโยคยังไม่มีคำกริยาที่สมบูรณ์ กรุณาพูดเป็นประโยคที่มี ประธาน + กริยา + กรรม';
      }

      // STRICT ANTI-CANNED REFORMULATION INVARIANT:
      // Reformulate ONLY the learner's ACTUAL words. NEVER substitute unrelated static sentences ("Bandung", "hot coffee", etc.)!
      const naturalReform = synthesizeNaturalReformulation(exact, 'en', misconceptionId);
      const hasGenuineSurgicalDiff = isValidSurgicalCorrection(exact, naturalReform, 'en');
      const syntacticCorrection: string | null = hasGenuineSurgicalDiff ? naturalReform : null;
      const tokenDiffs = syntacticCorrection ? computeGrammarTokenDiffs(exact, syntacticCorrection, 'en') : [];
      if (tokenDiffs.length > 0) {
        const diffSummary = tokenDiffs.map((d) => `"${d.wrong}" -> "${d.right}"`).join(', ');
        whyFailsId = `${whyFailsId} (${diffSummary})`;
      }

      const spokenFixTarget = syntacticCorrection || exact;
      const aiReply = syntacticCorrection
        ? `Hold on, small grammar slip there! A more natural way to say your sentence is: "${syntacticCorrection}"`
        : `Hold on! Try expressing that with a complete Subject + Verb sentence so your meaning comes through clearly.`;

      return {
        ok: false,
        accuracyScore: 48,
        grammarScore: 42,
        fluencyScore: isTooShort ? Math.min(48, computeDynamicFluency(false)) : computeDynamicFluency(false),
        vocabUsageScore: isOffTopicOrGibberish ? 35 : 65,
        userExactTranscript: exact,
        misconceptionId,
        whyFailsId,
        whyFailsTh,
        missingTokens,
        syntacticCorrection,
        naturalReformulation: spokenFixTarget,
        pedagogicalFeedbackId: `${whyFailsId}${
          missingTokens.length > 0
            ? ` Kata/pola yang masih tertinggal: ${missingTokens.join(', ')}.`
            : ''
        }`,
        pedagogicalFeedbackTh: `${whyFailsTh}${
          missingTokens.length > 0 ? ` คำหรือโครงสร้างที่ยังขาด: ${missingTokens.join(', ')}` : ''
        }`,
        aiReply,
        aiReplyTranslationId: syntacticCorrection
          ? `Tunggu sebentar, ada sedikit selip grammar! Cara yang lebih alami untuk kalimatmu adalah: "${syntacticCorrection}"`
          : 'Tunggu sebentar! Coba ucapkan dalam kalimat utuh Subjek + Kata Kerja agar maksudmu jelas.',
        aiReplyTranslationTh:
          'เดี๋ยวก่อน ไวยากรณ์ยังคลาดเคลื่อนอยู่ ลองพูดทวนประโยคที่ถูกต้องตามคำแนะนำนี้อีกครั้งนะ',
        nextSuggestedReplies: [],
      };
    }

    const dynamicTurn = generateDynamicContextualAiReply({
      userText: exact,
      lastAiQuestionText: lastAiTurn?.text || scenario.openingLine,
      scenarioId,
      targetLang: 'en',
      history,
    });

    return {
      ok: true,
      accuracyScore: 94,
      grammarScore: 95,
      fluencyScore: computeDynamicFluency(true),
      vocabUsageScore: 92,
      userExactTranscript: exact,
      misconceptionId: null,
      whyFailsId: null,
      whyFailsTh: null,
      missingTokens: [],
      syntacticCorrection: null,
      naturalReformulation: exact,
      pedagogicalFeedbackId:
        'Struktur kalimat, ketepatan tense/verba, dan kesopanan pragmatis sudah tepat sesuai konteks skenario.',
      pedagogicalFeedbackTh:
        'โครงสร้างประโยค การเลือกใช้คำกริยา และความสุภาพเหมาะสมตามบริบทของสถานการณ์',
      aiReply: dynamicTurn.aiReply,
      aiReplyTranslationId: dynamicTurn.aiReplyTranslationId,
      aiReplyTranslationTh: dynamicTurn.aiReplyTranslationTh,
      nextSuggestedReplies: [],
    };
  }

  // Mandarin Chinese (zh) evaluation, Braincore Copula, Measure Word, Negation & Word-Order Diagnostics
  if (targetLang === 'zh') {
    const hasCopulaBeforeVerb = /(我|你|他|她|我们)是(喜欢|想|要|去|吃|喝|觉得|知道|学习|工作)/u.test(exact);
    const hasWrongMeasureWordDrink = /一个(咖啡|拿铁|美式|奶茶|茶|水|牛奶|果汁)/u.test(exact);
    const hasPastBuLeTrap = /不(吃|喝|去|看|买|做)了(昨天|刚才|上个)/u.test(exact);
    const hasDoubleDegreeAdv = /很非常|非常很/u.test(exact);
    const hasTrailingLocationZh =
      !/(?:在|到)(?:家里|家|图书馆|学校|咖啡馆|餐厅|公园|办公室|房间|宿舍)[^。！？!?]*(?:学习|练习|工作|吃|喝|看|住|睡|写|读)/u.test(
        exact
      ) &&
      /(?:学习|练习|工作|吃|喝|看|住|睡|写|读)[^\u3002\uff01\uff1f!?]*?(?:在|到)(?:家里|家|图书馆|学校|咖啡馆|餐厅|公园|办公室|房间|宿舍)[。！？!?]?$/u.test(
        exact
      );
    const isTooShortZh = exact.replace(/[^\u4E00-\u9FFFA-Za-z0-9]/g, '').length < 1;

    if (
      hasCopulaBeforeVerb ||
      hasWrongMeasureWordDrink ||
      hasPastBuLeTrap ||
      hasDoubleDegreeAdv ||
      hasTrailingLocationZh ||
      isTooShortZh
    ) {
      let misconceptionId = 'ZH_GRAMMAR_SLIP';
      let whyFailsId =
        'Susunan kalimat Mandarin masih terpengaruh terjemahan kata-per-kata. Perhatikan kata bantu dan kata penggolong yang tepat.';
      let whyFailsTh =
        'โครงสร้างประโยคภาษาจีนยังแปลตรงตัวเกินไป โปรดสังเกตคำลักษณนามและรูปประโยคที่ถูกต้อง';
      let syntacticCorrection = synthesizeNaturalReformulation(exact, 'zh') || exact;

      if (hasCopulaBeforeVerb) {
        misconceptionId = 'zh_copula_shi_before_verb';
        whyFailsId =
          'Dalam bahasa Mandarin, jangan letakkan "是 (shì)" langsung di depan kata kerja seperti 喜欢/想/去. Langsung gunakan Subjek + Kata Kerja.';
        whyFailsTh =
          'ในภาษาจีน ห้ามวาง "是 (shì)" หน้าคำกริยาอย่าง 喜欢/想/去 ให้ใช้ ประธาน + กริยา ได้เลย';
      } else if (hasWrongMeasureWordDrink) {
        misconceptionId = 'zh_measure_word_ge_for_drink';
        whyFailsId =
          'Untuk minuman dalam cangkir/gelas, gunakan kata penggolong "一杯 (yī bēi)", bukan "一个 (yī gè)".';
        whyFailsTh =
          'สำหรับเครื่องดื่มในแก้วหรือถ้วย ต้องใช้คำลักษณนาม "一杯 (yī bēi)" ไม่ใช่ "一个 (yī gè)"';
      } else if (hasTrailingLocationZh) {
        misconceptionId = 'zh_location_before_verb';
        whyFailsId =
          'Miskonsepsi Urutan Lokasi Mandarin (Subjek + 在 Tempat + Kata Kerja): Jangan letakkan keterangan tempat ("在家里 / zài jiālǐ" = di rumah) di belakang seperti bahasa Indonesia/Inggris. Letakkan lokasi SEBELUM kata kerja ("我在家里学习汉语。").';
        whyFailsTh =
          'ความเข้าใจผิดเรื่องลำดับสถานที่ในภาษาจีน (ประธาน + 在 สถานที่ + กริยา): ห้ามวางคำบอกสถานที่ ("在家里 / zài jiālǐ") ไว้ท้ายประโยค ต้องวางไว้หน้าคำกริยาเสมอ ("我在家里学习汉语。")';
      } else if (hasPastBuLeTrap) {
        misconceptionId = 'zh_past_negation_bu_vs_mei';
        whyFailsId =
          'Untuk menyatakan belum/tidak melakukan sesuatu di masa lampau, gunakan "没 (méi)" dan letakkan keterangan waktu sebelum kata kerja.';
        whyFailsTh =
          'การปฏิเสธเหตุการณ์ในอดีตต้องใช้ "没 (méi)" และวางคำบอกเวลาไว้หน้ากริยา';
      } else if (hasDoubleDegreeAdv) {
        misconceptionId = 'zh_double_degree_adverb';
        whyFailsId =
          'Jangan menumpuk dua kata keterangan tingkat seperti "很 (hěn)" dan "非常 (fēicháng)" bersamaan.';
        whyFailsTh =
          'ห้ามซ้อนคำวิเศษณ์บอกระดับ "很 (hěn)" กับ "非常 (fēicháng)" ในที่เดียวกัน';
      }

      const corrPinyin = toPhoneticPinyin(syntacticCorrection);
      return {
        ok: false,
        accuracyScore: 52,
        grammarScore: 46,
        fluencyScore: isTooShortZh ? Math.min(48, computeDynamicFluency(false)) : computeDynamicFluency(false),
        vocabUsageScore: 66,
        userExactTranscript: exact,
        misconceptionId,
        whyFailsId,
        whyFailsTh,
        missingTokens: [],
        syntacticCorrection,
        naturalReformulation: syntacticCorrection,
        pedagogicalFeedbackId: whyFailsId,
        pedagogicalFeedbackTh: whyFailsTh,
        aiReply: `停一下！这句话不够地道哦。跟我清楚地读一遍：“${syntacticCorrection}”`,
        aiReplyTranslationId: `Tunggu sebentar! Kalimat barusan belum alami. Coba ulangi dengan jelas bersamaku: "${corrPinyin}"`,
        aiReplyTranslationTh: `เดี๋ยวก่อนนะ! ประโยคเมื่อกี้ยังไม่เป็นธรรมชาติ ลองพูดตามชัดๆ อีกครั้งนะ: "${corrPinyin}"`,
        nextSuggestedReplies: [],
      };
    }

    return {
      ok: true,
      accuracyScore: 94,
      grammarScore: 95,
      fluencyScore: computeDynamicFluency(true),
      vocabUsageScore: 92,
      userExactTranscript: exact,
      misconceptionId: null,
      whyFailsId: null,
      whyFailsTh: null,
      missingTokens: [],
      syntacticCorrection: null,
      naturalReformulation: exact,
      pedagogicalFeedbackId: 'Susunan kata, kata penggolong, dan pilihan kosakata Mandarin sudah tepat dan alami.',
      pedagogicalFeedbackTh: 'การเรียงคำ คำลักษณนาม และการเลือกใช้คำศัพท์ภาษาจีนถูกต้องและเป็นธรรมชาติ',
      aiReply: '说得很地道！那我们继续聊，你平时还喜欢做什么呢？',
      aiReplyTranslationId: 'Pengucapanmu sangat alami! Yuk lanjut ngobrol, biasanya kamu suka melakukan kegiatan apa lagi?',
      aiReplyTranslationTh: 'พูดได้เป็นธรรมชาติมากเลย! มาคุยกันต่อนะ ปกติคุณชอบทำกิจกรรมอะไรอีกบ้าง?',
      nextSuggestedReplies: [],
    };
  }

  if (scenario.personaId === 'ssw_sensei' || scenarioId.startsWith('scen_ssw_')) {
    return {
      ok: exact.length > 0,
      accuracyScore: exact.length > 0 ? 90 : 0,
      grammarScore: exact.length > 0 ? 90 : 0,
      fluencyScore: computeDynamicFluency(exact.length > 0),
      vocabUsageScore: exact.length > 0 ? 90 : 0,
      userExactTranscript: exact,
      misconceptionId: null,
      whyFailsId: null,
      whyFailsTh: null,
      missingTokens: [],
      syntacticCorrection: null,
      naturalReformulation: exact,
      pedagogicalFeedbackId:
        'Pertanyaan atau jawaban SSW diterima. SSW SENSEI mencocokkan materi & halaman PDF OTAFF Ver 5.1 secara akurat.',
      pedagogicalFeedbackTh: 'บันทึกข้อมูลการเรียน SSW เรียบร้อยแล้ว',
      aiReply:
        'Baik, saya cek dulu referensi halaman PDF OTAFF Ver 5.1 dan progres SSW kamu agar akurat.',
      aiReplyTranslationId: 'SSW SENSEI siap membedah materi & pembahasan halaman PDF.',
      aiReplyTranslationTh: 'SSW SENSEI กำลังตรวจสอบเนื้อหาและหน้า PDF',
      nextSuggestedReplies: [],
    };
  }

  // Japanese (ja) evaluation, Strict Braincore Particle, Conjugation, & Register Diagnostics
  const hasVerbDictPlusDesu =
    /(飲む|食べる|行く|来る|する|見る|買う|読む|書く|話す|帰る|待つ|遊ぶ|休む|働く|勉強する|お願いする)\s*です/u.test(
      exact
    ) || /\b(nomu|taberu|iku|kuru|suru|miru|kau|yomu)\s+desu\b/i.test(lower);

  const hasPolitePastMasuDeshita =
    /(行きます|食べます|飲みます|見ます|言います|します|来ます|買います|読みます|書きます|話します|勉強します)でした/u.test(
      exact
    ) || /\b(ikimasu|tabemasu|nomimasu|shimasu|kimasu)\s+deshita\b/i.test(lower);

  const hasIAdjPastDeshita =
    /(美味しい|おいしい|いい|良い|忙しい|楽しい|面白い|難しい|易しい|高い|安い|暑い|寒い)でした/u.test(
      exact
    ) || /\b(oishii|ii|tanoshii|isogashii|muzukashii)\s+deshita\b/i.test(lower);

  const hasOverusedWatashiWa =
    (exact.match(/私は|わたしは|\bwatashi\s+wa\b/gi) || []).length >= 2;

  const hasWrongObjectParticle =
    /(コーヒー|紅茶|水|お茶|ラテ|ケーキ|パン|サンドイッチ|メニュー|注文)(に|が)(くだもの|一つ|二つ|お願い|ください|飲む|飲みます|食べる|食べます)/u.test(
      exact
    ) ||
    /(コーヒー|ケーキ|紅茶|ラテ)に[^。、]*?(飲む|飲みます|ください|お願いします)/u.test(exact) ||
    /\b(kohi|koohii|coffee|keki)\s+ni\s+(kudasai|onegaishimasu|nomu|nomimasu)\b/i.test(lower);

  const hasWrongTaraConjugation =
    /(するたら|くるたら|いくたら|飲むたら|食べるたら|読むたら|買うたら)/u.test(exact) ||
    /\b(surutara|kurutara|ikutara|nomutara|taberutara)\b/i.test(lower);

  const hasWrongLocationParticle =
    /(駅に|コンビニに|どこに).*?(います|ありますか|お弁当)/u.test(exact) ||
    /(図書館|カフェ|部屋|学校|うち|家)に(勉強|練習|仕事|読書)(する|します|した|しました)/u.test(
      exact
    );

  const isAffirmationJa =
    /^(はい|ええ|うん|いいえ|大丈夫|了解|そうですね|そう|そうです|ホットで|アイスで|水で|コーヒーで|お茶で|ラテで)[。！？!?]?$/u.test(
      exact
    );

  const lacksPoliteEnding =
    !isAffirmationJa &&
    !scenarioId.includes('free') &&
    exact.length > 4 &&
    !/(です|ます|ました|ません|ください|ませんか|でしょうか|ですか|お願いします|ありがとう|ありがとうございます|こんにちは|こんばんは|お疲れ様です|はい|ええ)[。！？!?]?$/u.test(
      exact
    ) &&
    !/\b(desu|masu|mashita|masen|kudasai|onegaishimasu|arigatou|arigato|hai)\b/i.test(lower);

  const isGibberishJa =
    !isAffirmationJa &&
    (/^(あいうえお|かきくけこ|さしすせそ|たちつてと|なにぬねの|あ+|い+|う+|え+|お+|テスト)(です|ます)?[。！？!?]?$/u.test(
      exact
    ) ||
    (!scenarioId.includes('free') &&
      !/(コーヒー|紅茶|お茶|水|ラテ|ケーキ|パン|メニュー|店内|持ち帰り|ホット|アイス|一つ|二つ|お願い|ください|いくら|おすすめ|カード|現金|テスト|試験|勉強|文法|漢字|言葉|宿題|先生|先輩|一緒|図書館|質問|どう|いい|大丈夫|はい|ありがとう|すみません|こんにちは|お疲れ様)/u.test(
        exact
      ) &&
      !/\b(kohi|koohii|keki|kudasai|onegaishimasu|tesuto|benkyou|benkyo|sensei|senpai|hai|arigato)\b/i.test(
        lower
      )));

  const isTooShortJa = exact.length < 3 && !isAffirmationJa;

  if (
    hasVerbDictPlusDesu ||
    hasPolitePastMasuDeshita ||
    hasIAdjPastDeshita ||
    hasOverusedWatashiWa ||
    hasWrongObjectParticle ||
    hasWrongTaraConjugation ||
    hasWrongLocationParticle ||
    lacksPoliteEnding ||
    isGibberishJa ||
    isTooShortJa
  ) {
    let misconceptionId = 'JA_REGISTER_MISSING_DESU_MASU';
    let whyFailsId =
      'Miskonsepsi Register Sopan (Teineigo): Dalam percakapan situasi umum atau dengan senpai/staf, akhiri kalimat dengan bentuk sopan 「〜です / 〜ます / 〜てください / 〜をお願いします」.';
    let whyFailsTh =
      'ความเข้าใจผิดเรื่องระดับความสุภาพ (Teineigo): ในสถานการณ์ทั่วไปควรลงท้ายประโยคด้วยรูปสุภาพ 「〜です / 〜ます / 〜てください」';
    let syntacticCorrection = synthesizeNaturalReformulation(exact, 'ja') || exact;
    const missingTokens: string[] = [];

    if (hasPolitePastMasuDeshita) {
      misconceptionId = hasWrongObjectParticle
        ? 'JA_PARTICLE_NI_AND_MASU_DESHITA'
        : 'polite_past_masu_deshita';
      whyFailsId = hasWrongObjectParticle
        ? 'Miskonsepsi Ganda (Partikel Objek & Lampau Sopan): (1) Objek makanan/minuman wajib memakai partikel 「を」 (bukan 「に」). (2) Kata kerja ～ます TIDAK BOLEH ditempel 「でした」; ubah langsung menjadi 「～ました」（○ コーヒーを飲みました）.'
        : 'Miskonsepsi Bentuk Lampau Sopan (×～ますでした): Kata kerja bentuk ～ます TIDAK BOLEH ditempel 「でした」 (seperti 「×食べますでした / ×行きますでした」). Ubah langsung akhiran ～ます menjadi 「～ました」（「○食べました / ○行きました」).';
      whyFailsTh = hasWrongObjectParticle
        ? 'ความเข้าใจผิดซ้อน 2 จุด (คำช่วยกรรมตรงและรูปอดีต): (1) กรรมตรงของอาหาร/เครื่องดื่มต้องใช้ 「を」 (ไม่ใช่ 「に」) และ (2) ห้ามเติม 「でした」 หลัง ～ます ต้องผันเป็น 「～ました」（○ コーヒーを飲みました）'
        : 'ความเข้าใจผิดเรื่องรูปอดีตสุภาพ (×～ますでした): ห้ามเติม 「でした」 หลังกริยารูป ～ます โดยตรง ต้องผันเป็น 「～ました」（「○食べました / ○行きました」）';
      syntacticCorrection = synthesizeNaturalReformulation(exact, 'ja', misconceptionId);
      if (hasWrongObjectParticle) {
        missingTokens.push('を (partikel objek)');
      }
      missingTokens.push('～ました (bukan ～ますでした)');
    } else if (hasIAdjPastDeshita) {
      misconceptionId = 'i_adj_past_deshita';
      whyFailsId =
        'Miskonsepsi Kata Sifat-い Lampau (×～いでした): Kata sifat berakhiran い (seperti 美味しい / いい) tidak boleh langsung diikuti 「でした」. Ubah akhiran い menjadi 「かったです」（「○美味しかったです / ○よかったです」).';
      whyFailsTh =
        'ความเข้าใจผิดเรื่องคำคุณศัพท์ -い รูปอดีต: ห้ามวาง 「でした」 หลังคำคุณศัพท์ -い โดยตรง ต้องเปลี่ยน い เป็น 「かったです」（「○美味しかったです」）';
      syntacticCorrection = synthesizeNaturalReformulation(exact, 'ja', misconceptionId);
      missingTokens.push('～かったです (bukan ～いでした)');
    } else if (hasVerbDictPlusDesu || hasWrongObjectParticle) {
      misconceptionId =
        hasVerbDictPlusDesu && hasWrongObjectParticle
          ? 'JA_PARTICLE_NI_AND_VERB_DICT_DESU'
          : hasVerbDictPlusDesu
            ? 'verb_plus_desu'
            : 'particle_o_missing';
      whyFailsId =
        'Miskonsepsi Partikel Objek & Konjugasi Masu-kei: (1) Objek makanan/minuman wajib ditandai partikel 「を」 (bukan 「に」). (2) Kata kerja bentuk kamus seperti 「飲む」 TIDAK BOLEH langsung ditambah 「です」; ubah ke bentuk 「〜ます」.';
      whyFailsTh =
        'ความเข้าใจผิดเรื่องคำช่วยกรรมตรงและรูปกริยา: (1) กรรมตรงต้องใช้คำช่วย 「を」 (ไม่ใช่ 「に」) และ (2) ห้ามวาง 「です」 หลังกริยารูปพจนานุกรมโดยตรง ต้องผันเป็นรูป 「〜ます」';
      missingTokens.push('を (partikel objek)', '〜ます');
    } else if (hasWrongTaraConjugation) {
      misconceptionId = 'tara_conditional_conjugation';
      whyFailsId =
        'Miskonsepsi Konjugasi Pengandaian/Saran (〜たら): Pola 「〜たら」 wajib dibentuk dari Ta-form (bentuk lampau biasa), bukan bentuk kamus + たら (mis. 「する → したら」).';
      whyFailsTh =
        'ความเข้าใจผิดเรื่องการผันรูป 〜たら: ต้องผันกริยาเป็นรูปอดีต (Ta-form) ก่อนเติม ら (เช่น 「する → したら」)';
      missingTokens.push('Ta-form + ら');
    } else if (hasWrongLocationParticle) {
      misconceptionId = 'particle_confusion_ni_de';
      whyFailsId =
        'Miskonsepsi Partikel Lokasi Aktivitas: Untuk tempat berlangsungnya aksi aktif (seperti belajar atau bekerja), gunakan partikel 「で」, bukan 「に」.';
      whyFailsTh =
        'ความเข้าใจผิดเรื่องคำช่วยสถานที่ทำกิจกรรม: สถานที่ที่ทำกิจกรรมต้องใช้คำช่วย 「で」 ไม่ใช่ 「に」';
      missingTokens.push('で (partikel lokasi aksi)');
    } else if (hasOverusedWatashiWa) {
      misconceptionId = 'overuse_watashi_wa';
      whyFailsId =
        'Kebiasaan Kaku Buku Teks (Mengulang 私は): Dalam percakapan Jepang alami, jangan mengulang 「私は (watashi wa)」 di setiap kalimat bila subjek pembicara sudah jelas.';
      whyFailsTh =
        'การพูด 私は (watashi wa) ซ้ำทุกประโยคทำให้ฟังดูแข็งทื่อเหมือนตำราเรียน ในภาษาญี่ปุ่นธรรมชาติสามารถละประธานเมื่อรู้กันอยู่แล้วได้';
    } else if (isGibberishJa || isTooShortJa) {
      misconceptionId = 'JA_OFF_TOPIC_OR_INCOMPLETE';
      whyFailsId =
        'Kalimat belum memuat kosakata atau predikat yang utuh sesuai konteks percakapan saat ini.';
      whyFailsTh =
        'ประโยคยังไม่มีคำศัพท์หรือความหมายที่ตรงกับบริบทของการสนทนา';
      missingTokens.push('〜をお願いします / 〜です');
    } else if (lacksPoliteEnding) {
      missingTokens.push('〜です / 〜ます / 〜をお願いします');
    }

    // STRICT ANTI-CANNED REFORMULATION (JAPANESE): Only use surgical fix of learner's own words!
    const naturalReformJa =
      misconceptionId === 'overuse_watashi_wa'
        ? exact.replace(/(?:私は|わたしは)\s*/g, '').trim()
        : synthesizeNaturalReformulation(exact, 'ja', misconceptionId);
    const hasJaSurgicalFix = Boolean(
      naturalReformJa &&
        naturalReformJa.trim() !== exact.trim() &&
        isValidSurgicalCorrection(exact, naturalReformJa, 'ja')
    );
    syntacticCorrection = hasJaSurgicalFix ? naturalReformJa : null;

    const aiReply = syntacticCorrection
      ? `ちょっと待って、今の文法を直そう！より自然には「${syntacticCorrection}」と言うよ。もう一回言ってみて！`
      : `ちょっと待って！文の最後まで「〜です / 〜ます」をつけてはっきり言ってみてね！`;

    return {
      ok: false,
      accuracyScore: 46,
      grammarScore: 40,
      fluencyScore: isTooShortJa ? Math.min(46, computeDynamicFluency(false)) : computeDynamicFluency(false),
      vocabUsageScore: isGibberishJa ? 30 : 62,
      userExactTranscript: exact,
      misconceptionId,
      whyFailsId,
      whyFailsTh,
      missingTokens,
      syntacticCorrection,
      naturalReformulation: syntacticCorrection || exact,
      pedagogicalFeedbackId: whyFailsId,
      pedagogicalFeedbackTh: whyFailsTh,
      aiReply,
      aiReplyTranslationId: syntacticCorrection
        ? `Tunggu sebentar, kita luruskan grammar-mu! Bentuk yang lebih alami adalah "${syntacticCorrection}". Ayo coba ucapkan lagi!`
        : 'Tunggu sebentar! Coba ucapkan kalimat lengkap dengan akhiran sopan desu/masu ya!',
      aiReplyTranslationTh:
        'เดี๋ยวก่อน ไวยากรณ์เมื่อกี้ยังคลาดเคลื่อน ลองพูดทวนประโยคที่ถูกต้องอีกครั้งนะ!',
      nextSuggestedReplies: [],
    };
  }

  const dynamicJaTurn = generateDynamicContextualAiReply({
    userText: exact,
    lastAiQuestionText: lastAiTurn?.text || scenario.openingLine,
    scenarioId,
    targetLang: 'ja',
    history,
  });

  return {
    ok: true,
    accuracyScore: 95,
    grammarScore: 96,
    fluencyScore: computeDynamicFluency(true),
    vocabUsageScore: 94,
    userExactTranscript: exact,
    misconceptionId: null,
    whyFailsId: null,
    whyFailsTh: null,
    missingTokens: [],
    syntacticCorrection: null,
    naturalReformulation: exact,
    pedagogicalFeedbackId:
      'Penggunaan partikel bahasa Jepang dan ragam sopan (Desu/Masu/Onegaishimasu) sudah tepat sesuai konteks.',
    pedagogicalFeedbackTh:
      'การใช้คำช่วยภาษาญี่ปุ่นและรูปประโยคสุภาพ (Desu/Masu/Onegaishimasu) ถูกต้องตามบริบท',
    aiReply: dynamicJaTurn.aiReply,
    aiReplyTranslationId: dynamicJaTurn.aiReplyTranslationId,
    aiReplyTranslationTh: dynamicJaTurn.aiReplyTranslationTh,
    nextSuggestedReplies: [],
  };
}

let _turnApiAvailable: boolean | null = null;
let _ttsCooldownUntil = 0;
let _ttsConsecutiveFailures = 0;
const TTS_MEMORY_CACHE_MAX_DESKTOP = 24;
const TTS_MEMORY_CACHE_MAX_MOBILE = 8;
function getTtsMemoryCacheMax(): number {
  if (typeof window === 'undefined') return TTS_MEMORY_CACHE_MAX_DESKTOP;
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent || '' : '';
  if (/iPhone|iPad|iPod|Android|Mobile/i.test(ua) || (window.innerWidth > 0 && window.innerWidth < 768)) {
    return TTS_MEMORY_CACHE_MAX_MOBILE;
  }
  return TTS_MEMORY_CACHE_MAX_DESKTOP;
}
const _ttsMemoryCache = new Map<
  string,
  { audioBase64: string; audioMimeType: string; engine: string }
>();
function ttsCacheSet(
  key: string,
  val: { audioBase64: string; audioMimeType: string; engine: string }
): void {
  if (_ttsMemoryCache.has(key)) _ttsMemoryCache.delete(key);
  _ttsMemoryCache.set(key, val);
  const limit = getTtsMemoryCacheMax();
  while (_ttsMemoryCache.size > limit) {
    const oldest = _ttsMemoryCache.keys().next().value;
    if (oldest !== undefined) _ttsMemoryCache.delete(oldest);
    else break;
  }
}
export function pruneTtsMemoryCache(maxKeep = 2): void {
  const cap = Math.max(0, maxKeep);
  while (_ttsMemoryCache.size > cap) {
    const oldest = _ttsMemoryCache.keys().next().value;
    if (oldest !== undefined) _ttsMemoryCache.delete(oldest);
    else break;
  }
}
const _ttsInFlight = new Map<
  string,
  Promise<{ audioBase64: string; audioMimeType: string; engine: string } | null>
>();

// ---------------------------------------------------------------------------------------
// REAL AI CONVERSATION PARTNER (m025 hotfix): Cloudflare Worker `fiezel-api` task
// `conversation_turn`, the SAME production path used by Ngobrol AI in the main PWA.
// Before this, Voice Studio only answered from deterministic templates unless the learner
// pasted a personal Gemini key, so in production the "AI" never actually replied.
// Braincore grading stays 100% local (evaluateUtteranceClientSide); the Worker only writes
// the partner's conversational reply (its prompt forbids praising/grading the learner).
// ---------------------------------------------------------------------------------------
const AI_TASK_REQUEST_SCHEMA = 'fiezel-ai-task-v2';
const AI_TASK_RESPONSE_SCHEMA = 'fiezel-ai-response-v2';
const AI_PARTNER_TIMEOUT_MS = 9000;
// m025-637: `null` = unknown, so the FIRST attempt asks for the short phone-call style
// (`mode:'call'`, <= 15 words → fewer output tokens → faster reply + shorter TTS). Older
// Worker deployments answer 400 invalid_input in ~70 ms and we degrade once, remembered.
let _aiCallModeSupported: boolean | null = null;
let _aiScenarioRoleSupported: boolean | null = null;
let _aiPartnerCooldownUntil = 0;
let _identityPromise: Promise<boolean> | null = null;
let _identityReady = false;

function getSameOriginParent(): Window | null {
  try {
    if (typeof window !== 'undefined' && window.parent && window.parent !== window) {
      // Touching location.origin throws SecurityError if cross-origin
      void window.parent.location.origin;
      return window.parent as Window;
    }
  } catch {
    // Cross-origin parent, ignore
  }
  return null;
}

function isLocalDevHost(): boolean {
  return (
    typeof window !== 'undefined' &&
    /^(localhost|127\.0\.0\.1|0\.0\.0\.0)$/i.test(window.location?.hostname || '')
  );
}

function resolveCfApiBase(): string {
  if (typeof window === 'undefined') return '';
  const cfg = window.FIEZEL_CF_CONFIG || getSameOriginParent()?.FIEZEL_CF_CONFIG;
  if (!cfg || cfg.enabled === false) return '';
  return String(cfg.base || '').trim().replace(/\/$/, '');
}

/** Idempotent anonymous identity cookie (`fz_id`), required by the Worker quota gate. */
export function ensureLearnerIdentity(): Promise<boolean> {
  if (_identityReady) return Promise.resolve(true);
  if (isLocalDevHost()) return Promise.resolve(false);
  const base = resolveCfApiBase();
  if (!base) return Promise.resolve(false);
  if (!_identityPromise) {
    _identityPromise = ensureSharedAnonSession(base)
      .then((ok) => {
        if (ok) _identityReady = true;
        if (!ok) _identityPromise = null;
        return ok;
      })
      .catch(() => {
        _identityPromise = null;
        return false;
      });
  }
  return _identityPromise;
}

/** Maps a Voice Studio scenario onto the Worker's closed role enum (CONVERSATION_ROLES). */
export function mapScenarioToWorkerRole(scenarioId: string): string {
  const id = String(scenarioId || '').toLowerCase();
  if (/cafe|kissaten|coffee/.test(id)) return 'cafe';
  if (/ramen/.test(id)) return 'ramen';
  if (/konbini/.test(id)) return 'konbini';
  if (/hotel/.test(id)) return 'hotel';
  if (/direction|station/.test(id)) return 'direction';
  if (/ielts|interview|exam/.test(id)) return 'interview';
  if (/hometown|intro/.test(id)) return 'intro';
  return 'free';
}

/** 'CEFR A2' -> 'A2', 'JLPT N5' -> 'A1' (Worker LEVELS enum). */
export function mapScenarioLevel(level: string | undefined): string {
  const lv = String(level || '');
  const cefr = /\b([ABC][12])\b/.exec(lv);
  if (cefr) return cefr[1];
  if (/N5/.test(lv)) return 'A1';
  if (/N4/.test(lv)) return 'A2';
  if (/N3/.test(lv)) return 'B1';
  if (/N2/.test(lv)) return 'B2';
  if (/N1/.test(lv)) return 'C1';
  return 'A1';
}

export function replyLooksLikeTargetLanguage(
  text: string,
  targetLang: TargetLang,
  allowBilingualSsw = false
): boolean {
  const tx = String(text || '');
  if (!tx.trim() || /[\u0E00-\u0E7F]/.test(tx)) return false;
  if (allowBilingualSsw) return /[A-Za-z\u3040-\u30ff\u4e00-\u9faf]/.test(tx);
  if (targetLang === 'ja') return /[\u3040-\u30ff\u4e00-\u9faf]/.test(tx);
  if (targetLang === 'zh') return /[\u4e00-\u9fff]/.test(tx) && !/[\u3040-\u30ff]/.test(tx);
  return /[A-Za-z]/.test(tx) && !/[\u3040-\u30ff\u4e00-\u9faf]/.test(tx);
}

/**
 * Asks the production AI partner for the next conversational line.
 * Returns null (caller keeps the deterministic Braincore reply) on any failure.
 */
export async function requestAiPartnerReply(params: {
  text: string;
  scenario: CallScenario;
  targetLang: TargetLang;
  locale: LearnerLocale;
  history: Array<{ speaker: 'ai' | 'user'; text: string }>;
}): Promise<{ reply: string; translation: string } | null> {
  const base = resolveCfApiBase();
  if (!base || Date.now() < _aiPartnerCooldownUntil) return null;
  const message = params.text.trim().slice(0, 400);
  if (!message) return null;

  if (!_identityReady) {
    await Promise.race([
      ensureLearnerIdentity(),
      new Promise<boolean>((r) => setTimeout(() => r(false), 350)),
    ]);
  }

  const history = params.history
    .filter((h) => h && h.text && h.text.trim())
    .map((h) => `${h.speaker === 'ai' ? 'a' : 'u'}: ${h.text.trim()}`.slice(0, 320))
    .slice(-8);

  const buildInput = (withMode: boolean, withRole: boolean) => {
    const input: Record<string, unknown> = {
      message,
      course: params.targetLang === 'ja' ? 'ja' : params.targetLang === 'zh' ? 'zh' : 'en',
      level: mapScenarioLevel((params.scenario as { level?: string }).level),
    };
    if (withRole) input.scenarioId = mapScenarioToWorkerRole(params.scenario.id);
    if (withMode) input.mode = 'call';
    if (history.length) input.history = history;
    return input;
  };

  // Older Worker deployments reject unknown fields with 400 invalid_input; degrade the
  // optional fields one at a time and remember what the live Worker accepts.
  const attempts: Array<[boolean, boolean]> = [];
  const modeOk = _aiCallModeSupported !== false;
  const roleOk = _aiScenarioRoleSupported !== false;
  attempts.push([modeOk, roleOk]);
  if (modeOk) attempts.push([modeOk, roleOk]); // retry once with fast voiceCall model
  if (roleOk) attempts.push([false, false]);

  const deadline = Date.now() + AI_PARTNER_TIMEOUT_MS;
  for (const [withMode, withRole] of attempts) {
    const remaining = deadline - Date.now();
    if (remaining < 800) break;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), remaining);
    try {
      const res = await fetch(`${base}/api/ai/task`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          schema: AI_TASK_REQUEST_SCHEMA,
          task: 'conversation_turn',
          input: buildInput(withMode, withRole),
          locale: params.locale || 'id',
        }),
        credentials: 'include',
        mode: 'cors',
        cache: 'no-store',
        signal: controller.signal,
      });
      clearTimeout(timer);
      const data = await res.json().catch(() => ({}) as Record<string, unknown>);
      if (res.status === 400 && data && data.error === 'invalid_input') {
        if (withMode) _aiCallModeSupported = false;
        else if (withRole) _aiScenarioRoleSupported = false;
        continue;
      }
      if (res.status === 401) {
        _identityPromise = null;
        _identityReady = false;
        return null;
      }
      if (res.status === 429) {
        const retry = Number(data?.retryAfter) || 60;
        _aiPartnerCooldownUntil = Date.now() + retry * 1000;
        return null;
      }
      if (!res.ok || data?.schema !== AI_TASK_RESPONSE_SCHEMA) {
        return null;
      }
      if (withMode) _aiCallModeSupported = true;
      if (withRole) _aiScenarioRoleSupported = true;
      if (data?.degraded === true) {
        continue;
      }
      const turn = (data?.turn && typeof data.turn === 'object' ? data.turn : {}) as {
        reply?: string;
        translation?: string;
      };
      let rawReply = String(turn.reply || data?.text || '')
        .replace(/^(AI|Partner|Assistant)\s*:\s*/i, '')
        .replace(/^["「]|["」]$/g, '')
        .trim();
      if (params.targetLang === 'ja') {
        let stripped = rawReply.replace(/^(?:えっと|ええと|えーと|あの[ね]?|う[ー~]*ん|ああ|うん)[、,!\s・…〜~]*/, '').trim();
        if (params.scenario.id.includes('free') || params.scenario.id.includes('intro') || params.scenario.id.includes('phone_friend')) {
          stripped = stripped.replace(/^(?:はい、?かしこまりました[。！!]*\s*)/, '').trim();
        }
        if (stripped && stripped.length >= 2) rawReply = stripped;
      } else {
        const stripped = rawReply.replace(/^(?:OK|Okay|Oh|Alright|Sure)[,!\s]+(?=[A-Za-z0-9])/i, '').trim();
        if (stripped && stripped.length >= 2) rawReply = stripped;
      }
      if (!replyLooksLikeTargetLanguage(rawReply, params.targetLang)) continue;
      // Relevance guard: a partner that parrots the learner or repeats its own previous line
      // verbatim is not answering the learner.
      const norm = (v: string) => String(v || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
      const lastAiLine = [...params.history].reverse().find((h) => h.speaker === 'ai')?.text || '';
      if (norm(rawReply) === norm(message) || (lastAiLine && norm(rawReply) === norm(lastAiLine))) {
        continue;
      }
      const rawTranslation = String(turn.translation || '')
        .replace(/^.*?(Terjemahan|Translation|คำแปล)\s*:\s*/i, '')
        .replace(/^["「]|["」]$/g, '')
        .trim();
      return { reply: rawReply, translation: rawTranslation };
    } catch {
      clearTimeout(timer);
      return null;
    }
  }
  return null;
}

/**
 * Queries pre-trained neural classifier (/api/ai/task conversation_correct for en/ja)
 * on free-form learner utterances so arbitrary syntax/grammar mistakes map onto canonical
 * misconception-taxonomy-v1 codes inside Braincore Misconception Ledger.
 */
export async function requestNeuralUtteranceDiagnosis(params: {
  text: string;
  scenario: CallScenario;
  targetLang: TargetLang;
  locale: LearnerLocale;
  history: Array<{ speaker: 'ai' | 'user'; text: string }>;
}): Promise<{
  ok: boolean;
  misconceptionCode: string | null;
  canonicalCode: string | null;
  whyFailsId: string;
  correction: string;
  source: string;
} | null> {
  const message = String(params.text || '').trim().slice(0, 400);
  if (!message || message.length < 6) return null;
  // Closed schema in Worker ai-tasks allows course 'en' | 'ja'
  if (params.targetLang !== 'en' && params.targetLang !== 'ja') return null;
  const base = resolveCfApiBase();
  if (!base || Date.now() < _aiPartnerCooldownUntil) return null;

  if (!_identityReady) {
    await Promise.race([
      ensureLearnerIdentity(),
      new Promise<boolean>((r) => setTimeout(() => r(false), 350)),
    ]);
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5500);
  try {
    const history = (params.history || [])
      .filter((h) => h && h.text && h.text.trim())
      .map((h) => `${h.speaker === 'ai' ? 'a' : 'u'}: ${h.text.trim()}`.slice(0, 320))
      .slice(-6);
    const res = await fetch(`${base}/api/ai/task`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        schema: AI_TASK_REQUEST_SCHEMA,
        task: 'conversation_correct',
        input: {
          message,
          course: params.targetLang,
          level: mapScenarioLevel((params.scenario as { level?: string }).level),
          scenarioId: mapScenarioToWorkerRole(params.scenario.id),
          mode: 'call',
          ...(history.length ? { history } : {}),
        },
        locale: params.locale || 'id',
      }),
      credentials: 'include',
      mode: 'cors',
      cache: 'no-store',
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!res.ok) return null;
    const data = await res.json();
    const turn = data?.turn || data?.result?.turn || null;
    if (!turn || data?.degraded) return null;
    const hasFix = Boolean(turn.correction && turn.correction.corrected);
    if (hasFix) {
      const code = String(turn.correction.canonicalCode || turn.canonicalCode || 'lexical.form_confusion');
      return {
        ok: false,
        misconceptionCode: code,
        canonicalCode: code,
        whyFailsId: String(turn.correction.note || ''),
        correction: String(turn.correction.corrected || ''),
        source: 'workers_ai_neural_corrector',
      };
    }
    if (turn.correctionChecked === true && turn.mistakeSignal === false) {
      return {
        ok: true,
        misconceptionCode: null,
        canonicalCode: null,
        whyFailsId: '',
        correction: '',
        source: 'workers_ai_neural_corrector',
      };
    }
    return null;
  } catch {
    clearTimeout(timer);
    return null;
  }
}

/**
 * Wakes the neural TTS backend (Render free tier cold-starts in ~7s) and issues the learner
 * identity cookie as soon as Voice Studio opens, so the first spoken line is not silent.
 */
export function warmUpVoiceServices(): void {
  if (typeof window === 'undefined') return;
  const ping = () => {
    try {
      const cfg = window.FIEZEL_TTS_CONFIG || getSameOriginParent()?.FIEZEL_TTS_CONFIG;
      const personas = isLocalDevHost() ? '/api/tts/personas' : cfg?.personasEndpoint;
      if (personas) {
        void fetch(personas, { method: 'GET', mode: 'cors', cache: 'no-store' })
          .then((r) => {
            if (r.ok) {
              _ttsWarm = true;
            }
          })
          .catch(() => {});
      }
    } catch {
      // Ignore
    }
  };
  ping();
  void prewarmGeminiLiveSessionToken();
  // Retry once shortly after mount in case defer `core-config.js` finished just after module init.
  window.setTimeout(() => {
    if (!_ttsWarm) ping();
    void ensureLearnerIdentity();
  }, 250);
  // Keep the neural voice server awake while Voice Studio is open (free tier sleeps when idle).
  if (!_ttsKeepAliveTimer) {
    _ttsKeepAliveTimer = window.setInterval(() => {
      if (typeof document === 'undefined' || document.visibilityState === 'visible') ping();
    }, 4 * 60 * 1000);
  }
  void ensureLearnerIdentity();
}

let _ttsWarm = false;
let _ttsKeepAliveTimer: number | null = null;

/** Neural TTS endpoint: explicit Voice Studio override -> host/parent FIEZEL_TTS_CONFIG -> same-origin. */
export function resolveTtsEndpoint(): string {
  if (typeof window !== 'undefined') {
    const parentWin = getSameOriginParent();
    const override =
      window.FIEZEL_VOICE_STUDIO_CONFIG?.ttsApiUrl ||
      parentWin?.FIEZEL_VOICE_STUDIO_CONFIG?.ttsApiUrl;
    if (override) return override;
    if (isLocalDevHost()) return '/api/tts/line';
    const host = window.FIEZEL_TTS_CONFIG || parentWin?.FIEZEL_TTS_CONFIG;
    if (host && host.enabled !== false && host.endpoint) return host.endpoint;
  }
  return '/api/tts/line';
}

/**
 * Shared input for one learner turn.
 */
export interface TurnEvaluationParams {
  text: string;
  scenario: CallScenario;
  persona: VoicePersona;
  targetLang: TargetLang;
  locale: LearnerLocale;
  measureMode: boolean;
  history: Array<{ speaker: 'ai' | 'user'; text: string }>;
  learnerDossier?: string;
  callMode?: 'tutor_coach' | 'casual_chat';
  speakingDurationSec?: number;
  inputMode?: 'voice' | 'typed' | 'quick_chip';
  fluencyTelemetry?: Partial<TurnAcousticTelemetry> | null;
  expectedTargetText?: string;
  activePopupMode?: string;
  boardContext?: {
    topicTitle?: string;
    patternFormula?: string;
    summary?: string;
    areaExcerpt?: string;
    previousQuestions?: string[];
  };
}

/**
 * Step 1 (instant, 100% local): Braincore grading of the learner's exact words.
 * Runs in a few ms so the learner's own bubble + feedback appear immediately, while the
 * real AI partner reply is still being generated.
 */
export function evaluateTurnLocal(params: TurnEvaluationParams): FlexibleTurnEvaluationResult {
  return evaluateUtteranceClientSide({
    text: params.text,
    scenario: params.scenario,
    targetLang: params.targetLang,
    history: params.history,
    speakingDurationSec: params.speakingDurationSec,
    inputMode: params.inputMode,
    fluencyTelemetry: params.fluencyTelemetry,
    expectedTargetText: params.expectedTargetText,
    activePopupMode: params.activePopupMode,
  });
}

function normalizeServerUiAction(raw: any): VoiceUiAction | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const actionType = String(raw.actionType || 'none').trim();
  if (
    actionType !== 'open_learning_popup' &&
    actionType !== 'navigate_app' &&
    actionType !== 'switch_call_mode'
  ) {
    return undefined;
  }
  const focusRaw = String(raw.focusType || 'grammar').trim();
  const focusType = (
    [
      'grammar',
      'vocab',
      'kanji',
      'kanji_hanzi',
      'pronunciation',
      'kana',
      'sentence_drill',
      'pte_read_aloud',
      'pte_describe_image',
      'pte_scorecard',
      'ssw_tactical_board',
    ] as const
  ).includes(focusRaw as any)
    ? (focusRaw as VoiceUiAction['focusType'])
    : 'grammar';
  return {
    actionType: actionType as VoiceUiAction['actionType'],
    callMode:
      raw.callMode === 'casual_chat'
        ? 'casual_chat'
        : raw.callMode === 'tutor_coach'
          ? 'tutor_coach'
          : undefined,
    destination: typeof raw.destination === 'string' ? raw.destination.trim() : undefined,
    bankTopicId: typeof raw.bankTopicId === 'string' ? raw.bankTopicId.trim() : undefined,
    sourceLayer:
      raw.sourceLayer === 'bank' ||
      raw.sourceLayer === 'ai_dynamic' ||
      raw.sourceLayer === 'live_ws_native'
        ? raw.sourceLayer
        : undefined,
    topicTitle: typeof raw.topicTitle === 'string' ? raw.topicTitle.trim() : undefined,
    focusType,
    coachSpokenScript:
      typeof raw.coachSpokenScript === 'string' ? raw.coachSpokenScript.trim() : undefined,
    explanationText:
      typeof raw.explanationText === 'string' ? raw.explanationText.trim() : undefined,
    patternFormula: typeof raw.patternFormula === 'string' ? raw.patternFormula.trim() : undefined,
    drillInstruction:
      typeof raw.drillInstruction === 'string' ? raw.drillInstruction.trim() : undefined,
    sampleTarget: typeof raw.sampleTarget === 'string' ? raw.sampleTarget.trim() : undefined,
    leadText: typeof raw.leadText === 'string' ? raw.leadText.trim() : undefined,
    triggerWord: typeof raw.triggerWord === 'string' ? raw.triggerWord.trim() : undefined,
    triggerTag: typeof raw.triggerTag === 'string' ? raw.triggerTag.trim() : undefined,
    wrongWord: typeof raw.wrongWord === 'string' ? raw.wrongWord.trim() : undefined,
    wrongTag: typeof raw.wrongTag === 'string' ? raw.wrongTag.trim() : undefined,
    rightWord: typeof raw.rightWord === 'string' ? raw.rightWord.trim() : undefined,
    rightTag: typeof raw.rightTag === 'string' ? raw.rightTag.trim() : undefined,
    tailText: typeof raw.tailText === 'string' ? raw.tailText.trim() : undefined,
    secondLeadText: typeof raw.secondLeadText === 'string' ? raw.secondLeadText.trim() : undefined,
    secondTriggerWord:
      typeof raw.secondTriggerWord === 'string' ? raw.secondTriggerWord.trim() : undefined,
    secondWrongWord: typeof raw.secondWrongWord === 'string' ? raw.secondWrongWord.trim() : undefined,
    secondRightWord: typeof raw.secondRightWord === 'string' ? raw.secondRightWord.trim() : undefined,
    secondTailText: typeof raw.secondTailText === 'string' ? raw.secondTailText.trim() : undefined,
    secondCoachScript:
      typeof raw.secondCoachScript === 'string' ? raw.secondCoachScript.trim() : undefined,
    trapWrongSentence:
      typeof raw.trapWrongSentence === 'string' ? raw.trapWrongSentence.trim() : undefined,
    trapWrongToken: typeof raw.trapWrongToken === 'string' ? raw.trapWrongToken.trim() : undefined,
    trapWrongReason:
      typeof raw.trapWrongReason === 'string' ? raw.trapWrongReason.trim() : undefined,
    drillMeaningPrompt:
      typeof raw.drillMeaningPrompt === 'string' ? raw.drillMeaningPrompt.trim() : undefined,
    drillTargetSentence:
      typeof raw.drillTargetSentence === 'string' ? raw.drillTargetSentence.trim() : undefined,
    drillTrapSentence:
      typeof raw.drillTrapSentence === 'string' ? raw.drillTrapSentence.trim() : undefined,
    drillBlocks: Array.isArray(raw.drillBlocks)
      ? raw.drillBlocks.map((b: any) => String(b || '').trim()).filter(Boolean)
      : undefined,
    drillDistractors: Array.isArray(raw.drillDistractors)
      ? raw.drillDistractors.map((b: any) => String(b || '').trim()).filter(Boolean)
      : undefined,
    phaseLabels: Array.isArray(raw.phaseLabels)
      ? raw.phaseLabels.map((l: any) => String(l || '').trim()).filter(Boolean).slice(0, 5)
      : undefined,
    whiteboardSteps: Array.isArray(raw.whiteboardSteps)
      ? raw.whiteboardSteps
          .filter((st: any) => st && typeof st === 'object' && typeof st.kind === 'string')
          .slice(0, 10)
      : undefined,
  };
}

export async function resolveAiReply(
  params: TurnEvaluationParams,
  localResult: FlexibleTurnEvaluationResult,
  options?: {
    onTextReady?: (
      aiReply: string,
      translationId: string,
      translationTh: string,
      nextSuggestedReplies?: BeginnerReplyCard[],
      uiAction?: VoiceUiAction,
      serverDiagnosis?: FlexibleTurnEvaluationResult['serverDiagnosis'],
      userTranslation?: string
    ) => void;
  }
): Promise<FlexibleTurnEvaluationResult> {
  const isSswSensei =
    params.persona.id === 'ssw_sensei' ||
    params.scenario.personaId === 'ssw_sensei' ||
    params.scenario.id.startsWith('scen_ssw_');
  const isCambridge =
    !isSswSensei &&
    (params.persona.id === 'cambridge_examiner' ||
      params.scenario.personaId === 'cambridge_examiner' ||
      params.scenario.id.startsWith('scen_ielts') ||
      params.persona.id === 'dr_julian' ||
      params.scenario.personaId === 'dr_julian' ||
      params.scenario.id.startsWith('scen_pte'));
  const cefrLevel =
    typeof localStorage !== 'undefined' ? localStorage.getItem('fz_user_cefr_level') || 'B1' : 'B1';
  const clampCambridgeCards = (cards: BeginnerReplyCard[]) =>
    isCambridge && cards.length > 0
      ? cards.slice(0, 1).map((c) => ({
          ...c,
          tier: 'cambridge_model' as any,
          badgeId: c.badgeId || `Jawaban Terbaik (Level ${cefrLevel})`,
          badgeTh: c.badgeTh || `คำตอบแนะนำ (Level ${cefrLevel})`,
          tierLabelId: c.tierLabelId || `Level ${cefrLevel} Model Answer`,
          tierLabelTh: c.tierLabelTh || `Level ${cefrLevel} Model Answer`,
        }))
      : cards;
  const effectiveDossier = isSswSensei
    ? [params.learnerDossier || '', buildSswTurnDossierForHttp(params.text), buildSswCompactGroundedDossier()].filter(Boolean).join('\n\n')
    : params.learnerDossier || undefined;

  // 0) Unified Gemini Partner + Real-Time Copilot Turn (/api/voice/partner-turn)
  //    Generates BOTH Partner AI's spoken reply, 3 bespoke Real-Time Copilot replies, AND optional uiAction in ONE call!
  // 0) Unified Gemini Partner + Real-Time Copilot Turn (/api/voice/partner-turn or SSE /api/voice/whiteboard-stream for explanations)
  //    Streams Step 0 opener early so Chunk-0 TTS pre-warms IN PARALLEL while remaining board steps compile!
  const effectiveCallMode =
    params.callMode || (isCambridge || isSswSensei ? 'tutor_coach' : 'casual_chat');
  const lastAiInHistory = [...(params.history || [])].reverse().find((h) => h.speaker === 'ai');
  const lastUserBeforeCurrent = [...(params.history || [])]
    .reverse()
    .find((h) => h.speaker === 'user');
  const aiOfferedBoard = didAiOfferFurtherExplanation(lastAiInHistory?.text);
  const wbGate = evaluateWhiteboardTriggerGate({
    userText: params.text || '',
    callMode: effectiveCallMode,
    hasPendingOffer: aiOfferedBoard,
    pendingOfferTopic: lastUserBeforeCurrent?.text || lastAiInHistory?.text,
    lastAiText: lastAiInHistory?.text,
    forcePopup: /\[WHITEBOARD_REQUEST\]/i.test(params.text || ''),
    hasBoardFollowUpContext: Boolean(params.boardContext),
  });
  const looksLikeExplainQuery = Boolean(params.boardContext) || wbGate.allowOpen;
  const effectiveRequestText =
    wbGate.allowOpen && wbGate.reason === 'user_affirmative_consent' && wbGate.resolvedTopicTitle
      ? `[WHITEBOARD_REQUEST] ${wbGate.resolvedTopicTitle}`
      : params.text;
  if (looksLikeExplainQuery || Date.now() >= _partnerServerCooldownUntil) {
  for (const base of resolveVoiceApiCandidateBases()) {
    await ensureVoiceWorkerSession(base);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), looksLikeExplainQuery ? 30000 : 7500);
    try {
      const endpointPath = looksLikeExplainQuery ? '/api/voice/whiteboard-stream' : '/api/voice/partner-turn';
      let res = await fetch(`${base}${endpointPath}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: effectiveRequestText,
          personaId: params.persona.id,
          personaName: params.persona.name,
          scenarioId: params.scenario.id,
          scenarioTitle: params.scenario.titleId,
          targetLang: params.targetLang,
          locale: params.locale,
          callMode: effectiveCallMode,
          isCambridge,
          cefrLevel,
          activePopupTargetText: params.expectedTargetText || '',
          activePopupMode: params.activePopupMode || '',
          history: params.history.slice(-6),
          learnerDossier: effectiveDossier,
          boardContext: params.boardContext || undefined,
        }),
        credentials: 'include',
        mode: 'cors',
        signal: controller.signal,
      });
      if (looksLikeExplainQuery && (res.status === 404 || res.status === 405)) {
        res = await fetch(`${base}/api/voice/partner-turn`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text: effectiveRequestText,
            personaId: params.persona.id,
            personaName: params.persona.name,
            scenarioId: params.scenario.id,
            scenarioTitle: params.scenario.titleId,
            targetLang: params.targetLang,
            locale: params.locale,
            callMode: effectiveCallMode,
            history: params.history.slice(-6),
            learnerDossier: params.learnerDossier || undefined,
            boardContext: params.boardContext || undefined,
          }),
          mode: 'cors',
          signal: controller.signal,
        });
      }
      if (res.ok) {
        let data: any = null;
        const ctype = res.headers.get('content-type') || '';
        if (ctype.includes('text/event-stream') && res.body) {
          const reader = res.body.getReader();
          const decoder = new TextDecoder();
          let buf = '';
          let openerWarmed = false;
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            buf += decoder.decode(value, { stream: true });
            const frames = buf.split(/\r?\n\r?\n/);
            buf = frames.pop() || '';
            for (const frame of frames) {
              let evName = 'message';
              const dataLines: string[] = [];
              for (const line of frame.split(/\r?\n/)) {
                if (line.startsWith('event:')) evName = line.slice(6).trim();
                else if (line.startsWith('data:')) dataLines.push(line.slice(5).trim());
              }
              const dataStr = dataLines.join('\n').trim();
              if (!dataStr || dataStr === '[DONE]') continue;
              try {
                const pkt = JSON.parse(dataStr);
                if (evName === 'opener' && !openerWarmed) {
                  // SSOT: teks yang SAMA persis dengan Chunk-0 papan (boardSpeechText) agar cache TTS hit.
                  const spokenIntro = openerSpokenText(pkt);
                  if (spokenIntro) {
                    openerWarmed = true;
                    const firstChunk = splitTtsIntoSentenceChunks(spokenIntro, 145)[0] || spokenIntro;
                    void synthesizeFlexibleTts({
                      text: firstChunk,
                      targetLang: params.locale,
                      persona: params.persona,
                    }).catch(() => null);
                  }
                } else if (evName === 'board') {
                  data = pkt;
                }
              } catch {
                // Ignore partial SSE packet
              }
            }
          }
          clearTimeout(timer);
        } else {
          data = await res.json();
          clearTimeout(timer);
        }
        if (data && data.ok !== false) {
        const partnerReply = stripEmojisAndEmotWords(String(data?.aiReply || '')).trim();
        const uiAction = normalizeServerUiAction(data?.uiAction);
        const isExplanation =
          Boolean(data?.isExplanation) ||
          Boolean(uiAction && uiAction.actionType === 'open_learning_popup');
        if (partnerReply && (isSswSensei || isExplanation || replyLooksLikeTargetLanguage(partnerReply, params.targetLang))) {
          const transId = stripEmojisAndEmotWords(String(data?.aiReplyTranslationId || '')).trim();
          const transTh = stripEmojisAndEmotWords(String(data?.aiReplyTranslationTh || '')).trim();
          const userTransRaw = stripEmojisAndEmotWords(
            String(
              data?.userTranslation ||
                (params.locale === 'id' ? data?.userTranslationId || '' : '') ||
                (params.locale === 'th' ? data?.userTranslationTh || '' : '')
            )
          ).trim();
          const userTransId =
            stripEmojisAndEmotWords(String(data?.userTranslationId || '')).trim() ||
            (params.locale === 'id' ? userTransRaw : '');
          const userTransTh =
            stripEmojisAndEmotWords(String(data?.userTranslationTh || '')).trim() ||
            (params.locale === 'th' ? userTransRaw : '');
          if (userTransId) cacheLiveTranslation(params.text, 'id', userTransId);
          if (userTransTh) cacheLiveTranslation(params.text, 'th', userTransTh);
          if (userTransRaw && params.locale) {
            cacheLiveTranslation(params.text, params.locale, userTransRaw);
          }

          const rtCards = clampCambridgeCards(
            normalizeServerCopilotCards(data?.replies, params.targetLang, isSswSensei, params.locale)
          );
          if (rtCards.length > 0) {
            const cacheKey = buildCopilotTurnCacheKey({
              locale: params.locale || 'en',
              targetLang: params.targetLang,
              aiText: partnerReply,
              lastUserText: params.text,
              isSswSensei,
              isCambridge,
              cefrLevel,
              activePopupTargetText: params.expectedTargetText,
              activePopupMode: params.activePopupMode,
            });
            copilotCacheSet(cacheKey, {
              ok: true,
              source: 'ai-realtime',
              aiMeaningId: transId,
              aiMeaningTh: transTh,
              replies: rtCards,
              cards: rtCards,
            });
          }

          const hasStrictReadAloudFailure = Boolean(
            localResult.readAloudAlignment && !localResult.readAloudAlignment.passed
          );
          const finalReplyText = hasStrictReadAloudFailure ? localResult.aiReply : partnerReply;
          const finalTransId = hasStrictReadAloudFailure ? localResult.aiReplyTranslationId : transId;
          const finalTransTh = hasStrictReadAloudFailure ? localResult.aiReplyTranslationTh : transTh;
          if (finalTransId) cacheLiveTranslation(finalReplyText, 'id', finalTransId);
          if (finalTransTh) cacheLiveTranslation(finalReplyText, 'th', finalTransTh);

          const rawServerDiag =
            data?.diagnosis && typeof data.diagnosis === 'object' && typeof data.diagnosis.ok === 'boolean'
              ? {
                  ok: Boolean(data.diagnosis.ok),
                  misconceptionCode: data.diagnosis.misconceptionCode
                    ? String(data.diagnosis.misconceptionCode)
                    : null,
                  canonicalCode: data.diagnosis.canonicalCode
                    ? String(data.diagnosis.canonicalCode)
                    : null,
                  whyFailsId: String(data.diagnosis.whyFailsId || ''),
                  correction: String(data.diagnosis.correction || ''),
                  source: String(data.diagnosis.source || 'gemini_neural_partner'),
                }
              : null;
          const serverDiag =
            rawServerDiag &&
            !rawServerDiag.ok &&
            rawServerDiag.correction &&
            !isValidSurgicalCorrection(params.text, rawServerDiag.correction, params.targetLang)
              ? {
                  ...rawServerDiag,
                  correction: localResult.syntacticCorrection || '',
                }
              : rawServerDiag;

          options?.onTextReady?.(
            finalReplyText,
            finalTransId,
            finalTransTh,
            rtCards.length > 0 ? rtCards : undefined,
            uiAction,
            serverDiag,
            userTransRaw || undefined
          );

          // When opening a learning popup, InCallLearningWorkbenchModal owns the single unified explanation
          // speech in the learner's locale (`id` / `th`), so NEVER fire a second competing English TTS here!
          if (uiAction && uiAction.actionType === 'open_learning_popup') {
            return {
              ...localResult,
              aiReply: finalReplyText,
              aiReplyTranslationId: finalTransId,
              aiReplyTranslationTh: finalTransTh,
              userTranslation: userTransRaw || undefined,
              userTranslationId: userTransId || undefined,
              userTranslationTh: userTransTh || undefined,
              nextSuggestedReplies: rtCards.length > 0 ? rtCards : undefined,
              audioBase64: null,
              audioMimeType: 'audio/wav',
              ttsEngine: 'workbench-unified-tts',
              replySource: 'ai',
              uiAction,
              serverDiagnosis: serverDiag,
            };
          }

          const ttsRes = await synthesizeFlexibleTts({
            text: finalReplyText,
            targetLang: isSswSensei ? 'id' : params.targetLang,
            persona: params.persona,
          });
          return {
            ...localResult,
            aiReply: finalReplyText,
            aiReplyTranslationId: finalTransId,
            aiReplyTranslationTh: finalTransTh,
            userTranslation: userTransRaw || undefined,
            userTranslationId: userTransId || undefined,
            userTranslationTh: userTransTh || undefined,
            nextSuggestedReplies: rtCards.length > 0 ? rtCards : undefined,
            audioBase64: ttsRes?.audioBase64 || null,
            audioMimeType: ttsRes?.audioMimeType || 'audio/wav',
            ttsEngine: ttsRes?.engine || 'gemini-3.8-flash-lite-tts',
            replySource: 'ai',
            uiAction,
            serverDiagnosis: serverDiag,
          };
        }
        }
      } else {
        clearTimeout(timer);
        if (!looksLikeExplainQuery && (res.status === 429 || res.status === 503)) {
          _partnerServerCooldownUntil = Date.now() + 45000;
          break;
        }
      }
    } catch {
      clearTimeout(timer);
    }
  }
  }

  // Production AI partner (/api/ai/task conversation_turn fallback — owner API keys stay 100% server-side).
  // Never inject static template cards here, fire real-time Copilot assist in parallel with TTS!
  const partner = await requestAiPartnerReply({
    text: params.text,
    scenario: params.scenario,
    targetLang: params.targetLang,
    locale: params.locale,
    history: params.history,
  });

  if (partner) {
    const hasStrictReadAloudFailure = Boolean(
      localResult.readAloudAlignment && !localResult.readAloudAlignment.passed
    );
    const cleanPartnerReply = hasStrictReadAloudFailure
      ? localResult.aiReply
      : stripEmojisAndEmotWords(partner.reply);
    const cleanPartnerTrans = stripEmojisAndEmotWords(partner.translation);
    const transId = hasStrictReadAloudFailure
      ? localResult.aiReplyTranslationId
      : params.locale === 'id'
        ? cleanPartnerTrans
        : '';
    const transTh = hasStrictReadAloudFailure
      ? localResult.aiReplyTranslationTh
      : params.locale === 'th'
        ? cleanPartnerTrans
        : '';

    if (transId) cacheLiveTranslation(cleanPartnerReply, 'id', transId);
    if (transTh) cacheLiveTranslation(cleanPartnerReply, 'th', transTh);

    // Reveal AI reply text immediately; App.tsx triggers real-time Copilot assist in parallel!
    options?.onTextReady?.(cleanPartnerReply, transId, transTh, undefined);

    const [ttsRes, copilotRes] = await Promise.all([
      synthesizeFlexibleTts({
        text: cleanPartnerReply,
        targetLang: isSswSensei ? 'id' : params.targetLang,
        persona: params.persona,
      }),
      requestRealtimeCopilotAssist({
        aiText: cleanPartnerReply,
        lastUserText: params.text,
        scenario: params.scenario,
        persona: params.persona,
        cefrLevel,
        targetLang: params.targetLang,
        locale: params.locale,
        history: params.history,
        activePopupTargetText: params.expectedTargetText,
        activePopupMode: params.activePopupMode,
      }),
    ]);

    const clampedCopilot = copilotRes.ok ? clampCambridgeCards(copilotRes.replies) : undefined;
    return {
      ...localResult,
      aiReply: cleanPartnerReply,
      aiReplyTranslationId: transId || copilotRes.aiMeaningId,
      aiReplyTranslationTh: transTh || copilotRes.aiMeaningTh,
      nextSuggestedReplies: clampedCopilot,
      audioBase64: ttsRes?.audioBase64 || null,
      audioMimeType: ttsRes?.audioMimeType || 'audio/mpeg',
      ttsEngine: ttsRes?.engine || 'fiezel-ai-partner',
      replySource: 'ai',
    };
  }

  // 3) Online AI unavailable or transient network error:
  //    Return a spoken conversational retry line in character. Zero offline template cards.
  const networkApologyReply =
    params.targetLang === 'ja'
      ? 'すみません、電波が少し途切れました。もう一度お話しいただけますか？'
      : params.targetLang === 'zh'
        ? '不好意思，信号刚才断了一下。你可以再说一遍吗？'
        : 'Sorry, the line glitched for a second. Could you say that again?';
  const networkApologyTransId =
    'Maaf, koneksi sempat terputus sebentar. Bisa tolong ucapkan sekali lagi?';
  const networkApologyTransTh =
    'ขออภัย การเชื่อมต่อขัดข้องชั่วคราว ช่วยพูดอีกครั้งได้ไหมคะ?';

  options?.onTextReady?.(
    networkApologyReply,
    networkApologyTransId,
    networkApologyTransTh,
    []
  );

  const ttsRes = await synthesizeFlexibleTts({
    text: networkApologyReply,
    targetLang: params.targetLang,
    persona: params.persona,
  }).catch(() => null);

  return {
    ...localResult,
    aiReply: networkApologyReply,
    aiReplyTranslationId: networkApologyTransId,
    aiReplyTranslationTh: networkApologyTransTh,
    nextSuggestedReplies: [],
    audioBase64: ttsRes?.audioBase64 || null,
    audioMimeType: ttsRes?.audioMimeType || 'audio/mpeg',
    ttsEngine: ttsRes?.engine || 'fiezel-edge-tts-binary',
    replySource: 'ai',
  };
}

/** Backwards-compatible one-shot wrapper (local grading + honest AI reply). */
export async function evaluateTurnFlexible(
  params: TurnEvaluationParams
): Promise<FlexibleTurnEvaluationResult> {
  return resolveAiReply(params, evaluateTurnLocal(params));
}

/**
 * Splits a long reply into at most 2 speakable chunks so sentence 1 plays while sentence 2
 * is synthesized. Short phone-call replies (<= 120 chars EN / <= 60 chars JA) stay as a
 * single chunk because a single Edge-TTS handshake on Render is faster (~200-800ms) than
 * two separate requests and matches the pre-rendered opening-line cache key.
 */
export function splitIntoSpeechChunks(text: string, targetLang: TargetLang, maxChunks = 2): string[] {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (!clean) return [];
  // Short replies (<= 52 chars) stay as 1 chunk; multi-clause / multi-sentence replies split into
  // a fast first chunk (~5-8 words, ~850ms TTS) + second chunk prefetched during playback!
  const singleLimit = 52;
  if (clean.length <= singleLimit) return [clean];
  const isCjkLang = targetLang === 'ja' || targetLang === 'zh';
  let parts =
    isCjkLang
      ? clean.match(/[^。！？!?]+[。！？!?]*/g) || [clean]
      : clean.match(/[^.!?]+(?:[.!?]+["')\]]*|$)/g) || [clean];
  if (parts.length === 1 && clean.length > 68) {
    const clauseMatch = clean.slice(22).match(/[,;:、，]\s*/);
    if (clauseMatch && clauseMatch.index !== undefined) {
      const cutAt = 22 + clauseMatch.index + clauseMatch[0].length;
      const firstClause = clean.slice(0, cutAt).trim();
      const restClause = clean.slice(cutAt).trim();
      if (firstClause.length >= 20 && restClause.length >= 16) {
        parts = [firstClause, restClause];
      }
    }
  }
  const minLen = isCjkLang ? 10 : 24;
  const chunks: string[] = [];
  let carry = '';
  for (const raw of parts) {
    const piece = raw.trim();
    if (!piece) continue;
    const merged = carry ? `${carry}${isCjkLang ? '' : ' '}${piece}` : piece;
    if (merged.length < minLen) {
      carry = merged;
      continue;
    }
    chunks.push(merged);
    carry = '';
  }
  if (carry) {
    if (chunks.length) chunks[chunks.length - 1] += `${isCjkLang ? '' : ' '}${carry}`;
    else chunks.push(carry);
  }
  if (chunks.length > maxChunks) {
    const head = chunks.slice(0, maxChunks - 1);
    head.push(chunks.slice(maxChunks - 1).join(isCjkLang ? '' : ' '));
    return head;
  }
  return chunks;
}

/**
 * Memecah skrip narasi papan tulis menjadi potongan kalimat alami (maks maxChunkChars).
 */
export function splitTtsIntoSentenceChunks(script: string, maxChunkChars = 340): string[] {
  const normalized = String(script || '').replace(/\s+/g, ' ').trim();
  if (!normalized) return [];
  if (normalized.length <= maxChunkChars) return [normalized];

  const rawSentences = normalized
    .split(/(?<=[.!?。！？])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const chunks: string[] = [];
  let current = '';

  const pushLongSentence = (sentence: string) => {
    if (sentence.length <= maxChunkChars) {
      chunks.push(sentence);
      return;
    }
    const clauses = sentence
      .split(/(?<=[,;、:])\s+/)
      .map((c) => c.trim())
      .filter(Boolean);
    let sub = '';
    for (const cl of clauses) {
      if (!sub) {
        sub = cl;
      } else if (`${sub} ${cl}`.length <= maxChunkChars) {
        sub = `${sub} ${cl}`;
      } else {
        chunks.push(sub);
        sub = cl;
      }
    }
    if (sub) {
      if (sub.length <= maxChunkChars) {
        chunks.push(sub);
      } else {
        const words = sub.split(/\s+/);
        let buf = '';
        for (const w of words) {
          if (!buf) buf = w;
          else if (`${buf} ${w}`.length <= maxChunkChars) buf = `${buf} ${w}`;
          else {
            chunks.push(buf);
            buf = w;
          }
        }
        if (buf) chunks.push(buf);
      }
    }
  };

  for (const sent of rawSentences) {
    if (!current) {
      if (sent.length > maxChunkChars) {
        pushLongSentence(sent);
      } else {
        current = sent;
      }
    } else if (`${current} ${sent}`.length <= maxChunkChars) {
      current = `${current} ${sent}`;
    } else {
      chunks.push(current);
      if (sent.length > maxChunkChars) {
        pushLongSentence(sent);
        current = '';
      } else {
        current = sent;
      }
    }
  }
  if (current) chunks.push(current);
  return chunks.length ? chunks : [normalized];
}

/**
 * Conversational acoustic fillers (Aizuchi 相槌 / Backchannels) disabled.
 * Ensures AI partner responds directly and synchronously without artificial canned phrases like "naruhodo".
 */
export function getThinkingFillers(_targetLang: TargetLang): string[] {
  return [];
}

/**
 * Pre-synthesizes and caches thinking fillers (No-op when fillers disabled).
 */
export function prewarmThinkingFillers(
  _targetLang: TargetLang,
  _persona?: VoicePersona
): void {
  // Acoustic fillers intentionally disabled, AI replies directly without canned filler sounds
}

/**
 * Wraps raw 16-bit little-endian mono PCM chunks (24kHz Gemini Live output) into a
 * standard 44-byte RIFF/WAVE container encoded as base64 (`audio/wav`), natively
 * playable by both HTMLAudioElement and AudioContext.decodeAudioData() across all browsers.
 */
export function pcm16ChunksToWavBase64(chunks: Uint8Array[], sampleRate = 24000): string {
  let pcmBytesLen = 0;
  for (const c of chunks) {
    pcmBytesLen += c.byteLength;
  }
  // Ensure even byte length for 16-bit PCM samples
  if (pcmBytesLen % 2 === 1) {
    pcmBytesLen -= 1;
  }
  if (pcmBytesLen <= 0) return '';

  const wavBuffer = new ArrayBuffer(44 + pcmBytesLen);
  const view = new DataView(wavBuffer);
  const writeAscii = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  const numChannels = 1;
  const bitsPerSample = 16;
  const byteRate = (sampleRate * numChannels * bitsPerSample) / 8;
  const blockAlign = (numChannels * bitsPerSample) / 8;

  writeAscii(0, 'RIFF');
  view.setUint32(4, 36 + pcmBytesLen, true);
  writeAscii(8, 'WAVE');
  writeAscii(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM subchunk1 size
  view.setUint16(20, 1, true); // AudioFormat = 1 (PCM)
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitsPerSample, true);
  writeAscii(36, 'data');
  view.setUint32(40, pcmBytesLen, true);

  const outBytes = new Uint8Array(wavBuffer);
  let cursor = 44;
  for (const c of chunks) {
    const copyLen = Math.min(c.byteLength, 44 + pcmBytesLen - cursor);
    if (copyLen <= 0) break;
    outBytes.set(c.subarray(0, copyLen), cursor);
    cursor += copyLen;
  }

  let binary = '';
  const chunkStep = 0x8000;
  for (let i = 0; i < outBytes.byteLength; i += chunkStep) {
    const slice = outBytes.subarray(i, Math.min(i + chunkStep, outBytes.byteLength));
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

/**
 * Zero-Cold-Start Neural TTS Failover via Gemini 3.8 Live 18-Key Pool (`audio/wav`).
 * Guarantees 100% genuine neural voice in ~1.5-2.2s whenever Render Edge-TTS is cold-starting
 * or when running on a local static dev server without `/api/tts/line`.
 */
export async function synthesizeViaGeminiLiveWav(params: {
  text: string;
  targetLang: TargetLang | LearnerLocale | string;
  persona?: VoicePersona;
}): Promise<{ audioBase64: string; audioMimeType: string; engine: string } | null> {
  if (typeof WebSocket === 'undefined') return null;
  const cleanText = stripEmojisAndEmotWords(params.text).trim();
  if (!cleanText) return null;

  let wsEndpoint = '';
  let sessionKeyIndex: number | undefined;
  const session = await requestGeminiLiveSessionToken().catch(() => ({
    ok: false,
  } as GeminiLiveSessionInfo));

  if (session && session.ok && session.token) {
    const baseEp =
      session.endpoint ||
      'wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1alpha.GenerativeService.BidiGenerateContentConstrained';
    const sep = baseEp.includes('?') ? '&' : '?';
    wsEndpoint = `${baseEp}${sep}access_token=${encodeURIComponent(session.token)}`;
    sessionKeyIndex = session.keyIndex;
  } else {
    const directCandidates = resolveLiveCallWebSocketUrls();
    if (directCandidates.length > 0) {
      wsEndpoint = directCandidates[0];
    }
  }

  if (!wsEndpoint) return null;

  const rawLang = String(params.targetLang || 'en').toLowerCase().split(/[-_]/)[0].trim();
  const isIdSpeech =
    rawLang === 'id' ||
    /\b(adalah|sedangkan|gunakan|perhatikan|kalimat|karena|untuk|dalam|jangan|ketika|pakai|bedanya|artinya|lihat|papan|kata)\b/i.test(
      cleanText
    );
  const isThSpeech = rawLang === 'th' || /[\u0E00-\u0E7F]{2,}/.test(cleanText);
  const isKmSpeech = rawLang === 'km' || /[\u1780-\u17FF]{2,}/.test(cleanText);
  const isRuSpeech = rawLang === 'ru' || /[\u0400-\u04FF]{3,}/.test(cleanText);
  const isViSpeech = rawLang === 'vi' || /[\u1EA0-\u1EF9]{2,}/.test(cleanText);
  const effectiveLang = isThSpeech
    ? 'th'
    : isKmSpeech
      ? 'km'
      : isRuSpeech
        ? 'ru'
        : isViSpeech
          ? 'vi'
          : isIdSpeech
            ? 'id'
            : ['ja', 'zh', 'en', 'ko', 'ms', 'fil', 'es', 'fr', 'de'].includes(rawLang)
              ? rawLang
              : 'en';

  const voiceName =
    params.persona?.geminiVoice ||
    (effectiveLang === 'ja' || effectiveLang === 'zh' ? 'Aoede' : 'Puck');
  const langLabel =
    effectiveLang === 'id'
      ? 'natural conversational Bahasa Indonesia'
      : effectiveLang === 'th'
        ? 'natural conversational Thai'
        : effectiveLang === 'km'
          ? 'natural conversational Khmer'
          : effectiveLang === 'vi'
            ? 'natural conversational Vietnamese'
            : effectiveLang === 'fil'
              ? 'natural conversational Filipino / Tagalog'
              : effectiveLang === 'ru'
                ? 'natural conversational Russian'
                : effectiveLang === 'ms'
                  ? 'natural conversational Malay'
                  : effectiveLang === 'ko'
                    ? 'natural conversational Korean'
                    : effectiveLang === 'ja'
                      ? 'natural Japanese'
                      : effectiveLang === 'zh'
                        ? 'natural Putonghua Mandarin Chinese'
                        : 'natural English';
  const personaBaseStyle =
    params.persona?.ttsStylePrompt || params.persona?.speakingStyle || '';
  const isAcademicBritishOrPte =
    params.persona?.id === 'dr_julian' ||
    params.persona?.id === 'cambridge_examiner';
  const personaStyle =
    effectiveLang === 'id'
      ? isAcademicBritishOrPte
        ? `Poised, warm, charismatic mentor like Dr. Julian and Dr. Alistair in a real 1-on-1 lesson: speak fluid conversational Bahasa Indonesia with natural human breath, thoughtful emphasis, and zero announcer stiffness, switching smoothly into 100% authentic native English pronunciation whenever speaking English example words or sentences. ${personaBaseStyle}`.trim()
        : `Warm, expressive, genuinely human Indonesian language mentor speaking relaxed 1-on-1 Bahasa Indonesia with natural breath, lively conversational pitch, and crisp native English/Japanese/Mandarin pronunciation on foreign example phrases (never Indonesian-accented English). ${personaBaseStyle}`.trim()
      : effectiveLang === 'th'
        ? `Warm, expressive human Thai mentor speaking relaxed conversational Thai 1-on-1 with natural breath and crisp native foreign-word code-switching. ${personaBaseStyle}`.trim()
        : effectiveLang === 'vi'
          ? `Warm, expressive human Vietnamese mentor with natural conversational rhythm and clear foreign-word switching. ${personaBaseStyle}`.trim()
          : effectiveLang === 'ru'
            ? `Warm, expressive human Russian mentor with natural conversational articulation and clear foreign-word switching. ${personaBaseStyle}`.trim()
            : personaBaseStyle ||
              (effectiveLang === 'ja'
                ? 'Expressive, sassy, sharp-witted Tokyo-Osaka mentor with authentic Kansai/Tokyo pitch accent'
                : effectiveLang === 'zh'
                  ? 'Witty, brisk, expressive Beijing Putonghua Mandarin mentor with authentic erhua rhythm and crystal-clear four tones'
                  : 'Urban street-smart American English mentor with natural cadence, warm rasp, and charismatic human pacing');

  return new Promise((resolve) => {
    let settled = false;
    const pcmChunks: Uint8Array[] = [];
    let ws: WebSocket | null = null;

    const finalize = (ok: boolean) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeoutId);
      if (ws) {
        try {
          ws.onopen = null;
          ws.onmessage = null;
          ws.onerror = null;
          ws.onclose = null;
          if (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING) {
            ws.close(1000, 'tts_complete');
          }
        } catch {
          // Ignore close error
        }
      }
      if (ok && pcmChunks.length > 0) {
        const wavBase64 = pcm16ChunksToWavBase64(pcmChunks, 24000);
        if (wavBase64.length > 64) {
          resolve({
            audioBase64: wavBase64,
            audioMimeType: 'audio/wav',
            engine: 'gemini-3.8-live-wav',
          });
          return;
        }
      }
      resolve(null);
    };

    const wsTimeoutMs = Math.max(12000, Math.min(20000, 7500 + cleanText.length * 45));
    const timeoutId = setTimeout(() => {
      finalize(pcmChunks.length > 0);
    }, wsTimeoutMs);

    try {
      ws = new WebSocket(wsEndpoint);
    } catch {
      finalize(false);
      return;
    }

    ws.onopen = () => {
      try {
        const hasMixedBilingualText =
          ['id', 'th', 'vi', 'ms', 'fil', 'km', 'ko'].includes(effectiveLang) &&
          (/[A-Za-z]{2,}/.test(cleanText) || /[\u3040-\u30ff\u4e00-\u9fff]/.test(cleanText));
        const shouldUseLangCodeLock = !hasMixedBilingualText && effectiveLang !== 'id';
        const speechLangCode =
          effectiveLang === 'ja'
            ? 'ja-JP'
            : effectiveLang === 'zh'
              ? 'cmn-CN'
              : effectiveLang === 'th'
                ? 'th-TH'
                : effectiveLang === 'km'
                  ? 'km-KH'
                  : effectiveLang === 'fil'
                    ? 'fil-PH'
                    : effectiveLang === 'vi'
                      ? 'vi-VN'
                      : effectiveLang === 'ru'
                        ? 'ru-RU'
                        : effectiveLang === 'ko'
                          ? 'ko-KR'
                          : effectiveLang === 'ms'
                            ? 'ms-MY'
                            : effectiveLang === 'id'
                              ? 'id-ID'
                              : 'en-US';
        const speechConfigPayload: Record<string, unknown> = {
          voiceConfig: {
            prebuiltVoiceConfig: {
              voiceName,
            },
          },
        };
        if (shouldUseLangCodeLock) {
          speechConfigPayload.languageCode = speechLangCode;
        }
        const foreignTargetName =
          params.persona?.targetLang === 'ja'
            ? 'Tokyo Japanese'
            : params.persona?.targetLang === 'zh'
              ? 'Mandarin Chinese'
              : 'English';
        ws?.send(
          JSON.stringify({
            setup: {
              model: 'models/gemini-3.8-live',
              generationConfig: {
                responseModalities: ['AUDIO'],
                speechConfig: speechConfigPayload,
              },
              systemInstruction: {
                parts: [
                  {
                    text: `You are ${params.persona?.name || 'Dr. Julian'}, a charismatic, warm, deeply human mentor talking 1-on-1 with a student. Vocal profile: ${personaStyle}. Primary explanation language: ${langLabel}. BILINGUAL CODE-SWITCHING RULE: When speaking ${langLabel}, sound natural, conversational, empathetic, and unhurried with genuine human breath and intonation (NEVER stiff announcer or robotic voiceover cadence). Whenever an embedded ${foreignTargetName} word or example phrase appears in the line, switch smoothly to 100% authentic native ${foreignTargetName} pronunciation for that word/phrase (never distort English words with Indonesian phonetics!), then glide right back into ${langLabel}. Deliver ONLY the exact line requested inside quotes with zero extra commentary. Never spell out literal laugh words like "h-a-h-a".`,
                  },
                ],
              },
            },
          })
        );
      } catch {
        finalize(false);
      }
    };

    const handleParsedMsg = (raw: string) => {
      let msg: any;
      try {
        msg = JSON.parse(raw);
      } catch {
        return;
      }
      if (msg?.setupComplete) {
        try {
          ws?.send(
            JSON.stringify({
              clientContent: {
                turns: [
                  {
                    role: 'user',
                    parts: [
                      {
                        text: `Perform naturally in ${langLabel}: "${cleanText}"`,
                      },
                    ],
                  },
                ],
                turnComplete: true,
              },
            })
          );
        } catch {
          finalize(false);
        }
        return;
      }

      const parts = msg?.serverContent?.modelTurn?.parts;
      if (Array.isArray(parts)) {
        for (const p of parts) {
          const b64 = p?.inlineData?.data;
          if (typeof b64 === 'string' && b64.length > 0) {
            try {
              const bin = atob(b64);
              const bytes = new Uint8Array(bin.length);
              for (let i = 0; i < bin.length; i++) {
                bytes[i] = bin.charCodeAt(i);
              }
              pcmChunks.push(bytes);
            } catch {
              // Skip malformed chunk
            }
          }
        }
      }

      if (msg?.serverContent?.turnComplete) {
        finalize(pcmChunks.length > 0);
      }
    };

    ws.onmessage = (ev) => {
      if (typeof ev.data === 'string') {
        handleParsedMsg(ev.data);
      } else if (typeof Blob !== 'undefined' && ev.data instanceof Blob) {
        void ev.data
          .text()
          .then(handleParsedMsg)
          .catch(() => {});
      } else if (ev.data instanceof ArrayBuffer) {
        try {
          handleParsedMsg(new TextDecoder().decode(ev.data));
        } catch {
          // Ignore
        }
      }
    };

    ws.onerror = () => {
      finalize(pcmChunks.length > 0);
    };

    ws.onclose = (ev) => {
      if (ev.code !== 1000 && pcmChunks.length === 0 && sessionKeyIndex !== undefined) {
        void reportGeminiLiveSessionDrop(ev.reason || 'tts_ws_closed', ev.code, sessionKeyIndex);
      }
      finalize(pcmChunks.length > 0);
    };
  });
}

/**
 * Primary Neural AI Voice Synthesis via FIEZEL Worker `/api/voice/gemini-tts`
 * (`gemini-3.8-flash-lite-tts` / `gemini-3.8-flash-tts`, `audio/wav`, `speech_metadata.style`).
 * Delivers genuine human prosody, authentic Hood American / Tokyo-Osaka Tsundere / Beijing Putonghua
 * accents, and expressive sarcastic inflection, NEVER flat robotic Edge TTS!
 */
let _workerGeminiTtsCooldownUntil = 0;
let _workerGeminiTtsConsecErrors = 0;

export async function synthesizeViaWorkerGeminiTts(params: {
  text: string;
  targetLang: TargetLang | LearnerLocale | string;
  persona?: VoicePersona;
}): Promise<{ audioBase64: string; audioMimeType: string; engine: string } | null> {
  if (Date.now() < _workerGeminiTtsCooldownUntil) return null;
  const cleanText = stripEmojisAndEmotWords(params.text || '').trim();
  if (!cleanText) return null;

  const rawLang = String(params.targetLang || 'en').toLowerCase().split(/[-_]/)[0].trim();
  const isUiExplainLang = [
    'id', 'th', 'vi', 'ru', 'km', 'fil', 'tl', 'ms', 'ko', 'ar', 'es', 'fr', 'de', 'pt', 'hi', 'my', 'lo', 'it',
  ].includes(rawLang);
  const baseStylePrompt = params.persona?.ttsStylePrompt || params.persona?.speakingStyle || '';

  for (const base of resolveVoiceApiCandidateBases()) {
    await ensureVoiceWorkerSession(base);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), cleanText.length > 420 ? 9200 : 7200);
    try {
      const res = await fetch(`${base}/api/voice/gemini-tts`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: cleanText,
          targetLang: rawLang,
          spokenLang: rawLang,
          targetCourseLang: params.persona?.targetLang || '',
          personaId: params.persona?.id || '',
          voiceName: params.persona?.geminiVoice || '',
          stylePrompt: isUiExplainLang
            ? `${baseStylePrompt}${baseStylePrompt ? '. ' : ''}Speak warmly like a real human mentor explaining 1-on-1 in natural ${rawLang.toUpperCase()}, switching cleanly into authentic native pronunciation for embedded foreign example words.`
            : baseStylePrompt,
        }),
        credentials: 'include',
        mode: 'cors',
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (res.ok) {
        const json = await res.json().catch(() => null);
        const b64 = String(json?.audioBase64 || '').replace(/^data:audio\/[^;]+;base64,/, '');
        if (b64.length > 64) {
          _workerGeminiTtsCooldownUntil = 0;
          _workerGeminiTtsConsecErrors = 0;
          return {
            audioBase64: b64,
            audioMimeType: String(json?.audioMimeType || 'audio/wav'),
            engine: String(json?.model || json?.engine || 'gemini-3.8-flash-lite-tts'),
          };
        }
      } else if (res.status >= 500) {
        _workerGeminiTtsConsecErrors += 1;
        if (_workerGeminiTtsConsecErrors >= 2) {
          _workerGeminiTtsCooldownUntil = Date.now() + 4500;
        }
        // Fail fast to /api/tts/line neural fallback instead of stacking another 9s wait on a secondary base
        break;
      }
    } catch {
      clearTimeout(timer);
    }
  }
  return null;
}

/**
 * Neural AI Voice Synthesis with per-persona accent styling and in-memory audio cache.
 * Priority 1: Gemini 3.8 TTS (`/api/voice/gemini-tts` with `speech_metadata.style` accent & sarcasm).
 * Priority 2: Gemini 3.8 Live WebSocket WAV (`synthesizeViaGeminiLiveWav`).
 * Priority 3 (Last-Resort Emergency Only): Classic Edge TTS (`/api/tts/line`).
 */
export async function synthesizeFlexibleTts(params: {
  text: string;
  targetLang: TargetLang | LearnerLocale | string;
  persona?: VoicePersona;
  /** Retry path: ignore the short failure cooldown. */
  force?: boolean;
}): Promise<{ audioBase64: string; audioMimeType: string; engine: string } | null> {
  const rawLang = String(params.targetLang || 'en').toLowerCase().trim();
  const effectiveSynthLang =
    params.persona?.id === 'ssw_sensei' && !/^[\u3040-\u30ff\u4e00-\u9fff\s。、！？]+$/.test(params.text || '')
      ? 'id'
      : rawLang;
  const sanitizeLang: TargetLang = effectiveSynthLang === 'ja' ? 'ja' : effectiveSynthLang === 'zh' ? 'zh' : 'en';
  const cleanSpokenText = sanitizeSpokenTextForClassicTts(params.text, sanitizeLang);
  if (!cleanSpokenText) return null;

  const speakerMap: Record<string, string> = {
    coach_alex: 'coach_alex',
    coach_sarah: 'coach_sarah',
    sensei_nanami: 'sensei_nanami',
    sensei_keita: 'keita',
    nanami: 'sensei_nanami',
    keita: 'keita',
    ssw_sensei: 'ssw_sensei',
    xiao_mochi: 'xiao_mochi',
    xiaoxiao: 'xiao_mochi',
    yunxi: 'yunxi',
  };
  const speaker =
    (params.persona && speakerMap[params.persona.id]) ||
    (effectiveSynthLang === 'id'
      ? 'ssw_sensei'
      : effectiveSynthLang === 'ja'
        ? 'sensei_nanami'
        : effectiveSynthLang === 'zh'
          ? 'xiao_mochi'
          : 'coach_alex');

  const cacheKey = `gemini-tts:${speaker}:${effectiveSynthLang}:${cleanSpokenText}`;
  const cached = _ttsMemoryCache.get(cacheKey);
  if (cached) {
    return cached;
  }

  const inflight = _ttsInFlight.get(cacheKey);
  if (inflight) {
    return inflight;
  }

  const endpoint = resolveTtsEndpoint();

  const requestPromise = (async () => {
    try {
      const hasWorkerBase = resolveVoiceApiCandidateBases().length > 0;
      // 1) PRIMARY: Genuine Gemini 3.8 Neural TTS via Worker `/api/voice/gemini-tts` (internally races REST + 6-key Live WS)
      const geminiTts = await synthesizeViaWorkerGeminiTts({
        text: cleanSpokenText,
        targetLang: params.targetLang,
        persona: params.persona,
      });
      if (geminiTts) {
        ttsCacheSet(cacheKey, geminiTts);
        return geminiTts;
      }

      // 2) FAST NEURAL FALLBACK: Edge Neural `/api/tts/line` (24kHz, ~0.4-1.0s) before spending 10s on client Live WS
      if (params.force || Date.now() >= _ttsCooldownUntil || _ttsConsecutiveFailures < 5) {
        const controller = new AbortController();
        const httpTimeoutMs = _ttsWarm ? 7000 : 8000;
        const timer = setTimeout(() => controller.abort(), httpTimeoutMs);
        try {
          const res = await fetch(endpoint, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              text: cleanSpokenText,
              speaker,
              lang: params.targetLang,
            }),
            mode: 'cors',
            signal: controller.signal,
          });
          clearTimeout(timer);
          if (res.ok) {
            const contentType = res.headers.get('content-type') || '';
            if (contentType.includes('audio/')) {
              const buf = await res.arrayBuffer();
              if (buf.byteLength > 256) {
                _ttsWarm = true;
                const bytes = new Uint8Array(buf);
                let binary = '';
                for (let i = 0; i < bytes.byteLength; i++) {
                  binary += String.fromCharCode(bytes[i]);
                }
                _ttsConsecutiveFailures = 0;
                _ttsCooldownUntil = 0;
                const result = {
                  audioBase64: btoa(binary),
                  audioMimeType: contentType.split(';')[0] || 'audio/mpeg',
                  engine: 'fiezel-edge-tts-binary',
                };
                ttsCacheSet(cacheKey, result);
                return result;
              }
            } else if (contentType.includes('application/json')) {
              const json = await res.json();
              const voiceNameResp = String(json?.voiceName || '').toLowerCase();
              const isVoiceLangMismatch =
                (params.targetLang === 'zh' && voiceNameResp && !voiceNameResp.startsWith('zh')) ||
                (params.targetLang === 'ja' && voiceNameResp && !voiceNameResp.startsWith('ja')) ||
                (params.targetLang === 'en' && voiceNameResp && !voiceNameResp.startsWith('en'));
              const isSilentOrStaleFallback =
                Boolean(json?.fallback) ||
                /failover|disk-cache-.*-fallback/i.test(String(json?.engine || ''));
              const b64 = json?.audioBase64 || json?.audio_base64 || json?.audio || json?.data;
              if (!isSilentOrStaleFallback && !isVoiceLangMismatch && typeof b64 === 'string' && b64.length > 256) {
                _ttsWarm = true;
                _ttsConsecutiveFailures = 0;
                _ttsCooldownUntil = 0;
                const result = {
                  audioBase64: b64.replace(/^data:audio\/[^;]+;base64,/, ''),
                  audioMimeType: json?.mimeType || json?.audioMimeType || 'audio/mpeg',
                  engine: 'fiezel-edge-tts-json',
                };
                ttsCacheSet(cacheKey, result);
                return result;
              }
            }
          }
          _ttsConsecutiveFailures += 1;
          if (_ttsConsecutiveFailures >= 2) {
            _ttsCooldownUntil = Date.now() + 8000;
          }
        } catch {
          clearTimeout(timer);
          _ttsConsecutiveFailures += 1;
          if (_ttsConsecutiveFailures >= 2) {
            _ttsCooldownUntil = Date.now() + 8000;
          }
        }
      }

      // 3) LAST-RESORT DIRECT LIVE WS (only if worker wasn't configured or both REST & Edge failed)
      if (!hasWorkerBase || params.force) {
        const liveWav = await synthesizeViaGeminiLiveWav({
          text: cleanSpokenText,
          targetLang: params.targetLang,
          persona: params.persona,
        });
        if (liveWav) {
          ttsCacheSet(cacheKey, liveWav);
          return liveWav;
        }
      }
    } finally {
      _ttsInFlight.delete(cacheKey);
    }

    return null;
  })();

  _ttsInFlight.set(cacheKey, requestPromise);
  return requestPromise;
}

/**
 * Helper to translate live turns on client when using WebSocket or Turn-by-Turn fallback
 */
export function buildLiveTurnTranslations(text: string, targetLang: TargetLang) {
  const sub = translateAndPhoneticizeLiveText(text, targetLang);
  return {
    translationId: sub.translationId,
    translationTh: sub.translationTh,
    pronunciation: sub.pronunciation,
  };
}

export interface SpeechLanguageVerifyResult {
  reached: boolean;
  hasLanguage: boolean;
  isEchoOnly: boolean;
  transcript: string;
  detectedLang?: string;
}

/**
 * Verifies whether a candidate mic audio window captured while Coach AI was talking
 * contains authentic intelligible spoken language (not vehicle noise, horns, static, or echo).
 */
export async function verifySpokenLanguageAudio(params: {
  audioBase64: string;
  mimeType?: string;
  targetLang: TargetLang;
  locale: LearnerLocale;
  aiCurrentText?: string;
  timeoutMs?: number;
}): Promise<SpeechLanguageVerifyResult> {
  if (!params.audioBase64) {
    return { reached: false, hasLanguage: false, isEchoOnly: false, transcript: '' };
  }
  for (const base of resolveVoiceApiCandidateBases()) {
    await ensureVoiceWorkerSession(base);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), Math.max(1200, params.timeoutMs || 2600));
    try {
      const res = await fetch(`${base}/api/voice/verify-speech`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          audioBase64: params.audioBase64,
          mimeType: params.mimeType || 'audio/wav',
          targetLang: params.targetLang,
          locale: params.locale,
          aiCurrentText: (params.aiCurrentText || '').slice(0, 220),
        }),
        credentials: 'include',
        mode: 'cors',
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (!res.ok) continue;
      const json = await res.json().catch(() => null);
      if (!json || typeof json !== 'object') continue;
      return {
        reached: true,
        hasLanguage: Boolean(json.hasLanguage),
        isEchoOnly: Boolean(json.isEchoOnly),
        transcript: String(json.transcript || '').trim(),
        detectedLang: String(json.detectedLang || '').trim(),
      };
    } catch {
      clearTimeout(timer);
    }
  }
  return { reached: false, hasLanguage: false, isEchoOnly: false, transcript: '' };
}

export interface PcmSchedulerAudioBuffer {
  duration: number;
  getChannelData(channel: number): Float32Array;
}

export interface PcmSchedulerGainNode {
  gain: {
    setValueAtTime(value: number, startTime: number): void;
    linearRampToValueAtTime(value: number, endTime: number): void;
  };
  connect(destination: any): void;
  disconnect(): void;
}

export interface PcmSchedulerSourceNode {
  buffer: PcmSchedulerAudioBuffer | null;
  onended: ((this: any, ev?: any) => any) | null;
  connect(destination: any): void;
  start(when?: number): void;
  stop(): void;
  disconnect(): void;
}

export interface PcmSchedulerAudioContext {
  currentTime: number;
  sampleRate: number;
  state?: string;
  createBuffer(numberOfChannels: number, length: number, sampleRate: number): PcmSchedulerAudioBuffer;
  createBufferSource(): PcmSchedulerSourceNode;
  createGain?: () => PcmSchedulerGainNode;
}

export interface PcmSchedulerScheduledEvent {
  startAt: number;
  duration: number;
  sampleCount: number;
  wasRecovery: boolean;
}

export interface PcmSchedulerFlushParams {
  ctx: PcmSchedulerAudioContext;
  getDestination: (ctx: PcmSchedulerAudioContext) => any;
  activeSources: PcmSchedulerSourceNode[];
  onChunkScheduled?: (evt: PcmSchedulerScheduledEvent) => void;
  onIdle?: () => void;
}

export interface LivePcmStreamSchedulerOptions {
  sampleRate?: number;
  minStartBufferMs?: number;
  maxStartWaitMs?: number;
  maxHeaderWaitMs?: number;
  startLeadSec?: number;
  minRecoveryBufferMs?: number;
  maxRecoveryWaitMs?: number;
  recoveryLeadSec?: number;
  fadeRampSec?: number;
  setTimer?: (fn: () => void, ms: number) => number;
  clearTimer?: (id: number) => void;
}

/**
 * Decodes little-endian signed 16-bit PCM base64 into normalized [-1, 1) Float32Array samples.
 */
export function decodePcm16Base64ToFloat32(pcmBase64: string): Float32Array {
  if (!pcmBase64) return new Float32Array(0);
  let bytes: Uint8Array;
  if (typeof atob === 'function') {
    const binary = atob(pcmBase64);
    const len = binary.length;
    bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
  } else {
    const NodeBuf = (globalThis as unknown as { Buffer?: { from: (s: string, enc: string) => Uint8Array } }).Buffer;
    const buf = NodeBuf ? NodeBuf.from(pcmBase64, 'base64') : new Uint8Array(0);
    bytes = new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
  }
  const usableBytes = bytes.byteLength & ~1;
  if (usableBytes < 2) return new Float32Array(0);
  const sampleCount = usableBytes >> 1;
  const float32 = new Float32Array(sampleCount);
  const view = new DataView(bytes.buffer, bytes.byteOffset, usableBytes);
  for (let i = 0; i < sampleCount; i++) {
    float32[i] = view.getInt16(i * 2, true) / 32768;
  }
  return float32;
}

/**
 * Jitter-buffered WebAudio PCM stream scheduler for Gemini Live 24kHz audio.
 * Coalesces bursty WebSocket frames into continuous AudioBuffers with turn-start
 * prebuffering and click-free underrun recovery so transient jitter does not chop words.
 */
export class LivePcmStreamScheduler {
  readonly sampleRate: number;
  readonly minStartBufferSamples: number;
  readonly maxStartWaitMs: number;
  readonly maxHeaderWaitMs: number;
  readonly startLeadSec: number;
  readonly minRecoveryBufferSamples: number;
  readonly maxRecoveryWaitMs: number;
  readonly recoveryLeadSec: number;
  readonly fadeRampSec: number;
  private readonly setTimer: (fn: () => void, ms: number) => number;
  private readonly clearTimer: (id: number) => void;

  private pendingChunks: Float32Array[] = [];
  private pendingSamples = 0;
  private nextStartTime = 0;
  private hasScheduledInTurn = false;
  private headerExtendedWaitUsed = false;
  private flushTimerId: number | null = null;
  private epoch = 0;
  private latestFlushParams: PcmSchedulerFlushParams | null = null;
  private playbackRate = 1.0;

  setPlaybackRate(rate: number): void {
    this.playbackRate = clampSpeechRate(rate);
  }

  getPlaybackRate(): number {
    return this.playbackRate;
  }

  constructor(options: LivePcmStreamSchedulerOptions = {}) {
    this.sampleRate = options.sampleRate ?? 24000;
    this.minStartBufferSamples = Math.round(((options.minStartBufferMs ?? 240) / 1000) * this.sampleRate);
    this.maxStartWaitMs = options.maxStartWaitMs ?? 260;
    this.maxHeaderWaitMs = options.maxHeaderWaitMs ?? 420;
    this.startLeadSec = options.startLeadSec ?? 0.065;
    this.minRecoveryBufferSamples = Math.round(((options.minRecoveryBufferMs ?? 150) / 1000) * this.sampleRate);
    this.maxRecoveryWaitMs = options.maxRecoveryWaitMs ?? 140;
    this.recoveryLeadSec = options.recoveryLeadSec ?? 0.14;
    this.fadeRampSec = options.fadeRampSec ?? 0.005;
    this.setTimer =
      options.setTimer ??
      ((fn, ms) => (typeof window !== 'undefined' ? window.setTimeout(fn, ms) : Number(setTimeout(fn, ms))));
    this.clearTimer =
      options.clearTimer ??
      ((id) => {
        if (typeof window !== 'undefined') window.clearTimeout(id);
        else clearTimeout(id);
      });
  }

  getNextStartTime(): number {
    return this.nextStartTime;
  }

  getPendingSamples(): number {
    return this.pendingSamples;
  }

  hasPendingAudio(): boolean {
    return this.pendingSamples > 0;
  }

  remainingMs(ctx: PcmSchedulerAudioContext | null): number {
    const pendingMs = (this.pendingSamples / this.sampleRate) * 1000;
    const queuedMs = ctx ? Math.max(0, (this.nextStartTime - ctx.currentTime) * 1000) : 0;
    return Math.ceil(pendingMs + queuedMs);
  }

  hasPendingOrActiveAudio(ctx: PcmSchedulerAudioContext | null, activeSourcesLength: number): boolean {
    if (this.pendingSamples > 0 || activeSourcesLength > 0) return true;
    if (!ctx) return false;
    return this.nextStartTime > ctx.currentTime + 0.01;
  }

  noteTurnBoundary(): void {
    this.hasScheduledInTurn = false;
    this.headerExtendedWaitUsed = false;
  }

  reset(ctx: PcmSchedulerAudioContext | null, activeSources: PcmSchedulerSourceNode[]): void {
    this.epoch += 1;
    if (this.flushTimerId !== null) {
      this.clearTimer(this.flushTimerId);
      this.flushTimerId = null;
    }
    this.pendingChunks = [];
    this.pendingSamples = 0;
    this.hasScheduledInTurn = false;
    this.headerExtendedWaitUsed = false;
    this.latestFlushParams = null;
    this.nextStartTime = ctx ? ctx.currentTime : 0;
    if (activeSources.length > 0) {
      for (const src of activeSources) {
        try {
          src.onended = null;
          src.stop();
          src.disconnect();
        } catch {
          // Ignore already stopped source
        }
      }
      activeSources.length = 0;
    }
  }

  private cancelTimer(): void {
    if (this.flushTimerId !== null) {
      this.clearTimer(this.flushTimerId);
      this.flushTimerId = null;
    }
  }

  private scheduleTimerFlush(delayMs: number, expectedEpoch: number, isInitialStart: boolean): void {
    this.cancelTimer();
    this.flushTimerId = this.setTimer(() => {
      this.flushTimerId = null;
      if (this.epoch !== expectedEpoch || !this.latestFlushParams) return;
      // If only a sub-20ms 2-byte WS header blip arrived on initial turn start, allow one short
      // extra wait so the real first speech burst (~379ms) coalesces cleanly without creating a gap.
      const minHeaderSamples = Math.round(0.02 * this.sampleRate);
      if (
        isInitialStart &&
        !this.headerExtendedWaitUsed &&
        this.pendingSamples > 0 &&
        this.pendingSamples < minHeaderSamples
      ) {
        const extraWait = Math.max(40, this.maxHeaderWaitMs - this.maxStartWaitMs);
        this.headerExtendedWaitUsed = true;
        this.scheduleTimerFlush(extraWait, expectedEpoch, false);
        return;
      }
      this.flush(this.latestFlushParams);
    }, delayMs);
  }

  enqueueChunks(pcmBase64Chunks: string[], params: PcmSchedulerFlushParams): number {
    if (!pcmBase64Chunks || pcmBase64Chunks.length === 0) return 0;
    let added = 0;
    for (const chunkB64 of pcmBase64Chunks) {
      const decoded = decodePcm16Base64ToFloat32(chunkB64);
      if (decoded.length > 0) {
        this.pendingChunks.push(decoded);
        this.pendingSamples += decoded.length;
        added += decoded.length;
      }
    }
    if (added === 0) return 0;
    this.latestFlushParams = params;

    const now = params.ctx.currentTime;
    const isInitialTurnStart = !this.hasScheduledInTurn;
    const isPipelineAhead = this.hasScheduledInTurn && this.nextStartTime >= now - 0.004;

    if (isPipelineAhead) {
      return this.flush(params);
    }

    if (isInitialTurnStart) {
      if (this.pendingSamples >= this.minStartBufferSamples) {
        return this.flush(params);
      }
      if (this.flushTimerId === null) {
        this.scheduleTimerFlush(this.maxStartWaitMs, this.epoch, true);
      }
      return 0;
    }

    // Mid-turn underrun recovery: wait briefly to coalesce an incoming burst before scheduling
    if (this.pendingSamples >= this.minRecoveryBufferSamples) {
      return this.flush(params);
    }
    if (this.flushTimerId === null) {
      this.scheduleTimerFlush(this.maxRecoveryWaitMs, this.epoch, false);
    }
    return 0;
  }

  flush(params?: PcmSchedulerFlushParams): number {
    this.cancelTimer();
    const activeParams = params || this.latestFlushParams;
    if (!activeParams || this.pendingSamples <= 0) return 0;

    const { ctx, getDestination, activeSources, onChunkScheduled, onIdle } = activeParams;
    const totalSamples = this.pendingSamples;
    const merged = new Float32Array(totalSamples);
    let offset = 0;
    for (const chunk of this.pendingChunks) {
      merged.set(chunk, offset);
      offset += chunk.length;
    }
    this.pendingChunks = [];
    this.pendingSamples = 0;
    this.headerExtendedWaitUsed = false;

    const now = ctx.currentTime;
    const wasRecovery = this.hasScheduledInTurn && this.nextStartTime < now - 0.004;
    const needsLeadReset = !this.hasScheduledInTurn || wasRecovery || this.nextStartTime <= 0;
    let needsFadeIn = false;

    if (needsLeadReset) {
      const leadSec = wasRecovery ? this.recoveryLeadSec : this.startLeadSec;
      this.nextStartTime = now + leadSec;
      needsFadeIn = true;
    } else if (this.nextStartTime < now) {
      this.nextStartTime = now;
    }

    this.hasScheduledInTurn = true;
    const effectivePcm =
      Math.abs(this.playbackRate - 1.0) >= 0.02 && totalSamples >= 576
        ? timeStretchPcmWsola(merged, this.playbackRate, this.sampleRate)
        : merged;
    const outSamples = effectivePcm.length;
    const buffer = ctx.createBuffer(1, outSamples, this.sampleRate);
    buffer.getChannelData(0).set(effectivePcm);

    const source = ctx.createBufferSource();
    source.buffer = buffer;

    const startAt = this.nextStartTime;
    const duration = buffer.duration > 0 ? buffer.duration : outSamples / this.sampleRate;
    this.nextStartTime = startAt + duration;

    const destination = getDestination(ctx);
    let fadeGain: PcmSchedulerGainNode | null = null;
    if (needsFadeIn && typeof ctx.createGain === 'function') {
      fadeGain = ctx.createGain();
      const rampEnd = startAt + Math.min(this.fadeRampSec, duration * 0.45);
      fadeGain.gain.setValueAtTime(0.0001, startAt);
      fadeGain.gain.linearRampToValueAtTime(1.0, rampEnd);
      source.connect(fadeGain);
      fadeGain.connect(destination);
    } else {
      source.connect(destination);
    }

    source.start(startAt);
    activeSources.push(source);

    const myEpoch = this.epoch;
    source.onended = () => {
      if (fadeGain) {
        try {
          fadeGain.disconnect();
        } catch {
          // Ignore
        }
      }
      const idx = activeSources.indexOf(source);
      if (idx !== -1) {
        activeSources.splice(idx, 1);
      }
      if (this.epoch === myEpoch && activeSources.length === 0 && this.pendingSamples === 0) {
        onIdle?.();
      }
    };

    onChunkScheduled?.({
      startAt,
      duration,
      sampleCount: totalSamples,
      wasRecovery,
    });
    return totalSamples;
  }
}
