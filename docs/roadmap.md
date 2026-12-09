# Saucer: yapılacaklar listesi

Nejat, 6 Aralık 2026. Sırayla gidilecek. Henüz hiçbiri başlamadı.

---

## 1. Oynanış: özellik listesi ve kolay öğrenilen bir düzen

**Sorun:** Ekranın tepesinde sürekli bir tuş listesi duruyor. Uçuşta ve fotoğraf modunda daha da fazla tuş var. Hoş görünmüyor ve öğrenmesi zor.

**Önce:** Oyuncunun bugün yapabildiği her şeyi tek listede topla. Sonra bunları birkaç basit "mod"a oturt.

Bugünkü özellikler ve kontroller (tam döküm, koddan, 6 Aralık 2026):

**A. Başlangıç menüsü**
- STORY (tüm macera), EXPLORE (hikâyesiz serbest uçuş, sessiz), JUST LOOK AROUND (sadece kabinde gezinmek)
- CHOOSE A SCENE açılır listesi
- Altında sürekli duran tuş satırı + HYG yıldız verisi künyesi

**B. Kabinde dolaşmak (her modda)**
- Fare sürükle: etrafa bak · WASD / oklar: yürü · C: pilot koltuğuna ışınlan
- Arka kapı yaklaşınca kendiliğinden açılır
- Tıklanabilir cihazlar (her zaman): fabrikatör ekranı (3 eşya bastırır), André'nin kamera istasyonu (galeriyi açar), André'nin dokunmatik şeridindeki SCANNER karosu (tarar)
- Hikâyede yanan noktalar (sadece sahne izin verince): Yemek kapsülü, Araştırma panosu, Pencere, Hubert, Dümen, HOP düğmesi, "Botch · Pilot". Tıklama kuyruğa girer, şaka bitince oynar.

**C. Hikâye oynarken**
- Tıkla veya Boşluk: sonraki replik · Esc: duraklat · B / N: önceki / sonraki sahne · R: sahneyi baştan · M: ses aç/kapa
- Alt çubuk: MENU, ◀◀, ❚❚, ▶▶, ↺, sahne seçici
- Ekranda: konuşma balonu / altyazı, sayaçlar (INCIDENTS, SIGHS, REPAIR %), IMPACT geri sayımı, hedef yazısı, istem yazısı ("dümeni çek" gibi), sahne atlama kartı, bölüm başlığı, gezegen notu kartı (THE VIZIER)
- Özel anlar: geri sayımda Boşluk = dümeni çek; HOP düğmesine basmak

**D. Uçuş (Botch dümendeyken)**
- Dümeni almak: Botch'a ya da dümene tıkla, T, ya da TAKE THE YOKE butonu
- Uçuş çubuğu: FLIGHT / ORBIT, OUTSIDE VIEW, AR, LET GO
- Serbest uçuş: W/S itki, Shift hız, A/D dönüş, ↑↓ burun, Q/E yuvarlanma, Y gezegene dön, fare sürükle = gemiyi çevir
- Yörünge (O): WASD gezegenin çevresinde dolaş, Z/X veya tekerlek mesafe, oklar burnu çevir, Q/E eğ, Y gezegene / ufka dön
- V: dış görünüm ↔ kokpit · I: AR etiketleri · U: tara · T: dümeni bırak
- Hubert'in otomatik pilotu: kimse dokunmazsa 35-40 sn sonra gemiyi kendisi götürür
- Ekranda: sol üstte uzun tuş satırı (legend), altında okumalar (mesafe vb.), pencerelerde AR çerçeveleri ve oklar, cam üstü göstergeler

