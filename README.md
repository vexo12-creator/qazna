# QAZNA

QAZNA — 3D clicker, boostlar, vazifalar, mavsumiy Friend Quiz, auksion, xizmatlar bozori, klanlar va reyting platformasi.

Bu versiya **Supabase ishlatmaydi**. Hamma narsa o‘z serverimizda ishlaydi: Node.js HTTP server + SQLite baza. Login yo‘q: sayt avtomatik mehmon hisobini ochadi, foydalanuvchi nickname tanlaydi, balans va profil serverda saqlanadi. Telegram ichida ochilsa, Telegram ID orqali avtomatik kiradi. Boshqa telefonda hisobni ochish uchun Recovery Code kerak.

## Talablar
- Node.js 22.5+ (ichki `node:sqlite` moduli uchun). Tavsiya: Node 24.
- Boshqa npm paketlar serverga kerak emas.

## Ishga tushirish (lokal)
    npm ci
    npm run build
    npm start            # http://localhost:3000 (sayt + API bitta portda)

Yoki o‘zgartirish bilan ishlash:
    npm run server       # API: http://localhost:8787
    npm run dev          # sayt: http://localhost:3000 (/api -> 8787 proxy)

## Muhit o‘zgaruvchilari
`.env.example` fayliga qarang. Qiymatlarni hosting panelida yozing, `export` qiling yoki loyiha ildizida `.env` fayl yarating (server ishga tushganda uni o‘zi o‘qiydi; `.env` gitga tushmaydi):
- `PORT` — server porti (default `8787`, lokal sinovda `3000`).
- `DATABASE_PATH` — SQLite fayli (default `data/qazna.db`). Birinchi ishga tushishda jadvallar va katalog o‘zi yaratiladi.
- `TELEGRAM_BOT_TOKEN` — Telegram bot tokeni (BotFather). Bo‘lmasa, Telegram ID orqali kirish o‘chib turadi, sayt oddiy brauzerda mehmon sifatida ishlayveradi.
- `TELEGRAM_ADMIN_IDS` — admin qilinadigan Telegram IDlar, vergul bilan: `12345,67890`.

## Telegram Mini App
1. BotFather orqali bot yarating va tokenini `TELEGRAM_BOT_TOKEN` ga yozing.
2. Botda Mini App havolasini saytingizga qaratib sozlang.
3. Telegram ichida sayt ochilganda `initData` serverda HMAC-SHA256 bilan tekshiriladi. Imzo to‘g‘ri bo‘lsa, foydalanuvchi Telegram ID bo‘yicha topiladi yoki yangi profil ochiladi. Ism Telegramdan olinadi, nickname so‘ralmaydi.
4. O‘zingizni admin qilish: o‘z Telegram IDingizni `TELEGRAM_ADMIN_IDS` ga qo‘ying.

## Fayllar
- `server/index.mjs` — HTTP server, API, Telegram imzo tekshiruvi, statik `dist/` xizmati.
- `server/logic.mjs` — o‘yin mantiqi: tap, bonus, boost, vazifa, promo, referral, bozor, auksion, quiz, klan, Recovery Code.
- `server/db.mjs` — SQLite jadvallari va boshlang‘ich katalog.
- `server/test-e2e.mjs` — to‘liq avtomatik sinov (`npm test`).
- `src/` — React + Vite frontend. `src/lib/api.ts` — serverga API mijozi.
- `public/music.mp3`, `public/coin.jpg` — musiqa va bosiladigan rasm.

## Sinovlar
    npm run lint         # TypeScript tekshiruvi
    npm test             # 162 ta API/o‘yin tekshiruvi
    npm run build        # production build

## Internetga chiqarish
Sayt va API bitta Node serverda. Server Node 24 ishlaydigan joyga (VPS, Railway, Render, Fly.io va h.k.) qo‘yiladi:
1. `npm ci && npm run build`
2. `PORT=3000 TELEGRAM_BOT_TOKEN=... TELEGRAM_ADMIN_IDS=... npm start`
3. `data/qazna.db` faylini saqlab turish uchun doimiy disk (volume) ulang. Fayl = hamma balans va profillar.
4. HTTPS uchun server oldiga reverse proxy (Caddy, Nginx) qo‘ying.
