# Let's Connect! — UP School BGK'27

**Discover. Connect. Grow Together.**

UP School'un **Birbirini Geliştiren Kadınlar 2027** açılış etkinliği için geliştirilmiş, Zoom breakout room'larıyla eşzamanlı çalışan gerçek zamanlı, çok oyunculu tanışma ve etkileşim web uygulaması.

> **Orijinal Bingo Sürümü:** Önceki UP School Networking Bingo v2.0.0 sürümü `backup/original-bingo` git dalında eksiksiz olarak korunmuştur (`git checkout backup/original-bingo`).

---

## Temel Özellikler

- **İki Ayrı Deneyim:** Community Builder (Moderatör Kontrol Paneli) ve Öğrenci (Katılımcı Arayüzü)
- **Hesapsız & Anonim Katılım:** 6 haneli oda kodu + otomatik üretilen geçici Türkçe takma ad (*Mavi Panda 24*, *Meraklı Tilki 12* vb.) ve avatar
- **Sınırsız Bağımsız Oda:** Her Community Builder kendi odasını açar; odalar sunucu tarafında tamamen izoledir
- **3 Aşamalı Gerçek Zamanlı Akış:**
  1. **Cevapla (60 sn):** Senkronize sayaç, 150 karakter sınırı, cevaplar açılana kadar gizli
  2. **Keşfet & Bağlan (90 sn):** Kartlar açılır; 5 emoji tepkisi, kart altı yorumlar (threaded), önceki soruları tekrar görme ve içerik bildirme
  3. **Paylaş (60 sn):** Moderatör ilginç cevapları öne çıkarır; gönüllüler Zoom'da paylaşır; sonraki soruya moderatör manuel geçer
- **10 Varsayılan Türkçe Soru (Varsayılan 5 Seçili):** Moderatör oturum öncesi soruları seçebilir, sıralayabilir, düzenleyebilir, yeni soru ekleyebilir ve aşama sürelerini değiştirebilir
- **Güvenlik & Moderasyon:** Gizli `moderatorToken` yetkilendirmesi, link/e-posta/telefon/sosyal medya filtresi, rate limiting, içerik kaldırma, katılımcı kısıtlama/çıkarma, oturum sonunda anlık veri silme ve otomatik oda temizliği
- **İsteğe Bağlı Demo Modu:** Ekip sunumu için açıkça `DEMO MODU` etiketi taşıyan kurgusal örnek cevaplar

---

## Moderatör Erişim Kodları Yönetimi (Sunucu Taraflı)

Moderatör erişim kodları **asla** frontend kaynak kodunda saklanmaz; sunucuda yalnızca `scrypt` hash olarak `server/moderator-codes.json` (`.gitignore` içinde) dosyasında veya `MODERATOR_ACCESS_CODES` ortam değişkeninde doğrulanır.

```bash
# Tanımlı moderatör kodlarını (etiket & durum) listele
npm run mod:list

# Yeni bir moderatör / ekip üyesi için benzersiz erişim kodu üret
npm run mod:add "Ekip Üyesi 1"

# Bir moderatör kodunu sunucuyu yeniden başlatmadan anında iptal et
npm run mod:revoke <kod-id>
```

> Bulut dağıtımında `MODERATOR_ACCESS_CODES="Ekip1:UPS-XXXX-XXXX,Ekip2:UPS-YYYY-YYYY"` ortam değişkeni de kullanılabilir.

---

## Kurulum ve Yerel Çalıştırma

> Bu projede Node.js v20+ gereklidir. (Mevcut bilgisayarda portable Node.js `C:\Users\Cansu\AppData\Local\Programs\nodejs-portable` yolunda kuruludur.)

```bash
# 1. Bağımlılıkları yükle
npm install

# 2. Geliştirme modunda çalıştır (Backend :3001 + Vite Frontend :5173)
npm run dev
```

Tarayıcıda açın: `http://localhost:5173`

### Üretim (Tek Sunucu) Modunda Çalıştırma

```bash
npm run build
npm run start
```

Tek port üzerinden açılır: `http://localhost:3001` (hem arayüz hem Socket.IO sunucusu tek süreçten servis edilir).

### Otomatik Testler ve Yerel Yük Simülasyonu

```bash
# Birim + gerçek Socket.IO çok oyunculu entegrasyon testleri
npm run test

# Yerel 75 katılımcılık (3 oda x 25 kişi) çoklu oda simülasyonu
npx tsx tests/load-sim.ts 3 25
```

---

## Aynı Ağdaki Birden Fazla Cihazdan (Telefon + Bilgisayar) Bağlanma

1. Bilgisayarınızın yerel IP adresini öğrenin (Windows PowerShell):
   ```powershell
   ipconfig
   ```
   Wi-Fi adaptörünüzdeki `IPv4 Address` değerini not alın (ör. `192.168.1.42`).
2. Uygulamayı üretim veya geliştirme modunda başlatın (`npm run preview` ile `:3001` veya `npm run dev` ile `:5173`). Sunucu `0.0.0.0` üzerinde dinler.
3. Bilgisayarınızda **Oda Oluştur** diyerek 6 haneli oda kodunu alın.
4. Aynı Wi-Fi ağına bağlı telefonlarınızdan tarayıcıyı açıp şu adrese gidin:
   - `http://192.168.1.42:3001` (veya `npm run dev` kullanıyorsanız `http://192.168.1.42:5173`)
5. Windows Güvenlik Duvarı ilk çalıştırmada izin isterse **Özel ağlar (Private networks)** için izin verin.

---

## Uzaktan Pilot Testi (3–5 Kişi) İçin Erişim Kısıtlı HTTPS Seçeneği

Ücretli servis almadan, yalnızca davetli 3–5 pilot katılımcıya açık HTTPS erişimi için iki kolay yol:

### Seçenek A — Cloudflare Quick Tunnel + Parola Koruması (En Hızlı, Kurulumsuz)
1. Uygulamayı parola korumalı olarak başlatın:
   ```powershell
   $env:PILOT_BASIC_AUTH_USER="upschool"
   $env:PILOT_BASIC_AUTH_PASS="bgk27-pilot-gizli"
   npm run preview
   ```
2. Ayrı bir terminalde `cloudflared tunnel --url http://localhost:3001` çalıştırın.
3. Oluşan geçici `https://....trycloudflare.com` adresini ve pilot kullanıcı adı/parolasını yalnızca 3–5 test katılımcısıyla paylaşın. Pilot bitince tüneli `Ctrl+C` ile kapatın.

### Seçenek B — Tek Web Service (Render / Railway / Fly.io)
- Build komutu: `npm install && npm run build`
- Start komutu: `npm run start`
- Ortam değişkenleri:
  - `PILOT_BASIC_AUTH_USER=upschool`
  - `PILOT_BASIC_AUTH_PASS=<güçlü-pilot-parolası>`
- **Önemli:** In-memory oda yapısı nedeniyle **1 instance** kullanın ve WebSocket desteği açık olmalıdır.

---

## Dokümantasyon

- [Community Builder (Moderatör) Kullanım Rehberi](./docs/MODERATOR_GUIDE.md)
- [700 Katılımcı Yük Testi Planı ve Mevcut Sonuçlar](./docs/LOAD_TEST_PLAN.md)
- [Gizlilik, Altyapı Kayıtları ve Kalan Riskler](./docs/PRIVACY_AND_RISKS.md)
