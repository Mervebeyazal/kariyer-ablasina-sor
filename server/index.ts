import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { existsSync, readFileSync, statSync } from "node:fs";
import { extname, join, normalize, resolve } from "node:path";
import { hasClip } from "../shared/catalog";
import type { TurnRequest } from "../shared/types";
import { loadDotEnv, readConfig } from "./env";
import { fileURLToPath } from "node:url";
import { handleTurn, sanitizeState, type TurnDeps } from "./turn";
import { DraftStore, Stats, analyzeDraft, type DraftDeps } from "./draft";
import { loadMedia, ttsFor } from "./media";
import { personalLead } from "./llm";
import { looksLikeInjection } from "../shared/text";
import { IDLE_LINES, IDLE_DELAYS_MS } from "../shared/idle";
import { DRAFT_DEFAULTS } from "../shared/draft";

const envInfo = loadDotEnv();
const cfg = readConfig();
const ROOT = fileURLToPath(new URL("..", import.meta.url));
const DIST = join(ROOT, "dist");
const PUBLIC = join(ROOT, "public");

const mediaIndex = loadMedia(PUBLIC);
const drafts = new DraftStore();
const stats = new Stats();

const deps: TurnDeps & DraftDeps = {
  mode: cfg.mode,
  jev: cfg.apiKey ? { apiKey: cfg.apiKey, baseUrl: cfg.baseUrl, model: cfg.model, timeoutMs: cfg.timeoutMs } : undefined,
  minConfidence: cfg.minConfidence,
  media: mediaIndex.clips, tts: mediaIndex.tts, drafts, stats, llm: cfg.llm,
};

const MIME: Record<string, string> = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8", ".svg": "image/svg+xml", ".mp4": "video/mp4", ".webm": "video/webm",
  ".png": "image/png", ".jpg": "image/jpeg", ".ico": "image/x-icon", ".txt": "text/plain; charset=utf-8",
};

function send(res: ServerResponse, code: number, body: string | Buffer, type = "application/json; charset=utf-8") {
  res.writeHead(code, { "Content-Type": type, "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" });
  res.end(body);
}

async function readBody(req: IncomingMessage, limit = 16_000): Promise<string> {
  let size = 0; const chunks: Buffer[] = [];
  for await (const c of req) { size += (c as Buffer).length; if (size > limit) throw new Error("too_large"); chunks.push(c as Buffer); }
  return Buffer.concat(chunks).toString("utf8");
}

function validRequest(b: any): b is TurnRequest {
  return b && typeof b.session === "string" && b.session.length < 80 && Number.isInteger(b.seq) &&
    b.input && ["start", "text", "action"].includes(b.input.kind) && (b.input.kind !== "text" || typeof b.input.text === "string");
}

function serveStatic(urlPath: string, res: ServerResponse) {
  const rel = normalize(decodeURIComponent(urlPath.split("?")[0])).replace(/^([/\\])+/, "");
  for (const base of [DIST, PUBLIC]) {
    const file = resolve(base, rel || "index.html");
    if (!file.startsWith(base)) continue;
    if (existsSync(file) && statSync(file).isFile()) {
      return send(res, 200, readFileSync(file), MIME[extname(file)] ?? "application/octet-stream");
    }
  }
  const index = join(DIST, "index.html");
  if (existsSync(index)) return send(res, 200, readFileSync(index), MIME[".html"]);
  send(res, 503, "Önce `npm run build` çalıştırın.", "text/plain; charset=utf-8");
}

