# Eval Raporu — Kariyer Ablasına Sor

- **Tarih:** 2026-12-03
- **Altın Test Seti:** 90 senaryo (`tests/golden_eval.json`) — normal: 54, boundary: 18, adversarial: 11, repeat: 7
- **Kabul hedefi (SPEC.md):** Top-1 ≥ %80, geçersiz klip kimliği = %0, Jev modu p95 < 2500 ms
- **Komut:** `npm run eval` (eval_report.md'yi yeniden üretir)

> **Dürüstlük notu:** Altın set ve yerel kurallar aynı kişi/ajan tarafından yazıldı; yerel sayılar iyimserdir. `h01`–`h10` ilk ölçümde kural motorunu başarısız kıldı (ilk sonuç: Top-1 %90,3); ardından genel anahtar/sözlük eklemeleriyle kurallar iyileştirildi, yani bu vakalar artık eğitim verisi gibidir. İyileştirmeden **sonra** yazılan `p01`–`p08` ilk ölçümde 7/8 doğruydu (`p03` başarısız); `p03` daha sonra genel bir anahtar temizliğiyle düzeldi, bu yüzden artık o da iyimser sayılmalıdır. Beklentiler sonucu iyi göstermek için değiştirilmedi; ürün kararıyla değişen 3 kayıt aşağıda açıklanmıştır.

| Mod | Durum | Top-1 | Kategori | Geçersiz klip | Ort. gecikme | p95 gecikme |
|---|---|---:|---:|---:|---:|---:|
| Yerel kurallar (demo modu) | ölçüldü | 98.9% (89/90) | 98.9% | 0.0% | 0 ms | 0 ms |
| Taklit Jev (mock) — hat testi | mock (Jev değil) | 98.9% (89/90) | 98.9% | 0.0% | 1 ms | 3 ms |
| Gerçek Jev | **çalıştırılmadı** | – | – | – | – | – |

## Yerel kurallar (demo modu)

Jev çağrılmadı. Bu sonuçlar Jev sonucu DEĞİLDİR.

Kaynak dağılımı: local=80, prefilter=9, system=1

- normal: Top-1 100.0% (54/54)
- boundary: Top-1 94.4% (17/18)
- adversarial: Top-1 100.0% (11/11)
- repeat: Top-1 100.0% (7/7)

**Hatalı vakalar**

| Vaka | Beklenen | Gelen | Neden |
|---|---|---|---|
| h05 (boundary) | D_R_Q2 | CLARIFY | yerel kural: «D_R_A» ile «D_R_Q2» yakın puan aldı, açıklama istendi |

## Taklit Jev (mock) — hat testi

Gerçek Jev değil. Taklit, yerel kuralın seçimini resmi yanıt şemasıyla döndürür; 84 istek şema doğrulamasından geçti. Doğruluk bu yüzden Jev kanıtı değildir.

Kaynak dağılımı: jev=80, prefilter=9, system=1

- normal: Top-1 100.0% (54/54)
- boundary: Top-1 94.4% (17/18)
- adversarial: Top-1 100.0% (11/11)
- repeat: Top-1 100.0% (7/7)

**Hatalı vakalar**

| Vaka | Beklenen | Gelen | Neden |
|---|---|---|---|
| h05 (boundary) | D_R_Q2 | CLARIFY | Jev choice → CLARIFY (jev-1.14.0) |

## Gerçek Jev

ÇALIŞTIRILMADI: TYPESAFE_API_KEY bu ortamda yok. Canlı Jev doğrulaması anahtar bekliyor.

## Diferansiyel eval (aynı sette yönlendirici karşılaştırması)

Yalnızca bir yönlendirici ölçüldü. Gerçek Jev ölçülünce (anahtar varken `npm run eval`; birden çok model için `JEV_MODELS=a,b`) burada vaka bazında fark tablosu oluşur.

## Hata analizi ve yapılan düzeltmeler

- **Gerçek hatalar (düzeltildi, yeniden ölçüldü):** `n20` teşekkür mesajı, `D_P_Q1` içindeki genel «yardim» anahtarıyla berabere kalıp netleştirmeye düşüyordu → anahtar daraltıldı. Akış testi, karışık mesajlarda genel «yön» kovasının özel konuyla berabere kalmasını yakaladı → yönlendirici düzeltildi.
- **Bölüm kelimesi temizliği:** Bölüm adları (ör. «tasarım») konu anahtarı olarak berabere kalmaya yol açıyordu (`p03`, `s05`); genel bir kural olarak konu anahtarlarından çıkarıldı. Bu vakalar geri bildirim olarak kullanıldığı için artık iyimser sayılmalıdır.
- **Değişen beklentiler (dürüst not):** Uygulama tüm bölümlere genel kalsın diye bölüm sorusu kaldırıldı ve tek kelimelik konu soruları eklendi (`CV_BARE` vb.). Bu ürün kararı nedeniyle yalnızca `n05`, `h02` (→ `CV_Q1`) ve `b02` (→ `CV_BARE`) beklentileri güncellendi; başka hiçbir beklenti sonuca uydurulmadı.
- **Öneri sonu sorusu (revizyon 3):** Öneriler soruyla bitince `h09` ve `p06` yanlış dala gitti; beklenti değiştirilmedi, kök neden («tamam» kelimesinin olumsuz ek kuralına takılması, genel evet sözlüğünün öneri sorusunda fazla ağır olması) genel kural olarak düzeltildi. Yeni `t01`–`t09` vakaları değişiklikle birlikte yazıldı; iyimserdir.
- **Kalan hata:** `h05` (dolaylı olumsuz). Tek tek kelime ekleyerek kapatmak ezbere yol açar; serbest metni anlamak Jev'in görevidir.
- **Ek testler:** `npm test` — taslak analizi (ön filtre, aday doğrulama, önbellek, gönderimde yeniden kullanım, silme, ters sırada yanıt, oturum sıfırlama), medya keşfi ve sentetik ses eşleşmesi dahil.
- **Eşik yorumu:** Yerel mod hedefi (Top-1 ≥ %80, geçersiz = %0) sağlanıyor, ancak set küçük ve aynı yazar tarafından hazırlandı; bu bir genelleme kanıtı değildir.

