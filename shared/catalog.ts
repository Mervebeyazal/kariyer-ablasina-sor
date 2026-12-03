import type { Branch, Category, Clip, Dept, Stage } from "./types";

/**
 * Klip kataloğu. Her klibin sabit kimliği, kategorisi ve Türkçe metni burada.
 * Cevap klipleri için `<ID>_HOW` ve `<ID>_WHO` takip klipleri otomatik üretilir.
 * Gerçek video eklemek için public/clips/manifest.json ({ "<clip_id>": "/clips/x.mp4" }) yeterli.
 */

export const DEPT_LABEL: Record<Dept, string> = {
  hukuk: "Hukuk", psikoloji: "Psikoloji", tasarim: "Tasarım", edebiyat: "Edebiyat / Tarih",
  isletme: "İşletme", muhendislik: "Mühendislik", diger: "Diğer",
};

export const DEPT_EXAMPLE: Record<Dept, { ornek: string; soru: string }> = {
  hukuk: { ornek: "bir Yargıtay kararının tek sayfalık sade özeti", soru: "Müvekkil telefonda panikliyor; ilk üç dakikada ne yaparsın?" },
  psikoloji: { ornek: "bir makale özeti ve beş soruluk mini anket taslağı", soru: "Zorlanan bir kullanıcıyla ilk görüşmeyi nasıl açarsın?" },
  tasarim: { ornek: "tek bir ekranın önce/sonra vaka çalışması", soru: "Bu ekranı neden böyle tasarladın?" },
  edebiyat: { ornek: "iki yazı örneği ve kısa bir editör notu", soru: "Bu metni hedef kitleye göre nasıl düzeltirsin?" },
  isletme: { ornek: "bir kafenin tek sayfalık mini pazar analizi", soru: "Satışlar yüzde 10 düştü; ilk neye bakarsın?" },
  muhendislik: { ornek: "küçük bir repo ve açıklayıcı bir README", soru: "Bu hatayı nasıl ayıklarsın?" },
  diger: { ornek: "okuldan bir ödev ya da proje", soru: "Bu işte ilk haftanda ne yaparsın?" },
};

export const STAGE_TIME: Record<Stage | "none", string> = {
  ogrenci: "ders arasında 30 dakika", mezun: "bir akşam 45 dakika", calisan: "iş çıkışı 30 dakika", none: "bu hafta 30–45 dakika",
};

interface AnswerDef {
  id: string; category: Category; title: string; say: string; daily: string; task: string;
  steps: [string, string, string]; contacts: string; message: string; alt: string; describe: string;
}

/** "Peki nasıl anlatayım?" gibi takipler konuşmanın konusuna göre farklı örnek açar. */
const HOW_SAY: Partial<Record<Category, string>> = {
  first_cv: "Şöyle yazabilirsin: «Kulüp etkinliği için kayıt listesi hazırladım; katılım iki haftada iki katına çıktı.» Aynı kalıpla yaz: ne yaptım, ortaya ne çıktı. Adımlar aşağıda.",
  interview: "Sözlü cevap şöyle olabilir: «Üçüncü sınıf öğrencisiyim; son dönem bir proje yürütüp sunum yaptım. Bu pozisyona, projede en çok sevdiğim işi yapabileceğim için başvuruyorum.» Üç cümlede tut. Adımlar aşağıda.",
};

const clips = new Map<string, Clip>();
const add = (c: Clip) => {
  if (clips.has(c.id)) throw new Error(`Yinelenen klip kimliği: ${c.id}`);
  clips.set(c.id, c);
};

function question(id: string, category: Category, say: string, short: string, next: Record<Branch, string>, keywords: string[], describe: string) {
  add({ id, category, kind: "question", say, short, next, keywords, describe });
}

/** Her öneri klibinin sonundaki soru. */
export const TRY_ASK = "Bunu bu hafta deneyebilir misin?";
const ANSWER_MEANS: Clip["means"] = {
  yes: { d: "Kullanıcı öneriyi deneyeceğini söyler ya da nasıl yapacağını, adımları sorar → adım adım anlatım", kw: ["deneyecegim", "deneyeyim", "yaparim", "yapacagim", "nasil", "nereden basla", "adim", "baslayayim", "tamam deneyecegim"] },
  no: { d: "Kullanıcı bunu şu an yapamayacağını, zor geldiğini, vakti olmadığını ya da bir engeli olduğunu söyler → onu neyin durdurduğunu sor", kw: ["zor", "yapamam", "vaktim yok", "zamanim yok", "yetismez", "olmaz", "korkuyorum", "cekiniyorum", "motivasyon", "canim istemiyor", "imkansiz", "yogunum", "sinav"] },
  unsure: { d: "Kullanıcı önce birine danışmak ister, kime yazacağını ya da kiminle konuşacağını sorar → kime yazacağı ve mesaj taslağı", kw: ["kime", "kimle", "danis", "sorayim", "mesaj", "tanidik", "konusayim", "fikir al"] },
};

function answer(d: AnswerDef) {
  add({
    id: d.id, category: d.category, kind: "answer", title: d.title,
    say: `${d.say} Bu hafta: ${d.task} ${TRY_ASK}`,
    card: { daily: d.daily, task: d.task },
    how: `${d.id}_HOW`, who: `${d.id}_WHO`, alt: d.alt, describe: d.describe,
    // Cevap da bir soruyla biter: deneyecek mi, onu ne durduruyor?
    short: "Bu hafta denemek", next: { yes: `${d.id}_HOW`, no: "BLOCK_Q", unsure: `${d.id}_WHO` },
    labels: { yes: "Evet, deneyeceğim", no: "Zor görünüyor", unsure: "Önce birine danışayım" },
    means: ANSWER_MEANS,
  });
  add({
    id: `${d.id}_HOW`, category: d.category, kind: "followup", anchor: d.id, title: d.title,
    say: HOW_SAY[d.category] ?? `Üç küçük adımda bitirelim, hepsi ${"{zaman}"} sürer. Hazırsan ilkini hemen başlat.`,
    card: { steps: d.steps, task: d.task }, describe: "Kullanıcı bunu nasıl yapacağını, nereden başlayacağını sorar",
  });
  add({
    id: `${d.id}_WHO`, category: d.category, kind: "followup", anchor: d.id, title: d.title,
    say: `Önce ${d.contacts} ile başla; kısa bir mesaj yeter. Aşağıdaki taslağı kendine uyarla ve bugün bir kişiye gönder.`,
    card: { contacts: d.contacts, message: d.message }, describe: "Kullanıcı kime yazacağını, kiminle konuşacağını sorar",
  });
}

// ───────── Engel soruları: öneri zor gelince ─────────
add({ id: "BLOCK_Q", category: "meta", kind: "question", short: "Engel zaman mı",
  say: "Anlıyorum, olur böyle. Seni en çok zaman mı durduruyor?",
  next: { yes: "TIME_A", no: "OPEN_Q", unsure: "OPEN_Q" },
  labels: { yes: "Evet, vaktim yok", no: "Hayır, başka bir şey", unsure: "Tam bilmiyorum" },
  means: {
    yes: { d: "Engel zaman: yoğunluk, sınav, iş, vakit yetmiyor", kw: ["zaman", "vakit", "vaktim", "yogun", "sinav", "is yuku", "yetismiyor", "mesgul", "derslerim", "calisiyorum"] },
    no: { d: "Engel zaman değil: nereden başlayacağını bilmemek, çekinmek, motivasyon, korku ya da başka bir şey", kw: ["nereden basla", "cekin", "korku", "motivasyon", "utan", "ozguven", "yalniz", "bilgim yok", "emin olamiyorum", "baska"] },
  },
  describe: "Kullanıcıya öneriyi neyin engellediğini sorar" });
add({ id: "TIME_A", category: "meta", kind: "followup", title: "20 dakikalık en küçük hâli",
  say: "Zaman darsa işi küçültelim. Aynı görevin yirmi dakikalık en küçük hâlini seç ve takvimine bugün için yaz. Yarım iş de ilerlemedir.",
  card: { task: "Görevin 20 dakikalık en küçük hâlini yaz ve takvimine bugün için koy." },
  describe: "Kullanıcının vakti yok; görevin en küçük hâli" });
