import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Megaphone } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { apiRequest, errorText } from '../lib/api';
import { getTelegramWebApp } from '../lib/telegram';
import { BrandLogo } from './BrandLogo';

const okKey = (uid: string) => `qazna_channel_ok_${uid}`;

/** Majburiy Telegram kanal obunasi oynasi */
export function ChannelGate() {
  const { user, profile, settings, isAdmin, notify } = useApp();
  const [verified, setVerified] = useState(false);
  const [busy, setBusy] = useState(false);

  const uid = user?.uid || '';
  useEffect(() => {
    if (!uid) {
      setVerified(false);
      return;
    }
    try {
      setVerified(localStorage.getItem(okKey(uid)) === '1');
    } catch {
      setVerified(false);
    }
  }, [uid]);

  const enabled = Boolean(settings?.channelGate);
  const username = String(settings?.channelUsername || '').trim().replace(/^@/, '');
  const url = String(settings?.channelUrl || '').trim() || (username ? `https://t.me/${username}` : '');

  if (!enabled || !url || !user || !profile || isAdmin || verified) return null;

  const openChannel = () => {
    const tg = getTelegramWebApp();
    if (tg?.openTelegramLink && url.startsWith('https://t.me/')) tg.openTelegramLink(url);
    else window.open(url, '_blank', 'noopener,noreferrer');
  };

  const check = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const res = await apiRequest<{ ok: boolean; error?: string }>('POST', '/api/channel/check', {});
      if (res.ok) {
        try {
          localStorage.setItem(okKey(user.uid), '1');
        } catch {
          // Ignore storage errors
        }
        setVerified(true);
        notify('Kanal obunasi tasdiqlandi.', 'success');
      } else {
        notify(res.error || 'Kanalga a’zo bo‘ling.', 'error');
      }
    } catch (e) {
      notify(errorText(e), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/85 backdrop-blur-sm p-4">
      <motion.div
        initial={{ y: 24, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.22 }}
        className="w-full max-w-sm rounded-2xl bg-[#151515] border border-[#242424] p-7"
      >
        <div className="flex items-center gap-3 mb-5">
          <BrandLogo size={30} />
          <span className="font-display text-lg font-semibold tracking-tight text-[#F5F5F5]">QAZNA</span>
        </div>
        <div className="w-12 h-12 rounded-xl bg-[#1F1F1F] flex items-center justify-center mb-4">
          <Megaphone className="w-6 h-6 text-[#E7B94D]" />
        </div>
        <h2 className="font-display text-2xl font-semibold text-[#F5F5F5] mb-2">Kanalga obuna bo‘ling</h2>
        <p className="text-sm text-[#999] leading-relaxed mb-5">
          QAZNA’dan foydalanish uchun rasmiy Telegram kanalimizga a’zo bo‘ling. Obuna bo‘lgach, «Tekshirish» tugmasini bosing.
        </p>
        {username && (
          <p className="font-mono text-xs text-[#E7B94D] mb-4">@{username}</p>
        )}
        <button
          onClick={openChannel}
          className="w-full h-12 rounded-xl bg-[#151515] border border-[#E7B94D]/50 text-[#E7B94D] font-semibold text-sm mb-3"
        >
          Kanalga o‘tish
        </button>
        <button
          onClick={check}
          disabled={busy}
          className="w-full h-12 rounded-xl bg-[#E7B94D] text-[#090909] font-semibold text-sm disabled:opacity-50"
        >
          {busy ? 'Tekshirilmoqda…' : 'Obuna bo‘ldim — tekshirish'}
        </button>
      </motion.div>
    </div>
  );
}
