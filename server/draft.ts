import { hasClip, categoryOf, getClip } from "../shared/catalog";
import { DRAFT_DEFAULTS, ctxSig, draftSkipReason, normText, topicSignal, TOPIC_SIGNALS, type DraftRequest, type DraftResponse, type DraftStatus } from "../shared/draft";
import { optionsFor, resolveShown } from "../shared/flow";
import { MIN_CONFIDENCE, localRoute } from "../shared/local-router";
import { looksLikeInjection } from "../shared/text";
import type { ConvState, Mode, Option } from "../shared/types";
import { DRAFT_INSTRUCTIONS, JevError, jevChoose, type JevClientConfig } from "./jev";
import { ttsFor, type Media, type TtsIndex } from "./media";
import { fill } from "../shared/flow";

export const DRAFT_WAIT = "DRAFT_WAIT";
export const DRAFT_TOPIC = "DRAFT_TOPIC";
const NOT_CANDIDATES = new Set(["CLARIFY", "OFFTOPIC", "SAFE", "GREET", "FALLBACK"]);

export interface DraftEntry { status: DraftStatus; chosen?: string; confidence: number; optionsSig: string; at: number; viaJev: boolean }

/** Oturum + kesinleşmiş bağlam + normalize metin anahtarıyla kısa ömürlü sonuç önbelleği. Metin saklanmaz, yalnızca özet anahtar. */
export class DraftStore {
  private m = new Map<string, DraftEntry>();
  constructor(private ttl = DRAFT_DEFAULTS.cacheTtlMs, private max = 300) {}
  key(session: string, state: ConvState | undefined, text: string) { return `${session}\u0001${ctxSig(state)}\u0001${normText(text)}`; }
  get(session: string, state: ConvState | undefined, text: string): DraftEntry | undefined {
    const k = this.key(session, state, text); const e = this.m.get(k);
    if (!e) return undefined;
    if (Date.now() - e.at > this.ttl) { this.m.delete(k); return undefined; }
    return e;
  }
  set(session: string, state: ConvState | undefined, text: string, e: DraftEntry) {
    if (this.m.size >= this.max) this.m.delete(this.m.keys().next().value as string);
    this.m.set(this.key(session, state, text), e);
  }
  dropSession(session: string) { for (const k of [...this.m.keys()]) if (k.startsWith(session + "\u0001")) this.m.delete(k); }
  get size() { return this.m.size; }
}

export interface Counters { draftJev: number; draftLocal: number; draftCacheHit: number; draftSkipped: number; finalJev: number; finalReuse: number }
const zero = (): Counters => ({ draftJev: 0, draftLocal: 0, draftCacheHit: 0, draftSkipped: 0, finalJev: 0, finalReuse: 0 });

/** Çağrı sayaçları (yalnızca sayılar; metin ya da anahtar içermez). */
export class Stats {
  total = zero();
  private per = new Map<string, Counters>();
  bump(session: string, k: keyof Counters) {
    this.total[k]++;
    if (!this.per.has(session)) { if (this.per.size > 200) this.per.delete(this.per.keys().next().value as string); this.per.set(session, zero()); }
    this.per.get(session)![k]++;
  }
  of(session: string): Counters { return this.per.get(session) ?? zero(); }
}

export const optionsSig = (opts: Option[]) => opts.map((o) => o.clip_id).sort().join(",");

export interface DraftDeps {
  mode: Mode; jev?: JevClientConfig; fetchImpl?: typeof fetch;
  drafts: DraftStore; stats: Stats; media?: Record<string, Media>; tts?: TtsIndex;
  candidateMinConfidence?: number; timeoutMs?: number;
}

const PSEUDO: Option[] = [
  { clip_id: DRAFT_WAIT, role: "meta", keywords: [], description: "Taslak yarım, belirsiz ya da hâlâ yazılıyor gibi; henüz cevap hazırlama" },
  { clip_id: DRAFT_TOPIC, role: "meta", keywords: [], description: "Konu belli (CV, staj, mülakat, beceri, alan seçimi) ama kullanıcı ayrıntı vermedi; hazır cevap seçme" },
];

function draftJevState(state: ConvState, text: string) {
  const cur = getClip(state.current);
  return {
    konusma_asamasi: cur.kind, son_sunucu_metni: cur.say.slice(0, 300), konu: cur.category,
    bolum: state.dept ?? "bilinmiyor", kariyer_asamasi: state.stage ?? "bilinmiyor",
    onceki_cevaplar: state.path.map((p) => `${getClip(p.q).short ?? p.q}: ${p.a}`),
    taslak: text,
  };
}