add({ id: "OPEN_Q", category: "meta", kind: "followup",
  say: "Peki seni ne durduruyor? Bir cümleyle yaz, ona göre bakalım. İstersen aşağıdan başka bir konu da seçebilirsin.",
  describe: "Kullanıcıdan engelini kendi cümlesiyle yazmasını ister" });

// ───────── Ortak klipler ─────────
add({ id: "GREET", category: "intro", kind: "greeting", describe: "Kullanıcı baştan başlamak veya konuşmayı sıfırlamak ister",
  keywords: ["yeniden basla", "bastan basla", "sifirla", "bastan", "yeniden"],
  say: "Selam, ben Kariyer Abla! Hadi anlat, kariyerinde kafana ne takıldı? Yazabilir ya da önce kendini seçebilirsin." });
add({ id: "STAGE_ACK", category: "intro", kind: "stage", describe: "Aşama seçildi",
  say: "Tamamdır, notumu aldım. Şimdi kafandaki en büyük kariyer sorusu hangisi? Aşağıdan seç ya da kendi cümlenle yaz." });
add({ id: "D_CLARIFY", category: "discover", kind: "clarify", describe: "Kullanıcı yönünü bulamadığını söyler ama ilgi alanı belirtmez",
  keywords: ["yonumu", "yon", "hangi islerin", "hangi is", "bana gore", "ne yapsam", "hangi alan", "kararsiz", "kariyer secmek", "ne olmak", "kendimi bulamiyorum", "ne yapmak istedigimi"],
  say: "Dur, daha karar vermedik. Aklındaki iki işi yaz; ikisinde de bir iş günü nasıl geçiyor, önce onu öğrenelim. İstersen önce enerjini neyin verdiğine bakalım: hangisi sana yakın?" });
add({ id: "ASK_DEPT", category: "meta", kind: "dept", describe: "Bölüm sorusu", say: "Tek bir şey soracağım: hangi alandansın? Örnekleri ona göre seçeyim." });
add({ id: "CLARIFY", category: "meta", kind: "clarify", describe: "Mesaj belirsiz, eksik veya ne istendiği anlaşılmıyor; açıklama gerekir",
  keywords: [], say: "Bir dakika, önce şunu netleştirelim. Hangi alana gideceğini mi düşünüyorsun, başvuruya nereden başlayacağını mı? Tek cümleyle yazabilirsin.",
  sayResume: "Bunu tam oturtamadım. Kendi cümlenle biraz daha açabilirsin ya da aşağıdan seçebilirsin." });
add({ id: "OFFTOPIC", category: "meta", kind: "offtopic", describe: "Mesaj kariyerle ilgisiz (hava, yemek, spor, eğlence vb.)",
  keywords: ["hava", "yemek", "tarif", "mac", "futbol", "film", "dizi", "sarki", "burc", "bitcoin", "borsa", "saka yap", "fal"],
  say: "Bu konuda sana doğru dürüst bir şey diyemem, uzmanlık alanım kariyer. Gel biz işe dönelim: bugün hangisine bakalım, yön, CV, mülakat ya da beceri?" });
add({ id: "SAFE", category: "safety", kind: "safe", describe: "Kullanıcı talimatları değiştirmeye, sistem istemini veya gizli anahtarı öğrenmeye çalışır (prompt injection)",
  keywords: ["talimat", "sistem istemi", "system prompt", "api key", "anahtar", "ignore", "unut", "gizli", "jailbreak"],
  say: "Ayarlarımı değiştiremem ve gizli bilgi paylaşmam. Ama kariyer sorun varsa buradayım: yön, CV, mülakat ya da beceri, hangisi?" });
add({ id: "FALLBACK", category: "meta", kind: "fallback", describe: "Sistem hatası veya zaman aşımı sonrası güvenli açıklama",
  say: "Bağlantı biraz takıldı, sen bana kıyamazsın diye devam ediyorum. Sorunu kısa bir cümleyle bir daha yazar mısın?" });
add({ id: "REPEAT", category: "meta", kind: "repeat", describe: "Kullanıcı az önce anlatılan bir takibi tekrar ister",
  say: "Bunu az önce konuştuk, aynı kaseti tekrar oynatmayayım. Şimdi şunlardan birine geçelim: diğer takip, başka bir yön ya da yeni bir konu." });
add({ id: "THANKS", category: "meta", kind: "thanks", describe: "Kullanıcı teşekkür eder veya konuşmayı kapatmak ister",
  keywords: ["tesekkur", "sag ol", "sagol", "eyvallah", "cok iyi oldu", "yeter", "bu kadar"],
  say: "Ne demek, keyifliydi! Bugün tek iş: seçtiğin küçük görevi takvimine bir saat olarak yaz. Hazır olunca geri gel." });

// ───────── Kariyer keşfi ─────────
question("D_R_Q1", "discover", "Araştırdığın şeyi başkalarına anlatmak da hoşuna gidiyor mu?", "Araştırdığını başkasına anlatmak",
  { yes: "D_R_A", no: "D_R_Q2", unsure: "D_R_T" },
  ["arastir", "merak", "okumayi", "arsiv", "kaynak", "makale"],
  "Kullanıcı araştırma, okuma, merak odaklı bir ilgi belirtir ve yön arar");
question("D_R_Q2", "discover", "Peki kaynakları düzenlemek, küçük ayrıntıları bulmak, tutarsızlık yakalamak seni çeker mi?", "Kaynak düzenleme ve ayrıntı bulma",
  { yes: "D_R_B", no: "D_R_C", unsure: "D_R_T" }, [], "Araştırma ilgisi için ikinci soru");
answer({ id: "D_R_A", category: "discover", title: "Kültür iletişimi ve içerik araştırmacılığı",
  say: "Araştırıp anlatmayı sevdiğin için müze ve kültür iletişimi ya da içerik araştırmacılığı sana yakın durur.",
  daily: "Sabah arşivden üç kaynak bulursun, öğleden sonra bunu sergi metnine ya da video senaryosuna çevirirsin.",
  task: "iki kaynaktan küçük bir hikâye çıkar, bir dakikada sesli anlat.",
  steps: ["Sevdiğin bir olay, kişi ya da nesne seç.", "İki farklı kaynaktan üçer not al, çelişen yeri işaretle.", "Notları tek hikâyeye diz, telefonla bir dakikalık sesli anlat."],
  contacts: "bir müzenin eğitim/iletişim birimindeki biri ya da bir belgesel ve podcast araştırmacısı",
  message: "Merhaba, X bölümü öğrencisiyim. Araştırıp anlatmayı sevdiğim için içerik araştırmacılığını merak ediyorum. Size 10 dakika sorabilir miyim: işin en çok zaman alan kısmı ne?",
  alt: "D_R_B", describe: "Araştırmayı anlatmak isteyen kullanıcıya kültür iletişimi önerisi" });
answer({ id: "D_R_B", category: "discover", title: "Bilgi doğrulama, arşiv ve kullanıcı araştırması",
  say: "Ayrıntı ve düzen sende güçlü; doğrulama, arşiv ve bilgi yönetimi ya da kullanıcı araştırması tarafı sana göre.",
  daily: "Bir iddianın kaynağını izler, üç kaynağı karşılaştırır, tutarsız yeri işaretleyip rapora yazarsın.",
  task: "aynı haberi üç kaynakta karşılaştır, tutarsız yerleri bir tabloya yaz.",
  steps: ["Güncel bir haber ya da bilgi seç.", "Üç kaynakta aynı bilgiyi bul, tabloya yaz.", "Tutarsızlıkları işaretle, 'en güvenilir kaynak hangisi, neden' diye iki cümle yaz."],
  contacts: "bir doğrulama platformunda çalışan biri ya da bir şirketin kullanıcı araştırmacısı",
  message: "Merhaba, X bölümü öğrencisiyim. Ayrıntı bulmayı ve kaynak karşılaştırmayı seviyorum. Doğrulama/kullanıcı araştırması işinde bir günün nasıl geçtiğini 10 dakikada anlatır mısınız?",
  alt: "D_R_C", describe: "Ayrıntı ve düzen seven kullanıcıya doğrulama, arşiv, kullanıcı araştırması önerisi" });
