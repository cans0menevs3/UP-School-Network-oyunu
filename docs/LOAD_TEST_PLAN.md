# Otomatik Yük Testi Sonuçları, Hosting Limitleri ve 700 Kullanıcı Kapasite Raporu

## 1. Gerçekleştirilen Otomatik Sanal Kullanıcı Test Sonuçları

Test aracı: [tests/load-suite.ts](../tests/load-suite.ts) (gerçek Node.js + Express + Socket.IO sunucusu ve gerçek WebSocket `socket.io-client` istemcileri).

> **Şeffaflık Notu:** Aşağıdaki ölçümler tek bir Windows geliştirme makinesinde loopback (`127.0.0.1`) üzerinden, sunucu ile tüm sanal istemciler aynı Node.js sürecinde çalışırken alınmıştır. Gerçek internet gecikmesi (TLS + mobil 4G/Wi-Fi) ve hedef bulut sunucusunun vCPU/RAM sınırları üretim öncesi ayrı olarak doğrulanmalıdır.

### A. Optimizasyon Öncesi vs Sonrası (Tespit Edilen Darboğaz ve Düzeltme)
- **Tespit edilen darboğaz:** İlk 700 kullanıcılık (7×100) sentetik tepki patlamasında her tekil emoji tıklaması odaya ayrı ayrı yayınlandığı için tepki ACK p95 gecikmesi **1.027,1 ms** (1.000 kullanıcıda **1.356,8 ms**) seviyesine yükseldi.
- **Uygulanan çözüm:**
  1. Tüm yüksek frekanslı etkileşimler (sayılar, zamanlayıcı, yorumlar, öne çıkarma, silme) tam oda snapshot'ı yerine hafif artımlı delta paketlerine geçirildi.
  2. Emoji tepkileri için **60 ms oda bazlı toplu birleştirme (`room:reactionsBatch`)** eklendi ve `perMessageDeflate: false` yapılarak küçük paketlerdeki zlib CPU yükü kaldırıldı.
- **Ölçülen kazanç:** 700 kullanıcıda tepki p95 gecikmesi **1.027,1 ms → 85,4 ms** (12× iyileşme), 100 tek odada **194,5 ms → 15,5 ms** (12,5× iyileşme), 1.000 kullanıcıda **1.356,8 ms → 356,5 ms** (3,8× iyileşme) oldu.

### B. Optimizasyon Sonrası Ölçülen Değerler (`npx tsx tests/load-suite.ts`)

| Senaryo | Bağlantı Başarısı | Hata / Kayıp Mesaj | Katılım p95 | Cevap p95 | Tepki p95 | Yorum p95 | Açılım & İzolasyon | Süreç Belleği (Sunucu + Clientlar) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| **1. Tek Oda (1×100)** + Timer + Reconnect | **%100** (100/100) | 0 hata / 0 kayıp | 17,5 ms | 13,0 ms | 15,5 ms (300 tepki) | 76,5 ms (50 yorum) | %100 açılım, 0 sızıntı, %100 timer, %100 reconnect (20/20) | 126,2 MB RSS / 30,5 MB Heap |
| **2. Hedef Etkinlik (7×100 = 700)** | **%100** (700/700) | 0 hata / 0 kayıp | 12,0 ms | 81,8 ms | 85,4 ms (1.400 tepki) | 489,9 ms (175 yorum) | %100 açılım, 0 sızıntı | 212,5 MB RSS / 40,4 MB Heap |
| **3. Kapasite Payı (10×100 = 1.000)** | **%100** (1.000/1000) | 0 hata / 0 kayıp | 36,8 ms | 317,4 ms | 356,5 ms (1.000 tepki) | 820,2 ms (150 yorum) | %100 açılım, 0 sızıntı | 224,5 MB RSS / 58,5 MB Heap |

