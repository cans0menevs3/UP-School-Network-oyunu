# Gizlilik, Veri Minimizasyonu ve Kalan Riskler — Let's Connect!

## 1. Uygulanan Gizlilik ve Veri Minimizasyonu Kontrolleri

- **Kişisel veri toplanmaz:** Gerçek ad, e-posta, telefon numarası, üniversite, öğrenci numarası, sosyal medya hesabı, profil fotoğrafı veya konum bilgisi istenmez ve saklanmaz.
- **Geçici anonim oturumlar:** Katılımcılara yalnızca o oturuma özel rastgele `sessionId`, `reconnectToken` ve sistem tarafından üretilmiş anonim takma ad (ör. *Mavi Panda 24*) atanır. Bu kimlikler gerçek kimliklerle eşleştirilmez.
- **Katılım öncesi gizlilik uyarısı:** Katılım ekranında, bekleme odasında ve cevap/keşif ekranlarında şu uyarı açıkça gösterilir:
  > *"Lütfen cevap ve yorumlarında kişisel bilgilerini veya iletişim bilgilerini paylaşma."*
- **Sunucu taraflı içerik filtreleme ve sınırlama:**
  - Cevap ve yorumlar 150 karakterle sınırlandırılır.
  - Dış bağlantılar (`http`, `https`, `www.`, alan adları), e-posta adresleri, telefon numaraları ve `@kullanici` sosyal medya etiketleri sunucu tarafından engellenir.
  - HTML/script karakterleri temizlenir ve rate limiting uygulanır.
- **Anlık silme ve otomatik süre aşımı:**
  - Moderatör **Oturumu Sonlandır** dediğinde tüm cevaplar, yorumlar, tepkiler ve katılımcı listesi sunucu belleğinden **anında silinir**.
  - Terk edilen odalar 45 dakika hareketsizlik veya en fazla 3 saat sonunda otomatik olarak bellekten temizlenir.
- **Sıfır izleme (Zero Tracking):** Analytics (Google Analytics, Plausible vb.), reklam piksel/çerezleri, kalıcı veritabanı veya veri dışa aktarma (export) özelliği yoktur.

---

## 2. Kaçınılmaz Altyapı Kayıtları (Infrastructure Logging)

Uygulama kodu kişisel veri kaydetmese ve IP–takma ad eşleştirmesi tutmasa da, web uygulamalarının doğası gereği aşağıdaki teknik kayıtlar barındırma altyapısında geçici olarak oluşabilir:

1. **Barındırma sağlayıcısı / Reverse Proxy erişim logları:** Render, Railway, Fly.io, Cloudflare veya Nginx gibi servisler HTTP/WebSocket bağlantıları sırasında istemci IP adresi, User-Agent, zaman damgası ve HTTP durum kodunu standart erişim loglarında tutabilir.
2. **Google Fonts isteği:** `index.html` dosyası `DM Sans` yazı tipini `fonts.googleapis.com` üzerinden yükler. Bu istek sırasında tarayıcı IP adresi Google sunucularına ulaşır. (Etkinlik öncesi tam sıfır dış istek istenirse `DM Sans` font dosyaları `public/fonts/` altına self-host edilerek bu dış çağrı tamamen kaldırılabilir.)
3. **Tarayıcı depolaması (`sessionStorage` / `localStorage`):** Mobilde Zoom'a geçip dönüldüğünde oturumun kopmaması için yalnızca `{ roomCode, reconnectToken }` tarayıcıda tutulur ve oturum bitiminde veya çıkışta otomatik temizlenir.

---

## 3. KVKK Değerlendirmesi (Önemli Uyarı)

> **Anonim takma ad kullanılması, uygulamanın otomatik olarak KVKK'ya tam uyumlu olduğu anlamına gelmez.**

- Serbest metin (free-text) alanlarına bir katılımcı yine de dolaylı olarak kimliğini belli edebilecek bilgiler yazabilir (ör. küçük bir bölüm/şehir/proje detayı veya filtreyi aşan boşluklu telefon yazımı).
- Barındırma sağlayıcısının yurt dışı sunucu lokasyonu, IP erişim loglarının saklama süresi ve aydınlatma metni yükümlülükleri UP School'un hukuk / KVKK danışmanı tarafından ayrıca değerlendirilmelidir.
- Pilot testlerde yalnızca kurgusal veya kimlik belirtmeyen örnek cevaplar kullanılmalıdır.

---

## 4. Kalan Teknik ve Operasyonel Riskler

1. **Tek sunucu bellek içi (in-memory) depolama:** Sunucu süreç yeniden başlatılırsa (crash/restart) aktif odalar sıfırlanır. Pilot ve canlı etkinlikte otomatik uyku modu (sleep/scale-to-zero) **kapalı** bir servis seçilmelidir.
2. **Serbest metin filtre sınırları:** Regex tabanlı PII/link filtresi bariz telefon/e-posta/link paylaşımlarını yakalar, ancak yaratıcı yazımları (ör. `"sıfır beş yüz..."` şeklinde yazıyla telefon numarası) %100 engelleyemez. Bu nedenle canlı **Bildir** + **Moderatör Kaldırma/Kısıtlama** kontrolleri aktif kullanılmalıdır.
3. **Oda kodu tahmini:** 6 haneli oda kodları için soket başına rate-limiting uygulanmıştır; ancak çok yüksek güvenlik istenen uzak pilotlarda `PILOT_BASIC_AUTH_PASS` ile HTTP Basic Auth erişim kapısı açılmalıdır.
4. **700 kişilik gerçek ağ testi henüz yapılmadı:** 75 kişilik yerel simülasyon başarıyla ölçülmüştür; ancak 700 kişilik etkinlikten önce `docs/LOAD_TEST_PLAN.md` doğrultusunda canlı sunucu üzerinde yük testi yapılmalıdır.
5. **Ücretsiz bulut katmanlarında WebSocket kesintisi:** Bazı ücretsiz servisler 55–100 saniye sonra WebSocket bağlantılarını düşürebilir veya 15 dakikada uyku moduna geçebilir. Canlı etkinlik için her zaman açık (always-on) ve WebSocket destekli bir ortam kullanılmalıdır.