/** Kullanıcı daha göndermeden taslağı değerlendirir. Sohbet durumunu DEĞİŞTİRMEZ; yalnızca aday klip bildirir. */
export async function analyzeDraft(req: DraftRequest, state: ConvState, deps: DraftDeps): Promise<DraftResponse> {
  const t0 = performance.now();
  const done = (r: Omit<DraftResponse, "session" | "version" | "latency_ms">): DraftResponse =>
    ({ session: req.session, version: req.version, latency_ms: Math.round(performance.now() - t0), ...r });
  const text = req.text.trim().slice(0, 400);

  const skip = draftSkipReason(text);
  if (skip || looksLikeInjection(text)) {
    deps.stats.bump(req.session, "draftSkipped");
    return done({ status: "skip", confidence: 1, reason: `ön filtre: ${skip ?? "talimat benzeri metin"}`, fallback: false, source: "prefilter" });
  }
  const topic = topicSignal(text);
  if (topic) {
    deps.stats.bump(req.session, "draftSkipped");
    return done({ status: "topic", topic: TOPIC_SIGNALS[topic], confidence: 1, reason: `ön filtre: tek kelimelik konu sinyali «${topic}», ayrıntı bekleniyor`, fallback: false, source: "prefilter" });
  }

  const options = optionsFor(state);
  const sig = optionsSig(options);
  const hit = deps.drafts.get(req.session, state, text);
  if (hit && hit.optionsSig === sig) {
    deps.stats.bump(req.session, "draftCacheHit");
    return fromEntry(hit, "cache", "taslak önbelleği");
  }

  const minConf = deps.candidateMinConfidence ?? DRAFT_DEFAULTS.candidateMinConfidence;
  let entry: DraftEntry; let reason: string; let fallback = false;
  if (deps.mode === "jev" && deps.jev) {
    deps.stats.bump(req.session, "draftJev");
    try {
      const jev = { ...deps.jev, timeoutMs: Math.min(deps.jev.timeoutMs, deps.timeoutMs ?? DRAFT_DEFAULTS.timeoutMs) };
      const r = await jevChoose(jev, draftJevState(state, text), [...options, ...PSEUDO], deps.fetchImpl, DRAFT_INSTRUCTIONS);
      const conf = Number(r.confidence.toFixed(2));
      if (r.choice === DRAFT_TOPIC) { entry = { status: "topic", confidence: conf, optionsSig: sig, at: Date.now(), viaJev: true }; reason = `Jev taslak → konu belli, ayrıntı eksik (${conf})`; }
      else if (r.choice === DRAFT_WAIT || NOT_CANDIDATES.has(r.choice)) { entry = { status: "wait", confidence: conf, optionsSig: sig, at: Date.now(), viaJev: true }; reason = `Jev taslak → bekle (${r.choice})`; }
      else if (conf < minConf) { entry = { status: "wait", confidence: conf, optionsSig: sig, at: Date.now(), viaJev: true }; reason = `Jev taslak düşük güven (${conf} < ${minConf}); aday yok`; fallback = true; }
      else { entry = { status: "candidate", chosen: r.choice, confidence: conf, optionsSig: sig, at: Date.now(), viaJev: true }; reason = `Jev taslak → aday ${r.choice}`; }
    } catch (e) {
      const code = e instanceof JevError ? e.code : "network";
      return done({ status: "wait", confidence: 0, reason: `Jev taslak hatası (${code}); aday yok, normal gönderim çalışır`, fallback: true, source: "jev" });
    }
  } else {
    deps.stats.bump(req.session, "draftLocal");
    const l = localRoute(text, state, options);
    const ok = hasClip(l.clip_id) && !NOT_CANDIDATES.has(l.clip_id) && l.confidence >= MIN_CONFIDENCE;
    entry = { status: ok ? "candidate" : "wait", chosen: ok ? l.clip_id : undefined, confidence: l.confidence, optionsSig: sig, at: Date.now(), viaJev: false };
    reason = ok ? `yerel kural taslak → aday ${l.clip_id}` : "yerel kural taslak → bekle";
  }
  deps.drafts.set(req.session, state, text, entry);
  return fromEntry(entry, entry.viaJev ? "jev" : "local", reason, fallback);

  function fromEntry(e: DraftEntry, source: DraftResponse["source"], why: string, fb = false): DraftResponse {
    if (e.status === "candidate" && e.chosen) {
      const shown = resolveShown(state, e.chosen).shown;
      return done({ status: "candidate", clip_id: shown, category: categoryOf(shown), confidence: e.confidence, reason: why, fallback: fb, source, media: { ...deps.media?.[shown], voice: ttsFor(deps.tts, [fill(getClip(shown).say, state)]) } });
    }
    return done({ status: e.status, confidence: e.confidence, reason: why, fallback: fb, source });
  }
}