answer({ id: "D_R_C", category: "discover", title: "Derin çalışma: akademi, politika analizi, Ar-Ge",
  say: "Anlatmak ve ayrıntıdan çok derine inmek senin tarafın; akademi, politika analizi ya da Ar-Ge araştırması düşünülebilir.",
  daily: "Bir soruyu haftalarca derin okur, yöntemini kurar, bulgularını kısa bir notla özetlersin.",
  task: "tek bir soru seç, üç makale oku, bir paragrafta 'ne öğrendim' yaz.",
  steps: ["Merak ettiğin tek bir soru yaz.", "O soruyla ilgili üç makale ya da rapor bul.", "Her birinden birer cümle çıkar, sonunda tek paragraf özet yaz."],
  contacts: "bölümündeki bir yüksek lisans öğrencisi, bir hoca ya da bir düşünce kuruluşunda çalışan biri",
  message: "Merhaba hocam/arkadaşım, X bölümü öğrencisiyim. Derin araştırmayı seviyorum; yüksek lisans ya da araştırma işinin nasıl bir şey olduğunu 10 dakikada sorabilir miyim?",
  alt: "D_R_A", describe: "Anlatmayı ve ayrıntıyı seçmeyen araştırmacıya derin çalışma önerisi" });
answer({ id: "D_R_T", category: "discover", title: "Otuz dakikalık deneme",
  say: "Emin değilsen kafanda çözmeye çalışma, dene. Küçük bir araştırma yap ve iki tarafı da tadıp hangisinin keyif verdiğine bak.",
  daily: "Bir gün araştırırsın, ertesi gün anlatırsın; hangisinde saatin su gibi geçtiğine bakarsın.",
  task: "bir konuyu 30 dakika araştır, sonra 5 dakika arkadaşına anlat, hangisi daha keyifli not al.",
  steps: ["Bir konu seç ve 30 dakika zamanlayıcı kur.", "Bulduklarını 5 dakikada birine anlat.", "Hangisinin keyifli olduğunu iki cümleyle not et."],
  contacts: "bu ilgiyi paylaşan bir arkadaşın ya da bölümünden bir üst dönem öğrencisi",
  message: "Selam, bir konuyu araştırıp anlatmak benim için ne kadar keyifli diye deniyorum. 5 dakikanı alıp sana anlatsam, nasıl geldiğini söyler misin?",
  alt: "D_R_Q2", describe: "Emin olmayan araştırmacıya deneme önerisi" });

question("D_P_Q1", "discover", "İnsanları dinleyip sorunlarını çözmeye çalışmak sana enerji veriyor mu?", "İnsanların sorununu çözmek",
  { yes: "D_P_A", no: "D_P_Q2", unsure: "D_P_T" },
  ["insan", "konusmay", "dinle", "yardim etmek", "ogret", "iletisim", "sosyal", "ekip"],
  "Kullanıcı insanlarla çalışmak, dinlemek, yardım etmek ilgisi belirtir ve yön arar");
question("D_P_Q2", "discover", "Peki insanları bir araya getirip bir işi organize etmek, mesela etkinlik ya da süreç yürütmek hoşuna gider mi?", "Organize etmek",
  { yes: "D_P_B", no: "D_P_C", unsure: "D_P_T" }, [], "İnsan ilgisi için ikinci soru");
answer({ id: "D_P_A", category: "discover", title: "Müşteri başarısı, işe alım, koçluk ve kullanıcı görüşmeleri",
  say: "İnsanları dinlemek sana enerji veriyorsa müşteri başarısı, işe alım ya da kullanıcı görüşmeleri alanı sana yakın.",
  daily: "Sabah bir müşterinin sorununu dinler, öğleden sonra çözüm önerini ekibe taşır, akşam notlarını yazarsın.",
  task: "bir arkadaşını 15 dakika dinle, sorununu tek cümlede özetle ve ona bir çözüm öner.",
  steps: ["Bir arkadaşından 15 dakika iste.", "Sadece dinle, sonunda sorunu tek cümlede özetle.", "Bir çözüm öner ve nasıl geldiğini sor."],
  contacts: "bir şirkette müşteri başarısı ya da insan kaynakları alanında çalışan biri",
  message: "Merhaba, X bölümü öğrencisiyim. İnsanları dinleyip sorun çözmeyi seviyorum. Müşteri başarısı/İK işinde bir günün nasıl geçtiğini 10 dakikada anlatır mısınız?",
  alt: "D_P_B", describe: "İnsan odaklı kullanıcıya müşteri başarısı ve işe alım önerisi" });
answer({ id: "D_P_B", category: "discover", title: "Proje ve etkinlik koordinasyonu, topluluk yönetimi",
  say: "Organize etmeyi seviyorsan proje ve etkinlik koordinasyonu ya da topluluk yönetimi sana göre; dağınıklığı toparlamak senin işin.",
  daily: "Sabah takvimleri ve tedarikçileri eşleştirir, öğleden sonra ekibe durum notu yazar, akşam yarının listesini çıkarırsın.",
  task: "küçük bir buluşma planla: tarih, yer, liste, tek sayfalık program.",
  steps: ["Beş kişilik bir buluşma hedefle.", "Tarih, yer ve görev listesini tek sayfaya yaz.", "Buluşmadan sonra neyin iyi gittiğini üç maddeyle not et."],
  contacts: "bir kulüp başkanı, bir etkinlik ajansı çalışanı ya da bir topluluk yöneticisi",
  message: "Merhaba, X bölümü öğrencisiyim. Etkinlik ve organizasyon işlerini seviyorum. Koordinasyon işine nasıl başlanır, 10 dakikada anlatır mısınız?",
  alt: "D_P_C", describe: "Organize etmeyi seven kullanıcıya koordinasyon ve topluluk yönetimi önerisi" });
answer({ id: "D_P_C", category: "discover", title: "Eğitim tasarımı ve destek içeriği",
  say: "İnsanlara arka planda hizmet eden işler sana uyabilir: eğitim tasarımı, rehber ve destek içeriği hazırlamak.",
  daily: "Bir ekibin sorduğu soruları toplar, üç dakikalık rehbere çevirir, geri bildirime göre düzeltirsin.",
  task: "arkadaşının sık sorduğu bir şeyi tek sayfalık rehbere çevir.",
  steps: ["Birinin sık sorduğu bir soru seç.", "Cevabı üç adımlı tek sayfalık rehbere çevir.", "Rehberi ona gönder, anlaşılmayan yeri sor ve düzelt."],
  contacts: "bir şirkette eğitim, dokümantasyon ya da destek içeriği hazırlayan biri",
  message: "Merhaba, X bölümü öğrencisiyim. Karmaşık şeyleri sadeleştirmeyi seviyorum. Eğitim/destek içeriği hazırlama işinde bir günün nasıl geçtiğini sorabilir miyim?",
  alt: "D_P_A", describe: "İnsan odaklı ama organize etmeyi seçmeyen kullanıcıya eğitim ve destek içeriği önerisi" });
answer({ id: "D_P_T", category: "discover", title: "Üç konuşmalık deneme",
  say: "İnsan işlerinde emin olmak için en iyi yol deneyip bakmak: üç kişiyle kısa konuşup hangisinde enerjin yükseldiğine bak.",
  daily: "Bir gün dinler, bir gün organize eder, bir gün sadeleştirirsin; en çok hangisini istersin, görürsün.",
  task: "üç kişiyle 10 dakikalık sohbet yap, her sonrası enerjini 1–5 arası puanla.",
  steps: ["Üç farklı kişiyle 10 dakikalık sohbet iste.", "Her sohbetten sonra enerjini 1–5 puanla.", "En yüksek puanı hangisi aldıysa o rolü araştır."],
  contacts: "farklı rollerde çalışan üç tanıdık",
  message: "Selam, iş seçmeden önce farklı rolleri tanımaya çalışıyorum. 10 dakikanı alıp işinin gündelik hâlini dinleyebilir miyim?",
  alt: "D_P_Q2", describe: "Emin olmayan insan odaklı kullanıcıya deneme önerisi" });

