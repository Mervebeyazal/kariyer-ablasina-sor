import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { extname, join, parse } from "node:path";
import { hasClip } from "../shared/catalog";

export interface Media { audio?: string; video?: string }
export interface HostInfo { name?: string; approved: boolean }
/** Sentetik ses: altyazı metninin özeti → dosya. Ses yalnızca altyazıyla birebir aynı metni okuyorsa çalınır. */
export interface TtsIndex { voice: string; files: Record<string, string>; wait?: string }
export interface MediaIndex { clips: Record<string, Media>; host: HostInfo; tts?: TtsIndex }

export const textHash = (t: string) => createHash("sha1").update(t, "utf8").digest("hex").slice(0, 12);

/** Verilen altyazı parçalarının tamamı için sentetik ses varsa sırayla URL listesi, yoksa undefined. */
export function ttsFor(tts: TtsIndex | undefined, parts: string[]): string[] | undefined {
  if (!tts) return undefined;
  const urls = parts.map((p) => tts.files[textHash(p)]);
  return urls.every(Boolean) ? (urls as string[]) : undefined;
}

const AUDIO = new Set([".mp3", ".ogg", ".wav", ".m4a"]);
const VIDEO = new Set([".mp4", ".webm"]);

/**
 * Onaylı medya keşfi. Üç kaynak, ilkinden sonrakine doğru üzerine yazılır:
 *   1) public/clips/audio/<KLIP_ID>.mp3|ogg|wav|m4a   2) public/clips/video/<KLIP_ID>.mp4|webm
 *   3) public/clips/manifest.json  ({ host?, clips: { "<KLIP_ID>": { audio?, video? } } } ya da eski düz biçim)
 * Yalnızca katalogdaki kimlikler ve diskte var olan /clips/... yolları kabul edilir.
 */
export function loadMedia(publicDir: string): MediaIndex {
  const out: Record<string, Media> = {};
  const exists = (url: string) => url.startsWith("/clips/") && !url.includes("..") && existsSync(join(publicDir, url));
  const scan = (sub: "audio" | "video", exts: Set<string>) => {
    const dir = join(publicDir, "clips", sub);
    if (!existsSync(dir)) return;
    for (const f of readdirSync(dir)) {
      const { name, ext } = parse(f);
      if (exts.has(ext.toLowerCase()) && hasClip(name)) (out[name] ??= {})[sub] = `/clips/${sub}/${f}`;
    }
  };
  scan("audio", AUDIO); scan("video", VIDEO);

  let host: HostInfo = { approved: false };
  const mp = join(publicDir, "clips", "manifest.json");
  if (existsSync(mp)) {
    try {
      const m = JSON.parse(readFileSync(mp, "utf8")) as Record<string, any>;
      const table: Record<string, any> = m.clips && typeof m.clips === "object" ? m.clips : m;
      if (m.host && typeof m.host === "object") host = { name: typeof m.host.name === "string" ? m.host.name : undefined, approved: m.host.approved === true };
      for (const [id, v] of Object.entries(table)) {
        if (id === "host" || !hasClip(id)) continue;
        const entry: Media = typeof v === "string" ? (VIDEO.has(extname(v).toLowerCase()) ? { video: v } : { audio: v }) : { audio: v?.audio, video: v?.video };
        for (const k of ["audio", "video"] as const) if (entry[k] && exists(entry[k]!)) (out[id] ??= {})[k] = entry[k];
      }
    } catch { /* bozuk manifest yok sayılır; altyazıyla devam */ }
  }
  let tts: TtsIndex | undefined;
  const tp = join(publicDir, "clips", "tts", "tts.json");
  if (existsSync(tp)) {
    try {
      const t = JSON.parse(readFileSync(tp, "utf8"));
      const files: Record<string, string> = {};
      for (const [h, f] of Object.entries<string>(t.files ?? {})) if (/^[\w-]+\.mp3$/.test(f) && existsSync(join(publicDir, "clips", "tts", f))) files[h] = `/clips/tts/${f}`;
      tts = { voice: String(t.voice ?? "Sentetik demo sesi"), files, wait: existsSync(join(publicDir, "clips", "tts", "WAIT_LOOP.mp3")) ? "/clips/tts/WAIT_LOOP.mp3" : undefined };
    } catch { /* yok say: tarayıcı demo sesi ya da altyazı */ }
  }
  return { clips: out, host, tts };
}
