# İLERLEME / DEVAM NOTU

Durum (2026-12-08): **Tüm proje dosyaları yazıldı.** Henüz Vercel'de derlenmedi (bu bilgisayarda Node.js yok).
Sıradaki adım: README.md'deki kurulum adımları (Supabase şeması → anahtarlar → GitHub → Vercel).

Kurallar: npm / npx / node ÇALIŞTIRMA (Node kurulu değil). Build Vercel'de.

## Yapılanlar

- [x] Yapılandırma: package.json, tsconfig.json, next.config.ts, postcss.config.mjs, tailwind.config.ts, next-env.d.ts, .gitignore, .env.example
- [x] Veritabanı: supabase/schema.sql (enum'lar, tablolar, RLS, realtime, import_materials fonksiyonu, ilk admin 1001/1234)
- [x] lib: types, labels, validation, session (jose), auth, supabase/server, supabase/client, http, push, push-client, requests, api-client, sound, uuid, app-icon
- [x] middleware.ts (rota koruma + role göre yönlendirme)
- [x] API: auth/login, auth/logout, auth/me, push/subscribe, push/test, requests, requests/[id]/status, materials, users, users/[id], users/[id]/pin
- [x] PWA: public/manifest.json, public/sw.js, public/icon.svg, app/icons/*.png/route.tsx (PNG ikonlar derlemede ImageResponse ile üretilir)
- [x] UI: layout, globals.css, error.tsx, login, formen, mudur, depo, admin, TopBar, Badges, QtyInput, RequestItem, HistoryList, ui
- [x] hooks/useRealtimeRequests.ts (Realtime sinyali + yedek yoklama + Web Audio ding)
- [x] README.md, scripts/generate-secrets.ps1

## Verilen tasarım kararları

- Realtime: tarayıcı anon anahtarla sadece `requests` tablosunun `id, status, department, created_at` sütunlarını görebilir; bu yalnızca "değişti" sinyali. Liste her zaman /api/requests'ten gelir. Realtime yoksa 20-30 sn'de bir yoklama.
- Spec'e ekler: users.failed_attempts + locked_until (5 hatalı PIN → 15 dk kilit), kullanıcı düzenleme/pasif yapma, push test butonu, push endpoint beyaz listesi.
- PNG ikonlar dosya olarak değil, `app/icons/<ad>.png/route.tsx` ile derleme sırasında üretiliyor (oturumda terminal çalışmadığı için).

## Doğrulanmamış olanlar

- TypeScript/Next derlemesi hiç çalıştırılmadı; ilk Vercel build logunda hata çıkarsa buradan düzeltilecek.
- scripts/generate-secrets.ps1 çalıştırılıp denenmedi (oturumda terminal yanıt vermedi). Çalışmazsa README'deki tarayıcı konsolu yöntemi kullanılabilir.
