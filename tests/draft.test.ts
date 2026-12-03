import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { startMockJev, type MockJev } from "../eval/mock-jev";
import { analyzeDraft, DraftStore, Stats, type DraftDeps } from "../server/draft";
import { handleTurn } from "../server/turn";
import { DraftManager } from "../src/draft";
import { draftSkipReason, topicSignal } from "../shared/draft";
import { initialState } from "../shared/flow";
import type { DraftResponse } from "../shared/draft";
import type { ConvState } from "../shared/types";

let mock: MockJev;
const st: ConvState = initialState();
let drafts: DraftStore, stats: Stats;
const deps = (): DraftDeps => ({ mode: "jev", jev: { apiKey: "k", baseUrl: mock.url, model: "jev-latest", timeoutMs: 600 }, drafts, stats });
const req = (text: string, version = 1, state: ConvState = st) => ({ session: "S", version, text, state });

beforeAll(async () => { mock = await startMockJev(); });
afterAll(async () => { await mock.close(); });
beforeEach(() => { mock.setBehavior("ok"); mock.calls.length = 0; drafts = new DraftStore(); stats = new Stats(); });

describe("ön filtre (Jev çağrılmaz)", () => {
  it.each(["", "   ", "???", "mü", "müla", "mülak"])("«%s» atlanır", async (t) => {
    const r = await analyzeDraft(req(t), st, deps());
    expect(r.status).toBe("skip"); expect(mock.calls.length).toBe(0);
  });
  it.each(["CV", "staj", "mülakat"])("«%s» konu sinyali: ayrıntı bekler, hazır cevap yok", async (t) => {
    const r = await analyzeDraft(req(t), st, deps());
    expect(r.status).toBe("topic"); expect(r.clip_id).toBeUndefined(); expect(mock.calls.length).toBe(0);
    expect(topicSignal(t)).toBeTruthy(); expect(draftSkipReason(t)).toBeNull();
  });
});

describe("Jev ile taslak", () => {
  it("geçerli aday: katalogda ve geçerli seçeneklerde", async () => {
    mock.setPick((_s, keys) => keys.find((k) => k === "INT_Q1") ?? keys[0]);
    const r = await analyzeDraft(req("Mülakatta kendimi nasıl tanıtayım?"), st, deps());
    expect(r.status).toBe("candidate"); expect(r.clip_id).toBe("INT_Q1"); expect(r.source).toBe("jev");
    expect(mock.calls[0].body.state.taslak).toBe("Mülakatta kendimi nasıl tanıtayım?");
    expect(Object.keys(mock.calls[0].body.questions.next_step.criteria)).toContain("DRAFT_WAIT");
  });
  it("geçersiz klip aday olmaz", async () => {
    mock.setBehavior("invalid_clip");
    const r = await analyzeDraft(req("Mülakatta kendimi nasıl tanıtayım?"), st, deps());
    expect(r.status).toBe("wait"); expect(r.clip_id).toBeUndefined();
  });
  it("düşük güven aday olmaz", async () => {
    mock.setBehavior("low_conf");
    const r = await analyzeDraft(req("Mülakatta kendimi nasıl tanıtayım?"), st, deps());
    expect(r.clip_id).toBeUndefined(); expect(r.status).not.toBe("candidate");
  });
  it.each(["http500", "timeout", "badjson", "auth401"] as const)("%s: aday yok, hata yutulur", async (b) => {
    mock.setBehavior(b);
    const r = await analyzeDraft(req("Mülakatta kendimi nasıl tanıtayım?"), st, deps());
    expect(r.status).toBe("wait"); expect(r.fallback).toBe(true);
  });
  it("aynı metin + bağlam ikinci kez Jev'i çağırmaz (önbellek)", async () => {
    await analyzeDraft(req("Mülakatta kendimi nasıl tanıtayım?"), st, deps());
    const r = await analyzeDraft(req("mülakatta  kendimi nasıl tanıtayım?", 2), st, deps());
    expect(mock.calls.length).toBe(1); expect(r.source).toBe("cache"); expect(stats.total.draftCacheHit).toBe(1);
  });
  it("bağlam değişince önbellek geçersiz", async () => {
    await analyzeDraft(req("Mülakatta kendimi nasıl tanıtayım?"), st, deps());
    await analyzeDraft(req("Mülakatta kendimi nasıl tanıtayım?"), st, deps()); // cache
    const other: ConvState = { ...st, current: "CV_Q1", seen: ["CV_Q1"] };
    await analyzeDraft(req("Mülakatta kendimi nasıl tanıtayım?", 3, other), other, deps());
    expect(mock.calls.length).toBe(2);
  });
  it("taslak sohbet durumunu ve oturum önbelleği dışında hiçbir şeyi değiştirmez", async () => {
    const copy = JSON.stringify(st);
    await analyzeDraft(req("Mülakatta kendimi nasıl tanıtayım?"), st, deps());
    expect(JSON.stringify(st)).toBe(copy);
  });
});

