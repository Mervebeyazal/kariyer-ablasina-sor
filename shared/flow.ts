import { CATALOG, DEPT_EXAMPLE, STAGE_TIME, getClip } from "./catalog";
import type { Branch, Button, Clip, ConvState, Dept, Option, Stage } from "./types";

export const ENTRY_IDS = ["D_R_Q1", "D_P_Q1", "D_M_Q1", "D_CLARIFY", "CMP_Q1", "CV_Q1", "INT_Q1", "SK_Q1"] as const;
/** Her durumda açılabilen doğrudan klipler: tek kelimelik konu soruları ve kısa cevaplar. */
export const DIRECT_IDS = ["CV_BARE", "STAJ_BARE", "INT_BARE", "CV_A_EXP", "CV_A_EDIT", "APP_A_NOREPLY", "FIELD_A_SWITCH"] as const;
const DIRECT_KW: Record<string, string[]> = {
  CV_A_EXP: ["eski staj", "stajimi", "staj aramiyorum", "cv de", "cv ye", "deneyimimi anlat"],
  CV_A_EDIT: ["mevcut cv", "cv mi duzenle", "cvmi duzenle", "cv yi duzenle", "duzenliyorum", "duzeltmek"],
  APP_A_NOREPLY: ["geri donus", "donus yok", "donus gelmiyor", "cevap gelmiyor", "cevap vermiyor", "ses yok", "cagirmadi", "elendim"],
  FIELD_A_SWITCH: ["alan degis", "alanimi degis", "baska alana", "baska bir alana", "sektor degis", "gecis yap", "kariyer degis"],
};
const META_IDS = ["THANKS", "CLARIFY", "OFFTOPIC", "SAFE", "GREET"] as const;
/** Bölüm sorusu gerektiren akışlar: kasıtlı boş. Kullanıcıyı CV/mülakat sorusundan önce bölümle oyalamayız. */
const NEEDS_DEPT = new Set<string>(); // bölüm sorulmaz; metinde geçerse örnekler uyarlanır, yoksa genel örnek kullanılır

const FOLLOW_KW = {
  how: ["nasil", "nereden basla", "adim", "yapayim", "baslayayim", "yapacagim", "nasil yapa", "anlatayim", "yazayim ki"],
  who: ["kime", "kimle", "kimi ", "kimden", "kimin", "yazayim", "mesaj", "ulas", "tanidik", "konusayim", "sorayim", "fikir almak", "tavsiye"],
  alt: ["baska", "alternatif", "diger", "farkli", "baska bir yon", "baska secenek", "olmadi"],
};
const BRANCH_DESC: Record<Branch, string> = {
  yes: "Kullanıcı soruya olumlu yanıt verir (evet, hoşuma gidiyor, var gibi)",
  no: "Kullanıcı soruya olumsuz yanıt verir (hayır, yok, hoşlanmıyorum gibi)",
  unsure: "Kullanıcı kararsızdır (emin değilim, bilmiyorum, belki gibi)",
};

export const initialState = (): ConvState => ({ current: "GREET", path: [], seen: ["GREET"] });

const RESUMABLE = new Set(["CLARIFY", "OFFTOPIC", "SAFE", "FALLBACK"]);
export function isResumable(id: string): boolean { return RESUMABLE.has(id); }

/** Cevap beklenen aktif soru: şu anki klip ya da netleştirme sonrası geri dönülecek soru. */
export function activeQuestion(state: ConvState): Clip | undefined {
  const cur = getClip(state.current);
  if (cur.kind === "question" || (cur.kind === "answer" && cur.next)) return cur;
  if (state.resume) return getClip(state.resume);
  return undefined;
}

export function isEntry(id: string): boolean { return (ENTRY_IDS as readonly string[]).includes(id) || (DIRECT_IDS as readonly string[]).includes(id); }
export function needsDept(id: string): boolean { return NEEDS_DEPT.has(id); }

function opt(c: Clip, role: Option["role"], keywords: string[], description = c.describe, branch?: Branch): Option {
  return { clip_id: c.id, description, keywords, role, branch };
}

