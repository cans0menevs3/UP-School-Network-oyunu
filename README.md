# UP School – Networking Bingo

UP School öğrencilerinin Zoom breakout room etkinliklerinde telefonlarından veya bilgisayarlarından kolayca oynayabileceği sade, mobile-first interaktif 3×3 dijital Networking Bingo kartı.

## Özellikler

- **Sade Giriş Ekranı:** Yalnızca program ekibi tarafından verilen **Oyuncu Kodu** ve isteğe bağlı **Oyuncu Adı (takma ad)**. Ad girmek istemeyen öğrenciler anonim olarak devam edebilir; yalnızca oyuncu kodları görüntülenir.
- **Tek Sayfa, Mobile-First Arayüz:** UP School başlığı, Networking Bingo başlığı, oyuncu adı/kodu, kısa açıklama, tamamlanan görev sayısı, ilerleme çubuğu ve 3×3 interaktif Bingo kartı.
- **Düzenlenebilir 3×3 Bingo Kartı:** 9 Bingo görevinin her birine dokunarak tanışılan kişinin takma adı veya oyuncu kodu girilebilir. Tamamlanan kutular yeşile döner ve istenildiğinde düzenlenebilir veya temizlenebilir.
- **5 Görev Tebrik Animasyonu:** 5 görev tamamlandığında konfeti ve tebrik ekranı gösterilir; öğrenciler isterse kalan 4 kutuyu da tamamlayabilir.
- **Sıfır Sunucu / Tam Gizlilik:** Veritabanı, backend, kimlik doğrulama veya analytics bulunmaz. Tüm ilerleme yalnızca kullanıcının tarayıcısında `localStorage` ile saklanır ve tek tıkla sıfırlanabilir.

## Geliştirme & Yayınlama

```bash
npm install
npm run dev
npm run test:logic
npm run build
```

Vercel deployment yapılandırması [vercel.json](./vercel.json) dosyasında hazırdır (`Build Command: npm run build`, `Output Directory: dist`).
