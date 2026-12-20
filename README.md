# The Apex — Spa & Fitness (`theapexspa.com`)

Diyarbakır Kayapınar Mövenpick Otel bünyesindeki **The Apex Spa & Fitness** için hazırlanan modern web sitesi, salon video vitrini, tek ekran birleşik giriş (**Üye • Personel • Yönetici**), mobil QR giriş-çıkış, Vitamin Bar POS ve PWA platformu.

## Öne Çıkan Özellikler
- **Tek Ekran Birleşik Giriş (`theapexspa.com/giris` veya `Giriş Yap`):** Üye, Resepsiyon, Vitamin Bar ve Yönetici hesapları tek ekrandan giriş yapar; herkes yalnızca kendi yetkili panelini görür.
- **Salonumuzdan Videolar (Orijinal Kalite & Sessiz Başlatma):** Ana sayfada videolar sessiz (`mute`) otomatik başlar, ziyaretçi tek tıkla sesi açabilir. Resepsiyon ve Yönetici video ekleyebilir, sıralayabilir ve silebilir.
- **Mobil QR Giriş & Çıkış Takibi:** Android & iPhone kamera desteği, karşılama ekranı (Hoş Geldiniz, Kalan Süre, Kayıt Bitiş Tarihi, Cüzdan Bakiyesi, Açık Bar Borcu) ve **Şu An İçeridekiler** canlı listesi.
- **PWA (Yuvarlak Apex Logolu):** Android, iOS ve Masaüstüne uygulama olarak kurulabilir.

## Çalışma Saatleri
- **Spor Salonu:** 08:00 – 22:00
- **Spa & Açık Havuz:** 13:00 – 00:00

## Canlıya Alma Rehberi (`theapexspa.com` — Natro + GitHub + Render)

1. **Natro'dan Alan Adı Alımı:** Yalnızca **`theapexspa.com`** alan adını (domain) satın alın. Ekstra hosting veya ücretli SSL almanıza gerek yoktur (Render ücretsiz hosting + otomatik Let's Encrypt HTTPS SSL sağlar).
2. **GitHub'a Yükleme:** `gym1` klasörünün **içindeki tüm dosyaları** (`index.html`, `styles.css`, `app.js`, `store.js`, `qr.js`, `video-db.js`, `manifest.webmanifest`, `sw.js`, `render.yaml`, `robots.txt`, `sitemap.xml`, `assets/`) yeni bir GitHub deposunun (ör. `theapexspa`) ana dizinine yükleyin.
3. **Render Static Site Kurulumu:** Render Dashboard → **New + → Static Site** → GitHub deposunu seçin → **Build Command:** boş, **Publish Directory:** `.` → **Create Static Site**.
4. **Özel Alan Adı (Custom Domain) & Natro DNS:**
   - Render → **Settings → Custom Domains** → **`theapexspa.com`** ekleyin (Render `www.theapexspa.com` yönlendirmesini de otomatik önerir).
   - Natro Müşteri Paneli → **Alan Adlarım → `theapexspa.com` → DNS Yönetimi** ekranında mevcut park kayıtlarını kaldırıp Render'ın verdiği şu kayıtları ekleyin:
     - **A Kaydı:** Host `@` (veya boş) → Değer: Render'ın gösterdiği IP (genellikle `216.24.57.1`)
     - **CNAME Kaydı:** Host `www` → Değer: `<servis-adiniz>.onrender.com` (ör. `theapexspa.onrender.com`)
   - Render ekranında **Verify** butonuna basın; DNS yayılımı (5–30 dk) sonrası ücretsiz **HTTPS/SSL sertifikası** otomatik aktif olur.
