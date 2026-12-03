# Teslim Dosyası — Kariyer Ablasına Sor

## Teslim kontrol listesi
- [x] Klasör: `odev/251478115-kariyer-ablasina-sor/` (biçim `^[0-9]{6,}-[a-z0-9-]+$`)
- [x] `README.md` (kurulum, mimari, ses/medya, AI Ajan Beyanı), `SPEC.md`, `.env.example`, `tests/golden_eval.json` (90 soru), `eval_report.md`, kaynak kod
- [x] `npm test` 97 geçti · `npm run eval` yerel Top-1 %98,8 · `npm run build` temiz · repo CI kontrolü temiz
- [x] `.env` ve gerçek anahtar klasörde yok
- [ ] **Sen yap:** `npm run live-check` çıktısını `eval_report.md` sonuna "Gerçek Jev" başlığıyla ekle (şu an "çalıştırılmadı" yazıyor)
- [ ] **Sen yap:** AI Ajan Beyanı'ndaki "Öğrenci notu" satırına kendi gözlemlerini yaz
- [ ] **Sen yap:** Demo videosu çek ve bağlantısını aşağıdaki yere yaz
- [ ] **Sen yap:** PR aç (aşağıdaki komutlar)

## Bağlantılar
- Repo: https://github.com/seyyah/repli-qa
- Demo videosu: _(yükleyince buraya yaz)_
- PR: _(açınca buraya yaz)_
- Jev dokümanı: https://docs.typesafe.ai

## Çalıştırma
```
npm install
copy .env.example .env    # (macOS/Linux: cp) sonra .env içindeki TYPESAFE_API_KEY değerini doldur; commit edilmez
npm run build
npm start                 # http://localhost:8787
npm test ; npm run eval ; npm run live-check
```

## PR açma (komutları sen çalıştır)
```
git checkout -b odev/251478115-kariyer-ablasina-sor
git add odev/251478115-kariyer-ablasina-sor
git status            # yalnızca bu klasör ve .env olmadığı doğrulanmalı
git commit -m "odev: 251478115 kariyer-ablasina-sor"
git push -u origin odev/251478115-kariyer-ablasina-sor
```
PR başlığı: `odev: 251478115 kariyer-ablasina-sor`

PR açıklaması:
> İlk staj/iş başvurusu acil servisi (tüm bölümler). 127 klip + sentetik ses + bekleme döngüsü. Jev System One sunucu tarafında; anahtar tarayıcıya gitmiyor. Deterministik ön-filtre + Jev + güvenli fallback. Taslak analizi (göndermeden önce, kapatılabilir, kaydedilmez). Ses: sentetik Türkçe demo sesi (Piper, CC0); gerçek kişi sesi/görüntüsü yok. 90 soruluk altın set, 97 test, eval_report.md. AI Ajan Beyanı README'de.

## Demo video akışı
README'deki "60–90 saniyelik demo çekim akışı" bölümünü izle.

## Dürüstlük notları (değerlendirici için)
- Gerçek kişi kaydı yok; karakter özgün çizim, ses Piper (CC0) ile üretilmiş sentetik Türkçe ses, etiket "Sentetik demo sesi".
- Yol B: 127 klip + 234 ses dosyası + 1 bekleme döngüsü (`public/clips/tts/`). Bonus 1: yerel kurallar ↔ Jev fark tablosu; ikinci bir LLM yok.
- Mock Jev sayıları hat testidir, Jev başarısı değildir.
- Altın set beklentisi değişen kayıtlar: `n05`, `h02`, `b02` (gerekçe README'de).
