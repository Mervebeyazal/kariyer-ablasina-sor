import { ctxSig, draftSkipReason, DRAFT_DEFAULTS, type DraftRequest, type DraftResponse } from "../shared/draft";
import type { ConvState } from "../shared/types";

export type DraftUiStatus = "off" | "listening" | "analyzing" | "topic" | "ready";
export interface DraftUi { status: DraftUiStatus; candidate?: DraftResponse; topic?: string }

export interface DraftManagerOptions {
  post: (req: DraftRequest, signal: AbortSignal) => Promise<DraftResponse>;
  /** Kesinleşmiş konuşma bağlamı: yalnızca gönderilen soru ve cevaplarla değişir, taslakla değil. */
  getCtx: () => { session: string; state?: ConvState };
  onChange: (ui: DraftUi) => void;
  debounceMs?: number;
  minGapMs?: number;
  now?: () => number;
}

/**
 * Yazma/silme sırasında taslak analizini yönetir:
 * - her tuşta zamanlayıcıyı sıfırlar (debounce), bekleyen isteği iptal eder;
 * - iki çağrı arasına minimum aralık koyar;
 * - sonucu yalnızca oturum, taslak sürümü ve konuşma bağlamı hâlâ eşleşiyorsa uygular.
 */
export class DraftManager {
  private version = 0;
  private enabled = true;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private ctl: AbortController | undefined;
  private lastCallAt = -Infinity;
  private text = "";
  private ui: DraftUi = { status: "listening" };
  private readonly debounce: number;
  private readonly gap: number;
  private readonly now: () => number;
  /** İstatistik: gönderilen taslak isteği sayısı. */
  calls = 0;

  constructor(private o: DraftManagerOptions) {
    this.debounce = o.debounceMs ?? DRAFT_DEFAULTS.debounceMs;
    this.gap = o.minGapMs ?? DRAFT_DEFAULTS.minGapMs;
    this.now = o.now ?? (() => Date.now());
  }

  get current(): DraftUi { return this.ui; }
  get candidate(): DraftResponse | undefined { return this.ui.candidate; }
  get isEnabled() { return this.enabled; }

  setEnabled(on: boolean) {
    this.enabled = on;
    this.reset();
    this.set({ status: on ? "listening" : "off" });
    if (on && this.text) this.input(this.text);
  }

  /** Metin her değiştiğinde (yazma, silme, yapıştırma) çağrılır. */
  input(text: string) {
    this.version++;
    this.text = text;
    this.reset();
    if (!this.enabled) return this.set({ status: "off" });
    if (draftSkipReason(text)) return this.set({ status: "listening" }); // boş, noktalama, "müla…" gibi parçalar
    this.set({ status: "listening" });
    const wait = Math.max(this.debounce, this.lastCallAt + this.gap - this.now());
    const v = this.version;
    this.timer = setTimeout(() => void this.run(v), wait);
  }

  /** Gönderim, yeniden başlatma ya da yeni cevap: bekleyen her şeyi temizle. */
  cancel() {
    this.version++;
    this.text = "";
    this.reset();
    this.set({ status: this.enabled ? "listening" : "off" });
  }

  private reset() {
    if (this.timer) clearTimeout(this.timer);
    this.timer = undefined;
    this.ctl?.abort();
    this.ctl = undefined;
  }

  private set(ui: DraftUi) { this.ui = ui; this.o.onChange(ui); }

  private async run(v: number) {
    if (v !== this.version) return;
    const ctx = this.o.getCtx();
    const sig = ctxSig(ctx.state);
    const text = this.text;
    this.lastCallAt = this.now();
    this.calls++;
    this.set({ status: "analyzing" });
    const ctl = new AbortController();
    this.ctl = ctl;
    try {
      const r = await this.o.post({ session: ctx.session, version: v, text, state: ctx.state }, ctl.signal);
      const now = this.o.getCtx();
      // Geç gelen ya da eski bağlama ait yanıt güncel taslağı ezemez.
      if (v !== this.version || r.version !== v || r.session !== ctx.session || now.session !== ctx.session || ctxSig(now.state) !== sig) return;
      if (r.status === "candidate" && r.clip_id) this.set({ status: "ready", candidate: r });
      else if (r.status === "topic") this.set({ status: "topic", topic: r.topic });
      else this.set({ status: "listening" });
    } catch {
      if (v === this.version) this.set({ status: "listening" });
    }
  }
}
