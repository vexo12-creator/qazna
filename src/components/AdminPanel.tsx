import { errorText, rows, db, rpc } from '../lib/api';
import { useEffect, useState, type ChangeEvent } from 'react';
import { ImagePlus, Loader2, X } from 'lucide-react';
import {
  Minus,
  Pencil,
  Plus,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { formatCompact } from '../lib/economy';
import type {
  AdminLogItem,
  AuctionCategory,
  AuctionItem,
  BackgroundType,
  MarketItem,
  OrderItem,
  PromoCodeItem,
  QuizItem,
  QuizSeason,
  ServiceItem,
  TaskCategory,
  TaskItem,
  TaskMetric,
  UserProfile,
} from '../types/domain';

type AdminTab =
  | 'overview'
  | 'users'
  | 'tasks'
  | 'auctions'
  | 'market'
  | 'services'
  | 'promos'
  | 'orders'
  | 'quizzes'
  | 'design'
  | 'logs';

type MarketForm = {
  id: string;
  kind: 'virtual' | 'reward';
  category: string;
  title: string;
  description: string;
  price: string;
  stock: string;
  imageUrl: string;
  accent: string;
  active: boolean;
};

type ServiceForm = {
  id: string;
  title: string;
  description: string;
  category: string;
  price: string;
  sellerName: string;
  sellerHandle: string;
  deliveryDays: string;
  active: boolean;
};

const EMPTY_MARKET: MarketForm = {
  id: '',
  kind: 'reward',
  category: 'Real Sovg‘a',
  title: '',
  description: '',
  price: '10000',
  stock: '5',
  imageUrl: '',
  accent: '#E7B94D',
  active: true,
};

const EMPTY_SERVICE: ServiceForm = {
  id: '',
  title: '',
  description: '',
  category: 'other',
  price: '5000',
  sellerName: '',
  sellerHandle: '',
  deliveryDays: '1',
  active: true,
};

const BG_PRESETS: Array<[string, string]> = [
  ['Qora', '#090909'],
  ['Ko‘k', '#0B1B2B'],
  ['Zumrad', '#0C1F17'],
  ['Binafsha', '#171129'],
  ['Sharq', '#201408'],
  ['Qizil', '#220E0E'],
  ['Tungi', '#0D1117'],
  ['Oltin', '#1D180C'],
];

const inputCls = 'h-10 rounded-xl bg-[#0D0D0D] border border-[#2A2A2A] px-3 text-sm text-[#F5F5F5]';

/** Telefondan tanlangan rasmni siqib, saqlash uchun data URL qaytaradi. */
async function fileToBackgroundDataUrl(file: File): Promise<string> {
  const raw = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Fayl o‘qilmadi.'));
    reader.readAsDataURL(file);
  });
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const im = new Image();
    im.onload = () => resolve(im);
    im.onerror = () => reject(new Error('Rasm ochilmadi.'));
    im.src = raw;
  });
  // Sayt tez ochilishi uchun rasm kichik bo‘lishi kerak: maksimum ~550KB (base64 ~740K belgi).
  const TARGET = 740_000;
  let out = raw;
  for (const maxSide of [1280, 1024, 800]) {
    const scale = Math.min(1, maxSide / Math.max(img.width || 1, img.height || 1));
    const w = Math.max(1, Math.round((img.width || 1) * scale));
    const h = Math.max(1, Math.round((img.height || 1) * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return raw;
    ctx.drawImage(img, 0, 0, w, h);
    out = canvas.toDataURL('image/jpeg', 0.78);
    for (const q of [0.66, 0.55, 0.45, 0.36, 0.28]) {
      if (out.length <= TARGET) break;
      out = canvas.toDataURL('image/jpeg', q);
    }
    if (out.length <= TARGET) break;
  }
  return out;
}

export function AdminPanel() {
  const { user, isAdmin, notify, settings, refreshSettings } = useApp();
  const [tab, setTab] = useState<AdminTab>('overview');
  const [counts, setCounts] = useState({ users: 0, auctions: 0, quizzes: 0, orders: 0, tasks: 0, market: 0, services: 0 });
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [auctions, setAuctions] = useState<AuctionItem[]>([]);
  const [promos, setPromos] = useState<PromoCodeItem[]>([]);
  const [orders, setOrders] = useState<OrderItem[]>([]);
  const [logs, setLogs] = useState<AdminLogItem[]>([]);
  const [items, setItems] = useState<MarketItem[]>([]);
  const [services, setServices] = useState<ServiceItem[]>([]);
  const [quizzes, setQuizzes] = useState<QuizItem[]>([]);
  const [users, setUsers] = useState<UserProfile[]>([]);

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

  const [itemForm, setItemForm] = useState<MarketForm>(EMPTY_MARKET);
  const [serviceForm, setServiceForm] = useState<ServiceForm>(EMPTY_SERVICE);

  const [coinTarget, setCoinTarget] = useState<UserProfile | null>(null);
  const [coinAmount, setCoinAmount] = useState('1000');
  const [coinNote, setCoinNote] = useState('');
  const [userSearch, setUserSearch] = useState('');

  // Sozlamalar
  const [announcement, setAnnouncement] = useState(settings?.announcement || '');
  const [defSeason, setDefSeason] = useState<QuizSeason>(settings?.defaultQuizSeason || 'winter');
  const [refBonus, setRefBonus] = useState(String(settings?.referralBonus ?? 1500));
  const [dailyBase, setDailyBase] = useState(String(settings?.dailyBonusBase ?? 500));
  const [bgType, setBgType] = useState<BackgroundType>(settings?.backgroundType || 'default');
  const [bgColor, setBgColor] = useState(settings?.backgroundColor || '#090909');
  const [bgImage, setBgImage] = useState(settings?.backgroundImage || '');
  const [bgUploading, setBgUploading] = useState(false);
  const [channelGate, setChannelGate] = useState(Boolean(settings?.channelGate));
  const [channelUsername, setChannelUsername] = useState(settings?.channelUsername || '');
  const [channelUrl, setChannelUrl] = useState(settings?.channelUrl || '');

  useEffect(() => {
    if (!settings) return;
    setAnnouncement(settings.announcement || '');
    setDefSeason(settings.defaultQuizSeason || 'winter');
    setRefBonus(String(settings.referralBonus ?? 1500));
    setDailyBase(String(settings.dailyBonusBase ?? 500));
    setBgType(settings.backgroundType || 'default');
    setBgColor(settings.backgroundColor || '#090909');
    setBgImage(settings.backgroundImage || '');
    setChannelGate(Boolean(settings.channelGate));
    setChannelUsername(settings.channelUsername || '');
    setChannelUrl(settings.channelUrl || '');
  }, [settings]);

  const logAction = async (action: string, target: string, detail: string) => {
    await db.from('admin_logs').insert({ adminEmail: user?.email ?? '', action, target, detail: detail.slice(0, 320) });
  };

  const refresh = async () => {
    if (!isAdmin) return;
    const count = async (t: string) => (await db.from(t).select('*', { count: 'exact', head: true })).count ?? 0;
    const [u, a, q, o, t, m, s] = await Promise.all(
      ['profiles', 'auctions', 'quizzes', 'orders', 'tasks', 'market_items', 'services'].map(count),
    );
    setCounts({ users: u, auctions: a, quizzes: q, orders: o, tasks: t, market: m, services: s });
    setTasks(await rows<TaskItem>(db.from('tasks').select('*').order('sortOrder').limit(40)));
    setAuctions(await rows<AuctionItem>(db.from('auctions').select('*').limit(30)));
    setPromos(await rows<PromoCodeItem>(db.from('promo_codes').select('*').limit(30)));
    setOrders(await rows<OrderItem>(db.from('orders').select('*').order('createdAt', { ascending: false }).limit(40)));
    setLogs(await rows<AdminLogItem>(db.from('admin_logs').select('*').order('id', { ascending: false }).limit(25)));
    setItems(await rows<MarketItem>(db.from('market_items').select('*').order('createdAt', { ascending: false }).limit(100)));
    setServices(await rows<ServiceItem>(db.from('services').select('*').limit(100)));
    setQuizzes(await rows<QuizItem>(db.from('quizzes').select('*').order('createdAt', { ascending: false }).limit(60)));
    setUsers(await rows<UserProfile>(db.from('profiles').select('*').order('createdAt', { ascending: false }).limit(100)));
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

  // ---------- Vazifalar ----------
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

  // ---------- Auksion ----------
  const addAuction = async () => {
    if (!newAucTitle.trim()) return;
    const start = Math.max(100, Number(newAucPrice) || 10000);
    const lot = {
      title: newAucTitle.trim().slice(0, 90), description: 'Rasmiy QAZNA auksion loti.', category: newAucCat,
      imageUrl: '/img/giftbox.jpg', startPrice: start, currentBid: start, minStep: Math.max(100, Math.round(start * 0.05)),
      endsAt: Date.now() + 1000 * 60 * 60 * 36,
    };
    if (await write(db.from('auctions').insert(lot), 'create_auction', lot.title, lot.title, 'Auksion loti qo‘shildi.')) setNewAucTitle('');
  };

  // ---------- Promo ----------
  const addPromo = async () => {
    const code = newPromoCode.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    if (code.length < 3) return notify('Kod kamida 3 belgidan iborat bo‘lsin.', 'error');
    const promo = {
      code, reward: Math.max(50, Number(newPromoReward) || 1000), maxUses: Math.max(1, Number(newPromoMax) || 100),
      expiresAt: Date.now() + 1000 * 60 * 60 * 24 * 90, description: 'Admin promo-kod',
    };
    if (await write(db.from('promo_codes').insert(promo), 'create_promo', code, `${newPromoReward} coin`, `Promo-kod yaratildi: ${code}`)) setNewPromoCode('');
  };

  // ---------- Bozor / real sovg‘alar ----------
  const saveItem = async () => {
    const title = itemForm.title.trim();
    if (!title) return notify('Nom kiriting.', 'error');
    const payload = {
      kind: itemForm.kind,
      category: itemForm.category.trim() || (itemForm.kind === 'reward' ? 'Real Sovg‘a' : 'Umumiy'),
      title: title.slice(0, 90),
      description: itemForm.description.trim().slice(0, 300),
      price: Math.max(1, Math.floor(Number(itemForm.price) || 0)),
      stock: Math.max(0, Math.floor(Number(itemForm.stock) || 0)),
      imageUrl: itemForm.imageUrl.trim(),
      accent: itemForm.accent || '#E7B94D',
      active: itemForm.active ? 1 : 0,
    };
    if (itemForm.id) {
      if (await write(db.from('market_items').update(payload).eq('id', itemForm.id), 'update_market_item', itemForm.id, payload.title, 'Sovg‘a yangilandi.')) {
        setItemForm(EMPTY_MARKET);
      }
    } else {
      const id = 'm_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
      if (await write(db.from('market_items').insert({ id, ...payload }), 'create_market_item', id, payload.title, 'Yangi sovg‘a qo‘shildi.')) {
        setItemForm(EMPTY_MARKET);
      }
    }
  };

  const editItem = (item: MarketItem) => {
    setItemForm({
      id: item.id, kind: item.kind, category: item.category, title: item.title, description: item.description,
      price: String(item.price), stock: String(item.stock), imageUrl: item.imageUrl || '',
      accent: item.accent || '#E7B94D', active: Boolean(item.active),
    });
  };

  const deleteItem = async (item: MarketItem) => {
    await write(db.from('market_items').delete().eq('id', item.id), 'delete_market_item', item.id, item.title, 'Sovg‘a o‘chirildi.');
  };

  // ---------- Xizmatlar ----------
  const saveService = async () => {
    const title = serviceForm.title.trim();
    if (!title) return notify('Xizmat nomini kiriting.', 'error');
    const payload = {
      title: title.slice(0, 90),
      description: serviceForm.description.trim().slice(0, 300),
      category: serviceForm.category.trim() || 'other',
      price: Math.max(1, Math.floor(Number(serviceForm.price) || 0)),
      sellerName: serviceForm.sellerName.trim().slice(0, 60) || 'QAZNA',
      sellerHandle: serviceForm.sellerHandle.trim().slice(0, 40),
      deliveryDays: Math.max(1, Math.floor(Number(serviceForm.deliveryDays) || 1)),
      active: serviceForm.active ? 1 : 0,
    };
    if (serviceForm.id) {
      if (await write(db.from('services').update(payload).eq('id', serviceForm.id), 'update_service', serviceForm.id, payload.title, 'Xizmat yangilandi.')) {
        setServiceForm(EMPTY_SERVICE);
      }
    } else {
      const id = 'srv_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
      if (await write(db.from('services').insert({ id, ...payload }), 'create_service', id, payload.title, 'Yangi xizmat qo‘shildi.')) {
        setServiceForm(EMPTY_SERVICE);
      }
    }
  };

  const editService = (s: ServiceItem) => {
    setServiceForm({
      id: s.id, title: s.title, description: s.description, category: s.category, price: String(s.price),
      sellerName: s.sellerName, sellerHandle: s.sellerHandle || '', deliveryDays: String(s.deliveryDays), active: Boolean(s.active),
    });
  };

  const deleteService = async (s: ServiceItem) => {
    await write(db.from('services').delete().eq('id', s.id), 'delete_service', s.id, s.title, 'Xizmat o‘chirildi.');
  };

  // ---------- Quizlar ----------
  const deleteQuiz = async (q: QuizItem) => {
    await write(db.from('quizzes').delete().eq('id', q.id), 'delete_quiz', q.id, q.title, 'Quiz o‘chirildi.');
  };

  // ---------- Foydalanuvchilar: coin qo‘shish / ayirish ----------
  const adjustCoins = async (sign: 1 | -1) => {
    if (!coinTarget) return notify('Avval foydalanuvchini tanlang.', 'error');
    const amount = Math.floor(Math.abs(Number(coinAmount) || 0)) * sign;
    if (!amount) return notify('Summani kiriting.', 'error');
    try {
      const updated = await rpc<UserProfile>('admin_adjust_coins', { p_uid: coinTarget.uid, p_amount: amount, p_note: coinNote.trim() });
      await logAction(sign > 0 ? 'add_coins' : 'deduct_coins', coinTarget.displayName, `${amount} coin`);
      setCoinTarget(updated);
      await refresh();
      notify(sign > 0 ? `+${amount} coin qo‘shildi.` : `${Math.abs(amount)} coin ayirildi.`, 'success');
    } catch (e) {
      notify(errorText(e), 'error');
    }
  };

  // ---------- Sozlamalar ----------
  const setOrderStatus = async (ord: OrderItem, status: OrderItem['status']) => {
    await write(db.from('orders').update({ status }).eq('id', ord.id), 'update_order', ord.id, `${ord.itemTitle} -> ${status}`, 'Buyurtma holati yangilandi.');
  };

  const saveSettings = async () => {
    const ok = await write(db.from('settings').upsert({
      id: 'platform', defaultQuizSeason: defSeason, referralBonus: Math.max(0, Number(refBonus) || 1500),
      dailyBonusBase: Math.max(0, Number(dailyBase) || 500), announcement: announcement.trim().slice(0, 240),
    }), 'update_settings', 'platform', `season=${defSeason}`, 'Platforma sozlamalari saqlandi.');
    if (ok) await refreshSettings();
  };

  const pickBgImage = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) return notify('Faqat rasm faylini tanlang.', 'error');
    setBgUploading(true);
    try {
      const dataUrl = await fileToBackgroundDataUrl(file);
      if (dataUrl.length > 1_000_000) return notify('Rasm juda katta. Boshqa rasm tanlang.', 'error');
      setBgImage(dataUrl);
      setBgType('image');
      notify('Rasm yuklandi. Saqlashni unutmang.', 'success');
    } catch (err) {
      notify(errorText(err), 'error');
    } finally {
      setBgUploading(false);
    }
  };

  const saveDesign = async () => {
    const ok = await write(db.from('settings').upsert({
      id: 'platform',
      backgroundType: bgType,
      backgroundColor: bgColor || '#090909',
      backgroundImage: bgImage.trim(),
      channelGate: channelGate ? 1 : 0,
      channelUsername: channelUsername.trim().replace(/^@/, ''),
      channelUrl: channelUrl.trim(),
    }), 'update_design', 'platform', `bg=${bgType}`, 'Dizayn va kanal sozlamalari saqlandi.');
    if (ok) await refreshSettings();
  };

  const filteredUsers = users.filter((u) => {
    const q = userSearch.trim().toLowerCase();
    if (!q) return true;
    return u.displayName.toLowerCase().includes(q) || u.username.toLowerCase().includes(q) || u.uid.toLowerCase().includes(q);
  });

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
          ['users', 'Foydalanuvchilar'],
          ['tasks', 'Vazifalar'],
          ['auctions', 'Auksion'],
          ['market', 'Bozor / Sovg‘alar'],
          ['services', 'Xizmatlar'],
          ['promos', 'Promo'],
          ['orders', 'Buyurtmalar'],
          ['quizzes', 'Quizlar'],
          ['design', 'Dizayn va kanal'],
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
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
          {[
            ['Foydalanuvchilar', counts.users],
            ['Auksion lotlar', counts.auctions],
            ['Bozor buyumlari', counts.market],
            ['Xizmatlar', counts.services],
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

      {tab === 'users' && (
        <div className="space-y-4">
          <div className="rounded-2xl bg-[#151515] border border-[#242424] p-4 space-y-3">
            <div className="text-sm font-semibold text-[#F5F5F5]">Coin qo‘shish / ayirish</div>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
              <input
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                placeholder="Ism, username yoki ID bo‘yicha qidirish"
                className={`${inputCls} sm:col-span-2`}
              />
              <input
                type="number"
                value={coinAmount}
                onChange={(e) => setCoinAmount(e.target.value)}
                placeholder="Summa"
                className={inputCls}
              />
              <input
                value={coinNote}
                onChange={(e) => setCoinNote(e.target.value)}
                placeholder="Izoh (majburiy emas)"
                className={inputCls}
              />
            </div>
            <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
              <div className="text-xs text-[#888888] flex-1">
                {coinTarget ? (
                  <span>
                    Tanlangan: <span className="text-[#F5F5F5] font-medium">{coinTarget.displayName}</span> · balans{' '}
                    <span className="font-mono text-[#E7B94D] tabular-nums">{formatCompact(coinTarget.coins)}</span> coin
                  </span>
                ) : (
                  'Pastdagi ro‘yxatdan foydalanuvchini tanlang.'
                )}
              </div>
              <div className="flex gap-2">
                <button
                  onClick={() => adjustCoins(1)}
                  disabled={!coinTarget}
                  className="min-h-[40px] px-4 rounded-xl bg-[#E7B94D] text-[#090909] text-xs font-semibold flex items-center gap-1 disabled:opacity-40"
                >
                  <Plus className="w-4 h-4" /> Qo‘shish
                </button>
                <button
                  onClick={() => adjustCoins(-1)}
                  disabled={!coinTarget}
                  className="min-h-[40px] px-4 rounded-xl bg-[#1F1F1F] border border-[#2A2A2A] text-[#F5F5F5] text-xs font-semibold flex items-center gap-1 disabled:opacity-40"
                >
                  <Minus className="w-4 h-4" /> Ayirish
                </button>
              </div>
            </div>
          </div>
          <div className="divide-y divide-[#222222] rounded-2xl bg-[#151515] border border-[#242424] max-h-[420px] overflow-y-auto">
            {filteredUsers.length === 0 ? (
              <div className="p-6 text-center text-sm text-[#888888]">Foydalanuvchilar topilmadi.</div>
            ) : (
              filteredUsers.map((u) => (
                <button
                  key={u.uid}
                  onClick={() => setCoinTarget(u)}
                  className={`w-full text-left p-3.5 flex items-center justify-between gap-3 ${
                    coinTarget?.uid === u.uid ? 'bg-[#1C1A12]' : ''
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-sm text-[#F5F5F5] truncate">
                      {u.displayName} <span className="text-xs text-[#888888]">@{u.username}</span>
                    </div>
                    <div className="text-[11px] font-mono text-[#888888] truncate">
                      {u.uid.slice(0, 12)}…{u.telegramId ? ` · TG ${u.telegramId}` : ''}
                    </div>
                  </div>
                  <div className="font-mono text-sm text-[#E7B94D] tabular-nums shrink-0">{formatCompact(u.coins)}</div>
                </button>
              ))
            )}
          </div>
        </div>
      )}

      {tab === 'tasks' && (
        <div className="space-y-4">
          <div className="rounded-2xl bg-[#151515] border border-[#242424] p-4 grid grid-cols-1 sm:grid-cols-5 gap-2.5">
            <input value={newTaskTitle} onChange={(e) => setNewTaskTitle(e.target.value)} placeholder="Vazifa nomi" className={`${inputCls} sm:col-span-2`} />
            <input type="number" value={newTaskReward} onChange={(e) => setNewTaskReward(e.target.value)} placeholder="Mukofot" className={inputCls} />
            <select value={newTaskCat} onChange={(e) => setNewTaskCat(e.target.value as TaskCategory)} className={`${inputCls} px-2`}>
              <option value="daily">Daily</option>
              <option value="weekly">Weekly</option>
              <option value="special">Special</option>
              <option value="social">Social</option>
              <option value="event">Event</option>
            </select>
            <button onClick={addTask} className="h-10 rounded-xl bg-[#E7B94D] text-[#090909] font-semibold text-sm flex items-center justify-center gap-1">
              <Plus className="w-4 h-4" /> Qo‘shish
            </button>
            <select value={newTaskMetric} onChange={(e) => setNewTaskMetric(e.target.value as TaskMetric)} className={`${inputCls} px-2`}>
              <option value="taps">taps</option>
              <option value="coins">coins</option>
              <option value="referrals">referrals</option>
              <option value="quizzes_created">quizzes_created</option>
              <option value="social_visit">social_visit</option>
            </select>
            <input type="number" value={newTaskTarget} onChange={(e) => setNewTaskTarget(e.target.value)} placeholder="Maqsad" className={inputCls} />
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
                    await write(db.from('tasks').delete().eq('id', t.id), 'delete_task', t.id, t.title, 'Vazifa o‘chirildi.');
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
            <input value={newAucTitle} onChange={(e) => setNewAucTitle(e.target.value)} placeholder="Lot nomi" className={inputCls} />
            <input type="number" value={newAucPrice} onChange={(e) => setNewAucPrice(e.target.value)} placeholder="Boshlang‘ich narx" className={inputCls} />
            <select value={newAucCat} onChange={(e) => setNewAucCat(e.target.value as AuctionCategory)} className={`${inputCls} px-2`}>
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
                <div className="flex items-center gap-2">
                  {a.status === 'live' && (
                    <button
                      onClick={async () => {
                        await write(db.from('auctions').update({ status: 'ended' }).eq('id', a.id), 'end_auction', a.id, a.title, 'Auksion yakunlandi.');
                      }}
                      className="px-3 py-1.5 rounded-lg bg-[#1F1F1F] text-xs text-[#E7B94D]"
                    >
                      Yakunlash
                    </button>
                  )}
                  <button
                    onClick={async () => {
                      await write(db.from('auctions').delete().eq('id', a.id), 'delete_auction', a.id, a.title, 'Lot o‘chirildi.');
                    }}
                    className="p-2 text-[#888888] hover:text-red-400"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'market' && (
        <div className="space-y-4">
          <div className="rounded-2xl bg-[#151515] border border-[#242424] p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="text-sm font-semibold text-[#F5F5F5]">
                {itemForm.id ? 'Sovg‘a / buyumni tahrirlash' : 'Yangi sovg‘a yoki buyum qo‘shish'}
              </div>
              {itemForm.id && (
                <button onClick={() => setItemForm(EMPTY_MARKET)} className="text-xs text-[#888888] hover:text-[#F5F5F5]">
                  Bekor qilish
                </button>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
              <select
                value={itemForm.kind}
                onChange={(e) => setItemForm({ ...itemForm, kind: e.target.value as 'virtual' | 'reward', category: e.target.value === 'reward' ? 'Real Sovg‘a' : 'Umumiy' })}
                className={`${inputCls} px-2`}
              >
                <option value="reward">Real sovg‘a</option>
                <option value="virtual">Virtual buyum</option>
              </select>
              <input value={itemForm.category} onChange={(e) => setItemForm({ ...itemForm, category: e.target.value })} placeholder="Kategoriya" className={inputCls} />
              <input value={itemForm.title} onChange={(e) => setItemForm({ ...itemForm, title: e.target.value })} placeholder="Nomi" className={`${inputCls} sm:col-span-2`} />
              <input value={itemForm.description} onChange={(e) => setItemForm({ ...itemForm, description: e.target.value })} placeholder="Tavsif" className={`${inputCls} sm:col-span-2`} />
              <input type="number" value={itemForm.price} onChange={(e) => setItemForm({ ...itemForm, price: e.target.value })} placeholder="Narx (coin)" className={inputCls} />
              <input type="number" value={itemForm.stock} onChange={(e) => setItemForm({ ...itemForm, stock: e.target.value })} placeholder="Zaxira (dona)" className={inputCls} />
              <input value={itemForm.imageUrl} onChange={(e) => setItemForm({ ...itemForm, imageUrl: e.target.value })} placeholder="Rasm URL (/img/giftbox.jpg yoki https://...)" className={`${inputCls} sm:col-span-2`} />
              <input value={itemForm.accent} onChange={(e) => setItemForm({ ...itemForm, accent: e.target.value })} placeholder="Rang (#E7B94D)" className={inputCls} />
              <button
                onClick={() => setItemForm({ ...itemForm, active: !itemForm.active })}
                className={`h-10 rounded-xl text-xs font-semibold border ${itemForm.active ? 'bg-[#1C1A12] border-[#E7B94D]/50 text-[#E7B94D]' : 'bg-[#1F1F1F] border-[#2A2A2A] text-[#888888]'}`}
              >
                {itemForm.active ? 'Faol' : 'O‘chiq'}
              </button>
              <button onClick={saveItem} className="h-10 rounded-xl bg-[#E7B94D] text-[#090909] font-semibold text-sm sm:col-span-2 flex items-center justify-center gap-1">
                {itemForm.id ? <Pencil className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
                {itemForm.id ? 'Saqlash' : 'Qo‘shish'}
              </button>
            </div>
          </div>
          <div className="divide-y divide-[#222222] rounded-2xl bg-[#151515] border border-[#242424]">
            {items.length === 0 ? (
              <div className="p-6 text-center text-sm text-[#888888]">Buyumlar yo‘q.</div>
            ) : (
              items.map((item) => (
                <div key={item.id} className="p-3.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-sm text-[#F5F5F5] truncate">
                      {item.title}{' '}
                      <span className="text-[11px] text-[#888888]">· {item.kind === 'reward' ? 'Real sovg‘a' : 'Virtual'}{item.active ? '' : ' · o‘chiq'}</span>
                    </div>
                    <div className="text-xs text-[#888888] tabular-nums truncate">
                      {item.category} · {formatCompact(item.price)} coin · zaxira {item.stock}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button onClick={() => editItem(item)} className="p-2 text-[#888888] hover:text-[#E7B94D]" aria-label="Tahrirlash">
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button onClick={() => deleteItem(item)} className="p-2 text-[#888888] hover:text-red-400" aria-label="O‘chirish">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {tab === 'services' && (
        <div className="space-y-4">
          <div className="rounded-2xl bg-[#151515] border border-[#242424] p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="text-sm font-semibold text-[#F5F5F5]">
                {serviceForm.id ? 'Xizmatni tahrirlash' : 'Yangi xizmat qo‘shish'}
              </div>
              {serviceForm.id && (
                <button onClick={() => setServiceForm(EMPTY_SERVICE)} className="text-xs text-[#888888] hover:text-[#F5F5F5]">
                  Bekor qilish
                </button>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
              <input value={serviceForm.title} onChange={(e) => setServiceForm({ ...serviceForm, title: e.target.value })} placeholder="Xizmat nomi" className={`${inputCls} sm:col-span-2`} />
              <input value={serviceForm.category} onChange={(e) => setServiceForm({ ...serviceForm, category: e.target.value })} placeholder="Kategoriya" className={inputCls} />
              <input type="number" value={serviceForm.price} onChange={(e) => setServiceForm({ ...serviceForm, price: e.target.value })} placeholder="Narx (coin)" className={inputCls} />
              <input value={serviceForm.description} onChange={(e) => setServiceForm({ ...serviceForm, description: e.target.value })} placeholder="Tavsif" className={`${inputCls} sm:col-span-4`} />
              <input value={serviceForm.sellerName} onChange={(e) => setServiceForm({ ...serviceForm, sellerName: e.target.value })} placeholder="Sotuvchi nomi" className={inputCls} />
              <input value={serviceForm.sellerHandle} onChange={(e) => setServiceForm({ ...serviceForm, sellerHandle: e.target.value })} placeholder="@username" className={inputCls} />
              <input type="number" value={serviceForm.deliveryDays} onChange={(e) => setServiceForm({ ...serviceForm, deliveryDays: e.target.value })} placeholder="Topshirish (kun)" className={inputCls} />
              <button
                onClick={() => setServiceForm({ ...serviceForm, active: !serviceForm.active })}
                className={`h-10 rounded-xl text-xs font-semibold border ${serviceForm.active ? 'bg-[#1C1A12] border-[#E7B94D]/50 text-[#E7B94D]' : 'bg-[#1F1F1F] border-[#2A2A2A] text-[#888888]'}`}
              >
                {serviceForm.active ? 'Faol' : 'O‘chiq'}
              </button>
              <button onClick={saveService} className="h-10 rounded-xl bg-[#E7B94D] text-[#090909] font-semibold text-sm sm:col-span-2 flex items-center justify-center gap-1">
                {serviceForm.id ? <Pencil className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
                {serviceForm.id ? 'Saqlash' : 'Qo‘shish'}
              </button>
            </div>
          </div>
          <div className="divide-y divide-[#222222] rounded-2xl bg-[#151515] border border-[#242424]">
            {services.length === 0 ? (
              <div className="p-6 text-center text-sm text-[#888888]">Xizmatlar yo‘q.</div>
            ) : (
              services.map((s) => (
                <div key={s.id} className="p-3.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-sm text-[#F5F5F5] truncate">
                      {s.title} <span className="text-[11px] text-[#888888]">· {s.category}{s.active ? '' : ' · o‘chiq'}</span>
                    </div>
                    <div className="text-xs text-[#888888] tabular-nums truncate">
                      {s.sellerName} · {formatCompact(s.price)} coin · {s.deliveryDays} kun
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button onClick={() => editService(s)} className="p-2 text-[#888888] hover:text-[#E7B94D]" aria-label="Tahrirlash">
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button onClick={() => deleteService(s)} className="p-2 text-[#888888] hover:text-red-400" aria-label="O‘chirish">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {tab === 'promos' && (
        <div className="space-y-4">
          <div className="rounded-2xl bg-[#151515] border border-[#242424] p-4 grid grid-cols-1 sm:grid-cols-4 gap-2.5">
            <input value={newPromoCode} onChange={(e) => setNewPromoCode(e.target.value.toUpperCase())} placeholder="PROMOKOD" className={`${inputCls} font-mono`} />
            <input type="number" value={newPromoReward} onChange={(e) => setNewPromoReward(e.target.value)} placeholder="Mukofot" className={inputCls} />
            <input type="number" value={newPromoMax} onChange={(e) => setNewPromoMax(e.target.value)} placeholder="Limit" className={inputCls} />
            <button onClick={addPromo} className="h-10 rounded-xl bg-[#E7B94D] text-[#090909] font-semibold text-sm">Yaratish</button>
          </div>
          <div className="divide-y divide-[#222222] rounded-2xl bg-[#151515] border border-[#242424]">
            {promos.map((p) => (
              <div key={p.code} className="p-3.5 flex items-center justify-between text-sm gap-3">
                <span className="font-mono font-semibold text-[#E7B94D]">{p.code}</span>
                <span className="text-xs text-[#888888] tabular-nums">+{formatCompact(p.reward)} coin · {p.usedCount}/{p.maxUses}</span>
                <button
                  onClick={async () => {
                    await write(db.from('promo_codes').delete().eq('code', p.code), 'delete_promo', p.code, p.code, 'Promo-kod o‘chirildi.');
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

      {tab === 'quizzes' && (
        <div className="divide-y divide-[#222222] rounded-2xl bg-[#151515] border border-[#242424]">
          {quizzes.length === 0 ? (
            <div className="p-6 text-center text-sm text-[#888888]">Quizlar yo‘q.</div>
          ) : (
            quizzes.map((q) => (
              <div key={q.id} className="p-3.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-sm text-[#F5F5F5] truncate">{q.title}</div>
                  <div className="text-xs text-[#888888] truncate">
                    {q.creatorName} · {q.season} · {q.questionCount} savol · {q.attemptCount} urinish
                  </div>
                </div>
                <button onClick={() => deleteQuiz(q)} className="p-2 text-[#888888] hover:text-red-400 shrink-0" aria-label="O‘chirish">
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'design' && (
        <div className="space-y-4">
          <div className="rounded-2xl bg-[#151515] border border-[#242424] p-5 space-y-4">
            <div className="text-sm font-semibold text-[#F5F5F5]">Sayt orqa foni</div>
            <div className="flex flex-wrap gap-2">
              {([
                ['default', 'Standart'],
                ['color', 'Tayyor rang'],
                ['image', 'Rasm'],
              ] as Array<[BackgroundType, string]>).map(([id, label]) => (
                <button
                  key={id}
                  onClick={() => setBgType(id)}
                  className={`min-h-[38px] px-4 rounded-xl text-xs font-semibold ${
                    bgType === id ? 'bg-[#E7B94D] text-[#090909]' : 'bg-[#1F1F1F] border border-[#2A2A2A] text-[#888888]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {bgType === 'color' && (
              <div className="space-y-3">
                <div className="flex flex-wrap gap-2">
                  {BG_PRESETS.map(([name, color]) => (
                    <button
                      key={color}
                      onClick={() => setBgColor(color)}
                      title={name}
                      className={`flex items-center gap-2 px-3 h-10 rounded-xl border text-xs ${
                        bgColor.toLowerCase() === color.toLowerCase() ? 'border-[#E7B94D] text-[#F5F5F5]' : 'border-[#2A2A2A] text-[#888888]'
                      }`}
                    >
                      <span className="w-5 h-5 rounded-md border border-white/10" style={{ backgroundColor: color }} />
                      {name}
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-3">
                  <input type="color" value={bgColor} onChange={(e) => setBgColor(e.target.value)} className="h-10 w-14 rounded-lg bg-transparent border border-[#2A2A2A]" />
                  <input value={bgColor} onChange={(e) => setBgColor(e.target.value)} className={`${inputCls} w-36 font-mono`} />
                  <span className="text-xs text-[#888888]">O‘z rangingizni tanlang</span>
                </div>
              </div>
            )}

            {bgType === 'image' && (
              <div className="space-y-3">
                <label
                  className={`flex flex-col items-center justify-center gap-2 h-28 rounded-xl border-2 border-dashed border-[#2A2A2A] bg-[#0D0D0D] cursor-pointer hover:border-[#E7B94D]/60 transition-colors ${bgUploading ? 'opacity-60 pointer-events-none' : ''}`}
                >
                  <input type="file" accept="image/*" className="hidden" onChange={pickBgImage} disabled={bgUploading} />
                  {bgUploading ? (
                    <Loader2 className="w-6 h-6 text-[#E7B94D] animate-spin" />
                  ) : (
                    <ImagePlus className="w-6 h-6 text-[#E7B94D]" />
                  )}
                  <span className="text-xs text-[#888888]">
                    {bgUploading ? 'Rasm tayyorlanmoqda...' : 'Telefondan rasm yuklash (bosing)'}
                  </span>
                </label>
                {bgImage.trim() && (
                  <div className="relative h-36 rounded-xl border border-[#2A2A2A] bg-[#0D0D0D] overflow-hidden bg-cover bg-center"
                    style={{ backgroundImage: `linear-gradient(rgba(9,9,9,0.55), rgba(9,9,9,0.8)), url("${bgImage.trim()}")` }}
                  >
                    <button
                      onClick={() => setBgImage('')}
                      className="absolute top-2 right-2 h-8 px-2.5 rounded-lg bg-[#090909]/80 border border-[#2A2A2A] text-[#F5F5F5] text-xs flex items-center gap-1 hover:border-red-400/60"
                    >
                      <X className="w-3.5 h-3.5" /> O‘chirish
                    </button>
                  </div>
                )}
                <div>
                  <label className="text-xs text-[#888888] block mb-1">Asosiy rang (rasm yuklanmaguncha)</label>
                  <div className="flex flex-wrap gap-2 items-center">
                    {BG_PRESETS.map(([name, color]) => (
                      <button
                        key={color}
                        onClick={() => setBgColor(color)}
                        title={name}
                        className={`w-8 h-8 rounded-lg border ${bgColor.toLowerCase() === color.toLowerCase() ? 'border-[#E7B94D]' : 'border-[#2A2A2A]'}`}
                        style={{ backgroundColor: color }}
                      />
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="rounded-2xl bg-[#151515] border border-[#242424] p-5 space-y-4">
            <div className="text-sm font-semibold text-[#F5F5F5]">Majburiy Telegram kanal obunasi</div>
            <button
              onClick={() => setChannelGate((v) => !v)}
              className={`flex items-center justify-between w-full sm:w-72 px-4 h-11 rounded-xl border text-sm ${
                channelGate ? 'bg-[#1C1A12] border-[#E7B94D]/50 text-[#E7B94D]' : 'bg-[#1F1F1F] border-[#2A2A2A] text-[#888888]'
              }`}
            >
              <span>{channelGate ? 'Yoqilgan' : 'O‘chirilgan'}</span>
              <span className={`w-10 h-6 rounded-full p-0.5 transition-colors ${channelGate ? 'bg-[#E7B94D]' : 'bg-[#2A2A2A]'}`}>
                <span className={`block w-5 h-5 rounded-full bg-[#090909] transition-transform ${channelGate ? 'translate-x-4' : ''}`} />
              </span>
            </button>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-xs text-[#888888] block mb-1">Kanal username (@siz)</label>
                <input
                  value={channelUsername}
                  onChange={(e) => setChannelUsername(e.target.value)}
                  placeholder="qazna_kanal"
                  className={`${inputCls} w-full font-mono`}
                />
              </div>
              <div>
                <label className="text-xs text-[#888888] block mb-1">Kanal havolasi</label>
                <input
                  value={channelUrl}
                  onChange={(e) => setChannelUrl(e.target.value)}
                  placeholder="https://t.me/qazna_kanal"
                  className={`${inputCls} w-full font-mono`}
                />
              </div>
            </div>
            <p className="text-[11px] text-[#888888] leading-relaxed">
              Saytga kirganda foydalanuvchidan kanalga obuna bo‘lish so‘raladi. Telegram foydalanuvchilari uchun obuna bot orqali
              tekshiriladi: botni kanalga administrator qilib qo‘shing.
            </p>
          </div>

          <button onClick={saveDesign} className="min-h-[42px] px-5 rounded-xl bg-[#E7B94D] text-[#090909] font-semibold text-sm">
            Dizayn sozlamalarini saqlash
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

      {tab === 'overview' && (
        <div className="rounded-2xl bg-[#151515] border border-[#242424] p-5 space-y-4">
          <div className="text-sm font-semibold text-[#F5F5F5]">Platforma sozlamalari</div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="text-xs text-[#888888] block mb-1">Standart quiz mavsumi</label>
              <select value={defSeason} onChange={(e) => setDefSeason(e.target.value as QuizSeason)} className={`${inputCls} w-full px-3`}>
                <option value="winter">Winter (Qishki Archa)</option>
                <option value="summer">Summer (Yozgi Orol)</option>
              </select>
            </div>
            <div>
              <label className="text-xs text-[#888888] block mb-1">Referral bonusi</label>
              <input type="number" value={refBonus} onChange={(e) => setRefBonus(e.target.value)} className={`${inputCls} w-full`} />
            </div>
            <div>
              <label className="text-xs text-[#888888] block mb-1">Kunlik bonus bazasi</label>
              <input type="number" value={dailyBase} onChange={(e) => setDailyBase(e.target.value)} className={`${inputCls} w-full`} />
            </div>
          </div>
          <div>
            <label className="text-xs text-[#888888] block mb-1">Asosiy ekran e’loni</label>
            <input value={announcement} onChange={(e) => setAnnouncement(e.target.value)} maxLength={240} className={`${inputCls} w-full`} />
          </div>
          <button onClick={saveSettings} className="min-h-[42px] px-5 rounded-xl bg-[#E7B94D] text-[#090909] font-semibold text-sm">
            Sozlamalarni saqlash
          </button>
        </div>
      )}
    </div>
  );
}
