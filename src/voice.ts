const FEMALE = /yelda|emel|filiz|seda|female|kad[ıi]n|google t[üu]rk/i;
const MALE = /tolga|cem\b|male\b|erkek/i;
const isTr = (v: SpeechSynthesisVoice) => v.lang?.toLowerCase().replace("_", "-").startsWith("tr");
const isKnownFemale = (v: SpeechSynthesisVoice) => FEMALE.test(v.name) && !MALE.test(v.name);
/** Türkçe sesler arasında kadın sesini tercih eder; bulunamazsa ilk Türkçe ses. Tarayıcının kendi sesleridir, ek sağlayıcı yok. */
export function pickFemaleTr(voices: SpeechSynthesisVoice[]): SpeechSynthesisVoice | undefined {
  const tr = voices.filter(isTr);
  return tr.find(isKnownFemale) ?? tr.find((v) => !MALE.test(v.name)) ?? tr[0];
}

/** Ses çıkışı: onaylı kayıt dosyası ya da tarayıcının Türkçe "Demo sesi". Hiçbiri API çağırmaz. */
export class Voice {
  private token = 0;
  private audio: HTMLAudioElement | null = null;

  stop() {
    this.token++;
    if (this.audio) { this.audio.pause(); this.audio.src = ""; this.audio = null; }
    try { window.speechSynthesis?.cancel(); } catch { /* yok say */ }
  }

  private loop: HTMLAudioElement | null = null;

  /** Ses dosyalarını sırayla çalar (onaylı kayıt ya da sentetik parçalar). Hata olursa kalan parçaları atlayıp bitirir. */
  playFile(urls: string | string[], onEnd: (ok: boolean) => void): void {
    const list = Array.isArray(urls) ? urls : [urls];
    const t = ++this.token;
    const next = (i: number) => {
      if (t !== this.token) return;
      if (i >= list.length) { this.audio = null; onEnd(true); return; }
      const a = new Audio(list[i]);
      this.audio = a;
      a.onended = () => next(i + 1);
      a.onerror = () => { if (t === this.token) { this.audio = null; onEnd(false); } };
      a.play().catch(() => { if (t === this.token) { this.audio = null; onEnd(false); } });
    };
    next(0);
  }

  /** Bekleme döngüsü (düşünürken): kısık sesle tekrar eder. */
  startLoop(url: string) {
    if (this.loop) return;
    const a = new Audio(url); a.loop = true; a.volume = 0.35;
    this.loop = a; a.play().catch(() => { this.loop = null; });
  }
  stopLoop() {
    if (!this.loop) return;
    const a = this.loop; this.loop = null;
    const fade = setInterval(() => { a.volume = Math.max(0, a.volume - 0.07); if (a.volume <= 0) { clearInterval(fade); a.pause(); } }, 30);
  }

  /** Genel Türkçe demo sesi (Web Speech API). Türkçe ses yoksa false döner. */
  speak(text: string, onEnd: () => void): boolean {
    const synth = typeof window !== "undefined" ? window.speechSynthesis : undefined;
    if (!synth) return false;
    const voice = pickFemaleTr(synth.getVoices());
    if (!voice) return false;
    const t = ++this.token;
    synth.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.voice = voice; u.lang = voice.lang; u.rate = 1.05; u.pitch = isKnownFemale(voice) ? 1 : 1.25; // kadın sesi bulunamazsa perde yükseltilir
    const end = () => { if (t === this.token) onEnd(); };
    u.onend = end; u.onerror = end;
    synth.speak(u);
    return true;
  }

  get hasTurkishVoice(): boolean {
    try { return !!window.speechSynthesis?.getVoices().some((v) => v.lang?.toLowerCase().startsWith("tr")); } catch { return false; }
  }
}
