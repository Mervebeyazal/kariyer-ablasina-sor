/** Ses üretimi için her klibin olası tüm altyazı varyantlarını (bölüm × aşama doldurmaları) JSON olarak yazar. */
import { writeFileSync } from "node:fs";
import { CLIP_IDS, DEPT_EXAMPLE, RESUME_PREFIX, STAGE_TIME, TRY_ASK, getClip } from "../shared/catalog";
import { fill } from "../shared/flow";
import { IDLE_LINES } from "../shared/idle";
import type { Dept, Stage } from "../shared/types";
const depts = [undefined, ...Object.keys(DEPT_EXAMPLE)] as (Dept | undefined)[];
const stages = [undefined, ...Object.keys(STAGE_TIME).filter((s) => s !== "none")] as (Stage | undefined)[];
const out: { id: string; text: string }[] = [];
for (const id of CLIP_IDS) {
  const seen = new Set<string>();
  for (const dept of depts) for (const stage of stages) {
    for (const src of [getClip(id).say, getClip(id).sayResume].filter(Boolean) as string[]) {
      const text = fill(src, { dept, stage });
      if (!seen.has(text)) { seen.add(text); out.push({ id, text }); }
    }
  }
}
out.push({ id: "RESUME", text: RESUME_PREFIX });
out.push({ id: "TRY", text: TRY_ASK });
for (const l of IDLE_LINES) out.push({ id: l.id, text: l.say });
writeFileSync(process.argv[2] ?? "clip-texts.json", JSON.stringify(out, null, 1));
console.log(`${CLIP_IDS.length} klip, ${out.length} metin varyantı yazıldı`);
