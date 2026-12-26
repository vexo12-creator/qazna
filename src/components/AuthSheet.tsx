import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Copy, ShieldCheck, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { BrandLogo } from './BrandLogo';

export function AuthSheet() {
  const { authOpen, closeAuth, createRecoveryCode, recoverAccount, user, profile } = useApp();
  const [mode, setMode] = useState<'save' | 'restore'>('save');
  const [busy, setBusy] = useState(false);
  const [code, setCode] = useState('');
  const [recoveryInput, setRecoveryInput] = useState('');
  const [copied, setCopied] = useState(false);

  const createCode = async () => {
    setBusy(true);
    const result = await createRecoveryCode();
    if (result) setCode(result);
    setBusy(false);
  };
  const restore = async () => {
    if (!recoveryInput.trim()) return;
    setBusy(true);
    await recoverAccount(recoveryInput.trim());
    setBusy(false);
  };
  const copyCode = async () => {
    if (!code) return;
    await navigator.clipboard.writeText(code);
    setCopied(true);
  };
  const field = 'w-full h-12 rounded-xl bg-[#0D0D0D] border border-[#2A2A2A] px-4 text-sm outline-none focus:border-[#E7B94D]';

  return (
    <AnimatePresence>
      {authOpen && (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-0 sm:p-4" onClick={closeAuth}>
          <motion.div initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 40, opacity: 0 }} transition={{ duration: 0.22 }} onClick={(e) => e.stopPropagation()} className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl bg-[#151515] border border-[#242424] p-7 pb-safe">
            <div className="flex items-center justify-between mb-6">
              <div className="flex items-center gap-3"><BrandLogo size={32} /><span className="font-display text-lg font-semibold tracking-tight">QAZNA</span></div>
              <button onClick={closeAuth} aria-label="Yopish" className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#888888] hover:text-[#F5F5F5]"><X className="w-5 h-5" /></button>
            </div>
            <div className="flex gap-2 p-1 rounded-xl bg-[#0D0D0D] mb-5">
              <button onClick={() => setMode('save')} className={`flex-1 h-10 rounded-lg text-xs font-semibold ${mode === 'save' ? 'bg-[#E7B94D] text-black' : 'text-[#888]'}`}>Kod yaratish</button>
              <button onClick={() => setMode('restore')} className={`flex-1 h-10 rounded-lg text-xs font-semibold ${mode === 'restore' ? 'bg-[#E7B94D] text-black' : 'text-[#888]'}`}>Hisobni tiklash</button>
            </div>
            {mode === 'save' ? <>
              <h2 className="font-display text-2xl font-semibold mb-2">Hisobingizni saqlang</h2>
              <p className="text-sm text-[#999] leading-relaxed mb-5">QAZNA mehmon hisobi bilan avtomatik ishlaydi. Recovery Code telefon yoki kompyuter almashganda barcha coin va natijalaringizni tiklaydi.</p>
              {profile?.telegramId && (
                <p className="text-[11px] text-[#3B82F6] mb-4">Telegram hisobi ulangan · ID: {profile.telegramId}</p>
              )}
              {code ? <div className="rounded-xl border border-[#E7B94D]/40 bg-[#0D0D0D] p-4 mb-4"><p className="text-[11px] text-[#999] mb-2">SIZNING RECOVERY CODE</p><p className="font-mono text-sm leading-6 break-all text-[#E7B94D]">{code}</p><button onClick={copyCode} className="mt-3 flex items-center gap-2 text-xs text-white"><Copy className="w-4 h-4" />{copied ? 'Nusxalandi' : 'Koddan nusxa olish'}</button></div> : <button disabled={busy || !user} onClick={createCode} className="w-full h-12 rounded-xl bg-[#E7B94D] text-black font-semibold text-sm disabled:opacity-50">{busy ? 'Tayyorlanmoqda…' : 'Recovery Code yaratish'}</button>}
              <p className="text-[11px] text-[#888] mt-4">Kod faqat bir marta ko‘rsatiladi. Uni hech kimga yubormang va xavfsiz joyda saqlang.</p>
            </> : <>
              <h2 className="font-display text-2xl font-semibold mb-2">Hisobni tiklash</h2>
              <p className="text-sm text-[#999] leading-relaxed mb-5">Avval saqlab qo‘ygan Recovery Code’ingizni kiriting. Eski qurilmadagi sessiya yopiladi va bu qurilmada avvalgi hisob ochiladi.</p>
              <input value={recoveryInput} onChange={(e) => setRecoveryInput(e.target.value.toUpperCase())} placeholder="QZ-XXXX-XXXX-…" autoCapitalize="characters" className={`${field} font-mono mb-3`} />
              <button disabled={busy || !recoveryInput.trim()} onClick={restore} className="w-full h-12 rounded-xl bg-[#E7B94D] text-black font-semibold text-sm disabled:opacity-50">{busy ? 'Tekshirilmoqda…' : 'Hisobni tiklash'}</button>
            </>}
            <div className="mt-5 flex items-center justify-center gap-2 text-xs text-[#888]"><ShieldCheck className="w-4 h-4 text-[#E7B94D]" /><span>Parol va email talab qilinmaydi.</span></div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
