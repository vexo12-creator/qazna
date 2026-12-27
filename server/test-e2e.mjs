// QAZNA — to'liq e2e sinov: server + API + asosiy o'yin oqimlari.
// Ishga tushirish: npm test
import { createHmac } from 'node:crypto';
import { rmSync } from 'node:fs';
import { startServer } from './index.mjs';

const BOT_TOKEN = '123456789:TEST_BOT_TOKEN_FOR_E2E';
process.env.TELEGRAM_BOT_TOKEN = BOT_TOKEN;
process.env.TELEGRAM_ADMIN_IDS = '777';

let passed = 0;
const failures = [];
function ok(cond, name) {
  if (cond) {
    passed += 1;
  } else {
    failures.push(name);
    console.error('  ✗ FAIL:', name);
  }
}
function eq(actual, expected, name) {
  if (actual === expected) passed += 1;
  else {
    failures.push(name);
    console.error(`  ✗ FAIL: ${name} — kutilgan ${JSON.stringify(expected)}, olindi ${JSON.stringify(actual)}`);
  }
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function makeInitData(user, authDate = Math.floor(Date.now() / 1000)) {
  const params = new URLSearchParams();
  params.set('auth_date', String(authDate));
  params.set('query_id', 'AAF_test_query');
  params.set('user', JSON.stringify(user));
  const check = [...params.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, v]) => `${k}=${v}`).join('\n');
  const secret = createHmac('sha256', 'WebAppData').update(BOT_TOKEN).digest();
  const hash = createHmac('sha256', secret).update(check).digest('hex');
  params.set('hash', hash);
  return params.toString();
}

const TEST_DB = '/tmp/qazna-test-e2e.db';
for (const f of [TEST_DB, TEST_DB + '-wal', TEST_DB + '-shm']) rmSync(f, { force: true });
const { server, db, url } = await startServer({ port: 0, dbPath: TEST_DB });