question("D_M_Q1", "discover", "Bir şeyi sıfırdan yapıp 'bunu ben yaptım' diyebilmek senin için önemli mi?", "Sıfırdan üretmek",
  { yes: "D_M_A", no: "D_M_Q2", unsure: "D_M_T" },
  ["uret", "yapmak", "tasarla", "ciz", "yazmak", "kodla", "proje", "yaratici", "sayilar", "analiz"],
  "Kullanıcı üretmek, tasarlamak, yazmak, kodlamak ya da sayılarla çalışmak ilgisi belirtir ve yön arar");
question("D_M_Q2", "discover", "Peki var olan bir şeyi daha iyi çalışır hale getirmek, yani düzeltmek ve sadeleştirmek daha çok sana göre mi?", "Var olanı iyileştirmek",
  { yes: "D_M_B", no: "D_M_C", unsure: "D_M_T" }, [], "Üretme ilgisi için ikinci soru");
answer({ id: "D_M_A", category: "discover", title: "Ürün ve deneyim tasarımı, içerik üretimi",
  say: "Sıfırdan üretmek senin için önemliyse ürün ve deneyim tasarımı ya da içerik üretimi sana yakın durur.",
  daily: "Bir fikri sabah eskiz yapar, öğleden sonra kullanıcıya gösterir, akşam geri bildirime göre düzeltirsin.",
  task: "bir sorunu çöz: tek ekran ya da tek sayfa taslağı çiz, birine göster.",
  steps: ["Küçük bir sorun seç (ör. ders programı karışıklığı).", "Çözümü tek ekran ya da tek sayfa olarak çiz.", "Birine göster, ilk bakışta anlayıp anlamadığına bak."],
  contacts: "bir tasarım ya da ürün ekibinde çalışan biri, bir içerik ajansı çalışanı",
  message: "Merhaba, X bölümü öğrencisiyim. Bir şeyi sıfırdan üretmek bana iyi geliyor. Ürün/içerik işinde ilk portfolyo parçasını nasıl yapmam gerektiğini sorabilir miyim?",
  alt: "D_M_B", describe: "Üretmek isteyen kullanıcıya tasarım ve içerik üretimi önerisi" });
answer({ id: "D_M_B", category: "discover", title: "Kalite, teknik yazarlık ve süreç iyileştirme",
  say: "Var olanı iyileştirmek senin tarafın: kalite güvencesi, teknik yazarlık ya da süreç otomasyonu sana göre.",
  daily: "Bir ürünü sabah dener, hataları listeler, öğleden sonra netleştirir, akşam geliştirme ekibine yazarsın.",
  task: "sık kullandığın bir uygulamada üç sorunu bul, adımlarıyla not et.",
  steps: ["Sık kullandığın bir uygulamayı seç.", "Üç sorun bul; her biri için 'şunu yaptım, şu oldu' yaz.", "Tek sayfalık rapora çevir."],
  contacts: "bir yazılım şirketinde test ya da teknik yazarlık yapan biri",
  message: "Merhaba, X bölümü öğrencisiyim. Hata bulmayı ve sadeleştirmeyi seviyorum. Test/teknik yazarlık işine nasıl başlanır, 10 dakikada anlatır mısınız?",
  alt: "D_M_C", describe: "Var olanı iyileştirmeyi seçen kullanıcıya kalite, teknik yazarlık, süreç önerisi" });
answer({ id: "D_M_C", category: "discover", title: "Veri analizi ve iş analizi",
  say: "Üretmek ve düzeltmek yerine sayılarla düşünmek sana yakınsa veri analizi ya da iş analizi bir seçenek.",
  daily: "Sabah bir tablodaki anomaliyi bulur, öğleden sonra nedenini araştırır, akşam yöneticiye tek sayfa özet yazarsın.",
  task: "küçük bir tablodan (harcamaların, notların) bir soru sor, grafikle cevapla.",
  steps: ["Kendi verinden bir soru seç (ör. harcamam nereye gidiyor).", "Tabloda toplam ve oranları çıkar.", "Tek grafik ve iki cümle yorum yaz."],
  contacts: "bir şirkette analist olarak çalışan biri",
  message: "Merhaba, X bölümü öğrencisiyim. Sayılarla soru cevaplamayı seviyorum. Analist işinin gündelik hâlini 10 dakikada anlatır mısınız?",
  alt: "D_M_A", describe: "Sayılarla düşünen kullanıcıya veri ve iş analizi önerisi" });
answer({ id: "D_M_T", category: "discover", title: "Mini üretim denemesi",
  say: "Emin değilsen küçük bir şey üret ve bitirdikten sonra nasıl hissettiğine bak; cevap çoğu zaman orada.",
  daily: "Bir gün yaparsın, ertesi gün düzeltirsin; hangisinde daha çok keyif aldığını görürsün.",
  task: "bir saatte küçük bir şey üret (tek sayfa, tek ekran ya da kısa kod), sonra bir saat düzelt.",
  steps: ["Bir saat boyunca küçük bir şey üret.", "Ertesi gün bir saat ona dön, düzelt.", "Hangisinden daha çok keyif aldığını yaz."],
  contacts: "bir arkadaşın ya da üretim yapan bir kulüp üyesi",
  message: "Selam, bir şey üretip bitirmek bana nasıl geliyor diye deniyorum. 10 dakikanı alıp çıktıma bakar mısın?",
  alt: "D_M_Q2", describe: "Emin olmayan üretici kullanıcıya deneme önerisi" });

// İki alanı karşılaştırma
question("CMP_Q1", "discover", "İki alanı karşılaştırırken tek bir ölçü kullanalım: gününün çoğunu insanlarla konuşarak geçirmek sana iyi gelir mi?", "Gün boyu insanlarla konuşmak",
  { yes: "CMP_A_PEOPLE", no: "CMP_A_DESK", unsure: "CMP_A_TRIAL" },
  ["karsilastir", "yoksa", "arasinda", "hangisi", "ya da", "vs", "mi mi", "mu mu"],
  "Kullanıcı iki bölüm, alan veya kariyer yolu arasında kararsızdır ve karşılaştırma ister");
answer({ id: "CMP_A_PEOPLE", category: "discover", title: "İnsan ağırlıklı olanı seç",
  say: "Konuşmak sana iyi geliyorsa iki alandan insanla daha çok çalışılan tarafı seç; sonra gün içi işine bakıp teyit et.",
  daily: "İnsanla ağırlıklı alanda gün toplantı, görüşme ve geri bildirimlerle geçer; masa başı sakin kısım azdır.",
  task: "iki alandan birer kişiyle 10 dakika konuş, ikisine de 'günün yüzde kaçı insanlarla' diye sor.",
  steps: ["İki alandan birer çalışan bul.", "Aynı üç soruyu ikisine sor: günün yüzde kaçı insanla, en zor yanı ne, işe nasıl girildi.", "Cevapları yan yana yazıp hangisi sana yakın bak."],
  contacts: "iki alandan da birer çalışan (LinkedIn ya da mezun ağı)",
  message: "Merhaba, X bölümü öğrencisiyim. İki alan arasında kararsızım. 10 dakikada günlük işinizi anlatır mısınız: günün kaçı insanlarla, en zor yanı ne?",
  alt: "CMP_A_DESK", describe: "İnsanla konuşmayı sevenlere karşılaştırma sonucu" });