const server = createServer(async (req, res) => {
  try {
    const url = req.url ?? "/";
    if (url.startsWith("/api/health")) {
      return send(res, 200, JSON.stringify({
        ok: true, mode: cfg.mode, model: cfg.mode === "jev" ? cfg.model : null, media: Object.keys(mediaIndex.clips).length,
        host: mediaIndex.host, voice: mediaIndex.tts ? { label: mediaIndex.tts.voice, files: Object.keys(mediaIndex.tts.files).length, wait: mediaIndex.tts.wait ?? null } : null, draft: { ...DRAFT_DEFAULTS }, llm: cfg.llm ? { model: cfg.llm.model } : null,
        idle: { delays: IDLE_DELAYS_MS, lines: IDLE_LINES.map((l) => ({ ...l, voice: ttsFor(mediaIndex.tts, [l.say]) })) },
      }));
    }
    if (url.startsWith("/api/stats")) {
      const sid = new URL(url, "http://x").searchParams.get("session");
      return send(res, 200, JSON.stringify({ total: stats.total, session: sid ? stats.of(sid) : undefined, cache_size: drafts.size }));
    }
    if (url.startsWith("/api/lead") && req.method === "POST") {
      let body: any;
      try { body = JSON.parse(await readBody(req)); } catch { return send(res, 400, JSON.stringify({ error: "geçersiz istek" })); }
      if (!cfg.llm) return send(res, 200, JSON.stringify({ seq: body?.seq, error: "kapalı" }));
      if (typeof body?.text !== "string" || typeof body?.question !== "string" || !Number.isInteger(body?.seq) || body.text.length > 400 || body.question.length > 600 || looksLikeInjection(body.text)) {
        return send(res, 422, JSON.stringify({ error: "istek şeması geçersiz" }));
      }
      const r = await personalLead(cfg.llm, body.question, body.text);
      console.log(`[not] ${r.text ? "geldi" : `yok (${r.error})`} ${r.latency_ms}ms`); // kullanıcı metni loglanmaz
      return send(res, 200, JSON.stringify({ seq: body.seq, text: r.text, model: cfg.llm.model, latency_ms: r.latency_ms, error: r.error }));
    }
    if (url.startsWith("/api/draft") && req.method === "POST") {
      let body: any;
      try { body = JSON.parse(await readBody(req)); } catch { return send(res, 400, JSON.stringify({ error: "geçersiz istek" })); }
      if (!body || typeof body.session !== "string" || body.session.length > 80 || !Number.isInteger(body.version) || typeof body.text !== "string") {
        return send(res, 422, JSON.stringify({ error: "istek şeması geçersiz" }));
      }
      const out = await analyzeDraft(body, sanitizeState(body.state), deps);
      console.log(`[draft] mode=${cfg.mode} status=${out.status} source=${out.source} ${out.latency_ms}ms${out.fallback ? ` neden=${out.reason}` : ""}`); // taslak metni asla loglanmaz
      return send(res, 200, JSON.stringify(out));
    }
    if (url.startsWith("/api/turn") && req.method === "POST") {
      let body: unknown;
      try { body = JSON.parse(await readBody(req)); } catch { return send(res, 400, JSON.stringify({ error: "geçersiz istek" })); }
      if (!validRequest(body)) return send(res, 422, JSON.stringify({ error: "istek şeması geçersiz" }));
      const out = await handleTurn(body, deps);
      console.log(`[turn] mode=${out.mode} source=${out.source} clip=${out.route.clip_id} conf=${out.route.confidence} fb=${out.route.fallback} ${out.route.latency_ms}ms${out.lead_pending ? " not=istenecek" : ""}`);
      return send(res, 200, JSON.stringify(out));
    }
    if (req.method === "GET" || req.method === "HEAD") return serveStatic(url, res);
    send(res, 405, JSON.stringify({ error: "yöntem desteklenmiyor" }));
  } catch (e) {
    console.error("[server]", (e as Error).message);
    send(res, 500, JSON.stringify({ error: "sunucu hatası" }));
  }
});

server.on("error", (e: NodeJS.ErrnoException) => {
  if (e.code === "EADDRINUSE") {
    console.error(`Port ${cfg.port} kullanımda: büyük ihtimalle uygulama başka bir terminalde zaten açık.\n` +
      `Çözüm: o terminalde Ctrl + C ile durdur ya da PowerShell'de şunu çalıştır:\n` +
      `  Stop-Process -Id (Get-NetTCPConnection -LocalPort ${cfg.port}).OwningProcess -Force\n` +
      `Ya da .env içinde PORT=8788 yazıp http://localhost:8788 adresini kullan.`);
    process.exit(1);
  }
  throw e;
});

server.listen(cfg.port, () => {
  const label = cfg.mode === "jev" ? `JEV MODU (model ${cfg.model})` : "DEMO MODU: yerel kurallar, Jev çağrılmıyor (TYPESAFE_API_KEY yok)";
  console.log(`.env: ${envInfo.found ? `bulundu (${envInfo.path}); dolu anahtarlar: ${envInfo.keys.join(", ") || "yok"}` : `BULUNAMADI, beklenen yer: ${envInfo.path}`}`);
  console.log(`Kariyer Ablasına Sor · Konsept demo · http://localhost:${cfg.port}\n${label}`);
  console.log(cfg.llm ? `Kişisel not: açık (${cfg.llm.model})` : "Kişisel not: kapalı (LLM_API_KEY + LLM_MODEL yok)");
});
