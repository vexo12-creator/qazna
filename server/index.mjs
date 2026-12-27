// QAZNA — o'z serverimiz: REST API + statik sayt (dist). Supabase kerak emas.
// Vercel'da api/index.mjs orqali, lokalda node server/index.mjs orqali ishlaydi.
import http from 'node:http';
import { createHmac, timingSafeEqual, randomUUID } from 'node:crypto';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { join, extname, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openDbFromEnv } from './db.mjs';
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
const ADMIN_UPDATE = new Set(['tasks', 'auctions', 'promo_codes', 'orders', 'settings', 'services', 'market_items', 'quizzes']);
const ADMIN_DELETE = new Set(['tasks', 'auctions', 'promo_codes', 'services', 'market_items', 'quizzes']);
const ADMIN_UPSERT = new Set(['settings']);
const BOOL_COLS = new Set(['active', 'referredBy', 'referralPaid', 'seeded', 'notificationsEnabled', 'soundEnabled', 'hapticsEnabled', 'channelGate']);
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.ico': 'image/x-icon', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2',
};

function apiError(msg, status = 400) {
  return Object.assign(new Error(msg), { status });
}

export function createHandler({ db, distDir = join(ROOT, 'dist') }) {
  const columnCache = new Map();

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
        if (size > 3 * 1024 * 1024) { reject(apiError('So‘rov juda katta.', 413)); req.destroy(); return; }
        chunks.push(c);
      });
      req.on('end', () => {
        if (!chunks.length) return resolveBody({});
        try {
          resolveBody(JSON.parse(Buffer.concat(chunks).toString('utf8')));
        } catch {
          reject(apiError('JSON noto‘g‘ri.', 400));
        }
      });
      req.on('error', reject);
    });

  const serveStatic = (req, res, pathname) => {
    let filePath = join(distDir, pathname === '/' ? 'index.html' : pathname);
    if (!resolve(filePath).startsWith(resolve(distDir))) { send(res, 403, { error: 'Taqiqlangan.' }); return true; }
    if (!existsSync(filePath) || statSync(filePath).isDirectory()) filePath = join(distDir, 'index.html');
    if (!existsSync(filePath)) return false;
    const ext = extname(filePath).toLowerCase();
    const data = readFileSync(filePath);
    res.writeHead(200, {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Cache-Control': ext === '.html' || pathname.startsWith('/games/arena/') ? 'no-cache' : 'public, max-age=3600',
    });
    res.end(data);
    return true;
  };

  // Bitta so'rov: barcha baza amallari bitta yozish tranzaksiyasida bajariladi.
  const runApi = async (req, url, pathname, method) => {
    const body = method === 'GET' || method === 'HEAD' ? {} : await readBody(req);
    return db.transaction(async (conn) => {
      const store = new Store(conn);

      const columnsOf = async (table) => {
        if (!columnCache.has(table)) {
          const cols = (await conn.all(`PRAGMA table_info("${table}")`)).map((c) => c.name);
          columnCache.set(table, cols);
        }
        return columnCache.get(table);
      };

      const authOf = async () => {
        const h = req.headers.authorization || '';
        const token = h.startsWith('Bearer ') ? h.slice(7).trim() : '';
        const user = await store.userByToken(token);
        return { token, user };
      };

      const requireAuth = async () => {
        const { token, user } = await authOf();
        if (!user) throw apiError('Avval QAZNA hisobiga kiring.', 401);
        return { token, user };
      };

      const dbScope = async (table, user) => {
        if (PUBLIC_READ.has(table) && table !== 'profiles') return { sql: '', params: [] };
        if (table === 'profiles') return { sql: '', params: [] };
        if (!AUTH_TABLES.has(table)) throw apiError('Jadval mavjud emas.', 404);
        if (!user) return { deny: true };
        const uid = user.id;
        if (await store.isAdmin(uid)) return { sql: '', params: [] };
        if (table === 'private_info' || table === 'transactions') return { sql: 'uid_scope = ?', params: [uid], map: table === 'transactions' ? ['userId'] : ['uid'] };
        if (table === 'orders') return { sql: 'buyerUid = ?', params: [uid] };
        if (table === 'referrals') return { sql: '(referrerUid = ? or referredUid = ?)', params: [uid, uid] };
        if (table === 'quiz_attempts') return { sql: '(takerUid = ? or quizId in (select id from quizzes where creatorUid = ?))', params: [uid, uid] };
        if (table === 'clan_messages') return { sql: 'clanId in (select clanId from clan_members where uid = ?)', params: [uid] };
        return { deny: true };
      };

      const listRows = async (table, search, user) => {
        if (!AUTH_TABLES.has(table)) throw apiError('Jadval mavjud emas.', 404);
        const cols = await columnsOf(table);
        const scope = await dbScope(table, user);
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
          const count = (await conn.get(`select count(*) as c from "${table}"${whereSql}`, ...params)).c;
          return { rows: [], count };
        }
        let rows = await conn.all(`select * from "${table}"${whereSql}${orderSql}${limit ? ` limit ${limit}` : ''}`, ...params);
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

      const insertRow = async (table, raw, user) => {
        if (!ADMIN_INSERT.has(table)) throw apiError('Bu amal taqiqlangan.', 403);
        if (!(await store.isAdmin(user.id))) throw apiError('Faqat administrator uchun.', 403);
        const cols = await columnsOf(table);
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
        if (!keys.length) throw apiError('Bo‘sh yozuv.', 400);
        let insertRes;
        try {
          insertRes = await conn.run(
            `insert into "${table}" (${keys.map((k) => `"${k}"`).join(',')}) values (${keys.map(() => '?').join(',')})`,
            ...keys.map((k) => cleanValue(k, row[k])),
          );
        } catch (e) {
          throw apiError('Yozib bo‘lmadi: ' + e.message, 400);
        }
        const idCol = cols.includes('id') ? 'id' : keys[0];
        const idVal = row[idCol] ?? Number(insertRes.lastInsertRowid);
        return conn.get(`select * from "${table}" where "${idCol}" = ?`, idVal);
      };

      const updateRow = async (table, id, rawIn, user) => {
        let raw = rawIn;
        const cols = await columnsOf(table);
        if (table === 'private_info') {
          if (!user) throw apiError('Avval kiring.', 401);
          const own = await conn.get('select * from private_info where uid = ?', user.id);
          if (!own || own.uid !== id) throw apiError('Ruxsat yo‘q.', 403);
          const allowed = ['notificationsEnabled', 'soundEnabled', 'hapticsEnabled'];
          const keys = allowed.filter((k) => raw[k] !== undefined);
          if (keys.length) {
            await conn.run(`update private_info set ${keys.map((k) => `"${k}" = ?`).join(', ')} where uid = ?`,
              ...keys.map((k) => cleanValue(k, raw[k])), id);
          }
          return privateOut(await conn.get('select * from private_info where uid = ?', id));
        }
        if (!ADMIN_UPDATE.has(table)) throw apiError('Bu amal taqiqlangan.', 403);
        if (!(await store.isAdmin(user.id))) throw apiError('Faqat administrator uchun.', 403);
        const old = await conn.get(`select * from "${table}" where id = ?`, id);
        if (!old) throw apiError('Yozuv topilmadi.', 404);
        if (table === 'orders') {
          if ((old.status === 'cancelled' || old.status === 'completed') && raw.status && raw.status !== old.status) {
            throw apiError('Yakunlangan buyurtma o‘zgartirilmaydi.', 400);
          }
          if (raw.status === 'cancelled' && old.status !== 'cancelled') {
            await conn.run('update profiles set coins = coins + ? where uid = ?', old.price, old.buyerUid);
            if (old.itemType === 'reward') await conn.run('update market_items set stock = stock + 1 where id = ?', old.itemId);
          }
          raw = { ...raw, updatedAt: iso() };
        }
        if (table === 'auctions') {
          if (old.status === 'live' && raw.status === 'cancelled' && old.highestBidderUid) {
            await conn.run('update profiles set coins = coins + ? where uid = ?', old.currentBid, old.highestBidderUid);
          }
        }
        const keys = Object.keys(raw).filter((k) => cols.includes(k) && k !== 'id' && k !== 'uid');
        if (!keys.length) return old;
        await conn.run(`update "${table}" set ${keys.map((k) => `"${k}" = ?`).join(', ')} where id = ?`,
          ...keys.map((k) => cleanValue(k, raw[k])), id);
        return conn.get(`select * from "${table}" where id = ?`, id);
      };

      const upsertRow = async (table, raw, user) => {
        if (!ADMIN_UPSERT.has(table)) throw apiError('Bu amal taqiqlangan.', 403);
        if (!(await store.isAdmin(user.id))) throw apiError('Faqat administrator uchun.', 403);
        if (!raw.id) throw apiError('id kerak.', 400);
        const cols = await columnsOf(table);
        const keys = Object.keys(raw).filter((k) => cols.includes(k));
        const exist = await conn.get(`select * from "${table}" where id = ?`, raw.id);
        const values = { ...raw, updatedAt: iso() };
        if (exist) {
          const updKeys = keys.filter((k) => k !== 'id');
          await conn.run(`update "${table}" set ${updKeys.map((k) => `"${k}" = ?`).join(', ')} where id = ?`,
            ...updKeys.map((k) => cleanValue(k, values[k])), raw.id);
        } else {
          await conn.run(`insert into "${table}" (${keys.map((k) => `"${k}"`).join(',')}) values (${keys.map(() => '?').join(',')})`,
            ...keys.map((k) => cleanValue(k, values[k])));
        }
        return conn.get(`select * from "${table}" where id = ?`, raw.id);
      };

      const deleteRow = async (table, id, user) => {
        if (!ADMIN_DELETE.has(table)) throw apiError('Bu amal taqiqlangan.', 403);
        if (!(await store.isAdmin(user.id))) throw apiError('Faqat administrator uchun.', 403);
        const old = await conn.get(`select * from "${table}" where id = ?`, id);
        if (!old) return { ok: true };
        if (table === 'auctions' && old.status === 'live' && old.highestBidderUid) {
          await conn.run('update profiles set coins = coins + ? where uid = ?', old.currentBid, old.highestBidderUid);
        }
        await conn.run(`delete from "${table}" where id = ?`, id);
        return { ok: true };
      };

      const authHandlers = {
        'GET /api/health': async () => ({ ok: true, time: iso() }),

        'POST /api/auth/guest': async () => {
          const userId = await store.createUser({});
          const token = await store.createSession(userId);
          const user = await conn.get('select * from users where id = ?', userId);
          return store.sessionPayload(user, token);
        },

        'POST /api/auth/telegram': async () => {
          const verified = verifyTelegramInitData(String(body.initData || ''), envGet('TELEGRAM_BOT_TOKEN'));
          if (verified.error) throw apiError(verified.error, verified.status);
          const tg = verified.user;
          const tgId = String(tg.id);
          let user = await store.userByTelegramId(tgId);
          if (!user) {
            const name = [tg.first_name, tg.last_name].filter(Boolean).join(' ') || tg.username || 'Telegram user';
            const id = await store.createUser({ telegramId: tgId, name, username: tg.username || 'tg' + tgId, hasNickname: true });
            user = await conn.get('select * from users where id = ?', id);
          }
          await store.ensureAdminFromEnv(user);
          const token = await store.createSession(user.id);
          return store.sessionPayload(user, token);
        },

        'GET /api/me': async () => {
          const { user } = await requireAuth();
          return store.sessionPayload(user, '');
        },

        'POST /api/auth/logout': async () => {
          const { token } = await authOf();
          if (token) await store.revokeToken(token);
          return { ok: true };
        },

        'POST /api/auth/recovery-code': async () => {
          const { user } = await requireAuth();
          const code = await store.setRecoveryCode(user.id);
          return { code };
        },

        'POST /api/auth/recover': async () => {
          const code = normCode(body.code);
          if (code.length < 30 || code.length > 60) throw apiError('Recovery Code noto‘g‘ri.', 400);
          const user = await store.userByRecoveryCode(code);
          if (!user) throw apiError('Recovery Code noto‘g‘ri yoki bekor qilingan.', 401);
          await store.revokeAllSessions(user.id);
          const token = await store.createSession(user.id);
          return store.sessionPayload(user, token);
        },

        'POST /api/channel/check': async () => {
          const { user } = await requireAuth();
          const s = await conn.get("select * from settings where id='platform'");
          if (!s || !s.channelGate) return { ok: true };
          const username = String(s.channelUsername || '').replace(/^@/, '').trim();
          const url = String(s.channelUrl || '').trim() || (username ? `https://t.me/${username}` : '');
          if (!username || !user.telegramId) return { ok: true };
          const token = envGet('TELEGRAM_BOT_TOKEN');
          if (!token) return { ok: true };
          try {
            const r = await fetch(
              `https://api.telegram.org/bot${token}/getChatMember?chat_id=${encodeURIComponent('@' + username)}&user_id=${encodeURIComponent(user.telegramId)}`,
            );
            const j = await r.json();
            if (!j?.ok) return { ok: true };
            const status = j?.result?.status;
            const member = status === 'creator' || status === 'administrator' || status === 'member' || (status === 'restricted' && Boolean(j.result.is_member));
            return member ? { ok: true } : { ok: false, url, error: 'Siz hali kanalga a’zo emassiz. Avval kanalga qo‘shiling.' };
          } catch {
            return { ok: true };
          }
        },

        'PATCH /api/me/private': async () => {
          const { user } = await requireAuth();
          const updates = body.updates || {};
          const allowed = ['notificationsEnabled', 'soundEnabled', 'hapticsEnabled'];
          const keys = allowed.filter((k) => updates[k] !== undefined);
          if (keys.length) {
            await conn.run(`update private_info set ${keys.map((k) => `"${k}" = ?`).join(', ')} where uid = ?`,
              ...keys.map((k) => (updates[k] ? 1 : 0)), user.id);
          }
          return privateOut(await conn.get('select * from private_info where uid = ?', user.id));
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
        admin_adjust_coins: (uid, a) => store.adminAdjustCoins(uid, a),
        game_buy: (uid, a) => store.gameBuy(uid, a),
        game_reward: (uid, a) => store.gameReward(uid, a),
        arena_create: (uid, a) => store.arenaCreate(uid, a),
        arena_join: (uid, a) => store.arenaJoin(uid, a),
        arena_random: (uid, a) => store.arenaRandom(uid, a),
        arena_state: (uid, a) => store.arenaState(uid, a),
        arena_move: (uid, a) => store.arenaMove(uid, a),
        arena_leave: (uid, a) => store.arenaLeave(uid, a),
        mafia_create: (uid, a) => store.mafiaCreate(uid, a),
        mafia_join: (uid, a) => store.mafiaJoin(uid, a),
        mafia_random: (uid, a) => store.mafiaRandom(uid, a),
        mafia_action: (uid, a) => store.mafiaAction(uid, a),
        mafia_set: (uid, a) => store.mafiaSet(uid, a),
        mafia_poll: (uid, a) => store.mafiaPoll(uid, a),
        mafia_leave: (uid, a) => store.mafiaLeave(uid, a),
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

      const key = `${method} ${pathname}`;
      if (authHandlers[key]) {
        return { status: 200, body: await authHandlers[key]() };
      }

      if (pathname.startsWith('/api/rpc/') && method === 'POST') {
        const fn = pathname.slice('/api/rpc/'.length);
        const impl = rpcMap[fn];
        if (!impl) throw apiError('Noma’lum funksiya: ' + fn, 404);
        const { user } = await requireAuth();
        const out = await impl(user.id, body || {});
        if (fn === 'ensure_profile' && !(await store.isAdmin(user.id))) {
          await store.ensureAdminFromEnv(await conn.get('select * from users where id = ?', user.id));
        }
        return { status: 200, body: out ?? null };
      }

      const dbMatch = pathname.match(/^\/api\/db\/([A-Za-z_][A-Za-z0-9_]*)$/);
      if (dbMatch) {
        const table = dbMatch[1];
        const { user } = await authOf();
        if (method === 'GET') {
          return { status: 200, body: await listRows(table, url.searchParams, user) };
        }
        if (!user) throw apiError('Avval kiring.', 401);
        const id = url.searchParams.get('eq.id');
        if (method === 'POST') return { status: 200, body: await insertRow(table, body, user) };
        if (method === 'PUT') return { status: 200, body: await upsertRow(table, body, user) };
        if (method === 'PATCH') {
          if (!id) throw apiError('id kerak.', 400);
          return { status: 200, body: await updateRow(table, id, body, user) };
        }
        if (method === 'DELETE') {
          if (!id) throw apiError('id kerak.', 400);
          return { status: 200, body: await deleteRow(table, id, user) };
        }
        return { status: 405, body: { error: 'Method not allowed' } };
      }

      return { status: 404, body: { error: 'API topilmadi.' } };
    });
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
      const out = await runApi(req, url, pathname, method);
      return send(res, out.status, out.body);
    } catch (e) {
      const status = Number(e?.status) || 400;
      if (status >= 500) console.error('[api]', method, pathname, e);
      return send(res, status, { error: e?.message || 'Xatolik yuz berdi.' });
    }
  };
}

export async function startServer({ port, dbPath, distDir } = {}) {
  // loyiha ildizidagi .env faylini yuklaymiz (agar mavjud bo'lsa); muhitdagi qiymatlar ustun turadi
  try {
    process.loadEnvFile(join(ROOT, '.env'));
  } catch {
    // .env yo'q — muhim emas
  }
  port = port ?? (Number(process.env.PORT) || 8787);
  const db = dbPath ? await openDbFromEnv(dbPath) : await openDbFromEnv(process.env.DATABASE_PATH || join(ROOT, 'data', 'qazna.db'));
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
  const { url, db } = await startServer();
  console.log(`QAZNA server: ${url}`);
  console.log(`Baza: ${db.url.startsWith('file:') ? 'lokal fayl' : 'Turso bulut'}`);
  console.log(`Telegram bot: ${envGet('TELEGRAM_BOT_TOKEN') ? 'ulangan' : 'sozlanmagan (TELEGRAM_BOT_TOKEN yo‘q)'}`);
}
