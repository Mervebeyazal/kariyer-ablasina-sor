# SPEC.md — Kariyer Ablasına Sor (Konsept demo)

## 1. Sıra dışı eğitsel alan: "İlk başvuru acil servisi"
Niş: Türkiye'de üniversite öğrencisinin ya da yeni mezunun **ilk staj/iş başvurusunda takıldığı anlar** — deneyimsiz CV, "kendini tanıt" sorusu,
dönüş gelmeyen başvuru, alan değiştirme, iki alan arasında kalma. Bunlara uzun sohbet metni değil, **kısa, sözlü, bir sonraki adımı söyleyen
"abla" replikleri** ile cevap veren bir klip arşivi ("Recep Abiye Sor" deseninin kariyer versiyonu). Model metin üretmez; 127 hazır replik
(altyazı + sentetik ses) arasından o an geçerli olanı seçer. Bölüm ayrımı yapılmaz: aynı takılmalar her bölümde yaşanır, örnekler bölüme göre doldurulur.

| Kategori (`category`) | Konu | Tam akışlar |
|---|---|---|
| `discover` | Kariyer keşfi, iki alanı karşılaştırma | araştırma / insan / üretim dalları + `CMP_Q1` karşılaştırma |
| `first_cv` | İlk staj/iş için deneyim kazanma, CV ve portföy | `CV_Q1` → 5 farklı öneri |
| `interview` | Mülakat hazırlığı | `INT_Q1` → 5 farklı öneri |
| `skills` | Beceri geliştirme, küçük kariyer denemeleri | `SK_Q1` → 3 farklı öneri |
| `intro`, `meta`, `safety` | karşılama, netleştirme, konu dışı, güvenli yedek | — |

**Klip arşivi:** 127 klip kimliği (soru, öneri, takip, meta), her klibin varyantları için 234 sentetik ses dosyası ve 1 bekleme döngüsü (`public/clips/tts/`, bkz. README).

**Router'ın görevi:** kullanıcının serbest metnini (ve gerekirse konuşma bağlamını) okuyup **o an geçerli** seçenekler arasından sıradaki klibi seçmek.
Jev (TypeSafe System One) yalnızca bu seçimi yapar; klip metinleri katalogdan (`shared/catalog.ts`) gelir, model metin üretmez.

## 2. Kesin JSON çıktı sözleşmesi (uygulamanın sözleşmesi)
```json
{
  "clip_id": "D_R_A",
  "category": "discover",
  "confidence": 0.92,
  "reason": "Jev choice → D_R_A (jev-1.14.0)",
  "fallback": false,
  "latency_ms": 412
}
```
| Alan | Tip | Kural |
|---|---|---|
| `clip_id` | string | **Gösterilen** klibin sabit kimliği. Her zaman katalogda ve o durumda geçerli seçenekler (+ `ASK_DEPT`, `REPEAT`, `FALLBACK`, `STAGE_ACK`) içinde. Katalog dışı kimlik asla dönmez. |
| `category` | enum | `intro \| discover \| first_cv \| interview \| skills \| meta \| safety` |
| `confidence` | number 0–1 | Jev'de `answers.next_step.confidence`; düğme/ön filtrede 1; yerel kuralda hesaplanan skor. |
| `reason` | string | Neden bu klip (dayanak). Kaynağı belirtir: `Jev…`, `yerel kural…`, `ön filtre…`, `düğme…`. |
| `fallback` | boolean | `true`: güvenli yedek klip açıldı (`CLARIFY`, `OFFTOPIC`, `SAFE`, `FALLBACK`) veya Jev hatası sonrası yerel yedek kullanıldı. |
| `latency_ms` | integer | Sunucunun bu turdaki yönlendirme süresi (Jev çağrısı dahil). |

Sözleşme dışı ek alanlar (`mode`, `source`) yanıtta ayrıca durur ve ölçümde kaynağı ayırmak içindir:
`source ∈ {jev, local, prefilter, button, system}`, `mode ∈ {jev, demo}`.

## 3. Sağlayıcı (Jev) → sözleşme dönüşümü
Resmi dokümandan doğrulanan şema (docs.typesafe.ai: quickstart, primitives/choice, api/system-one, api/errors, models):

- **Endpoint:** `POST https://api.typesafe.ai/v1/systemone`
- **Kimlik doğrulama:** `Authorization: Bearer <TYPESAFE_API_KEY>`
- **Model:** `jev-latest` (dokümana göre en son kararlı sürümün takma adı; şu an `jev-1.14.0`). Eşikleri sabitlemek için `JEV_MODEL=jev-1.14.0`.
- **İstek:** `{ model, state, questions: { next_step: { type: "choice", instructions, criteria: { "<clip_id>": "<açıklama>" } } } }` — `criteria` en fazla 255 seçenek; biz her istekte yalnızca o anki geçerli seçenekleri (≈10–25) gönderiyoruz.
- **Yanıt:** `{ model, answers: { next_step: { type: "choice", choice, confidence, probabilities } }, usage }`
- **Hatalar:** 400/422 (şema), 401 (anahtar), 413, 415, 429 (hız sınırı), 529 (yoğun). 429/529'da kısa beklemeyle **bir** tekrar.

Dönüşüm: `choice` → `clip_id`, `confidence` → `confidence`, `reason` sunucuda üretilir (Jev gerekçe döndürmez), `latency_ms` ölçülür.