describe("Gönderimde taslak sonucunu yeniden kullanma", () => {
  const turnDeps = () => ({ ...deps(), minConfidence: 0.5 });
  const final = (text: string, state = st) => handleTurn({ session: "S", seq: 1, state, input: { kind: "text", text } }, turnDeps());
  beforeEach(() => { mock.setPick((_s, keys) => keys.find((k) => k === "INT_Q1") ?? keys[0]); });

  it("aynı metin: gönderimde ek Jev çağrısı yok", async () => {
    await analyzeDraft(req("Mülakatta kendimi nasıl tanıtayım?"), st, deps());
    const r = await final("Mülakatta kendimi nasıl tanıtayım?");
    expect(mock.calls.length).toBe(1); expect(r.source).toBe("draft_cache"); expect(r.clip.id).toBe("INT_Q1");
    expect(stats.total.finalReuse).toBe(1);
  });
  it("son anda değişen metin (CV → portföy): hazır aday kullanılmaz, normal Jev akışı", async () => {
    mock.setPick((_s, keys) => keys.find((k) => k === "CV_Q1") ?? keys[0]);
    await analyzeDraft(req("CV hazırlıyorum, ne yazayım?"), st, deps());
    mock.setPick((_s, keys) => keys.find((k) => k === "INT_Q1") ?? keys[0]);
    const r = await final("Portföy hazırlıyorum, ne yazayım?");
    expect(mock.calls.length).toBe(2); expect(r.source).not.toBe("draft_cache");
  });
  it("başka oturumun taslağı yeniden kullanılmaz", async () => {
    await analyzeDraft(req("Mülakatta kendimi nasıl tanıtayım?"), st, deps());
    await handleTurn({ session: "OTHER", seq: 1, state: st, input: { kind: "text", text: "Mülakatta kendimi nasıl tanıtayım?" } }, turnDeps());
    expect(mock.calls.length).toBe(2);
  });
  it("yeniden başlatma sonrası önbellek düşer", async () => {
    await analyzeDraft(req("Mülakatta kendimi nasıl tanıtayım?"), st, deps());
    drafts.dropSession("S");
    await final("Mülakatta kendimi nasıl tanıtayım?");
    expect(mock.calls.length).toBe(2);
  });
});

