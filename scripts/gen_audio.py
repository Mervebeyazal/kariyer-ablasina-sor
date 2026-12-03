"""Kariyer Abla için sentetik Türkçe ses klipleri ve bekleme döngüsü üretir (tekrar üretilebilir).

Ses modeli: Piper tr_TR "fettah" (medium, veri seti CC0, NabuCasa), sherpa-onnx ile çevrimdışı.
Ses, kadın sesine yaklaştırmak için perde ve formant olarak yükseltilir (ffmpeg rubberband).
Gerçek bir kişinin sesi değildir ve öyle sunulmaz.

Kullanım:
  pip install sherpa-onnx==1.12.40 numpy
  (model: https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/vits-piper-tr_TR-fettah-medium.tar.bz2)
  npx tsx scripts/export-texts.ts /tmp/clip-texts.json
  python3 scripts/gen_audio.py --model-dir <model klasörü> --texts /tmp/clip-texts.json --out public/clips/tts
"""
import argparse, glob, hashlib, json, os, re, subprocess, tempfile, wave
import numpy as np

VOICE = "Sentetik demo sesi · Piper tr_TR fettah (CC0), perdesi yükseltilmiş"
PITCH = 1.17   # ≈190 Hz → ≈220 Hz
SPEED = 1.0

def tts_text(s: str) -> str:
    s = re.sub(r"[«»“”\"]", "", s)
    s = re.sub(r"\bCV(?=\b|')", "si vi", s)
    s = s.replace("si vi'", "si vi")           # si vi'ye → si viye
    s = re.sub(r"\bSQL\b", "es kü el", s)
    s = s.replace(" / ", " ya da ").replace("/", " ya da ").replace("–", ", ").replace("—", ", ").replace("…", ".")
    return re.sub(r"\s+", " ", s).strip()

def text_hash(t: str) -> str:
    """Sunucu da aynı özeti hesaplar (server/media.ts): altyazı = seslendirilen metin olduğunda ses çalınır."""
    return hashlib.sha1(t.encode("utf-8")).hexdigest()[:12]

def write_wav(path, x, sr):
    x = np.clip(x, -1, 1)
    with wave.open(path, "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(sr)
        w.writeframes((x * 32767).astype(np.int16).tobytes())

def encode(wav, mp3, pitch=True):
    af = (f"rubberband=pitch={PITCH}:formant=shifted," if pitch else "") + "highpass=f=80,loudnorm=I=-18:TP=-2:LRA=11"
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", wav, "-af", af, "-ac", "1", "-ar", "22050",
                    "-c:a", "libmp3lame", "-b:a", "32k", mp3], check=True)

def wait_loop(path, sr=24000, secs=6.0):
    """Dikişsiz bekleme döngüsü: her bileşen 6 sn içinde tam sayıda döngü yapar, yumuşak pad + hafif tık."""
    t = np.arange(int(sr * secs)) / sr
    x = np.zeros_like(t)
    for f, a in [(220.0, .10), (277.0 + 1/6, .07), (329.5 + 1/12, .06), (110.0, .06)]:
        f = round(f * secs) / secs
        x += a * np.sin(2 * np.pi * f * t) * (0.75 + 0.25 * np.sin(2 * np.pi * t / secs))
    for k in range(12):                       # 2 Hz yumuşak "düşünme" tıkırtısı
        i = int(k * sr / 2); n = int(.03 * sr)
        x[i:i + n] += .05 * np.sin(2 * np.pi * 880 * t[:n]) * np.exp(-t[:n] * 120)
    tmp = path + ".wav"; write_wav(tmp, x * .6, sr)
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", tmp, "-ac", "1", "-c:a", "libmp3lame", "-b:a", "48k", path], check=True)
    os.remove(tmp)

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--model-dir", required=True); ap.add_argument("--texts", required=True); ap.add_argument("--out", required=True)
    a = ap.parse_args()
    import sherpa_onnx
    md = os.path.abspath(a.model_dir)
    tts = sherpa_onnx.OfflineTts(sherpa_onnx.OfflineTtsConfig(model=sherpa_onnx.OfflineTtsModelConfig(
        vits=sherpa_onnx.OfflineTtsVitsModelConfig(model=glob.glob(f"{md}/*.onnx")[0], tokens=f"{md}/tokens.txt", data_dir=f"{md}/espeak-ng-data"),
        num_threads=4)))
    items = json.load(open(a.texts, encoding="utf-8"))   # [{id, text}]
    os.makedirs(a.out, exist_ok=True)
    by_hash = {}
    with tempfile.TemporaryDirectory() as tmp:
        for i, it in enumerate(items):
            h = text_hash(it["text"]); name = f"{it['id']}-{h}.mp3"; mp3 = os.path.join(a.out, name)
            by_hash[h] = name
            if os.path.exists(mp3): continue                 # aynı metin zaten üretilmiş
            g = tts.generate(tts_text(it["text"]), sid=0, speed=SPEED)
            wav = os.path.join(tmp, "x.wav"); write_wav(wav, np.array(g.samples), g.sample_rate)
            encode(wav, mp3)
            print(f"[{i+1}/{len(items)}] {name}")
    keep = set(by_hash.values()) | {"WAIT_LOOP.mp3", "tts.json"}
    for f in os.listdir(a.out):                                # eskimiş metinlerin sesleri silinir
        if f not in keep: os.remove(os.path.join(a.out, f))
    wait_loop(os.path.join(a.out, "WAIT_LOOP.mp3"))
    json.dump({"voice": VOICE, "files": by_hash}, open(os.path.join(a.out, "tts.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=0)
    print(f"{len(by_hash)} ses + WAIT_LOOP.mp3 → {a.out}")

if __name__ == "__main__":
    main()
