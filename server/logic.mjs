// QAZNA — server biznes mantiqi (libSQL/Turso). Barcha baza so'rovlari async.
import { randomUUID, randomBytes, createHash } from 'node:crypto';

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Muhit o'zgaruvchisini topadi: aniq nom yoki normallashtirilgan nom (masalan telegrambottoken) */
export function envGet(name) {
  if (process.env[name]) return process.env[name];
  const want = name.replace(/[^a-z0-9]/gi, '').toLowerCase();
  for (const [k, v] of Object.entries(process.env)) {
    if (v && k.replace(/[^a-z0-9]/gi, '').toLowerCase() === want) return v;
  }
  return '';
}

export const now = () => Date.now();
export const iso = (ms = Date.now()) => new Date(ms).toISOString();

function tzParts(ms = Date.now()) {
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Tashkent', year: 'numeric', month: '2-digit', day: '2-digit',
  });
  const parts = Object.fromEntries(fmt.formatToParts(new Date(ms)).map((p) => [p.type, p.value]));
  return { y: Number(parts.year), m: Number(parts.month), d: Number(parts.day) };
}

export function today(ms = Date.now()) {
  const { y, m, d } = tzParts(ms);
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

export function yesterday(ms = Date.now()) {
  const t = today(ms - 24 * 3600 * 1000);
  return DAY_RE.test(t) ? t : today(ms - 36 * 3600 * 1000);
}

export function weekKey(ms = Date.now()) {
  const { y, m, d } = tzParts(ms);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const shift = (dt.getUTCDay() + 6) % 7;
  dt.setUTCDate(dt.getUTCDate() - shift);
  return dt.toISOString().slice(0, 10);
}

function levelFor(xp) {
  let l = 1;
  let req = 250;
  let rem = Math.max(0, xp);
  while (rem >= req && l < 50) {
    rem -= req;
    l += 1;
    req = Math.round(req * 1.42);
  }
  return l;
}

const ACHIEVEMENTS = [
  ['first_click', 'Birinchi bosish', 150, (p) => p.totalTaps >= 1],
  ['coins_1k', '1K Coin', 300, (p) => p.lifetimeCoins >= 1000],
  ['coins_10k', '10K Coin', 1200, (p) => p.lifetimeCoins >= 10000],
  ['first_ref', 'Birinchi do‘st', 800, (p) => p.referralCount >= 1],
  ['quiz_master', 'Quiz Master', 700, (p) => p.quizzesCreated >= 1 || p.bestQuizPercent >= 80],
  ['auction_bidder', 'Auksion ishtirokchisi', 500, (p) => p.bidCount >= 1],
  ['social_explorer', 'Ijtimoiy tadqiqotchi', 650, (p) => p.quizzesTaken >= 3],
  ['clan_member', 'Klan a’zosi', 500, (p) => p.clanId !== ''],
  ['streak_7', '7 kunlik seriya', 2000, (p) => p.streak >= 7],
  ['streak_30', '30 kunlik seriya', 10000, (p) => p.streak >= 30],
];

function fail(msg, status = 400) {
  const e = new Error(msg);
  e.status = status;
  return e;
}

// ---------- Gaming: o‘yin mukofoti va buyumlari ----------
// Ball → coin: ball / div, bitta o‘yin uchun perRun, kunlik daily limit.
export const GAME_RULES = {
  chess: { div: 1, perRun: 1200, daily: 5000, title: 'Shaxmat 3D' },
  billiards: { div: 1, perRun: 1200, daily: 5000, title: 'Billiard 3D' },
  target: { div: 1, perRun: 1200, daily: 5000, title: 'Nishon 3D' },
  penalty: { div: 1, perRun: 1200, daily: 5000, title: 'Penalti 3D' },
  cards: { div: 1, perRun: 1200, daily: 5000, title: 'Karta 21' },
  checkers: { div: 1, perRun: 1200, daily: 5000, title: 'Shashka 3D' },
  bomba: { div: 1, perRun: 1200, daily: 5000, title: 'Bomba · Xazina' },
  quoridor: { div: 1, perRun: 1200, daily: 5000, title: 'Quoridor 3D' },
  xo: { div: 1, perRun: 1200, daily: 5000, title: 'X-O 3D' },
  uno: { div: 1, perRun: 1200, daily: 5000, title: 'UNO' },
  mafia: { div: 1, perRun: 1200, daily: 5000, title: 'Mafia 3D' },
};
export const GAME_ITEMS = {
  chess: { double: 6000, easy: 4000 },
  billiards: { double: 6000, easy: 4000 },
  target: { double: 6000, easy: 4000 },
  penalty: { double: 6000, easy: 4000 },
  cards: { double: 6000, easy: 4000 },
  checkers: { double: 6000, easy: 4000 },
  bomba: { double: 6000, easy: 4000 },
  quoridor: { double: 6000, easy: 4000 },
  xo: { double: 6000, easy: 4000 },
  uno: { double: 6000, easy: 4000 },
  mafia: { double: 6000, easy: 4000 },
};

const ROOM_CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
function roomCode(len = 5) {
  const bytes = randomBytes(len);
  let out = '';
  for (let i = 0; i < len; i += 1) out += ROOM_CODE_CHARS[bytes[i] % ROOM_CODE_CHARS.length];
  return out;
}
function parseRoomState(raw) {
  try {
    const v = JSON.parse(raw || '{}');
    return v && typeof v === 'object' ? v : {};
  } catch {
    return {};
  }
}

export function profileOut(row, user) {
  if (!row) return null;
  const out = { ...row };
  out.boostLevels = JSON.parse(row.boostLevels || '{}');
  out.inventory = JSON.parse(row.inventory || '[]');
  out.achievements = JSON.parse(row.achievements || '[]');
  if (user) {
    out.hasNickname = Boolean(user.hasNickname);
    out.telegramId = user.telegramId || '';
  }
  return out;
}

function privateOut(row) {
  if (!row) return null;
  return {
    ...row,
    notificationsEnabled: Boolean(row.notificationsEnabled),
    soundEnabled: Boolean(row.soundEnabled),
    hapticsEnabled: Boolean(row.hapticsEnabled),
  };
}

export class Store {
  constructor(db) {
    this.db = db;
  }

  // ---------- auth ----------
  async createUser({ telegramId = null, name = null, username = null, hasNickname = false } = {}) {
    const id = randomUUID();
    const t = now();
    await this.db.run('insert into users(id, telegramId, hasNickname, createdAt) values (?,?,?,?)',
      id, telegramId, hasNickname ? 1 : 0, t);
    const pname = (name || '').trim().slice(0, 48) || 'Mehmon';
    const uname = sanitizeUsername(username) || 'player';
    await this.db.run(
      `insert into profiles(uid, displayName, username, avatarInitial, referralCode, dayKey, weekKey, energyAt, tokensAt, createdAt)
       values (?,?,?,?,?,?,?,?,?,?)`,
      id, pname, uname, (pname[0] || 'Q').toUpperCase(), 'QZ' + randomBytes(4).toString('hex').toUpperCase(), today(), weekKey(), iso(), iso(), iso());
    await this.db.run('insert into private_info(uid, telegramId) values (?,?)', id, telegramId || '');
    return id;
  }

  async createSession(userId) {
    const token = randomBytes(32).toString('hex');
    await this.db.run('insert into sessions(tokenHash, userId, createdAt) values (?,?,?)', hash(token), userId, now());
    return token;
  }

  async userByToken(token) {
    if (!token) return null;
    const s = await this.db.get('select * from sessions where tokenHash = ?', hash(token));
    if (!s) return null;
    return (await this.db.get('select * from users where id = ?', s.userId)) || null;
  }

  async revokeToken(token) {
    if (token) await this.db.run('delete from sessions where tokenHash = ?', hash(token));
  }

  async revokeAllSessions(userId) {
    await this.db.run('delete from sessions where userId = ?', userId);
  }

  async userByTelegramId(telegramId) {
    return (await this.db.get('select * from users where telegramId = ?', String(telegramId))) || null;
  }

  async ensureAdminFromEnv(user) {
    const ids = (envGet('TELEGRAM_ADMIN_IDS') || envGet('TELEGRAM_ADMIN_ID')).split(',').map((s) => s.trim()).filter(Boolean);
    if (user.telegramId && ids.includes(String(user.telegramId))) {
      await this.db.run('insert or ignore into admins(uid) values (?)', user.id);
    }
  }

  async sessionPayload(user, token) {
    const profile = await this.getProfileRow(user.id);
    return {
      token,
      profile: profileOut(profile, user),
      privateInfo: privateOut(await this.db.get('select * from private_info where uid = ?', user.id)),
      isAdmin: await this.isAdmin(user.id),
    };
  }

  async setRecoveryCode(userId) {
    const code = makeRecoveryCode();
    await this.db.run('update users set recoveryHash = ?, recoveryUpdatedAt = ? where id = ?', hash(normCode(code)), now(), userId);
    return code;
  }

  async userByRecoveryCode(code) {
    return (await this.db.get('select * from users where recoveryHash = ?', hash(normCode(code)))) || null;
  }

  async isAdmin(uid) {
    return Boolean(uid && (await this.db.get('select 1 as x from admins where uid = ?', uid)));
  }

  // ---------- profile helpers ----------
  async getProfileRow(uid) {
    return (await this.db.get('select * from profiles where uid = ?', uid)) || null;
  }

  async lock(uid) {
    const p = await this.getProfileRow(uid);
    if (!p) throw fail('Profil topilmadi. Qayta kiring.', 401);
    parseProfileRow(p);
    const t = now();
    if (p.dayKey !== today(t)) { p.dayKey = today(t); p.dailyCoins = 0; p.dailyTaps = 0; }
    if (p.weekKey !== weekKey(t)) { p.weekKey = weekKey(t); p.weeklyCoins = 0; }
    const sec = Math.max(0, (t - Date.parse(p.energyAt)) / 1000);
    p.energy = Math.min(p.maxEnergy, p.energy + sec * p.energyRate * (p.autoRechargeUntil > t ? 3 : 1));
    p.energyAt = new Date(t).toISOString();
    const tsec = Math.max(0, (t - Date.parse(p.tokensAt)) / 1000);
    p.tapTokens = Math.min(30, p.tapTokens + tsec * 15);
    p.tokensAt = new Date(t).toISOString();
    return p;
  }

  async save(p) {
    const user = await this.db.get('select * from users where id = ?', p.uid);
    const level = levelFor(p.xp);
    p.level = level;
    await this.db.run(
      `update profiles set displayName=?, username=?, avatarInitial=?, frameId=?, coinSkinId=?, coins=?, lifetimeCoins=?,
        weeklyCoins=?, dailyCoins=?, dayKey=?, weekKey=?, dailyTaps=?, energy=?, energyAt=?, tapTokens=?, tokensAt=?,
        maxEnergy=?, energyRate=?, tapPower=?, multiplier=?, multiplierUntil=?, autoRechargeUntil=?, level=?, xp=?, streak=?,
        lastDailyClaim=?, totalTaps=?, referredBy=?, referralPaid=?, referralCount=?, clanId=?, clanName=?, quizzesCreated=?,
        quizzesTaken=?, bestQuizPercent=?, achievementsCount=?, bidCount=?, boostLevels=?, inventory=?, achievements=?
       where uid=?`,
      p.displayName, p.username, p.avatarInitial, p.frameId, p.coinSkinId, p.coins, p.lifetimeCoins,
      p.weeklyCoins, p.dailyCoins, p.dayKey, p.weekKey, p.dailyTaps, p.energy, p.energyAt, p.tapTokens, p.tokensAt,
      p.maxEnergy, p.energyRate, p.tapPower, p.multiplier, p.multiplierUntil, p.autoRechargeUntil, p.level, p.xp, p.streak,
      p.lastDailyClaim, p.totalTaps, p.referredBy, p.referralPaid, p.referralCount, p.clanId, p.clanName, p.quizzesCreated,
      p.quizzesTaken, p.bestQuizPercent, p.achievementsCount, p.bidCount, JSON.stringify(p.boostLevels), JSON.stringify(p.inventory), JSON.stringify(p.achievements),
      p.uid,
    );
    p.level = level;
    return profileOut(await this.getProfileRow(p.uid), user);
  }

  async earn(p, amt, type, note) {
    p.coins += amt;
    p.lifetimeCoins += amt;
    p.dailyCoins += amt;
    p.weeklyCoins += amt;
    if (p.clanId) {
      await this.db.run('update clans set totalCoins = totalCoins + ?, weeklyCoins = weeklyCoins + ? where id = ?', amt, amt, p.clanId);
      await this.db.run('update clan_members set contribution = contribution + ? where uid = ?', amt, p.uid);
    }
    if (type) {
      await this.db.run('insert into transactions(userId, type, amount, balanceAfter, note, createdAt) values (?,?,?,?,?,?)',
        p.uid, type, amt, p.coins, String(note || '').slice(0, 140), iso());
    }
  }

  async spend(p, amt, type, note) {
    if (p.coins < amt) throw fail('Coin balansingiz yetarli emas.');
    p.coins -= amt;
    await this.db.run('insert into transactions(userId, type, amount, balanceAfter, note, createdAt) values (?,?,?,?,?,?)',
      p.uid, type, -amt, p.coins, String(note || '').slice(0, 140), iso());
  }

  async achieve(p) {
    for (const [id, title, reward, check] of ACHIEVEMENTS) {
      if (check(p) && !p.achievements.includes(id)) {
        p.achievements.push(id);
        p.achievementsCount = p.achievements.length;
        p.xp += 100;
        await this.earn(p, reward, 'bonus', 'Yutuq: ' + title);
      }
    }
  }

  // ---------- RPC: ilova chaqiradigan funksiyalar ----------
  async ensureProfile(uid) {
    const p = await this.lock(uid);
    return this.save(p);
  }

  async tap(uid, { p_taps = 0, p_key } = {}) {
    const key = String(p_key || '').slice(0, 64);
    if (!key) throw fail('Bosish kaliti yo‘q.');
    const p = await this.lock(uid);
    const inserted = await this.db.run('insert or ignore into tap_batches(userId, key) values (?,?)', uid, key);
    if (!inserted.changes) return this.save(p);
    const n = Math.max(0, Math.min(Math.floor(Number(p_taps) || 0), Math.floor(p.tapTokens), Math.floor(p.energy)));
    if (n === 0) return this.save(p);
    const mult = p.multiplierUntil > now() ? p.multiplier : 1;
    p.tapTokens -= n;
    p.energy -= n;
    p.totalTaps += n;
    p.dailyTaps += n;
    p.xp += n;
    await this.earn(p, n * p.tapPower * mult, '', '');
    if (p.referredBy && !p.referralPaid && p.totalTaps >= 100) {
      p.referralPaid = 1;
      const bonus = (await this.db.get("select referralBonus from settings where id='platform'"))?.referralBonus ?? 1500;
      const r = await this.getProfileRow(p.referredBy);
      if (r) {
        parseProfileRow(r);
        const t = now();
        if (r.dayKey !== today(t)) { r.dayKey = today(t); r.dailyCoins = 0; r.dailyTaps = 0; }
        if (r.weekKey !== weekKey(t)) { r.weekKey = weekKey(t); r.weeklyCoins = 0; }
        r.referralCount += 1;
        await this.earn(r, bonus, 'referral', 'Do‘st faollashdi: ' + p.displayName);
        await this.achieve(r);
        await this.save(r);
      } else {
        p.referralPaid = 0;
      }
    }
    await this.achieve(p);
    return this.save(p);
  }

  async claimDaily(uid) {
    const p = await this.lock(uid);
    const t = now();
    if (p.lastDailyClaim === today(t)) throw fail('Bugungi kunlik bonus allaqachon olingan.');
    p.streak = p.lastDailyClaim === yesterday(t) ? p.streak + 1 : 1;
    const base = (await this.db.get("select dailyBonusBase from settings where id='platform'"))?.dailyBonusBase ?? 500;
    const reward = base + Math.min(p.streak - 1, 6) * 200;
    p.lastDailyClaim = today(t);
    p.xp += 50;
    await this.earn(p, reward, 'daily', 'Kunlik bonus (' + p.streak + '-kun)');
    await this.achieve(p);
    return this.save(p);
  }

  async upgradeBoost(uid, { p_key, p_level } = {}) {
    const meta = {
      multitap: [250, 20, false], energyLimit: [300, 15, false], energyRecovery: [450, 12, false],
      autoRecharge: [600, 99, true], tempMultiplier: [900, 99, true], specialBoost: [2400, 99, true],
    }[p_key];
    if (!meta) throw fail('Noma’lum boost.');
    const [base, maxl, timed] = meta;
    const p = await this.lock(uid);
    const lvl = Number(p.boostLevels[p_key] || 0);
    if (lvl !== Number(p_level)) throw fail('Daraja o‘zgargan, qayta urinib ko‘ring.');
    if (lvl >= maxl) throw fail('Bu boost maksimal darajaga yetgan.');
    const cost = timed ? Math.round(base * (1 + Math.min(lvl, 5) * 0.15)) : Math.round(base * Math.pow(1.65, lvl));
    await this.spend(p, cost, 'boost', p_key + ' boost');
    p.boostLevels[p_key] = lvl + 1;
    p.xp += 40;
    if (p_key === 'multitap') p.tapPower += 1;
    else if (p_key === 'energyLimit') { p.maxEnergy += 500; p.energy = p.maxEnergy; }
    else if (p_key === 'energyRecovery') p.energyRate += 1;
    else if (p_key === 'autoRecharge') { p.energy = p.maxEnergy; p.autoRechargeUntil = now() + 20 * 60000; }
    else if (p_key === 'tempMultiplier') { p.multiplier = lvl + 1 >= 3 ? 3 : 2; p.multiplierUntil = now() + 15 * 60000; }
    else { p.energy = p.maxEnergy; p.multiplier = 4; p.multiplierUntil = now() + 10 * 60000; }
    return this.save(p);
  }

  async claimedTasks(uid) {
    const rows = await this.db.all(
      `select c.taskId, t.category from task_completions c join tasks t on t.id = c.taskId where c.userId = ?`,
      uid,
    );
    const out = [];
    for (const r of rows) {
      if (await this.db.get('select 1 as x from task_completions where userId = ? and taskId = ? and period = ?', uid, r.taskId, periodOf(r.category))) {
        out.push(r.taskId);
      }
    }
    return out;
  }

  async claimTask(uid, { p_id } = {}) {
    const p = await this.lock(uid);
    const t = await this.db.get('select * from tasks where id = ? and active = 1', p_id);
    if (!t) throw fail('Vazifa topilmadi.');
    const per = periodOf(t.category);
    let v = 0;
    switch (t.metric) {
      case 'taps': v = t.category === 'daily' ? p.dailyTaps : p.totalTaps; break;
      case 'coins': v = t.category === 'weekly' ? p.weeklyCoins : t.category === 'daily' ? p.dailyCoins : p.lifetimeCoins; break;
      case 'referrals': v = p.referralCount; break;
      case 'quizzes_created': v = p.quizzesCreated; break;
      case 'quizzes_taken': v = p.quizzesTaken; break;
      case 'streak': v = p.streak; break;
      case 'clan': v = p.clanId !== '' ? 1 : 0; break;
      case 'bids': v = p.bidCount; break;
      case 'social_visit': v = t.target; break;
      default: v = 0;
    }
    if (v < t.target) throw fail('Vazifa hali bajarilmagan.');
    const ins = await this.db.run('insert or ignore into task_completions(userId, taskId, period) values (?,?,?)', uid, t.id, per);
    if (!ins.changes) throw fail('Bu vazifa mukofoti allaqachon olingan.');
    p.xp += 60;
    await this.earn(p, t.reward, 'task', 'Vazifa: ' + t.title);
    await this.achieve(p);
    return this.save(p);
  }

  async redeemPromo(uid, { p_code } = {}) {
    const p = await this.lock(uid);
    const code = String(p_code || '').toUpperCase().trim();
    const c = await this.db.get('select * from promo_codes where code = ?', code);
    if (!c) throw fail('Bunday promo-kod topilmadi.');
    if (!c.active || c.expiresAt < now() || c.usedCount >= c.maxUses) throw fail('Promo-kod muddati tugagan yoki limit to‘lgan.');
    const ins = await this.db.run('insert or ignore into promo_redemptions(userId, code) values (?,?)', uid, c.code);
    if (!ins.changes) throw fail('Siz bu promo-koddan foydalangansiz.');
    await this.db.run('update promo_codes set usedCount = usedCount + 1 where code = ?', c.code);
    await this.earn(p, c.reward, 'promo', 'Promo-kod: ' + c.code);
    return this.save(p);
  }

  async adminAdjustCoins(uid, { p_uid, p_amount, p_note = '' } = {}) {
    if (!(await this.isAdmin(uid))) throw fail('Faqat administrator uchun.', 403);
    const targetUid = String(p_uid || '');
    const amount = Math.floor(Number(p_amount));
    if (!targetUid || !Number.isFinite(amount) || amount === 0) throw fail('Summa noto‘g‘ri.');
    const p = await this.lock(targetUid);
    const note = String(p_note || '').trim().slice(0, 80);
    if (amount > 0) {
      await this.earn(p, amount, 'admin_grant', note || 'Admin coin qo‘shdi');
    } else {
      if (p.coins < -amount) throw fail('Foydalanuvchida yetarli coin yo‘q.');
      p.coins += amount;
      await this.db.run('insert into transactions(userId, type, amount, balanceAfter, note, createdAt) values (?,?,?,?,?,?)',
        p.uid, 'admin_deduct', amount, p.coins, note || 'Admin coin ayirdi', iso());
    }
    return this.save(p);
  }

  async gameBuy(uid, { p_game, p_item } = {}) {
    const game = String(p_game || '');
    const item = String(p_item || '');
    const price = GAME_ITEMS[game]?.[item];
    if (!price) throw fail('Bunday o‘yin buyumi topilmadi.');
    const key = `game:${game}:${item}`;
    const p = await this.lock(uid);
    if (p.inventory.includes(key)) throw fail('Bu buyum sizda bor.');
    await this.spend(p, price, 'game_item', 'O‘yin buyumi: ' + key);
    p.inventory.push(key);
    return this.save(p);
  }

  async gameReward(uid, { p_game, p_score } = {}) {
    const game = String(p_game || '');
    const rule = GAME_RULES[game];
    if (!rule) throw fail('Bunday o‘yin topilmadi.');
    const rawScore = Math.floor(Number(p_score));
    if (!Number.isFinite(rawScore) || rawScore < 0) throw fail('Ball noto‘g‘ri.');
    const score = Math.min(rawScore, 10_000_000);
    const p = await this.lock(uid);
    const t = now();
    let reward = Math.floor(score / rule.div);
    if (p.inventory.includes(`game:${game}:double`)) reward *= 2;
    reward = Math.min(reward, rule.perRun);
    const dayStart = new Date(today(t) + 'T00:00:00+05:00').toISOString();
    const earnedRow = await this.db.get(
      "select coalesce(sum(amount), 0) as s from transactions where userId = ? and type = 'game' and createdAt >= ?",
      uid, dayStart,
    );
    const earnedToday = Number(earnedRow?.s || 0);
    const left = Math.max(0, rule.daily - earnedToday);
    const paid = Math.max(0, Math.min(reward, left));
    if (paid > 0) {
      p.xp += 20;
      await this.earn(p, paid, 'game', 'O‘yin: ' + rule.title);
    }
    return { profile: await this.save(p), reward: paid, dailyLeft: left - paid, dailyLimit: rule.daily };
  }

  // ---------- Arena: onlayn xonalar (kalit va tasodifiy o‘yinchi) ----------
  async getProfileRow(uid) {
    return this.db.get('select * from profiles where uid = ?', uid);
  }

  arenaRoomOut(room, uid) {
    if (!room) return null;
    return {
      code: room.id,
      game: room.game,
      mode: room.mode,
      status: room.status,
      hostId: room.hostId,
      hostName: room.hostName || 'O‘yinchi',
      guestId: room.guestId || '',
      guestName: room.guestName || '',
      seat: room.hostId === uid ? 0 : room.guestId === uid ? 1 : null,
      state: parseRoomState(room.state),
      turn: Number(room.turn) || 0,
      version: Number(room.version) || 0,
      lastBy: room.lastBy || '',
      updatedAt: Number(room.updatedAt) || 0,
    };
  }

  async arenaCreate(uid, { p_game, p_mode } = {}) {
    const game = String(p_game || '');
    if (!GAME_RULES[game]) throw fail('Bunday o‘yin topilmadi.');
    const mode = p_mode === 'random' ? 'random' : 'key';
    const profile = await this.getProfileRow(uid);
    if (!profile) throw fail('Profil topilmadi.');
    const t = now();
    await this.db.run('delete from game_rooms where updatedAt < ?', t - 3 * 3600 * 1000);
    let code = '';
    for (let i = 0; i < 8; i += 1) {
      const candidate = roomCode(5);
      const exists = await this.db.get('select 1 as x from game_rooms where id = ?', candidate);
      if (!exists) { code = candidate; break; }
    }
    if (!code) throw fail('Xona yaratib bo‘lmadi. Qayta urinib ko‘ring.');
    await this.db.run(
      'insert into game_rooms(id, game, mode, status, hostId, hostName, state, turn, version, lastBy, createdAt, updatedAt) values (?,?,?,?,?,?,?,?,?,?,?,?)',
      code, game, mode, 'waiting', uid, String(profile.displayName || 'O‘yinchi').slice(0, 32), '{}', 0, 0, '', t, t,
    );
    return this.arenaRoomOut(await this.db.get('select * from game_rooms where id = ?', code), uid);
  }

  async arenaJoin(uid, { p_code } = {}) {
    const code = String(p_code || '').trim().toUpperCase();
    if (!code) throw fail('Xona kalitini kiriting.');
    const room = await this.db.get('select * from game_rooms where id = ?', code);
    if (!room) throw fail('Bunday kalitli xona topilmadi.');
    if (room.hostId === uid || room.guestId === uid) return this.arenaRoomOut(room, uid);
    if (room.status !== 'waiting' || room.guestId) throw fail('Bu xona band. Boshqa kalit bilan urinib ko‘ring.');
    const profile = await this.getProfileRow(uid);
    if (!profile) throw fail('Profil topilmadi.');
    const t = now();
    await this.db.run(
      "update game_rooms set guestId = ?, guestName = ?, status = 'playing', updatedAt = ? where id = ? and status = 'waiting' and (guestId is null or guestId = '')",
      uid, String(profile.displayName || 'O‘yinchi').slice(0, 32), t, code,
    );
    const updated = await this.db.get('select * from game_rooms where id = ?', code);
    if (!updated || updated.guestId !== uid) throw fail('Bu xona band. Boshqa kalit bilan urinib ko‘ring.');
    return this.arenaRoomOut(updated, uid);
  }

  async arenaRandom(uid, { p_game } = {}) {
    const game = String(p_game || '');
    if (!GAME_RULES[game]) throw fail('Bunday o‘yin topilmadi.');
    const fresh = now() - 10 * 60 * 1000;
    const waiting = await this.db.get(
      "select * from game_rooms where game = ? and mode = 'random' and status = 'waiting' and hostId != ? and (guestId is null or guestId = '') and updatedAt > ? order by updatedAt asc limit 1",
      game, uid, fresh,
    );
    if (waiting) return this.arenaJoin(uid, { p_code: waiting.id });
    return this.arenaCreate(uid, { p_game: game, p_mode: 'random' });
  }

  async arenaState(uid, { p_code } = {}) {
    const code = String(p_code || '').trim().toUpperCase();
    const room = await this.db.get('select * from game_rooms where id = ?', code);
    if (!room) throw fail('Xona topilmadi yoki yopilgan.');
    if (room.hostId !== uid && room.guestId !== uid) throw fail('Siz bu xonaning a’zosi emassiz.');
    return this.arenaRoomOut(room, uid);
  }

  async arenaMove(uid, { p_code, p_state, p_turn } = {}) {
    const code = String(p_code || '').trim().toUpperCase();
    const room = await this.db.get('select * from game_rooms where id = ?', code);
    if (!room) throw fail('Xona topilmadi yoki yopilgan.');
    if (room.hostId !== uid && room.guestId !== uid) throw fail('Siz bu xonaning a’zosi emassiz.');
    if (room.status !== 'playing') throw fail('O‘yin hali boshlanmagan yoki tugagan.');
    let stateStr;
    try {
      stateStr = JSON.stringify(p_state ?? {});
    } catch {
      throw fail('O‘yin holati noto‘g‘ri.');
    }
    if (stateStr.length > 120000) throw fail('O‘yin holati juda katta.');
    const turn = Number(p_turn) === 1 ? 1 : 0;
    const t = now();
    await this.db.run(
      'update game_rooms set state = ?, turn = ?, version = version + 1, lastBy = ?, updatedAt = ? where id = ? and status = ?',
      stateStr, turn, uid, t, code, 'playing',
    );
    return this.arenaRoomOut(await this.db.get('select * from game_rooms where id = ?', code), uid);
  }

  async arenaLeave(uid, { p_code } = {}) {
    const code = String(p_code || '').trim().toUpperCase();
    const room = await this.db.get('select * from game_rooms where id = ?', code);
    if (!room) return { ok: true };
    if (room.hostId !== uid && room.guestId !== uid) return { ok: true };
    if (room.status === 'waiting' && room.hostId === uid) {
      await this.db.run('delete from game_rooms where id = ?', code);
    } else {
      await this.db.run("update game_rooms set status = 'done', updatedAt = ? where id = ?", now(), code);
    }
    return { ok: true };
  }

  // ---------- Mafia 3D: 6+ o‘yinchi, avtomatik moderator (host) ----------
  async mafiaIsMember(code, uid) {
    const room = await this.db.get('select * from mafia_rooms where id = ?', code);
    if (!room) return { room: null, member: false };
    if (room.hostId === uid) return { room, member: true };
    const mem = await this.db.get('select 1 as x from mafia_members where roomId = ? and uid = ? limit 1', code, uid);
    return { room, member: !!mem };
  }

  async mafiaActions(code, after, limit = 200) {
    const rows = await this.db.all('select seq, uid, kind, data from mafia_actions where roomId = ? and seq > ? order by seq asc limit ?', code, Number(after) || 0, limit);
    return rows.map((r) => ({ seq: Number(r.seq), uid: r.uid, kind: r.kind, data: parseRoomState(r.data) }));
  }

  async mafiaView(room, uid, actions) {
    let state = parseRoomState(room.state);
    if (!state || typeof state !== 'object') state = {};
    const roles = state.roles && typeof state.roles === 'object' ? state.roles : {};
    const myRole = roles[uid] || '';
    const you = { uid, role: myRole, mafiaTeam: myRole === 'mafia' ? Object.keys(roles).filter((k) => roles[k] === 'mafia') : [] };
    delete state.roles;
    delete state.night;
    const isHost = room.hostId === uid;
    const out = {
      code: room.id, mode: room.mode, status: room.status, hostId: room.hostId, isHost,
      version: Number(room.version) || 0, state, you,
    };
    if (isHost && actions) out.actions = actions;
    return out;
  }

  async mafiaCreate(uid, { p_mode } = {}) {
    const mode = p_mode === 'random' ? 'random' : 'key';
    const profile = await this.getProfileRow(uid);
    if (!profile) throw fail('Profil topilmadi.');
    const t = now();
    await this.db.run('delete from mafia_members where roomId in (select id from mafia_rooms where updatedAt < ?)', t - 3 * 3600 * 1000);
    await this.db.run('delete from mafia_actions where roomId in (select id from mafia_rooms where updatedAt < ?)', t - 3 * 3600 * 1000);
    await this.db.run('delete from mafia_rooms where updatedAt < ?', t - 3 * 3600 * 1000);
    let code = '';
    for (let i = 0; i < 8; i += 1) {
      const candidate = roomCode(5);
      const exists = await this.db.get('select 1 as x from mafia_rooms where id = ?', candidate);
      if (!exists) { code = candidate; break; }
    }
    if (!code) throw fail('Xona yaratib bo‘lmadi. Qayta urinib ko‘ring.');
    const name = String(profile.displayName || 'O‘yinchi').slice(0, 24);
    await this.db.run(
      'insert into mafia_rooms(id, mode, status, hostId, state, version, seen, createdAt, updatedAt) values (?,?,?,?,?,?,?,?,?)',
      code, mode, 'waiting', uid, '{}', 0, 0, t, t,
    );
    await this.db.run('insert into mafia_members(roomId, uid, name, joinedAt) values (?,?,?,?)', code, uid, name, t);
    await this.db.run('insert into mafia_actions(roomId, uid, kind, data, createdAt) values (?,?,?,?,?)', code, uid, 'join', JSON.stringify({ name, host: true }), t);
    return this.mafiaPoll(uid, { p_code: code });
  }

  async mafiaJoin(uid, { p_code } = {}) {
    const code = String(p_code || '').trim().toUpperCase();
    if (!code) throw fail('Xona kalitini kiriting.');
    const { room, member } = await this.mafiaIsMember(code, uid);
    if (!room) throw fail('Bunday kalitli xona topilmadi.');
    if (room.status === 'done') throw fail('Bu xona yopilgan. Boshqa kalit bilan urinib ko‘ring.');
    if (!member) {
      const profile = await this.getProfileRow(uid);
      if (!profile) throw fail('Profil topilmadi.');
      const t = now();
      const name = String(profile.displayName || 'O‘yinchi').slice(0, 24);
      await this.db.run('insert or ignore into mafia_members(roomId, uid, name, joinedAt) values (?,?,?,?)', code, uid, name, t);
      await this.db.run('insert into mafia_actions(roomId, uid, kind, data, createdAt) values (?,?,?,?,?)', code, uid, 'join', JSON.stringify({ name }), t);
      await this.db.run('update mafia_rooms set version = version + 1, updatedAt = ? where id = ?', t, code);
    }
    return this.mafiaPoll(uid, { p_code: code });
  }

  async mafiaRandom(uid, {} = {}) {
    const fresh = now() - 10 * 60 * 1000;
    const waiting = await this.db.get(
      "select r.* from mafia_rooms r where r.mode = 'random' and r.status = 'waiting' and r.hostId != ? and r.updatedAt > ? and (select count(*) from mafia_members m where m.roomId = r.id) < 6 order by r.updatedAt asc limit 1",
      uid, fresh,
    );
    if (waiting) return this.mafiaJoin(uid, { p_code: waiting.id });
    return this.mafiaCreate(uid, { p_mode: 'random' });
  }

  async mafiaAction(uid, { p_code, p_kind, p_data } = {}) {
    const code = String(p_code || '').trim().toUpperCase();
    const kind = String(p_kind || '').slice(0, 24);
    if (!kind) throw fail('Amal noto‘g‘ri.');
    const { room, member } = await this.mafiaIsMember(code, uid);
    if (!room) throw fail('Xona topilmadi yoki yopilgan.');
    if (!member) throw fail('Siz bu xonaning a’zosi emassiz.');
    if (room.status === 'done') throw fail('O‘yin tugagan.');
    let dataStr;
    try { dataStr = JSON.stringify(p_data ?? {}); } catch { dataStr = '{}'; }
    if (dataStr.length > 16000) throw fail('Amal juda katta.');
    const t = now();
    await this.db.run('insert into mafia_actions(roomId, uid, kind, data, createdAt) values (?,?,?,?,?)', code, uid, kind, dataStr, t);
    await this.db.run('update mafia_rooms set version = version + 1, updatedAt = ? where id = ?', t, code);
    return { ok: true };
  }

  async mafiaSet(uid, { p_code, p_state, p_seen, p_status } = {}) {
    const code = String(p_code || '').trim().toUpperCase();
    const room = await this.db.get('select * from mafia_rooms where id = ?', code);
    if (!room) throw fail('Xona topilmadi yoki yopilgan.');
    if (room.hostId !== uid) throw fail('Faqat xona egasi holatni yangilay oladi.');
    let stateStr;
    try { stateStr = JSON.stringify(p_state ?? {}); } catch { throw fail('O‘yin holati noto‘g‘ri.'); }
    if (stateStr.length > 120000) throw fail('O‘yin holati juda katta.');
    const seen = Math.max(Number(room.seen) || 0, Number(p_seen) || 0);
    const st = p_status === 'playing' ? 'playing' : p_status === 'done' ? 'done' : 'waiting';
    const t = now();
    await this.db.run('update mafia_rooms set state = ?, status = ?, version = version + 1, seen = ?, updatedAt = ? where id = ?', stateStr, st, seen, t, code);
    if (seen > 0) await this.db.run('delete from mafia_actions where roomId = ? and seq <= ?', code, seen);
    return this.mafiaPoll(uid, { p_code: code, p_after: seen });
  }

  async mafiaPoll(uid, { p_code, p_after } = {}) {
    const code = String(p_code || '').trim().toUpperCase();
    const { room, member } = await this.mafiaIsMember(code, uid);
    if (!room) throw fail('Xona topilmadi yoki yopilgan.');
    if (!member) throw fail('Siz bu xonaning a’zosi emassiz.');
    let actions = null;
    if (room.hostId === uid) {
      const after = p_after === undefined || p_after === null ? Number(room.seen) || 0 : Number(p_after) || 0;
      actions = await this.mafiaActions(code, after);
    }
    return this.mafiaView(room, uid, actions);
  }

  async mafiaLeave(uid, { p_code } = {}) {
    const code = String(p_code || '').trim().toUpperCase();
    const room = await this.db.get('select * from mafia_rooms where id = ?', code);
    if (!room) return { ok: true };
    const t = now();
    if (room.hostId === uid) {
      if (room.status === 'waiting') {
        await this.db.run('delete from mafia_actions where roomId = ?', code);
        await this.db.run('delete from mafia_members where roomId = ?', code);
        await this.db.run('delete from mafia_rooms where id = ?', code);
      } else {
        await this.db.run("update mafia_rooms set status = 'done', version = version + 1, updatedAt = ? where id = ?", t, code);
      }
      return { ok: true };
    }
    const mem = await this.db.get('select 1 as x from mafia_members where roomId = ? and uid = ? limit 1', code, uid);
    if (!mem) return { ok: true };
    await this.db.run('insert into mafia_actions(roomId, uid, kind, data, createdAt) values (?,?,?,?,?)', code, uid, 'leave', '{}', t);
    await this.db.run('delete from mafia_members where roomId = ? and uid = ?', code, uid);
    await this.db.run('update mafia_rooms set version = version + 1, updatedAt = ? where id = ?', t, code);
    return { ok: true };
  }

  async applyReferral(uid, { p_code } = {}) {
    const p = await this.lock(uid);
    if (p.referredBy !== '') throw fail('Siz allaqachon referral koddan foydalangansiz.');
    if (p.totalTaps >= 100) throw fail('Referral kod faqat yangi foydalanuvchilar uchun.');
    const r = await this.db.get('select * from profiles where referralCode = ?', String(p_code || '').toUpperCase().trim());
    if (!r) throw fail('Bunday referral kod topilmadi.');
    if (r.uid === p.uid || r.referredBy === p.uid) throw fail('Bu kodni ishlata olmaysiz.');
    const bonus = (await this.db.get("select referralBonus from settings where id='platform'"))?.referralBonus ?? 1500;
    await this.db.run('insert into referrals(referredUid, referrerUid, referredName, bonusCoins, createdAt) values (?,?,?,?,?)',
      p.uid, r.uid, p.displayName, bonus, iso());
    p.referredBy = r.uid;
    await this.earn(p, Math.floor(bonus / 2), 'referral', 'Taklif bonusi (' + r.displayName + ')');
    return this.save(p);
  }

  async updateProfile(uid, { p_name, p_username, p_skin, p_frame } = {}) {
    const p = await this.lock(uid);
    if (typeof p_name === 'string' && p_name.trim() !== '') {
      const user = await this.db.get('select * from users where id = ?', uid);
      p.displayName = p_name.trim().slice(0, 48);
      p.avatarInitial = p.displayName.slice(0, 1).toUpperCase();
      // nickname birinchi marta tanlanganda username ham shu nomdan olinadi
      if (user && !user.hasNickname && p.username === 'player') {
        p.username = sanitizeUsername(p_name) || 'player';
      }
      await this.db.run('update users set hasNickname = 1 where id = ?', uid);
    }
    if (typeof p_username === 'string' && p_username !== '') {
      p.username = sanitizeUsername(p_username) || 'player';
    }
    if (p_skin !== undefined && p_skin !== null) {
      const owned = { obsidian_gold: 'skin_obsidian_gold', platinum_silver: 'skin_platinum' }[p_skin] || p_skin;
      if (!p.inventory.includes(owned)) throw fail('Bu skin sizda yo‘q.');
      p.coinSkinId = p_skin;
    }
    if (p_frame !== undefined && p_frame !== null) {
      const owned = { gold_halo: 'frame_gold_halo', obsidian_crest: 'frame_obsidian_crest' }[p_frame] || p_frame;
      if (!p.inventory.includes(owned)) throw fail('Bu ramka sizda yo‘q.');
      p.frameId = p_frame;
    }
    return this.save(p);
  }

  async buyItem(uid, { p_id, p_contact = '' } = {}) {
    const p = await this.lock(uid);
    const m = await this.db.get('select * from market_items where id = ? and active = 1', p_id);
    if (!m) throw fail('Mahsulot topilmadi.');
    const real = m.kind === 'reward';
    const contact = String(p_contact || '').trim();
    if (real && contact.length < 3) throw fail('Aloqa ma’lumotini kiriting.');
    if (real && m.stock <= 0) throw fail('Bu sovg‘a tugagan.');
    if (!real && p.inventory.includes(m.id)) throw fail('Bu buyum sizda bor.');
    await this.spend(p, m.price, real ? 'reward_claim' : 'market_buy', m.title);
    if (real) {
      await this.db.run('update market_items set stock = stock - 1 where id = ?', m.id);
    } else {
      p.inventory.push(m.id);
      if (m.id === 'skin_obsidian_gold') p.coinSkinId = 'obsidian_gold';
      else if (m.id === 'skin_platinum') p.coinSkinId = 'platinum_silver';
      else if (m.id === 'frame_gold_halo') p.frameId = 'gold_halo';
      else if (m.id === 'frame_obsidian_crest') p.frameId = 'obsidian_crest';
    }
    const t = iso();
    await this.db.run(
      `insert into orders(id, buyerUid, buyerName, itemType, itemId, itemTitle, price, status, contactInfo, note, createdAt, updatedAt)
       values (?,?,?,?,?,?,?,?,?,?,?,?)`,
      randomUUID(), p.uid, p.displayName, real ? 'reward' : 'virtual', m.id, m.title, m.price,
      real ? 'pending' : 'completed', contact.slice(0, 160), real ? 'Admin tasdig‘i kutilmoqda' : '', t, t,
    );
    return this.save(p);
  }

  async orderService(uid, { p_id, p_contact, p_note = '' } = {}) {
    const p = await this.lock(uid);
    const s = await this.db.get('select * from services where id = ? and active = 1', p_id);
    if (!s) throw fail('Xizmat topilmadi.');
    const contact = String(p_contact || '').trim();
    if (contact.length < 3) throw fail('Bog‘lanish uchun Telegram yoki telefon kiriting.');
    await this.spend(p, s.price, 'service_order', 'Xizmat: ' + s.title);
    const t = iso();
    await this.db.run(
      `insert into orders(id, buyerUid, buyerName, itemType, itemId, itemTitle, price, status, contactInfo, note, createdAt, updatedAt)
       values (?,?,?,?,?,?,?,?,?,?,?,?)`,
      randomUUID(), p.uid, p.displayName, 'service', s.id, s.title, s.price, 'pending', contact.slice(0, 160), String(p_note || '').slice(0, 300), t, t);
    return this.save(p);
  }

  async placeBid(uid, { p_auction, p_amount } = {}) {
    const a = await this.db.get('select * from auctions where id = ?', p_auction);
    if (!a) throw fail('Lot topilmadi.');
    const p = await this.lock(uid);
    if (a.status !== 'live' || a.endsAt <= now()) throw fail('Auksion muddati tugagan.');
    const amount = Math.floor(Number(p_amount));
    if (!Number.isFinite(amount)) throw fail('Taklif noto‘g‘ri.');
    const need = a.bidCount === 0 ? a.startPrice : a.currentBid + a.minStep;
    if (amount < need) throw fail('Minimal taklif: ' + need + ' coin');
    if (a.highestBidderUid === p.uid) {
      p.coins += a.currentBid;
    } else if (a.highestBidderUid) {
      const prev = await this.getProfileRow(a.highestBidderUid);
      if (prev) {
        await this.db.run('update profiles set coins = coins + ? where uid = ?', a.currentBid, prev.uid);
        await this.db.run('insert into transactions(userId, type, amount, balanceAfter, note, createdAt) values (?,?,?,?,?,?)',
          prev.uid, 'auction_refund', a.currentBid, prev.coins + a.currentBid, ('Qaytarildi: ' + a.title).slice(0, 140), iso());
      }
    }
    if (a.highestBidderUid === p.uid) {
      await this.db.run('insert into transactions(userId, type, amount, balanceAfter, note, createdAt) values (?,?,?,?,?,?)',
        p.uid, 'auction_refund', a.currentBid, p.coins, 'Oldingi taklifingiz qaytdi', iso());
    }
    await this.spend(p, amount, 'auction_bid', 'Auksion: ' + a.title);
    await this.db.run('update auctions set currentBid = ?, bidCount = bidCount + 1, highestBidderUid = ?, highestBidderName = ? where id = ?',
      amount, p.uid, p.displayName, a.id);
    p.bidCount += 1;
    await this.achieve(p);
    return this.save(p);
  }

  async createQuiz(uid, { p_title, p_season, p_questions } = {}) {
    const p = await this.lock(uid);
    const title = String(p_title || '').trim();
    if (title.length < 2) throw fail('Test nomini kiriting.');
    if (!Array.isArray(p_questions)) throw fail('Savollar noto‘g‘ri.');
    const n = p_questions.length;
    if (![5, 10, 15].includes(n)) throw fail('Savollar noto‘g‘ri.');
    if (p_season !== 'winter' && p_season !== 'summer') throw fail('Mavsum noto‘g‘ri.');
    if (JSON.stringify(p_questions).length > 20000) throw fail('Savollar noto‘g‘ri.');
    for (const q of p_questions) {
      if (!q || typeof q !== 'object' || !Array.isArray(q.options) || q.options.length !== 4) throw fail('Savollar noto‘g‘ri.');
      const ci = Number(q.correctIndex);
      if (!Number.isInteger(ci) || ci < 0 || ci > 3) throw fail('Savollar noto‘g‘ri.');
      if (!String(q.text || '').trim()) throw fail('Savollar noto‘g‘ri.');
    }
    const dayAgo = iso(now() - 24 * 3600 * 1000);
    const countToday = (await this.db.get('select count(*) as c from quizzes where creatorUid = ? and createdAt > ?', uid, dayAgo)).c;
    const rewarded = countToday < 3;
    const id = randomUUID();
    await this.db.run(
      'insert into quizzes(id, creatorUid, creatorName, title, season, questionCount, questions, active, createdAt) values (?,?,?,?,?,?,?,1,?)',
      id, uid, p.displayName, title.slice(0, 90), p_season, n, JSON.stringify(p_questions), iso());
    p.quizzesCreated += 1;
    p.xp += 75;
    if (rewarded) await this.earn(p, 300, 'quiz', 'Friend Quiz yaratildi');
    await this.achieve(p);
    const quiz = this.quizOut(await this.db.get('select * from quizzes where id = ?', id));
    return { quiz, profile: await this.save(p), rewarded };
  }

  async submitQuiz(uid, { p_quiz, p_answers } = {}) {
    const q = await this.db.get('select * from quizzes where id = ? and active = 1', p_quiz);
    if (!q) throw fail('Test topilmadi.');
    const p = await this.lock(uid);
    if (!Array.isArray(p_answers) || p_answers.length !== q.questionCount) throw fail('Javoblar to‘liq emas.');
    const questions = JSON.parse(q.questions);
    let ok = 0;
    questions.forEach((question, i) => {
      if (Number(question.correctIndex) === Number(p_answers[i])) ok += 1;
    });
    const pct = Math.round((ok * 100) / q.questionCount);
    const verdict = pct <= 20 ? 'Seni hali yaxshi tanimaydi.' : pct <= 40 ? 'Seni biroz taniydi.' : pct <= 60 ? 'Yomon emas!'
      : pct <= 80 ? 'Seni yaxshi biladi.' : 'Haqiqiy yaqin inson!';
    const prevAttempt = await this.db.get('select 1 as x from quiz_attempts where quizId = ? and takerUid = ?', q.id, uid);
    const first = q.creatorUid !== uid && !prevAttempt;
    await this.db.run(
      `insert into quiz_attempts(quizId, takerUid, takerName, correctCount, wrongCount, totalQuestions, percent, verdict, season, createdAt)
       values (?,?,?,?,?,?,?,?,?,?)`,
      q.id, uid, p.displayName, ok, q.questionCount - ok, q.questionCount, pct, verdict, q.season, iso());
    const avg = Math.round(((q.avgPercent * q.attemptCount + pct) / (q.attemptCount + 1)));
    await this.db.run('update quizzes set attemptCount = attemptCount + 1, avgPercent = ? where id = ?', avg, q.id);
    let reward = 0;
    if (first) {
      reward = 100 + ok * 25;
      p.quizzesTaken += 1;
      p.bestQuizPercent = Math.max(p.bestQuizPercent, pct);
      p.xp += 40;
      await this.earn(p, reward, 'quiz', 'Quiz: ' + q.title);
      await this.achieve(p);
    }
    return { profile: await this.save(p), reward };
  }

  async createClan(uid, { p_name, p_tag, p_desc = '' } = {}) {
    const p = await this.lock(uid);
    if (p.clanId !== '') throw fail('Avval joriy klandan chiqing.');
    const name = String(p_name || '').trim();
    const tag = String(p_tag || '').trim();
    if (name.length < 2 || tag.length < 2) throw fail('Klan nomi va tegini kiriting.');
    const cleanTag = tag.toUpperCase().slice(0, 8);
    if (await this.db.get('select 1 as x from clans where tag = ?', cleanTag)) throw fail('Bu teg band.');
    const cid = randomUUID();
    await this.db.run(
      `insert into clans(id, name, tag, description, ownerUid, ownerName, memberCount, totalCoins, weeklyCoins, createdAt)
       values (?,?,?,?,?,?,1,?,0,?)`,
      cid, name.slice(0, 48), cleanTag, String(p_desc || '').trim().slice(0, 220) || 'QAZNA faol jamoasi.', uid, p.displayName, p.lifetimeCoins, iso());
    await this.db.run('insert into clan_members(clanId, uid, displayName, role, contribution, joinedAt) values (?,?,?,?,?,?)',
      cid, uid, p.displayName, 'leader', p.lifetimeCoins, iso());
    p.clanId = cid;
    p.clanName = name.slice(0, 48);
    await this.achieve(p);
    return this.save(p);
  }

  async joinClan(uid, { p_id } = {}) {
    const c = await this.db.get('select * from clans where id = ?', p_id);
    if (!c) throw fail('Klan topilmadi.');
    const p = await this.lock(uid);
    if (p.clanId !== '') throw fail('Avval joriy klandan chiqing.');
    await this.db.run('insert into clan_members(clanId, uid, displayName, role, contribution, joinedAt) values (?,?,?,?,?,?)',
      c.id, uid, p.displayName, 'member', p.lifetimeCoins, iso());
    await this.db.run('update clans set memberCount = memberCount + 1, totalCoins = totalCoins + ? where id = ?', p.lifetimeCoins, c.id);
    p.clanId = c.id;
    p.clanName = c.name;
    await this.achieve(p);
    return this.save(p);
  }

  async leaveClan(uid) {
    const p = await this.lock(uid);
    const m = await this.db.get('select * from clan_members where uid = ?', uid);
    if (m) {
      await this.db.run('delete from clan_members where uid = ?', uid);
      await this.db.run('update clans set memberCount = max(0, memberCount - 1), totalCoins = max(0, totalCoins - ?) where id = ?', m.contribution, m.clanId);
      if (m.role === 'leader') {
        const heir = await this.db.get('select * from clan_members where clanId = ? order by contribution desc limit 1', m.clanId);
        if (heir) {
          await this.db.run("update clan_members set role = 'leader' where uid = ?", heir.uid);
          await this.db.run('update clans set ownerUid = ?, ownerName = ? where id = ?', heir.uid, heir.displayName, m.clanId);
        } else {
          await this.db.run('delete from clans where id = ?', m.clanId);
        }
      }
    }
    p.clanId = '';
    p.clanName = '';
    return this.save(p);
  }

  async sendClanMessage(uid, { p_text } = {}) {
    const p = await this.lock(uid);
    if (p.clanId === '') throw fail('Siz klanda emassiz.');
    const text = String(p_text || '').trim();
    if (!text) throw fail('Xabar bo‘sh.');
    const minuteAgo = new Date(now() - 60000).toISOString();
    const recent = (await this.db.get('select count(*) as c from clan_messages where authorUid = ? and createdAt > ?', uid, minuteAgo)).c;
    if (recent >= 15) throw fail('Biroz sekinroq yozing.');
    const res = await this.db.run('insert into clan_messages(clanId, authorUid, authorName, text, createdAt) values (?,?,?,?,?)',
      p.clanId, uid, p.displayName, text.slice(0, 320), iso());
    return this.db.get('select * from clan_messages where id = ?', Number(res.lastInsertRowid));
  }

  quizOut(row) {
    if (!row) return null;
    return { ...row, questions: JSON.parse(row.questions), active: Boolean(row.active) };
  }
}

function parseProfileRow(row) {
  row.boostLevels = typeof row.boostLevels === 'string' ? JSON.parse(row.boostLevels || '{}') : row.boostLevels;
  row.inventory = typeof row.inventory === 'string' ? JSON.parse(row.inventory || '[]') : row.inventory;
  row.achievements = typeof row.achievements === 'string' ? JSON.parse(row.achievements || '[]') : row.achievements;
  return row;
}

function periodOf(category) {
  if (category === 'daily') return today();
  if (category === 'weekly') return weekKey();
  return 'once';
}

export function hash(value) {
  return createHash('sha256').update(String(value)).digest('hex');
}

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export function makeRecoveryCode() {
  const bytes = randomBytes(24);
  let bits = 0;
  let value = 0;
  let out = '';
  for (const b of bytes) {
    value = (value << 8) | b;
    bits += 8;
    while (bits >= 5) {
      out += ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  const groups = out.match(/.{1,5}/g) || [];
  return 'QZ-' + groups.join('-');
}

export function normCode(code) {
  return String(code || '').toUpperCase().replace(/[^A-Z2-9]/g, '');
}

function sanitizeUsername(v) {
  return String(v || '').toLowerCase().replace(/[^a-z0-9_.]/g, '').slice(0, 24);
}

export { privateOut };
