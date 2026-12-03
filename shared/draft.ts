import { fold } from "./text";
import type { ConvState } from "./types";

/** Taslak analizi sabitleri (sunucu /api/health ile istemciye de bildirir). */
export const DRAFT_DEFAULTS = {
  debounceMs: 450,        // yazmayı bıraktıktan sonra beklenen süre
  minGapMs: 900,          // iki taslak çağrısı arası en az süre
  candidateMinConfidence: 0.7, // aday sayılmak için
  reuseMinConfidence: 0.8,     // gönderimde doğrudan yeniden kullanmak için
  cacheTtlMs: 60_000,
  timeoutMs: 2500,
};

/** Tek başına anlamlı konu sinyalleri (fold edilmiş). */
export const TOPIC_SIGNALS: Record<string, string> = {
  cv: "first_cv", ozgecmis: "first_cv", portfolyo: "first_cv", portfoy: "first_cv", staj: "first_cv",
  mulakat: "interview", beceri: "skills", kurs: "skills",
};

export type DraftSkip = "empty" | "punct" | "fragment";

/**
 * Taslak Jev'e gönderilmeye değer mi? Boş, yalnız noktalama ve "müla…" gibi yarım parçalar atlanır.
 * Tek kelimelik konu sinyalleri (CV, staj, mülakat) atlanmaz.
 */
export function draftSkipReason(text: string): DraftSkip | null {
  const t = text.trim();
  if (!t) return "empty";
  const f = fold(t).trim();
  if (!f) return "punct";
  const words = f.split(" ");
  if (words.length === 1 && !(f in TOPIC_SIGNALS) && f.length < 9) return "fragment";
  if (words.length === 1 && !(f in TOPIC_SIGNALS) && isTopicPrefix(f)) return "fragment";
  return null;
}

function isTopicPrefix(w: string): boolean {
  return w.length >= 2 && Object.keys(TOPIC_SIGNALS).some((k) => k !== w && k.startsWith(w));
}

export function topicSignal(text: string): string | undefined {
  const f = fold(text).trim();
  return f in TOPIC_SIGNALS ? f : undefined;
}

/** Konuşma bağlamının parmak izi: yalnızca kesinleşmiş durum. Taslak bunu değiştirmez. */
export function ctxSig(state: Pick<ConvState, "current" | "path" | "resume" | "anchor" | "dept" | "stage" | "seen"> | undefined): string {
  if (!state) return "start";
  return [state.current, state.anchor ?? "", state.resume ?? "", state.path.length, state.seen.length, state.dept ?? "", state.stage ?? ""].join("|");
}

export const normText = (t: string) => fold(t).trim();

export type DraftStatus = "skip" | "wait" | "topic" | "candidate";

export interface DraftRequest { session: string; version: number; text: string; state?: ConvState }
export interface DraftResponse {
  session: string; version: number; status: DraftStatus;
  clip_id?: string; category?: string; confidence: number; reason: string; fallback: boolean; latency_ms: number;
  source: "jev" | "local" | "prefilter" | "cache"; topic?: string; media?: { audio?: string; video?: string; voice?: string[] };
}
