import { errorText, isConfigured, rows, rpc, db } from '../lib/api';
import { useEffect, useState } from 'react';
import { LogOut, Plus, Send, Shield, Users } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { formatCompact } from '../lib/economy';
import type { ClanItem, ClanMember, ClanMessage } from '../types/domain';

export function ClanPanel() {
  const { user, profile, openAuth, notify, applyProfile } = useApp();
  const [clans, setClans] = useState<ClanItem[]>([]);
  const [members, setMembers] = useState<ClanMember[]>([]);
  const [messages, setMessages] = useState<ClanMessage[]>([]);
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const [tag, setTag] = useState('');
  const [desc, setDesc] = useState('');
  const [msgText, setMsgText] = useState('');

  const loadClans = async () => {
    if (!isConfigured) return;
    setClans(await rows<ClanItem>(db.from('clans').select('*').order('totalCoins', { ascending: false }).limit(20)));
  };

  useEffect(() => {
    void loadClans();
  }, []);

  useEffect(() => {
    if (!profile?.clanId) {
      setMembers([]);
      setMessages([]);
      return;
    }
    rows<ClanMember>(db.from('clan_members').select('*').eq('clanId', profile.clanId).order('contribution', { ascending: false }).limit(25)).then(setMembers);
    rows<ClanMessage>(db.from('clan_messages').select('*').eq('clanId', profile.clanId).order('id', { ascending: false }).limit(25)).then((m) => setMessages(m.reverse()));
  }, [profile?.clanId]);

  const run = async (fn: string, args: Record<string, unknown>, ok: string) => {
    if (!user || !profile) {
      openAuth();
      return false;
    }
    try {
      applyProfile(await rpc(fn, args));
      await loadClans();
      notify(ok, 'success');
      return true;
    } catch (e) {
      notify(errorText(e), 'error');
      return false;
    }
  };

  const createClan = async () => {
    if (await run('create_clan', { p_name: name, p_tag: tag, p_desc: desc }, 'Klan yaratildi.')) {
      setCreating(false);
      setName('');
      setTag('');
      setDesc('');
    }
  };
  const joinClan = (clan: ClanItem) => void run('join_clan', { p_id: clan.id }, `${clan.name} klaniga qo‘shildingiz.`);
  const leaveClan = () => void run('leave_clan', {}, 'Klandan chiqdingiz.');

  const sendMessage = async () => {
    if (!msgText.trim()) return;
    try {
      const msg = await rpc<ClanMessage>('send_clan_message', { p_text: msgText });
      setMessages((prev) => [...prev, msg]);
      setMsgText('');
    } catch (e) {
      notify(errorText(e), 'error');
    }
  };

  const myClan = clans.find((c) => c.id === profile?.clanId);

  return (
    <div className="space-y-5">
      {myClan ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 space-y-4">
            <div className="rounded-2xl bg-[#151515] border border-[#242424] p-5 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-xs text-[#E7B94D] font-mono">[{myClan.tag}]</div>
                  <h3 className="font-display text-2xl font-semibold text-[#F5F5F5]">{myClan.name}</h3>
                  <p className="text-sm text-[#888888] mt-1">{myClan.description}</p>
                </div>
                <button
                  onClick={leaveClan}
                  className="min-h-[38px] px-3 rounded-lg bg-[#1F1F1F] text-[#888888] hover:text-[#F5F5F5] text-xs flex items-center gap-1.5 shrink-0"
                >
                  <LogOut className="w-3.5 h-3.5" /> Chiqish
                </button>
              </div>
              <div className="grid grid-cols-3 gap-3 pt-2 border-t border-[#222222]">
                <div>
                  <div className="text-[11px] text-[#888888]">A’zolar</div>
                  <div className="font-mono text-base font-semibold tabular-nums">{myClan.memberCount}</div>
                </div>
                <div>
                  <div className="text-[11px] text-[#888888]">Jami Coin</div>
                  <div className="font-mono text-base font-semibold text-[#E7B94D] tabular-nums">{formatCompact(myClan.totalCoins)}</div>
                </div>
                <div>
                  <div className="text-[11px] text-[#888888]">Haftalik</div>
                  <div className="font-mono text-base font-semibold tabular-nums">{formatCompact(myClan.weeklyCoins)}</div>
                </div>
              </div>
            </div>

            {/* Clan Chat */}
            <div className="rounded-2xl bg-[#151515] border border-[#242424] p-5 space-y-3">
              <h4 className="font-display text-base font-semibold text-[#F5F5F5]">Klan chati</h4>
              <div className="max-h-56 overflow-y-auto space-y-2 pr-1">
                {messages.length === 0 ? (
                  <p className="text-xs text-[#888888] py-4 text-center">Hali xabarlar yo‘q. Salom yozing!</p>
                ) : (
                  messages.map((m) => (
                    <div key={m.id} className="rounded-xl bg-[#0D0D0D] px-3.5 py-2">
                      <div className="text-[11px] text-[#E7B94D] font-medium">{m.authorName}</div>
                      <div className="text-sm text-[#F5F5F5]">{m.text}</div>
                    </div>
                  ))
                )}
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={msgText}
                  onChange={(e) => setMsgText(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && void sendMessage()}
                  placeholder="Xabar yozing..."
                  maxLength={280}
                  className="flex-1 h-10 rounded-xl bg-[#0D0D0D] border border-[#2A2A2A] px-3 text-sm text-[#F5F5F5] focus:outline-none focus:border-[#E7B94D]"
                />
                <button
                  onClick={sendMessage}
                  className="min-h-[40px] min-w-[44px] rounded-xl bg-[#E7B94D] text-[#090909] flex items-center justify-center"
                >
                  <Send className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>

          <div className="lg:col-span-5 rounded-2xl bg-[#151515] border border-[#242424] p-5">
            <h4 className="font-display text-base font-semibold text-[#F5F5F5] mb-3">A’zolar ro‘yxati</h4>
            <div className="divide-y divide-[#222222]">
              {members.map((mem) => (
                <div key={mem.uid} className="py-2.5 flex items-center justify-between">
                  <div>
                    <div className="text-sm text-[#F5F5F5]">{mem.displayName}</div>
                    <div className="text-[11px] text-[#888888]">{mem.role}</div>
                  </div>
                  <div className="font-mono text-xs text-[#E7B94D] tabular-nums">{formatCompact(mem.contribution)}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-display text-xl font-semibold text-[#F5F5F5]">Klanlar</h3>
              <p className="text-xs text-[#888888]">Jamoa bilan haftalik reytingda kurashing.</p>
            </div>
            <button
              onClick={() => (user ? setCreating((v) => !v) : openAuth())}
              className="min-h-[40px] px-4 rounded-xl bg-[#E7B94D] text-[#090909] text-sm font-semibold flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" /> Klan yaratish
            </button>
          </div>

          {creating && (
            <div className="rounded-2xl bg-[#151515] border border-[#242424] p-5 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Klan nomi"
                  maxLength={40}
                  className="sm:col-span-2 h-11 rounded-xl bg-[#0D0D0D] border border-[#2A2A2A] px-3.5 text-sm text-[#F5F5F5]"
                />
                <input
                  value={tag}
                  onChange={(e) => setTag(e.target.value.toUpperCase())}
                  placeholder="TEG (QZN)"
                  maxLength={6}
                  className="h-11 rounded-xl bg-[#0D0D0D] border border-[#2A2A2A] px-3.5 text-sm font-mono text-[#F5F5F5]"
                />
              </div>
              <input
                value={desc}
                onChange={(e) => setDesc(e.target.value)}
                placeholder="Klan tavsifi"
                maxLength={180}
                className="w-full h-11 rounded-xl bg-[#0D0D0D] border border-[#2A2A2A] px-3.5 text-sm text-[#F5F5F5]"
              />
              <button onClick={createClan} className="min-h-[42px] px-5 rounded-xl bg-[#E7B94D] text-[#090909] font-semibold text-sm">
                Saqlash
              </button>
            </div>
          )}

          {clans.length === 0 ? (
            <div className="rounded-2xl bg-[#151515] border border-[#242424] p-8 text-center">
              <Users className="w-8 h-8 text-[#888888] mx-auto mb-2" />
              <div className="text-sm text-[#888888]">Hali klanlar yaratilmagan. Birinchi bo‘lib yarating!</div>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {clans.map((c) => (
                <div key={c.id} className="rounded-2xl bg-[#151515] border border-[#242424] p-5 flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-xs text-[#E7B94D] font-mono">
                      <Shield className="w-3.5 h-3.5" /> [{c.tag}]
                    </div>
                    <h4 className="font-display text-lg font-semibold text-[#F5F5F5] truncate">{c.name}</h4>
                    <div className="text-xs text-[#888888] tabular-nums">
                      {c.memberCount} a’zo · {formatCompact(c.totalCoins)} coin
                    </div>
                  </div>
                  <button
                    onClick={() => joinClan(c)}
                    className="min-h-[40px] px-4 rounded-xl bg-[#1F1F1F] hover:bg-[#E7B94D] hover:text-[#090909] text-[#F5F5F5] text-sm font-medium shrink-0 transition-colors"
                  >
                    Qo‘shilish
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
