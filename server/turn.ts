import { RESUME_PREFIX, resumeText, categoryOf, getClip, hasClip } from "../shared/catalog";
import { activeQuestion, basedOn, branchTarget, buttonsFor, fill, initialState, nextState, optionsFor, resolveShown } from "../shared/flow";
import { localRoute } from "../shared/local-router";
import { detectDept, detectStage, isPureBranchToken, looksLikeInjection } from "../shared/text";
import type { Action, Branch, ConvState, Mode, Option, Source, TurnRequest, TurnResponse } from "../shared/types";
import { DRAFT_DEFAULTS } from "../shared/draft";
import { JevError, jevChoose, type JevClientConfig } from "./jev";
import { optionsSig, type DraftStore, type Stats } from "./draft";
import { ttsFor, type Media, type TtsIndex } from "./media";
import type { LlmConfig } from "./llm";

export interface TurnDeps {
  mode: Mode;
  jev?: JevClientConfig;
  minConfidence: number;
  fetchImpl?: typeof fetch;
  /** Onaylı ses/video medyası (public/clips). */
  media?: Record<string, Media>;
  tts?: TtsIndex;
  /** İsteğe bağlı kişisel not üreticisi (OpenAI uyumlu). Yoksa not eklenmez. */
  llm?: LlmConfig;
  /** Taslak sonucu önbelleği ve sayaçlar (isteğe bağlı). */
  drafts?: DraftStore;
  stats?: Stats;
  reuseMinConfidence?: number;
}

const MAX_TEXT = 400;

/** İstemciden gelen durumu doğrular; bozuksa yeni konuşma başlatır. */
export function sanitizeState(s: unknown): ConvState {
  const x = s as Partial<ConvState> | undefined;
  if (!x || typeof x.current !== "string" || !hasClip(x.current) || !Array.isArray(x.path) || !Array.isArray(x.seen)) return initialState();
  const dept = ["hukuk", "psikoloji", "tasarim", "edebiyat", "isletme", "muhendislik", "diger"].includes(x.dept as string) ? x.dept : undefined;
  const stage = ["ogrenci", "mezun", "calisan"].includes(x.stage as string) ? x.stage : undefined;
  return {
    current: x.current,
    anchor: x.anchor && hasClip(x.anchor) ? x.anchor : undefined,
    pending: x.pending && hasClip(x.pending) ? x.pending : undefined,
    resume: x.resume && hasClip(x.resume) && (getClip(x.resume).kind === "question" || !!getClip(x.resume).next) ? x.resume : undefined,
    dept: dept as ConvState["dept"], stage: stage as ConvState["stage"],
    path: x.path.filter((p) => p && hasClip(p.q) && ["yes", "no", "unsure"].includes(p.a)).slice(-6),
    seen: x.seen.filter((id) => typeof id === "string" && hasClip(id)).slice(-60),
  };
}

interface Decision { chosen: string; via?: Branch; confidence: number; reason: string; fallback: boolean; source: Source }

function jevState(state: ConvState, text: string) {
  const cur = getClip(state.current);
  return {
    konusma_asamasi: cur.kind,
    son_sunucu_metni: cur.say.slice(0, 300),
    konu: cur.category,
    bolum: state.dept ?? "bilinmiyor",
    kariyer_asamasi: state.stage ?? "bilinmiyor",
    onceki_cevaplar: state.path.map((p) => `${getClip(p.q).short ?? p.q}: ${p.a}`),
    kullanici_mesaji: text,
  };
}

