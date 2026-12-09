# Malzeme Talep ve Onay Sistemi (PWA)

Fabrika içi 3 adımlı malzeme talep akışı:

```
Formen  ──talep──▶  Müdür  ──onay──▶  Depocu  ──teslim / stokta yok──▶  Formen
```

- **Formen** (`/formen`): Katalogdan malzeme seçer (listede yoksa serbest yazar), miktar, birim, aciliyet ve not girip gönderir. Kendi taleplerinin durumunu canlı izler.
- **Müdür** (`/mudur`): Bölümüne düşen bekleyen talepleri görür, onaylanacak miktarı düzenleyip **Onayla** ya da sebep yazarak **Reddet** der.
- **Depocu** (`/depo`): Onaylı talepleri canlı görür (yeni talep gelince **ding** sesi çalar), **Teslim Edildi** ya da açıklamayla **Stokta Yok** der.
- **Yönetici** (`/admin`): Kullanıcı ekler, düzenler, PIN sıfırlar, pasif yapar; katalog için toplu malzeme yapıştırır. Diğer tüm ekranlara da girebilir.

Her adımda ilgili kişilere **Web Push bildirimi** gider (telefon kilitliyken bile).

Teknoloji: Next.js 15 (App Router), TypeScript, Tailwind CSS, Supabase (Postgres + Realtime), web-push, jose (JWT), bcryptjs.

---

## Kurulum (Node.js gerekmez; derleme Vercel'de yapılır)

### 1. Supabase

