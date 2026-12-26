import { errorText, rows, db } from '../lib/api';
import { useEffect, useState } from 'react';
import {
  Plus,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { ASSETS } from '../lib/catalog';
import { formatCompact } from '../lib/economy';
import type {
  AdminLogItem,
  AuctionCategory,
  AuctionItem,
  OrderItem,
  PromoCodeItem,
  QuizSeason,
  TaskCategory,
  TaskItem,
  TaskMetric,
} from '../types/domain';

type AdminTab = 'overview' | 'tasks' | 'auctions' | 'promos' | 'orders' | 'settings' | 'logs';

export function AdminPanel() {
  const { user, isAdmin, notify, settings } = useApp();
  const [tab, setTab] = useState<AdminTab>('overview');
  const [counts, setCounts] = useState({ users: 0, auctions: 0, quizzes: 0, orders: 0, tasks: 0 });
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [auctions, setAuctions] = useState<AuctionItem[]>([]);
  const [promos, setPromos] = useState<PromoCodeItem[]>([]);
  const [orders, setOrders] = useState<OrderItem[]>([]);
  const [logs, setLogs] = useState<AdminLogItem[]>([]);
  
  // Forms
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskReward, setNewTaskReward] = useState('500');
  const [newTaskCat, setNewTaskCat] = useState<TaskCategory>('daily');
  const [newTaskMetric, setNewTaskMetric] = useState<TaskMetric>('taps');
  const [newTaskTarget, setNewTaskTarget] = useState('100');

  const [newAucTitle, setNewAucTitle] = useState('');
  const [newAucPrice, setNewAucPrice] = useState('10000');
  const [newAucCat, setNewAucCat] = useState<AuctionCategory>('gadgets');

  const [newPromoCode, setNewPromoCode] = useState('');
  const [newPromoReward, setNewPromoReward] = useState('1500');
  const [newPromoMax, setNewPromoMax] = useState('100');

  const [announcement, setAnnouncement] = useState(settings?.announcement || '');
  const [defSeason, setDefSeason] = useState<QuizSeason>(settings?.defaultQuizSeason || 'winter');
  const [refBonus, setRefBonus] = useState(String(settings?.referralBonus ?? 1500));
  const [dailyBase, setDailyBase] = useState(String(settings?.dailyBonusBase ?? 500));

  const logAction = async (action: string, target: string, detail: string) => {
    await db.from('admin_logs').insert({ adminEmail: user?.email ?? '', action, target, detail: detail.slice(0, 320) });
  };

  const refresh = async () => {
    if (!isAdmin) return;
    const count = async (t: string) => (await db.from(t).select('*', { count: 'exact', head: true })).count ?? 0;
    const [u, a, q, o, t] = await Promise.all(['profiles', 'auctions', 'quizzes', 'orders', 'tasks'].map(count));
    setCounts({ users: u, auctions: a, quizzes: q, orders: o, tasks: t });
    setTasks(await rows<TaskItem>(db.from('tasks').select('*').order('sortOrder').limit(40)));
    setAuctions(await rows<AuctionItem>(db.from('auctions').select('*').limit(30)));
    setPromos(await rows<PromoCodeItem>(db.from('promo_codes').select('*').limit(30)));
    setOrders(await rows<OrderItem>(db.from('orders').select('*').order('createdAt', { ascending: false }).limit(40)));
    setLogs(await rows<AdminLogItem>(db.from('admin_logs').select('*').order('id', { ascending: false }).limit(25)));
  };

  useEffect(() => {
    void refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAdmin]);

  if (!isAdmin || !user) {
    return (
      <div className="rounded-2xl bg-[#151515] border border-[#242424] p-8 text-center text-sm text-[#888888]">
        Bu bo‘lim faqat administratorlar uchun.
      </div>
    );
  }

  /** Yozuvni bajaradi, xato bo‘lsa ko‘rsatadi, jurnalga yozadi */
  const write = async (q: PromiseLike<{ error: { message: string } | null }>, action: string, target: string, detail: string, ok: string) => {
    const { error } = await q;
    if (error) {
      notify(errorText(error), 'error');
      return false;
    }
    await logAction(action, target, detail);
    await refresh();
    notify(ok, 'success');
    return true;
  };

  const addTask = async () => {
    if (!newTaskTitle.trim()) return;
    const title = newTaskTitle.trim().slice(0, 90);
    const task = {
      title, description: `${newTaskTarget} ta maqsadga erishing.`, category: newTaskCat,
      reward: Math.max(50, Number(newTaskReward) || 500), target: Math.max(1, Number(newTaskTarget) || 1),
      metric: newTaskMetric, sortOrder: tasks.length + 1,
    };
    if (await write(db.from('tasks').insert(task), 'create_task', title, title, 'Yangi vazifa qo‘shildi.')) setNewTaskTitle('');
  };

  const addAuction = async () => {
    if (!newAucTitle.trim()) return;
    const start = Math.max(100, Number(newAucPrice) || 10000);
    const lot = {
      title: newAucTitle.trim().slice(0, 90), description: 'Rasmiy QAZNA auksion loti.', category: newAucCat,
      imageUrl: ASSETS.giftbox, startPrice: start, currentBid: start, minStep: Math.max(100, Math.round(start * 0.05)),
      endsAt: Date.now() + 1000 * 60 * 60 * 36,
    };
    if (await write(db.from('auctions').insert(lot), 'create_auction', lot.title, lot.title, 'Auksion loti qo‘shildi.')) setNewAucTitle('');
  };

  const addPromo = async () => {
    const code = newPromoCode.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    if (code.length < 3) return notify('Kod kamida 3 belgidan iborat bo‘lsin.', 'error');
    const promo = {
      code, reward: Math.max(50, Number(newPromoReward) || 1000), maxUses: Math.max(1, Number(newPromoMax) || 100),
      expiresAt: Date.now() + 1000 * 60 * 60 * 24 * 90, description: 'Admin promo-kod',
    };
    if (await write(db.from('promo_codes').insert(promo), 'create_promo', code, `${newPromoReward} coin`, `Promo-kod yaratildi: ${code}`)) setNewPromoCode('');
  };

  const setOrderStatus = async (ord: OrderItem, status: OrderItem['status']) => {
    await write(db.from('orders').update({ status }).eq('id', ord.id), 'update_order', ord.id, `${ord.itemTitle} -> ${status}`, 'Buyurtma holati yangilandi.');
  };

  const saveSettings = async () => {
    await write(db.from('settings').upsert({
      id: 'platform', defaultQuizSeason: defSeason, referralBonus: Math.max(0, Number(refBonus) || 1500),
      dailyBonusBase: Math.max(0, Number(dailyBase) || 500), announcement: announcement.trim().slice(0, 240),
    }), 'update_settings', 'platform', `season=${defSeason}`, 'Platforma sozlamalari saqlandi.');
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <ShieldCheck className="w-5 h-5 text-[#E7B94D]" />
          <h3 className="font-display text-xl font-semibold text-[#F5F5F5]">Admin Dashboard</h3>
        </div>
        
      </div>

      <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-1">
        {([
          ['overview', 'Umumiy'],
          ['tasks', 'Vazifalar'],
          ['auctions', 'Auksion'],
          ['promos', 'Promo'],
          ['orders', 'Buyurtmalar'],
          ['settings', 'Sozlamalar'],
          ['logs', 'Audit log'],
        ] as Array<[AdminTab, string]>).map(([id, label]) => (
          <button
            key={id}
            onClick={() => setTab(id)}
            className={`min-h-[38px] px-3.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 ${
              tab === id ? 'bg-[#F5F5F5] text-[#090909]' : 'bg-[#151515] border border-[#242424] text-[#888888]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'overview' && (
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          {[
            ['Foydalanuvchilar', counts.users],
            ['Auksion lotlar', counts.auctions],
            ['Friend Quizlar', counts.quizzes],
            ['Buyurtmalar', counts.orders],
            ['Vazifalar', counts.tasks],
          ].map(([label, val]) => (
            <div key={String(label)} className="rounded-2xl bg-[#151515] border border-[#242424] p-4">
              <div className="text-[11px] text-[#888888]">{label}</div>
              <div className="font-mono text-2xl font-bold text-[#F5F5F5] mt-1 tabular-nums">{val}</div>
            </div>
          ))}
        </div>
      )}

      {tab === 'tasks' && (
        <div className="space-y-4">
          <div className="rounded-2xl bg-[#151515] border border-[#242424] p-4 grid grid-cols-1 sm:grid-cols-5 gap-2.5">
            <input value={newTaskTitle} onChange={(e) => setNewTaskTitle(e.target.value)} placeholder="Vazifa nomi" className="sm:col-span-2 h-10 rounded-xl bg-[#0D0D0D] border border-[#2A2A2A] px-3 text-sm text-[#F5F5F5]" />
            <input type="number" value={newTaskReward} onChange={(e) => setNewTaskReward(e.target.value)} placeholder="Mukofot" className="h-10 rounded-xl bg-[#0D0D0D] border border-[#2A2A2A] px-3 text-sm text-[#F5F5F5]" />
            <select value={newTaskCat} onChange={(e) => setNewTaskCat(e.target.value as TaskCategory)} className="h-10 rounded-xl bg-[#0D0D0D] border border-[#2A2A2A] px-2 text-sm text-[#F5F5F5]">
              <option value="daily">Daily</option>
              <option value="weekly">Weekly</option>
              <option value="special">Special</option>
              <option value="social">Social</option>
              <option value="event">Event</option>
            </select>
            <button onClick={addTask} className="h-10 rounded-xl bg-[#E7B94D] text-[#090909] font-semibold text-sm flex items-center justify-center gap-1">
              <Plus className="w-4 h-4" /> Qo‘shish
            </button>
            <select value={newTaskMetric} onChange={(e) => setNewTaskMetric(e.target.value as TaskMetric)} className="h-10 rounded-xl bg-[#0D0D0D] border border-[#2A2A2A] px-2 text-sm text-[#F5F5F5]">
              <option value="taps">taps</option>
              <option value="coins">coins</option>
              <option value="referrals">referrals</option>
              <option value="quizzes_created">quizzes_created</option>
              <option value="social_visit">social_visit</option>
            </select>
            <input type="number" value={newTaskTarget} onChange={(e) => setNewTaskTarget(e.target.value)} placeholder="Maqsad" className="h-10 rounded-xl bg-[#0D0D0D] border border-[#2A2A2A] px-3 text-sm text-[#F5F5F5]" />
          </div>
          <div className="divide-y divide-[#222222] rounded-2xl bg-[#151515] border border-[#242424]">
            {tasks.map((t) => (
              <div key={t.id} className="p-3.5 flex items-center justify-between gap-3">
                <div>
                  <div className="text-sm text-[#F5F5F5]">{t.title}</div>
                  <div className="text-xs text-[#888888]">{t.category} · +{formatCompact(t.reward)} coin</div>
                </div>
                <button
                  onClick={async () => {
                    await db.from('tasks').delete().eq('id', t.id);
                    await logAction('delete_task', t.id, t.title);
                    await refresh();
                  }}
                  className="p-2 text-[#888888] hover:text-red-400"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'auctions' && (
        <div className="space-y-4">
          <div className="rounded-2xl bg-[#151515] border border-[#242424] p-4 grid grid-cols-1 sm:grid-cols-4 gap-2.5">
            <input value={newAucTitle} onChange={(e) => setNewAucTitle(e.target.value)} placeholder="Lot nomi" className="h-10 rounded-xl bg-[#0D0D0D] border border-[#2A2A2A] px-3 text-sm text-[#F5F5F5]" />
            <input type="number" value={newAucPrice} onChange={(e) => setNewAucPrice(e.target.value)} placeholder="Boshlang‘ich narx" className="h-10 rounded-xl bg-[#0D0D0D] border border-[#2A2A2A] px-3 text-sm text-[#F5F5F5]" />
            <select value={newAucCat} onChange={(e) => setNewAucCat(e.target.value as AuctionCategory)} className="h-10 rounded-xl bg-[#0D0D0D] border border-[#2A2A2A] px-2 text-sm text-[#F5F5F5]">
              <option value="gadgets">Gadjetlar</option>
              <option value="men">Erkaklar</option>
              <option value="women">Ayollar</option>
              <option value="accessories">Aksessuarlar</option>
              <option value="special">Special</option>
            </select>
            <button onClick={addAuction} className="h-10 rounded-xl bg-[#E7B94D] text-[#090909] font-semibold text-sm">Qo‘shish</button>
          </div>
          <div className="divide-y divide-[#222222] rounded-2xl bg-[#151515] border border-[#242424]">
            {auctions.map((a) => (
              <div key={a.id} className="p-3.5 flex items-center justify-between gap-3">
                <div>
                  <div className="text-sm text-[#F5F5F5]">{a.title}</div>
                  <div className="text-xs text-[#888888] tabular-nums">{formatCompact(a.currentBid)} coin · {a.bidCount} taklif · {a.status}</div>
                </div>
                {a.status === 'live' && (
                  <button
                    onClick={async () => {
                      await db.from('auctions').update({ status: 'ended' }).eq('id', a.id);
                      await logAction('end_auction', a.id, a.title);
                      await refresh();
                    }}
                    className="px-3 py-1.5 rounded-lg bg-[#1F1F1F] text-xs text-[#E7B94D]"
                  >
                    Yakunlash
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'promos' && (
        <div className="space-y-4">
          <div className="rounded-2xl bg-[#151515] border border-[#242424] p-4 grid grid-cols-1 sm:grid-cols-4 gap-2.5">
            <input value={newPromoCode} onChange={(e) => setNewPromoCode(e.target.value.toUpperCase())} placeholder="PROMOKOD" className="h-10 rounded-xl bg-[#0D0D0D] border border-[#2A2A2A] px-3 text-sm font-mono text-[#F5F5F5]" />
            <input type="number" value={newPromoReward} onChange={(e) => setNewPromoReward(e.target.value)} placeholder="Mukofot" className="h-10 rounded-xl bg-[#0D0D0D] border border-[#2A2A2A] px-3 text-sm text-[#F5F5F5]" />
            <input type="number" value={newPromoMax} onChange={(e) => setNewPromoMax(e.target.value)} placeholder="Limit" className="h-10 rounded-xl bg-[#0D0D0D] border border-[#2A2A2A] px-3 text-sm text-[#F5F5F5]" />
            <button onClick={addPromo} className="h-10 rounded-xl bg-[#E7B94D] text-[#090909] font-semibold text-sm">Yaratish</button>
          </div>
          <div className="divide-y divide-[#222222] rounded-2xl bg-[#151515] border border-[#242424]">
            {promos.map((p) => (
              <div key={p.code} className="p-3.5 flex items-center justify-between text-sm">
                <span className="font-mono font-semibold text-[#E7B94D]">{p.code}</span>
                <span className="text-xs text-[#888888] tabular-nums">+{formatCompact(p.reward)} coin · {p.usedCount}/{p.maxUses}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'orders' && (
        <div className="divide-y divide-[#222222] rounded-2xl bg-[#151515] border border-[#242424]">
          {orders.length === 0 ? (
            <div className="p-6 text-center text-sm text-[#888888]">Buyurtmalar yo‘q.</div>
          ) : (
            orders.map((ord) => (
              <div key={ord.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="text-sm font-semibold text-[#F5F5F5]">{ord.itemTitle}</div>
                  <div className="text-xs text-[#888888]">
                    {ord.buyerName} · {ord.contactInfo || 'Kontakt yo‘q'} · {ord.status}
                  </div>
                </div>
                <div className="flex gap-2">
                  <button onClick={() => setOrderStatus(ord, 'completed')} className="px-3 py-1.5 rounded-lg bg-[#E7B94D] text-[#090909] text-xs font-semibold">
                    Tasdiqlash
                  </button>
                  <button onClick={() => setOrderStatus(ord, 'cancelled')} className="px-3 py-1.5 rounded-lg bg-[#1F1F1F] text-[#888888] text-xs">
                    Bekor
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'settings' && (
        <div className="rounded-2xl bg-[#151515] border border-[#242424] p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="text-xs text-[#888888] block mb-1">Standart quiz mavsumi</label>
              <select value={defSeason} onChange={(e) => setDefSeason(e.target.value as QuizSeason)} className="w-full h-10 rounded-xl bg-[#0D0D0D] border border-[#2A2A2A] px-3 text-sm text-[#F5F5F5]">
                <option value="winter">Winter (Qishki Archa)</option>
                <option value="summer">Summer (Yozgi Orol)</option>
              </select>
            </div>
            <div>
              <label className="text-xs text-[#888888] block mb-1">Referral bonusi</label>
              <input type="number" value={refBonus} onChange={(e) => setRefBonus(e.target.value)} className="w-full h-10 rounded-xl bg-[#0D0D0D] border border-[#2A2A2A] px-3 text-sm text-[#F5F5F5]" />
            </div>
            <div>
              <label className="text-xs text-[#888888] block mb-1">Kunlik bonus bazasi</label>
              <input type="number" value={dailyBase} onChange={(e) => setDailyBase(e.target.value)} className="w-full h-10 rounded-xl bg-[#0D0D0D] border border-[#2A2A2A] px-3 text-sm text-[#F5F5F5]" />
            </div>
          </div>
          <div>
            <label className="text-xs text-[#888888] block mb-1">Asosiy ekran e’loni</label>
            <input value={announcement} onChange={(e) => setAnnouncement(e.target.value)} maxLength={240} className="w-full h-10 rounded-xl bg-[#0D0D0D] border border-[#2A2A2A] px-3 text-sm text-[#F5F5F5]" />
          </div>
          <button onClick={saveSettings} className="min-h-[42px] px-5 rounded-xl bg-[#E7B94D] text-[#090909] font-semibold text-sm">
            Saqlash
          </button>
        </div>
      )}

      {tab === 'logs' && (
        <div className="divide-y divide-[#222222] rounded-2xl bg-[#151515] border border-[#242424]">
          {logs.length === 0 ? (
            <div className="p-6 text-center text-sm text-[#888888]">Audit yozuvlari yo‘q.</div>
          ) : (
            logs.map((l) => (
              <div key={l.id} className="p-3.5 text-xs">
                <div className="text-[#F5F5F5] font-medium">{l.action} · {l.target}</div>
                <div className="text-[#888888] mt-0.5">{l.adminEmail} — {l.detail}</div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