async function decideText(text: string, state: ConvState, deps: TurnDeps, session: string): Promise<Decision> {
  const options = optionsFor(state);
  const byId = new Map(options.map((o) => [o.clip_id, o]));
  const viaOf = (id: string): Branch | undefined => byId.get(id)?.branch;

  if (looksLikeInjection(text)) {
    return { chosen: "SAFE", confidence: 1, reason: "ön filtre: talimat değiştirme/gizli bilgi isteği", fallback: true, source: "prefilter" };
  }
  if (activeQuestion(state)) {
    const tok = isPureBranchToken(text);
    const target = tok && branchTarget(state, tok);
    if (tok && target) return { chosen: target, via: tok, confidence: 1, reason: `ön filtre: yalın «${tok}» cevabı`, fallback: false, source: "prefilter" };
  }

  if (deps.mode === "jev" && deps.jev) {
    // Taslak analizi aynı metin, aynı kesinleşmiş bağlam ve aynı geçerli seçeneklerle güvenli bir aday bulduysa Jev'i tekrar çağırma.
    const hit = deps.drafts?.get(session, state, text);
    const reuseMin = deps.reuseMinConfidence ?? DRAFT_DEFAULTS.reuseMinConfidence;
    if (hit && hit.viaJev && hit.status === "candidate" && hit.chosen && hit.confidence >= reuseMin && hit.optionsSig === optionsSig(options) && byId.has(hit.chosen)) {
      deps.stats?.bump(session, "finalReuse");
      return { chosen: hit.chosen, via: viaOf(hit.chosen), confidence: hit.confidence, reason: `Jev taslak sonucu yeniden kullanıldı → ${hit.chosen}`, fallback: false, source: "draft_cache" };
    }
    deps.stats?.bump(session, "finalJev");
    try {
      const r = await jevChoose(deps.jev, jevState(state, text), options, deps.fetchImpl);
      const conf = Number(r.confidence.toFixed(2));
      if (conf < deps.minConfidence) {
        return { chosen: "CLARIFY", confidence: conf, reason: `Jev belirsiz (confidence ${conf} < ${deps.minConfidence}); en olası: ${r.choice}`, fallback: true, source: "jev" };
      }
      const fb = ["CLARIFY", "OFFTOPIC", "SAFE"].includes(r.choice);
      return { chosen: r.choice, via: viaOf(r.choice), confidence: conf, reason: `Jev choice → ${r.choice} (${r.model})`, fallback: fb, source: "jev" };
    } catch (e) {
      const code = e instanceof JevError ? e.code : "network";
      const l = localRoute(text, state, options);
      const chosen = l.clip_id === "CLARIFY" ? "FALLBACK" : l.clip_id;
      return { chosen, via: viaOf(chosen), confidence: l.confidence, reason: `Jev hatası (${code}) → yerel yedek: ${l.reason}`, fallback: true, source: "local" };
    }
  }
  const l = localRoute(text, state, options);
  return { chosen: l.clip_id, via: viaOf(l.clip_id), confidence: l.confidence, reason: l.reason, fallback: l.fallback, source: "local" };
}

function actionDecision(action: Action, state: ConvState): Decision | { error: string } {
  const ok = (chosen: string, via?: Branch): Decision => ({ chosen, via, confidence: 1, reason: "düğme: doğrudan dal", fallback: false, source: "button" });
  const cur = getClip(state.current);
  switch (action.type) {
    case "branch": {
      const t = branchTarget(state, action.branch);
      return t ? ok(t, action.branch) : { error: "bu durumda evet/hayır düğmesi geçersiz" };
    }
    case "goto": {
      const valid = optionsFor(state).some((o) => o.clip_id === action.clip) ||
        buttonsFor(state).some((b) => b.action.type === "goto" && b.action.clip === action.clip);
      if (!valid || !hasClip(action.clip)) return { error: "geçersiz hedef" };
      return ok(action.clip);
    }
    case "stage": return cur.kind === "greeting" ? ok("STAGE_ACK") : { error: "aşama yalnızca karşılamada seçilir" };
    case "dept": return cur.kind === "dept" ? ok(state.pending ?? "CV_Q1") : { error: "bölüm şu an sorulmuyor" };
  }
}

