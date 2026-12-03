import { useEffect, useRef, useState } from "react";
import { Scene, type Phase } from "./Scene";

const LABEL: Record<Phase, string> = { listening: "Dinliyor", thinking: "Düşünüyor", speaking: "Konuşuyor" };

interface Props {
  phase: Phase; typing: boolean; caption: string; /** Yapay zekâ kişisel notu (sessiz). */ lead?: string; video?: string; preload: string[];
  /** Video kendi sesini taşır; ikinci bir ses çalınmaz. Sessizdeyken video sessiz oynar. */
  muted: boolean; playKey: number;
  onVideoEnd: () => void; onVideoFail: () => void; modeLabel: string; voiceLabel?: string; children?: React.ReactNode;
}

/**
 * Oynatıcı: tek kadraj. Onaylı video varsa <video> üstte oynar; yoksa ya da açılmazsa çizim sahnesi
 * ve altyazı devam eder. Sahne her zaman arkada durduğundan siyah ekran sıçraması olmaz.
 * `preload` listesindeki medya sessizce yüklenir; çalınmaz ve altyazıyı değiştirmez.
 */
export function Player({ phase, typing, caption, lead, video, preload, muted, playKey, onVideoEnd, onVideoFail, modeLabel, voiceLabel, children }: Props) {
  const ref = useRef<HTMLVideoElement>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    setReady(false);
    const v = ref.current;
    if (!v || !video || phase !== "speaking") return;
    v.currentTime = 0;
    v.play().catch(() => onVideoFail());
  }, [video, phase, playKey]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <section className="frame" data-phase={phase} aria-label="Kariyer Abla video kadrajı">
      <Scene phase={phase} typing={typing} />
      {video && (
        <video ref={ref} key={video} className="clip" data-ready={ready && phase === "speaking"} src={video} muted={muted} playsInline preload="auto"
          onCanPlay={() => setReady(true)} onEnded={onVideoEnd} onError={onVideoFail} />
      )}
      <div className="ribbon">Konsept demo</div>
      <div className="status" aria-hidden="true"><i className={`dot ${phase}`} />{LABEL[phase]}</div>
      <div className="mode">{modeLabel}</div>
      {voiceLabel && <div className="voice" data-testid="voice-label">{voiceLabel}</div>}
      <div className="caption" role="status" aria-live="polite">{lead && <span className="leadline" data-testid="lead" title="Yapay zekâ notu: yazdığına göre üretildi, sesi yok">✍ {lead}</span>}{caption}</div>
      {children}
      <div hidden aria-hidden="true">{preload.map((u) => (/\.(mp4|webm)$/i.test(u) ? <video key={u} src={u} preload="auto" muted /> : <audio key={u} src={u} preload="auto" />))}</div>
    </section>
  );
}
