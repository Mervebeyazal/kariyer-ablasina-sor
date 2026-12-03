import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

/** Bağımlılıksız küçük .env okuyucu (Windows'ta Node sürümünden bağımsız çalışsın diye). */
export interface DotEnvResult { path: string; found: boolean; keys: string[] }

/** .env'i proje kökünden okur (komutun çalıştığı klasörden bağımsız). BOM/UTF-16 ve CRLF'e dayanıklıdır. */
export function loadDotEnv(path?: string): DotEnvResult {
  const file = path ?? fileURLToPath(new URL("../.env", import.meta.url));
  if (!existsSync(file)) return { path: file, found: false, keys: [] };
  const buf = readFileSync(file);
  const utf16 = (buf[0] === 0xff && buf[1] === 0xfe);
  const text = (utf16 ? buf.toString("utf16le") : buf.toString("utf8")).replace(/^\uFEFF/, "");
  const keys: string[] = [];
  for (const line of text.split(/\r?\n/)) {
    const m = line.match(/^\s*(?:export\s+)?([A-Za-z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (!m) continue;
    const [, k, raw] = m;
    const v = raw.replace(/^(['"])(.*)\1$/, "$2").trim();
    if (!v) continue;
    keys.push(k);
    if (!process.env[k]) process.env[k] = v;
  }
  return { path: file, found: true, keys };
}

export interface AppConfig {
  mode: "jev" | "demo";
  apiKey?: string;
  baseUrl: string;
  model: string;
  timeoutMs: number;
  minConfidence: number;
  port: number;
  /** İsteğe bağlı kişisel not modeli (LLM_API_KEY + LLM_MODEL ikisi de doluysa). */
  llm?: { apiKey: string; baseUrl: string; model: string; timeoutMs: number };
}

export function readConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const key = (env.TYPESAFE_API_KEY ?? "").trim();
  const num = (v: string | undefined, d: number) => { const n = Number(v); return Number.isFinite(n) && n > 0 ? n : d; };
  return {
    mode: key ? "jev" : "demo",
    apiKey: key || undefined,
    baseUrl: (env.JEV_BASE_URL || "https://api.typesafe.ai").replace(/\/+$/, ""),
    model: env.JEV_MODEL || "jev-latest",
    timeoutMs: num(env.JEV_TIMEOUT_MS, 2200),
    minConfidence: num(env.JEV_MIN_CONFIDENCE, 0.5),
    port: num(env.PORT, 8787),
    llm: (env.LLM_API_KEY ?? "").trim() && (env.LLM_MODEL ?? "").trim()
      ? { apiKey: env.LLM_API_KEY!.trim(), baseUrl: (env.LLM_BASE_URL || "https://openrouter.ai/api/v1").replace(/\/+$/, ""), model: env.LLM_MODEL!.trim(), timeoutMs: num(env.LLM_TIMEOUT_MS, 6000) }
      : undefined,
  };
}
