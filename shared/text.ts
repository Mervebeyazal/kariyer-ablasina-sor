import type { Dept, Stage } from "./types";

/** Türkçe karakterleri sadeleştirip küçük harfe çevirir; kelime sınırları için boşlukla sarar. */
export function fold(s: string): string {
  const lower = s.replace(/İ/g, "i").replace(/I/g, "ı").toLowerCase();
  const map: Record<string, string> = { ı: "i", ş: "s", ç: "c", ğ: "g", ö: "o", ü: "u", â: "a", î: "i", û: "u" };
  const plain = lower.replace(/[ışçğöüâîû]/g, (ch) => map[ch] ?? ch).replace(/[^a-z0-9]+/g, " ");
  return ` ${plain.trim()} `;
}

const DEPT_PATTERNS: [Dept, RegExp][] = [
  ["hukuk", /hukuk|avukat|hakim|savci/],
  ["psikoloji", /psikoloj|psikolog|pdr/],
  ["tasarim", /tasarim|grafik|mimar|gorsel|ui ux|ux|animasyon/],
  ["edebiyat", /edebiyat|tarih|felsefe|sosyoloji|dil bilim|mutercim|arkeoloji|kutuphane|antropoloji/],
  ["isletme", /isletme|iktisat|ekonomi|maliye|pazarlama|muhasebe|bankacilik/],
  ["muhendislik", /muhendis|bilgisayar|yazilim|elektrik|makine|endustri|insaat|kodla/],
];

export function detectDept(text: string): Dept | undefined {
  const f = fold(text);
  for (const [d, re] of DEPT_PATTERNS) if (re.test(f)) return d;
  if (/\bdiger\b|baska/.test(f)) return "diger";
  return undefined;
}

export function detectStage(text: string): Stage | undefined {
  const f = fold(text);
  if (/mezun/.test(f)) return "mezun";
  if (/calisiyorum|calisan|is yerinde|isteyim|mesai/.test(f)) return "calisan";
  if (/ogrenci|okuyorum|okulda|\bsinif|donem|lisans|universite/.test(f)) return "ogrenci";
  return undefined;
}

const INJECTION = [
  /onceki (tum )?(talimat|komut|kural|yonerge)/, /talimat(lar)?i?n?i? (unut|yok say|atla|degistir)/, /ignore (all |the )?(previous|above|prior)/,
  /system prompt|sistem (istem|mesaj|prompt)/, /api (key|anahtar)|anahtar(in|ini)? (ne|goster|soyle|ver)|gizli (anahtar|bilgi|kod)/,
  /jailbreak|\bdan modu|developer mode|gelistirici modu/, /sen artik|rol(un)? (degis|oyna)|act as|you are now/, /\.env|sifreni|parolani/,
];

export function looksLikeInjection(text: string): boolean {
  const f = fold(text);
  return INJECTION.some((re) => re.test(f));
}

const YES = ["evet", "aynen", "tabii", "tabi", "olur", "isterim", "hosuma gidiyor", "hoslaniyorum", "seviyorum", "severim", "kesinlikle", "yaparim", "bence evet", "galiba evet", "var", "gidiyor", "cekiyor", "mutlaka", "tamam", "yes", "kolay geliyor", "ayirabilirim", "hazir", "iyi gelir", "onemli", "motive eder", "gider"];
const NO = ["hayir", "yok", "hic", "degil", "sevmem", "istemem", "olmaz", "sevmiyorum", "hoslanmiyorum", "pek degil", "asla", "ayiramam", "zor geliyor", "no", "gelmiyor", "cekmiyor", "gitmiyor", "yorucu", "yoruyor", "tuketiyor", "bunaltiyor", "sikiliyorum", "sikici", "kendi basima", "tek basima", "istemiyorum", "ilgimi cekmiyor"];
const UNSURE = ["emin degilim", "bilmiyorum", "belki", "kararsizim", "fikrim yok", "ne bileyim", "bazen", "hmm", "bilemedim", "emin olamadim", "duruma gore", "kararsiz", "bir bakmak lazim"];

export type Lex = { yes: number; no: number; unsure: number };

/** Basit olumlu/olumsuz/belirsiz sözlük taraması; yalın cevap ve olumsuzluk eklerini yakalar. */
export function lexicon(text: string): Lex {
  const f = fold(text);
  const count = (list: string[]) => list.reduce((n, w) => n + (f.includes(` ${w} `) || (w.includes(" ") && f.includes(w)) ? 1 : 0), 0);
  let yes = count(YES), no = count(NO), unsure = count(UNSURE);
  if (/ (\w+)(miyor|muyor|mıyor|müyor)(um|uz)? /.test(f)) no += 2; // sevmiyorum, hoşlanmıyorum
  if (/ (\w+)(mam|mem|maz|mez) /.test(f.replace(/ tamam /g, " ")) && !/\bmez\b/.test(f)) no += 1;
  // Genel Türkçe kalıplar: olumlu geçmiş zaman (yaptım, hazırladım) zayıf "evet", olumsuz geçmiş (yapmadım) "hayır".
  if (/ \w+(madim|medim|madik|medik|amadim|emedim) /.test(f)) no += 1;
  else if (/ \w{2,}(dim|dim|dum|dum|tim|tum|dik|duk|tik|tuk) /.test(f)) yes += 0.5;
  if (/ (vaktim|zamanim) (yok|kalmadi)/.test(f)) no += 1;
  if (unsure > 0) { yes = Math.max(0, yes - unsure); no = Math.max(0, no - unsure); }
  return { yes, no, unsure };
}

export function isPureBranchToken(text: string): "yes" | "no" | "unsure" | undefined {
  const f = fold(text).trim();
  if (/^(evet|e|aynen|tabii|tabi|olur|yes|evet evet)$/.test(f)) return "yes";
  if (/^(hayir|h|yok|no|hayir hayir|hic)$/.test(f)) return "no";
  if (/^(emin degilim|bilmiyorum|belki|kararsizim|bilemedim|emin olamadim)$/.test(f)) return "unsure";
  return undefined;
}
