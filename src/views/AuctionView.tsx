import { errorText, isConfigured, rows, rpc, db } from '../lib/api';
import { useEffect, useState } from 'react';
import {
  Briefcase,
  Clock,
  Gavel,
  PackageCheck,
  RefreshCw,
  Star,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { AUCTION_CATEGORY_LABELS, SERVICE_CATEGORY_LABELS } from '../lib/catalog';
import { formatCoins, formatCountdown } from '../lib/economy';
import type {
  AuctionCategory,
  AuctionItem,
  OrderItem,
  ServiceCategory,
  ServiceItem,
} from '../types/domain';

type MarketTab = 'auctions' | 'services' | 'orders';

export function AuctionView() {
  const {
    user,
    profile,
    openAuth,
    displayCoins,
    notify,
    applyProfile,
    refreshProfile,
  } = useApp();

  const [tab, setTab] = useState<MarketTab>('auctions');
  const [auctions, setAuctions] = useState<AuctionItem[]>([]);
  const [auctionCat, setAuctionCat] = useState<'all' | AuctionCategory>('all');
  const [services, setServices] = useState<ServiceItem[]>([]);
  const [serviceCat, setServiceCat] = useState<'all' | ServiceCategory>('all');
  const [orders, setOrders] = useState<OrderItem[]>([]);
  const [nowMs, setNowMs] = useState(Date.now());
  const [bidTarget, setBidTarget] = useState<AuctionItem | null>(null);
  const [bidAmount, setBidAmount] = useState('');
  const [serviceTarget, setServiceTarget] = useState<ServiceItem | null>(null);
  const [serviceContact, setServiceContact] = useState('');
  const [serviceNote, setServiceNote] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const t = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, []);

  const loadData = async () => {
    if (!isConfigured) return;
    const [a, sv] = await Promise.all([
      rows<AuctionItem>(db.from('auctions').select('*').order('endsAt').limit(30)),
      rows<ServiceItem>(db.from('services').select('*').eq('active', true).limit(30)),
    ]);
    setAuctions(a);
    setServices(sv);
  };

  useEffect(() => {
    void loadData();
    void refreshProfile(); // boshqalar o‘tib ketgan bo‘lsa, qaytgan tanga ko‘rinadi
    const t = window.setInterval(() => void loadData(), 10_000);
    return () => window.clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  useEffect(() => {
    if (!user) {
      setOrders([]);
      return;
    }
    rows<OrderItem>(db.from('orders').select('*').eq('buyerUid', user.uid).order('createdAt', { ascending: false }).limit(30)).then(setOrders);
  }, [user, tab]);

  const submitBid = async () => {
    if (!bidTarget) return;
    if (!user || !profile) return openAuth();
    const minRequired = bidTarget.bidCount === 0 ? bidTarget.startPrice : bidTarget.currentBid + bidTarget.minStep;
    const numeric = Math.floor(Number(bidAmount));
    if (!Number.isFinite(numeric) || numeric < minRequired) {
      notify(`Minimal taklif: ${formatCoins(minRequired)} coin`, 'error');
      return;
    }
    if (numeric > displayCoins) {
      notify('Balansingiz yetarli emas.', 'error');
      return;
    }
    if (bidTarget.endsAt <= Date.now()) {
      notify('Bu auksion allaqachon tugagan.', 'error');
      return;
    }
    setBusy(true);
    try {
      applyProfile(await rpc('place_bid', { p_auction: bidTarget.id, p_amount: numeric }));
      await loadData();
      setBidTarget(null);
      setBidAmount('');
      notify(`Taklif qabul qilindi: ${formatCoins(numeric)} coin`, 'success');
    } catch (error) {
      notify(errorText(error), 'error');
    } finally {
      setBusy(false);
    }
  };

  const orderService = async () => {
    if (!serviceTarget) return;
    if (!user || !profile) return openAuth();
    if (!serviceContact.trim()) {
      notify('Bog‘lanish uchun Telegram yoki telefon raqamini kiriting.', 'error');
      return;
    }
    if (displayCoins < serviceTarget.price) {
      notify('Balansingiz yetarli emas.', 'error');
      return;
    }
    setBusy(true);
    try {
      applyProfile(await rpc('order_service', { p_id: serviceTarget.id, p_contact: serviceContact, p_note: serviceNote }));
      setServiceTarget(null);
      setServiceContact('');
      setServiceNote('');
      notify('Buyurtma muvaffaqiyatli yuborildi.', 'success');
    } catch (error) {
      notify(errorText(error), 'error');
    } finally {
      setBusy(false);
    }
  };

  const filteredAuctions = auctions.filter((a) => auctionCat === 'all' || a.category === auctionCat);
  const filteredServices = services.filter((s) => serviceCat === 'all' || s.category === serviceCat);

  return (
    <div className="w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-4 pb-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
        <div>
          <h1 className="font-display text-3xl font-semibold text-[#F5F5F5]">Auksion va Xizmatlar</h1>
          <p className="text-sm text-[#888888] mt-1">
            Aniq mahsulotlar uchun ochiq virtual-coin takliflari va raqamli xizmatlar bozori.
          </p>
        </div>
        <div className="text-left sm:text-right">
          <div className="text-xs text-[#888888]">Mavjud balans</div>
          <div className="font-mono tabular-nums text-2xl font-bold text-[#E7B94D]">
            {formatCoins(displayCoins)}
          </div>
        </div>
      </div>

      {/* Outbid refund claim banner */}

      {/* Tabs */}
      <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#151515] border border-[#242424] mb-6 overflow-x-auto max-w-full">
        {[
          { id: 'auctions', label: 'Auksion', icon: Gavel },
          { id: 'services', label: 'Xizmatlar bozori', icon: Briefcase },
          { id: 'orders', label: 'Buyurtmalar', icon: PackageCheck },
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              onClick={() => setTab(t.id as MarketTab)}
              className={`min-h-[40px] px-4 py-2 rounded-lg text-sm font-medium flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors ${
                tab === t.id ? 'bg-[#E7B94D] text-[#090909]' : 'text-[#888888] hover:text-[#F5F5F5]'
              }`}
            >
              <Icon className="w-4 h-4" />
              {t.label}
            </button>
          );
        })}
      </div>

      {tab === 'auctions' && (
        <div className="space-y-5">
          <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
            {(Object.keys(AUCTION_CATEGORY_LABELS) as Array<'all' | AuctionCategory>).map((c) => (
              <button
                key={c}
                onClick={() => setAuctionCat(c)}
                className={`min-h-[38px] px-3.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 ${
                  auctionCat === c
                    ? 'bg-[#F5F5F5] text-[#090909]'
                    : 'bg-[#151515] border border-[#242424] text-[#888888] hover:text-[#F5F5F5]'
                }`}
              >
                {AUCTION_CATEGORY_LABELS[c]}
              </button>
            ))}
          </div>

          {filteredAuctions.length === 0 ? (
            <div className="rounded-2xl bg-[#151515] border border-[#242424] p-8 text-center text-sm text-[#888888]">
              Bu kategoriyada faol auksion lotlari mavjud emas.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {filteredAuctions.map((auc) => {
                const ended = auc.endsAt <= nowMs || auc.status !== 'live';
                const nextMin = auc.bidCount === 0 ? auc.startPrice : auc.currentBid + auc.minStep;
                return (
                  <div key={auc.id} className="rounded-2xl bg-[#151515] border border-[#242424] overflow-hidden flex flex-col">
                    <div className="aspect-[4/3] bg-[#0D0D0D] overflow-hidden">
                      {auc.imageUrl ? (
                        <img src={auc.imageUrl} alt={auc.title} referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center"><Gavel className="w-10 h-10 text-[#E7B94D]" /></div>
                      )}
                    </div>
                    <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                      <div>
                        <div className="flex items-center justify-between text-xs text-[#888888] mb-1.5">
                          <span>{AUCTION_CATEGORY_LABELS[auc.category]}</span>
                          <span className="flex items-center gap-1 font-mono tabular-nums text-[#D4D4D4]">
                            <Clock className="w-3.5 h-3.5 text-[#E7B94D]" />
                            {formatCountdown(auc.endsAt, nowMs)}
                          </span>
                        </div>
                        <h3 className="font-display text-lg font-semibold text-[#F5F5F5]">{auc.title}</h3>
                        <p className="text-sm text-[#888888] mt-1 line-clamp-2">{auc.description}</p>

                        <div className="mt-4 pt-3 border-t border-[#222222] flex items-end justify-between">
                          <div>
                            <div className="text-[11px] text-[#888888]">Joriy taklif</div>
                            <div className="font-mono tabular-nums text-xl font-bold text-[#E7B94D]">
                              {formatCoins(auc.currentBid)}
                            </div>
                          </div>
                          <div className="text-right text-[11px] text-[#888888] tabular-nums">
                            <div>{auc.bidCount} taklif</div>
                            {auc.highestBidderName && <div className="text-[#D4D4D4] truncate max-w-[120px]">{auc.highestBidderName}</div>}
                          </div>
                        </div>
                      </div>

                      <button
                        disabled={ended}
                        onClick={() => {
                          if (!user) return openAuth();
                          setBidTarget(auc);
                          setBidAmount(String(nextMin));
                        }}
                        className="w-full min-h-[44px] rounded-xl bg-[#E7B94D] text-[#090909] font-semibold text-sm hover:bg-[#F3CC6C] disabled:bg-[#222222] disabled:text-[#666666]"
                      >
                        {ended ? 'Yakunlangan' : `Taklif berish (${formatCoins(nextMin)}+) `}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {tab === 'services' && (
        <div className="space-y-5">
          <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
            {(Object.keys(SERVICE_CATEGORY_LABELS) as Array<'all' | ServiceCategory>).map((c) => (
              <button
                key={c}
                onClick={() => setServiceCat(c)}
                className={`min-h-[38px] px-3.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 ${
                  serviceCat === c
                    ? 'bg-[#F5F5F5] text-[#090909]'
                    : 'bg-[#151515] border border-[#242424] text-[#888888] hover:text-[#F5F5F5]'
                }`}
              >
                {SERVICE_CATEGORY_LABELS[c]}
              </button>
            ))}
          </div>

          {filteredServices.length === 0 ? (
            <div className="rounded-2xl bg-[#151515] border border-[#242424] p-8 text-center text-sm text-[#888888]">
              Hozircha bu kategoriyada xizmatlar yo‘q.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredServices.map((srv) => (
                <div key={srv.id} className="rounded-2xl bg-[#151515] border border-[#242424] p-5 flex flex-col justify-between gap-4">
                  <div>
                    <div className="flex items-center justify-between text-xs text-[#888888] mb-2">
                      <span>{SERVICE_CATEGORY_LABELS[srv.category]}</span>
                      <span className="flex items-center gap-1 text-[#E7B94D] tabular-nums">
                        <Star className="w-3.5 h-3.5 fill-[#E7B94D]" /> {srv.rating.toFixed(1)} ({srv.ratingCount})
                      </span>
                    </div>
                    <h3 className="font-display text-lg font-semibold text-[#F5F5F5]">{srv.title}</h3>
                    <p className="text-sm text-[#888888] mt-1">{srv.description}</p>
                    <div className="mt-3 text-xs text-[#888888]">
                      Sotuvchi: <span className="text-[#D4D4D4]">{srv.sellerName}</span> · Muddat: {srv.deliveryDays} kun
                    </div>
                  </div>
                  <button
                    onClick={() => (user ? setServiceTarget(srv) : openAuth())}
                    className="w-full min-h-[44px] rounded-xl bg-[#F5F5F5] text-[#090909] font-semibold text-sm px-4 flex items-center justify-between hover:bg-white"
                  >
                    <span>Buyurtma berish</span>
                    <span className="font-mono tabular-nums">{formatCoins(srv.price)}</span>
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'orders' && (
        <div>
          {!user ? (
            <div className="rounded-2xl bg-[#151515] border border-[#242424] p-8 text-center">
              <p className="text-sm text-[#888888] mb-4">Buyurtmalar tarixini ko‘rish uchun kiring.</p>
              <button onClick={openAuth} className="min-h-[42px] px-5 rounded-xl bg-[#E7B94D] text-[#090909] font-semibold text-sm">
                Kirish
              </button>
            </div>
          ) : orders.length === 0 ? (
            <div className="rounded-2xl bg-[#151515] border border-[#242424] p-8 text-center text-sm text-[#888888]">
              Hali buyurtmalaringiz yo‘q.
            </div>
          ) : (
            <div className="divide-y divide-[#222222] rounded-2xl bg-[#151515] border border-[#242424] overflow-hidden">
              {orders.map((ord) => (
                <div key={ord.id} className="p-4 flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-[#F5F5F5] truncate">{ord.itemTitle}</div>
                    <div className="text-xs text-[#888888] mt-0.5">
                      {ord.itemType} · Holat: <span className="text-[#E7B94D]">{ord.status}</span>
                    </div>
                  </div>
                  <div className="font-mono tabular-nums text-sm font-semibold text-[#F5F5F5] shrink-0">
                    {formatCoins(ord.price)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Bid Modal */}
      {bidTarget && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4" onClick={() => setBidTarget(null)}>
          <div onClick={(e) => e.stopPropagation()} className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl bg-[#151515] border border-[#242424] p-6 pb-safe space-y-4">
            <h3 className="font-display text-xl font-semibold text-[#F5F5F5]">{bidTarget.title}</h3>
            <p className="text-sm text-[#888888]">
              Joriy taklif: <span className="font-mono text-[#E7B94D]">{formatCoins(bidTarget.currentBid)}</span> · Minimal qadam: <span className="font-mono">{formatCoins(bidTarget.minStep)}</span>
            </p>
            <input
              type="number"
              value={bidAmount}
              onChange={(e) => setBidAmount(e.target.value)}
              className="w-full h-12 rounded-xl bg-[#0D0D0D] border border-[#2A2A2A] px-4 text-base font-mono text-[#F5F5F5] focus:outline-none focus:border-[#E7B94D]"
            />
            <div className="flex gap-3">
              <button onClick={() => setBidTarget(null)} className="flex-1 min-h-[44px] rounded-xl bg-[#1F1F1F] text-[#F5F5F5] text-sm font-medium">
                Bekor qilish
              </button>
              <button disabled={busy} onClick={submitBid} className="flex-1 min-h-[44px] rounded-xl bg-[#E7B94D] text-[#090909] text-sm font-semibold hover:bg-[#F3CC6C]">
                {busy ? 'Yuborilmoqda...' : 'Taklifni tasdiqlash'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Service Order Modal */}
      {serviceTarget && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4" onClick={() => setServiceTarget(null)}>
          <div onClick={(e) => e.stopPropagation()} className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl bg-[#151515] border border-[#242424] p-6 pb-safe space-y-4">
            <h3 className="font-display text-xl font-semibold text-[#F5F5F5]">{serviceTarget.title}</h3>
            <div className="text-sm text-[#E7B94D] font-mono tabular-nums">{formatCoins(serviceTarget.price)} coin</div>
            <input
              type="text"
              value={serviceContact}
              onChange={(e) => setServiceContact(e.target.value)}
              placeholder="Telegram @username yoki telefon"
              maxLength={120}
              className="w-full h-11 rounded-xl bg-[#0D0D0D] border border-[#2A2A2A] px-3.5 text-sm text-[#F5F5F5] focus:outline-none focus:border-[#E7B94D]"
            />
            <textarea
              value={serviceNote}
              onChange={(e) => setServiceNote(e.target.value)}
              placeholder="Qisqa izoh yoki texnik talablar"
              rows={3}
              maxLength={280}
              className="w-full rounded-xl bg-[#0D0D0D] border border-[#2A2A2A] p-3.5 text-sm text-[#F5F5F5] focus:outline-none focus:border-[#E7B94D]"
            />
            <div className="flex gap-3">
              <button onClick={() => setServiceTarget(null)} className="flex-1 min-h-[44px] rounded-xl bg-[#1F1F1F] text-[#F5F5F5] text-sm font-medium">
                Bekor qilish
              </button>
              <button disabled={busy} onClick={orderService} className="flex-1 min-h-[44px] rounded-xl bg-[#E7B94D] text-[#090909] text-sm font-semibold">
                {busy ? 'Yuborilmoqda...' : 'Buyurtma berish'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
