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

Hedef (tartışılacak, karar değil):

- Kalıcı tuş listesi kalkacak. Sadece o an işe yarayan 1-3 ipucu, işe yaradığı anda görünecek. Örnek: Botch dümeni ilk aldığında "W ile ileri".
- Her şey fareyle de yapılabilecek: ekrandaki butonlar, tıklanabilir cihazlar. Tuşlar sadece kısayol olacak.
- Öğretimi hikâye yapacak. Hubert ya da Botch, kontrolü ilk kez gerektiği anda bir replikle gösterecek. Ders, açılır kutu ya da quiz olmayacak.
- İstenince açılan tek bir yardım ekranı olacak (örnek: ? tuşu), mod başına bir sayfa.
- Gereksiz ya da üst üste binen tuşlar birleştirilecek.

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

## Sırada bekleyen

- **"Kadran" sahnesi** (müzik kavgası, Act 2 açılışı). Senaryosu `docs/act-1-script.md` dosyasının sonunda. Madde 2'deki hikâye değişikliğinden sonra yeniden bakılacak.
- **Uranüs ve sonraki gezegenler.** Madde 2'nin iz ve gizem yapısına göre yazılacak.
- **Tarayıcı paneli.** Yeni tasarımı Nejat getirecek.