/** Bu durumda geçerli olan seçenekler. Jev'e yalnızca bunlar gönderilir. */
export function optionsFor(state: ConvState): Option[] {
  const out = new Map<string, Option>();
  const put = (o: Option) => { if (!out.has(o.clip_id)) out.set(o.clip_id, o); };

  const q = activeQuestion(state);
  if (q?.next) {
    for (const b of ["yes", "no", "unsure"] as const) {
      const t = q.next[b]; if (!t) continue;
      const tc = getClip(t);
      const m = q.means?.[b];
      const d = `${m ? m.d : BRANCH_DESC[b]} → ${tc.kind === "answer" ? "öneri: " + tc.title : tc.kind === "question" ? "sonraki soru" : tc.title ?? "devam"}`;
      put({ ...opt(tc, "branch", m?.kw ?? [], d.slice(0, 250), b), lexWeight: q.kind === "answer" ? 0.5 : 1 });
    }
  }
  const anchorId = state.anchor;
  if (anchorId) {
    const a = getClip(anchorId);
    if (a.how) put(opt(getClip(a.how), "followup", FOLLOW_KW.how));
    if (a.who) put(opt(getClip(a.who), "followup", FOLLOW_KW.who));
    if (a.alt) put(opt(getClip(a.alt), "followup", FOLLOW_KW.alt, `Kullanıcı başka bir yön/alternatif ister → ${getClip(a.alt).title ?? "sonraki soru"}`));
  }
  for (const id of ENTRY_IDS) { const c = getClip(id); put(opt(c, "entry", c.keywords ?? [])); }
  for (const id of DIRECT_IDS) { const c = getClip(id); put(opt(c, "entry", c.keywords ?? DIRECT_KW[id] ?? [])); }
  for (const id of META_IDS) { const c = getClip(id); put(opt(c, "meta", c.keywords ?? [])); }
  return [...out.values()];
}

export function branchTarget(state: ConvState, b: Branch): string | undefined {
  return activeQuestion(state)?.next?.[b];
}

/** Seçilen kliple gerçekte gösterilecek klibi belirler (bölüm sorusu, tekrar). */
export function resolveShown(state: ConvState, chosen: string): { shown: string; pending?: string; note?: string } {
  if (needsDept(chosen) && !state.dept) return { shown: "ASK_DEPT", pending: chosen, note: "bölüm bilinmiyor, tek takip sorusu" };
  const c = getClip(chosen);
  if (c.kind === "followup" && state.seen.includes(chosen)) return { shown: "REPEAT", note: "aynı takip tekrar istendi" };
  return { shown: chosen };
}

/** Yeni konuşma durumunu üretir. */
export function nextState(state: ConvState, shownId: string, via?: Branch, pending?: string): ConvState {
  const clip = getClip(shownId);
  let path = state.path;
  const activeQ = activeQuestion(state);
  if (via && activeQ) path = [...path, { q: activeQ.id, a: via }];
  else if (isEntry(shownId) || shownId === "GREET") path = [];
  let anchor: ConvState["anchor"];
  if (clip.kind === "answer") anchor = clip.id;
  else if (clip.kind === "followup") anchor = clip.anchor ?? state.anchor;
  else if (clip.kind === "question" && clip.category === "meta") anchor = state.anchor; // engel sorusu öneriyi unutmaz
  else if (clip.kind === "repeat" || clip.kind === "thanks") anchor = state.anchor;
  if (shownId === "GREET") return { current: "GREET", path: [], seen: ["GREET"], dept: undefined, stage: undefined };
  let seen = [...state.seen, shownId].slice(-60);
  if (clip.kind === "answer") seen = seen.filter((id) => id !== clip.how && id !== clip.who);
  const resume = isResumable(shownId) ? activeQ?.id : undefined;
  return { ...state, current: shownId, anchor, pending, resume, path, seen };
}

export function fill(text: string, state: Pick<ConvState, "dept" | "stage">): string {
  const ex = DEPT_EXAMPLE[state.dept ?? "diger"];
  return text
    .replaceAll("{zaman}", STAGE_TIME[state.stage ?? "none"])
    .replaceAll("{ornek}", ex.ornek)
    .replaceAll("{soruornek}", ex.soru);
}

export function basedOn(state: ConvState, clip: Clip): string | undefined {
  if (clip.kind !== "answer" && clip.kind !== "followup") return undefined;
  if (state.path.length === 0) return undefined;
  const lab: Record<Branch, string> = { yes: "Evet", no: "Hayır", unsure: "Emin değilim" };
  return state.path.slice(-2).map((p) => { const q = getClip(p.q); return `«${q.short ?? p.q}» → ${q.labels?.[p.a] ?? lab[p.a]}`; }).join(" · ");
}