**E. Tarayıcı**
- U veya SCANNER karosu: önündeki uyduyu, yoksa gezegeni tarar
- Panel: atmosfer, bileşim, ölçümler, Hubert'in tuhaf gerçeği, Botch'un yanlış teorisi; ‹ › ile bulunanlar arasında gezinme, × kapat
- n/9 FOUND sayacı (Nejat'ın kafasını karıştırdı, yeni tasarım bekleniyor)

**F. Fotoğraf modu (F)**
- Boşluk: çek · tekerlek veya Z/X: odak uzaklığı · Tab: sonraki uyduya kilitlen · H: kokpiti göster/gizle · F: çık
- Pilotken kamerada da WASD hareket, Q/E eğme
- 1-7 filtreler: ENHANCED, TRUE COLOUR, METHANE, INFRARED, THERMAL, ULTRAVIOLET, BLEND
- BLEND paneli: kanal başına filtre, STRETCH, DRIFT, PRESET listesi, SAVE (isim kutusu), × sil
- Kamera ayarları paneli: FOCAL MM kaydırıcı + 6 lens butonu, EXPOSURE, CONTRAST, COLOUR, FOCUS, APERTURE, RESET
- Çekimden sonra fotoğraf kartı + SAVE linki (André imzalı)

**G. Galeri**
- Kamera istasyonuna ya da uçuştaki fotoğraf kartına tıkla
- Büyük fotoğraf, ‹ › ve ok tuşları, küçük resimler, SAVE, × veya Esc
- Tarama kaydı: bulunan gök cisimleri (gerçek ad + Botch'un adı)

**H. EXPLORE modu**
- Doğrudan dümende, dış görünümde başlar; hikâye, sayaç ve ses yok; Esc veya MENU ile çıkış

**I. Geliştirici araçları (oyuncu görmez)**
- G ayarlar paneli, L görünüm, K stil, P sinematik, `?studio`

**Göze batan sorunlar**
- Sol üstteki uçuş tuş satırı 10-12 madde; menüde ve ekranın tepesinde de ayrı tuş satırları var.
- Aynı harf moda göre başka iş yapıyor: Z/X (yörüngede mesafe, kamerada lens), Boşluk (replik, dümen, deklanşör), Q/E (yuvarlanma, eğme), oklar (burun, galeride fotoğraf).
- Aynı iş için birden çok yol: T / Botch'a tıkla / dümene tıkla / buton; U / SCANNER karosu.
- Yörünge ile serbest uçuşta WASD tamamen farklı davranıyor.
- C tuşu (koltuğa ışınlan) hiçbir yerde anlatılmıyor.
- Hikâyedeki tıklanabilir noktalar ile her zaman tıklanabilir cihazlar farklı görünüyor (biri işaretli, diğeri değil).

### Yeni düzen: taslak (6 Aralık 2026, onay bekliyor)

**İlkeler**
1. Her şey fareyle yapılır; tuşlar sadece kısayol. Ekranda kalıcı tuş listesi yok.
2. Her girdinin her modda aynı anlamı var:
   - **Fare:** bakmak ve nişan almak (yürürken bakış, uçarken gemiyi çevirmek, kamerada kadraj).
   - **WASD:** hareket (yürümek ya da gemiyi sürmek).
   - **Tekerlek:** yakınlık (uçarken kamera ya da yörünge mesafesi, kamerada lens).
   - **Boşluk:** o anın ana işi (replik geçmek, dümeni çekmek, deklanşör).
   - **Tıklama:** cihaza, karaktere ya da gök cismine dokunmak.
3. Oyuncu bir şeyi ilk kez yapacağı an 1-3 küçük ipucu çıkar. İpucu, o tuş bir kez kullanılınca söner. Bazılarını Botch, Hubert ya da André replikle söyler.
4. Gerekince açılan tek bir yardım sayfası: Esc menüsünde YARDIM (kısayol: ?). Her mod için bir resimli sayfa.

**Üç mod, tek araç çubuğu**
- Modlar: YÜRÜ (kabin), UÇ (Botch dümende), KAMERA (André'nin fotoğraf makinesi).
- Altta tek, ikonlu bir araç çubuğu. Bugünkü uçuş çubuğunun ve dağınık butonların yerini alır:
  - DÜMEN (Botch)
  - KAMERA (André)
  - TARA
  - DIŞ GÖRÜNÜM
  - AR
- Her butonun köşesinde küçük harfle kısayolu yazar (T, F, U, V, I). Tuşları ayrıca bir listede yazmaya gerek kalmaz.
- Hikâye kontrolleri (önceki/sonraki sahne, baştan, sahne seçimi) kalıcı çubuktan Esc menüsüne taşınır. B, N, R ve M kısayol olarak kalır.

**Sadeleştirmeler**
- **Gök cismine tıklamak:** Uçarken pencereden gezegene ya da bir uyduya tıklamak gemiyi ona çevirir. Bu, bugünkü Y'nin yerini alır. Kamerada aynı tıklama cisme kilitlenir (bugünkü Tab). Y ve Tab gizli kısayol olarak kalır.
- **Z/X:** İpuçlarından kalkar; işi tekerlek yapar. Tuşlar gizli kısayol olarak kalır.
- **Q/E yuvarlanma ve oklar:** Gelişmiş kontrol olur. Sadece yardım sayfasında yazar; asıl yönlendirme fareyle yapılır.
- **Yörünge:** WASD yine "hareket" demek, ama gezegenin çevresinde. O tuşu yerine araç çubuğunda bir YÖRÜNGE / SERBEST anahtarı olur.
- **H (kamerada kokpiti gizlemek):** Kamera panelinde bir anahtar olur.
- **C (koltuğa ışınlanma):** Boş koltuğa tıklanınca oturulur. C gizli kısayol olarak kalır.
- **Tıklanabilir her şey aynı görünür:** fare üstüne gelince ince bir parıltı, el imleci ve küçük bir etiket çıkar. Hikâye bir şeyin tıklanmasını istiyorsa aynı işaret yavaşça nabız gibi atar.
- **Menüdeki tuş satırı:** Kalkar. Yerine tek satır gelir: "Yardım: Esc → YARDIM".

**Öğrenme sırası (hikâyenin içinde)**
- Sahne 1: Fare ile bak, WASD ile yürü, cihaza tıkla. Botch bir şeye bakmanı ister.
- Sahne 3, yuvarlanma: Boşluk ile dümeni çek. Bugünkü an aynen kalır.
- Neptün varışı: Botch dümeni alır. İpucu: "W ileri, fare yön". Hubert: "Tekerlek: ne kadar yakın."
- İlk fotoğraf hedefi: André kamerayı alır. İpucu: "Boşluk çek, tekerlek lens". Filtreler ve kamera paneli ilk çekimden sonra kendini gösterir.

**Uygulama adımları (onaydan sonra)**
1. ✅ Tıklanabilir şeylerin ortak görünüşü (hover, imleç, etiket).
2. ✅ Alttaki ikonlu araç çubuğu; eski uçuş çubuğunu ve sol üstteki tuş listesini kaldırmak.
3. ✅ İlk kullanımda çıkan ipucu sistemi (bir kez görülen ipucu localStorage'da tutulur).
4. Esc menüsü ve YARDIM sayfası; hikâye çubuğunun buraya taşınması.
5. Gök cismine tıklayıp dönmek ve kilitlenmek.
6. Botch, Hubert ve André'nin öğretici replikleri.

## 2. Hikâye: André'nin gizli motivasyonu

**Yüzeyde:** André bilim insanı. Güneş Sistemi'ni araştırıyor, çeşitli cihazlarla gezegenleri ve uyduları tarayıp bilgi topluyor.

**Gizli motivasyonu:** Ünlü bir fotoğrafçı olan ablası ya da abisi yıllar önce bir uzay gezisinde kayboldu. André aslında onu arıyor ve bunu Botch'tan bile saklıyor. Fotoğrafçılığı da ondan öğrendi.

- Farklı gezegenlerde onun izlerini bulacak ve gizemleri çözecek.
- **Final:** Kayıp kardeşin Dünya'ya düştüğü ve bildiğimiz "gri uzaylı" imgesinin kaynağı olduğu ortaya çıkacak.

Konuşulacak açık sorular:

- Abla mı, abi mi? Adı ne?
- İzler ne tür şeyler olacak? Örnekler: bir uyduda bırakılmış eski bir fotoğraf, onun çektiği bir karenin aynı açısı, taramada çıkan yabancı bir imza. Fotoğraf modunu hikâyeye bağlayan en güçlü yol bu olabilir.
- Botch sırrı ne zaman ve nasıl öğrenecek?
- Act 1 metnine ne kadar dokunulacak? Act 1 şu an Voyager ve Altın Plak'la bitiyor.
- "Not an education app" kuralı geçerli: tarama oyuncak olarak kalacak, ders olmayacak. Bilimsel iş hikâyenin kılıfı.
- Story bible (claude.ai Project "Saucer") ve `docs/act-2-script.md` buna göre güncellenecek.

## 3. Karakter tasarımları

- André ile Botch elden geçirilecek: görünüş, oranlar, yüz ifadeleri. André'nin başı şu an hazır bir gri uzaylı modelinden alınmış. Bu, yeni hikâyedeki "gri uzaylının kaynağı" fikriyle güzel bağlanıyor.
- Kayıp kardeşin tasarımı (fotoğraflarda, hologramlarda, anılarda görünecek).
- Teknik not: Karakterler şu an yaklaşık 158 ayrı parçadan oluşuyor. Asıl çözüm, iskeletli, tek parça modeller. Tasarım yenilenirken bu da yapılabilir.

## 4. Konsoldaki interaktif cihazlar

- **Botch'un dümeni:** En az üç el gerektiren bir alet (Botch'un dört kolu var). Örnek: bir el yönü, biri itkiyi, biri dengeyi tutuyor.
- **Dijital paneller:** Konsoldaki ekranlar ve dokunmatik şeritler baştan tasarlanacak. Her cihaz ne işe yarıyor, nasıl görünüyor, nasıl tıklanıyor?
- Madde 1 ile bağlantılı: cihazlar oynanışın fareyle kullanılan yüzü olabilir. Kamera istasyonu, tarayıcı karosu ve dümen buna örnek.

---

## 5. Gezegenden gezegene sıçrama ve Uranüs (8 Aralık 2026, onaylandı)

**Sıçramayı Botch yapar.** Pilot o; sistem haritası da onun tarafında, onun konsolunda.

- **Sistem haritası (Botch'un konsolunda):** Güneş ve 8 gezegen bugünkü gerçek konumlarında, mesafeler sıkıştırılmış (gerçek ölçekte iç gezegenler görünmez). Geminin yeri işaretli. Etiketler ekibin bilgisine göre: gidilmemiş gezegen "PLANET ?", gidilince Botch'un taktığı isim, taranınca Hubert'in bulduğu gerçek isim. Hazır gezegenlerde SIÇRA, hazır olmayanlar soluk (Botch bir laf eder). Araç çubuğunda HARİTA butonu.
- **Sıçrama (5-6 sn, atlanabilir):** gemi hedefe döner, CHARGE dolar, Botch HOP düğmesine basar, Act 1'in ışık çizgileri, flaş, gezegen uzaktan büyüyerek varış.
- **Gökyüzü yere göre değişir:** Güneş uzaklığa göre parlar, önceki gezegen AR'da nokta olur. Hubert varışta tek cümle söyler (gerçek mesafe ya da ışık süresi; şaka, ders değil).
- **EXPLORE** son kalınan gezegende başlar, yapılmış her gezegen açık. **STORY'de** sıçramayı senaryo açar.
- Yakıt ya da kaynak yönetimi yok.

**Sıra:** (1) kodu çok gezegenli yapmak ve Uranüs'ü çizmek (test: `?vista=uranus`, EXPLORE), (2) harita ve sıçrama, (3) Uranüs'ün tarayıcı paneli ve Botch'un isimleri.

**Durum (9 Aralık 2026):** (1) ve (2) yapıldı. Harita: MAP düğmesi / J ya da Botch'un masa ekranı. Sıçrama şimdilik yalnızca EXPLORE'da. Kabine düşen güneş ışığı da uzaklığa göre değişiyor. Kalan: STORY'de sıçramayı senaryonun açması, (3).

**Uranüs:** 98° yan yatmış; soluk camgöbeği, çok silik bantlar; kuzey kutbu yazda, parlak pus başlığı; 13 ince koyu halka (Epsilon en parlak); Miranda, Ariel, Umbriel, Titania, Oberon, Puck. Botch'un isimleri sonra (şimdilik geçici).

**Satürn (9 Aralık 2026):** eklendi. Haritadan sıçranabiliyor, 7 uydu ve taramalar var. Botch'un isimleri geçici.

## Sırada bekleyen

- **"Kadran" sahnesi** (müzik kavgası, Act 2 açılışı). Senaryosu `docs/act-1-script.md` dosyasının sonunda. Madde 2'deki hikâye değişikliğinden sonra yeniden bakılacak.
- **Uranüs ve sonraki gezegenler.** Madde 2'nin iz ve gizem yapısına göre yazılacak.
- **Tarayıcı paneli.** Yeni tasarımı Nejat getirecek.
