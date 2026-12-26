# QAZNA — Mehmon hisobi, Telegram ID va Recovery Code

## Qanday ishlaydi
- **Avtomatik mehmon hisobi.** Sayt birinchi ochilganda server yangi hisob yaratadi va brauzerga maxfiy qurilma tokeni beradi. Token `localStorage` da saqlanadi. Login formasi yo‘q.
- **Nickname tanlash.** Yangi hisobda darhol "Nickname tanlang" oynasi chiqadi. Ism serverda saqlanadi, username ham shu nomdan olinadi.
- **Telegram ID.** Sayt Telegram Mini App ichida ochilsa, `initData` imzosi bot tokeni bilan tekshiriladi. Imzo to‘g‘ri bo‘lsa, foydalanuvchi Telegram ID bo‘yicha avtomatik kiradi. Oddiy brauzerda bu qadam o‘tkazib yuboriladi.
- **Serverda saqlash.** Balans, profil, vazifalar, quizlar, klanlar — hammasi SQLite bazasida (`data/qazna.db`).
- **Recovery Code.** Hisobni saqlash oynasidan `QZ-XXXXX-...` ko‘rinishidagi kod yaratiladi. Bazada kodning o‘zi emas, faqat SHA-256 xeshi saqlanadi. Boshqa telefonda kod kiritilsa, eski qurilma sessiyasi yopiladi va yangi token beriladi. Yangi kod eski kodni bekor qiladi.

## Sozlash
1. `TELEGRAM_BOT_TOKEN` ni qo‘ying (Telegram ID uchun). Bo‘lmasa ham sayt ishlaydi.
2. `TELEGRAM_ADMIN_IDS` ga o‘z Telegram IDingizni yozing — admin panel ochiladi.
3. `npm ci && npm run build && PORT=3000 npm start`.
4. `data/qazna.db` faylini zaxiralang yoki doimiy diskda saqlang.

## Muhim
- Recovery Code — boshqa qurilmaga ko‘chirishning yagona yo‘li. Uni yo‘qotsangiz, hisobni tiklab bo‘lmaydi.
- Token ham, Recovery Code ham maxfiy. Ularni boshqalarga bermang.
