export type Category = "intro" | "discover" | "first_cv" | "interview" | "skills" | "meta" | "safety";
export type Kind =
  | "greeting" | "question" | "answer" | "followup" | "clarify"
  | "offtopic" | "safe" | "fallback" | "repeat" | "thanks" | "dept" | "stage";
export type Branch = "yes" | "no" | "unsure";
export type Dept = "hukuk" | "psikoloji" | "tasarim" | "edebiyat" | "isletme" | "muhendislik" | "diger";
export type Stage = "ogrenci" | "mezun" | "calisan";

export interface Card {
  /** Günlük işten örnek */
  daily?: string;
  /** Bu hafta denenecek küçük görev */
  task?: string;
  steps?: string[];
  contacts?: string;
  message?: string;
}

export interface Clip {
  id: string;
  category: Category;
  kind: Kind;
  /** Altyazı / konuşma metni. {zaman} {ornek} {soruornek} yer tutucuları sunucuda doldurulur. */
  say: string;
  title?: string;
  card?: Card;
  /** Soru klibinde "Dayandığım cevap" satırı için kısa etiket. */
  short?: string;
  next?: Partial<Record<Branch, string>>;
  /** Aktif bir soru varken (netleştirme sonrası geri dönülecekken) kullanılacak altyazı. */
  sayResume?: string;
  /** Her dalın anlamı: Jev'e giden açıklama ve yerel mod için ipucu kelimeler. Yazılı cevapların doğru dala gitmesi için. */
  means?: Partial<Record<Branch, { d: string; kw: string[] }>>;
  /** Dal düğmelerinin etiketi (varsayılan Evet / Hayır / Emin değilim). */
  labels?: Partial<Record<Branch, string>>;
  /** Cevap klibinde takip klipleri ve alternatif cevap. */
  how?: string;
  who?: string;
  alt?: string;
  /** Takip kliplerinin bağlı olduğu cevap. */
  anchor?: string;
  /** Yerel yol kuralları ve Jev seçenek açıklaması. */
  describe: string;
  keywords?: string[];
}

export interface PathStep { q: string; a: Branch }

export interface ConvState {
  current: string;
  anchor?: string;
  pending?: string;
  /** Netleştirme/konu dışı klibinden sonra cevabı beklenen soru. */
  resume?: string;
  dept?: Dept;
  stage?: Stage;
  path: PathStep[];
  seen: string[];
}

export type Action =
  | { type: "branch"; branch: Branch }
  | { type: "goto"; clip: string }
  | { type: "stage"; stage: Stage }
  | { type: "dept"; dept: Dept };

export interface Button { label: string; action: Action }

export interface Option {
  clip_id: string;
  description: string;
  keywords: string[];
  role: "branch" | "followup" | "entry" | "meta";
  branch?: Branch;
  /** Genel evet/hayır sözlüğünün ağırlığı (öneri sonundaki sorularda düşük). */
  lexWeight?: number;
}

export type Source = "jev" | "local" | "prefilter" | "button" | "system" | "draft_cache";
export type Mode = "jev" | "demo";

/** SPEC.md çıktı sözleşmesi. */
export interface Route {
  clip_id: string;
  category: Category;
  confidence: number;
  reason: string;
  fallback: boolean;
  latency_ms: number;
}

export interface TurnRequest {
  session: string;
  seq: number;
  state?: ConvState;
  input: { kind: "start" } | { kind: "text"; text: string } | { kind: "action"; action: Action };
}

export interface TurnResponse {
  session: string;
  seq: number;
  mode: Mode;
  source: Source;
  route: Route;
  clip: { id: string; kind: Kind; title?: string; say: string; card?: Card; video?: string; audio?: string; /** Sentetik ses parçaları (altyazıyla birebir aynı metin). */ voice?: string[] };
  basedOn?: string;
  /** İsteğe bağlı yapay zekâ notu: kullanıcının yazdığına değinen tek cümle (sessiz, altyazıda ayrı gösterilir). */
  lead?: { text: string; model: string; latency_ms: number };
  /** Kişisel not ayrıca istenebilir (/api/lead); cevap notu BEKLEMEZ. */
  lead_pending?: boolean;
  buttons: Button[];
  state: ConvState;
  preload: string[];
}