- **Sürekli Kısa Soak Testi (30,8 sn, 60 kullanıcı, 18 tur / 3+ tam oturum):** 1.680/1.680 işlem başarılı (0 hata). Heap başlangıçta `44,5 MB` iken oturum temizlikleri ve GC ile `21,3 – 34,5 MB` bandında sabit kaldı (bellek sızıntısı gözlenmedi).
- **20 Dakikalık Kesintisiz Soak Testi Durumu:** `tests/load-suite.ts --soak-minutes=20` komutu hazırdır ancak bu oturumda tam 20 dakika boyunca çalıştırılmamıştır; büyük etkinlikten önce hedef sunucuda 20 dakika kesintisiz çalıştırılması zorunludur.

---

## 2. Etkinlik İçin Uygun Hosting Seçenekleri ve Limitler

Uygulama geçici oda durumunu tek Node.js sürecinde (RAM'de) tuttuğu için **tek instance (1 replica)**, **uyku modu kapalı (always-on)** ve **kalıcı WebSocket destekli** bir ortam seçilmelidir.

| Seçenek | Uygunluk | Önerilen Kaynak | WebSocket & Limit Notları |
| --- | --- | --- | --- |
| **Railway (Hobby / Pro — Tek Servis)** | Pilot + 700 kişi için çok kolay | 2 vCPU / 2 GB RAM (1 replica) | Kalıcı WebSocket destekler, uyku modu kapatılabilir, otomatik HTTPS. |
| **Fly.io (Dedicated/Shared 2x — `fra` veya `ams`)** | 700–1.000 kişi için yüksek performans | `shared-cpu-2x` veya `performance-1x` (2 GB RAM, `min_machines_running = 1`) | Düşük gecikme (Avrupa bölgesi), WebSocket proxy limiti yüksek, `auto_stop_machines = "off"` yapılmalı. |
| **Render (Standard Web Service)** | Pilot + 700 kişi için uygun | 1–2 CPU / 2 GB RAM (Free tier KULLANILMAMALI) | Free tier 15 dk hareketsizlikte uyur ve 512 MB RAM ile sınırlıdır; etkinlik günü için ücretli Standard plan gerekir. |
| **Hetzner / DigitalOcean Tek VM + Caddy (HTTPS)** | En öngörülebilir kapasite ve düşük maliyet | 2–4 vCPU / 4 GB RAM (Ubuntu + Caddy reverse proxy) | Proxy zaman aşımı veya platform WebSocket kotası yok; `ulimit -n 8192` kolayca ayarlanır. |
| **Cloudflare Quick Tunnel (mevcut pilot)** | Yalnızca bugünkü 3–5 kişilik küçük pilot | Yerel bilgisayar | Üretim / 700 kişi için **uygun değildir** (uptime garantisi yoktur, yerel bilgisayar + ev internetine bağlıdır). |
| **Vercel / Netlify Serverless** | **UYGUN DEĞİL** | — | Serverless fonksiyonlar kalıcı Socket.IO WebSocket bağlantılarını ve in-memory oda durumunu desteklemez. |

---

## 3. Sunucu Yeniden Başlatıldığında Oturumların Korunması Değerlendirmesi

- **Mevcut tasarım (tamamen RAM / in-memory):** Gizlilik ve veri minimizasyonu gereği oturum verisi diske yazılmaz; oturum kapanınca veya süreç kapanınca kalıntı kalmaz.
- **Risk:** Etkinlik sırasında beklenmeyen bir sunucu yeniden başlatması (crash/deploy) olursa aktif odalar sıfırlanır.
- **Önerilen pratik denge:**
  1. Etkinlik günü sunucuda otomatik deploy/restart ve uyku modu kapatılmalı, tek stabil sürüm önceden çalıştırılmalıdır.
  2. İleride yeniden başlatma dayanıklılığı istenirse, **kalıcı veritabanı yerine** yalnızca kısa TTL'li (örn. 1 saat) ve şifreli **Redis (volatile / no-AOF)** snapshot katmanı eklenebilir; oturum bittiğinde Redis anahtarı anında `DEL` edilir. Bu pilot ve tek etkinlik için karmaşıklık yaratmaması adına şimdilik eklenmemiştir.
