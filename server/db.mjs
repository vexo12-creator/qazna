// QAZNA — SQLite baza (libSQL/Turso). Lokalda fayl, Vercel'da Turso buluti.
import { createClient } from '@libsql/client';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  telegramId TEXT UNIQUE,
  hasNickname INTEGER NOT NULL DEFAULT 0,
  recoveryHash TEXT UNIQUE,
  recoveryUpdatedAt INTEGER,
  createdAt INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  tokenHash TEXT PRIMARY KEY,
  userId TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  createdAt INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS profiles (
  uid TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  displayName TEXT NOT NULL,
  username TEXT NOT NULL,
  avatarInitial TEXT NOT NULL DEFAULT 'Q',
  avatarTone TEXT NOT NULL DEFAULT '#E7B94D',
  frameId TEXT NOT NULL DEFAULT 'default',
  coinSkinId TEXT NOT NULL DEFAULT 'classic_gold',
  nickEffect TEXT NOT NULL DEFAULT 'none',
  coins INTEGER NOT NULL DEFAULT 1000,
  lifetimeCoins INTEGER NOT NULL DEFAULT 1000,
  weeklyCoins INTEGER NOT NULL DEFAULT 0,
  dailyCoins INTEGER NOT NULL DEFAULT 0,
  dayKey TEXT NOT NULL DEFAULT '',
  weekKey TEXT NOT NULL DEFAULT '',
  dailyTaps INTEGER NOT NULL DEFAULT 0,
  energy REAL NOT NULL DEFAULT 1000,
  energyAt TEXT NOT NULL,
  tapTokens REAL NOT NULL DEFAULT 30,
  tokensAt TEXT NOT NULL,
  maxEnergy INTEGER NOT NULL DEFAULT 1000,
  energyRate INTEGER NOT NULL DEFAULT 1,
  tapPower INTEGER NOT NULL DEFAULT 1,
  multiplier INTEGER NOT NULL DEFAULT 1,
  multiplierUntil INTEGER NOT NULL DEFAULT 0,
  autoRechargeUntil INTEGER NOT NULL DEFAULT 0,
  level INTEGER NOT NULL DEFAULT 1,
  xp INTEGER NOT NULL DEFAULT 0,
  streak INTEGER NOT NULL DEFAULT 0,
  lastDailyClaim TEXT NOT NULL DEFAULT '',
  totalTaps INTEGER NOT NULL DEFAULT 0,
  referralCode TEXT NOT NULL UNIQUE,
  referredBy TEXT NOT NULL DEFAULT '',
  referralPaid INTEGER NOT NULL DEFAULT 0,
  referralCount INTEGER NOT NULL DEFAULT 0,
  clanId TEXT NOT NULL DEFAULT '',
  clanName TEXT NOT NULL DEFAULT '',
  quizzesCreated INTEGER NOT NULL DEFAULT 0,
  quizzesTaken INTEGER NOT NULL DEFAULT 0,
  bestQuizPercent INTEGER NOT NULL DEFAULT 0,
  achievementsCount INTEGER NOT NULL DEFAULT 0,
  bidCount INTEGER NOT NULL DEFAULT 0,
  boostLevels TEXT NOT NULL DEFAULT '{"multitap":0,"energyLimit":0,"energyRecovery":0,"autoRecharge":0,"tempMultiplier":0,"specialBoost":0}',
  inventory TEXT NOT NULL DEFAULT '["classic_gold","default"]',
  achievements TEXT NOT NULL DEFAULT '[]',
  createdAt TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS private_info (
  uid TEXT PRIMARY KEY REFERENCES profiles(uid) ON DELETE CASCADE,
  email TEXT NOT NULL DEFAULT '',
  telegramId TEXT NOT NULL DEFAULT '',
  notificationsEnabled INTEGER NOT NULL DEFAULT 1,
  soundEnabled INTEGER NOT NULL DEFAULT 1,
  hapticsEnabled INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS admins (
  uid TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS transactions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  userId TEXT NOT NULL REFERENCES profiles(uid) ON DELETE CASCADE,
  type TEXT NOT NULL,
  amount INTEGER NOT NULL,
  balanceAfter INTEGER NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  createdAt TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS tap_batches (
  userId TEXT NOT NULL REFERENCES profiles(uid) ON DELETE CASCADE,
  key TEXT NOT NULL,
  PRIMARY KEY (userId, key)
);

CREATE TABLE IF NOT EXISTS task_completions (
  userId TEXT NOT NULL REFERENCES profiles(uid) ON DELETE CASCADE,
  taskId TEXT NOT NULL,
  period TEXT NOT NULL,
  PRIMARY KEY (userId, taskId, period)
);

CREATE TABLE IF NOT EXISTS tasks (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  category TEXT NOT NULL,
  reward INTEGER NOT NULL,
  target INTEGER NOT NULL,
  metric TEXT NOT NULL,
  active INTEGER NOT NULL DEFAULT 1,
  sortOrder INTEGER NOT NULL DEFAULT 0,
  createdAt TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS auctions (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  category TEXT NOT NULL,
  imageUrl TEXT,
  startPrice INTEGER NOT NULL,
  currentBid INTEGER NOT NULL,
  minStep INTEGER NOT NULL,
  bidCount INTEGER NOT NULL DEFAULT 0,
  highestBidderUid TEXT,
  highestBidderName TEXT,
  endsAt INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'live',
  createdAt TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS services (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  category TEXT NOT NULL,
  price INTEGER NOT NULL,
  sellerName TEXT NOT NULL,
  sellerHandle TEXT,
  rating REAL NOT NULL DEFAULT 5,
  ratingCount INTEGER NOT NULL DEFAULT 0,
  deliveryDays INTEGER NOT NULL DEFAULT 1,
  active INTEGER NOT NULL DEFAULT 1,
  createdAt TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS market_items (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL,
  category TEXT NOT NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  price INTEGER NOT NULL,
  stock INTEGER NOT NULL,
  imageUrl TEXT,
  accent TEXT,
  active INTEGER NOT NULL DEFAULT 1,
  createdAt TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY,
  buyerUid TEXT NOT NULL REFERENCES profiles(uid) ON DELETE CASCADE,
  buyerName TEXT NOT NULL,
  itemType TEXT NOT NULL,
  itemId TEXT NOT NULL,
  itemTitle TEXT NOT NULL,
  price INTEGER NOT NULL,
  status TEXT NOT NULL,
  contactInfo TEXT,
  note TEXT,
  createdAt TEXT NOT NULL,
  updatedAt TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS quizzes (
  id TEXT PRIMARY KEY,
  creatorUid TEXT REFERENCES profiles(uid) ON DELETE CASCADE,
  creatorName TEXT NOT NULL,
  title TEXT NOT NULL,
  season TEXT NOT NULL,
  questionCount INTEGER NOT NULL,
  questions TEXT NOT NULL,
  attemptCount INTEGER NOT NULL DEFAULT 0,
  avgPercent INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1,
  createdAt TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS quiz_attempts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  quizId TEXT NOT NULL REFERENCES quizzes(id) ON DELETE CASCADE,
  takerUid TEXT NOT NULL REFERENCES profiles(uid) ON DELETE CASCADE,
  takerName TEXT NOT NULL,
  correctCount INTEGER NOT NULL,
  wrongCount INTEGER NOT NULL,
  totalQuestions INTEGER NOT NULL,
  percent INTEGER NOT NULL,
  verdict TEXT NOT NULL,
  season TEXT NOT NULL,
  createdAt TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS clans (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  tag TEXT NOT NULL UNIQUE,
  description TEXT NOT NULL,
  accent TEXT DEFAULT '#E7B94D',
  ownerUid TEXT NOT NULL,
  ownerName TEXT NOT NULL,
  memberCount INTEGER NOT NULL DEFAULT 1,
  totalCoins INTEGER NOT NULL DEFAULT 0,
  weeklyCoins INTEGER NOT NULL DEFAULT 0,
  createdAt TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS clan_members (
  clanId TEXT NOT NULL REFERENCES clans(id) ON DELETE CASCADE,
  uid TEXT NOT NULL UNIQUE REFERENCES profiles(uid) ON DELETE CASCADE,
  displayName TEXT NOT NULL,
  role TEXT NOT NULL,
  contribution INTEGER NOT NULL DEFAULT 0,
  joinedAt TEXT NOT NULL,
  PRIMARY KEY (clanId, uid)
);

CREATE TABLE IF NOT EXISTS clan_messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  clanId TEXT NOT NULL REFERENCES clans(id) ON DELETE CASCADE,
  authorUid TEXT NOT NULL,
  authorName TEXT NOT NULL,
  text TEXT NOT NULL,
  createdAt TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS referrals (
  referredUid TEXT PRIMARY KEY REFERENCES profiles(uid) ON DELETE CASCADE,
  referrerUid TEXT NOT NULL REFERENCES profiles(uid) ON DELETE CASCADE,
  referredName TEXT NOT NULL,
  bonusCoins INTEGER NOT NULL,
  createdAt TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS promo_codes (
  code TEXT PRIMARY KEY,
  reward INTEGER NOT NULL,
  maxUses INTEGER NOT NULL,
  usedCount INTEGER NOT NULL DEFAULT 0,
  expiresAt INTEGER NOT NULL,
  active INTEGER NOT NULL DEFAULT 1,
  description TEXT,
  createdAt TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS promo_redemptions (
  userId TEXT NOT NULL REFERENCES profiles(uid) ON DELETE CASCADE,
  code TEXT NOT NULL,
  PRIMARY KEY (userId, code)
);

CREATE TABLE IF NOT EXISTS settings (
  id TEXT PRIMARY KEY,
  defaultQuizSeason TEXT NOT NULL DEFAULT 'winter',
  referralBonus INTEGER NOT NULL DEFAULT 1500,
  dailyBonusBase INTEGER NOT NULL DEFAULT 500,
  announcement TEXT DEFAULT '',
  channelGate INTEGER NOT NULL DEFAULT 0,
  channelUsername TEXT NOT NULL DEFAULT '',
  channelUrl TEXT NOT NULL DEFAULT '',
  backgroundType TEXT NOT NULL DEFAULT 'default',
  backgroundColor TEXT NOT NULL DEFAULT '#090909',
  backgroundImage TEXT NOT NULL DEFAULT '',
  seeded INTEGER NOT NULL DEFAULT 1,
  updatedAt TEXT
);

CREATE TABLE IF NOT EXISTS admin_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  adminUid TEXT NOT NULL,
  adminEmail TEXT NOT NULL DEFAULT '',
  action TEXT NOT NULL,
  target TEXT NOT NULL,
  detail TEXT NOT NULL DEFAULT '',
  createdAt TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS game_rooms (
  id TEXT PRIMARY KEY,
  game TEXT NOT NULL,
  mode TEXT NOT NULL DEFAULT 'key',
  status TEXT NOT NULL DEFAULT 'waiting',
  hostId TEXT NOT NULL,
  hostName TEXT NOT NULL DEFAULT 'O‘yinchi',
  guestId TEXT,
  guestName TEXT,
  state TEXT NOT NULL DEFAULT '{}',
  turn INTEGER NOT NULL DEFAULT 0,
  version INTEGER NOT NULL DEFAULT 0,
  lastBy TEXT NOT NULL DEFAULT '',
  createdAt INTEGER NOT NULL,
  updatedAt INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_game_rooms_lookup ON game_rooms(game, mode, status, updatedAt);

CREATE TABLE IF NOT EXISTS mafia_rooms (
  id TEXT PRIMARY KEY,
  mode TEXT NOT NULL DEFAULT 'key',
  status TEXT NOT NULL DEFAULT 'waiting',
  hostId TEXT NOT NULL,
  state TEXT NOT NULL DEFAULT '{}',
  version INTEGER NOT NULL DEFAULT 0,
  seen INTEGER NOT NULL DEFAULT 0,
  createdAt INTEGER NOT NULL,
  updatedAt INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_mafia_rooms_lookup ON mafia_rooms(mode, status, updatedAt);

CREATE TABLE IF NOT EXISTS mafia_members (
  roomId TEXT NOT NULL,
  uid TEXT NOT NULL,
  name TEXT NOT NULL DEFAULT 'O‘yinchi',
  joinedAt INTEGER NOT NULL,
  PRIMARY KEY (roomId, uid)
);

CREATE TABLE IF NOT EXISTS mafia_actions (
  seq INTEGER PRIMARY KEY AUTOINCREMENT,
  roomId TEXT NOT NULL,
  uid TEXT NOT NULL,
  kind TEXT NOT NULL,
  data TEXT NOT NULL DEFAULT '{}',
  createdAt INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_mafia_actions_room ON mafia_actions(roomId, seq);
`;

const WINTER_QUESTIONS = JSON.stringify([
  { text: 'Mening sevimli rangim qaysi?', options: ['Qora', 'Oltin', 'Ko‘k', 'Yashil'], correctIndex: 0 },
  { text: 'Mening sevimli taomim nima?', options: ['Osh', 'Shashlik', 'Somsa', 'Pizza'], correctIndex: 0 },
  { text: 'Men qaysi musiqani ko‘proq yoqtiraman?', options: ['Pop', 'Lo-Fi / Chill', 'Hip-Hop / Rap', 'Klassik'], correctIndex: 1 },
  { text: 'Mening eng katta orzum nima?', options: ['Shaxsiy biznes', 'Dunyo bo‘ylab sayohat', 'Yangi texnologiya yaratish', 'Oilaviy baxt'], correctIndex: 0 },
  { text: 'Men qaysi davlatga borishni istayman?', options: ['Yaponiya', 'Turkiya', 'Shveysariya', 'BAA (Dubay)'], correctIndex: 0 },
  { text: 'Mening sevimli mashg‘ulotim nima?', options: ['Sport / Gym', 'Kitob o‘qish', 'O‘yinlar / Gaming', 'Foto va video'], correctIndex: 2 },
  { text: 'Men qanday sovg‘ani yoqtiraman?', options: ['Gadjet', 'Soat / Aksessuar', 'Sayohat chiptasi', 'Kutilmagan syurpriz'], correctIndex: 0 },
  { text: 'Men ko‘proq qaysi faslni yaxshi ko‘raman?', options: ['Bahor', 'Yoz', 'Kuz', 'Qish'], correctIndex: 3 },
  { text: 'Men o‘zimni qaysi vaqtda faolroq his qilaman?', options: ['Erta tongda', 'Kunduzi', 'Kechqurun', 'Tunda'], correctIndex: 2 },
  { text: 'Bo‘sh vaqtimda nimani afzal ko‘raman?', options: ['Do‘stlar bilan uchrashuv', 'Film / serial ko‘rish', 'Yangi narsa o‘rganish', 'Uyda dam olish'], correctIndex: 0 },
]);

const SUMMER_QUESTIONS = JSON.stringify([
  { text: 'Mening sevimli mashg‘ulotim nima?', options: ['Sport / Gym', 'Kitob o‘qish', 'O‘yinlar / Gaming', 'Foto va video'], correctIndex: 2 },
  { text: 'Men qanday sovg‘ani yoqtiraman?', options: ['Gadjet', 'Soat / Aksessuar', 'Sayohat chiptasi', 'Kutilmagan syurpriz'], correctIndex: 0 },
  { text: 'Men ko‘proq qaysi faslni yaxshi ko‘raman?', options: ['Bahor', 'Yoz', 'Kuz', 'Qish'], correctIndex: 3 },
  { text: 'Men o‘zimni qaysi vaqtda faolroq his qilaman?', options: ['Erta tongda', 'Kunduzi', 'Kechqurun', 'Tunda'], correctIndex: 2 },
  { text: 'Bo‘sh vaqtimda nimani afzal ko‘raman?', options: ['Do‘stlar bilan uchrashuv', 'Film / serial ko‘rish', 'Yangi narsa o‘rganish', 'Uyda dam olish'], correctIndex: 0 },
  { text: 'Sevimli ichimligim qaysi?', options: ['Qora choy', 'Qahva', 'Limonad', 'Tabiiy sharbat'], correctIndex: 1 },
  { text: 'Qaysi film janri menga ko‘proq yoqadi?', options: ['Fantastika', 'Triller / Detektiv', 'Komediya', 'Drama'], correctIndex: 0 },
  { text: 'Mening telefonda eng ko‘p ishlatadigan ilovam?', options: ['Telegram', 'Instagram', 'YouTube', 'TikTok'], correctIndex: 0 },
  { text: 'Dam olish uchun qayerga borardim?', options: ['Tog‘larga', 'Dengiz bo‘yiga', 'Katta megapolisga', 'Qishloq / Tabiatga'], correctIndex: 1 },
  { text: 'Mening eng kuchli xarakterim qaysi?', options: ['Sadoqat', 'Hazilkashlik', 'Qat’iyatlilik', 'Ochiqko‘ngillik'], correctIndex: 2 },
]);

/** Bitta ulanish (oddiy so'rov yoki tranzaksiya) uchun qulay o'ram. */
export class Conn {
  constructor(execute) {
    this.execute = execute;
  }

  async get(sql, ...args) {
    const res = await this.execute(sql, args);
    return res.rows[0] || null;
  }

  async all(sql, ...args) {
    const res = await this.execute(sql, args);
    return res.rows.map((r) => ({ ...r }));
  }

  async run(sql, ...args) {
    const res = await this.execute(sql, args);
    return { changes: Number(res.rowsAffected || 0), lastInsertRowid: Number(res.lastInsertRowid || 0) };
  }
}

function normalizeArgs(args) {
  return args.map((v) => {
    if (v === undefined) return null;
    if (typeof v === 'boolean') return v ? 1 : 0;
    return v;
  });
}

async function seed(conn) {
  const nowIso = new Date().toISOString();
  const ms = Date.now();
  const ins = (sql, params) => conn.run(sql, ...params);

  // Katalog (vazifalar, lotlar, xizmatlar, sovg‘alar, quizlar, promo) faqat YANGI bazada bir marta yoziladi.
  // Mavjud bazada esa seed qayta ishlamaydi — admin o‘chirgan yozuvlar qaytib paydo bo‘lmaydi.
  if (await conn.get('select 1 as x from settings where id = ?', 'platform')) return;

  const tasks = [
    ['daily_taps_50', '50 marta bosish', 'Bugun QAZNA coinni 50 marta bosing.', 'daily', 400, 50, 'taps', 1],
    ['daily_bonus_streak', '3 kunlik seriya', 'Ketma-ket 3 kun kirib kunlik bonusni oling.', 'daily', 900, 3, 'streak', 2],
    ['weekly_coins_5k', '5 000 coin yig‘ing', 'Haftalik faollik bilan umumiy 5 000 coin to‘plang.', 'weekly', 1500, 5000, 'coins', 3],
    ['social_tg_channel', 'Telegram kanalga a’zo bo‘lish', 'QAZNA rasmiy hamjamiyatiga qo‘shiling.', 'social', 600, 1, 'social_visit', 4],
    ['quiz_create_first', 'O‘z Friend Quiz testingiz', 'Qishki Archa yoki Yozgi Orol mavzusida test yarating.', 'special', 1200, 1, 'quizzes_created', 5],
    ['quiz_take_one', 'Do‘st testini yeching', 'Mavjud Friend Quiz testlaridan birini yakunlang.', 'event', 700, 1, 'quizzes_taken', 6],
    ['referral_first', '1 do‘stni taklif qiling', 'Referral havolangiz orqali ilk do‘stni chaqiring.', 'referral', 1500, 1, 'referrals', 7],
    ['clan_join', 'Klanga qo‘shilish', 'Jamoa tuzing yoki faol klanga a’zo bo‘ling.', 'achievement', 800, 1, 'clan', 8],
  ];
  for (let idx = 0; idx < tasks.length; idx += 1) {
    const t = tasks[idx];
    await ins('insert or ignore into tasks(id,title,description,category,reward,target,metric,active,sortOrder,createdAt) values (?,?,?,?,?,?,?,?,?,?)', [...t, idx + 1, nowIso]);
  }

  const auctions = [
    ['lot_watch_titanium', 'Obsidian Titanium Soat', 'Mat qora titan korpusli va oltin bezelga ega minimalist xronograf soat.', 'men', '/img/watch.jpg', 12000, 500, 36],
    ['lot_headphones_flagship', 'QAZNA Studio Quloqchin', 'Faol shovqinni bostiruvchi, champagne gold detallari bilan simsiz quloqchin.', 'gadgets', '/img/headphones.jpg', 18000, 1000, 48],
    ['lot_perfume_oud', 'Noir Gold Parfyum 100ml', 'Tutunli shisha flakon va oltin qopqoqli cheklangan unisex kolleksiya.', 'women', '/img/perfume.jpg', 9500, 500, 24],
    ['lot_camera_range', 'Rangefinder Kompakt Kamera', 'Metall korpus va oltin boshqaruv disklari bilan professional sayohat kamerasi.', 'special', '/img/camera.jpg', 35000, 2000, 72],
    ['lot_giftbox_vault', 'QAZNA Collector Box', 'Oltin muhrli maxsus quti: eksklyuziv aksessuarlar va raqamli bonus to‘plami.', 'accessories', '/img/giftbox.jpg', 6000, 300, 18],
  ];
  for (const a of auctions) {
    await ins(
      'insert or ignore into auctions(id,title,description,category,imageUrl,startPrice,currentBid,minStep,bidCount,endsAt,status,createdAt) values (?,?,?,?,?,?,?,?,0,?,?,?)',
      [a[0], a[1], a[2], a[3], a[4], a[5], a[5], a[6], ms + a[7] * 3600000, 'live', nowIso],
    );
  }

  const services = [
    ['srv_ig_promo', 'Instagram Story & Reels Reklama', 'Faol yoshlar auditoriyasiga ega sahifada 24 soatlik reklama joylashtirish.', 'instagram', 8500, 'Sardor Media', '@sardor_media', 4.9, 18, 1],
    ['srv_tg_post', 'Telegram Kanal Pinned Post', '50K+ obunachili IT va biznes kanalda 12 soatlik pin reklama.', 'telegram', 7000, 'Nur Studio', '@nur_ads', 4.8, 24, 1],
    ['srv_design_pack', 'Brend Avatar va Banner Dizayn', 'Minimalist Dark Premium uslubida Telegram va Instagram uchun vizual paket.', 'design', 6500, 'Akmal Visual', '@akmal_design', 5.0, 11, 2],
    ['srv_video_edit', 'Reels / TikTok Video Montaj', 'Dinamik subtitr, rang tuzatish va ovoz dizayni bilan 60 soniyalik video.', 'video', 9000, 'Temur Cut', '@temur_edit', 4.9, 14, 2],
  ];
  for (const s of services) {
    await ins(
      'insert or ignore into services(id,title,description,category,price,sellerName,sellerHandle,rating,ratingCount,deliveryDays,active,createdAt) values (?,?,?,?,?,?,?,?,?,?,1,?)',
      [...s, nowIso],
    );
  }

  const items = [
    ['skin_obsidian_gold', 'virtual', 'Coin Skins', 'Obsidian Imperial Coin', 'Asosiy clicker coin uchun chuqur kontrastli qora-oltin qoplama.', 3500, 999, '/coin.jpg', '#E7B94D'],
    ['skin_platinum', 'virtual', 'Coin Skins', 'Platina Kumush Coin', 'Sovuq metall jiloli minimalistik platina coin skini.', 5000, 999, '/coin.jpg', '#D4D4D8'],
    ['frame_gold_halo', 'virtual', 'Profile Frames', 'Oltin Gardish Ramka', 'Profil va reytingda ajralib turadigan oltin kontur ramka.', 2200, 999, null, '#E7B94D'],
    ['frame_obsidian_crest', 'virtual', 'Profile Frames', 'Obsidian Muhr Ramka', 'Oq-kulrang metallik premium profil ramkasi.', 3200, 999, null, '#F5F5F5'],
    ['reward_giftbox', 'reward', 'Real Sovg‘a', 'QAZNA Collector Box', 'Cheklangan tirajdagi haqiqiy sovg‘a qutisi (admin tasdig‘i bilan).', 85000, 5, '/img/giftbox.jpg', '#E7B94D'],
    ['reward_perfume', 'reward', 'Real Sovg‘a', 'Noir Gold Parfyum', 'Hamkor brendning original 100ml parfyum flakoni.', 120000, 3, '/img/perfume.jpg', '#E7B94D'],
  ];
  for (const i of items) {
    await ins(
      'insert or ignore into market_items(id,kind,category,title,description,price,stock,imageUrl,accent,active,createdAt) values (?,?,?,?,?,?,?,?,?,1,?)',
      [...i, nowIso],
    );
  }

  await ins(
    'insert or ignore into quizzes(id,creatorName,title,season,questionCount,questions,active,createdAt) values (?,?,?,?,?,?,1,?)',
    ['featured_winter_quiz', 'QAZNA Team', 'Meni qishki archada sina!', 'winter', 10, WINTER_QUESTIONS, nowIso],
  );
  await ins(
    'insert or ignore into quizzes(id,creatorName,title,season,questionCount,questions,active,createdAt) values (?,?,?,?,?,?,1,?)',
    ['featured_summer_quiz', 'QAZNA Team', 'Yozgi orol do‘stlik testi', 'summer', 10, SUMMER_QUESTIONS, nowIso],
  );

  await ins(
    'insert or ignore into promo_codes(code,reward,maxUses,usedCount,expiresAt,active,description,createdAt) values (?,?,?,0,?,1,?,?)',
    ['QAZNA2026', 2500, 500, ms + 180 * 86400000, 'Boshlang‘ich bonus', nowIso],
  );

  // Sozlama yozuvi oxirida qo‘shiladi: u bor bo‘lsa, seed boshqa ishlamaydi.
  await ins('insert into settings(id, announcement, updatedAt) values (?,?,?)', [
    'platform',
    'QAZNA mavsumiy Friend Quiz ochildi — Qishki Archa va Yozgi Orol bilan do‘stlaringizni sinang.',
    nowIso,
  ]);
}

export function toDbUrl(target) {
  if (!target) return 'file:data/qazna.db';
  if (target === ':memory:') return ':memory:';
  if (/^(file:|libsql:|https?:|wss?:)/i.test(target)) return target;
  return 'file:' + target;
}

/**
 * Bazani ochadi: sxema yaratadi, boshlang'ich katalogni yozadi.
 * target: fayl yo'li (data/qazna.db), file:..., yoki Turso URL (libsql://..., https://...).
 */
export async function openDb(target, { authToken } = {}) {
  const url = toDbUrl(target);
  if (url.startsWith('file:')) {
    const file = url.slice('file:'.length);
    if (file && file !== ':memory:') mkdirSync(dirname(file), { recursive: true });
  }
  const client = createClient(authToken ? { url, authToken } : { url });
  const exec = (sql, args) => client.execute({ sql, args: normalizeArgs(args || []) });
  const conn = new Conn(exec);

  if (url.startsWith('file:')) {
    try { await conn.run('PRAGMA journal_mode = WAL'); } catch { /* muhim emas */ }
  }
  for (const stmt of SCHEMA.split(';')) {
    const sql = stmt.trim();
    if (sql) await conn.run(sql);
  }
  // Eski bazaga yangi sozlama ustunlarini qo'shamiz
  const settingCols = [
    ['channelGate', 'INTEGER NOT NULL DEFAULT 0'],
    ['channelUsername', "TEXT NOT NULL DEFAULT ''"],
    ['channelUrl', "TEXT NOT NULL DEFAULT ''"],
    ['backgroundType', "TEXT NOT NULL DEFAULT 'default'"],
    ['backgroundColor', "TEXT NOT NULL DEFAULT '#090909'"],
    ['backgroundImage', "TEXT NOT NULL DEFAULT ''"],
  ];
  const haveSettingCols = (await conn.all('PRAGMA table_info(settings)')).map((c) => c.name);
  for (const [name, def] of settingCols) {
    if (!haveSettingCols.includes(name)) await conn.run(`ALTER TABLE settings ADD COLUMN "${name}" ${def}`);
  }
  await seed(conn);

  return {
    url,
    client,
    conn,
    get: (...a) => conn.get(...a),
    all: (...a) => conn.all(...a),
    run: (...a) => conn.run(...a),
    /** Yozish tranzaksiyasi: fn(conn) ichida barcha so'rovlar atomar bajariladi. */
    async transaction(fn) {
      const tx = await client.transaction('write');
      const tconn = new Conn((sql, args) => tx.execute({ sql, args: normalizeArgs(args || []) }));
      try {
        const out = await fn(tconn);
        await tx.commit();
        return out;
      } catch (e) {
        try { await tx.rollback(); } catch { /* ignore */ }
        throw e;
      }
    },
    close: () => client.close(),
  };
}

function envVal(name) {
  if (process.env[name]) return process.env[name];
  const want = name.replace(/[^a-z0-9]/gi, '').toLowerCase();
  const norm = (k) => k.replace(/[^a-z0-9]/gi, '').toLowerCase();
  for (const [k, v] of Object.entries(process.env)) {
    if (v && norm(k) === want) return v;
  }
  // Vercel Turso integratsiyasi nom oldiga baza nomini qo'shishi mumkin:
  // masalan QAZNA_TURSO_DATABASE_URL, QAZNA_TURSO_AUTH_TOKEN.
  for (const [k, v] of Object.entries(process.env)) {
    if (v && norm(k).endsWith(want)) return v;
  }
  return '';
}

/** Vercel uchun: TURSO_DATABASE_URL bo'lsa Turso, bo'lmasa lokal fayl. */
export async function openDbFromEnv(fallbackPath) {
  const tursoUrl = envVal('TURSO_DATABASE_URL') || envVal('LIBSQL_DATABASE_URL');
  const token = envVal('TURSO_AUTH_TOKEN') || envVal('LIBSQL_AUTH_TOKEN');
  if (tursoUrl) return openDb(tursoUrl, { authToken: token });
  const local = fallbackPath || envVal('DATABASE_PATH') || (process.env.VERCEL ? '/tmp/qazna.db' : 'data/qazna.db');
  return openDb(local);
}
