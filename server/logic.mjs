// QAZNA — server biznes mantiqi (SQLite). Avvalgi Postgres funksiyalarining ko'chirmasi.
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
  createUser({ telegramId = null, name = null, username = null, hasNickname = false } = {}) {
    const id = randomUUID();
    const t = now();
    this.db.prepare('insert into users(id, telegramId, hasNickname, createdAt) values (?,?,?,?)').run(
      id, telegramId, hasNickname ? 1 : 0, t,
    );
    const pname = (name || '').trim().slice(0, 48) || 'Mehmon';
    const uname = sanitizeUsername(username) || 'player';
    this.db.prepare(
      `insert into profiles(uid, displayName, username, avatarInitial, referralCode, dayKey, weekKey, energyAt, tokensAt, createdAt)
       values (?,?,?,?,?,?,?,?,?,?)`,
    ).run(id, pname, uname, (pname[0] || 'Q').toUpperCase(), 'QZ' + randomBytes(4).toString('hex').toUpperCase(), today(), weekKey(), iso(), iso(), iso());
    this.db.prepare('insert into private_info(uid, telegramId) values (?,?)').run(id, telegramId || '');
    return id;
  }

  createSession(userId) {
    const token = randomBytes(32).toString('hex');
    this.db.prepare('insert into sessions(tokenHash, userId, createdAt) values (?,?,?)').run(hash(token), userId, now());
    return token;
  }

  userByToken(token) {
    if (!token) return null;
    const s = this.db.prepare('select * from sessions where tokenHash = ?').get(hash(token));
    if (!s) return null;
    return this.db.prepare('select * from users where id = ?').get(s.userId) || null;
  }

  revokeToken(token) {
    if (token) this.db.prepare('delete from sessions where tokenHash = ?').run(hash(token));
  }

  revokeAllSessions(userId) {
    this.db.prepare('delete from sessions where userId = ?').run(userId);
  }

  userByTelegramId(telegramId) {
    return this.db.prepare('select * from users where telegramId = ?').get(String(telegramId)) || null;
  }

  ensureAdminFromEnv(user) {
    const ids = (envGet('TELEGRAM_ADMIN_IDS') || envGet('TELEGRAM_ADMIN_ID')).split(',').map((s) => s.trim()).filter(Boolean);
    if (user.telegramId && ids.includes(String(user.telegramId))) {
      this.db.prepare('insert or ignore into admins(uid) values (?)').run(user.id);
    }
  }

  sessionPayload(user, token) {
    const profile = this.getProfileRow(user.id);
    return {
      token,
      profile: profileOut(profile, user),
      privateInfo: privateOut(this.db.prepare('select * from private_info where uid = ?').get(user.id)),
      isAdmin: this.isAdmin(user.id),
    };
  }

  setRecoveryCode(userId) {
    const code = makeRecoveryCode();
    this.db.prepare('update users set recoveryHash = ?, recoveryUpdatedAt = ? where id = ?').run(hash(normCode(code)), now(), userId);
    return code;
  }

  userByRecoveryCode(code) {
    return this.db.prepare('select * from users where recoveryHash = ?').get(hash(normCode(code))) || null;
  }

  isAdmin(uid) {
    return Boolean(uid && this.db.prepare('select 1 from admins where uid = ?').get(uid));
  }

  // ---------- profile helpers ----------
  getProfileRow(uid) {
    return this.db.prepare('select * from profiles where uid = ?').get(uid) || null;
  }

  lock(uid) {
    const p = this.getProfileRow(uid);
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

  save(p) {
    const user = this.db.prepare('select * from users where id = ?').get(p.uid);
    const level = levelFor(p.xp);
    p.level = level;
    this.db.prepare(
      `update profiles set displayName=?, username=?, avatarInitial=?, frameId=?, coinSkinId=?, coins=?, lifetimeCoins=?,
        weeklyCoins=?, dailyCoins=?, dayKey=?, weekKey=?, dailyTaps=?, energy=?, energyAt=?, tapTokens=?, tokensAt=?,
        maxEnergy=?, energyRate=?, tapPower=?, multiplier=?, multiplierUntil=?, autoRechargeUntil=?, level=?, xp=?, streak=?,
        lastDailyClaim=?, totalTaps=?, referredBy=?, referralPaid=?, referralCount=?, clanId=?, clanName=?, quizzesCreated=?,
        quizzesTaken=?, bestQuizPercent=?, achievementsCount=?, bidCount=?, boostLevels=?, inventory=?, achievements=?
       where uid=?`,
    ).run(
      p.displayName, p.username, p.avatarInitial, p.frameId, p.coinSkinId, p.coins, p.lifetimeCoins,
      p.weeklyCoins, p.dailyCoins, p.dayKey, p.weekKey, p.dailyTaps, p.energy, p.energyAt, p.tapTokens, p.tokensAt,
      p.maxEnergy, p.energyRate, p.tapPower, p.multiplier, p.multiplierUntil, p.autoRechargeUntil, p.level, p.xp, p.streak,
      p.lastDailyClaim, p.totalTaps, p.referredBy, p.referralPaid, p.referralCount, p.clanId, p.clanName, p.quizzesCreated,
      p.quizzesTaken, p.bestQuizPercent, p.achievementsCount, p.bidCount, JSON.stringify(p.boostLevels), JSON.stringify(p.inventory), JSON.stringify(p.achievements),
      p.uid,
    );
    p.level = level;
    return profileOut(this.getProfileRow(p.uid), user);
  }

  earn(p, amt, type, note) {
    p.coins += amt;
    p.lifetimeCoins += amt;
    p.dailyCoins += amt;
    p.weeklyCoins += amt;
    if (p.clanId) {
      this.db.prepare('update clans set totalCoins = totalCoins + ?, weeklyCoins = weeklyCoins + ? where id = ?').run(amt, amt, p.clanId);
      this.db.prepare('update clan_members set contribution = contribution + ? where uid = ?').run(amt, p.uid);
    }
    if (type) {
      this.db.prepare('insert into transactions(userId, type, amount, balanceAfter, note, createdAt) values (?,?,?,?,?,?)').run(
        p.uid, type, amt, p.coins, String(note || '').slice(0, 140), iso(),
      );
    }
  }

  spend(p, amt, type, note) {
    if (p.coins < amt) throw fail('Coin balansingiz yetarli emas.');
    p.coins -= amt;
    this.db.prepare('insert into transactions(userId, type, amount, balanceAfter, note, createdAt) values (?,?,?,?,?,?)').run(
      p.uid, type, -amt, p.coins, String(note || '').slice(0, 140), iso(),
    );
  }

  achieve(p) {
    for (const [id, title, reward, check] of ACHIEVEMENTS) {
      if (check(p) && !p.achievements.includes(id)) {
        p.achievements.push(id);
        p.achievementsCount = p.achievements.length;
        p.xp += 100;
        this.earn(p, reward, 'bonus', 'Yutuq: ' + title);
      }
    }
  }

  // ---------- RPC: ilova chaqiradigan funksiyalar ----------
  ensureProfile(uid, args = {}) {
    const p = this.lock(uid);
    return this.save(p);
  }

  tap(uid, { p_taps = 0, p_key } = {}) {
    const key = String(p_key || '').slice(0, 64);
    if (!key) throw fail('Bosish kaliti yo‘q.');
    const p = this.lock(uid);
    const inserted = this.db.prepare('insert or ignore into tap_batches(userId, key) values (?,?)').run(uid, key);
    if (!inserted.changes) return this.save(p);
    const n = Math.max(0, Math.min(Math.floor(Number(p_taps) || 0), Math.floor(p.tapTokens), Math.floor(p.energy)));
    if (n === 0) return this.save(p);
    const mult = p.multiplierUntil > now() ? p.multiplier : 1;
    p.tapTokens -= n;
    p.energy -= n;
    p.totalTaps += n;
    p.dailyTaps += n;
    p.xp += n;
    this.earn(p, n * p.tapPower * mult, '', '');
    if (p.referredBy && !p.referralPaid && p.totalTaps >= 100) {
      p.referralPaid = 1;
      const bonus = this.db.prepare("select referralBonus from settings where id='platform'").get()?.referralBonus ?? 1500;
      const r = this.getProfileRow(p.referredBy);
      if (r) {
        parseProfileRow(r);
        const t = now();
        if (r.dayKey !== today(t)) { r.dayKey = today(t); r.dailyCoins = 0; r.dailyTaps = 0; }
        if (r.weekKey !== weekKey(t)) { r.weekKey = weekKey(t); r.weeklyCoins = 0; }
        r.referralCount += 1;
        this.earn(r, bonus, 'referral', 'Do‘st faollashdi: ' + p.displayName);
        this.achieve(r);
        this.save(r);
      } else {
        p.referralPaid = 0;
      }
    }
    this.achieve(p);
    return this.save(p);
  }

  claimDaily(uid) {
    const p = this.lock(uid);
    const t = now();
    if (p.lastDailyClaim === today(t)) throw fail('Bugungi kunlik bonus allaqachon olingan.');
    p.streak = p.lastDailyClaim === yesterday(t) ? p.streak + 1 : 1;
    const base = this.db.prepare("select dailyBonusBase from settings where id='platform'").get()?.dailyBonusBase ?? 500;
    const reward = base + Math.min(p.streak - 1, 6) * 200;
    p.lastDailyClaim = today(t);
    p.xp += 50;
    this.earn(p, reward, 'daily', 'Kunlik bonus (' + p.streak + '-kun)');
    this.achieve(p);
    return this.save(p);
  }

  upgradeBoost(uid, { p_key, p_level } = {}) {
    const meta = {
      multitap: [250, 20, false], energyLimit: [300, 15, false], energyRecovery: [450, 12, false],
      autoRecharge: [600, 99, true], tempMultiplier: [900, 99, true], specialBoost: [2400, 99, true],
    }[p_key];
    if (!meta) throw fail('Noma’lum boost.');
    const [base, maxl, timed] = meta;
    const p = this.lock(uid);
    const lvl = Number(p.boostLevels[p_key] || 0);
    if (lvl !== Number(p_level)) throw fail('Daraja o‘zgargan, qayta urinib ko‘ring.');
    if (lvl >= maxl) throw fail('Bu boost maksimal darajaga yetgan.');
    const cost = timed ? Math.round(base * (1 + Math.min(lvl, 5) * 0.15)) : Math.round(base * Math.pow(1.65, lvl));
    this.spend(p, cost, 'boost', p_key + ' boost');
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

  claimedTasks(uid) {
    const rows = this.db.prepare(
      `select c.taskId, t.category from task_completions c join tasks t on t.id = c.taskId where c.userId = ?`,
    ).all(uid);
    return rows
      .filter((r) => this.db.prepare('select 1 from task_completions where userId = ? and taskId = ? and period = ?').get(uid, r.taskId, periodOf(r.category)))
      .map((r) => r.taskId);
  }

  claimTask(uid, { p_id } = {}) {
    const p = this.lock(uid);
    const t = this.db.prepare('select * from tasks where id = ? and active = 1').get(p_id);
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
    const ins = this.db.prepare('insert or ignore into task_completions(userId, taskId, period) values (?,?,?)').run(uid, t.id, per);
    if (!ins.changes) throw fail('Bu vazifa mukofoti allaqachon olingan.');
    p.xp += 60;
    this.earn(p, t.reward, 'task', 'Vazifa: ' + t.title);
    this.achieve(p);
    return this.save(p);
  }

  redeemPromo(uid, { p_code } = {}) {
    const p = this.lock(uid);
    const code = String(p_code || '').toUpperCase().trim();
    const c = this.db.prepare('select * from promo_codes where code = ?').get(code);
    if (!c) throw fail('Bunday promo-kod topilmadi.');
    if (!c.active || c.expiresAt < now() || c.usedCount >= c.maxUses) throw fail('Promo-kod muddati tugagan yoki limit to‘lgan.');
    const ins = this.db.prepare('insert or ignore into promo_redemptions(userId, code) values (?,?)').run(uid, c.code);
    if (!ins.changes) throw fail('Siz bu promo-koddan foydalangansiz.');
    this.db.prepare('update promo_codes set usedCount = usedCount + 1 where code = ?').run(c.code);
    this.earn(p, c.reward, 'promo', 'Promo-kod: ' + c.code);
    return this.save(p);
  }

  applyReferral(uid, { p_code } = {}) {
    const p = this.lock(uid);
    if (p.referredBy !== '') throw fail('Siz allaqachon referral koddan foydalangansiz.');
    if (p.totalTaps >= 100) throw fail('Referral kod faqat yangi foydalanuvchilar uchun.');
    const r = this.db.prepare('select * from profiles where referralCode = ?').get(String(p_code || '').toUpperCase().trim());
    if (!r) throw fail('Bunday referral kod topilmadi.');
    if (r.uid === p.uid || r.referredBy === p.uid) throw fail('Bu kodni ishlata olmaysiz.');
    const bonus = this.db.prepare("select referralBonus from settings where id='platform'").get()?.referralBonus ?? 1500;
    this.db.prepare('insert into referrals(referredUid, referrerUid, referredName, bonusCoins, createdAt) values (?,?,?,?,?)').run(
      p.uid, r.uid, p.displayName, bonus, iso(),
    );
    p.referredBy = r.uid;
    this.earn(p, Math.floor(bonus / 2), 'referral', 'Taklif bonusi (' + r.displayName + ')');
    return this.save(p);
  }

  updateProfile(uid, { p_name, p_username, p_skin, p_frame } = {}) {
    const p = this.lock(uid);
    if (typeof p_name === 'string' && p_name.trim() !== '') {
      const user = this.db.prepare('select * from users where id = ?').get(uid);
      p.displayName = p_name.trim().slice(0, 48);
      p.avatarInitial = p.displayName.slice(0, 1).toUpperCase();
      // nickname birinchi marta tanlanganda username ham shu nomdan olinadi
      if (user && !user.hasNickname && p.username === 'player') {
        p.username = sanitizeUsername(p_name) || 'player';
      }
      this.db.prepare('update users set hasNickname = 1 where id = ?').run(uid);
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

  buyItem(uid, { p_id, p_contact = '' } = {}) {
    const p = this.lock(uid);
    const m = this.db.prepare('select * from market_items where id = ? and active = 1').get(p_id);
    if (!m) throw fail('Mahsulot topilmadi.');
    const real = m.kind === 'reward';
    const contact = String(p_contact || '').trim();
    if (real && contact.length < 3) throw fail('Aloqa ma’lumotini kiriting.');
    if (real && m.stock <= 0) throw fail('Bu sovg‘a tugagan.');
    if (!real && p.inventory.includes(m.id)) throw fail('Bu buyum sizda bor.');
    this.spend(p, m.price, real ? 'reward_claim' : 'market_buy', m.title);
    if (real) {
      this.db.prepare('update market_items set stock = stock - 1 where id = ?').run(m.id);
    } else {
      p.inventory.push(m.id);
      if (m.id === 'skin_obsidian_gold') p.coinSkinId = 'obsidian_gold';
      else if (m.id === 'skin_platinum') p.coinSkinId = 'platinum_silver';
      else if (m.id === 'frame_gold_halo') p.frameId = 'gold_halo';
      else if (m.id === 'frame_obsidian_crest') p.frameId = 'obsidian_crest';
    }
    const t = iso();
    this.db.prepare(
      `insert into orders(id, buyerUid, buyerName, itemType, itemId, itemTitle, price, status, contactInfo, note, createdAt, updatedAt)
       values (?,?,?,?,?,?,?,?,?,?,?,?)`,
    ).run(
      randomUUID(), p.uid, p.displayName, real ? 'reward' : 'virtual', m.id, m.title, m.price,
      real ? 'pending' : 'completed', contact.slice(0, 160), real ? 'Admin tasdig‘i kutilmoqda' : '', t, t,
    );
    return this.save(p);
  }

  orderService(uid, { p_id, p_contact, p_note = '' } = {}) {
    const p = this.lock(uid);
    const s = this.db.prepare('select * from services where id = ? and active = 1').get(p_id);
    if (!s) throw fail('Xizmat topilmadi.');
    const contact = String(p_contact || '').trim();
    if (contact.length < 3) throw fail('Bog‘lanish uchun Telegram yoki telefon kiriting.');
    this.spend(p, s.price, 'service_order', 'Xizmat: ' + s.title);
    const t = iso();
    this.db.prepare(
      `insert into orders(id, buyerUid, buyerName, itemType, itemId, itemTitle, price, status, contactInfo, note, createdAt, updatedAt)
       values (?,?,?,?,?,?,?,?,?,?,?,?)`,
    ).run(randomUUID(), p.uid, p.displayName, 'service', s.id, s.title, s.price, 'pending', contact.slice(0, 160), String(p_note || '').slice(0, 300), t, t);
    return this.save(p);
  }

  placeBid(uid, { p_auction, p_amount } = {}) {
    const a = this.db.prepare('select * from auctions where id = ?').get(p_auction);
    if (!a) throw fail('Lot topilmadi.');
    const p = this.lock(uid);
    if (a.status !== 'live' || a.endsAt <= now()) throw fail('Auksion muddati tugagan.');
    const amount = Math.floor(Number(p_amount));
    if (!Number.isFinite(amount)) throw fail('Taklif noto‘g‘ri.');
    const need = a.bidCount === 0 ? a.startPrice : a.currentBid + a.minStep;
    if (amount < need) throw fail('Minimal taklif: ' + need + ' coin');
    if (a.highestBidderUid === p.uid) {
      p.coins += a.currentBid;
    } else if (a.highestBidderUid) {
      const prev = this.getProfileRow(a.highestBidderUid);
      if (prev) {
        this.db.prepare('update profiles set coins = coins + ? where uid = ?').run(a.currentBid, prev.uid);
        this.db.prepare('insert into transactions(userId, type, amount, balanceAfter, note, createdAt) values (?,?,?,?,?,?)').run(
          prev.uid, 'auction_refund', a.currentBid, prev.coins + a.currentBid, ('Qaytarildi: ' + a.title).slice(0, 140), iso(),
        );
      }
    }
    if (a.highestBidderUid === p.uid) {
      this.db.prepare('insert into transactions(userId, type, amount, balanceAfter, note, createdAt) values (?,?,?,?,?,?)').run(
        p.uid, 'auction_refund', a.currentBid, p.coins, 'Oldingi taklifingiz qaytdi', iso(),
      );
    }
    this.spend(p, amount, 'auction_bid', 'Auksion: ' + a.title);
    this.db.prepare('update auctions set currentBid = ?, bidCount = bidCount + 1, highestBidderUid = ?, highestBidderName = ? where id = ?').run(
      amount, p.uid, p.displayName, a.id,
    );
    p.bidCount += 1;
    this.achieve(p);
    return this.save(p);
  }

  createQuiz(uid, { p_title, p_season, p_questions } = {}) {
    const p = this.lock(uid);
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
    const countToday = this.db.prepare('select count(*) as c from quizzes where creatorUid = ? and createdAt > ?').get(uid, dayAgo).c;
    const rewarded = countToday < 3;
    const id = randomUUID();
    this.db.prepare(
      'insert into quizzes(id, creatorUid, creatorName, title, season, questionCount, questions, active, createdAt) values (?,?,?,?,?,?,?,1,?)',
    ).run(id, uid, p.displayName, title.slice(0, 90), p_season, n, JSON.stringify(p_questions), iso());
    p.quizzesCreated += 1;
    p.xp += 75;
    if (rewarded) this.earn(p, 300, 'quiz', 'Friend Quiz yaratildi');
    this.achieve(p);
    const quiz = this.quizOut(this.db.prepare('select * from quizzes where id = ?').get(id));
    return { quiz, profile: this.save(p), rewarded };
  }

  submitQuiz(uid, { p_quiz, p_answers } = {}) {
    const q = this.db.prepare('select * from quizzes where id = ? and active = 1').get(p_quiz);
    if (!q) throw fail('Test topilmadi.');
    const p = this.lock(uid);
    if (!Array.isArray(p_answers) || p_answers.length !== q.questionCount) throw fail('Javoblar to‘liq emas.');
    const questions = JSON.parse(q.questions);
    let ok = 0;
    questions.forEach((question, i) => {
      if (Number(question.correctIndex) === Number(p_answers[i])) ok += 1;
    });
    const pct = Math.round((ok * 100) / q.questionCount);
    const verdict = pct <= 20 ? 'Seni hali yaxshi tanimaydi.' : pct <= 40 ? 'Seni biroz taniydi.' : pct <= 60 ? 'Yomon emas!'
      : pct <= 80 ? 'Seni yaxshi biladi.' : 'Haqiqiy yaqin inson!';
    const prevAttempt = this.db.prepare('select 1 from quiz_attempts where quizId = ? and takerUid = ?').get(q.id, uid);
    const first = q.creatorUid !== uid && !prevAttempt;
    this.db.prepare(
      `insert into quiz_attempts(quizId, takerUid, takerName, correctCount, wrongCount, totalQuestions, percent, verdict, season, createdAt)
       values (?,?,?,?,?,?,?,?,?,?)`,
    ).run(q.id, uid, p.displayName, ok, q.questionCount - ok, q.questionCount, pct, verdict, q.season, iso());
    const avg = Math.round(((q.avgPercent * q.attemptCount + pct) / (q.attemptCount + 1)));
    this.db.prepare('update quizzes set attemptCount = attemptCount + 1, avgPercent = ? where id = ?').run(avg, q.id);
    let reward = 0;
    if (first) {
      reward = 100 + ok * 25;
      p.quizzesTaken += 1;
      p.bestQuizPercent = Math.max(p.bestQuizPercent, pct);
      p.xp += 40;
      this.earn(p, reward, 'quiz', 'Quiz: ' + q.title);
      this.achieve(p);
    }
    return { profile: this.save(p), reward };
  }

  createClan(uid, { p_name, p_tag, p_desc = '' } = {}) {
    const p = this.lock(uid);
    if (p.clanId !== '') throw fail('Avval joriy klandan chiqing.');
    const name = String(p_name || '').trim();
    const tag = String(p_tag || '').trim();
    if (name.length < 2 || tag.length < 2) throw fail('Klan nomi va tegini kiriting.');
    const cleanTag = tag.toUpperCase().slice(0, 8);
    if (this.db.prepare('select 1 from clans where tag = ?').get(cleanTag)) throw fail('Bu teg band.');
    const cid = randomUUID();
    this.db.prepare(
      `insert into clans(id, name, tag, description, ownerUid, ownerName, memberCount, totalCoins, weeklyCoins, createdAt)
       values (?,?,?,?,?,?,1,?,0,?)`,
    ).run(cid, name.slice(0, 48), cleanTag, String(p_desc || '').trim().slice(0, 220) || 'QAZNA faol jamoasi.', uid, p.displayName, p.lifetimeCoins, iso());
    this.db.prepare('insert into clan_members(clanId, uid, displayName, role, contribution, joinedAt) values (?,?,?,?,?,?)').run(
      cid, uid, p.displayName, 'leader', p.lifetimeCoins, iso(),
    );
    p.clanId = cid;
    p.clanName = name.slice(0, 48);
    this.achieve(p);
    return this.save(p);
  }

  joinClan(uid, { p_id } = {}) {
    const c = this.db.prepare('select * from clans where id = ?').get(p_id);
    if (!c) throw fail('Klan topilmadi.');
    const p = this.lock(uid);
    if (p.clanId !== '') throw fail('Avval joriy klandan chiqing.');
    this.db.prepare('insert into clan_members(clanId, uid, displayName, role, contribution, joinedAt) values (?,?,?,?,?,?)').run(
      c.id, uid, p.displayName, 'member', p.lifetimeCoins, iso(),
    );
    this.db.prepare('update clans set memberCount = memberCount + 1, totalCoins = totalCoins + ? where id = ?').run(p.lifetimeCoins, c.id);
    p.clanId = c.id;
    p.clanName = c.name;
    this.achieve(p);
    return this.save(p);
  }

  leaveClan(uid) {
    const p = this.lock(uid);
    const m = this.db.prepare('select * from clan_members where uid = ?').get(uid);
    if (m) {
      this.db.prepare('delete from clan_members where uid = ?').run(uid);
      this.db.prepare('update clans set memberCount = max(0, memberCount - 1), totalCoins = max(0, totalCoins - ?) where id = ?').run(m.contribution, m.clanId);
      if (m.role === 'leader') {
        const heir = this.db.prepare('select * from clan_members where clanId = ? order by contribution desc limit 1').get(m.clanId);
        if (heir) {
          this.db.prepare("update clan_members set role = 'leader' where uid = ?").run(heir.uid);
          this.db.prepare('update clans set ownerUid = ?, ownerName = ? where id = ?').run(heir.uid, heir.displayName, m.clanId);
        } else {
          this.db.prepare('delete from clans where id = ?').run(m.clanId);
        }
      }
    }
    p.clanId = '';
    p.clanName = '';
    return this.save(p);
  }

  sendClanMessage(uid, { p_text } = {}) {
    const p = this.lock(uid);
    if (p.clanId === '') throw fail('Siz klanda emassiz.');
    const text = String(p_text || '').trim();
    if (!text) throw fail('Xabar bo‘sh.');
    const minuteAgo = new Date(now() - 60000).toISOString();
    const recent = this.db.prepare('select count(*) as c from clan_messages where authorUid = ? and createdAt > ?').get(uid, minuteAgo).c;
    if (recent >= 15) throw fail('Biroz sekinroq yozing.');
    const res = this.db.prepare('insert into clan_messages(clanId, authorUid, authorName, text, createdAt) values (?,?,?,?,?)').run(
      p.clanId, uid, p.displayName, text.slice(0, 320), iso(),
    );
    return this.db.prepare('select * from clan_messages where id = ?').get(Number(res.lastInsertRowid));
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
