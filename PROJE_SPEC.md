# PROJE SPESİFİKASYONU (kullanıcının orijinal isteği — 2026-12-07)

Bu bilgisayarda Node.js kurulu değil. Terminalde npm, npx veya node komutu ÇALIŞTIRMADAN doğrudan tüm proje dosyalarını eksiksiz oluştur. Derleme işlemi Vercel'de yapılacak, bu yüzden TypeScript ve Next.js build hatalarına karşı son derece dikkatli ol.

PROJE: Fabrika içi 3 rollü (Formen -> Müdür -> Depocu) PWA Malzeme Talep ve Onay Sistemi.
TEKNOLOJİ: Next.js 15 (App Router), TypeScript, Tailwind CSS, @supabase/supabase-js, web-push, jose, bcryptjs (native bcrypt KULLANMA, sadece pure-JS bcryptjs kullan).

1. YAPILANDIRMA DOSYALARI:
- package.json (next, react, react-dom, @supabase/supabase-js, web-push, jose, bcryptjs ve devDependencies: typescript, tailwindcss, postcss, autoprefixer, @types/node, @types/react, @types/web-push, @types/bcryptjs)
- tsconfig.json, next.config.ts, postcss.config.mjs, tailwind.config.ts
- public/manifest.json ve PWA için basit ama geçerli SVG/PNG uygulama ikonları (public/icons/icon-192.png ve icon-512.png veya manifest'te çalışacak geçerli ikonlar)

2. VERİTABANI (`supabase/schema.sql`):
- `create extension if not exists pgcrypto;` ekle.
- Enum'lar:
  - user_role: 'formen', 'mudur', 'depocu', 'admin'
  - request_status: 'bekliyor', 'onaylandi', 'reddedildi', 'stokta_yok', 'teslim_edildi'
  - urgency_level: 'normal', 'acil', 'hat_durdu'
- Tablolar:
  - `users`: id (uuid pk), sicil_no (text unique not null), full_name (text not null), pin_hash (text not null), role (user_role not null), department (text), is_active (boolean default true), created_at (timestamptz default now())
  - `materials`: id (uuid pk), code (text unique), name (text not null), default_unit (text not null default 'Adet')
  - `requests`: id (uuid pk), client_request_id (uuid unique not null), department (text not null), material_id (uuid references materials(id)), material_name (text not null), unit (text not null), requested_qty (numeric not null), approved_qty (numeric), delivered_qty (numeric), urgency (urgency_level default 'normal'), status (request_status default 'bekliyor'), note (text), reject_or_warehouse_note (text), created_by (uuid references users(id)), created_at (timestamptz default now()), approved_by (uuid references users(id)), approved_at (timestamptz), delivered_by (uuid references users(id)), delivered_at (timestamptz)
  - `push_subscriptions`: id (uuid pk), user_id (uuid references users(id) on delete cascade), endpoint (text unique not null), p256dh (text not null), auth (text not null), device_label (text), updated_at (timestamptz default now())
- Realtime aç: `alter publication supabase_realtime add table requests;`
- İlk Admin hesabı için dosyanın en altına hazır SQL INSERT koy: Sicil No `'1001'`, Ad `'Sistem Admin'`, Role `'admin'`, Department `'Genel'`, PIN `'1234'` (`crypt('1234', gen_salt('bf'))` kullanarak).

3. GİRİŞ VE YETKİ (`lib/auth.ts`, `/api/auth/login`, `/api/auth/logout`, `/api/auth/me`, `/login`):
- Açık kayıt ("Kayıt Ol") sayfası OLMAYACAK.
- `/login`: Büyük dokunmatik tuşlarla Sicil No + PIN girişi. `bcryptjs.compare` ile doğrular, `jose` ile 30 günlük imzalı `HttpOnly` JWT cookie (`JWT_SECRET` env değişkeniyle) oluşturur ve kullanıcıyı rolüne göre (`/formen`, `/mudur`, `/depo`, `/admin`) yönlendirir.

4. WEB PUSH VE CANLI HABERLEŞME:
- `lib/push.ts`: `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_CONTACT_EMAIL` kullanarak push yollar. 404/410 dönen ölü abonelikleri `push_subscriptions` tablosundan otomatik siler. `getUserIdsByRole(role, department)` fonksiyonu müdürlerde ilgili bölümü ve 'Genel' departmanlı müdürleri bulur.
- `public/sw.js`: Push geldiğinde bildirimi gösterir (`urgent` ise `requireInteraction: true`). Tıklandığında açık pencere varsa odaklayıp ilgili URL'ye yönlendirir, yoksa yeni pencere açar.
- `/api/push/subscribe`: Mevcut oturumdaki kullanıcının push aboneliğini `endpoint` üzerinden `upsert` eder.
- `hooks/useRealtimeRequests.ts`: Supabase Realtime ile `requests` tablosunu canlı dinler. Depocu ekranında yeni `onaylandi` kayıt düştüğünde harici mp3 dosyasına ihtiyaç duymadan **Web Audio API** ile kısa bir bip/ding sesi çalar.
- Ortak üst bar bileşeni: Kullanıcı adı, rolü, çıkış butonu ve bildirim izni kontrolü. İzin yoksa 'Bildirimleri Aç' butonu gösterir; iOS Safari algılanır ama standalone (Ana Ekrana Ekle) modunda değilse 'Bildirim almak için Paylaş -> Ana Ekrana Ekle yapın' uyarısı gösterir.

5. API VE EKRANLAR:
- `POST /api/requests`: Sadece formen/admin. `client_request_id` ile çift gönderimi engeller. Kaydedince ilgili bölüm müdürlerine Web Push gönderir (`hat_durdu` ve `acil` durumlarında başlığa uyarı emojisi ekler).
- `PATCH /api/requests/[id]/status`:
  - Müdür (`onayla` / `reddet`): Sadece `bekliyor` durumundaki talepler. Onaylayınca `approved_qty` kaydeder, **depoculara** ve **formene** Web Push atar. Reddedince sebep zorunludur, formene Web Push atar.
  - Depocu (`teslim_et` / `stokta_yok`): Sadece `onaylandi` durumundaki talepler. Teslim edince `delivered_qty` kaydeder, formene Web Push atar. Stokta yoksa hem formene hem onaylayan müdüre Web Push atar.
- `/formen`: Tablet uyumlu dev butonlar, malzeme kataloğundan otomatik tamamlama (listede yoksa serbest yazma), miktar, birim, aciliyet, not ve altta kendi taleplerinin canlı durumu.
- `/mudur`: Bölümüne düşen bekleyen talepler, kart üstünde onaylanacak miktarı düzenleyebilme, tek tık Onayla ve sebep zorunlu Reddet.
- `/depo`: Sadece `onaylandi` talepler, canlı güncelleme + sesli uyarı, teslim miktarı ile 'Teslim Edildi' ve açıklama ile 'Stokta Yok' butonları.
- `/admin`: Kullanıcı listesi, yeni kullanıcı ekleme (Sicil No, Ad, Rol, Bölüm, PIN), PIN sıfırlama ve CSV/metin yapıştırarak toplu malzeme kataloğu ekleme.

Önce dosya planını kısaca yaz, hemen ardından onay beklemeden tüm dosyaları sırayla oluştur.
