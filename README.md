# The Apex — Spa & Fitness | Web, PWA & Müşteri Takip Sistemi

Diyarbakır Kayapınar Mövenpick Otel bünyesindeki **The Apex Spa & Fitness** için hazırlanmış, müşteri ve yetkili ekranları ayrılmış Web + PWA + QR Giriş + CRM/POS uygulaması.

## Ekranlar & Adresler

| Ekran | URL | Açıklama |
|---|---|---|
| **Müşteri Web Sitesi & Üye Girişi (PWA)** | `/` (`index.html`) | Kurumsal vitrin, online randevu, üye girişi, kamera ile salon kapı QR okutma ve telefona uygulama (PWA) kurulumu. |
| **Yetkili & Resepsiyon Paneli (CRM)** | `/admin` veya `/admin.html` | Şifreli personel girişi, canlı turnike karşılama ekranı, kapı QR posterleri, ayrı Gym/Spa üyelik yönetimi, Vitamin Bar POS, randevu ve yedekleme. |

## Test Hesapları

### Yetkili / Personel Girişi (`/admin`)
- **Salon Yöneticisi (Tam Yetki):** Kullanıcı `admin` *(tanımlı yönetici şifresi ile)*
- **Resepsiyon Görevlisi (Operasyonel Yetki):** Kullanıcı `resepsiyon` *(yönetici panelindeki `Personel & Yetkiler` sekmesinden tüm personel hesapları ve şifreleri yönetilebilir)*

### Örnek Üye Hesapları (`/` → Üye Girişi & QR)
- **Ahmet Karahan:** `APX-1001` • PIN `1890` (Gym + Spa aktif, borç yok)
- **Elif Yılmaz:** `APX-1002` • PIN `3312` (Sadece Spa, 5 gün kaldı, 265 TL açık borç)
- **Burak Kaya:** `APX-1003` • PIN `7421` (Gym + Spa aktif, 415 TL açık borç)
- **Zeynep Demir:** `APX-1004` • PIN `4962` (Sadece Gym, 3 gün kaldı)

## GitHub → Render Üzerinde Yayınlama

Bu proje tamamen statik (`HTML + CSS + JS + PWA`) yapıda olduğu için **Render Static Site** üzerinde ücretsiz ve otomatik **HTTPS (SSL)** ile saniyeler içinde yayınlanır.

### Yöntem 1: Blueprint ile Otomatik Kurulum (`render.yaml`)
1. Bu klasörü GitHub üzerinde bir repoya yükleyin.
2. [Render](https://dashboard.render.com/) panelinde **New → Blueprint** seçeneğine tıklayın.
3. GitHub reponuzu seçin; `render.yaml` dosyası otomatik algılanır (`/admin` yönlendirmesi, PWA header'ları ve kamera izinleri dahil).
4. **Apply** butonuna basın.

### Yöntem 2: Manuel Static Site Kurulumu
1. Render panelinde **New → Static Site** seçin ve GitHub reponuzu bağlayın.
2. Ayarlar:
   - **Build Command:** *(boş bırakın)*
   - **Publish Directory:** `.`
3. **Create Static Site** butonuna basın.

> **Test Notu:** Şu anki test sürümü tarayıcı hafızasını (`localStorage`) kullanır. Aynı tarayıcıda bir sekmede `/` (Müşteri) ve diğer sekmede `/admin` (Resepsiyon) açarsanız giriş/çıkış ve tahsilatlar anlık senkronize olur. Farklı cihazlar (müşteri telefonu ↔ resepsiyon bilgisayarı) arası gerçek zamanlı senkronizasyon için canlı aşamada ortak veritabanı (ör. Supabase) bağlanacaktır.