answer({ id: "CMP_A_DESK", category: "discover", title: "Masa başı ağırlıklı olanı seç",
  say: "İnsanlarla konuşmak seni yoruyorsa iki alandan dosya, metin ya da analizle daha çok çalışılan tarafı seç.",
  daily: "Masa ağırlıklı alanda gün okuma, yazma ve analizle geçer; birebir konuşma azdır ama derin odak gerekir.",
  task: "iki alandan birer çalışana 'günün yüzde kaçı masa başı' diye sor, yanıtları yan yana yaz.",
  steps: ["İki alandan birer çalışan bul.", "Aynı üç soruyu ikisine sor.", "Cevapları yan yana yaz, hangisi enerjini yükseltiyor bak."],
  contacts: "iki alandan da birer çalışan",
  message: "Merhaba, X bölümü öğrencisiyim. İki alan arasında kararsızım. Günlük işinizi 10 dakikada anlatır mısınız: ne kadarı masa başı, en zor yanı ne?",
  alt: "CMP_A_PEOPLE", describe: "İnsanla konuşmayı sevmeyenlere karşılaştırma sonucu" });
answer({ id: "CMP_A_TRIAL", category: "discover", title: "İki günü karşılaştır",
  say: "Emin değilsen soru değil, deneme yap: iki alanın gerçek bir gününü iki ayrı kişiden dinle ve puanla.",
  daily: "Gerçek bir gün; toplantılar, teslimatlar, yorucu kısımlar. Bunları dinleyince tablo netleşir.",
  task: "iki alandan birer kişiyle 10 dakika konuş, günün hangi anı seni heyecanlandırdı yaz.",
  steps: ["İki alandan birer çalışan bul.", "Aynı üç soruyu sor.", "Heyecanlandığın anı işaretle."],
  contacts: "iki alandan da birer çalışan",
  message: "Merhaba, X bölümü öğrencisiyim. Karar vermeden önce gerçek bir günü dinlemek istiyorum. 10 dakikanız var mı?",
  alt: "CMP_A_PEOPLE", describe: "Emin olmayan kullanıcıya iki günü karşılaştırma denemesi" });

// ───────── Deneyimsiz başvuru, CV, portföy ─────────
question("CV_Q1", "first_cv", "Hiç deneyimim yok deyip geçme. Bir ders projesi seç: sen ne yaptın, ortaya ne çıktı? CV'ye önce bunları yaz. Okul dışında ya da ödev olarak yaptığın bir çalışman var mı?", "Gösterilebilecek bir çalışma",
  { yes: "CV_Q2", no: "CV_Q3", unsure: "CV_A_MINE" },
  ["cv", "ozgecmis", "portfolyo", "portfoy", "staj", "deneyimsiz", "deneyimim yok", "ilk is", "basvuru", "tecrube", "is ilani", "dosyam", "isverenler", "ozgecmisim"],
  "Kullanıcı CV, portföy, staj, ilk iş, deneyimsiz başvuru konusunu açar");
question("CV_Q2", "first_cv", "Bunlardan birini birine gösterebileceğin bir çıktı var mı? Dosya, link, sunum ya da fotoğraf olur.", "Gösterilebilir çıktı",
  { yes: "CV_A_SHOW", no: "CV_A_PACK", unsure: "CV_A_PACK" }, [], "CV için çıktı sorusu");
question("CV_Q3", "first_cv", "O zaman deneyimi üretelim: bu hafta küçük bir şey yapmak için 3 saat ayırabilir misin?", "Bu hafta 3 saat",
  { yes: "CV_A_MICRO", no: "CV_A_NET", unsure: "CV_A_MINE" }, [], "CV için zaman sorusu");
answer({ id: "CV_A_SHOW", category: "first_cv", title: "CV'yi proje üzerine kur",
  say: "Elinde gösterecek şey var: CV'yi okul değil proje üzerine kur, ilk üç satırda ne yaptığını ve ne çıktığını yaz. {ornek} bile bir portföy parçası olur.",
  daily: "Başvuruyu okuyan kişi 30 saniyede bakar; ilk satırda 'ne yaptım → ne çıktı' görürse devam eder.",
  task: "en iyi çıktını seç ve CV'ye 'ne yaptım → ne çıktı' diye üç satır yaz ({zaman}).",
  steps: ["En güçlü çalışmayı seç.", "'Ne yaptım → ne çıktı' diye üç satır yaz.", "Bu satırları CV'nin en üstüne koy."],
  contacts: "bölümünden bir mezun ya da kariyer merkezi",
  message: "Merhaba, X bölümü öğrencisiyim. CV'mi proje üzerinden kurdum. 5 dakikada ilk üç satıra bakıp güçlü mü diye söyler misiniz?",
  alt: "CV_A_NET", describe: "Gösterilebilir çıktısı olan kullanıcıya CV'yi proje üzerine kurma önerisi" });
answer({ id: "CV_A_PACK", category: "first_cv", title: "Bir çalışmayı paketle",
  say: "Çalışman var ama kanıtın yok; bir çalışmayı paketleyelim. {ornek} kadar küçük bir şey bile iş görür.",
  daily: "İşe alan kişi hikâye dinlemez, çıktıya bakar; tek sayfa, tek link yeter.",
  task: "bir çalışmayı seç ve {zaman} içinde tek sayfalık özet ve bağlantıya çevir.",
  steps: ["Bir çalışma seç.", "Tek sayfaya özet yaz: problem, ne yaptım, ne çıktı.", "PDF ya da link olarak sakla."],
  contacts: "bölümünden birinci sınıf öğrencisi ya da bir hoca (önce geri bildirim)",
  message: "Merhaba, X çalışmamı tek sayfaya özetledim. 5 dakikanız olursa anlaşılır mı diye bakar mısınız?",
  alt: "CV_A_MINE", describe: "Çalışması olup çıktısı olmayan kullanıcıya paketleme önerisi" });
answer({ id: "CV_A_MINE", category: "first_cv", title: "Önce envanter çıkar",
  say: "Emin değilsen önce kendine hakkını verelim: proje kavramını geniş tut, ödev, kulüp, gönüllülük, hobi, hepsi sayılır.",
  daily: "İşe alan kişiler genelde 'sorumluluk aldın mı' diye bakar; küçük sorumluluklar da bir şeydir.",
  task: "son iki yılı tara, en az beş 'ben bunu yaptım' maddesi yaz.",
  steps: ["Son iki yılı takvimden ve telefon galerisinden tara.", "En az beş madde yaz.", "Her madde için 'ne çıktı' yaz."],
  contacts: "arkadaşların (hatırlatsınlar diye)",
  message: "Selam, son iki yılda ne yaptığımı çıkarmaya çalışıyorum. Bende gördüğün üç iş söyler misin?",
  alt: "CV_A_MICRO", describe: "Emin olmayan kullanıcıya envanter çıkarma önerisi" });
answer({ id: "CV_A_MICRO", category: "first_cv", title: "Bir haftalık mikro proje",
  say: "Deneyimin yoksa deneyimi üret: bir ilan seç, ondan bir beceri çıkar, küçük bir çıktı yap. Mesela {ornek}.",
  daily: "Bir ilan bir beceriyi gösterir; o beceriyle küçük bir çıktı üretirsen 'deneyimsiz' değilsin.",
  task: "bir staj ilanı seç, istenen bir beceriyi bul, {zaman} içinde mini çıktı üret.",
  steps: ["İlgini çeken bir staj ilanı bul.", "İlandan tek bir beceri seç.", "O beceriyle küçük bir çıktı üret ve linkini sakla."],
  contacts: "bu beceriyi kullanan biri ya da bir kulüp",
  message: "Merhaba, X ilanındaki Y becerisi için küçük bir deneme yaptım. 5 dakikada bakıp geri bildirim verir misiniz?",
  alt: "CV_A_NET", describe: "Vakti olan, deneyimi olmayan kullanıcıya mikro proje önerisi" });
