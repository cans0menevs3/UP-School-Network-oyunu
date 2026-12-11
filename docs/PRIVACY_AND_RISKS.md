# Gizlilik, Gerçek Etkinlik Moderatör Yetkilendirmesi ve Kalan Riskler

## 1. Gizlilik ve Veri Minimizasyonu

- Gerçek ad, e-posta, telefon numarası, üniversite, öğrenci numarası, profil fotoğrafı veya konum bilgisi talep edilmez.
- Kalıcı öğrenci profili, analytics, reklam takipçisi, Slack entegrasyonu veya veri dışa aktarma (export) bulunmaz.
- Öğrenci cevap alanında kısa yardımcı metinle kişisel bilgi paylaşılmaması hatırlatılır; sunucu tarafında dış bağlantılar, e-posta, telefon ve `@sosyalmedya` etiketleri engellenir.
- Uygunsuz cevap ve yorumlar katılımcılarca bildirilebilir; moderatör tek tıkla içeriği kaldırabilir, katılımcının yorum/cevap yazmasını kısıtlayabilir veya odadan çıkarabilir.
- Moderatör oturumu sonlandırdığında tüm geçici cevaplar, yorumlar, tepkiler ve katılımcı oturumları sunucu belleğinden **anında silinir**. Terk edilen odalar 45 dk hareketsizlik / en fazla 3 saat sonunda otomatik temizlenir.

---

## 2. Kaçınılmaz Altyapı Kayıtları ve KVKK Notu

- **Altyapı logları:** Barındırma sağlayıcısı, Cloudflare/reverse proxy (ör. Caddy/Nginx/Fly/Railway) bağlantı sırasında IP adresi, User-Agent ve zaman damgasını standart erişim loglarında geçici olarak tutabilir.
- **Google Fonts:** `index.html` şu an `DM Sans` fontunu Google Fonts üzerinden yükler; sıfır harici istek istenirse etkinlik öncesinde `.woff2` dosyaları `public/fonts/` altına yerel olarak konulabilir.
- **Tarayıcı depolaması:** Sayfa yenileme ve mobil Zoom geçişlerinde oturumun kopmaması için yalnızca `{ roomCode, reconnectToken }` ve kar efekti tercihi tarayıcıda tutulur; oturum bitiminde oturum anahtarı temizlenir.
- **KVKK Uyarısı:** **Anonim takma ad kullanmak uygulamayı tek başına otomatik olarak KVKK uyumlu hale getirmez.** Serbest metin yanıtlarına dolaylı kişisel veri yazılma olasılığı, yurt dışı sunucu lokasyonu, IP log saklama süresi ve aydınlatma metni gerekliliği etkinlik öncesi UP School hukuk/KVKK danışmanıyla netleştirilmelidir.

---

## 3. Gerçek Etkinlik İçin Manuel Kod Dağıtmadan Güvenli Moderatör Yetkilendirme Seçenekleri

Pilot sürümünde kolaylık için **Oda Oluştur** butonu doğrudan açıktır ve her oda kendi 32-byte gizli `moderatorToken` anahtarıyla sunucuda izole edilir (bir moderatör başka bir moderatörün odasını kontrol edemez).

700 kişilik gerçek etkinlikte öğrencilerin yanlışlıkla oda açmasını önlemek için **tek tek manuel kod dağıtmadan** iki hazır seçenek kullanılabilir:

1. **Yerleşik Tek Gizli Moderatör Bağlantısı (Kodda Hazır):**
   - Sunucuda tek bir ortam değişkeni ayarlanır: `MODERATOR_JOIN_SECRET=<uzun-gizli-anahtar>`
   - Program ekibi moderatörlere (Community Builder ve ekip üyelerine) tek bir özel link verir: `https://etkinlik-alani/?host=<uzun-gizli-anahtar>`
   - Normal adresten (`https://etkinlik-alani/`) giren öğrenciler oda açamaz; gizli host bağlantısını kullanan her moderatör tek tıkla kendi benzersiz 6 haneli odasını açar. Bireysel kod üretme veya dağıtma gerekmez.
2. **Kurumsal OAuth / Zero-Trust Kapısı (Örn. Cloudflare Access + UP School Google Workspace):**
   - `/host` gibi bir yol Cloudflare Access arkasında yalnızca `@upschool.io` veya belirlenen moderatör Google hesaplarına açılabilir; kod yönetimini tamamen ortadan kaldırır.

---

## 4. Kalan Riskler (Açık Liste)

1. **20 dakikalık kesintisiz soak testi ve gerçek WAN 700-kullanıcı testi:** Yerel loopback üzerinde 100, 700 ve 1.000 sanal kullanıcı + 30,8 saniyelik soak başarıyla ölçülmüştür; ancak hedef bulut sunucusu üzerinde gerçek ağ + 20 dakikalık kesintisiz soak (`npx tsx tests/load-suite.ts --soak-minutes=20`) etkinlik öncesinde çalıştırılmalıdır.
2. **Tek süreç in-memory kırılganlığı:** Sunucu beklenmedik şekilde yeniden başlarsa aktif odalar sıfırlanır. Etkinlik günü always-on, auto-sleep kapalı ve deploy dondurulmuş bir sunucu kullanılmalıdır.
3. **Regex filtre sınırları:** Yazıyla yazılan iletişim bilgileri (örn. "sıfır beş yüz...") otomatik filtreden geçebilir; canlı moderatör bildir/kaldır/kısıtla akışı aktif kullanılmalıdır.
4. **Pilot Cloudflare Quick Tunnel sınırlaması:** Bugünkü paylaşım linki yerel bilgisayar ve ev/ofis internetine bağlıdır; 700 kişilik canlı etkinlikte kullanılamaz.