async function call(method, path, { token, body } = {}) {
  const res = await fetch(url + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  let data = null;
  try { data = await res.json(); } catch { data = null; }
  return { status: res.status, data };
}
const rpc = (token, fn, args = {}) => call('POST', `/api/rpc/${fn}`, { token, body: args });
const getDb = (token, table, qs = '') => call('GET', `/api/db/${table}${qs ? '?' + qs : ''}`, { token });

try {
  console.log('1) Health va statik sayt');
  eq((await call('GET', '/api/health')).status, 200, 'health 200');
  const html = await fetch(url + '/').then((r) => r.text());
  ok(html.includes('QAZNA') && html.includes('/assets/'), 'statik index.html yuklandi');

  console.log('2) Avtomatik guest akkaunt');
  const gA = await call('POST', '/api/auth/guest', { body: {} });
  eq(gA.status, 200, 'guest yaratildi');
  eq(gA.data.profile.coins, 1000, 'boshlangich 1000 coin');
  eq(gA.data.profile.hasNickname, false, 'yangi guestda nickname yo‘q');
  ok(!!gA.data.token && gA.data.token.length >= 60, 'token berildi');
  const gB = await call('POST', '/api/auth/guest', { body: {} });
  ok(gA.data.profile.uid !== gB.data.profile.uid, 'ikkinchi guest boshqa hisob');
  const A = gA.data;
  const B = gB.data;
  eq((await call('GET', '/api/me')).status, 401, 'tokensiz /api/me 401');
  eq((await call('GET', '/api/me', { token: 'yolgon-token' })).status, 401, 'yolgon token 401');
  eq((await call('GET', '/api/me', { token: A.token })).data.profile.uid, A.profile.uid, '/api/me o‘z profilini qaytardi');

  console.log('3) Nickname tanlash');
  const named = await rpc(A.token, 'update_profile', { p_name: 'Sardor', p_username: 'sardor_uz' });
  eq(named.status, 200, 'update_profile 200');
  eq(named.data.displayName, 'Sardor', 'nickname saqlandi');
  eq(named.data.hasNickname, true, 'hasNickname true');
  eq(named.data.username, 'sardor_uz', 'username saqlandi');
  ok((await getDb(A.token, 'profiles', `eq.uid=${A.profile.uid}&single=1`)).data.rows[0].displayName === 'Sardor', 'boshqa so‘rovda ham nickname saqlangan');

  console.log('4) Bosish (tap) va takroriy kalit himoyasi');
  const key1 = '11111111-1111-1111-1111-111111111111';
  const t1 = await rpc(A.token, 'tap', { p_taps: 30, p_key: key1 });
  eq(t1.status, 200, 'tap 30 200');
  eq(t1.data.coins, 1480, 'tap 30: 1000+30 + birinchi bosish 150 + 1K yutug‘i 300');
  eq(t1.data.totalTaps, 30, 'totalTaps 30');
  ok(t1.data.achievements.includes('first_click') && t1.data.achievements.includes('coins_1k'), 'yutuqlar berildi');
  const t1replay = await rpc(A.token, 'tap', { p_taps: 30, p_key: key1 });
  eq(t1replay.data.coins, 1480, 'takroriy kalit coin qo‘shmadi');
  ok(t1replay.data.totalTaps === 30, 'takroriy kalit totalTaps o‘zgartirmadi');
  const t0 = await rpc(A.token, 'tap', { p_taps: 0, p_key: 'no-taps' });
  eq(t0.status, 200, '0 tap xato bermadi');
  await sleep(1500);
  const t2 = await rpc(A.token, 'tap', { p_taps: 21, p_key: '22222222-2222-2222-2222-222222222222' });
  eq(t2.data.totalTaps, 51, 'jami 51 tap');
  eq(t2.data.coins, 1501, 'jami 1501 coin');
  const tBig = await rpc(A.token, 'tap', { p_taps: 999, p_key: '22222222-2222-2222-2222-222222222223' });
  ok(tBig.data.totalTaps <= 53, 'energiya/token tugagach tap cheklandi');
  const gainedBig = tBig.data.totalTaps - 51;
  eq(tBig.data.coins - t2.data.coins, gainedBig, 'cheklangan tap miqdoricha coin qo‘shildi');
  const baseCoins = tBig.data.coins;

  console.log('5) Kunlik bonus');
  const daily = await rpc(A.token, 'claim_daily', {});
  eq(daily.status, 200, 'claim_daily 200');
  eq(daily.data.coins, baseCoins + 500, 'kunlik bonus +500');
  ok(daily.data.lastDailyClaim.length === 10, 'lastDailyClaim sana');
  const daily2 = await rpc(A.token, 'claim_daily', {});
  eq(daily2.status, 400, 'ikkinchi kunlik bonus rad etildi');

  console.log('6) Promo-kod');
  const promo = await rpc(A.token, 'redeem_promo', { p_code: 'qazna2026' });
  eq(promo.status, 200, 'promo qabul qilindi');
  eq(promo.data.coins, baseCoins + 500 + 2500, 'promo +2500');
  eq((await rpc(A.token, 'redeem_promo', { p_code: 'QAZNA2026' })).status, 400, 'promo qayta ishlatilmadi');
  eq((await rpc(A.token, 'redeem_promo', { p_code: 'YOQ_KOD' })).status, 400, 'yo‘q promo rad etildi');

  console.log('7) Boost va vazifa');
  const boost = await rpc(A.token, 'upgrade_boost', { p_key: 'multitap', p_level: 0 });
  eq(boost.status, 200, 'boost sotib olindi');
  eq(boost.data.tapPower, 2, 'tapPower 2');
  eq(boost.data.boostLevels.multitap, 1, 'boostLevels.multitap 1');
  eq((await rpc(A.token, 'upgrade_boost', { p_key: 'multitap', p_level: 0 })).status, 400, 'eski daraja bilan boost rad etildi');
  const claims = await rpc(A.token, 'claimed_tasks', {});
  ok(Array.isArray(claims.data) && claims.data.length === 0, 'claimed_tasks bo‘sh');
  eq((await rpc(A.token, 'claim_task', { p_id: 'referral_first' })).status, 400, 'bajarilmagan vazifa rad etildi');
  const task = await rpc(A.token, 'claim_task', { p_id: 'daily_taps_50' });
  eq(task.status, 200, 'daily_taps_50 olindi');
  const claims2 = await rpc(A.token, 'claimed_tasks', {});
  eq(claims2.data[0], 'daily_taps_50', 'claimed_tasks yangilandi');
  eq((await rpc(A.token, 'claim_task', { p_id: 'daily_taps_50' })).status, 400, 'bir vazifa qayta olinmadi');

  console.log('8) Bozor (virtual + real sovg‘a)');
  eq((await rpc(A.token, 'update_profile', { p_skin: 'obsidian_gold' })).status, 400, 'sotib olinmagan skin rad etildi');
  const buyFrame = await rpc(A.token, 'buy_item', { p_id: 'frame_gold_halo' });
  eq(buyFrame.status, 200, 'ramka sotib olindi');
  ok(buyFrame.data.inventory.includes('frame_gold_halo'), 'inventarga qo‘shildi');
  eq((await rpc(A.token, 'buy_item', { p_id: 'frame_gold_halo' })).status, 400, 'bir buyum qayta olinmadi');
  eq((await rpc(A.token, 'buy_item', { p_id: 'reward_giftbox', p_contact: '' })).status, 400, 'kontaktsiz sovg‘a rad etildi');
  await db.run('update profiles set coins = 200000 where uid = ?', A.profile.uid);
  const buyReward = await rpc(A.token, 'buy_item', { p_id: 'reward_giftbox', p_contact: '@sardor' });
  eq(buyReward.status, 200, 'real sovg‘a buyurtma qilindi');
  eq(buyReward.data.coins, 200000 - 85000, 'sovg‘a narxi yechildi');
  const ordersA = await getDb(A.token, 'orders', `eq.buyerUid=${A.profile.uid}`);
  eq(ordersA.data.rows.length, 2, 'buyurtmalar (ramka + sovg‘a) o‘z ro‘yxatida');
  ok(ordersA.data.rows.some((o) => o.itemId === 'reward_giftbox' && o.status === 'pending'), 'sovg‘a buyurtmasi pending');
  eq((await getDb(B.token, 'orders', `eq.buyerUid=${A.profile.uid}`)).data.rows.length, 0, 'boshqa guest buyurtmani ko‘rmadi');
  const stockRow = (await getDb(A.token, 'market_items', 'eq.id=reward_giftbox&single=1')).data.rows[0];
  eq(stockRow.stock, 4, 'sovg‘a zapasi 1 ga kamaydi');
  const svc = await rpc(A.token, 'order_service', { p_id: 'srv_ig_promo', p_contact: '@sardor', p_note: 'test' });
  eq(svc.status, 200, 'xizmat buyurtmasi');
  eq(svc.data.coins, 115000 - 8500, 'xizmat narxi yechildi');

  console.log('9) Auksion va qaytarim');
  await db.run('update profiles set coins = 50000 where uid = ?', A.profile.uid);
  await db.run('update profiles set coins = 50000 where uid = ?', B.profile.uid);
  const bidA = await rpc(A.token, 'place_bid', { p_auction: 'lot_giftbox_vault', p_amount: 6000 });
  eq(bidA.status, 200, 'A taklif berdi');
  eq(bidA.data.coins, 44500, 'A dan 6000 yechildi (+500 auksion yutug‘i)');
  eq((await rpc(A.token, 'place_bid', { p_auction: 'lot_giftbox_vault', p_amount: 6100 })).status, 400, 'minimal qadamdan kam taklif rad etildi');
  const bidB = await rpc(B.token, 'place_bid', { p_auction: 'lot_giftbox_vault', p_amount: 7000 });
  eq(bidB.status, 200, 'B taklif berdi');
  const expectedB = 50000 - 7000 + 500; // +500 auksion yutug‘i
  ok(bidB.data.coins >= expectedB && bidB.data.coins <= expectedB + 1200, 'B dan 7000 yechildi (yutuq bonuslari bilan)');
  const meA = await call('GET', '/api/me', { token: A.token });
  eq(meA.data.profile.coins, 50500, 'A ga 6000 qaytardi');
  const auc = (await getDb(B.token, 'auctions', 'eq.id=lot_giftbox_vault&single=1')).data.rows[0];
  eq(auc.currentBid, 7000, 'joriy taklif 7000');
  eq(auc.highestBidderName, 'Mehmon', 'yetakchi ismi');
  eq(auc.bidCount, 2, 'takliflar soni 2');

  console.log('10) Friend Quiz');
  const questions = [
    { text: 'Savol 1', options: ['A', 'B', 'C', 'D'], correctIndex: 0 },
    { text: 'Savol 2', options: ['A', 'B', 'C', 'D'], correctIndex: 1 },
    { text: 'Savol 3', options: ['A', 'B', 'C', 'D'], correctIndex: 2 },
    { text: 'Savol 4', options: ['A', 'B', 'C', 'D'], correctIndex: 3 },
    { text: 'Savol 5', options: ['A', 'B', 'C', 'D'], correctIndex: 0 },
  ];
  const quiz = await rpc(A.token, 'create_quiz', { p_title: 'Mening testim', p_season: 'winter', p_questions: questions });
  eq(quiz.status, 200, 'quiz yaratildi');
  eq(quiz.data.rewarded, true, 'birinchi quizga +300');
  eq(quiz.data.quiz.questionCount, 5, '5 savol');
  eq((await rpc(A.token, 'create_quiz', { p_title: 'X', p_season: 'winter', p_questions: questions.slice(0, 3) })).status, 400, '3 savolli quiz rad etildi');
  const quizzes = await getDb(B.token, 'quizzes', 'eq.active=true&order=createdAt.desc&limit=25');
  ok(quizzes.data.rows.some((q) => q.id === quiz.data.quiz.id), 'quiz ro‘yxatda ko‘rindi');
  const own = await rpc(A.token, 'submit_quiz', { p_quiz: quiz.data.quiz.id, p_answers: [0, 1, 2, 3, 0] });
  eq(own.status, 200, 'o‘z quizini yechish mumkin');
  eq(own.data.reward, 0, 'o‘z quiziga mukofot yo‘q');
  const take = await rpc(B.token, 'submit_quiz', { p_quiz: quiz.data.quiz.id, p_answers: [0, 1, 2, 3, 0] });
  eq(take.status, 200, 'B quizni yechdi');
  eq(take.data.reward, 225, '5/5 to‘g‘ri: 100+5*25');
  eq((await rpc(B.token, 'submit_quiz', { p_quiz: quiz.data.quiz.id, p_answers: [0, 1, 2, 3, 0] })).data.reward, 0, 'ikkinchi urinishga mukofot yo‘q');
  eq((await rpc(B.token, 'submit_quiz', { p_quiz: quiz.data.quiz.id, p_answers: [0, 1] })).status, 400, 'chala javoblar rad etildi');
  const attempts = await getDb(A.token, 'quiz_attempts', `eq.quizId=${quiz.data.quiz.id}&order=percent.desc&limit=30`);
  eq(attempts.data.rows.length, 3, 'quiz muallifi barcha urinishlarni ko‘rdi');
  eq((await getDb(B.token, 'quiz_attempts', `eq.quizId=${quiz.data.quiz.id}`)).data.rows.length, 2, 'B faqat o‘z urinishlarini ko‘rdi');

  console.log('11) Referral');
  const code = (await call('GET', '/api/me', { token: A.token })).data.profile.referralCode;
  ok(/^QZ[A-Z0-9]{8}$/.test(code), 'referral kodi formati');
  const coinsBeforeRef = (await call('GET', '/api/me', { token: B.token })).data.profile.coins;
  const refB = await rpc(B.token, 'apply_referral', { p_code: code });
  eq(refB.status, 200, 'B referral qabul qildi');
  ok(refB.data.coins > coinsBeforeRef, 'B ga bonus tushdi');
  eq(refB.data.referredBy, A.profile.uid, 'referredBy saqlandi');
  eq((await rpc(B.token, 'apply_referral', { p_code: code })).status, 400, 'ikkinchi referral rad etildi');
  await db.run('update profiles set totalTaps = 99, "tapTokens" = 30, energy = 1000 where uid = ?', B.profile.uid);
  const bTap = await rpc(B.token, 'tap', { p_taps: 5, p_key: '33333333-3333-3333-3333-333333333333' });
  eq(bTap.status, 200, 'B tap 200');
  eq(bTap.data.totalTaps, 104, 'do‘st 100 tap chegarasini o‘tdi');
  const refsA = await getDb(A.token, 'referrals', `eq.referrerUid=${A.profile.uid}`);
  eq(refsA.data.rows.length, 1, 'A referral ro‘yxatida 1 do‘st');
  const meA2 = await call('GET', '/api/me', { token: A.token });
  eq(meA2.data.profile.referralCount, 1, 'do‘st 100 tap qilgach A ga referralCount +1');
  const bRefs = (await getDb(B.token, 'referrals', `eq.referrerUid=${A.profile.uid}`)).data.rows;
  ok(bRefs.length === 1 && bRefs[0].referredUid === B.profile.uid, 'B faqat o‘zi ishtirok etgan referralni ko‘radi');
  const gOther = await call('POST', '/api/auth/guest', { body: {} });
  eq((await getDb(gOther.data.token, 'referrals', `eq.referrerUid=${A.profile.uid}`)).data.rows.length, 0, 'begona guest referralni ko‘rmadi');

  console.log('12) Klan');
  eq((await rpc(A.token, 'create_clan', { p_name: 'Lochin', p_tag: 'lch', p_desc: 'Jamoamiz' })).status, 200, 'A klan yaratdi');
  eq((await rpc(B.token, 'create_clan', { p_name: 'Boshqa', p_tag: 'LCH' })).status, 400, 'band teg rad etildi');
  const clans = await getDb(B.token, 'clans', 'order=totalCoins.desc&limit=20');
  const clanId = clans.data.rows[0].id;
  eq(clans.data.rows[0].tag, 'LCH', 'klan ro‘yxatda');
  const joined = await rpc(B.token, 'join_clan', { p_id: clanId });
  eq(joined.status, 200, 'B klanga qo‘shildi');
  eq(joined.data.clanName, 'Lochin', 'profil clanName');
  const members = await getDb(A.token, 'clan_members', `eq.clanId=${clanId}&order=contribution.desc&limit=25`);
  eq(members.data.rows.length, 2, 'klan 2 a’zo');
  const msg = await rpc(A.token, 'send_clan_message', { p_text: 'Salom jamoa' });
  eq(msg.status, 200, 'xabar yuborildi');
  eq(msg.data.text, 'Salom jamoa', 'xabar matni');
  const messages = await getDb(B.token, 'clan_messages', `eq.clanId=${clanId}&order=id.desc&limit=25`);
  eq(messages.data.rows.length, 1, 'B klan chatini ko‘rdi');
  const gC = await call('POST', '/api/auth/guest', { body: {} });
  eq((await getDb(gC.data.token, 'clan_messages', `eq.clanId=${clanId}`)).data.rows.length, 0, 'klan a’zosi bo‘lmagan chatni ko‘rmadi');
  const left = await rpc(B.token, 'leave_clan', {});
  eq(left.data.clanId, '', 'B klandan chiqdi');
  const leftA = await rpc(A.token, 'leave_clan', {});
  eq(leftA.data.clanId, '', 'A klandan chiqdi');
  eq((await getDb(A.token, 'clans', `eq.id=${clanId}`)).data.rows.length, 0, 'bo‘sh klan o‘chirildi');

  console.log('13) Reyting va sozlamalar');
  const board = await getDb(B.token, 'profiles', 'order=lifetimeCoins.desc&limit=25');
  ok(board.data.rows.length >= 3, 'reyting ro‘yxati');
  ok(board.data.rows[0].lifetimeCoins >= board.data.rows[1].lifetimeCoins, 'reyting tartiblangan');
  const settings = await getDb(B.token, 'settings', 'eq.id=platform&single=1');
  eq(settings.data.rows[0].id, 'platform', 'settings o‘qildi');

  console.log('14) Recovery Code (boshqa telefonga ko‘chirish)');
  const rc = await call('POST', '/api/auth/recovery-code', { token: A.token, body: {} });
  eq(rc.status, 200, 'recovery code yaratildi');
  ok(/^QZ-[A-Z2-9]{5}(-[A-Z2-9]{1,5}){7}$/.test(rc.data.code), 'kod formati QZ-XXXXX-...');
  const dbUser = await db.get('select recoveryHash from users where id = ?', A.profile.uid);
  ok(dbUser.recoveryHash && !dbUser.recoveryHash.includes(rc.data.code) && dbUser.recoveryHash.length === 64, 'bazada faqat SHA-256 xesh');
  eq((await call('POST', '/api/auth/recover', { body: { code: 'QZ-AAAAA-BBBBB-CCCCC-DDDDD-EEEEE-FFFFF-GGGGG-HHHHH' } })).status, 401, 'yolgon kod rad etildi');
  const beforeCoins = (await call('GET', '/api/me', { token: A.token })).data.profile.coins;
  const recovered = await call('POST', '/api/auth/recover', { body: { code: rc.data.code.toLowerCase().replace(/-/g, ' ') } });
  eq(recovered.status, 200, 'kod bilan tiklandi');
  eq(recovered.data.profile.uid, A.profile.uid, 'o‘sha profil qaytdi');
  eq(recovered.data.profile.displayName, 'Sardor', 'nickname saqlangan');
  eq(recovered.data.profile.coins, beforeCoins, 'balans saqlangan');
  eq((await call('GET', '/api/me', { token: A.token })).status, 401, 'eski qurilma sessiyasi yopildi');
  eq((await call('GET', '/api/me', { token: recovered.data.token })).status, 200, 'yangi token ishlaydi');
  const A2 = recovered.data;
  const tapNew = await rpc(A2.token, 'tap', { p_taps: 1, p_key: '44444444-4444-4444-4444-444444444444' });
  eq(tapNew.status, 200, 'yangi qurilmada tap ishlaydi');
  eq((await rpc(A2.token, 'update_profile', { p_name: 'Sardor2' })).data.hasNickname, true, 'yangi qurilmada profil tahrirlanadi');
  const rcNew = await call('POST', '/api/auth/recovery-code', { token: A2.token, body: {} });
  ok(rcNew.data.code !== rc.data.code, 'yangi kod eskisini almashtiradi');
  eq((await call('POST', '/api/auth/recover', { body: { code: rc.data.code } })).status, 401, 'eski kod endi ishlamaydi');
  const rc2 = await call('POST', '/api/auth/recovery-code', { token: A2.token, body: {} });
  eq((await call('POST', '/api/auth/recover', { body: { code: rc2.data.code } })).status, 200, 'yangi kod ishlaydi');
  const A3 = (await call('POST', '/api/auth/recover', { body: { code: rc2.data.code } })).data;

  console.log('15) Telegram ID orqali kirish');
  const tgInit = makeInitData({ id: 777, first_name: 'Aziz', last_name: 'Karimov', username: 'aziz_k' });
  const tg1 = await call('POST', '/api/auth/telegram', { body: { initData: tgInit } });
  eq(tg1.status, 200, 'telegram login 200');
  eq(tg1.data.profile.displayName, 'Aziz Karimov', 'telegram ismi olindi');
  eq(tg1.data.profile.telegramId, '777', 'telegram ID saqlandi');
  eq(tg1.data.profile.hasNickname, true, 'telegramda nickname so‘ralmaydi');
  eq(tg1.data.isAdmin, true, 'TELEGRAM_ADMIN_IDS orqali admin');
  const tg2 = await call('POST', '/api/auth/telegram', { body: { initData: makeInitData({ id: 777, first_name: 'Aziz', last_name: 'Karimov', username: 'aziz_k' }) } });
  eq(tg2.data.profile.uid, tg1.data.profile.uid, 'qayta kirishda o‘sha hisob');
  const badInit = tgInit.replace(/hash=[0-9a-f]+/, 'hash=' + '0'.repeat(64));
  eq((await call('POST', '/api/auth/telegram', { body: { initData: badInit } })).status, 401, 'soxta imzo rad etildi');
  const oldInit = makeInitData({ id: 888, first_name: 'Eski' }, Math.floor(Date.now() / 1000) - 90000);
  eq((await call('POST', '/api/auth/telegram', { body: { initData: oldInit } })).status, 401, 'eski auth_date rad etildi');
  const tgAdmin = tg1.data;
  eq((await rpc(tgAdmin.token, 'is_admin', {})).data, true, 'is_admin true');
  eq((await rpc(B.token, 'is_admin', {})).data, false, 'oddiy guest admin emas');

  console.log('16) Admin panel amallari');
  eq((await call('POST', '/api/db/tasks', { token: tgAdmin.token, body: { title: 'X' } })).status, 400, 'chala vazifa rad etildi');
  eq((await call('POST', '/api/db/tasks', { token: B.token, body: { title: 'X' } })).status, 403, 'oddiy guest vazifa qo‘sha olmadi');
  const newTask = await call('POST', '/api/db/tasks', { token: tgAdmin.token, body: { title: 'Admin test vazifasi', description: 'test', category: 'daily', reward: 100, target: 1, metric: 'taps' } });
  eq(newTask.status, 200, 'vazifa yaratildi');
  eq((await getDb(B.token, 'tasks', `eq.id=${newTask.data.id}&single=1`)).data.rows[0].title, 'Admin test vazifasi', 'yangi vazifa ommaga ko‘rindi');
  eq((await call('DELETE', `/api/db/tasks?eq.id=${newTask.data.id}`, { token: tgAdmin.token })).status, 200, 'admin vazifani o‘chirdi');
  eq((await call('DELETE', `/api/db/tasks?eq.id=${newTask.data.id}`, { token: B.token })).status, 403, 'guest o‘chira olmadi');
  const newPromo = await call('POST', '/api/db/promo_codes', { token: tgAdmin.token, body: { code: 'ADMIN50', reward: 50, maxUses: 1, expiresAt: Date.now() + 3600000, description: 'test' } });
  eq(newPromo.status, 200, 'promo yaratildi');
  eq((await getDb(B.token, 'promo_codes')).data.rows.length, 0, 'promo ro‘yxati guestga yopiq');
  const newLot = await call('POST', '/api/db/auctions', { token: tgAdmin.token, body: { title: 'Yangi lot', description: 'test', category: 'gadgets', startPrice: 1000, currentBid: 1000, minStep: 100, endsAt: Date.now() + 3600000 } });
  eq(newLot.status, 200, 'lot yaratildi');
  eq((await call('PATCH', `/api/db/auctions?eq.id=${newLot.data.id}`, { token: tgAdmin.token, body: { status: 'ended' } })).data.status, 'ended', 'lot yakunlandi');
  const upS = await call('PUT', '/api/db/settings', { token: tgAdmin.token, body: { id: 'platform', announcement: 'Yangi e’lon', defaultQuizSeason: 'summer', referralBonus: 2000, dailyBonusBase: 700 } });
  eq(upS.status, 200, 'settings saqlandi');
  eq(upS.data.announcement, 'Yangi e’lon', 'e’lon yangilandi');
  eq((await call('PUT', '/api/db/settings', { token: B.token, body: { id: 'platform', announcement: 'hack' } })).status, 403, 'guest settings o‘zgartira olmadi');
  const logIns = await call('POST', '/api/db/admin_logs', { token: tgAdmin.token, body: { adminEmail: 'aziz', action: 'test_action', target: 'e2e', detail: 'ok' } });
  eq(logIns.status, 200, 'admin log yozildi');
  eq((await getDb(tgAdmin.token, 'admin_logs', 'order=id.desc&limit=25')).data.rows[0].action, 'test_action', 'admin log ko‘rindi');
  eq((await getDb(B.token, 'admin_logs')).data.rows.length, 0, 'loglar guestga yopiq');
  // buyurtmani bekor qilish -> pul va zaxira qaytadi
  const order = (await getDb(A3.token, 'orders', `eq.buyerUid=${A3.profile.uid}`)).data.rows.find((o) => o.itemId === 'reward_giftbox');
  const coinsBefore = (await call('GET', '/api/me', { token: A3.token })).data.profile.coins;
  eq((await call('PATCH', `/api/db/orders?eq.id=${order.id}`, { token: tgAdmin.token, body: { status: 'cancelled' } })).data.status, 'cancelled', 'buyurtma bekor qilindi');
  eq((await call('GET', '/api/me', { token: A3.token })).data.profile.coins, coinsBefore + 85000, 'bekor qilinsa coin qaytdi');
  eq((await getDb(A3.token, 'market_items', 'eq.id=reward_giftbox&single=1')).data.rows[0].stock, 5, 'zaxira qaytdi');
  eq((await call('PATCH', `/api/db/orders?eq.id=${order.id}`, { token: tgAdmin.token, body: { status: 'completed' } })).status, 400, 'yakunlangan buyurtma o‘zgartirilmadi');

  console.log('17) Xavfsizlik tekshiruvlari');
  eq((await call('PATCH', `/api/db/profiles?eq.id=${B.profile.uid}`, { token: B.token, body: { coins: 999999 } })).status, 403, 'guest o‘z balansini to‘g‘ridan-to‘g‘ri o‘zgartira olmadi');
  eq((await call('POST', '/api/db/transactions', { token: B.token, body: { userId: B.profile.uid, type: 'x', amount: 1, balanceAfter: 1 } })).status, 403, 'soxta tranzaksiya bloklandi');
  eq((await getDb(B.token, 'private_info', `eq.uid=${A3.profile.uid}`)).data.rows.length, 0, 'boshqa private_info ko‘rinmadi');
  eq((await getDb(B.token, 'transactions', `eq.userId=${A3.profile.uid}`)).data.rows.length, 0, 'boshqa tranzaksiyalari ko‘rinmadi');
  eq((await getDb(B.token, 'transactions', `eq.userId=${B.profile.uid}`)).data.rows.length > 0, true, 'o‘z tranzaksiyalari ko‘rinadi');
  eq((await rpc(null, 'tap', { p_taps: 1, p_key: 'x' })).status, 401, 'tokensiz rpc 401');
  eq((await rpc(B.token, 'noma_lum_fn', {})).status, 404, 'noma’lum rpc 404');
  eq((await getDb(B.token, 'users')).status, 404, 'users jadvali ochilmagan');
  const priv = await call('PATCH', '/api/me/private', { token: B.token, body: { updates: { hapticsEnabled: false, soundEnabled: false } } });
  eq(priv.status, 200, 'private sozlamalar yangilandi');
  eq(priv.data.hapticsEnabled, false, 'hapticsEnabled false');
  eq((await call('GET', '/api/me', { token: B.token })).data.privateInfo.soundEnabled, false, 'sozlamalar saqlandi');

  console.log('18) Chiqish (logout)');
  await call('POST', '/api/auth/logout', { token: B.token, body: {} });
  eq((await call('GET', '/api/me', { token: B.token })).status, 401, 'logoutdan keyin token ishlamadi');
} catch (e) {
  failures.push('kutilmagan istisno: ' + (e?.stack || e));
  console.error(e);
} finally {
  server.close();
  db.close();
  for (const f of [TEST_DB, TEST_DB + '-wal', TEST_DB + '-shm']) rmSync(f, { force: true });
}

console.log(`\nNatija: ${passed} ta tekshiruv o‘tdi, ${failures.length} ta xato.`);
if (failures.length) {
  console.error('Xatolar:\n - ' + failures.join('\n - '));
  process.exit(1);
}
