export type Phase = "listening" | "thinking" | "speaking";

/**
 * Özgün çizim "Kariyer Abla" sahnesi. Gerçek bir kişinin görüntüsü ya da yayın kaydı değildir.
 * Dinleme / düşünme / konuşma durumları aynı kadrajda CSS animasyonlarıyla değişir.
 */
export function Scene({ phase, typing }: { phase: Phase; typing: boolean }) {
  return (
    <svg className="scene" data-phase={phase} data-typing={typing} viewBox="0 0 800 450" preserveAspectRatio="xMidYMid slice" role="img"
      aria-label="Masa başında kameraya bakan Kariyer Abla çizimi">
      <defs>
        <linearGradient id="wall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#7a2033" /><stop offset="1" stopColor="#4d1120" /></linearGradient>
        <linearGradient id="desk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#9a6238" /><stop offset="1" stopColor="#6b4023" /></linearGradient>
        <radialGradient id="glow" cx="0.5" cy="0.35" r="0.6"><stop offset="0" stopColor="#ffd9a0" stopOpacity="0.55" /><stop offset="1" stopColor="#ffd9a0" stopOpacity="0" /></radialGradient>
      </defs>
      <rect width="800" height="450" fill="url(#wall)" />
      <rect width="800" height="450" fill="url(#glow)" />
      {/* stüdyo: kemer, raf, lamba */}
      <path d="M60 330 V150 a70 70 0 0 1 140 0 V330 Z" fill="#5a1526" stroke="#c9a24b" strokeOpacity=".5" strokeWidth="3" />
      <rect x="70" y="200" width="120" height="8" fill="#c9a24b" opacity=".7" />
      <rect x="82" y="168" width="14" height="32" fill="#e9d8b4" /><rect x="100" y="176" width="12" height="24" fill="#c98f2f" /><rect x="116" y="164" width="16" height="36" fill="#e9d8b4" />
      <rect x="82" y="262" width="22" height="46" rx="3" fill="#e9d8b4" /><rect x="110" y="270" width="18" height="38" rx="3" fill="#c98f2f" />
      <rect x="70" y="308" width="120" height="8" fill="#c9a24b" opacity=".7" />
      <path d="M690 120 l30 0 l18 70 l-66 0 z" fill="#f3d9a6" /><rect x="702" y="190" width="6" height="150" fill="#c9a24b" />
      <ellipse cx="705" cy="190" rx="34" ry="8" fill="#ffe7b8" opacity=".6" />
      <g className="plant"><path d="M600 340 q-20 -50 -2 -90 q10 40 20 90 z" fill="#2f6b4a" /><path d="M610 340 q20 -60 44 -70 q-8 44 -30 70 z" fill="#3f8a5e" /><rect x="598" y="330" width="34" height="24" rx="4" fill="#e9d8b4" /></g>

      {/* karakter */}
      <g className="body">
        <path d="M285 450 C285 330 325 292 400 288 C475 292 515 330 515 450 Z" fill="#2d3a5a" />
        <path d="M368 290 L400 340 L432 290 Z" fill="#f4ead6" />
        <path d="M368 290 L400 340 L384 290 Z" fill="#e8dcc2" />
        <rect x="383" y="236" width="34" height="58" rx="14" fill="#e7b78f" />
        <g className="head">
          <path d="M338 190 C336 120 366 98 400 98 C434 98 464 120 462 190 C466 230 470 262 456 282 C440 262 440 230 440 200 L360 200 C360 230 360 262 344 282 C330 262 334 230 338 190 Z" fill="#2a1a14" />
          <ellipse cx="400" cy="186" rx="52" ry="62" fill="#efc4a0" />
          <path d="M346 168 C350 120 380 112 400 114 C424 114 452 124 454 170 C438 146 410 138 392 138 C374 138 356 150 346 168 Z" fill="#2a1a14" />
          <ellipse cx="373" cy="212" rx="11" ry="6" fill="#e8998f" opacity=".35" /><ellipse cx="427" cy="212" rx="11" ry="6" fill="#e8998f" opacity=".35" />
          <g className="brows"><path d="M366 164 q14 -8 26 -1" stroke="#2a1a14" strokeWidth="3.2" fill="none" strokeLinecap="round" /><path d="M408 163 q12 -7 26 1" stroke="#2a1a14" strokeWidth="3.2" fill="none" strokeLinecap="round" /></g>
          <g className="eyes">
            <ellipse cx="380" cy="182" rx="10" ry="7" fill="#fff" /><ellipse cx="420" cy="182" rx="10" ry="7" fill="#fff" />
            <g className="irises"><circle cx="380" cy="182" r="4.6" fill="#3a2418" /><circle cx="420" cy="182" r="4.6" fill="#3a2418" /><circle cx="381.5" cy="180.5" r="1.3" fill="#fff" /><circle cx="421.5" cy="180.5" r="1.3" fill="#fff" /></g>
            <ellipse className="lid" cx="380" cy="182" rx="11" ry="8" fill="#efc4a0" /><ellipse className="lid" cx="420" cy="182" rx="11" ry="8" fill="#efc4a0" />
          </g>
          <path d="M400 190 q-4 14 0 18 q4 1 6 -2" stroke="#c98f6e" strokeWidth="2.2" fill="none" strokeLinecap="round" />
          <path className="mouth-closed" d="M384 226 Q400 238 416 226" stroke="#a63a4a" strokeWidth="3.4" fill="none" strokeLinecap="round" />
          <g className="mouth-open"><ellipse cx="400" cy="229" rx="10" ry="7" fill="#7a2230" /><rect x="392" y="223" width="16" height="3.4" rx="1.4" fill="#fff" /></g>
          <circle cx="347" cy="206" r="3.6" fill="#c9a24b" /><circle cx="453" cy="206" r="3.6" fill="#c9a24b" />
        </g>
      </g>

      {/* masa */}
      <rect y="372" width="800" height="78" fill="url(#desk)" /><rect y="372" width="800" height="5" fill="#c58a56" />
      <g className="notes"><rect x="244" y="378" width="96" height="62" rx="3" fill="#f6efe2" transform="rotate(-6 292 409)" /><g stroke="#b9a98a" strokeWidth="2" transform="rotate(-6 292 409)"><path d="M254 392 h76" /><path d="M254 402 h66" /><path d="M254 412 h72" /><path d="M254 422 h54" /></g></g>
      <g className="hands"><ellipse cx="364" cy="386" rx="22" ry="11" fill="#efc4a0" /><ellipse cx="436" cy="386" rx="22" ry="11" fill="#efc4a0" /></g>
      <g className="hand-talk"><ellipse cx="478" cy="378" rx="16" ry="10" fill="#efc4a0" /><rect className="pen" x="486" y="352" width="4" height="34" rx="2" fill="#c9a24b" transform="rotate(18 488 369)" /></g>
      <rect x="520" y="372" width="30" height="34" rx="5" fill="#f6efe2" /><path d="M550 380 q14 4 0 18" stroke="#f6efe2" strokeWidth="4" fill="none" />
      <rect x="352" y="412" width="96" height="22" rx="4" fill="#c9a24b" /><text x="400" y="428" textAnchor="middle" fontSize="12" fontWeight="700" fill="#4d1120" fontFamily="Georgia, serif">KARİYER ABLA</text>

      {/* düşünme baloncuğu */}
      <g className="thought"><circle cx="478" cy="118" r="5" fill="#fff" /><circle cx="494" cy="100" r="8" fill="#fff" /><ellipse cx="540" cy="70" rx="46" ry="26" fill="#fff" />
        <circle className="dot d1" cx="522" cy="70" r="4.4" fill="#6d1a2c" /><circle className="dot d2" cx="540" cy="70" r="4.4" fill="#6d1a2c" /><circle className="dot d3" cx="558" cy="70" r="4.4" fill="#6d1a2c" /></g>
    </svg>
  );
}