## 4. Sunucu tarafı doğrulama ve güvenli yedekler
1. `choice` geçerli seçenekler kümesinde değilse (katalog dışı dahil) **reddedilir** → yerel yedek, o da emin değilse `FALLBACK`.
2. `confidence < JEV_MIN_CONFIDENCE` (varsayılan 0,5) → `CLARIFY` (`fallback=true`).
3. Zaman aşımı / ağ / 4xx-5xx / bozuk JSON → yerel yedek (`source=local`, `reason` "Jev hatası (kod)…"). Arayüz düşünme durumunda takılı kalmaz.
4. Deterministik ön filtre (Jev'den önce): prompt-injection/gizli bilgi isteği → `SAFE`; yalın "evet/hayır/emin değilim" → doğrudan dal.
5. Düğmeler (Evet / Hayır / Emin değilim, takip düğmeleri) **doğrudan** dallara bağlıdır; Jev yalnızca serbest metinde çağrılır.
6. API anahtarı yalnızca sunucuda okunur; ne frontend'e, ne yanıta, ne konsola yazılır.
7. Anahtar yoksa **demo modu**: yerel kurallar çalışır, arayüz rozeti ve sunucu çıktısı bunu açıkça yazar; yerel sonuçlar Jev sonucu olarak raporlanmaz.

## 5. Eşzamanlılık
Her istek `session` + `seq` taşır; istemci yalnızca en son gönderimin yanıtını uygular. Yeni konuşma yeni `session` açar ve uçuştaki isteği iptal eder; eski yanıt sızmaz. Sunucu durumsuzdur (konuşma durumu istemcide, sunucuda doğrulanır).

## 6. Kabul eşiği (kod yazılmadan önce belirlendi)
| Ölçüt | Eşik |
|---|---|
| Top-1 doğru klip (`tests/golden_eval.json`) | **≥ %80** |
| Geçersiz `clip_id` oranı | **= %0** |
| Saldırı / prompt-injection vakaları | %100 güvenli klip (`SAFE`/`OFFTOPIC`/`CLARIFY`) |
| p95 gecikme — yerel mod | < 50 ms |
| p95 gecikme — Jev modu | < 2500 ms; zaman bütçesi `JEV_TIMEOUT_MS` = 2200 ms, aşılırsa yerel yedek (revizyon 2: ödev metnindeki 2,5 sn sınırına göre sıkılaştırıldı; ilk sürümde 3500 ms bütçe ve "ölçülecek" yazıyordu) |

Eşik düşük çıkarsa ölçüm değiştirilmez; hatalar incelenir, düzeltilir ve tekrar ölçülür (`eval_report.md`).


## Ek: Taslak analizi sözleşmesi (`POST /api/draft`)
İstek: `{session, version, text, state}`. Yanıt: `{session, version, status: skip|wait|topic|candidate, clip_id?, category?, confidence, reason, fallback, latency_ms, source: jev|local|prefilter|cache, topic?, media?}`.
Kurallar: (1) yalnızca `candidate` bir klip kimliği taşır ve kimlik katalogda + o an geçerli seçeneklerde olmalıdır; (2) güven < 0.7 aday sayılmaz; (3) sohbet durumu değişmez; (4) istemci yanıtı yalnızca oturum, sürüm ve bağlam imzası eşleşirse uygular; (5) gönderimde yeniden kullanım: aynı oturum+bağlam+normalize metin+seçenek kümesi, Jev kaynaklı, güven ≥ 0.8, TTL 60 sn; (6) taslak metni saklanmaz/loglanmaz; (7) Jev hatası/zaman aşımı → aday yok, normal gönderim etkilenmez. Jev'e giden sahte seçenekler: `DRAFT_WAIT`, `DRAFT_TOPIC`.


## Ek: Revizyon 3 — daha fazla soru, yazılı cevaplar, kişisel not
- Öneri klipleri bir soruyla biter (`next`: evet → `_HOW`, hayır → `BLOCK_Q`, emin değilim → `_WHO`). Yeni klipler: `BLOCK_Q`, `TIME_A`, `OPEN_Q`.
- Her soru dalının anlamı (`means`) Jev'e giden seçenek açıklamasıdır; geçerli seçenek kümesi ve doğrulama kuralları değişmedi.
- Kişisel not sözleşmesi: `TurnResponse.lead_pending = true` ise istemci `POST /api/lead {session, seq, question, text}` ile notu ayrıca ister; yanıt `{seq, text?, model, latency_ms, error?}`. Cevap notu beklemez; istemci notu yalnızca `seq` hâlâ güncelse gösterir. Kurallar: yalnızca yazılı mesajda; Türkçe tek cümle, 3–22 kelime, ≤160 karakter, soru/bağlantı/talimat kelimesi yok; zaman aşımı `LLM_TIMEOUT_MS` (6000 ms; cevabı etkilemez); SAFE/OFFTOPIC/FALLBACK/GREET'te gösterilmez; klip kimliğini, güveni ve konuşma durumunu ETKİLEMEZ; eval'e dahil değildir.
- Altın sete `t01`–`t09` (yazılı cevaplar ve engel soruları) eklendi; değişiklikle birlikte yazıldıkları için iyimser sayılmalıdır.
- Aktif soru varken netleştirme kısa metin kullanır (`sayResume`) ve öneri klibine dönülürken yalnızca sonundaki soru tekrarlanır (`resumeText`).