/* — İstemci: DraftManager sıra/silme/sıfırlama — */
describe("DraftManager", () => {
  let now = 0;
  const res = (session: string, version: number, clip: string): DraftResponse =>
    ({ session, version, status: "candidate", clip_id: clip, confidence: 0.9, reason: "t", fallback: false, latency_ms: 1, source: "jev" });
  const setup = (post: (r: any, s: AbortSignal) => Promise<DraftResponse>) => {
    const ui: any[] = []; const ctx = { session: "A", state: undefined as ConvState | undefined };
    const m = new DraftManager({ post, getCtx: () => ctx, onChange: (u) => ui.push(u), now: () => now });
    return { m, ui, ctx };
  };
  beforeEach(() => { vi.useFakeTimers(); now = 0; });
  const tick = async (ms: number) => { now += ms; await vi.advanceTimersByTimeAsync(ms); };

  it("her tuşta yerel dinleme; 450 ms duraksamadan önce istek yok", async () => {
    const post = vi.fn(async (r: any) => res(r.session, r.version, "INT_Q1"));
    const { m } = setup(post);
    m.input("Mülakatta kendimi"); await tick(300); m.input("Mülakatta kendimi nasıl"); await tick(300);
    expect(post).not.toHaveBeenCalled(); expect(m.current.status).toBe("listening");
    await tick(200); expect(post).toHaveBeenCalledTimes(1);
  });
  it("parça «müla» ve «???» için istek yok", async () => {
    const post = vi.fn(async (r: any) => res(r.session, r.version, "X"));
    const { m } = setup(post);
    for (const t of ["mü", "müla", "???", ""]) { m.input(t); await tick(600); }
    expect(post).not.toHaveBeenCalled();
  });
  it("mü → müla → tam cümle: yalnızca tam cümle için tek istek", async () => {
    const post = vi.fn(async (r: any) => res(r.session, r.version, "INT_Q1"));
    const { m } = setup(post);
    m.input("mü"); await tick(100); m.input("müla"); await tick(100); m.input("Mülakatta kendimi nasıl tanıtayım?"); await tick(500);
    expect(post).toHaveBeenCalledTimes(1); expect(post.mock.calls[0][0].text).toBe("Mülakatta kendimi nasıl tanıtayım?");
    expect(m.current.status).toBe("ready");
  });
  it("silip yeniden yazma: geç gelen eski mülakat yanıtı yok sayılır", async () => {
    const resolvers: Array<(r: DraftResponse) => void> = [];
    const post = vi.fn((r: any, _s: AbortSignal) => new Promise<DraftResponse>((ok) => resolvers.push(() => ok(res(r.session, r.version, r.text.startsWith("Mül") ? "INT_Q1" : "CV_Q1")))));
    const { m } = setup(post);
    m.input("Mülakatta kendimi nasıl tanıtayım?"); await tick(500);          // istek 1 uçuşta
    m.input(""); expect(m.current.candidate).toBeUndefined();               // hepsi silindi
    m.input("CV'me ne yazayım?"); await tick(1000);                          // istek 2
    expect(post).toHaveBeenCalledTimes(2);
    resolvers[1](undefined as any); await tick(0);                           // yeni yanıt
    expect(m.candidate?.clip_id).toBe("CV_Q1");
    resolvers[0](undefined as any); await tick(0);                           // eski yanıt sonradan gelir
    expect(m.candidate?.clip_id).toBe("CV_Q1");
    expect(post.mock.calls[0][1].aborted).toBe(true);
  });
  it("ters sırada gelen iki yanıt: yalnızca güncel sürüm uygulanır", async () => {
    const rs: Array<() => void> = [];
    const post = vi.fn((r: any) => new Promise<DraftResponse>((ok) => rs.push(() => ok(res(r.session, r.version, r.text.includes("CV") ? "CV_Q1" : "INT_Q1")))));
    const { m } = setup(post);
    m.input("Mülakatta kendimi nasıl tanıtayım?"); await tick(500);
    m.input("CV'me ne yazayım?"); await tick(1000);
    rs[1](); await tick(0); rs[0](); await tick(0);
    expect(m.candidate?.clip_id).toBe("CV_Q1");
  });
  it("silinince bekleyen zamanlayıcı ve aday temizlenir", async () => {
    const post = vi.fn(async (r: any) => res(r.session, r.version, "INT_Q1"));
    const { m } = setup(post);
    m.input("Mülakatta kendimi nasıl tanıtayım?"); await tick(500); expect(m.candidate).toBeTruthy();
    m.input(""); expect(m.candidate).toBeUndefined(); await tick(2000); expect(post).toHaveBeenCalledTimes(1);
  });
  it("oturum değişirse (yeniden başlat) eski yanıt uygulanmaz", async () => {
    let rel!: () => void;
    const post = vi.fn((r: any) => new Promise<DraftResponse>((ok) => { rel = () => ok(res(r.session, r.version, "INT_Q1")); }));
    const { m, ctx } = setup(post);
    m.input("Mülakatta kendimi nasıl tanıtayım?"); await tick(500);
    ctx.session = "B"; m.cancel(); rel(); await tick(0);
    expect(m.candidate).toBeUndefined();
  });
  it("bağlam (kesinleşmiş durum) değişirse yanıt uygulanmaz", async () => {
    let rel!: () => void;
    const post = vi.fn((r: any) => new Promise<DraftResponse>((ok) => { rel = () => ok(res(r.session, r.version, "INT_Q1")); }));
    const { m, ctx } = setup(post);
    m.input("Mülakatta kendimi nasıl tanıtayım?"); await tick(500);
    ctx.state = { ...initialState(), current: "CV_Q1", seen: ["CV_Q1"] }; rel(); await tick(0);
    expect(m.candidate).toBeUndefined();
  });
  it("art arda çağrılar arasında en az 900 ms", async () => {
    const post = vi.fn(async (r: any) => res(r.session, r.version, "INT_Q1"));
    const { m } = setup(post);
    m.input("Mülakatta kendimi nasıl tanıtayım?"); await tick(460); expect(post).toHaveBeenCalledTimes(1);
    m.input("Mülakatta kendimi nasıl tanıtayım şimdi?"); await tick(460); expect(post).toHaveBeenCalledTimes(1);
    await tick(600); expect(post).toHaveBeenCalledTimes(2);
  });
  it("analiz kapalıyken istek yok; yerel dinleme sürer", async () => {
    const post = vi.fn(async (r: any) => res(r.session, r.version, "INT_Q1"));
    const { m } = setup(post); m.setEnabled(false);
    m.input("Mülakatta kendimi nasıl tanıtayım?"); await tick(2000);
    expect(post).not.toHaveBeenCalled(); expect(m.current.status).toBe("off");
  });
  it("istek zaman aşımı/hata: dinlemeye döner, takılmaz", async () => {
    const post = vi.fn(async () => { throw new Error("x"); });
    const { m } = setup(post); m.input("Mülakatta kendimi nasıl tanıtayım?"); await tick(500);
    expect(m.current.status).toBe("listening");
  });
});
