# Gerçek klipleri bağlama

Şu an klip yok; uygulama çizim animasyonu + altyazı ile çalışır.
İzinli bir MP4/WebM eklemek için dosyayı bu klasöre koyun ve `manifest.json` içine klip kimliğini eşleyin:

```json
{ "D_R_A": "/clips/d_r_a.mp4", "D_R_A_HOW": "/clips/d_r_a_how.mp4" }
```

Kimlikler `shared/catalog.ts` içindeki sabit klip kimlikleridir. Sunucuyu yeniden başlatın. Video açılmazsa
ilgili altyazıyla konuşma devam eder; bir sonraki olası kliplerin videoları önceden yüklenir.
