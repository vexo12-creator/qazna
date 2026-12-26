# QAZNA — yakuniy tekshiruv hisoboti

Tekshiruv sanasi: 2026-12-26. Backend: Node.js + SQLite (Supabase olib tashlandi).

## Bajarilgan tekshiruvlar
- `npm ci` — muvaffaqiyatli.
- `npm run lint` (`tsc --noEmit`) — xatosiz (exit 0).
- `npm run build` (`vite build`) — xatosiz (exit 0).
- `npm test` (`server/test-e2e.mjs`) — **162 ta tekshiruv o‘tdi, 0 ta xato**. Qamrov:
  - avtomatik guest akkaunt, token, `/api/me`, logout;
  - nickname va username saqlanishi;
  - tap, energiya/token cheklovi, takroriy kalit (ikki marta yozilmaydi);
  - kunlik bonus, boost, vazifa, promo-kod, referral (100 tapdan keyin bonus);
  - bozor: ramka, real sovg‘a buyurtmasi, zaxira kamayishi;
  - auksion: taklif, minimal qadam, oldingi yetakchiga pul qaytishi;
  - Friend Quiz: yaratish, yechish, mukofot, muallif urinishlarni ko‘rishi;
  - klan: yaratish, qo‘shilish, chat, chiqish, bo‘sh klan o‘chishi;
  - Recovery Code: xesh saqlanishi, tiklash, eski qurilma sessiyasi yopilishi, eski kod bekor bo‘lishi;
  - Telegram ID: imzo tekshiruvi, noto‘g‘ri imzo rad etilishi, eski `auth_date` rad etilishi, admin ro‘li;
  - admin panel: vazifa/lot/promo qo‘shish, settings, loglar, buyurtma bekor qilinsa pul va zaxira qaytishi;
  - xavfsizlik: guest balansni to‘g‘ridan-to‘g‘ri o‘zgartira olmaydi, boshqa odamning buyurtma/tranzaksiya/xabarlarini ko‘rmaydi.
- Brauzer (Chromium) sinovi, real sayt `PORT=3000` da:
  - sahifa ochildi, mehmon hisobi avtomatik yaratildi, nickname oynasi chiqdi;
  - "Aziz" nickname saqlandi, tanga bosildi (serverda `totalTaps` 7), kunlik bonus olindi (balans 1 957);
  - "Recovery Code yaratish" kod berdi (`QZ-...`);
  - yangi qurilma simulyatsiyasi (localStorage tozalandi, yangi mehmon = 1 000 coin) → kod bilan tiklandi → balans 1 957, ism "Aziz" qaytdi;
  - Boost, Vazifalar (quiz, vazifalar, do‘stlar), Auksion (lotlar, xizmatlar, buyurtmalar), Profil (reyting, klanlar) bo‘limlari ochildi, barcha API so‘rovlari 200 qaytdi.
  - Konsolda bitta 401 xatosi ko‘rindi: baza tozalanganidan keyin eski token bilan birinchi so‘rov. Kod uni ushlab, yangi mehmon hisobini ochdi.

## Tekshirilmagan qismlar
- Haqiqiy Telegram bot bilan Mini App ichida sinov: `TELEGRAM_BOT_TOKEN` yo‘q. Imzo tekshiruvi test bot tokeni bilan avtomatik testda sinaldi.
- Admin panel brauzerda alohida bosilmadi; admin API amallari avtomatik testda sinaldi.
- Internetdagi hostingda deploy qilinmadi (faqat lokal server).

**Natija:** sayt Supabase siz to‘liq ishlaydi: mehmon hisobi, nickname, serverda saqlash, Telegram ID tekshiruvi va Recovery Code.

## Haqiqiy Telegram bot bilan qo'shimcha sinov
- Bot tokeni Freebuff Secrets orqali ulandi; `server` ishga tushganda "Telegram bot: ulangan" chiqdi.
- Telegram `getMe` javobi: bot @qaznaclick_bot, token haqiqiy.
- Bot tokeni bilan imzolangan `initData` bilan kirish: status 200, Telegram ID 5047614856 saqlandi, `isAdmin=true`.
- Boshqa (ro'yxatda yo'q) Telegram ID bilan kirish: 200, `isAdmin=false`.
- Soxta imzo bilan kirish: 401 rad etildi.
- Admin tokeni bilan vazifa yaratish va o'chirish: 200.
- Eslatma: Secrets'dagi kalit nomlari `telegrambottoken` va `telegramadminid` bo'lib saqlangan; server ikkala yozilishni ham taniydi.
- `npm test` bu o'zgarishlardan keyin ham o'tdi: 162 ta tekshiruv, 0 xato.
