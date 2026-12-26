interface TelegramWebApp {
  initData?: string;
  initDataUnsafe?: {
    user?: {
      id: number;
      first_name: string;
      last_name?: string;
      username?: string;
    };
    start_param?: string;
  };
  ready: () => void;
  expand: () => void;
  setHeaderColor?: (color: string) => void;
  setBackgroundColor?: (color: string) => void;
  openTelegramLink?: (url: string) => void;
  HapticFeedback?: {
    impactOccurred: (style: 'light' | 'medium' | 'heavy' | 'rigid' | 'soft') => void;
    notificationOccurred: (type: 'error' | 'success' | 'warning') => void;
    selectionChanged: () => void;
  };
  BackButton?: {
    show: () => void;
    hide: () => void;
    onClick: (cb: () => void) => void;
    offClick: (cb: () => void) => void;
  };
}

declare global {
  interface Window {
    Telegram?: {
      WebApp?: TelegramWebApp;
    };
  }
}

export function getTelegramWebApp(): TelegramWebApp | null {
  if (typeof window === 'undefined') return null;
  return window.Telegram?.WebApp ?? null;
}

export function initTelegramApp(): void {
  const tg = getTelegramWebApp();
  if (!tg) return;
  try {
    tg.ready();
    tg.expand();
    tg.setHeaderColor?.('#090909');
    tg.setBackgroundColor?.('#090909');
  } catch {
    // Ignore outside Telegram
  }
}

export function triggerHaptic(
  type: 'light' | 'medium' | 'heavy' | 'success' | 'error' = 'light',
  enabled = true,
): void {
  if (!enabled) return;
  const tg = getTelegramWebApp();
  try {
    if (tg?.HapticFeedback) {
      if (type === 'success' || type === 'error') {
        tg.HapticFeedback.notificationOccurred(type);
      } else {
        tg.HapticFeedback.impactOccurred(type);
      }
      return;
    }
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      navigator.vibrate(type === 'heavy' ? 18 : type === 'success' ? [10, 30, 12] : 8);
    }
  } catch {
    // Haptics optional
  }
}

export function shareViaTelegram(text: string, url: string): void {
  const encodedUrl = encodeURIComponent(url);
  const encodedText = encodeURIComponent(text);
  const shareUrl = `https://t.me/share/url?url=${encodedUrl}&text=${encodedText}`;
  const tg = getTelegramWebApp();
  if (tg?.openTelegramLink) {
    tg.openTelegramLink(shareUrl);
    return;
  }
  const anchor = document.createElement('a');
  anchor.href = shareUrl;
  anchor.target = '_blank';
  anchor.rel = 'noopener noreferrer';
  anchor.click();
}

export function getTelegramStartParam(): string | null {
  const tg = getTelegramWebApp();
  return tg?.initDataUnsafe?.start_param ?? null;
}

export function getTelegramUserInfo(): { id: string; name: string; username?: string } | null {
  const u = getTelegramWebApp()?.initDataUnsafe?.user;
  if (!u) return null;
  return {
    id: String(u.id),
    name: [u.first_name, u.last_name].filter(Boolean).join(' '),
    username: u.username,
  };
}
