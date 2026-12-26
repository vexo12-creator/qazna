// QAZNA — o'z serverimiz: REST API + statik sayt (dist). Supabase kerak emas.
import http from 'node:http';
import { createHmac, timingSafeEqual, randomUUID } from 'node:crypto';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { join, extname, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openDb, tx } from './db.mjs';
import { Store, privateOut, iso, normCode, envGet } from './logic.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');

export function verifyTelegramInitData(initData, botToken, maxAgeSec = 86400) {
  if (!botToken) return { error: 'Telegram bot sozlanmagan (TELEGRAM_BOT_TOKEN yo‘q).', status: 503 };
  if (!initData) return { error: 'Telegram ma’lumoti yo‘q.', status: 400 };
  let params;
  try {
    params = new URLSearchParams(initData);
  } catch {
    return { error: 'Telegram ma’lumoti noto‘g‘ri.', status: 400 };
  }
  const gotHash = params.get('hash') || '';
  params.delete('hash');
  const dataCheck = [...params.entries()]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([k, v]) => `${k}=${v}`)
    .join('\n');
  const secretKey = createHmac('sha256', 'WebAppData').update(botToken).digest();
  const calc = createHmac('sha256', secretKey).update(dataCheck).digest('hex');
  const a = Buffer.from(calc, 'utf8');
  const b = Buffer.from(gotHash, 'utf8');
  if (a.length !== b.length || !timingSafeEqual(a, b)) return { error: 'Telegram imzosi noto‘g‘ri.', status: 401 };
  const authDate = Number(params.get('auth_date') || 0);
  if (!authDate || Math.abs(Date.now() / 1000 - authDate) > maxAgeSec) return { error: 'Telegram sessiyasi eskirgan.', status: 401 };
  let user;
  try {
    user = JSON.parse(params.get('user') || 'null');
  } catch {
    user = null;
  }
  if (!user || !user.id) return { error: 'Telegram foydalanuvchisi yo‘q.', status: 400 };
  return { user };
}

const PUBLIC_READ = new Set(['tasks', 'auctions', 'services', 'market_items', 'quizzes', 'clans', 'clan_members', 'settings', 'profiles']);
const AUTH_TABLES = new Set([
  'private_info', 'transactions', 'orders', 'referrals', 'quiz_attempts', 'clan_messages', 'promo_codes', 'admin_logs',
  'profiles', 'tasks', 'auctions', 'services', 'market_items', 'quizzes', 'clans', 'clan_members', 'settings',
]);
const ADMIN_INSERT = new Set(['tasks', 'auctions', 'promo_codes', 'admin_logs', 'services', 'market_items']);
const ADMIN_UPDATE = new Set(['tasks', 'auctions', 'promo_codes', 'orders', 'settings', 'services', 'market_items']);
const ADMIN_DELETE = new Set(['tasks', 'auctions', 'promo_codes', 'services', 'market_items']);
const ADMIN_UPSERT = new Set(['settings']);
const BOOL_COLS = new Set(['active', 'referredBy', 'referralPaid', 'seeded', 'notificationsEnabled', 'soundEnabled', 'hapticsEnabled']);
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.ico': 'image/x-icon', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2',
};

