import { errorText, isConfigured, rows, rpc, db } from '../../lib/api';
import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowLeft,
  Check,
  Copy,
  Download,
  Plus,
  Send,
  Snowflake,
  Sun,
  Trophy,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import {
  getQuizVerdict,
  READY_QUIZ_QUESTIONS,
} from '../../lib/catalog';
import {
  buildShareUrl,
  copyToClipboard,
  downloadQuizResultCard,
} from '../../lib/economy';
import { shareViaTelegram, triggerHaptic } from '../../lib/telegram';
import type { QuizAttempt, QuizItem, QuizQuestion, QuizSeason } from '../../types/domain';
import { SummerIslandStage } from './SummerIslandStage';
import { WinterTreeStage } from './WinterTreeStage';

type QuizMode = 'hub' | 'create' | 'play' | 'result' | 'history';

export function FriendQuizSection() {
  const {
    user,
    profile,
    openAuth,
    notify,
    applyProfile,
    deepQuizId,
    setDeepQuizId,
  } = useApp();

  const [mode, setMode] = useState<QuizMode>('hub');
  const [quizzes, setQuizzes] = useState<QuizItem[]>([]);
  const [loading, setLoading] = useState(true);

  // Create quiz state
  const [title, setTitle] = useState('');
  const [season, setSeason] = useState<QuizSeason>('winter');
  const [questionCount, setQuestionCount] = useState<5 | 10 | 15>(10);
  const [questions, setQuestions] = useState<QuizQuestion[]>(() =>
    READY_QUIZ_QUESTIONS.slice(0, 10).map((q) => ({ ...q, options: [...q.options] as [string, string, string, string] })),
  );
  const [editingIdx, setEditingIdx] = useState(0);
  const [creating, setCreating] = useState(false);

  // Play quiz state
  const [activeQuiz, setActiveQuiz] = useState<QuizItem | null>(null);
  const [qIndex, setQIndex] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [wrongCount, setWrongCount] = useState(0);
  const [pickedOption, setPickedOption] = useState<number | null>(null);
  const answersRef = useRef<number[]>([]);
  const [attempts, setAttempts] = useState<QuizAttempt[]>([]);
  const [lastResult, setLastResult] = useState<QuizAttempt | null>(null);
  const [selectedHistoryQuiz, setSelectedHistoryQuiz] = useState<QuizItem | null>(null);

  const loadQuizzes = async () => {
    setLoading(true);
    if (isConfigured) {
      setQuizzes(await rows<QuizItem>(db.from('quizzes').select('*').eq('active', true).order('createdAt', { ascending: false }).limit(25)));
    }
    setLoading(false);
  };

  useEffect(() => {
    void loadQuizzes();
  }, []);

  // Support deep link ?quiz=<id>
  useEffect(() => {
    if (!deepQuizId) return;
    db.from('quizzes').select('*').eq('id', deepQuizId).maybeSingle().then(({ data }) => {
      if (data) startQuiz(data as QuizItem);
      else notify('Bu havoladagi test topilmadi.', 'error');
      setDeepQuizId(null);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deepQuizId]);

  const handleCountChange = (cnt: 5 | 10 | 15) => {
    setQuestionCount(cnt);
    setQuestions((prev) => {
      const next = prev.slice(0, cnt);
      while (next.length < cnt) {
        const src = READY_QUIZ_QUESTIONS[next.length % READY_QUIZ_QUESTIONS.length];
        next.push({ text: src.text, options: [...src.options] as [string, string, string, string], correctIndex: src.correctIndex });
      }
      return next;
    });
    if (editingIdx >= cnt) setEditingIdx(0);
  };

  const updateCurrentQuestion = (patch: Partial<QuizQuestion>) => {
    setQuestions((prev) =>
      prev.map((q, i) => (i === editingIdx ? { ...q, ...patch } : q)),
    );
  };

  const updateOption = (optIdx: number, val: string) => {
    setQuestions((prev) =>
      prev.map((q, i) => {
        if (i !== editingIdx) return q;
        const nextOpts = [...q.options] as [string, string, string, string];
        nextOpts[optIdx] = val;
        return { ...q, options: nextOpts };
      }),
    );
  };

  const saveQuiz = async () => {
    if (!user || !profile) return openAuth();
    const cleanTitle = title.trim();
    if (cleanTitle.length < 2) {
      notify('Test nomini kiriting (kamida 2 belgi).', 'error');
      return;
    }
    const cleanQuestions = questions.slice(0, questionCount).map((q) => ({
      text: q.text.trim().slice(0, 140) || 'Savol',
      options: q.options.map((o, idx) => o.trim().slice(0, 60) || `Variant ${idx + 1}`) as [string, string, string, string],
      correctIndex: Math.max(0, Math.min(3, q.correctIndex)),
    }));
    setCreating(true);
    try {
      const res = await rpc('create_quiz', { p_title: cleanTitle, p_season: season, p_questions: cleanQuestions });
      const newQuiz = res.quiz as QuizItem;
      const quizId = newQuiz.id;
      applyProfile(res.profile);
      setQuizzes((prev) => [newQuiz, ...prev]);
      setActiveQuiz(newQuiz);
      setTitle('');
      notify(res.rewarded ? 'Test yaratildi! +300 coin bonus berildi.' : 'Test yaratildi.', 'success');
      const url = buildShareUrl({ quiz: quizId });
      await copyToClipboard(url);
      notify('Test havolasi nusxalandi!', 'info');
      setMode('hub');
    } catch (error) {
      notify(errorText(error), 'error');
    } finally {
      setCreating(false);
    }
  };

  const startQuiz = (quiz: QuizItem) => {
    setActiveQuiz(quiz);
    setQIndex(0);
    setCorrectCount(0);
    setWrongCount(0);
    setPickedOption(null);
    setLastResult(null);
    answersRef.current = [];
    setMode('play');
  };

  const answerQuestion = async (optIdx: number) => {
    if (!activeQuiz || pickedOption !== null) return;
    const currentQ = activeQuiz.questions[qIndex];
    const isCorrect = optIdx === currentQ.correctIndex;
    setPickedOption(optIdx);
    answersRef.current[qIndex] = optIdx;

    const nextCorrect = correctCount + (isCorrect ? 1 : 0);
    const nextWrong = wrongCount + (isCorrect ? 0 : 1);
    setCorrectCount(nextCorrect);
    setWrongCount(nextWrong);
    triggerHaptic(isCorrect ? 'success' : 'error', true);

    window.setTimeout(async () => {
      if (qIndex + 1 < activeQuiz.questionCount) {
        setQIndex((i) => i + 1);
        setPickedOption(null);
      } else {
        const percent = Math.round((nextCorrect / activeQuiz.questionCount) * 100);
        const verdict = getQuizVerdict(percent);
        const attempt: QuizAttempt = {
          quizId: activeQuiz.id,
          takerUid: user?.uid || 'guest',
          takerName: profile?.displayName || 'Mehmon',
          correctCount: nextCorrect,
          wrongCount: nextWrong,
          totalQuestions: activeQuiz.questionCount,
          percent,
          verdict,
          season: activeQuiz.season,
        };
        setLastResult(attempt);
        setMode('result');

        // Persist real attempt when signed in
        if (user && profile) {
          try {
            const res = await rpc('submit_quiz', { p_quiz: activeQuiz.id, p_answers: answersRef.current });
            applyProfile(res.profile);
            if (res.reward > 0) notify(`Quiz mukofoti: +${res.reward} coin`, 'success');
            void loadQuizzes();
          } catch (error) {
            notify(`Natija saqlanmadi: ${errorText(error)}`, 'error');
          }
        }
      }
    }, 820);
  };

  const openHistory = async (quiz: QuizItem) => {
    setSelectedHistoryQuiz(quiz);
    setMode('history');
    setAttempts(await rows<QuizAttempt>(db.from('quiz_attempts').select('*').eq('quizId', quiz.id).order('percent', { ascending: false }).limit(30)));
  };

  const copyQuizLink = async (quizId: string) => {
    const ok = await copyToClipboard(buildShareUrl({ quiz: quizId }));
    notify(ok ? 'Test havolasi nusxalandi.' : 'Nusxalab bo‘lmadi.', ok ? 'success' : 'error');
  };

  const shareQuizTg = (quiz: QuizItem) => {
    shareViaTelegram(
      `${quiz.creatorName} senga "${quiz.title}" Friend Quiz yubordi! Mening haqimda qanchalik bilishingni sina:`,
      buildShareUrl({ quiz: quiz.id }),
    );
  };

  // PLAY MODE (Dedicated Seasonal Winter/Summer UI!)
  if (mode === 'play' && activeQuiz) {
    const currentQ = activeQuiz.questions[qIndex];
    const isWinter = activeQuiz.season === 'winter';
    return (
      <div
        className={`rounded-3xl p-4 sm:p-6 border ${
          isWinter
            ? 'bg-gradient-to-b from-[#091526] to-[#0C1D33] border-[#25446B]'
            : 'bg-gradient-to-b from-[#096F9D] to-[#0C5076] border-[#38BDF8]/50'
        }`}
      >
        <div className="flex items-center justify-between mb-4">
          <button
            onClick={() => setMode('hub')}
            className="min-h-[40px] px-3 rounded-xl bg-black/25 text-white text-sm flex items-center gap-1.5 hover:bg-black/40"
          >
            <ArrowLeft className="w-4 h-4" /> Chiqish
          </button>
          <div className="text-xs text-white/85 font-medium tabular-nums">
            Savol {qIndex + 1} / {activeQuiz.questionCount}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
          <div className="lg:col-span-5">
            {isWinter ? (
              <WinterTreeStage
                correctCount={correctCount}
                totalQuestions={activeQuiz.questionCount}
                lastAddedIndex={pickedOption === currentQ.correctIndex ? correctCount - 1 : null}
              />
            ) : (
              <SummerIslandStage
                correctCount={correctCount}
                totalQuestions={activeQuiz.questionCount}
              />
            )}
          </div>

          <div className="lg:col-span-7 space-y-4">
            <div>
              <div className="text-xs text-white/75 mb-1">
                {activeQuiz.creatorName} · {isWinter ? 'Qishki Archa' : 'Yozgi Orol'}
              </div>
              <h2 className="font-display text-2xl font-semibold text-white">
                {currentQ.text}
              </h2>
            </div>

            <div className="grid grid-cols-1 gap-2.5">
              {currentQ.options.map((opt, idx) => {
                const answered = pickedOption !== null;
                const isPicked = pickedOption === idx;
                const isCorrect = idx === currentQ.correctIndex;
                let cls = 'bg-white/10 hover:bg-white/20 text-white border-white/20';
                if (answered) {
                  if (isCorrect) cls = 'bg-[#10B981]/90 text-white border-[#34D399]';
                  else if (isPicked) cls = 'bg-[#EF4444]/85 text-white border-[#F87171]';
                  else cls = 'bg-white/5 text-white/50 border-white/10';
                }
                return (
                  <motion.button
                    key={idx}
                    whileTap={{ scale: 0.985 }}
                    disabled={answered}
                    onClick={() => answerQuestion(idx)}
                    className={`min-h-[50px] w-full rounded-2xl border px-4 py-3 text-left text-sm font-medium flex items-center justify-between transition-colors ${cls}`}
                  >
                    <span>{opt}</span>
                    {answered && isCorrect && <Check className="w-4 h-4 shrink-0" />}
                    {answered && isPicked && !isCorrect && <X className="w-4 h-4 shrink-0" />}
                  </motion.button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // RESULT MODE (Dedicated Seasonal Result Card)
  if (mode === 'result' && activeQuiz && lastResult) {
    const isWinter = activeQuiz.season === 'winter';
    return (
      <div
        className={`rounded-3xl p-6 border ${
          isWinter
            ? 'bg-gradient-to-b from-[#091526] to-[#0C1D33] border-[#25446B]'
            : 'bg-gradient-to-b from-[#0A77A6] to-[#0B5074] border-[#38BDF8]/50'
        }`}
      >
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          <div className="lg:col-span-5">
            {isWinter ? (
              <WinterTreeStage
                correctCount={lastResult.correctCount}
                totalQuestions={lastResult.totalQuestions}
              />
            ) : (
              <SummerIslandStage
                correctCount={lastResult.correctCount}
                totalQuestions={lastResult.totalQuestions}
              />
            )}
          </div>

          <div className="lg:col-span-7 text-center lg:text-left space-y-4">
            <div className="text-xs text-white/80">
              {activeQuiz.creatorName} testi · {isWinter ? 'Qishki Archa' : 'Yozgi Orol'}
            </div>
            <div className="font-mono tabular-nums text-6xl font-bold text-[#FDE047]">
              {lastResult.percent}%
            </div>
            <h2 className="font-display text-2xl font-semibold text-white">{lastResult.verdict}</h2>
            <p className="text-sm text-white/85 tabular-nums">
              To‘g‘ri: {lastResult.correctCount} · Noto‘g‘ri: {lastResult.wrongCount} · Jami: {lastResult.totalQuestions}
            </p>

            <div className="flex flex-wrap gap-3 pt-2 justify-center lg:justify-start">
              <button
                onClick={() =>
                  downloadQuizResultCard({
                    season: activeQuiz.season,
                    creatorName: activeQuiz.creatorName,
                    takerName: lastResult.takerName,
                    quizTitle: activeQuiz.title,
                    correct: lastResult.correctCount,
                    wrong: lastResult.wrongCount,
                    total: lastResult.totalQuestions,
                    percent: lastResult.percent,
                    verdict: lastResult.verdict,
                  })
                }
                className="min-h-[44px] px-4 rounded-xl bg-[#E7B94D] text-[#090909] font-semibold text-sm flex items-center gap-2 hover:bg-[#F3CC6C]"
              >
                <Download className="w-4 h-4" /> Natija kartasi (PNG)
              </button>
              <button
                onClick={() => shareQuizTg(activeQuiz)}
                className="min-h-[44px] px-4 rounded-xl bg-white/15 text-white font-medium text-sm flex items-center gap-2 hover:bg-white/25"
              >
                <Send className="w-4 h-4" /> Telegramda ulashish
              </button>
              <button
                onClick={() => setMode('hub')}
                className="min-h-[44px] px-4 rounded-xl bg-black/25 text-white font-medium text-sm hover:bg-black/40"
              >
                Boshqa testlar
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // CREATE MODE
  if (mode === 'create') {
    const q = questions[editingIdx];
    return (
      <div className="rounded-3xl bg-[#151515] border border-[#242424] p-5 sm:p-6 space-y-5">
        <div className="flex items-center justify-between">
          <button
            onClick={() => setMode('hub')}
            className="min-h-[40px] px-3 rounded-xl bg-[#1F1F1F] text-[#F5F5F5] text-sm flex items-center gap-1.5"
          >
            <ArrowLeft className="w-4 h-4" /> Orqaga
          </button>
          <span className="text-xs text-[#E7B94D]">+300 coin bonus</span>
        </div>

        <h2 className="font-display text-2xl font-semibold text-[#F5F5F5]">Yangi Friend Quiz yaratish</h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs text-[#888888] mb-1.5">Test nomi</label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={80}
              placeholder="Masalan: Meni qanchalik bilasan?"
              className="w-full h-11 rounded-xl bg-[#0D0D0D] border border-[#2A2A2A] px-3.5 text-sm text-[#F5F5F5] focus:outline-none focus:border-[#E7B94D]"
            />
          </div>

          <div>
            <label className="block text-xs text-[#888888] mb-1.5">Savollar soni</label>
            <div className="grid grid-cols-3 gap-2">
              {([5, 10, 15] as const).map((cnt) => (
                <button
                  key={cnt}
                  type="button"
                  onClick={() => handleCountChange(cnt)}
                  className={`h-11 rounded-xl text-sm font-semibold tabular-nums transition-colors ${
                    questionCount === cnt
                      ? 'bg-[#E7B94D] text-[#090909]'
                      : 'bg-[#0D0D0D] border border-[#2A2A2A] text-[#F5F5F5]'
                  }`}
                >
                  {cnt} ta
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Season picker */}
        <div>
          <label className="block text-xs text-[#888888] mb-1.5">Mavsum tanlash</label>
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setSeason('winter')}
              className={`rounded-2xl p-4 text-left border transition-all ${
                season === 'winter'
                  ? 'bg-gradient-to-br from-[#0F2642] to-[#193B62] border-[#E7B94D]'
                  : 'bg-[#101010] border-[#262626] opacity-75'
              }`}
            >
              <Snowflake className="w-5 h-5 text-[#93C5FD] mb-1.5" />
              <div className="text-sm font-semibold text-[#F5F5F5]">Winter · Qishki Archa</div>
              <div className="text-xs text-[#CBD5E1]/75 mt-0.5">To‘g‘ri javob = yangi bezak</div>
            </button>
            <button
              type="button"
              onClick={() => setSeason('summer')}
              className={`rounded-2xl p-4 text-left border transition-all ${
                season === 'summer'
                  ? 'bg-gradient-to-br from-[#0D6587] to-[#1C99B5] border-[#E7B94D]'
                  : 'bg-[#101010] border-[#262626] opacity-75'
              }`}
            >
              <Sun className="w-5 h-5 text-[#FDE047] mb-1.5" />
              <div className="text-sm font-semibold text-[#F5F5F5]">Summer · Yozgi Orol</div>
              <div className="text-xs text-[#E0F2FE]/80 mt-0.5">To‘g‘ri javob = orol elementi</div>
            </button>
          </div>
        </div>

        {/* Question stepper */}
        <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-1">
          {questions.slice(0, questionCount).map((_, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => setEditingIdx(idx)}
              className={`min-w-[40px] h-9 rounded-lg text-xs font-mono font-semibold shrink-0 transition-colors ${
                editingIdx === idx
                  ? 'bg-[#E7B94D] text-[#090909]'
                  : 'bg-[#0D0D0D] border border-[#262626] text-[#888888]'
              }`}
            >
              {idx + 1}
            </button>
          ))}
        </div>

        {/* Current question editor */}
        <div className="rounded-2xl bg-[#0D0D0D] border border-[#242424] p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs text-[#888888]">{editingIdx + 1}-savol matni</span>
            <button
              type="button"
              onClick={() => {
                const rand = READY_QUIZ_QUESTIONS[Math.floor(Math.random() * READY_QUIZ_QUESTIONS.length)];
                updateCurrentQuestion({
                  text: rand.text,
                  options: [...rand.options] as [string, string, string, string],
                  correctIndex: rand.correctIndex,
                });
              }}
              className="text-xs text-[#E7B94D] hover:underline"
            >
              Tayyor savol
            </button>
          </div>
          <input
            type="text"
            value={q.text}
            onChange={(e) => updateCurrentQuestion({ text: e.target.value })}
            maxLength={140}
            className="w-full h-11 rounded-xl bg-[#151515] border border-[#2A2A2A] px-3.5 text-sm text-[#F5F5F5] focus:outline-none focus:border-[#E7B94D]"
          />

          <div className="space-y-2">
            {q.options.map((opt, oIdx) => (
              <div key={oIdx} className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => updateCurrentQuestion({ correctIndex: oIdx })}
                  className={`w-9 h-9 rounded-lg shrink-0 flex items-center justify-center border transition-colors ${
                    q.correctIndex === oIdx
                      ? 'bg-[#E7B94D] border-[#E7B94D] text-[#090909]'
                      : 'bg-[#151515] border-[#2A2A2A] text-[#666666]'
                  }`}
                  title="To‘g‘ri javob"
                >
                  <Check className="w-4 h-4" />
                </button>
                <input
                  type="text"
                  value={opt}
                  onChange={(e) => updateOption(oIdx, e.target.value)}
                  maxLength={60}
                  className="flex-1 h-10 rounded-xl bg-[#151515] border border-[#2A2A2A] px-3 text-sm text-[#F5F5F5] focus:outline-none focus:border-[#E7B94D]"
                />
              </div>
            ))}
          </div>
        </div>

        <button
          disabled={creating}
          onClick={saveQuiz}
          className="w-full min-h-[48px] rounded-xl bg-[#E7B94D] text-[#090909] font-semibold text-sm hover:bg-[#F3CC6C] disabled:opacity-50"
        >
          {creating ? 'Saqlanmoqda...' : 'Testni saqlash va ulashish'}
        </button>
      </div>
    );
  }

  // HISTORY / ATTEMPTS MODE
  if (mode === 'history' && selectedHistoryQuiz) {
    return (
      <div className="rounded-3xl bg-[#151515] border border-[#242424] p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between">
          <button
            onClick={() => setMode('hub')}
            className="min-h-[40px] px-3 rounded-xl bg-[#1F1F1F] text-[#F5F5F5] text-sm flex items-center gap-1.5"
          >
            <ArrowLeft className="w-4 h-4" /> Orqaga
          </button>
          <span className="text-xs text-[#888888] tabular-nums">{attempts.length} natija</span>
        </div>
        <h3 className="font-display text-xl font-semibold text-[#F5F5F5]">
          {selectedHistoryQuiz.title} — Do‘stlar natijalari
        </h3>
        {attempts.length === 0 ? (
          <p className="text-sm text-[#888888] py-8 text-center">
            Hali hech kim bu testni yechmagan. Havolani do‘stlaringizga yuboring.
          </p>
        ) : (
          <div className="divide-y divide-[#222222]">
            {attempts.map((a, i) => (
              <div key={a.id || i} className="py-3 flex items-center justify-between gap-4">
                <div>
                  <div className="text-sm font-medium text-[#F5F5F5]">
                    {i + 1}. {a.takerName}
                  </div>
                  <div className="text-xs text-[#888888]">
                    {a.correctCount}/{a.totalQuestions} to‘g‘ri · {a.verdict}
                  </div>
                </div>
                <span className="font-mono tabular-nums text-base font-bold text-[#E7B94D]">
                  {a.percent}%
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  // HUB MODE
  return (
    <div className="space-y-5">
      <div className="rounded-3xl bg-[#151515] border border-[#242424] p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="text-xs text-[#888888] mb-1">Mavsumiy viral o‘yin</div>
          <h2 className="font-display text-2xl font-semibold text-[#F5F5F5]">
            Do‘sting seni qanchalik biladi?
          </h2>
          <p className="text-sm text-[#888888] mt-1">
            Qishki Archa yoki Yozgi Orol mavzusida test yarating va do‘stlaringiz bilan ulashing.
          </p>
        </div>
        <button
          onClick={() => (user ? setMode('create') : openAuth())}
          className="min-h-[46px] px-5 rounded-xl bg-[#E7B94D] text-[#090909] font-semibold text-sm flex items-center justify-center gap-2 hover:bg-[#F3CC6C] whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" /> Test yaratish
        </button>
      </div>

      {loading ? (
        <div className="py-10 text-center text-sm text-[#888888]">Testlar yuklanmoqda...</div>
      ) : quizzes.length === 0 ? (
        <div className="rounded-2xl bg-[#151515] border border-[#242424] p-8 text-center">
          <p className="text-sm text-[#888888]">
            Hozircha testlar mavjud emas. Birinchi bo‘lib o‘z testingizni yarating!
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <AnimatePresence>
            {quizzes.map((qz) => {
              const isWinter = qz.season === 'winter';
              return (
                <motion.div
                  key={qz.id}
                  layout
                  className={`rounded-2xl p-5 border flex flex-col justify-between gap-4 ${
                    isWinter
                      ? 'bg-gradient-to-br from-[#0C1D33] to-[#132C4A] border-[#26466C]'
                      : 'bg-gradient-to-br from-[#0B5C80] to-[#15839E] border-[#38BDF8]/40'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between text-xs text-white/80 mb-2">
                      <span className="flex items-center gap-1.5">
                        {isWinter ? <Snowflake className="w-3.5 h-3.5" /> : <Sun className="w-3.5 h-3.5 text-[#FEF08A]" />}
                        {isWinter ? 'Qishki Archa' : 'Yozgi Orol'}
                      </span>
                      <span className="tabular-nums">{qz.questionCount} savol · {qz.attemptCount} yechgan</span>
                    </div>
                    <h3 className="font-display text-lg font-semibold text-white">{qz.title}</h3>
                    <div className="text-xs text-white/75 mt-1">
                      Muallif: {qz.creatorName} · O‘rtacha: {qz.avgPercent}%
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => startQuiz(qz)}
                      className="flex-1 min-h-[42px] rounded-xl bg-white text-[#090909] font-semibold text-sm hover:bg-white/90"
                    >
                      Boshlash
                    </button>
                    <button
                      onClick={() => copyQuizLink(qz.id)}
                      title="Havolani nusxalash"
                      className="min-h-[42px] min-w-[42px] rounded-xl bg-black/25 text-white flex items-center justify-center hover:bg-black/40"
                    >
                      <Copy className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => shareQuizTg(qz)}
                      title="Telegramda ulashish"
                      className="min-h-[42px] min-w-[42px] rounded-xl bg-black/25 text-white flex items-center justify-center hover:bg-black/40"
                    >
                      <Send className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => openHistory(qz)}
                      title="Natijalar"
                      className="min-h-[42px] min-w-[42px] rounded-xl bg-black/25 text-white flex items-center justify-center hover:bg-black/40"
                    >
                      <Trophy className="w-4 h-4" />
                    </button>
                  </div>
                </motion.div>
              );
            })}
          </AnimatePresence>
        </div>
      )}
    </div>
  );
}
