import { isConfigured, rows, db } from '../lib/api';
import { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  ListChecks,
  Send,
  Sparkles,
  Users,
} from 'lucide-react';
import { FriendQuizSection } from '../components/quiz/FriendQuizSection';
import { useApp } from '../context/AppContext';
import { getTaskProgress, TASK_CATEGORY_LABELS } from '../lib/catalog';
import { buildShareUrl, copyToClipboard, formatCoins } from '../lib/economy';
import { shareViaTelegram } from '../lib/telegram';
import type { ReferralRecord, TaskCategory, TaskItem } from '../types/domain';

type TasksSubTab = 'quiz' | 'tasks' | 'friends';

export function TasksView() {
  const {
    profile,
    user,
    openAuth,
    notify,
    claimedTaskIds,
    claimTaskReward,
    applyReferralCode,
    recordSocialVisit,
    socialVisits,
    myBidCount,
    settings,
  } = useApp();

  const [subTab, setSubTab] = useState<TasksSubTab>('quiz');
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [category, setCategory] = useState<'all' | TaskCategory>('all');
  const [referrals, setReferrals] = useState<ReferralRecord[]>([]);
  const [refInput, setRefInput] = useState('');

  useEffect(() => {
    if (!isConfigured) return;
    rows<TaskItem>(db.from('tasks').select('*').eq('active', true).order('sortOrder').limit(40)).then(setTasks);
  }, []);

  useEffect(() => {
    if (!user) {
      setReferrals([]);
      return;
    }
    rows<ReferralRecord>(db.from('referrals').select('*').eq('referrerUid', user.uid).limit(40)).then(setReferrals);
  }, [user]);

  // Pre-fill pending referral code from URL/Telegram start_param
  useEffect(() => {
    try {
      const pending = localStorage.getItem('qazna_pending_ref');
      if (pending) setRefInput(pending);
    } catch {
      // Ignore
    }
  }, []);

  const filteredTasks = tasks.filter((t) => category === 'all' || t.category === category);
  const referralUrl = profile ? buildShareUrl({ ref: profile.referralCode }) : buildShareUrl({});

  return (
    <div className="w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-4 pb-8">
      <div className="mb-6">
        <h1 className="font-display text-3xl font-semibold text-[#F5F5F5]">Vazifalar va Do‘stlar</h1>
        <p className="text-sm text-[#888888] mt-1">
          Friend Quiz o‘yini, kunlik topshiriqlar va do‘st taklif qilish tizimi.
        </p>
      </div>

      {/* Sub-navigation */}
      <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#151515] border border-[#242424] mb-6 overflow-x-auto max-w-full">
        {[
          { id: 'quiz', label: 'Friend Quiz', icon: Sparkles },
          { id: 'tasks', label: 'Vazifalar', icon: ListChecks },
          { id: 'friends', label: 'Do‘stlar', icon: Users },
        ].map((t) => {
          const Icon = t.icon;
          const active = subTab === t.id;
          return (
            <button
              key={t.id}
              onClick={() => setSubTab(t.id as TasksSubTab)}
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

      {subTab === 'quiz' && <FriendQuizSection />}

      {subTab === 'tasks' && (
        <div className="space-y-5">
          {/* Category Filter */}
          <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
            {(Object.keys(TASK_CATEGORY_LABELS) as Array<'all' | TaskCategory>).map((cat) => (
              <button
                key={cat}
                onClick={() => setCategory(cat)}
                className={`min-h-[38px] px-3.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                  category === cat
                    ? 'bg-[#F5F5F5] text-[#090909]'
                    : 'bg-[#151515] border border-[#242424] text-[#888888] hover:text-[#F5F5F5]'
                }`}
              >
                {TASK_CATEGORY_LABELS[cat]}
              </button>
            ))}
          </div>

          {filteredTasks.length === 0 ? (
            <div className="rounded-2xl bg-[#151515] border border-[#242424] p-8 text-center text-sm text-[#888888]">
              Bu kategoriyada hozircha faol vazifa yo‘q.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredTasks.map((task) => {
                const claimed = claimedTaskIds.includes(task.id);
                const progress = getTaskProgress(task, profile, socialVisits, myBidCount);
                const pct = Math.min(100, Math.round((progress / task.target) * 100));
                const done = progress >= task.target;
                return (
                  <div
                    key={task.id}
                    className="rounded-2xl bg-[#151515] border border-[#242424] p-5 flex flex-col justify-between gap-4"
                  >
                    <div>
                      <div className="flex items-center justify-between text-xs text-[#888888] mb-1.5">
                        <span>{TASK_CATEGORY_LABELS[task.category]}</span>
                        <span className="font-mono text-[#E7B94D] tabular-nums">+{formatCoins(task.reward)}</span>
                      </div>
                      <h3 className="font-display text-lg font-semibold text-[#F5F5F5]">{task.title}</h3>
                      <p className="text-sm text-[#888888] mt-1">{task.description}</p>
                      <div className="mt-4">
                        <div className="flex justify-between text-[11px] text-[#888888] mb-1 tabular-nums">
                          <span>Jarayon</span>
                          <span>{Math.min(progress, task.target)} / {task.target}</span>
                        </div>
                        <div className="h-1.5 bg-[#222222] rounded-full overflow-hidden">
                          <div
                            className="h-full bg-[#E7B94D] transition-all duration-300"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    </div>

                    {claimed ? (
                      <div className="min-h-[42px] rounded-xl bg-[#1E1E1E] text-[#888888] text-sm font-medium flex items-center justify-center gap-1.5">
                        <Check className="w-4 h-4 text-[#E7B94D]" /> Olindi
                      </div>
                    ) : task.metric === 'social_visit' && !done ? (
                      <button
                        onClick={() => {
                          recordSocialVisit(task.id);
                          notify('Kanalga o‘tish qayd etildi. Endi mukofotni oling!', 'success');
                        }}
                        className="min-h-[42px] rounded-xl bg-[#1F1F1F] text-[#F5F5F5] text-sm font-medium hover:bg-[#2A2A2A]"
                      >
                        Bajarish
                      </button>
                    ) : (
                      <button
                        disabled={!done && Boolean(user)}
                        onClick={() =>
                          user
                            ? claimTaskReward(task.id)
                            : openAuth()
                        }
                        className={`min-h-[42px] rounded-xl text-sm font-semibold transition-colors ${
                          done || !user
                            ? 'bg-[#E7B94D] text-[#090909] hover:bg-[#F3CC6C]'
                            : 'bg-[#1F1F1F] text-[#666666] cursor-not-allowed'
                        }`}
                      >
                        {user ? (done ? 'Mukofotni olish' : 'Jarayonda') : 'Kirish va olish'}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {subTab === 'friends' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 space-y-5">
            <div className="rounded-2xl bg-[#151515] border border-[#242424] p-6 space-y-4">
              <div>
                <div className="text-xs text-[#888888] mb-1">Shaxsiy taklif tizimi</div>
                <h2 className="font-display text-2xl font-semibold text-[#F5F5F5]">
                  Har bir do‘st uchun +{formatCoins(settings?.referralBonus ?? 1500)} coin
                </h2>
                <p className="text-sm text-[#888888] mt-1">
                  Referral havolangizni Telegram yoki boshqa tarmoqlarda ulashing. Takroriy hisoblarga qarshi himoyalangan.
                </p>
              </div>

              {user && profile ? (
                <>
                  <div className="rounded-xl bg-[#0D0D0D] border border-[#262626] p-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-[11px] text-[#888888]">Sizning kodingiz</div>
                      <div className="font-mono text-base font-bold text-[#E7B94D] truncate">
                        {profile.referralCode}
                      </div>
                    </div>
                    <button
                      onClick={async () => {
                        const ok = await copyToClipboard(referralUrl);
                        notify(ok ? 'Havola nusxalandi.' : 'Nusxalab bo‘lmadi.', ok ? 'success' : 'error');
                      }}
                      className="min-h-[40px] px-3.5 rounded-lg bg-[#1F1F1F] text-[#F5F5F5] text-xs font-medium flex items-center gap-1.5 shrink-0"
                    >
                      <Copy className="w-3.5 h-3.5" /> Nusxa
                    </button>
                  </div>

                  <button
                    onClick={() =>
                      shareViaTelegram(
                        `QAZNA platformasiga qo‘shil va boshlash bonusi ol! Kodim: ${profile.referralCode}`,
                        referralUrl,
                      )
                    }
                    className="w-full min-h-[46px] rounded-xl bg-[#E7B94D] text-[#090909] font-semibold text-sm flex items-center justify-center gap-2 hover:bg-[#F3CC6C]"
                  >
                    <Send className="w-4 h-4" /> Telegram orqali ulashish
                  </button>
                </>
              ) : (
                <button
                  onClick={openAuth}
                  className="w-full min-h-[46px] rounded-xl bg-[#E7B94D] text-[#090909] font-semibold text-sm"
                >
                  Havola olish uchun kiring
                </button>
              )}
            </div>

            {/* Enter referral code */}
            {user && profile && !profile.referredBy && (
              <div className="rounded-2xl bg-[#151515] border border-[#242424] p-5 space-y-3">
                <div className="text-sm font-semibold text-[#F5F5F5]">Do‘stingiz kodini kiritish</div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={refInput}
                    onChange={(e) => setRefInput(e.target.value.toUpperCase())}
                    placeholder="Masalan: QZ12AB34"
                    maxLength={16}
                    className="flex-1 h-11 rounded-xl bg-[#0D0D0D] border border-[#2A2A2A] px-3.5 text-sm font-mono text-[#F5F5F5] focus:outline-none focus:border-[#E7B94D]"
                  />
                  <button
                    onClick={() => applyReferralCode(refInput)}
                    className="min-h-[44px] px-5 rounded-xl bg-[#F5F5F5] text-[#090909] font-semibold text-sm whitespace-nowrap"
                  >
                    Faollashtirish
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="lg:col-span-5 rounded-2xl bg-[#151515] border border-[#242424] p-5">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-display text-lg font-semibold text-[#F5F5F5]">Taklif qilinganlar</h3>
              <span className="font-mono text-sm text-[#E7B94D] tabular-nums">{referrals.length}</span>
            </div>
            {referrals.length === 0 ? (
              <p className="text-sm text-[#888888] py-8 text-center">
                Hali do‘stlar qo‘shilmagan. Birinchi taklifni yuboring.
              </p>
            ) : (
              <div className="divide-y divide-[#222222]">
                {referrals.map((r) => (
                  <div key={r.referredUid} className="py-3 flex items-center justify-between">
                    <span className="text-sm text-[#F5F5F5]">{r.referredName}</span>
                    <span className="font-mono text-xs text-[#E7B94D] tabular-nums">
                      +{formatCoins(r.bonusCoins)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