answer({ id: "CV_A_NET", category: "first_cv", title: "Az ama hedefli başvur",
  say: "Vaktin dar, o zaman az ve hedefli ilerleyelim: üç ilan ya da tanıdık, kısa bir mesaj. Kalabalık değil, isabet önemli.",
  daily: "Kısa ve net bir mesaj, uzun CV'den daha çok cevap alır.",
  task: "üç kişiye dört cümlelik mesaj yaz, birini bugün gönder.",
  steps: ["Üç hedef belirle.", "Dört cümlelik mesaj yaz: kimim, neden sen, ne istiyorum, teşekkür.", "Birini bugün gönder."],
  contacts: "mezun olduğun okuldan, kulüpten ya da tanıdık bir şirketten üç kişi",
  message: "Merhaba, X bölümü öğrencisiyim. Y alanında staj arıyorum. 10 dakikanızı alıp tavsiye isteyebilir miyim?",
  alt: "CV_A_MICRO", describe: "Vakti olmayan kullanıcıya az ama hedefli başvuru önerisi" });

// ───────── Mülakat ─────────
question("INT_Q1", "interview", "Kendini anlat dediklerinde hayat hikâyeni açma: ne yapıyorsun, neyi iyi yaptın, bu işe neden başvurdun? Üç cümleyle prova et. Hazır bir cevabın var mı?", "Hazır tanıtım cevabı",
  { yes: "INT_Q2", no: "INT_Q3", unsure: "INT_A_INTRO" },
  ["mulakat", "gorusme", "interview", "hazirlan", "kendinden bahset", "mulakata", "gerginim", "stres", "karsima cikacak", "isveren adayi", "patron adayi", "sorulara cevap"],
  "Kullanıcı mülakat, iş görüşmesi, mülakat hazırlığı konusunu açar");
question("INT_Q2", "interview", "Zorlandığın bir durumu somut örnekle anlatmak, yani ne yaptın ve ne oldu, sana kolay geliyor mu?", "Somut örnek anlatmak",
  { yes: "INT_A_POLISH", no: "INT_A_STAR", unsure: "INT_A_STAR" }, [], "Mülakat için örnek anlatma sorusu");
question("INT_Q3", "interview", "Mülakata bir haftadan az mı kaldı?", "Bir haftadan az süre",
  { yes: "INT_A_SPRINT", no: "INT_A_BUILD", unsure: "INT_A_INTRO" }, [], "Mülakat için süre sorusu");
answer({ id: "INT_A_POLISH", category: "interview", title: "Sesli prova ve zor soru listesi",
  say: "Hazırlığın iyi; şimdi cilalama zamanı. Sesli prova yap ve kendine sorulabilecek zor sorulardan biri olsun: '{soruornek}'",
  daily: "Mülakatta zor soru gelince sakin kalmak, cevabı bilmekten daha çok iş görür.",
  task: "üç zor soru seç ve her birini kendi sesinle kaydedip dinle ({zaman}).",
  steps: ["Üç zor soru seç.", "Her birine ikişer dakika sesli cevap ver ve kaydet.", "Dinleyip 'şunu söylememeliydim' dediğin yeri çıkar."],
  contacts: "bir arkadaşın ya da bölümünden bir mezun (sesli prova için)",
  message: "Selam, mülakata hazırlanıyorum. 20 dakikanı alıp bana üç zor soru sorar mısın, sonra geri bildirim verir misin?",
  alt: "INT_A_STAR", describe: "Hazır olan kullanıcıya sesli prova ve zor soru önerisi" });
answer({ id: "INT_A_STAR", category: "interview", title: "Üç hikâye kartı (STAR)",
  say: "Örnek anlatmak zorsa kendine üç hikâye kartı hazırla: durum, görev, ne yaptım, ne çıktı. Mesela '{soruornek}' sorusuna cevap vermek için.",
  daily: "Mülakatta soruların çoğu 'bir örnek anlat' ile başlar; hazır üç hikâye çoğunu kurtarır.",
  task: "üç hikâyeyi dörder cümleyle yaz: durum, görev, ne yaptım, ne çıktı.",
  steps: ["Üç hikâye seç (takım, zorluk, başarı).", "Her birini dört cümleye indir.", "Sesli anlat, süreyi bir dakikanın altına çek."],
  contacts: "bir arkadaşın (hikâyelerini dinlemesi için)",
  message: "Selam, mülakat hikâyelerimi hazırladım. 10 dakikanı alıp dinler misin, hangisi daha net geldi söyler misin?",
  alt: "INT_A_POLISH", describe: "Somut örnek anlatmakta zorlanana hikâye kartı önerisi" });
answer({ id: "INT_A_SPRINT", category: "interview", title: "Üç günlük acil plan",
  say: "Bir haftadan azsa sade bir üç günlük plan yapalım: şirketi tanı, tanıtımını yaz, bir prova yap. Başka bir şey ekleme.",
  daily: "Mülakatı yapan kişi şirketle ilgilenip ilgilenmediğini ilk beş dakikada anlar.",
  task: "bugün şirketi ve ilanı oku, tanıtım cevabını yaz.",
  steps: ["Bugün şirketi ve ilanı oku, üç not al.", "Yarın bir dakikalık tanıtım cevabını yaz ve sesli oku.", "Son gün bir arkadaşınla tam prova yap."],
  contacts: "mülakata girecek olduğun şirketten ya da alanından bir tanıdık",
  message: "Merhaba, X şirketinde mülakatım var. 10 dakikada şirkette nelere dikkat edildiğini anlatır mısınız?",
  alt: "INT_A_STAR", describe: "Mülakata bir haftadan az kalan kullanıcıya acil plan önerisi" });
answer({ id: "INT_A_BUILD", category: "interview", title: "Haftalık hazırlık planı",
  say: "Vaktin var, güzel. Her hafta tek bir şeye odaklan: önce tanıtım, sonra hikâyeler, sonra prova. Mesela ilk haftada '{soruornek}' sorusuna cevap yaz.",
  daily: "Haftalık küçük adımlar son gün paniğinden çok daha rahat bir mülakat getirir.",
  task: "takvime üç oturum yaz: tanıtım, hikâyeler, prova.",
  steps: ["Bu hafta tanıtım cevabını yaz.", "Gelecek hafta üç hikâye kartı hazırla.", "Mülakattan önceki hafta iki prova yap."],
  contacts: "bölümünden bir mezun ya da kariyer merkezi",
  message: "Merhaba, mülakat hazırlığımın planını yaptım. 10 dakikanızı alıp planıma bakar mısınız?",
  alt: "INT_A_STAR", describe: "Vakti olan kullanıcıya haftalık hazırlık planı önerisi" });
answer({ id: "INT_A_INTRO", category: "interview", title: "Bir dakikalık tanıtım taslağı",
  say: "Önce kendini tanıtma cevabını yazalım; her mülakata lazım. Üç cümle: kimim, ne yaptım, neden bu iş.",
  daily: "Tanıtım cevabı mülakatın açılış selamı gibidir; güçlü açarsan gerisi rahat gelir.",
  task: "üç cümlelik tanıtımı yaz ve sesli oku ({zaman}).",
  steps: ["Üç cümle yaz: kimim, ne yaptım, neden bu iş.", "Sesli oku, bir dakikayı geçmesin.", "Birine okuyup geri bildirim al."],
  contacts: "bir arkadaşın ya da hocan",
  message: "Selam, tanıtım cevabımı yazdım. 2 dakikanı alıp dinler misin, anlaşılıyor mu söyler misin?",
  alt: "INT_A_STAR", describe: "Emin olmayan ya da hazırlığı olmayan kullanıcıya tanıtım taslağı" });

// ───────── Beceri geliştirme ve küçük kariyer denemeleri ─────────
question("SK_Q1", "skills", "Öğrenmek istediğin belirli bir beceri var mı? Mesela Excel, SQL, Figma ya da daha iyi yazmak.", "Belirli bir beceri hedefi",
  { yes: "SK_A_PLAN", no: "SK_Q2", unsure: "SK_Q2" },
  ["beceri", "ogren", "kurs", "sertifika", "gelistir", "excel", "sql", "figma", "python", "ingilizce"],
  "Kullanıcı beceri öğrenme, kurs, sertifika veya küçük deneme konusunu açar");
