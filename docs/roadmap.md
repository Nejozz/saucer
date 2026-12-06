# Saucer: yapılacaklar listesi

Nejat, 6 Aralık 2026. Sırayla gidilecek. Henüz hiçbiri başlamadı.

---

## 1. Oynanış: özellik listesi ve kolay öğrenilen bir düzen

**Sorun:** Ekranın tepesinde sürekli bir tuş listesi duruyor. Uçuşta ve fotoğraf modunda daha da fazla tuş var. Hoş görünmüyor ve öğrenmesi zor.

**Önce:** Oyuncunun bugün yapabildiği her şeyi tek listede topla. Sonra bunları birkaç basit "mod"a oturt.

Bugünkü özellikler ve tuşlar (envanter, ilk taslak):

- **Kabinde yürümek:** sürükleyerek bakmak, WASD ve oklarla yürümek, C ile pilot koltuğu. Tıklanabilir nesneler var: yemek kapsülü, fabrikatör, Hubert, tarayıcı karosu ve André'nin kamera istasyonu.
- **Hikâye:** Boşluk ile repliği atlamak, Esc ile duraklatmak, B ile önceki sahne, N ile sonraki, R ile baştan, M ile ses. Altta sahne çubuğu var, başlangıç menüsünde de sahne listesi.
- **Uçuş:** Dümeni almak için T, Botch'a ya da dümene tıklamak da olur. Bunların dışında:
  - W/S itki, A/D dönüş, oklar burun yönü, Q/E yuvarlanma, Shift hızlanma
  - O yörünge, Z/X ve tekerlek ile mesafe
  - V dış görünüm, Y gezegene dönmek
  - I ile AR, U ile tarama
- **Fotoğraf:** F ile kamera açılıyor, Boşluk ile çekim yapılıyor. Ayrıca:
  - tekerlek ile odak uzaklığı
  - Tab ile sonraki uyduya kilitlenme
  - H ile kokpiti göstermek
  - 1-7 ile filtreler
  - kamera ayarları paneli
  - BLEND ön ayarları
- **Galeri ve tarama kaydı:** André'nin istasyonu.
- **Geliştirici araçları (oyuncu görmüyor):** G ayarlar, L görünüm, K stil, P sinematik.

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