function build(req: TurnRequest, state: ConvState, shownId: string, d: Decision, t0: number, deps: TurnDeps, pending?: string): TurnResponse {
  const clip = getClip(shownId);
  const st = nextState(state, shownId, d.via, pending);
  const nextIds = buttonsFor(st).map((b) => (b.action.type === "goto" ? b.action.clip : b.action.type === "branch" ? branchTarget(st, b.action.branch) : undefined));
  const base = st.resume && clip.sayResume ? clip.sayResume : clip.say;
  const parts = [fill(base, st), ...(st.resume ? [RESUME_PREFIX, fill(resumeText(st.resume), st)] : [])];
  const preload = nextIds.flatMap((id) => (id ? [deps.media?.[id]?.video, deps.media?.[id]?.audio] : [])).filter((v): v is string => !!v);
  for (const id of nextIds) { const v = id && ttsFor(deps.tts, [fill(getClip(id).say, st)]); if (v) preload.push(...v); }
  return {
    session: req.session, seq: req.seq, mode: deps.mode, source: d.source,
    route: {
      clip_id: shownId, category: categoryOf(shownId), confidence: d.confidence, reason: d.reason, fallback: d.fallback,
      latency_ms: Math.round(performance.now() - t0),
    },
    clip: { id: clip.id, kind: clip.kind, title: clip.title, say: parts.join(" "), card: clip.card ? fillCard(clip.card, st) : undefined,
      video: deps.media?.[clip.id]?.video, audio: deps.media?.[clip.id]?.audio, voice: ttsFor(deps.tts, parts) },
    basedOn: basedOn(st, clip),
    buttons: buttonsFor(st),
    state: st,
    preload,
  };
}

function fillCard(c: NonNullable<ReturnType<typeof getClip>["card"]>, st: ConvState) {
  return {
    daily: c.daily && fill(c.daily, st), task: c.task && fill(c.task, st), steps: c.steps?.map((s) => fill(s, st)),
    contacts: c.contacts && fill(c.contacts, st), message: c.message && fill(c.message, st),
  };
}

export async function handleTurn(req: TurnRequest, deps: TurnDeps): Promise<TurnResponse> {
  const t0 = performance.now();
  if (req.input.kind === "start") {
    return build(req, initialState(), "GREET", { chosen: "GREET", confidence: 1, reason: "yeni konuşma", fallback: false, source: "system" }, t0, deps);
  }
  let state = sanitizeState(req.state);

  let d: Decision;
  let leadOk = false;
  if (req.input.kind === "action") {
    const r = actionDecision(req.input.action, state);
    if ("error" in r) {
      return build(req, { ...state, current: state.current }, state.current, { chosen: state.current, confidence: 1, reason: `eylem yok sayıldı: ${r.error}`, fallback: false, source: "system" }, t0, deps, state.pending);
    }
    d = r;
    if (req.input.action.type === "stage") state = { ...state, stage: req.input.action.stage };
    if (req.input.action.type === "dept") state = { ...state, dept: req.input.action.dept };
  } else {
    const text = req.input.text.trim().slice(0, MAX_TEXT);
    if (!text) {
      return build(req, state, "CLARIFY", { chosen: "CLARIFY", confidence: 1, reason: "boş mesaj", fallback: true, source: "system" }, t0, deps);
    }
    const dept = detectDept(text), stage = detectStage(text);
    if (!looksLikeInjection(text)) state = { ...state, dept: state.dept ?? dept, stage: state.stage ?? stage };
    if (getClip(state.current).kind === "dept" && (dept || text.split(/\s+/).length <= 3)) {
      state = { ...state, dept: dept ?? "diger" };
      d = { chosen: state.pending ?? "CV_Q1", confidence: 1, reason: `ön filtre: bölüm «${state.dept}»`, fallback: false, source: "prefilter" };
    } else {
      leadOk = !!deps.llm && !looksLikeInjection(text) && text.split(/\s+/).length >= 2;
      d = await decideText(text, state, deps, req.session);
    }
  }

  const r = resolveShown(state, d.chosen);
  const reason = r.note ? `${d.reason}; ${r.note}` : d.reason;
  const out = await build(req, state, r.shown, { ...d, reason }, t0, deps, r.pending);
  // Kişisel not cevabı geciktirmez: istemci ayrıca /api/lead ister. Güvenlik/konu dışı/hata klibinde istenmez.
  if (leadOk && !["SAFE", "OFFTOPIC", "FALLBACK", "GREET"].includes(r.shown)) out.lead_pending = true;
  return out;
}

export function allowedOptions(state: ConvState): Option[] { return optionsFor(state); }
