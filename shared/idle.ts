/** Kullanıcı bir süre yazmadığında oynayan kısa, esprili replikler. API çağırmaz, sohbet durumunu değiştirmez. */
export interface IdleLine { id: string; say: string }
export const IDLE_LINES: IdleLine[] = [
  { id: "IDLE_1", say: "Ben buradayım, çayım da tazelendi. Aklına ne gelirse yaz, istersen CV'den başlayalım." },
  { id: "IDLE_2", say: "Ekran mı dondu, sen mi düşünüyorsun? Düşünene saygım sonsuz, acele yok." },
  { id: "IDLE_3", say: "Bu kadar sakin durursan seni mülakatta soğukkanlı aday diye yazarım. Ama bir soru yazsan daha iyi olur." },
  { id: "IDLE_4", say: "Kalemimi üç kere düşürdüm, kimse görmedi. Sen de bir şey sor, ödeşelim." },
  { id: "IDLE_5", say: "Bekliyorum. Profesyonel bekleyiciyim, CV'me bile yazdım." },
  { id: "IDLE_6", say: "Sessizlik güzel ama başvurular kendi kendine gitmiyor. Hadi, bir cümle yaz, gerisini birlikte toparlarız." },
];
/** İlk replik 25 sn sonra, sonra 45 ve 70 sn; bir sessizlik boyunca en fazla 3 kez. */
export const IDLE_DELAYS_MS = [25_000, 45_000, 70_000];