const TOPICS: Button[] = [
  { label: "Yönümü bulmak istiyorum", action: { type: "goto", clip: "D_CLARIFY" } },
  { label: "CV ve portföy", action: { type: "goto", clip: "CV_Q1" } },
  { label: "Mülakat hazırlığı", action: { type: "goto", clip: "INT_Q1" } },
  { label: "Beceri geliştirme", action: { type: "goto", clip: "SK_Q1" } },
];

export function buttonsFor(state: ConvState): Button[] {
  const clip = getClip(state.current);
  const kind = state.resume && isResumable(clip.id) ? "question" : clip.kind;
  const q = activeQuestion(state);
  if (q && (kind === "question" || kind === "answer")) {
    const lab = { yes: "Evet", no: "Hayır", unsure: "Emin değilim", ...q.labels };
    const b: Button[] = (["yes", "no", "unsure"] as const).filter((x) => q.next?.[x]).map((x) => ({ label: lab[x], action: { type: "branch", branch: x } as const }));
    if (q.kind === "answer" && q.alt) b.push({ label: "Başka bir seçenek göster", action: { type: "goto", clip: q.alt } });
    return b;
  }
  switch (kind) {
    case "greeting":
      return [
        { label: "Öğrenciyim", action: { type: "stage", stage: "ogrenci" } },
        { label: "Yeni mezunum", action: { type: "stage", stage: "mezun" } },
        { label: "Çalışıyorum", action: { type: "stage", stage: "calisan" } },
      ];
    case "dept":
      return (Object.keys(DEPT_EXAMPLE) as Dept[]).map((d) => ({ label: DEPT_LABELS[d], action: { type: "dept", dept: d } as const }));
    case "answer":
    case "followup":
    case "repeat":
    case "thanks": {
      const a = state.anchor ? getClip(state.anchor) : undefined;
      if (!a) return TOPICS;
      const b: Button[] = [];
      if (a.how && !state.seen.includes(a.how)) b.push({ label: "Peki nasıl yapacağım?", action: { type: "goto", clip: a.how } });
      if (a.who && !state.seen.includes(a.who)) b.push({ label: "Bunu denemek için kime yazayım?", action: { type: "goto", clip: a.who } });
      if (a.alt) b.push({ label: "Başka bir seçenek göster", action: { type: "goto", clip: a.alt } });
      return b.length ? b : TOPICS;
    }
    default:
      if (clip.id === "CV_BARE") return [
        { label: "Yeni CV hazırlıyorum", action: { type: "goto", clip: "CV_Q1" } },
        { label: "Mevcut CV'mi düzenliyorum", action: { type: "goto", clip: "CV_A_EDIT" } },
      ];
      if (clip.id === "STAJ_BARE") return [
        { label: "Staj arıyorum", action: { type: "goto", clip: "CV_Q1" } },
        { label: "Yaptığım stajı anlatmak istiyorum", action: { type: "goto", clip: "CV_A_EXP" } },
      ];
      if (clip.id === "INT_BARE") return [
        { label: "Kendimi tanıtmak", action: { type: "goto", clip: "INT_A_INTRO" } },
        { label: "Zor sorular", action: { type: "goto", clip: "INT_A_STAR" } },
        { label: "Baştan hazırlanalım", action: { type: "goto", clip: "INT_Q1" } },
      ];
      if (clip.id === "D_CLARIFY") {
        return [
          { label: "İnsanlarla çalışmak", action: { type: "goto", clip: "D_P_Q1" } },
          { label: "Araştırıp öğrenmek", action: { type: "goto", clip: "D_R_Q1" } },
          { label: "Bir şey üretmek", action: { type: "goto", clip: "D_M_Q1" } },
          { label: "İki alanı karşılaştır", action: { type: "goto", clip: "CMP_Q1" } },
        ];
      }
      return TOPICS;
  }
}

export const DEPT_LABELS: Record<Dept, string> = {
  hukuk: "Hukuk", psikoloji: "Psikoloji", tasarim: "Tasarım", edebiyat: "Edebiyat / Tarih",
  isletme: "İşletme", muhendislik: "Mühendislik", diger: "Diğer",
};

export function stageOf(s: Stage | undefined) { return s; }
export { CATALOG };
