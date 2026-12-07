import { useCallback, useEffect, useState } from 'react';

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

declare global {
  interface Window {
    __spiDeferredPwaPrompt?: BeforeInstallPromptEvent | null;
  }
}

export function initEarlyPWAPromptCapture(): void {
  if (typeof window === 'undefined') return;
  window.addEventListener('beforeinstallprompt', (e: Event) => {
    e.preventDefault();
    window.__spiDeferredPwaPrompt = e as BeforeInstallPromptEvent;
    window.dispatchEvent(new CustomEvent('spi-pwa-prompt-ready'));
  });
  window.addEventListener('appinstalled', () => {
    window.__spiDeferredPwaPrompt = null;
    window.dispatchEvent(new CustomEvent('spi-pwa-installed'));
  });
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(() =>
    typeof window !== 'undefined' ? window.__spiDeferredPwaPrompt || null : null
  );
  const [isInstalled, setIsInstalled] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return (
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true
    );
  });
  const [isIOS, setIsIOS] = useState(false);
  const [isAndroid, setIsAndroid] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const mediaQuery = window.matchMedia('(display-mode: standalone)');
    const syncStandalone = () => {
      const standalone =
        mediaQuery.matches ||
        (window.navigator as unknown as { standalone?: boolean }).standalone === true;
      setIsInstalled(standalone);
    };
    syncStandalone();

    const ua = window.navigator.userAgent.toLowerCase();
    setIsIOS(/iphone|ipad|ipod/.test(ua));
    setIsAndroid(/android/.test(ua));

    if (window.__spiDeferredPwaPrompt) {
      setDeferredPrompt(window.__spiDeferredPwaPrompt);
    }

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      const promptEvent = e as BeforeInstallPromptEvent;
      window.__spiDeferredPwaPrompt = promptEvent;
      setDeferredPrompt(promptEvent);
    };

    const handleReadySignal = () => {
      if (window.__spiDeferredPwaPrompt) {
        setDeferredPrompt(window.__spiDeferredPwaPrompt);
      }
    };

    const handleAppInstalled = () => {
      window.__spiDeferredPwaPrompt = null;
      setDeferredPrompt(null);
      setIsInstalled(true);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('spi-pwa-prompt-ready', handleReadySignal);
    window.addEventListener('appinstalled', handleAppInstalled);
    window.addEventListener('spi-pwa-installed', handleAppInstalled);
    mediaQuery.addEventListener?.('change', syncStandalone);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('spi-pwa-prompt-ready', handleReadySignal);
      window.removeEventListener('appinstalled', handleAppInstalled);
      window.removeEventListener('spi-pwa-installed', handleAppInstalled);
      mediaQuery.removeEventListener?.('change', syncStandalone);
    };
  }, []);

  const install = useCallback(async (): Promise<'accepted' | 'dismissed' | 'unavailable'> => {
    const promptEvent = deferredPrompt || window.__spiDeferredPwaPrompt;
    if (!promptEvent) return 'unavailable';

    await promptEvent.prompt();
    const { outcome } = await promptEvent.userChoice;
    if (outcome === 'accepted') {
      window.__spiDeferredPwaPrompt = null;
      setDeferredPrompt(null);
      setIsInstalled(true);
    }
    return outcome;
  }, [deferredPrompt]);

  return {
    isInstallable: !!deferredPrompt,
    isInstalled,
    isIOS,
    isAndroid,
    install,
  };
}