export function createHandler({ db, distDir = join(ROOT, 'dist') }) {
  const store = new Store(db);
  const columnCache = new Map();
  const columnsOf = (table) => {
    if (!columnCache.has(table)) {
      columnCache.set(table, db.prepare(`PRAGMA table_info("${table}")`).all().map((c) => c.name));
    }
    return columnCache.get(table);
  };

  const send = (res, status, body, headers = {}) => {
    const payload = typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body ?? null);
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers });
    res.end(payload);
  };

  const readBody = (req) =>
    new Promise((resolveBody, reject) => {
      const chunks = [];
      let size = 0;
      req.on('data', (c) => {
        size += c.length;
        if (size > 2 * 1024 * 1024) { reject(Object.assign(new Error('So‘rov juda katta.'), { status: 413 })); req.destroy(); return; }
        chunks.push(c);
      });
      req.on('end', () => {
        if (!chunks.length) return resolveBody({});
        try {
          resolveBody(JSON.parse(Buffer.concat(chunks).toString('utf8')));
        } catch {
          reject(Object.assign(new Error('JSON noto‘g‘ri.'), { status: 400 }));
        }
      });
      req.on('error', reject);
    });

  const authOf = (req) => {
    const h = req.headers.authorization || '';
    const token = h.startsWith('Bearer ') ? h.slice(7).trim() : '';
    const user = store.userByToken(token);
    return { token, user };
  };

  const requireAuth = (req) => {
    const { token, user } = authOf(req);
    if (!user) throw Object.assign(new Error('Avval QAZNA hisobiga kiring.'), { status: 401 });
    return { token, user };
  };

  const dbScope = (table, user) => {
    if (PUBLIC_READ.has(table) && table !== 'profiles') return { sql: '', params: [] };
    if (table === 'profiles') return { sql: '', params: [] };
    if (!AUTH_TABLES.has(table)) throw Object.assign(new Error('Jadval mavjud emas.'), { status: 404 });
    if (!user) return { deny: true };
    const uid = user.id;
    if (store.isAdmin(uid)) return { sql: '', params: [] };
    if (table === 'private_info' || table === 'transactions') return { sql: 'uid_scope = ?', params: [uid], map: table === 'transactions' ? ['userId'] : ['uid'] };
    if (table === 'orders') return { sql: 'buyerUid = ?', params: [uid] };
    if (table === 'referrals') return { sql: '(referrerUid = ? or referredUid = ?)', params: [uid, uid] };
    if (table === 'quiz_attempts') return { sql: '(takerUid = ? or quizId in (select id from quizzes where creatorUid = ?))', params: [uid, uid] };
    if (table === 'clan_messages') return { sql: 'clanId in (select clanId from clan_members where uid = ?)', params: [uid] };
    return { deny: true };
  };

  const listRows = (table, search, user) => {
    if (!AUTH_TABLES.has(table)) throw Object.assign(new Error('Jadval mavjud emas.'), { status: 404 });
    const cols = columnsOf(table);
    const scope = dbScope(table, user);
    if (scope.deny) return { rows: [], count: 0 };
    const where = [];
    const params = [];
    let scopeSql = scope.sql;
    if (scope.map) scopeSql = scopeSql.replace('uid_scope', `"${scope.map[0]}"`);
    if (scopeSql) { where.push(`(${scopeSql})`); params.push(...scope.params); }
    for (const [k, v] of search.entries()) {
      if (!k.startsWith('eq.')) continue;
      const col = k.slice(3);
      if (!cols.includes(col)) continue;
      where.push(`"${col}" = ?`);
      params.push(BOOL_COLS.has(col) && (v === 'true' || v === 'false') ? (v === 'true' ? 1 : 0) : v);
    }
    const order = search.get('order');
    let orderSql = '';
    if (order) {
      const [col, dir] = order.split('.');
      if (cols.includes(col)) orderSql = ` order by "${col}" ${dir === 'desc' ? 'desc' : 'asc'}`;
    }
    const limitRaw = Number(search.get('limit') || 0);
    const limit = Number.isFinite(limitRaw) && limitRaw > 0 ? Math.min(200, Math.floor(limitRaw)) : '';
    const whereSql = where.length ? ` where ${where.join(' and ')}` : '';
    if (search.get('head') === '1' || search.get('count') === '1') {
      const count = db.prepare(`select count(*) as c from "${table}"${whereSql}`).get(...params).c;
      return { rows: [], count };
    }
    let rows = db.prepare(`select * from "${table}"${whereSql}${orderSql}${limit ? ` limit ${limit}` : ''}`).all(...params).map((r) => ({ ...r }));
    if (table === 'quizzes') rows = rows.map((r) => ({ ...r, active: Boolean(r.active), questions: JSON.parse(r.questions) }));
    if (table === 'private_info') rows = rows.map((r) => privateOut(r));
    return { rows, count: null };
  };

  const cleanValue = (col, value) => {
    if (value === undefined) return undefined;
    if (value === null) return null;
    if (BOOL_COLS.has(col)) return typeof value === 'boolean' ? (value ? 1 : 0) : value ? 1 : 0;
    if (typeof value === 'boolean') return value ? 1 : 0;
    if (typeof value === 'object') return JSON.stringify(value);
    return value;
  };

  const insertRow = (table, raw, user) => {
    if (!ADMIN_INSERT.has(table)) throw Object.assign(new Error('Bu amal taqiqlangan.'), { status: 403 });
    if (!store.isAdmin(user.id)) throw Object.assign(new Error('Faqat administrator uchun.'), { status: 403 });
    const cols = columnsOf(table);
    const row = { ...raw };
    const t = iso();
    if (table === 'tasks') {
      row.id = row.id || randomUUID();
      row.createdAt = row.createdAt || t;
      row.active = row.active ?? 1;
      row.sortOrder = row.sortOrder ?? 0;
    } else if (table === 'auctions') {
      row.id = row.id || randomUUID();
      row.createdAt = row.createdAt || t;
      row.bidCount = row.bidCount ?? 0;
      row.status = row.status || 'live';
      if (!row.minStep) row.minStep = Math.max(100, Math.round(row.startPrice * 0.05));
      if (!row.currentBid) row.currentBid = row.startPrice;
    } else if (table === 'promo_codes') {
      row.usedCount = row.usedCount ?? 0;
      row.active = row.active ?? 1;
      row.createdAt = row.createdAt || t;
    } else if (table === 'admin_logs') {
      row.adminUid = user.id;
      row.createdAt = row.createdAt || t;
      row.adminEmail = row.adminEmail || '';
    } else {
      row.createdAt = row.createdAt || t;
    }
    const keys = Object.keys(row).filter((k) => cols.includes(k));
    if (!keys.length) throw Object.assign(new Error('Bo‘sh yozuv.'), { status: 400 });
    let insertRes;
    try {
      insertRes = db.prepare(`insert into "${table}" (${keys.map((k) => `"${k}"`).join(',')}) values (${keys.map(() => '?').join(',')})`).run(
        ...keys.map((k) => cleanValue(k, row[k])),
      );
    } catch (e) {
      throw Object.assign(new Error('Yozib bo‘lmadi: ' + e.message), { status: 400 });
    }
    const idCol = cols.includes('id') ? 'id' : keys[0];
    const idVal = row[idCol] ?? Number(insertRes.lastInsertRowid);
    return db.prepare(`select * from "${table}" where "${idCol}" = ?`).get(idVal);
  };

  const updateRow = (table, id, raw, user) => {
    const cols = columnsOf(table);
    if (table === 'private_info') {
      if (!user) throw Object.assign(new Error('Avval kiring.'), { status: 401 });
      const own = db.prepare('select * from private_info where uid = ?').get(user.id);
      if (!own || own.uid !== id) throw Object.assign(new Error('Ruxsat yo‘q.'), { status: 403 });
      const allowed = ['notificationsEnabled', 'soundEnabled', 'hapticsEnabled'];
      const keys = allowed.filter((k) => raw[k] !== undefined);
      if (keys.length) {
        db.prepare(`update private_info set ${keys.map((k) => `"${k}" = ?`).join(', ')} where uid = ?`).run(
          ...keys.map((k) => cleanValue(k, raw[k])), id,
        );
      }
      return privateOut(db.prepare('select * from private_info where uid = ?').get(id));
    }
    if (!ADMIN_UPDATE.has(table)) throw Object.assign(new Error('Bu amal taqiqlangan.'), { status: 403 });
    if (!store.isAdmin(user.id)) throw Object.assign(new Error('Faqat administrator uchun.'), { status: 403 });
    const old = db.prepare(`select * from "${table}" where id = ?`).get(id);
    if (!old) throw Object.assign(new Error('Yozuv topilmadi.'), { status: 404 });
    if (table === 'orders') {
      if ((old.status === 'cancelled' || old.status === 'completed') && raw.status && raw.status !== old.status) {
        throw Object.assign(new Error('Yakunlangan buyurtma o‘zgartirilmaydi.'), { status: 400 });
      }
      if (raw.status === 'cancelled' && old.status !== 'cancelled') {
        db.prepare('update profiles set coins = coins + ? where uid = ?').run(old.price, old.buyerUid);
        if (old.itemType === 'reward') db.prepare('update market_items set stock = stock + 1 where id = ?').run(old.itemId);
      }
      raw = { ...raw, updatedAt: iso() };
    }
    if (table === 'auctions') {
      if (old.status === 'live' && raw.status === 'cancelled' && old.highestBidderUid) {
        db.prepare('update profiles set coins = coins + ? where uid = ?').run(old.currentBid, old.highestBidderUid);
      }
    }
    const keys = Object.keys(raw).filter((k) => cols.includes(k) && k !== 'id' && k !== 'uid');
    if (!keys.length) return old;
    db.prepare(`update "${table}" set ${keys.map((k) => `"${k}" = ?`).join(', ')} where id = ?`).run(
      ...keys.map((k) => cleanValue(k, raw[k])), id,
    );
    return db.prepare(`select * from "${table}" where id = ?`).get(id);
  };

  const upsertRow = (table, raw, user) => {
    if (!ADMIN_UPSERT.has(table)) throw Object.assign(new Error('Bu amal taqiqlangan.'), { status: 403 });
    if (!store.isAdmin(user.id)) throw Object.assign(new Error('Faqat administrator uchun.'), { status: 403 });
    if (!raw.id) throw Object.assign(new Error('id kerak.'), { status: 400 });
    const cols = columnsOf(table);
    const keys = Object.keys(raw).filter((k) => cols.includes(k));
    const exist = db.prepare(`select * from "${table}" where id = ?`).get(raw.id);
    const values = { ...raw, updatedAt: iso() };
    if (exist) {
      const updKeys = keys.filter((k) => k !== 'id');
      db.prepare(`update "${table}" set ${updKeys.map((k) => `"${k}" = ?`).join(', ')} where id = ?`).run(
        ...updKeys.map((k) => cleanValue(k, values[k])), raw.id,
      );
    } else {
      db.prepare(`insert into "${table}" (${keys.map((k) => `"${k}"`).join(',')}) values (${keys.map(() => '?').join(',')})`).run(
        ...keys.map((k) => cleanValue(k, values[k])),
      );
    }
    return db.prepare(`select * from "${table}" where id = ?`).get(raw.id);
  };

  const deleteRow = (table, id, user) => {
    if (!ADMIN_DELETE.has(table)) throw Object.assign(new Error('Bu amal taqiqlangan.'), { status: 403 });
    if (!store.isAdmin(user.id)) throw Object.assign(new Error('Faqat administrator uchun.'), { status: 403 });
    const old = db.prepare(`select * from "${table}" where id = ?`).get(id);
    if (!old) return { ok: true };
    if (table === 'auctions' && old.status === 'live' && old.highestBidderUid) {
      db.prepare('update profiles set coins = coins + ? where uid = ?').run(old.currentBid, old.highestBidderUid);
    }
    db.prepare(`delete from "${table}" where id = ?`).run(id);
    return { ok: true };
  };

  const handlers = {
    'GET /api/health': () => ({ ok: true, time: iso() }),

    'POST /api/auth/guest': () => {
      const userId = store.createUser({});
      const token = store.createSession(userId);
      const user = db.prepare('select * from users where id = ?').get(userId);
      return store.sessionPayload(user, token);
    },

    'POST /api/auth/telegram': (req, body) => {
      const verified = verifyTelegramInitData(String(body.initData || ''), envGet('TELEGRAM_BOT_TOKEN'));
      if (verified.error) throw Object.assign(new Error(verified.error), { status: verified.status });
      const tg = verified.user;
      const tgId = String(tg.id);
      let user = store.userByTelegramId(tgId);
      if (!user) {
        const name = [tg.first_name, tg.last_name].filter(Boolean).join(' ') || tg.username || 'Telegram user';
        const id = store.createUser({ telegramId: tgId, name, username: tg.username || 'tg' + tgId, hasNickname: true });
        user = db.prepare('select * from users where id = ?').get(id);
      }
      store.ensureAdminFromEnv(user);
      const token = store.createSession(user.id);
      return store.sessionPayload(user, token);
    },

    'GET /api/me': (req) => {
      const { user } = requireAuth(req);
      return store.sessionPayload(user, '');
    },

    'POST /api/auth/logout': (req) => {
      const { token } = authOf(req);
      if (token) store.revokeToken(token);
      return { ok: true };
    },

    'POST /api/auth/recovery-code': (req) => {
      const { user } = requireAuth(req);
      const code = store.setRecoveryCode(user.id);
      return { code };
    },

    'POST /api/auth/recover': (req, body) => {
      const code = normCode(body.code);
      if (code.length < 30 || code.length > 60) throw Object.assign(new Error('Recovery Code noto‘g‘ri.'), { status: 400 });
      const user = store.userByRecoveryCode(code);
      if (!user) throw Object.assign(new Error('Recovery Code noto‘g‘ri yoki bekor qilingan.'), { status: 401 });
      store.revokeAllSessions(user.id);
      const token = store.createSession(user.id);
      return store.sessionPayload(user, token);
    },

    'PATCH /api/me/private': (req, body) => {
      const { user } = requireAuth(req);
      const updates = body.updates || {};
      const allowed = ['notificationsEnabled', 'soundEnabled', 'hapticsEnabled'];
      const keys = allowed.filter((k) => updates[k] !== undefined);
      if (keys.length) {
        db.prepare(`update private_info set ${keys.map((k) => `"${k}" = ?`).join(', ')} where uid = ?`).run(
          ...keys.map((k) => (updates[k] ? 1 : 0)), user.id,
        );
      }
      return privateOut(db.prepare('select * from private_info where uid = ?').get(user.id));
    },
  };

  const rpcMap = {
    ensure_profile: (uid, a) => store.ensureProfile(uid, a),
    is_admin: (uid) => store.isAdmin(uid),
    claimed_tasks: (uid) => store.claimedTasks(uid),
    tap: (uid, a) => store.tap(uid, a),
    claim_daily: (uid) => store.claimDaily(uid),
    upgrade_boost: (uid, a) => store.upgradeBoost(uid, a),
    claim_task: (uid, a) => store.claimTask(uid, a),
    redeem_promo: (uid, a) => store.redeemPromo(uid, a),
    apply_referral: (uid, a) => store.applyReferral(uid, a),
    update_profile: (uid, a) => store.updateProfile(uid, a),
    buy_item: (uid, a) => store.buyItem(uid, a),
    order_service: (uid, a) => store.orderService(uid, a),
    place_bid: (uid, a) => store.placeBid(uid, a),
    create_quiz: (uid, a) => store.createQuiz(uid, a),
    submit_quiz: (uid, a) => store.submitQuiz(uid, a),
    create_clan: (uid, a) => store.createClan(uid, a),
    join_clan: (uid, a) => store.joinClan(uid, a),
    leave_clan: (uid) => store.leaveClan(uid),
    send_clan_message: (uid, a) => store.sendClanMessage(uid, a),
  };

  const serveStatic = (req, res, pathname) => {
    let filePath = join(distDir, pathname === '/' ? 'index.html' : pathname);
    if (!resolve(filePath).startsWith(resolve(distDir))) { send(res, 403, { error: 'Taqiqlangan.' }); return true; }
    if (!existsSync(filePath) || statSync(filePath).isDirectory()) filePath = join(distDir, 'index.html');
    if (!existsSync(filePath)) return false;
    const ext = extname(filePath).toLowerCase();
    const data = readFileSync(filePath);
    res.writeHead(200, {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=3600',
    });
    res.end(data);
    return true;
  };

  return async (req, res) => {
    const url = new URL(req.url, 'http://localhost');
    const pathname = url.pathname;
    const method = req.method || 'GET';
    try {
      if (!pathname.startsWith('/api/')) {
        if (method !== 'GET' && method !== 'HEAD') return send(res, 405, { error: 'Method not allowed' });
        if (serveStatic(req, res, pathname)) return;
        return send(res, 404, { error: 'Sahifa topilmadi.' });
      }

      const key = `${method} ${pathname}`;
      if (handlers[key]) {
        const body = method === 'GET' ? {} : await readBody(req);
        const out = tx(db, () => handlers[key](req, body));
        return send(res, 200, out);
      }

      if (pathname.startsWith('/api/rpc/') && method === 'POST') {
        const fn = pathname.slice('/api/rpc/'.length);
        const impl = rpcMap[fn];
        if (!impl) throw Object.assign(new Error('Noma’lum funksiya: ' + fn), { status: 404 });
        const { user } = requireAuth(req);
        const body = await readBody(req);
        const out = tx(db, () => impl(user.id, body || {}));
        if (fn === 'ensure_profile' && !store.isAdmin(user.id)) store.ensureAdminFromEnv(db.prepare('select * from users where id = ?').get(user.id));
        return send(res, 200, out ?? null);
      }

      const dbMatch = pathname.match(/^\/api\/db\/([A-Za-z_][A-Za-z0-9_]*)$/);
      if (dbMatch) {
        const table = dbMatch[1];
        const { user } = authOf(req);
        if (method === 'GET') {
          const out = listRows(table, url.searchParams, user);
          return send(res, 200, out);
        }
        if (method === 'POST') {
          if (!user) throw Object.assign(new Error('Avval kiring.'), { status: 401 });
          const body = await readBody(req);
          const out = tx(db, () => insertRow(table, body, user));
          return send(res, 200, out);
        }
        if (method === 'PUT') {
          if (!user) throw Object.assign(new Error('Avval kiring.'), { status: 401 });
          const body = await readBody(req);
          const out = tx(db, () => upsertRow(table, body, user));
          return send(res, 200, out);
        }
        if (method === 'PATCH') {
          if (!user) throw Object.assign(new Error('Avval kiring.'), { status: 401 });
          const id = url.searchParams.get('eq.id');
          if (!id) throw Object.assign(new Error('id kerak.'), { status: 400 });
          const body = await readBody(req);
          const out = tx(db, () => updateRow(table, id, body, user));
          return send(res, 200, out);
        }
        if (method === 'DELETE') {
          if (!user) throw Object.assign(new Error('Avval kiring.'), { status: 401 });
          const id = url.searchParams.get('eq.id');
          if (!id) throw Object.assign(new Error('id kerak.'), { status: 400 });
          const out = tx(db, () => deleteRow(table, id, user));
          return send(res, 200, out);
        }
        return send(res, 405, { error: 'Method not allowed' });
      }

      return send(res, 404, { error: 'API topilmadi.' });
    } catch (e) {
      const status = Number(e?.status) || 400;
      if (status >= 500) console.error('[api]', method, pathname, e);
      return send(res, status, { error: e?.message || 'Xatolik yuz berdi.' });
    }
  };
}

export function startServer({ port, dbPath, distDir } = {}) {
  // loyiha ildizidagi .env faylini yuklaymiz (agar mavjud bo'lsa); muhitdagi qiymatlar ustun turadi
  try {
    process.loadEnvFile(join(ROOT, '.env'));
  } catch {
    // .env yo'q — muhim emas
  }
  port = port ?? (Number(process.env.PORT) || 8787);
  dbPath = dbPath ?? (process.env.DATABASE_PATH || join(ROOT, 'data', 'qazna.db'));
  const db = openDb(dbPath);
  const handler = createHandler({ db, distDir });
  const server = http.createServer(handler);
  return new Promise((resolveStart) => {
    server.listen(port, '0.0.0.0', () => {
      const addr = server.address();
      resolveStart({ server, db, port: addr.port, url: `http://localhost:${addr.port}` });
    });
  });
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const { url } = await startServer();
  console.log(`QAZNA server: ${url}`);
  console.log(`Telegram bot: ${envGet('TELEGRAM_BOT_TOKEN') ? 'ulangan' : 'sozlanmagan (TELEGRAM_BOT_TOKEN yo‘q)'}`);
}
