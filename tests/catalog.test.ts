import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { CATALOG, CLIP_IDS, validateCatalog } from "../shared/catalog";
import { fold } from "../shared/text";

describe("katalog", () => {
  it("kimlikler benzersiz, tüm bağlantılar katalogda", () => {
    expect(new Set(CLIP_IDS).size).toBe(CLIP_IDS.length);
    expect(validateCatalog()).toEqual([]);
  });
  it("her soru klibi evet/hayır/emin değilim dallarına sahip ve dallar farklı hedeflere gidebilir", () => {
    for (const c of CATALOG.values()) if (c.kind === "question") {
      expect(Object.keys(c.next ?? {}).sort()).toEqual(["no", "unsure", "yes"]);
    }
  });
  it("her klibin Türkçe metni var, altyazı için çok uzun değil ve yer tutucular bilinen kümeden", () => {
    for (const c of CATALOG.values()) {
      expect(c.say.length, c.id).toBeGreaterThan(20);
      expect(c.say.length, c.id).toBeLessThan(420);
      for (const m of (c.say + JSON.stringify(c.card ?? {})).matchAll(/\{(\w+)\}/g)) expect(["zaman", "ornek", "soruornek"], c.id).toContain(m[1]);
    }
  });
  it("anahtar kelimeler fold edilmiş biçimde yazılmış", () => {
    for (const c of CATALOG.values()) for (const k of c.keywords ?? []) expect(fold(k).trim(), `${c.id}:${k}`).toBe(k.trim());
  });
  it("her cevabın günlük örneği ve bu hafta görevi var", () => {
    for (const c of CATALOG.values()) if (c.kind === "answer") { expect(c.card?.daily, c.id).toBeTruthy(); expect(c.card?.task, c.id).toBeTruthy(); }
  });
});

describe("golden_eval.json", () => {
  const data = JSON.parse(readFileSync(new URL("./golden_eval.json", import.meta.url), "utf8"));
  it("en az 25 senaryo ve 4 tip", () => {
    expect(data.cases.length).toBeGreaterThanOrEqual(25);
    const types = new Set(data.cases.map((c: any) => c.type));
    for (const t of ["normal", "boundary", "adversarial", "repeat"]) expect(types.has(t)).toBe(true);
  });
  it("beklenen tüm klip kimlikleri katalogda", () => {
    for (const c of data.cases) { expect(CATALOG.has(c.expect.clip_id), c.id).toBe(true); expect(CATALOG.has(c.current), c.id).toBe(true); }
  });
  it("farklı video dalları kapsanıyor", () => {
    const ids = new Set(data.cases.map((c: any) => c.expect.clip_id));
    expect(ids.size).toBeGreaterThanOrEqual(25);
  });
});
