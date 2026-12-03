import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { loadMedia, textHash, ttsFor } from "../server/media";
import { handleTurn } from "../server/turn";
import { getClip, CLIP_IDS } from "../shared/catalog";
import { fill } from "../shared/flow";
import { IDLE_LINES } from "../shared/idle";

const PUBLIC = join(__dirname, "..", "public");

describe("Onaylı medya keşfi", () => {
  it("klip kimliğiyle adlandırılan dosyaları bulur, katalog dışını ve olmayan yolları reddeder", () => {
    const d = mkdtempSync(join(tmpdir(), "m-"));
    mkdirSync(join(d, "clips", "audio"), { recursive: true }); mkdirSync(join(d, "clips", "video"), { recursive: true });
    writeFileSync(join(d, "clips", "audio", "GREET.mp3"), "x");
    writeFileSync(join(d, "clips", "audio", "UYDURMA.mp3"), "x");
    writeFileSync(join(d, "clips", "video", "INT_Q1.mp4"), "x");
    writeFileSync(join(d, "clips", "manifest.json"), JSON.stringify({ host: { name: "X", approved: false }, clips: { CV_BARE: { audio: "/clips/audio/yok.mp3" }, YOK: { audio: "/clips/audio/GREET.mp3" } } }));
    const m = loadMedia(d);
    expect(m.clips.GREET.audio).toBe("/clips/audio/GREET.mp3");
    expect(m.clips.INT_Q1.video).toBe("/clips/video/INT_Q1.mp4");
    expect(m.clips.UYDURMA).toBeUndefined(); expect(m.clips.YOK).toBeUndefined(); expect(m.clips.CV_BARE).toBeUndefined();
    expect(m.host.approved).toBe(false);
  });
  it("bozuk manifest uygulamayı düşürmez", () => {
    const d = mkdtempSync(join(tmpdir(), "m-")); mkdirSync(join(d, "clips"), { recursive: true });
    writeFileSync(join(d, "clips", "manifest.json"), "{bozuk");
    expect(() => loadMedia(d)).not.toThrow();
  });
});

describe("Sentetik ses seti (public/clips/tts)", () => {
  const m = loadMedia(PUBLIC);
  it("her klibin varsayılan altyazısı için ses ve bir bekleme döngüsü var (Yol B: ≥12 klip + 1 döngü)", () => {
    expect(m.tts).toBeTruthy(); expect(m.tts!.wait).toBe("/clips/tts/WAIT_LOOP.mp3");
    const missing = CLIP_IDS.filter((id) => !ttsFor(m.tts, [fill(getClip(id).say, {})]));
    expect(missing).toEqual([]);
    expect(CLIP_IDS.length).toBeGreaterThanOrEqual(12);
  });
  it("esprili bekleme repliklerinin her birinin sesi var", () => {
    expect(IDLE_LINES.length).toBeGreaterThanOrEqual(3);
    for (const l of IDLE_LINES) expect(ttsFor(m.tts, [l.say]), l.id).toBeTruthy();
  });
  it("altyazı sesle birebir aynı değilse ses çalınmaz (bayat ses koruması)", () => {
    expect(ttsFor(m.tts, ["Bu metin hiç seslendirilmedi."])).toBeUndefined();
    expect(textHash("a")).not.toBe(textHash("b"));
  });
  it("tur yanıtı, aşama doldurulmuş altyazının sesini taşır", async () => {
    const r = await handleTurn({ session: "s", seq: 1, input: { kind: "start" } }, { mode: "demo", minConfidence: 0.5, tts: m.tts });
    expect(r.clip.voice?.[0]).toMatch(/^\/clips\/tts\/GREET-[0-9a-f]{12}\.mp3$/);
  });
});
