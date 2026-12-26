import { useEffect, useRef, useState } from 'react';
import { Volume2, VolumeX } from 'lucide-react';

const KEY = 'qazna_music';
const readPref = () => {
  try { return localStorage.getItem(KEY) !== 'off'; } catch { return true; }
};

/** Kirishda o‘zi boshlanadi; brauzer bloklasa, birinchi bosishda boshlanadi */
export function MusicToggle() {
  const audioRef = useRef<HTMLAudioElement>(null);
  const wantRef = useRef(readPref());
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    const audio = audioRef.current!;
    audio.volume = 0.5;
    const start = () => {
      if (wantRef.current && audio.paused && !document.hidden) audio.play().catch(() => {});
    };
    // iOS/Android faqat foydalanuvchi harakatidan keyin ruxsat beradi
    const events = ['pointerup', 'touchend', 'click', 'keydown'] as const;
    const onGesture = (e: Event) => {
      if (!(e.target as Element | null)?.closest?.('[data-music]')) start();
    };
    events.forEach((n) => document.addEventListener(n, onGesture, true));
    const onVisibility = () => (document.hidden ? audio.pause() : start());
    document.addEventListener('visibilitychange', onVisibility);
    start();
    return () => {
      events.forEach((n) => document.removeEventListener(n, onGesture, true));
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  const toggle = () => {
    const audio = audioRef.current!;
    wantRef.current = audio.paused;
    try { localStorage.setItem(KEY, wantRef.current ? 'on' : 'off'); } catch { /* ignore */ }
    if (wantRef.current) audio.play().catch(() => {});
    else audio.pause();
  };

  return (
    <>
      <audio ref={audioRef} src="/music.mp3" loop preload="auto" onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} />
      <button
        data-music
        onClick={toggle}
        aria-pressed={playing}
        aria-label={playing ? 'Musiqani o‘chirish' : 'Musiqani yoqish'}
        className={`h-[38px] px-3 rounded-xl border flex items-center gap-1.5 transition-colors ${
          playing ? 'border-[#E7B94D]/60 bg-[#E7B94D]/10 text-[#E7B94D]' : 'border-[#242424] bg-[#151515] text-[#888888]'
        }`}
      >
        {playing ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
        {playing && (
          <span className="flex items-end gap-0.5 h-3" aria-hidden="true">
            {[0, 1, 2].map((i) => <i key={i} className="eq w-0.5 bg-current rounded-full" style={{ animationDelay: `${i * 0.18}s` }} />)}
          </span>
        )}
      </button>
    </>
  );
}
