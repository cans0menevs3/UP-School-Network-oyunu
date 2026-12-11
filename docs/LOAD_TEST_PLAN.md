# 700 Katılımcılık Etkinlik İçin Yük Testi Planı ve Mevcut Test Sonuçları

## 1. Gerçekleştirilen Yerel Test Sonuçları (Bugün Ölçülenler)

Uygulama üzerinde aşağıdaki testler **gerçek Node.js + Socket.IO sunucusu** ve gerçek WebSocket istemcileriyle çalıştırılmıştır:

### A. Fonksiyonel ve Güvenlik Entegrasyon Testleri (`npm run test`)
- **Sonuç:** 7 / 7 test başarılı (0 hata, toplam ~792 ms)
- **Doğrulanan akışlar:**
  - Çoklu cihaz/istemci aynı odaya katılım ve benzersiz geçici takma ad üretimi
  - Oda izolasyonu (Oda A ile Oda B arasında sıfır veri paylaşımı)
  - Moderatör gizli token yetkilendirmesi (katılımcı ve başka oda moderatörü `UNAUTHORIZED` ile reddedildi)
  - Senkronize soru ve sunucu-otoriter geri sayım zamanlayıcısı
  - Aşama 1 cevap gizliliği (cevap açılmadan önce katılımcı payload'ında sıfır cevap)
  - Mükerrer cevap engeli, 150 karakter sınırı, link/e-posta/telefon/sosyal medya filtresi
  - Gerçek zamanlı tepkiler, kart altı yorumlar, öne çıkarma ve önceki soruları görüntüleme
  - Sayfa yenileme / kopma sonrası `reconnectToken` ile aynı kimlikle geri bağlanma
  - Oturum sonlandırmada yorumların kilitlenmesi ve geçici oda verilerinin bellekten temizlenmesi
  - Terk edilen odaların otomatik süre aşımı temizliği

### B. Yerel Çoklu Oda Yük Simülasyonu (`npx tsx tests/load-sim.ts 3 25`)
> **Önemli Not:** Bu test tek bir Windows geliştirme makinesinde loopback (`127.0.0.1`) üzerinden çalıştırılmıştır; gerçek 700 kişilik internet/TLS trafiğinin yerine geçmez.

| Ölçüm | Gerçekleşen Değer |
| --- | --- |
| Eşzamanlı Oda Sayısı | 3 |
| Oda Başına Katılımcı | 25 |
| Toplam Eşzamanlı Katılımcı | 75 (+ 3 moderatör = 78 WebSocket) |
| 75 Katılımcının Odaya Katılım Süresi | 55 ms |
| 75 Eşzamanlı Cevap Gönderimi | 7 ms (75 / 75 başarılı) |
| 75 Eşzamanlı Tepki İşleme | 6 ms (75 / 75 başarılı) |
| Toplam Süreç Belleği (Sunucu + 78 test istemcisi) | 94.8 MB RSS / 21.2 MB Heap |
| Toplam Test Süresi | 92 ms |

---

## 2. 700 Eşzamanlı Katılımcı (7–10 Oda × 70–100 Kişi) İçin Aşamalı Yük Testi Planı

Büyük açılış etkinliğinden **en az 1 hafta önce** hedef üretim (production) ortamında aşağıdaki 3 kademeli yük testi yapılmalıdır:

### Kademe 1 — 200 Katılımcı (2 Oda × 100 Kişi)
- **Hedef:** Tek bir Node.js örneğinin (en az 1 vCPU / 1 GB RAM, WebSocket destekli reverse proxy arkasında) 2 büyük odada CPU, RAM ve event-loop gecikmesini ölçmek.
- **Araç:** Ayrı bir yük üreteci makineden `k6` (xk6-websockets) veya `Artillery` (`artillery-engine-socketio-v3`) ya da dağıtık Node.js worker'ları (`tests/load-sim.ts` hedef URL parametresi eklenerek).

### Kademe 2 — 700 Katılımcı (8 Oda × 88 Kişi)
- **Senaryo (Gerçek Etkinlik Akışı):**
  1. 0–2. dakika: 700 kullanıcı 120 saniye içinde kademeli bağlanır (ramp-up).
  2. 2–3. dakika: 8 moderatör 10 saniye arayla Soru 1'i başlatır; %85 katılım (~600 cevap) 60 sn içinde gönderilir.
  3. 3–4.5. dakika: Aşama 2 (Keşfet & Bağlan) açılır; katılımcı başına ortalama 4 emoji tepkisi + 1 yorum (~2.800 tepki + ~700 yorum / 90 sn).
  4. 4.5–5.5. dakika: %15 katılımcı (105 kişi) mobil Zoom geçişini simüle etmek için bağlantıyı kesip 5 sn sonra `reconnectToken` ile geri bağlanır.
  5. 5.5–15. dakika: 5 soruluk tam oturum tamamlanır ve tüm odalar sonlandırılır.

### Kademe 3 — Pik Stres Testi (1.000 Katılımcı, %40 Güvenlik Payı)
- Aynı anda 1.000 bağlantı ile dosya tanımlayıcı (`ulimit -n >= 4096`), reverse proxy WebSocket limitleri ve bellek geri kazanımı doğrulanır.

---

## 3. Başarı Kriterleri (Go / No-Go Eşikleri)

| Metrik | Kabul Eşiği |
| --- | --- |
| Bağlantı başarı oranı | ≥ %99.5 |
| Mesaj / durum yayını p95 gecikmesi | ≤ 500 ms |
| Cevap / yorum ACK hata oranı | ≤ %0.5 (rate-limit hariç) |
| Sunucu CPU kullanımı (700 kişi, pik an) | ≤ %70 |
| Node.js Heap kullanımı | ≤ 400 MB (oturum sonrası başlangıç seviyesine dönmeli) |
| Event-loop lag (p95) | ≤ 100 ms |

---

## 4. 700 Kişi İçin Mimari Ölçekleme Notları

- **Mevcut optimizasyon:** Sunucu, oda başına **50 ms leading+trailing yayın birleştirme (coalescing)** uygular. Bir odada 100 kişi aynı saniyede tepki verdiğinde 100 × 100 = 10.000 paket yerine en fazla ~20 birleştirilmiş güncelleme gönderilir.
- **Tek örnek kapasitesi:** Tek bir 2 vCPU / 2 GB RAM konteyner (ör. Fly.io / Railway / Render Starter+ veya Dedicated VM) üzerinde sticky-session ihtiyacı olmadan tüm 700 bağlantıyı yönetmek en basit ve güvenilir yaklaşımdır.
- **Dikkat:** `in-memory` oda depolaması kullanıldığı için sunucu **tek instance (1 replica)** olarak çalıştırılmalıdır. Birden fazla instance gerekirse Socket.IO Redis Adapter + Redis geçici state gerekir (pilot ve 700 kişilik tek etkinlik için tek güçlü instance önerilir).
- **Ek optimizasyon adayı (yük testinde p95 > 500 ms çıkarsa):** `participant:state` tam snapshot'ı yerine delta (artımlı) olaylar (`answer:added`, `reaction:updated`, `comment:added`) gönderilerek bant genişliği %80+ azaltılabilir.