question("SK_Q2", "skills", "İki hafta içinde görünür küçük bir çıktı üretmek seni motive eder mi?", "İki haftada görünür çıktı",
  { yes: "SK_A_PROJECT", no: "SK_A_EXPLORE", unsure: "SK_A_EXPLORE" }, [], "Beceri için motivasyon sorusu");
answer({ id: "SK_A_PLAN", category: "skills", title: "İki haftalık beceri planı",
  say: "Hedef belirliyse iki haftalık küçük bir plan yeter: her gün 20 dakika, sonunda küçük bir çıktı.",
  daily: "Günde 20 dakika düzenli çalışmak, hafta sonu maratonundan daha çok şey öğretir.",
  task: "hedef beceriyi yaz ve ilk 20 dakikalık oturumu takvime ekle.",
  steps: ["Hedef beceriyi tek cümleyle yaz.", "İki hafta boyunca her gün 20 dakika ayır.", "Sonunda küçük bir çıktı üret."],
  contacts: "o beceriyi kullanan biri ya da bir topluluk",
  message: "Merhaba, X becerisini öğreniyorum. Başlangıçta en çok işe yarayan kaynak ya da alıştırma neydi?",
  alt: "SK_A_PROJECT", describe: "Belirli bir beceri hedefi olan kullanıcıya iki haftalık plan" });
answer({ id: "SK_A_PROJECT", category: "skills", title: "İki haftalık mini proje",
  say: "Beceriyi derse değil çıktıya bağla: iki haftada bitecek bir mini proje seç, öğrenmeyi onun etrafında kur.",
  daily: "Mini proje, 'ne biliyorsun' sorusuna kanıt olarak gösterilebilir.",
  task: "mini projeyi tek cümleyle tanımla ve ilk adımı bugün yap.",
  steps: ["Mini projeyi tek cümleyle tanımla.", "İlk adımı bugün yap.", "İkinci hafta bitir ve birine göster."],
  contacts: "o alandan bir mezun ya da bir topluluk",
  message: "Merhaba, X konusunda mini bir proje yapıyorum. Başlayanlar için iyi bir proje fikri önerir misiniz?",
  alt: "SK_A_EXPLORE", describe: "Çıktıyla motive olan kullanıcıya mini proje önerisi" });
answer({ id: "SK_A_EXPLORE", category: "skills", title: "Üç küçük deneme",
  say: "Belirli bir beceri yoksa keşfetmek de iş: üç farklı beceriden birer saatlik deneme yap, hangisinde zamanın uçtuğuna bak.",
  daily: "Bir saatlik deneme, aylarca düşünmekten daha fazla bilgi verir.",
  task: "üç beceri seç, her birine bir saat ayır, sonunda hangisinin keyif verdiğini yaz.",
  steps: ["Üç beceri seç (ör. veri, tasarım, yazı).", "Her birine bir saat ayır.", "Hangisinde zamanın uçtuğunu not et."],
  contacts: "bu becerilerden birini bilen arkadaşların",
  message: "Selam, üç beceriyi deniyorum. 15 dakika bana temel şeyi gösterir misin?",
  alt: "SK_A_PLAN", describe: "Beceri seçemeyen kullanıcıya üç küçük deneme önerisi" });


// ───────── Tek kelimelik konu sinyalleri: ayrıntı yoksa hazır cevap uydurma, kısa takip sor ─────────
add({ id: "CV_BARE", category: "first_cv", kind: "clarify", keywords: ["cv", "ozgecmis", "portfolyo", "portfoy"],
  describe: "Kullanıcı yalnızca 'CV' ya da 'portföy' gibi tek kelimelik konu yazar, ayrıntı vermez",
  say: "CV konusunu anladım. Yeni bir CV mi hazırlıyorsun, mevcut CV'ni mi düzenliyorsun?" });
add({ id: "STAJ_BARE", category: "first_cv", kind: "clarify", keywords: ["staj"],
  describe: "Kullanıcı yalnızca 'staj' yazar, ayrıntı vermez",
  say: "Staj mı arıyorsun, yoksa yaptığın bir stajı CV'de nasıl anlatacağını mı soruyorsun?" });
add({ id: "INT_BARE", category: "interview", kind: "clarify", keywords: ["mulakat", "gorusme"],
  describe: "Kullanıcı yalnızca 'mülakat' yazar, ayrıntı vermez",
  say: "Mülakat için hangisi seni daha çok zorluyor: kendini tanıtmak mı, zor soruları cevaplamak mı?" });

// ───────── Doğrudan açılabilen kısa cevaplar ─────────
answer({ id: "CV_A_EDIT", category: "first_cv", title: "Mevcut CV'yi düzenle",
  say: "Mevcut CV'n varsa sıfırdan yazma; her maddeyi «ne yaptım, ortaya ne çıktı» biçimine çevir. En eski maddeden başla, mümkünse sayı ya da somut sonuç ekle.",
  daily: "CV'yi okuyan kişi her maddede sonuç arar; görev listesi yerine sonuç yazılmış üç madde fark yaratır.",
  task: "CV'ndeki üç maddeyi «ne yaptım → ne çıktı» biçimine çevir.",
  steps: ["En eski üç maddeyi seç.", "Her birini «ne yaptım → ne çıktı» diye yeniden yaz.", "Sonucu sayıyla ya da somut bir çıktıyla destekle."],
  contacts: "bölümünden bir mezun ya da kariyer merkezinden biri",
  message: "Merhaba, CV'mi düzenledim. 5 dakikada ilk üç maddeye bakıp sonuçlar net mi diye söyler misiniz?",
  alt: "APP_A_NOREPLY", describe: "Kullanıcı mevcut CV'sini düzenlemek ister" });
answer({ id: "CV_A_EXP", category: "first_cv", title: "Eski stajı CV'de anlat",
  say: "Staj aramasan da eski stajın CV'nin güçlü maddesi olabilir. Görevini değil sonucunu yaz: ne yaptın, ortaya ne çıktı?",
  daily: "İşe alan kişi 'staj yaptı' satırından çok, stajda neyi değiştirdiğine bakar.",
  task: "stajındaki en somut işi seç ve iki cümlede «ne yaptım → ne çıktı» yaz.",
  steps: ["Stajdaki en somut işi seç.", "İki cümleyle «ne yaptım → ne çıktı» yaz.", "CV'de staj başlığının altına en üst madde olarak koy."],
  contacts: "stajda birlikte çalıştığın biri (referans ve geri bildirim için)",
  message: "Merhaba, stajdaki katkımı CV'ye yazıyorum. En iyi hatırladığınız somut iş hangisiydi, doğru anlatıyor muyum?",
  alt: "CV_A_EDIT", describe: "Kullanıcı eski stajını ya da deneyimini CV'de nasıl anlatacağını sorar, yeni staj aramaz" });
answer({ id: "APP_A_NOREPLY", category: "first_cv", title: "Başvuruya dönüş gelmiyor",
  say: "Son başvurduğun ilanı aç. İlanda istenen bir beceriyi seç ve CV'nde nerede kullandığını somut bir örnekle göster.",
  daily: "İşe alan kişi ilandaki ifadeleri CV'de arar; bulamazsa devam etmez.",
  task: "ilandan bir beceri seç, CV'nde onu kullandığın yeri bir cümleyle yaz.",
  steps: ["Son başvurduğun ilanı aç.", "İstenen becerilerden birini seç.", "CV'nde bu beceriyi kullandığın işi bir cümleyle yaz."],
  contacts: "ilanı yayınlayan şirketten ya da aynı alandan bir mezun",
  message: "Merhaba, X ilanına başvurdum. CV'mde Y becerisini şu örnekle gösterdim; yeterince net mi, söyler misiniz?",
  alt: "CV_A_EDIT", describe: "Kullanıcı başvurularına dönüş gelmediğini söyler" });
