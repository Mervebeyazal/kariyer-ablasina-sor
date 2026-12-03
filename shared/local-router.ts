import { fold, lexicon } from "./text";
import type { ConvState, Option } from "./types";

export interface RouteResult { clip_id: string; confidence: number; reason: string; fallback: boolean }

/** Bu eşiğin altındaki seçimler netleştirme sorusuna düşer. */
export const MIN_CONFIDENCE = 0.5;

const WEIGHT: Record<string, number> = { D_CLARIFY: 0.6, THANKS: 1.5, OFFTOPIC: 2, SAFE: 2, GREET: 1 };

function kwHits(f: string, kws: string[]): string[] {
  const hits: string[] = [];
  for (const kw of kws) {
    const w = kw.trim();
    if (!w) continue;
    const ok = w.length <= 3 ? f.includes(` ${w} `) : f.includes(w);
    if (ok) hits.push(w);
  }
  return hits;
}

/** Yerel kural modu: sözlük + anahtar kelime puanlaması. Jev değildir. */
export function localRoute(text: string, state: ConvState, options: Option[]): RouteResult {
  const f = fold(text);
  const lex = lexicon(text);
  const scored = options.map((o, i) => {
    let score = 0;
    let why = "";
    if (o.role === "branch" && o.branch) {
      const hints = kwHits(f, o.keywords);
      score = lex[o.branch] * 1.5 * (o.lexWeight ?? 1) + hints.length * 1.5;
      if (hints.length) why = `cevap ipucu «${hints.slice(0, 3).join(", ")}»`;
      else if (score) why = `${o.branch === "yes" ? "olumlu" : o.branch === "no" ? "olumsuz" : "kararsız"} ifade`;
    } else {
      const hits = kwHits(f, o.keywords);
      score = hits.length * (WEIGHT[o.clip_id] ?? 1);
      if (o.clip_id.endsWith("_BARE")) score = f.trim().split(" ").length <= 2 ? hits.length * 3 : 0; // yalnız tek kelimelik konu
      if (o.clip_id === "CMP_Q1" && / \w+ (mi|mu) \w+ (mi|mu)( |$)/.test(f)) { score += 2; hits.push("X mi Y mi"); }
      if (hits.length) why = `anahtar «${hits.slice(0, 3).join(", ")}»`;
    }
    return { o, score, why, i };
  });
  // Aktif soruya verilmiş bir cevap varsa tek kelimelik konu klipleri onu bölmez ("mülakatım yarın" → süre sorusunun cevabı).
  if (scored.some((x) => x.o.role === "branch" && x.score > 0)) for (const x of scored) if (x.o.clip_id.endsWith("_BARE")) x.score = 0;
  scored.sort((a, b) => b.score - a.score || a.i - b.i);
  const top = scored[0];
  // D_CLARIFY genel "yön arıyorum" kovasıdır; özel bir konu eşleştiğinde rakip sayılmaz.
  const second = scored.slice(1).find((x) => !(x.o.clip_id === "D_CLARIFY" && top?.o.role === "entry"));
  if (!top || top.score <= 0) {
    return { clip_id: "CLARIFY", confidence: 0.3, reason: "yerel kural: eşleşme yok, açıklama istendi", fallback: true };
  }
  const confidence = Math.min(0.95, Math.max(0.3, top.score / (top.score + (second?.score ?? 0) + 0.6)));
  if (confidence < MIN_CONFIDENCE) {
    return { clip_id: "CLARIFY", confidence: Number(confidence.toFixed(2)), reason: `yerel kural: «${top.o.clip_id}» ile «${second?.o.clip_id}» yakın puan aldı, açıklama istendi`, fallback: true };
  }
  return { clip_id: top.o.clip_id, confidence: Number(confidence.toFixed(2)), reason: `yerel kural: ${top.why}`, fallback: top.o.clip_id === "CLARIFY" || top.o.clip_id === "OFFTOPIC" || top.o.clip_id === "SAFE" };
}
