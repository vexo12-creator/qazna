import { useState } from 'react';
import { motion } from 'framer-motion';
import { UserRound } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { BrandLogo } from './BrandLogo';

/** Yangi mehmon hisobida nickname tanlash oynasi */
export function NicknameGate() {
  const { user, profile, updateProfileMeta } = useApp();
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);

  if (!user || !profile || profile.hasNickname !== false) return null;

  const save = async (value: string) => {
    if (busy) return;
    setBusy(true);
    await updateProfileMeta({ displayName: value });
    setBusy(false);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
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
        <h2 className="font-display text-2xl font-semibold text-[#F5F5F5] mb-2">Nickname tanlang</h2>
        <p className="text-sm text-[#999] leading-relaxed mb-5">
          Hisobingiz avtomatik ochildi. Balans va natijalar serverda saqlanadi. Keyinroq boshqa telefonda
          Recovery Code bilan tiklaysiz.
        </p>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void save(name.trim());
          }}
        >
          <div className="relative mb-4">
            <UserRound className="w-4 h-4 text-[#888888] absolute left-4 top-1/2 -translate-y-1/2" />
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={24}
              autoFocus
              placeholder="Masalan: Sardor"
              className="w-full h-12 rounded-xl bg-[#0D0D0D] border border-[#2A2A2A] pl-10 pr-4 text-sm text-[#F5F5F5] outline-none focus:border-[#E7B94D]"
            />
          </div>
          <button
            type="submit"
            disabled={busy || name.trim().length < 2}
            className="w-full h-12 rounded-xl bg-[#E7B94D] text-[#090909] font-semibold text-sm disabled:opacity-50"
          >
            {busy ? 'Saqlanmoqda…' : 'Boshlash'}
          </button>
        </form>
        <button
          onClick={() => void save('Mehmon')}
          disabled={busy}
          className="w-full mt-3 text-xs text-[#888888] hover:text-[#F5F5F5] disabled:opacity-50"
        >
          Keyinroq tanlayman
        </button>
      </motion.div>
    </div>
  );
}