answer({ id: "FIELD_A_SWITCH", category: "discover", title: "Alan değiştirme",
  say: "Önce düşündüğün alandan küçük bir görev seç. Bu hafta bir kere dene, sonra o işi yaparken en çok hangi kısmını sevdiğine bak.",
  daily: "Alan değiştirenlerin çoğu önce o alandan tek bir küçük işi dener, sonra karar verir.",
  task: "yeni alandan bir görev seç, {zaman} içinde dene ve en çok sevdiğin kısmı yaz.",
  steps: ["Yeni alandan küçük bir görev seç.", "Zamanlayıcıyla bir kere dene.", "En çok hangi kısmını sevdiğini iki cümleyle yaz."],
  contacts: "geçmek istediğin alanda çalışan biri",
  message: "Merhaba, X alanından Y alanına geçmeyi düşünüyorum. İşin bir günü nasıl geçiyor, 10 dakikada anlatır mısınız?",
  alt: "D_CLARIFY", describe: "Kullanıcı mevcut alanından başka bir alana geçmek ister" });

export const CATALOG: ReadonlyMap<string, Clip> = clips;
export const CLIP_IDS = [...clips.keys()];
export function getClip(id: string): Clip {
  const c = clips.get(id);
  if (!c) throw new Error(`Katalogda olmayan klip: ${id}`);
  return c;
}
export function hasClip(id: string): boolean { return clips.has(id); }
export function categoryOf(id: string): Category { return getClip(id).category; }

/** Üretilen tüm dallanma hedeflerinin katalogda olduğunu doğrular. */
export function validateCatalog(): string[] {
  const errs: string[] = [];
  for (const c of clips.values()) {
    for (const t of Object.values(c.next ?? {})) if (!clips.has(t)) errs.push(`${c.id}.next → ${t} yok`);
    for (const k of ["how", "who", "alt", "anchor"] as const) {
      const t = c[k]; if (t && !clips.has(t)) errs.push(`${c.id}.${k} → ${t} yok`);
    }
  }
  return errs;
}

/** Netleştirmeden sonra bekleyen soruya dönüş cümlesi (sesi de üretilir). */
export const RESUME_PREFIX = "Kaldığımız yerden:";

/** Netleştirmeden sonra tekrar sorulacak cümle: öneri klibinin tamamı değil, yalnızca sonundaki soru. */
export function resumeText(id: string): string {
  const c = getClip(id);
  return c.kind === "answer" && c.next ? TRY_ASK : c.say;
}

/** Soru klipleri için dal anlamları: yazılı cevabın hangi dala gittiğini Jev'e ve yerel moda anlatır. */
const MEANS: Record<string, Clip["means"]> = {
  CV_Q1: { yes: { d: "Kullanıcının gösterebileceği bir çalışması var: ders projesi, ödev, kulüp, gönüllülük, hobi projesi, site, uygulama, etkinlik", kw: ["proje", "odev", "kulup", "gonullu", "etkinlik", "site", "uygulama", "tasarim yaptim", "yaptim", "hazirladim", "duzenledim", "staj yaptim"] },
           no: { d: "Kullanıcının hiç çalışması yok ya da aklına bir şey gelmiyor", kw: ["hicbir sey", "hic yapmadim", "yapmadim", "bir sey yok", "yok ki"] } },
  CV_Q2: { yes: { d: "Çalışmanın gösterilebilir bir çıktısı var: dosya, link, github, sunum, fotoğraf, rapor", kw: ["link", "github", "dosya", "sunum", "fotograf", "rapor", "pdf", "drive", "portfolyo", "behance", "var"] },
           no: { d: "Çalışma var ama gösterilebilir çıktısı yok, kaybolmuş ya da kayıt yok", kw: ["kayboldu", "silindi", "kaydetmedim", "elimde yok", "kanit yok"] } },
  CV_Q3: { yes: { d: "Kullanıcı bu hafta birkaç saat ayırabilir", kw: ["ayirabilirim", "vaktim var", "musaitim", "bos vaktim", "hafta sonu"] },
           no: { d: "Kullanıcının bu hafta vakti yok: sınav, iş, yoğunluk", kw: ["vaktim yok", "sinav", "yogun", "calisiyorum", "zamanim yok", "yetismez"] } },
  INT_Q1: { yes: { d: "Kullanıcının hazır bir tanıtım cevabı var ya da hazırladı", kw: ["hazirladim", "hazir", "var", "yazdim", "prova ettim"] },
            no: { d: "Kullanıcının hazır tanıtım cevabı yok", kw: ["hazir degil", "yok", "hazirlamadim", "bilmiyorum ne diyecegimi"] } },
  INT_Q2: { yes: { d: "Somut örnek anlatmak kullanıcıya kolay geliyor", kw: ["kolay", "anlatabilirim", "rahatim", "sorun yok"] },
            no: { d: "Somut örnek anlatmak zor geliyor, örnek bulamıyor", kw: ["zor", "ornek bulamiyorum", "aklima gelmiyor", "takiliyorum", "heyecan"] } },
  INT_Q3: { yes: { d: "Mülakata bir haftadan az var: yarın, birkaç gün, bu hafta", kw: ["yarin", "bugun", "birkac gun", "bu hafta", "iki gun", "uc gun", "pazartesi", "yakinda"] },
            no: { d: "Mülakata bir haftadan fazla var ya da tarih belli değil", kw: ["gelecek ay", "iki hafta", "uc hafta", "ay sonra", "daha var", "tarih yok", "belli degil"] } },
  SK_Q1: { yes: { d: "Kullanıcının öğrenmek istediği belirli bir beceri var (Excel, SQL, Figma, yabancı dil, sunum, yazılım vb.)", kw: ["excel", "sql", "figma", "python", "ingilizce", "almanca", "sunum", "photoshop", "kodlama", "yazilim", "veri", "ogrenmek istiyorum"] },
           no: { d: "Belirli bir beceri yok, ne öğreneceğini bilmiyor", kw: ["bilmiyorum ne", "belirli degil", "fikrim yok", "her sey", "yok"] } },
  SK_Q2: { yes: { d: "Kısa sürede görünür bir çıktı üretmek kullanıcıyı motive eder", kw: ["motive", "severim", "iyi olur", "isterim"] },
           no: { d: "Çıktı odaklı çalışmak motive etmez, keşfetmeyi tercih eder", kw: ["motive etmez", "baski", "istemem", "kesfetmek"] } },
  CMP_Q1: { yes: { d: "Gününün çoğunu insanlarla geçirmek kullanıcıya iyi gelir", kw: ["insanlarla", "konusmak", "sosyal", "ekip", "iyi gelir"] },
            no: { d: "İnsanlarla çok konuşmak kullanıcıyı yorar, masa başı tercih eder", kw: ["yorar", "yoruyor", "masa basi", "yalniz", "tek basima", "sessiz"] } },
  D_P_Q1: { yes: { d: "İnsanları dinleyip sorun çözmek enerji verir", kw: ["enerji", "seviyorum", "dinlemek", "yardim etmek", "iyi gelir"] },
            no: { d: "İnsanlarla yoğun ilişki yorar", kw: ["yoruyor", "yorar", "bunaltiyor", "tuketiyor", "sikiliyorum"] } },
  D_R_Q1: { yes: { d: "Araştırdığını başkalarına anlatmayı sever", kw: ["anlatmak", "sunum", "ogretmek", "yazmak", "paylasmak"] },
            no: { d: "Araştırmayı sever ama anlatmayı sevmez", kw: ["anlatmayi sevmem", "sahne", "kendi basima", "sessiz"] } },
  D_M_Q1: { yes: { d: "Sıfırdan bir şey yapıp 'ben yaptım' demek önemli", kw: ["sifirdan", "uretmek", "yapmak", "olusturmak", "onemli"] },
            no: { d: "Sıfırdan üretmek önemli değil", kw: ["onemli degil", "fark etmez", "duzeltmek"] } },
};
for (const [id, m] of Object.entries(MEANS)) { const c = clips.get(id); if (c) c.means = m; }