1. [supabase.com](https://supabase.com) üzerinde yeni bir proje açın.
2. **SQL Editor** → **New query** → `supabase/schema.sql` dosyasının tamamını yapıştırın → **Run**.
   - Tablolar, güvenlik ayarları, Realtime yayını ve ilk yönetici hesabı oluşur.
   - Dosya tekrar çalıştırılabilir; mevcut verileri silmez.
3. **Project Settings → API** bölümünden şunları not edin:
   - Project URL → `NEXT_PUBLIC_SUPABASE_URL`
   - `anon` / `publishable` anahtar → `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `service_role` / `secret` anahtar → `SUPABASE_SERVICE_ROLE_KEY` (**gizli**, sadece Vercel'e girilir)

### 2. Gizli anahtarları üretin

Proje klasöründe PowerShell açıp çalıştırın:

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\generate-secrets.ps1
```

Çıktıdaki `JWT_SECRET`, `NEXT_PUBLIC_VAPID_PUBLIC_KEY` ve `VAPID_PRIVATE_KEY` satırlarını saklayın.

<details>
<summary>Alternatif: tarayıcı konsolu ile üretmek</summary>

Herhangi bir sayfada F12 → Console sekmesine yapıştırıp Enter'a basın:

```js
(async () => {
  const b64u = (a) => btoa(String.fromCharCode(...a)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const kp = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const pub = new Uint8Array(await crypto.subtle.exportKey('raw', kp.publicKey));
  const jwk = await crypto.subtle.exportKey('jwk', kp.privateKey);
  console.log('JWT_SECRET=' + b64u(crypto.getRandomValues(new Uint8Array(48))));
  console.log('NEXT_PUBLIC_VAPID_PUBLIC_KEY=' + b64u(pub));
  console.log('VAPID_PRIVATE_KEY=' + jwk.d);
})();
```
</details>

### 3. Kodu GitHub'a yükleyin

- GitHub'da yeni (tercihen **private**) bir depo açın.
- **Add file → Upload files** ile bu klasörün içeriğini sürükleyip bırakın (`node_modules` ve `.env` dosyaları yoktur, yüklenmez) ya da GitHub Desktop kullanın.

### 4. Vercel

1. [vercel.com](https://vercel.com) → **Add New → Project** → GitHub deposunu seçin (Framework: Next.js otomatik gelir).
2. **Environment Variables** bölümüne şu 7 değişkeni ekleyin (örnek: `.env.example`):

   | Değişken | Değer |
   | --- | --- |
   | `NEXT_PUBLIC_SUPABASE_URL` | Supabase Project URL |
   | `NEXT_PUBLIC_SUPABASE_ANON_KEY` | anon / publishable anahtar |
   | `SUPABASE_SERVICE_ROLE_KEY` | service_role / secret anahtar |
   | `JWT_SECRET` | script çıktısı |
   | `NEXT_PUBLIC_VAPID_PUBLIC_KEY` | script çıktısı |
   | `VAPID_PRIVATE_KEY` | script çıktısı |
   | `VAPID_CONTACT_EMAIL` | sizin e-posta adresiniz |

3. **Deploy**. (`NEXT_PUBLIC_` ile başlayanlar derleme sırasında koda gömülür; sonradan değiştirirseniz **Redeploy** yapın.)

### 5. İlk giriş

- Sicil No: **1001** — PIN: **1234**
- Hemen **Yönetim → Kullanıcılar → Sistem Admin → PIN Sıfırla** ile kendi PIN'inizi değiştirin.
- Müdür, formen ve depocu hesaplarını ekleyin; **Malzeme Kataloğu** sekmesinden malzemeleri yapıştırın.

---

## Cihazlara kurulum ve bildirimler

**Android (Chrome):** Siteyi açın → menü → **Ana ekrana ekle / Uygulamayı yükle** → uygulamadan giriş yapın → üst bardaki **🔔 Bildirimleri Aç**.

**iPhone / iPad (iOS 16.4 ve üstü):** Safari'de açın → **Paylaş → Ana Ekrana Ekle** → ana ekrandaki simgeden açıp giriş yapın → **🔔 Bildirimleri Aç**. (Safari sekmesinde iOS bildirim izin vermez; uygulama bu durumda uyarı gösterir.)

**Bilgisayar (Chrome/Edge):** Giriş yapın → **🔔 Bildirimleri Aç**.

Bildirim açıkken üst bardaki **🔔 Test** düğmesi o kullanıcının tüm cihazlarına deneme bildirimi yollar.

Ortak kullanılan tablette çıkış yapıldığında cihazın bildirim aboneliği o kullanıcıdan ayrılır; yeni giren kullanıcıya bağlanır.

---

## Kurallar

- **Bölümler:** Formenin talebi, formenin bölümüne gider. Müdür yalnızca kendi bölümünü görür; bölümü **Genel** olan müdür tüm bölümleri görür. Bölüm adlarını herkes için birebir aynı yazın (Yönetim ekranı mevcut bölümleri öneri olarak sunar).
- **Aciliyet:** `HAT DURDU` ve `Acil` talepler listelerde en üstte, kırmızı/turuncu görünür; bildirimleri uyarı emojili başlıkla gelir ve kapatılana kadar ekranda kalır.
- **Çift gönderim:** Her talep cihazda üretilen bir kimlikle (`client_request_id`) gönderilir; bağlantı kopup tekrar basılırsa ikinci kayıt oluşmaz.
- **Eşzamanlılık:** İki müdür ya da iki depocu aynı talebe aynı anda basarsa yalnızca ilki geçerli olur, diğerine uyarı çıkar.
- **Ölü abonelikler:** Push servisi 404/410 döndüren abonelikler otomatik silinir.

## Güvenlik notları

- Açık kayıt yoktur; kullanıcıları yalnızca yönetici ekler.
- PIN'ler bcrypt ile saklanır. Aynı hesaba **5 hatalı PIN** girilirse hesap **15 dakika** kilitlenir (yönetici PIN sıfırlayınca kilit kalkar).
- Oturum, `JWT_SECRET` ile imzalı, 30 günlük, `HttpOnly` bir çerezdir. Pasif yapılan kullanıcının oturumu bir sonraki istekte düşer.
- Veritabanına yalnızca sunucu `service_role` anahtarıyla erişir. Tarayıcıdaki anon anahtar hiçbir tabloyu okuyamaz; tek istisna, canlı güncelleme sinyali için `requests` tablosunun `id, status, department, created_at` sütunlarıdır. Asıl talep verisi her zaman oturum kontrollü API'den gelir.

## Malzeme kataloğu biçimi

Excel'den sütunları kopyalayıp yapıştırabilirsiniz (sekme), ya da `;` veya `,` ile ayırın:

```
Kod;Malzeme Adı;Birim
VD-M8-20;Civata M8x20 Galvaniz;Adet
KBL-3x2.5;Kablo NYAF 3x2,5;Metre
Eldiven Nitril;Çift
Bant Koli 45mm
```

- 3 sütun: Kod, Ad, Birim — 2 sütun: Ad, Birim — 1 sütun: Ad (birim "Adet")
- Aynı **kod** tekrar gelirse kayıt güncellenir; kodsuz satırlarda aynı **isim** tekrar eklenmez.
- Virgül hem ayırıcı hem ondalık olabileceğinden, isimde virgül varsa `;` ya da Excel (sekme) kullanın.

## Proje yapısı

```
app/
  login/                 Giriş (büyük dokunmatik tuş takımı)
  formen/ mudur/ depo/ admin/   Rol ekranları
  icons/*.png/route.tsx  PWA ikonları (derlemede PNG üretilir)
  api/auth/{login,logout,me}
  api/requests           GET liste, POST yeni talep
  api/requests/[id]/status   PATCH onayla / reddet / teslim_et / stokta_yok
  api/materials          GET arama, POST toplu ekleme
  api/users, api/users/[id], api/users/[id]/pin
  api/push/subscribe, api/push/test
components/              TopBar, kartlar, ortak UI
hooks/useRealtimeRequests.ts   Supabase Realtime + yedek yoklama + Web Audio ding
lib/                     auth, session (JWT), push, supabase istemcileri, yardımcılar
middleware.ts            Sayfa koruması ve role göre yönlendirme
public/sw.js             Service worker (push + bildirim tıklama)
public/manifest.json     PWA manifesti
supabase/schema.sql      Veritabanı şeması
scripts/generate-secrets.ps1   JWT ve VAPID anahtarı üretici
```

## Sorun giderme

- **Derleme sonrası "Sunucu yapılandırması eksik" hatası:** Vercel ortam değişkenlerini kontrol edip Redeploy yapın.
- **Bildirim gelmiyor:** Üst bardaki 🔔 Test'e basın. "VAPID ayarları eksik" derse 3 VAPID değişkenini kontrol edin. iPhone'da uygulamanın Ana Ekran'dan açıldığından emin olun.
- **"● Canlı" yazmıyor:** Supabase anon anahtarını ve `schema.sql`'in çalıştırıldığını kontrol edin. Canlı bağlantı olmasa da listeler 20-30 saniyede bir kendini yeniler.
- **Depoda ses çalmıyor:** Tarayıcılar sesi ancak bir dokunuştan sonra açar; ekrana bir kez dokunun ya da **Sesi Test Et**'e basın.

- 
