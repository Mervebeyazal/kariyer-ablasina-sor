/** Gerçek Jev ile taslak + gönderim akışını ölçer. Kullanım: TYPESAFE_API_KEY ayarlıyken `npm run live-check`. Metin loglanmaz, yalnızca sonuç özeti yazılır. */
import { loadDotEnv, readConfig } from "../server/env";
import { analyzeDraft, DraftStore, Stats } from "../server/draft";
import { handleTurn } from "../server/turn";
import { initialState } from "../shared/flow";

loadDotEnv(); const cfg = readConfig();
if (!cfg.apiKey) { console.log("TYPESAFE_API_KEY yok: canlı doğrulama çalıştırılamadı."); process.exit(2); }
const jev = { apiKey: cfg.apiKey, baseUrl: cfg.baseUrl, model: cfg.model, timeoutMs: cfg.timeoutMs };
const drafts = new DraftStore(); const stats = new Stats();
const deps = { mode: "jev" as const, jev, minConfidence: cfg.minConfidence, drafts, stats };
const st = initialState();
const cases = ["Mülakatta kendimi nasıl tanıtayım?", "CV'me ne yazayım?", "Staj aramıyorum. Eski stajımı CV'de nasıl anlatayım?", "Başvuru yaptım ama dönüş gelmiyor"];
(async () => {
  for (const t of cases) {
    const d = await analyzeDraft({ session: "live", version: 1, text: t, state: st }, st, deps);
    const f = await handleTurn({ session: "live", seq: 1, state: st, input: { kind: "text", text: t } }, deps);
    console.log(`taslak: ${d.status}/${d.clip_id ?? "-"} ${d.confidence} ${d.latency_ms}ms | gönderim: ${f.clip.id} kaynak=${f.source} ${f.route.latency_ms}ms`);
  }
  console.log("Jev çağrıları:", JSON.stringify(stats.of("live")));
})();
