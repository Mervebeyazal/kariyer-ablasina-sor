import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";

/**
 * TypeSafe Jev API taklidi (SADECE test için). İsteği resmi şemaya göre doğrular ve
 * `pick` fonksiyonunun döndürdüğü seçeneği yanıt şemasına koyar. Gerçek Jev değildir;
 * bu taklit üzerinden ölçülen doğruluk Jev doğruluğu sayılmaz.
 */
export type MockBehavior = "ok" | "invalid_clip" | "low_conf" | "http500" | "timeout" | "badjson" | "rate429_once" | "rate429_always" | "auth401" | "no_answer";

export interface MockJev {
  url: string;
  close: () => Promise<void>;
  calls: { apiKey: string | null; body: any }[];
  setBehavior: (b: MockBehavior) => void;
  setPick: (fn: (state: any, keys: string[]) => string) => void;
}

export async function startMockJev(): Promise<MockJev> {
  let behavior: MockBehavior = "ok";
  let pick: (state: any, keys: string[]) => string = (_s, keys) => keys[0];
  let n429 = 0;
  const calls: MockJev["calls"] = [];
  const server: Server = createServer((req, res) => {
    let raw = "";
    req.on("data", (c) => (raw += c));
    req.on("end", () => {
      const json = (code: number, body: unknown) => { res.writeHead(code, { "Content-Type": "application/json" }); res.end(JSON.stringify(body)); };
      if (req.method !== "POST" || req.url !== "/v1/systemone") return json(404, { detail: "not found" });
      const auth = req.headers.authorization ?? null;
      let body: any;
      try { body = JSON.parse(raw); } catch { return json(400, { detail: "invalid json" }); }
      calls.push({ apiKey: auth, body });
      if (behavior === "auth401" || !auth?.startsWith("Bearer ")) return json(401, { detail: "unauthorized" });
      const q = body?.questions?.next_step;
      const keys = q?.criteria ? Object.keys(q.criteria) : [];
      if (typeof body.model !== "string" || body.state === undefined || q?.type !== "choice" || keys.length < 1 || keys.length > 255) {
        return json(422, { detail: [{ loc: ["body"], msg: "validation failed", type: "value_error" }] });
      }
      if (behavior === "http500") return json(500, { detail: "boom" });
      if (behavior === "timeout") return; // yanıt verme
      if (behavior === "badjson") { res.writeHead(200); return res.end("{not json"); }
      if (behavior === "rate429_always") return json(429, { detail: "rate" });
      if (behavior === "rate429_once" && n429++ === 0) return json(429, { detail: "rate" });
      if (behavior === "no_answer") return json(200, { model: "jev-1.14.0", answers: {}, usage: { input_tokens: 1, output_tokens: 1 } });
      let choice = pick(body.state, keys);
      let confidence = 0.92;
      if (behavior === "invalid_clip") choice = "GIZLI_KLIP_99";
      if (behavior === "low_conf") confidence = 0.31;
      const probabilities = Object.fromEntries(keys.map((k) => [k, k === choice ? confidence : (1 - confidence) / Math.max(1, keys.length - 1)]));
      json(200, { model: "jev-1.14.0", answers: { next_step: { type: "choice", choice, confidence, probabilities } }, usage: { input_tokens: 400, output_tokens: 10 } });
    });
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const port = (server.address() as AddressInfo).port;
  return {
    url: `http://127.0.0.1:${port}`, calls,
    setBehavior: (b) => { behavior = b; n429 = 0; },
    setPick: (fn) => { pick = fn; },
    close: () => new Promise((r) => { server.closeAllConnections?.(); server.close(() => r()); }),
  };
}
