import { errorText, isConfigured, rows, rpc, db } from '../lib/api';
import { useEffect, useState } from 'react';
import {
  BatteryCharging,
  Check,
  Flame,
  Gift,
  Palette,
  RefreshCw,
  ShoppingBag,
  Sparkles,
  Zap,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { BOOST_CATALOG, getBoostCost } from '../lib/catalog';
import { formatCoins } from '../lib/economy';
import type { BoostLevels, MarketItem } from '../types/domain';

type BoostSection = 'boosts' | 'market' | 'rewards';

const BOOST_ICONS: Record<keyof BoostLevels, typeof Zap> = {
  multitap: Zap,
  energyLimit: BatteryCharging,
  energyRecovery: RefreshCw,
  autoRecharge: Sparkles,
  tempMultiplier: Flame,
  specialBoost: Sparkles,
};

export function BoostView() {
  const {
    profile,
    user,
    openAuth,
    displayCoins,
    upgradeBoost,
    updateProfileMeta,
    applyProfile,
    notify,
  } = useApp();

  const [section, setSection] = useState<BoostSection>('boosts');
  const [marketItems, setMarketItems] = useState<MarketItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [rewardModal, setRewardModal] = useState<MarketItem | null>(null);
  const [contactInfo, setContactInfo] = useState('');

  useEffect(() => {
    if (!isConfigured) return;
    setLoading(true);
    rows<MarketItem>(db.from('market_items').select('*').eq('active', true).limit(40))
      .then(setMarketItems)
      .finally(() => setLoading(false));
  }, []);

  const buyVirtualItem = async (item: MarketItem) => {
    if (!user || !profile) return openAuth();
    if (profile.inventory.includes(item.id)) {
      if (item.category === 'Coin Skins') {
        const mappedSkin =
          item.id === 'skin_obsidian_gold'
            ? 'obsidian_gold'
            : item.id === 'skin_platinum'
              ? 'platinum_silver'
              : item.id;
        await updateProfileMeta({ coinSkinId: mappedSkin });
      } else if (item.category === 'Profile Frames') {
        const mappedFrame =
          item.id === 'frame_gold_halo'
            ? 'gold_halo'
            : item.id === 'frame_obsidian_crest'
              ? 'obsidian_crest'
              : item.id;
        await updateProfileMeta({ frameId: mappedFrame });
      }
      return;
    }
    if (displayCoins < item.price) {
      notify('Balansingiz yetarli emas.', 'error');
      return;
    }
    setBusyId(item.id);
    try {
      applyProfile(await rpc('buy_item', { p_id: item.id }));
      notify(`${item.title} inventaringizga qo‘shildi.`, 'success');
    } catch (err) {
      notify(errorText(err), 'error');
    } finally {
      setBusyId(null);
    }
  };

  const submitRealReward = async () => {
    if (!rewardModal) return;
    if (!user || !profile) return openAuth();
    if (!contactInfo.trim()) {
      notify('Yetkazib berish yoki aloqa ma’lumotini kiriting.', 'error');
      return;
    }
    setBusyId(rewardModal.id);
    try {
      applyProfile(await rpc('buy_item', { p_id: rewardModal.id, p_contact: contactInfo }));
      setMarketItems((prev) => prev.map((m) => (m.id === rewardModal.id ? { ...m, stock: Math.max(0, m.stock - 1) } : m)));
      setRewardModal(null);
      setContactInfo('');
      notify('Buyurtma yuborildi. Admin tasdiqlagandan so‘ng topshiriladi.', 'success');
    } catch (err) {
      notify(errorText(err), 'error');
    } finally {
      setBusyId(null);
    }
  };

  const virtualItems = marketItems.filter((m) => m.kind === 'virtual');
  const rewardItems = marketItems.filter((m) => m.kind === 'reward');

  return (
    <div className="w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-4 pb-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
        <div>
          <h1 className="font-display text-3xl font-semibold text-[#F5F5F5]">Boost va Bozor</h1>
          <p className="text-sm text-[#888888] mt-1">
            Bosish kuchi, coin skinlari va real sovg‘alar markazi.
          </p>
        </div>
        <div className="text-left sm:text-right">
          <div className="text-xs text-[#888888]">Mavjud balans</div>
          <div className="font-mono tabular-nums text-2xl font-bold text-[#E7B94D]">
            {formatCoins(displayCoins)}
          </div>
        </div>
      </div>

      {/* Interactive segmented tabs */}
      <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#151515] border border-[#242424] mb-6 overflow-x-auto max-w-full">
        {[
          { id: 'boosts', label: 'Boostlar', icon: Zap },
          { id: 'market', label: 'Coin Market', icon: Palette },
          { id: 'rewards', label: 'Real Sovg‘alar', icon: Gift },
        ].map((t) => {
          const Icon = t.icon;
          const active = section === t.id;
          return (
            <button
              key={t.id}
              onClick={() => setSection(t.id as BoostSection)}
              className={`min-h-[40px] px-4 py-2 rounded-lg text-sm font-medium flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 ${
                active ? 'bg-[#E7B94D] text-[#090909]' : 'text-[#888888] hover:text-[#F5F5F5]'
              }`}
            >
              <Icon className="w-4 h-4" />
              {t.label}
            </button>
          );
        })}
      </div>

      {section === 'boosts' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {BOOST_CATALOG.map((meta) => {
            const Icon = BOOST_ICONS[meta.key];
            const lvl = profile?.boostLevels?.[meta.key] ?? 0;
            const cost = getBoostCost(meta, lvl);
            const maxed = lvl >= meta.maxLevel;
            const affordable = displayCoins >= cost;
            return (
              <div
                key={meta.key}
                className="rounded-2xl bg-[#151515] border border-[#242424] p-5 flex flex-col justify-between gap-5"
              >
                <div>
                  <div className="flex items-start justify-between gap-3 mb-3">
                    <div className="w-11 h-11 rounded-xl bg-[#1F1F1F] flex items-center justify-center">
                      <Icon className="w-5 h-5 text-[#E7B94D]" />
                    </div>
                    <span className="text-xs text-[#888888] tabular-nums">
                      {meta.durationMinutes ? `${meta.durationMinutes} daqiqa` : `Daraja ${lvl}/${meta.maxLevel}`}
                    </span>
                  </div>
                  <h3 className="font-display text-lg font-semibold text-[#F5F5F5]">{meta.name}</h3>
                  <p className="text-sm text-[#888888] mt-1 leading-relaxed">{meta.description}</p>
                  <div className="mt-3 text-xs font-medium text-[#E7B94D]">{meta.effectLabel(lvl)}</div>
                </div>

                <button
                  onClick={() => upgradeBoost(meta.key)}
                  disabled={maxed}
                  className={`w-full min-h-[44px] rounded-xl px-4 py-2.5 text-sm font-semibold flex items-center justify-between transition-colors ${
                    maxed
                      ? 'bg-[#1D1D1D] text-[#666666] cursor-not-allowed'
                      : affordable
                        ? 'bg-[#E7B94D] text-[#090909] hover:bg-[#F3CC6C]'
                        : 'bg-[#1F1F1F] text-[#F5F5F5] hover:bg-[#272727]'
                  }`}
                >
                  <span>{maxed ? 'Maksimum' : meta.durationMinutes ? 'Faollashtirish' : 'Yangilash'}</span>
                  {!maxed && <span className="font-mono tabular-nums">{formatCoins(cost)}</span>}
                </button>
              </div>
            );
          })}
        </div>
      )}

      {section === 'market' && (
        <div>
          {loading ? (
            <div className="py-12 text-center text-sm text-[#888888]">Yuklanmoqda...</div>
          ) : virtualItems.length === 0 ? (
            <div className="rounded-2xl bg-[#151515] border border-[#242424] p-8 text-center">
              <ShoppingBag className="w-8 h-8 text-[#888888] mx-auto mb-3" />
              <div className="text-base font-medium text-[#F5F5F5]">Coin Market hozircha bo‘sh</div>
              <p className="text-sm text-[#888888] mt-1">
                Administrator yangi skin va ramkalar qo‘shganda shu yerda ko‘rinadi.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {virtualItems.map((item) => {
                const owned = profile?.inventory?.includes(item.id) ?? false;
                return (
                  <div key={item.id} className="rounded-2xl bg-[#151515] border border-[#242424] p-5 flex flex-col justify-between gap-4">
                    <div>
                      <div className="aspect-[16/9] rounded-xl bg-[#0D0D0D] overflow-hidden mb-4 flex items-center justify-center border border-[#202020]">
                        {item.imageUrl ? (
                          <img
                            src={item.imageUrl}
                            alt={item.title}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div
                            className="w-16 h-16 rounded-full"
                            style={{ border: `3px solid ${item.accent || '#E7B94D'}` }}
                          />
                        )}
                      </div>
                      <div className="text-xs text-[#888888] mb-1">{item.category}</div>
                      <h3 className="font-display text-lg font-semibold text-[#F5F5F5]">{item.title}</h3>
                      <p className="text-sm text-[#888888] mt-1">{item.description}</p>
                    </div>
                    <button
                      disabled={busyId === item.id}
                      onClick={() => buyVirtualItem(item)}
                      className={`w-full min-h-[44px] rounded-xl px-4 py-2.5 text-sm font-semibold flex items-center justify-between transition-colors ${
                        owned
                          ? 'bg-[#1F1F1F] text-[#E7B94D] border border-[#E7B94D]/40'
                          : 'bg-[#E7B94D] text-[#090909] hover:bg-[#F3CC6C]'
                      }`}
                    >
                      <span className="flex items-center gap-1.5">
                        {owned && <Check className="w-4 h-4" />}
                        {owned ? 'Olingan · Ishlatish' : 'Sotib olish'}
                      </span>
                      {!owned && <span className="font-mono tabular-nums">{formatCoins(item.price)}</span>}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {section === 'rewards' && (
        <div className="space-y-4">
          <div className="rounded-xl bg-[#151515] border border-[#242424] px-4 py-3 text-xs text-[#888888] leading-relaxed">
            Real sovg‘alar faqat administrator tasdiqlagan va oldindan ajratilgan miqdor asosida topshiriladi. Virtual coin avtomatik real pulga teng emas.
          </div>

          {rewardItems.length === 0 ? (
            <div className="rounded-2xl bg-[#151515] border border-[#242424] p-8 text-center">
              <Gift className="w-8 h-8 text-[#888888] mx-auto mb-3" />
              <div className="text-base font-medium text-[#F5F5F5]">Real sovg‘alar hozircha qo‘shilmagan</div>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {rewardItems.map((item) => (
                <div key={item.id} className="rounded-2xl bg-[#151515] border border-[#242424] overflow-hidden flex flex-col">
                  <div className="aspect-[4/3] bg-[#0D0D0D] overflow-hidden">
                    {item.imageUrl ? (
                      <img src={item.imageUrl} alt={item.title} referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center"><Gift className="w-10 h-10 text-[#E7B94D]" /></div>
                    )}
                  </div>
                  <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                    <div>
                      <div className="text-xs text-[#888888] mb-1">
                        {item.category} · Mavjud: {item.stock} dona
                      </div>
                      <h3 className="font-display text-lg font-semibold text-[#F5F5F5]">{item.title}</h3>
                      <p className="text-sm text-[#888888] mt-1">{item.description}</p>
                    </div>
                    <button
                      disabled={item.stock <= 0}
                      onClick={() => (user ? setRewardModal(item) : openAuth())}
                      className="w-full min-h-[44px] rounded-xl bg-[#E7B94D] text-[#090909] font-semibold text-sm px-4 flex items-center justify-between hover:bg-[#F3CC6C] disabled:opacity-40"
                    >
                      <span>{item.stock > 0 ? 'So‘rov yuborish' : 'Tugagan'}</span>
                      <span className="font-mono tabular-nums">{formatCoins(item.price)}</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Real Reward Order Modal */}
      {rewardModal && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setRewardModal(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl bg-[#151515] border border-[#242424] p-6 pb-safe space-y-4"
          >
            <h3 className="font-display text-xl font-semibold text-[#F5F5F5]">{rewardModal.title}</h3>
            <p className="text-sm text-[#888888]">
              Narxi: <span className="font-mono text-[#E7B94D]">{formatCoins(rewardModal.price)} coin</span>. Administrator siz bilan bog‘lanishi uchun Telegram username yoki telefon raqamingizni qoldiring.
            </p>
            <input
              type="text"
              value={contactInfo}
              onChange={(e) => setContactInfo(e.target.value)}
              placeholder="@username yoki +998 90 ..."
              maxLength={120}
              className="w-full h-11 rounded-xl bg-[#0D0D0D] border border-[#2A2A2A] px-3.5 text-sm text-[#F5F5F5] placeholder-[#666666] focus:outline-none focus:border-[#E7B94D]"
            />
            <div className="flex gap-3">
              <button
                onClick={() => setRewardModal(null)}
                className="flex-1 min-h-[44px] rounded-xl bg-[#1F1F1F] text-[#F5F5F5] text-sm font-medium"
              >
                Bekor qilish
              </button>
              <button
                disabled={busyId === rewardModal.id}
                onClick={submitRealReward}
                className="flex-1 min-h-[44px] rounded-xl bg-[#E7B94D] text-[#090909] text-sm font-semibold hover:bg-[#F3CC6C]"
              >
                Tasdiqlash
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
