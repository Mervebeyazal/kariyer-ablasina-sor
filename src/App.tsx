import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ctxSig } from "../shared/draft";
import type { Action, ConvState, TurnResponse } from "../shared/types";
import { getHealth, postDraft, postLead, postTurn, type Health, type LeadReply } from "./api";
import { DraftManager, type DraftUi } from "./draft";
import { Player } from "./Player";
import type { Phase } from "./Scene";
import { Voice } from "./voice";

const params = new URLSearchParams(location.search);
const FAST = params.has("fast");
const IDLE_TEST_MS = Number(params.get("idle")) || 0; // yalnızca test: ?idle=2000
const MIN_THINK_MS = FAST ? 0 : 900;
const REQUEST_TIMEOUT_MS = 9000;
const reduceMotion = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
const newSession = () => (crypto.randomUUID ? crypto.randomUUID() : String(Date.now() + Math.random()));
const store = {
  get: (k: string) => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* yok say */ } },
};

type Input = { kind: "start" } | { kind: "text"; text: string } | { kind: "action"; action: Action };

export function App() {
  const [resp, setResp] = useState<TurnResponse | null>(null);
  const [phase, setPhase] = useState<Phase>("thinking");
  const [revealed, setRevealed] = useState(0);
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [health, setHealth] = useState<Health | null>(null);
  const [videoFailed, setVideoFailed] = useState(false);
  const [sound, setSound] = useState(false); // tarayıcı kuralı gereği ilk açılışta kapalı; "Sesi aç" ile açılır
  const [voiceKind, setVoiceKind] = useState<"video" | "audio" | "synth" | "demo" | "none" | "no-tr-voice">("none");
  const [playKey, setPlayKey] = useState(0);
  const [draftOn, setDraftOn] = useState(store.get("taslak") !== "off");
  const [draftUi, setDraftUi] = useState<DraftUi>({ status: "listening" });
  const [idleSay, setIdleSay] = useState<string | null>(null);
  const [lead, setLead] = useState<LeadReply | null>(null);
  const leadCtl = useRef<AbortController | null>(null);
  const idleStep = useRef(0);
  const idleLast = useRef("");
  const idleClear = useRef<number | undefined>(undefined);

  const session = useRef(newSession());
  const seq = useRef(0);
  const ctl = useRef<AbortController | null>(null);
  const conv = useRef<ConvState | undefined>(undefined);
  const timer = useRef<number | undefined>(undefined);
  const playId = useRef(0);
  const timerDone = useRef(true);
  const mediaDone = useRef(true);
  const soundRef = useRef(false);
  const respRef = useRef<TurnResponse | null>(null);
  const voice = useRef(new Voice());
  const preloaded = useRef<HTMLAudioElement[]>([]);

  const drafts = useRef<DraftManager>();
  if (!drafts.current) {
    drafts.current = new DraftManager({
      post: postDraft,
      getCtx: () => ({ session: session.current, state: conv.current }),
      onChange: setDraftUi,
    });
  }

  const healthRef = useRef<Health | null>(null);
  const stopSpeaking = () => {
    voice.current.stopLoop();
    if (timer.current) window.clearInterval(timer.current);
    timer.current = undefined;
    voice.current.stop();
    playId.current++;
  };

  /** Kullanıcı bir şey yaptı: esprili bekleme sayacı sıfırlanır, bekleme repliği ekrandan kalkar. */
  const resetIdle = () => {
    idleStep.current = 0;
    if (idleClear.current) window.clearTimeout(idleClear.current);
    setIdleSay(null);
  };

  const finish = (id: number) => {
    if (id === playId.current && timerDone.current && mediaDone.current) setPhase("listening");
  };

  /** Klibi oynatır (altyazı + ses/video). API çağırmaz; "Tekrar dinle" de bunu kullanır. */
  const playClip = useCallback((r: TurnResponse, replay = false) => {
    stopSpeaking();
    const id = playId.current;
    if (!replay) { conv.current = r.state; respRef.current = r; setResp(r); }
    setVideoFailed(false);
    setPlayKey((k) => k + 1);
    setPhase("speaking");
    timerDone.current = false;
    mediaDone.current = true;
    setVoiceKind("none");

    if (r.clip.video) {
      mediaDone.current = false; // bitişi video belirler; kendi sesi varsa ikinci ses çalınmaz
      setVoiceKind("video");
    } else if (soundRef.current) {
      const onEnd = (ok = true) => { if (id === playId.current) { if (!ok) setVoiceKind("none"); mediaDone.current = true; finish(id); } };
      if (r.clip.audio) {
        mediaDone.current = false; setVoiceKind("audio");
        voice.current.playFile(r.clip.audio, onEnd);
      } else if (r.clip.voice?.length) {
        mediaDone.current = false; setVoiceKind("synth");
        voice.current.playFile(r.clip.voice, onEnd);
      } else if (voice.current.speak(r.clip.say, () => { if (id === playId.current) { mediaDone.current = true; finish(id); } })) {
        mediaDone.current = false; setVoiceKind("demo");
      } else setVoiceKind("no-tr-voice");
    }

    const total = r.clip.say.length;
    const done = () => { timerDone.current = true; finish(id); };
    if (reduceMotion || FAST) { setRevealed(total); done(); return; }
    setRevealed(0);
    const dur = Math.max(1600, total * 26);
    const step = Math.max(1, Math.ceil(total / (dur / 30)));
    let n = 0;
    timer.current = window.setInterval(() => {
      n = Math.min(total, n + step);
      setRevealed(n);
      if (n >= total) { window.clearInterval(timer.current); timer.current = undefined; done(); }
    }, 30);
  }, []);

  const send = useCallback(async (input: Input) => {
    const mySeq = ++seq.current;
    const mySession = session.current;
    ctl.current?.abort();
    const c = new AbortController();
    ctl.current = c;
    const to = window.setTimeout(() => c.abort(), REQUEST_TIMEOUT_MS);
    stopSpeaking();                 // eski konuşma sesi hemen durur
    resetIdle();
    leadCtl.current?.abort(); setLead(null);
    const answeredQuestion = respRef.current?.clip.say ?? "";
    drafts.current!.cancel();       // bekleyen taslak zamanlayıcısı ve isteği, hazır aday temizlenir
    setPhase("thinking");
    if (soundRef.current && healthRef.current?.voice?.wait) voice.current.startLoop(healthRef.current.voice.wait); // bekleme döngüsü
    setError(null);
    const t0 = Date.now();
    try {
      const r = await postTurn({ session: mySession, seq: mySeq, state: input.kind === "start" ? undefined : conv.current, input }, c.signal);
      const wait = MIN_THINK_MS - (Date.now() - t0);
      if (wait > 0) await new Promise((res) => setTimeout(res, wait));
      // Eski oturum ya da daha yeni bir gönderim varsa bu yanıtı at.
      if (mySeq !== seq.current || mySession !== session.current || r.session !== mySession || r.seq !== mySeq) return;
      playClip(r);
      // Kişisel not ayrı gelir: cevap onu beklemez; geç gelirse yalnızca hâlâ aynı turdaysak gösterilir.
      if (r.lead_pending && input.kind === "text") {
        const lc = new AbortController(); leadCtl.current = lc;
        postLead({ session: mySession, seq: mySeq, question: answeredQuestion, text: input.text }, lc.signal)
          .then((l) => { if (l.text && l.seq === seq.current && mySession === session.current) setLead(l); })
          .catch(() => { /* not yok; cevap zaten gösterildi */ });
      }
    } catch {
      if (mySeq !== seq.current || mySession !== session.current) return;
      voice.current.stopLoop();
      setError("Bağlantı takıldı. Sorunu bir daha gönderir misin?");
      setPhase("listening");
    } finally {
      window.clearTimeout(to);
    }
  }, [playClip]);

  const restart = useCallback(() => {
    session.current = newSession();   // eski oturumun yanıtları, taslakları ve önbelleği yeni sohbete sızamaz
    seq.current = 0;
    conv.current = undefined;
    respRef.current = null;
    ctl.current?.abort();
    leadCtl.current?.abort(); setLead(null);
    stopSpeaking();
    drafts.current!.cancel();
    preloaded.current = [];
    setText("");
    setResp(null);
    void send({ kind: "start" });
  }, [send]);

  useEffect(() => {
    getHealth().then((h) => { healthRef.current = h; setHealth(h); }).catch(() => setHealth(null));
    drafts.current!.setEnabled(draftOn);
    void send({ kind: "start" });
    return () => stopSpeaking();
  }, [send]); // eslint-disable-line react-hooks/exhaustive-deps

  // Hazır aday varsa medyasını sessizce yükle; oynatma yok, altyazı değişmez.
  useEffect(() => {
    const m = draftUi.candidate?.media;
    if (!m) return;
    for (const u of [m.audio, m.video]) if (u && !preloaded.current.some((a) => a.src.endsWith(u))) {
      const a = new Audio(); a.preload = "auto"; a.src = u; preloaded.current.push(a);
    }
  }, [draftUi.candidate]);

  const onType = (v: string) => {
    setText(v);
    if (idleSay) { voice.current.stop(); playId.current++; setPhase("listening"); }
    resetIdle();
    // Tuşa basıldığı anda yerel dinleme: API beklenmez. Konuşuyorsa sunucu susar.
    if (phase === "speaking" && v.length > 0) { stopSpeaking(); setRevealed(respRef.current?.clip.say.length ?? 0); setPhase("listening"); }
    drafts.current!.input(v);
  };

  const submit = () => {
    const t = text.trim();
    if (!t) return;
    setText("");
    void send({ kind: "text", text: t }); // son metin hemen gider; taslak sonucu beklenmez
  };

  const toggleSound = () => {
    resetIdle();
    const on = !soundRef.current;
    soundRef.current = on; setSound(on); store.set("ses", on ? "on" : "off");
    if (!on) { voice.current.stop(); voice.current.stopLoop(); mediaDone.current = !respRef.current?.clip.video; finish(playId.current); setVoiceKind((k) => (k === "video" ? k : "none")); }
    else if (respRef.current && phase !== "thinking") playClip(respRef.current, true); // açar açmaz mevcut klibi seslendir
  };

  // Kullanıcı bir süre yazmazsa esprili bir replik: API çağrısı yok, sohbet durumu değişmez, en fazla 3 kez.
  useEffect(() => {
    const idle = health?.idle;
    if (!idle || phase !== "listening" || text || !resp || error || idleSay || idleStep.current >= idle.delays.length) return;
    const t = window.setTimeout(() => {
      if (document.hidden) return;
      const pool = idle.lines.filter((l) => l.id !== idleLast.current);
      const line = pool[Math.floor(Math.random() * pool.length)];
      idleLast.current = line.id;
      idleStep.current++;
      stopSpeaking();
      const id = playId.current;
      setIdleSay(line.say);
      setPhase("speaking");
      const done = () => {
        if (id !== playId.current) return;
        setPhase("listening");
        idleClear.current = window.setTimeout(() => setIdleSay(null), 2500); // sonra son cevabın altyazısına dön
      };
      if (soundRef.current && line.voice?.length) voice.current.playFile(line.voice, done);
      else window.setTimeout(done, Math.max(3000, line.say.length * 55));
    }, IDLE_TEST_MS || idle.delays[idleStep.current]);
    return () => window.clearTimeout(t);
  }, [phase, text, resp, error, idleSay, health]); // eslint-disable-line react-hooks/exhaustive-deps

  const replay = () => { resetIdle(); if (respRef.current && phase !== "thinking") playClip(respRef.current, true); };
  const toggleDraft = (on: boolean) => { setDraftOn(on); store.set("taslak", on ? "on" : "off"); drafts.current!.setEnabled(on); };
  const skip = () => { if (resp) { stopSpeaking(); setRevealed(resp.clip.say.length); setPhase("listening"); } };

  const modeLabel = useMemo(() => {
    const m = resp?.mode ?? health?.mode;
    if (!m) return "Bağlanıyor…";
    if (m === "jev") return resp?.source === "local" ? "Jev modu · bu tur yerel yedek" : `Jev canlı · ${health?.model ?? "model"}`;
    return "Demo modu · yerel kurallar (Jev değil)";
  }, [resp, health]);

  const voiceLabel = !sound ? undefined
    : voiceKind === "synth" ? "Sentetik demo sesi"
    : voiceKind === "demo" ? "Demo sesi (tarayıcı)"
    : voiceKind === "no-tr-voice" ? "Demo sesi yok (Türkçe ses bulunamadı) · altyazı"
    : voiceKind === "audio" || voiceKind === "video" ? (health?.host.approved && health.host.name ? `Onaylı kayıt · ${health.host.name}` : "Kayıt sesi")
    : undefined;

  const caption = error ?? idleSay ?? (phase === "thinking" ? "Bir dakika, notlarıma bakıyorum…" : resp ? resp.clip.say.slice(0, revealed) : "Kariyer Abla hazırlanıyor…");
  const typing = phase === "listening" && text.length > 0;
  const preloadList = [...(resp?.preload ?? []), ...(draftUi.candidate?.media ? [draftUi.candidate.media.video, draftUi.candidate.media.audio].filter((x): x is string => !!x) : [])];
  const draftMsg = !draftOn ? "Taslak analizi kapalı" :
    draftUi.status === "analyzing" ? "Taslak değerlendiriliyor…" :
    draftUi.status === "topic" ? "Konuyu anladım, ayrıntı bekliyorum" :
    draftUi.status === "ready" ? "Cevap hazır; Sor'a basınca oynar" : "Dinliyorum";

  return (
    <main className="app">
      <header className="top">
        <h1>Kariyer Ablasına Sor</h1>
        <p>Yön, CV, mülakat ya da beceri. Hangi bölümden olursan ol, tek sohbette toparlayalım.</p>
      </header>

      <Player phase={phase} typing={typing} caption={caption} lead={!idleSay && phase !== "thinking" && !error ? lead?.text : undefined} video={resp?.clip.video && !videoFailed ? resp.clip.video : undefined}
        preload={preloadList} modeLabel={modeLabel} voiceLabel={voiceLabel} muted={!sound} playKey={playKey}
        onVideoEnd={() => { mediaDone.current = true; finish(playId.current); }}
        onVideoFail={() => { setVideoFailed(true); mediaDone.current = true; finish(playId.current); }}>
        {phase === "speaking" && revealed < (resp?.clip.say.length ?? 0) && <button className="skip" onClick={skip}>Atla</button>}
      </Player>

      <div className="tools" role="group" aria-label="Ses kontrolleri">
        <button className={`tool ${sound ? "on" : ""}`} onClick={toggleSound} aria-pressed={sound}>{sound ? "Sessize al" : "Sesi aç"}</button>
        <button className="tool" onClick={replay} disabled={!resp || phase === "thinking"}>Tekrar dinle</button>
        <span className="hint">{sound ? "Ses açık" : "Ses kapalı · altyazı her zaman görünür"}</span>
      </div>

      {resp?.basedOn && <p className="based" data-testid="based-on"><b>Dayandığım cevap:</b> {resp.basedOn}</p>}

      {resp && <p className="why" data-testid="why"><b>Neden seçildi?</b> {resp.route.reason} · <span>{resp.route.latency_ms} ms</span>{lead && <> · kişisel not: {lead.model}, {lead.latency_ms} ms (ayrı)</>}</p>}

      <div className="answers" role="group" aria-label="Cevap düğmeleri">
        {resp?.buttons.map((b) => (
          <button key={b.label} className="btn" onClick={() => void send({ kind: "action", action: b.action })}>{b.label}</button>
        ))}
      </div>

      <form className="ask" onSubmit={(e) => { e.preventDefault(); submit(); }}>
        <label htmlFor="q" className="sr">Kariyer sorunuzu yazın</label>
        <input id="q" value={text} onChange={(e) => onType(e.target.value)} placeholder="Kariyer sorunuzu yazın" autoComplete="off" maxLength={400}
          enterKeyHint="send" onKeyDown={(e) => { if (e.key === "Enter" && !e.nativeEvent.isComposing) { e.preventDefault(); submit(); } }} />
        <button type="submit" className="send" disabled={!text.trim()}>Sor</button>
        <button type="button" className="ghost" onClick={restart}>Yeniden başla</button>
      </form>

      <div className="draftbar">
        <label className="draftswitch">
          <input type="checkbox" checked={draftOn} onChange={(e) => toggleDraft(e.target.checked)} /> Taslak analizi
        </label>
        <span className="draftmsg" data-testid="draft-status" data-status={draftOn ? draftUi.status : "off"}>{draftMsg}</span>
        <small>
          Açıkken yazdığın taslak (göndermeden) {health?.mode === "jev" ? "Jev'e" : "yerel kurallara"} gönderilir; cevabı önceden hazırlamak içindir. Kaydedilmez, loglanmaz. Kapatınca yalnızca "Sor" ile gönderirsin.{health?.llm ? ` Gönderdiğin mesaj, ✍ ile başlayan kişisel not için ${health.llm.model} modeline de gider (taslaklar gitmez).` : ""}
        </small>
      </div>

      {resp?.clip.card && (
        <section className="card" aria-label="Notlar">
          {resp.clip.title && <h2>{resp.clip.title}</h2>}
          {resp.clip.card.daily && <p><b>Günlük işten bir örnek:</b> {resp.clip.card.daily}</p>}
          {resp.clip.card.task && <p><b>Bu hafta dene:</b> {resp.clip.card.task}</p>}
          {resp.clip.card.steps && <ol>{resp.clip.card.steps.map((s) => <li key={s}>{s}</li>)}</ol>}
          {resp.clip.card.contacts && <p><b>Kime yazarsın:</b> {resp.clip.card.contacts}</p>}
          {resp.clip.card.message && <blockquote>{resp.clip.card.message}</blockquote>}
        </section>
      )}

      <details className="dev">
        <summary>Geliştirici çıktısı</summary>
        <pre data-testid="route-json">{resp ? JSON.stringify({ mode: resp.mode, source: resp.source, ...resp.route }, null, 2) : "…"}</pre>
        <pre data-testid="draft-json">{JSON.stringify({ taslak_durumu: draftUi.status, aday: draftUi.candidate ? { clip_id: draftUi.candidate.clip_id, confidence: draftUi.candidate.confidence, source: draftUi.candidate.source } : null, taslak_istegi: drafts.current!.calls, baglam: ctxSig(conv.current) }, null, 1)}</pre>
      </details>

      <footer className="foot">
        <b>Konsept demo.</b> Karakter özgün bir çizim animasyonudur. Ses yoksa ya da kapalıysa altyazı devam eder; açıkken
        genel bir Türkçe <b>Demo sesi</b> kullanılır ve hiçbir gerçek kişinin sesi olarak sunulmaz. Onaylı ses/video kayıtları
        <code>public/clips</code> altına eklenince aynı oynatıcıda çalar (bkz. README).
      </footer>
    </main>
  );
}
