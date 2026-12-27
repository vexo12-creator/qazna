# QAZNA

QAZNA — 3D clicker, boostlar, vazifalar, mavsumiy Friend Quiz, auksion, xizmatlar bozori, klanlar va reyting platformasi.

Bu versiya **Supabase ishlatmaydi**. Hamma narsa o‘z server kodimizda ishlaydi: Node.js API + SQLite-mos baza (lokalda fayl, Vercel'da Turso buluti). Login yo‘q: sayt avtomatik mehmon hisobini ochadi, foydalanuvchi nickname tanlaydi, balans va profil serverda saqlanadi. Telegram ichida ochilsa, Telegram ID orqali avtomatik kiradi. Boshqa telefonda hisobni ochish uchun Recovery Code kerak.

## Talablar
- Node.js 22.5+ (tavsiya: Node 24).
- Server bazasi: `@libsql/client` paketi (SQLite/libSQL mijozi).

## Ishga tushirish (lokal)
    npm ci
    npm run build
    npm start            # http://localhost:8787 (sayt + API bitta portda, lokal fayl bazasi)

Yoki o‘zgartirish bilan ishlash:
    npm run server       # API: http://localhost:8787
    npm run dev          # sayt: http://localhost:3000 (/api -> 8787 proxy)

## Muhit o‘zgaruvchilari
`.env.example` fayliga qarang. Qiymatlarni hosting panelida yozing yoki loyiha ildizida `.env` fayl yarating (server ishga tushganda uni o‘zi o‘qiydi; `.env` gitga tushmaydi):
- `PORT` — server porti (default `8787`, lokal sinovda `3000`).
- `DATABASE_PATH` — lokal SQLite fayli (default `data/qazna.db`). Birinchi ishga tushishda jadvallar va katalog o‘zi yaratiladi.
- `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN` — Turso bulutli bazasi. Bo‘lsa, server shu bazaga ulanadi (Vercel uchun shart). Bo‘lmasa, lokal fayl ishlatiladi.
- `TELEGRAM_BOT_TOKEN` — Telegram bot tokeni (BotFather). Bo‘lmasa, Telegram ID orqali kirish o‘chib turadi, sayt oddiy brauzerda mehmon sifatida ishlayveradi.
- `TELEGRAM_ADMIN_IDS` — admin qilinadigan Telegram IDlar, vergul bilan: `12345,67890`.

## Vercel'ga qo‘yish (tavsiya)
Vercel'da doimiy disk yo‘q, shuning uchun baza **Turso**'da saqlanadi. Kod SQLite so‘rovlariday qoladi, faqat ulanish joyi o‘zgaradi.

1. Vercel'da loyihani GitHub'dan import qiling (`vexo12-creator/qazna`). Framework: Vite. Build: `npm run build`. Output: `dist`.
2. Vercel loyihasida **Storage / Integrations → Turso** ni qo‘shing (bepul reja bor) va baza yarating. Vercel `TURSO_DATABASE_URL` va `TURSO_AUTH_TOKEN` ni o‘zi qo‘yadi.
3. **Settings → Environment Variables** ga `TELEGRAM_BOT_TOKEN` va `TELEGRAM_ADMIN_IDS` ni qo‘shing.
4. Deploy qiling. Barcha `/api/*` so‘rovlari `api/index.mjs` funksiyasiga tushadi (`vercel.json` dagi rewrites orqali). Birinchi so‘rovda jadvallar va katalog o‘zi yaratiladi.
5. BotFather'da Mini App URL: `https://<loyiha>.vercel.app`.

Turso'siz ham deploy qilish mumkin, lekin baza `/tmp` da bo‘ladi va har sovuq ishga tushishda hisoblar yo‘qoladi — faqat sinov uchun.

## Render'ga qo‘yish
Render'da doimiy disk bilan lokal SQLite ishlatiladi:
1. Web Service: build `npm ci && npm run build`, start `npm start`, Node 24.
2. Disk ulanadi: Mount Path `/var/data`, keyin `DATABASE_PATH=/var/data/qazna.db`.
3. `TELEGRAM_BOT_TOKEN`, `TELEGRAM_ADMIN_IDS` qo‘yiladi.

## Telegram Mini App
1. BotFather orqali bot yarating va tokenini `TELEGRAM_BOT_TOKEN` ga yozing.
2. Botda Mini App havolasini saytingizga qaratib sozlang (`/newapp` yoki `/setmenubutton`).
3. Telegram ichida sayt ochilganda `initData` serverda HMAC-SHA256 bilan tekshiriladi. Imzo to‘g‘ri bo‘lsa, foydalanuvchi Telegram ID bo‘yicha topiladi yoki yangi profil ochiladi. Ism Telegramdan olinadi, nickname so‘ralmaydi.
4. O‘zingizni admin qilish: o‘z Telegram IDingizni `TELEGRAM_ADMIN_IDS` ga qo‘ying.

## Fayllar
- `api/index.mjs` — Vercel Function kirish nuqtasi (barcha `/api/*`).
- `vercel.json` — Vercel build va rewrite sozlamalari.
- `server/index.mjs` — HTTP server/handler, API, Telegram imzo tekshiruvi, statik `dist/` xizmati.
- `server/logic.mjs` — o‘yin mantiqi: tap, bonus, boost, vazifa, promo, referral, bozor, auksion, quiz, klan, Recovery Code.
- `server/db.mjs` — libSQL/Turso ulanishi, SQLite jadvallari va boshlang‘ich katalog.
- `server/test-e2e.mjs` — to‘liq avtomatik sinov (`npm test`).
- `src/` — React + Vite frontend. `src/lib/api.ts` — serverga API mijozi.
- `public/music.mp3`, `public/coin.jpg` — musiqa va bosiladigan rasm.

## Sinovlar
    npm run lint         # TypeScript tekshiruvi
    npm test             # 162 ta API/o‘yin tekshiruvi (vaqtinchalik SQLite faylda)
    npm run build        # production build
