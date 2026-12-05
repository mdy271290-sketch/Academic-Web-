import React, { useEffect, useState } from 'react';
import {
  Download,
  WifiOff,
  X,
  Smartphone,
  Monitor,
  ExternalLink,
  Copy,
  Check,
  Share2,
} from 'lucide-react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

// Module-level store so multiple PWAInstallButton instances share the captured prompt
let sharedDeferredPrompt: BeforeInstallPromptEvent | null = null;
const promptListeners = new Set<(prompt: BeforeInstallPromptEvent | null) => void>();

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e: Event) => {
    e.preventDefault();
    sharedDeferredPrompt = e as BeforeInstallPromptEvent;
    promptListeners.forEach((cb) => cb(sharedDeferredPrompt));
  });
  window.addEventListener('appinstalled', () => {
    sharedDeferredPrompt = null;
    promptListeners.forEach((cb) => cb(null));
    window.dispatchEvent(new CustomEvent('pwa-installed-success'));
  });
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(
    sharedDeferredPrompt
  );
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIOS, setIsIOS] = useState(false);
  const [isAndroid, setIsAndroid] = useState(false);
  const [isEmbedded, setIsEmbedded] = useState(false);

  useEffect(() => {
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    setIsInstalled(isStandalone);

    const ua = window.navigator.userAgent.toLowerCase();
    setIsIOS(/iphone|ipad|ipod/.test(ua));
    setIsAndroid(/android/.test(ua));
    try {
      setIsEmbedded(window.self !== window.top);
    } catch {
      setIsEmbedded(true);
    }

    const listener = (prompt: BeforeInstallPromptEvent | null) => {
      setDeferredPrompt(prompt);
    };
    promptListeners.add(listener);

    const onInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };
    window.addEventListener('appinstalled', onInstalled);

    return () => {
      promptListeners.delete(listener);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  const install = async () => {
    const activePrompt = deferredPrompt || sharedDeferredPrompt;
    if (!activePrompt) return false;
    await activePrompt.prompt();
    const { outcome } = await activePrompt.userChoice;
    if (outcome === 'accepted') {
      sharedDeferredPrompt = null;
      setIsInstalled(true);
      setDeferredPrompt(null);
      promptListeners.forEach((cb) => cb(null));
      window.dispatchEvent(new CustomEvent('pwa-installed-success'));
      return true;
    }
    return false;
  };

  return {
    isInstallable: !!deferredPrompt,
    isInstalled,
    isIOS,
    isAndroid,
    isEmbedded,
    install,
  };
}

interface PWAInstallButtonProps {
  compact?: boolean;
  variant?: 'header' | 'hero' | 'full';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  compact,
  variant = compact ? 'hero' : 'full',
}) => {
  const { isInstallable, isInstalled, isIOS, isAndroid, isEmbedded, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);
  const [activeDevice, setActiveDevice] = useState<'android' | 'ios' | 'desktop'>(
    isIOS ? 'ios' : isAndroid ? 'android' : 'desktop'
  );
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (isIOS) setActiveDevice('ios');
    else if (isAndroid) setActiveDevice('android');
    else setActiveDevice('desktop');
  }, [isIOS, isAndroid]);

  if (isInstalled) return null;

  const handleClick = async () => {
    if (isInstallable) {
      const accepted = await install();
      if (accepted) return;
    }
    setShowGuide(true);
  };

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // ignore clipboard restrictions
    }
  };

  const currentUrl = typeof window !== 'undefined' ? window.location.href : '/';

  const buttonNode =
    variant === 'header' ? (
      <button
        type="button"
        onClick={handleClick}
        aria-label="অ্যাপ ডাউনলোড করুন"
        className="min-h-[40px] px-2.5 sm:px-3 rounded-xl border border-emerald-500/40 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 text-xs font-bold inline-flex items-center gap-1.5 transition whitespace-nowrap shrink-0"
      >
        <Download className="w-4 h-4 shrink-0" />
        <span className="sm:hidden text-[11px]">অ্যাপ</span>
        <span className="hidden sm:inline">অ্যাপ ডাউনলোড</span>
      </button>
    ) : variant === 'hero' || compact ? (
      <button
        type="button"
        onClick={handleClick}
        className="px-5 py-3 rounded-xl border border-emerald-500/40 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 text-sm font-bold inline-flex items-center gap-2 transition whitespace-nowrap shrink-0"
      >
        <Download className="w-4 h-4 shrink-0" />
        <span>অ্যাপ ডাউনলোড করুন</span>
      </button>
    ) : (
      <button
        type="button"
        onClick={handleClick}
        className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition whitespace-nowrap shrink-0 min-h-[40px]"
      >
        <Download className="w-4 h-4 shrink-0" />
        <span>ক্রোমে সরাসরি অ্যাপ ডাউনলোড</span>
      </button>
    );

  return (
    <>
      {buttonNode}

      {showGuide && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-install-modal-title"
        >
          <div className="w-full max-w-md rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 text-slate-900 dark:text-slate-100 shadow-2xl space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <img
                  src="/pwa-192x192.png"
                  alt="App Icon"
                  className="w-12 h-12 rounded-2xl border border-slate-200 dark:border-slate-700 object-cover shrink-0 bg-slate-950"
                />
                <div>
                  <h3 id="pwa-install-modal-title" className="font-extrabold text-base sm:text-lg">
                    অ্যাপ ডাউনলোড ও ইনস্টল করুন
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    শিক্ষার্থী ও শিক্ষক — সবার জন্য ফ্রি অফলাইন-সাপোর্টেড অ্যাপ
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="বন্ধ করুন"
                className="p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isInstallable && (
              <button
                type="button"
                onClick={async () => {
                  const ok = await install();
                  if (ok) setShowGuide(false);
                }}
                className="w-full py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold flex items-center justify-center gap-2 transition"
              >
                <Download className="w-4 h-4" />
                <span>এক ক্লিকে এখনই অ্যাপ ইনস্টল করুন</span>
              </button>
            )}

            {isEmbedded && (
              <div className="p-3.5 rounded-2xl bg-sky-500/10 border border-sky-500/30 space-y-2.5">
                <p className="text-xs text-slate-700 dark:text-slate-200 leading-relaxed">
                  আপনি বর্তমানে প্রিভিউ ফ্রেমের ভেতরে আছেন। সরাসরি মোবাইল বা ডেস্কটপে অ্যাপ ডাউনলোড করতে মূল ব্রাউজার ট্যাবে খুলুন:
                </p>
                <a
                  href={currentUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full py-2.5 px-4 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold flex items-center justify-center gap-2 transition"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>নতুন ট্যাবে অ্যাপ ওপেন করে ইনস্টল করুন</span>
                </a>
              </div>
            )}

            {/* Device Selector */}
            <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80 text-xs font-bold">
              <button
                type="button"
                onClick={() => setActiveDevice('android')}
                className={`py-2 px-2 rounded-lg flex items-center justify-center gap-1.5 transition ${
                  activeDevice === 'android'
                    ? 'bg-white dark:bg-slate-900 text-sky-600 dark:text-sky-400 shadow-sm'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                <Smartphone className="w-3.5 h-3.5" />
                <span>Android</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveDevice('ios')}
                className={`py-2 px-2 rounded-lg flex items-center justify-center gap-1.5 transition ${
                  activeDevice === 'ios'
                    ? 'bg-white dark:bg-slate-900 text-sky-600 dark:text-sky-400 shadow-sm'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                <Share2 className="w-3.5 h-3.5" />
                <span>iPhone / iPad</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveDevice('desktop')}
                className={`py-2 px-2 rounded-lg flex items-center justify-center gap-1.5 transition ${
                  activeDevice === 'desktop'
                    ? 'bg-white dark:bg-slate-900 text-sky-600 dark:text-sky-400 shadow-sm'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                <Monitor className="w-3.5 h-3.5" />
                <span>Computer</span>
              </button>
            </div>

            {activeDevice === 'android' && (
              <ol className="space-y-2.5 text-xs sm:text-sm text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 leading-relaxed">
                <li>
                  <strong className="text-slate-900 dark:text-white">১.</strong> Google Chrome বা Edge ব্রাউজারে ওয়েবসাইটটি খুলুন।
                </li>
                <li>
                  <strong className="text-slate-900 dark:text-white">২.</strong> উপরে ডানদিকের ৩টি ডট (<strong className="text-slate-900 dark:text-white">⋮</strong>) মেনুতে ট্যাপ করুন।
                </li>
                <li>
                  <strong className="text-slate-900 dark:text-white">৩.</strong> <strong className="text-emerald-600 dark:text-emerald-400">Install app</strong> বা <strong className="text-emerald-600 dark:text-emerald-400">Add to Home screen</strong> চাপুন — ফোনে অ্যাপের আইকন সেট হয়ে যাবে।
                </li>
              </ol>
            )}

            {activeDevice === 'ios' && (
              <ol className="space-y-2.5 text-xs sm:text-sm text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 leading-relaxed">
                <li>
                  <strong className="text-slate-900 dark:text-white">১.</strong> Safari ব্রাউজারে ওয়েবসাইটটি ওপেন করুন।
                </li>
                <li>
                  <strong className="text-slate-900 dark:text-white">২.</strong> ব্রাউজারের <strong className="text-slate-900 dark:text-white">Share</strong> বাটনে ট্যাপ করুন।
                </li>
                <li>
                  <strong className="text-slate-900 dark:text-white">৩.</strong> নিচে স্ক্রল করে <strong className="text-emerald-600 dark:text-emerald-400">Add to Home Screen</strong> সিলেক্ট করে <strong className="text-slate-900 dark:text-white">Add</strong> চাপুন।
                </li>
              </ol>
            )}

            {activeDevice === 'desktop' && (
              <ol className="space-y-2.5 text-xs sm:text-sm text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 leading-relaxed">
                <li>
                  <strong className="text-slate-900 dark:text-white">১.</strong> Google Chrome বা Microsoft Edge দিয়ে সাইটটি খুলুন।
                </li>
                <li>
                  <strong className="text-slate-900 dark:text-white">২.</strong> অ্যাড্রেস বারের ডানদিকে থাকা <strong className="text-emerald-600 dark:text-emerald-400">Install (⊕)</strong> আইকনে ক্লিক করুন।
                </li>
                <li>
                  <strong className="text-slate-900 dark:text-white">৩.</strong> অথবা মেনু (<strong className="text-slate-900 dark:text-white">⋮</strong>) থেকে <strong className="text-emerald-600 dark:text-emerald-400">Cast, save, and share → Install page as app</strong> বেছে নিন।
                </li>
              </ol>
            )}

            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={handleCopyLink}
                className="flex-1 py-2.5 px-4 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-bold flex items-center justify-center gap-1.5 transition"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? 'অ্যাপ লিংক কপি হয়েছে!' : 'অ্যাপ লিংক কপি ও শেয়ার করুন'}</span>
              </button>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="py-2.5 px-5 rounded-xl bg-slate-900 dark:bg-slate-800 text-white text-xs font-bold hover:opacity-90 transition"
              >
                ঠিক আছে
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export const OfflineIndicator: React.FC = () => {
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  if (isOnline) return null;

  return (
    <div className="fixed bottom-20 left-4 z-50 flex items-center gap-2 rounded-lg bg-amber-600 px-3 py-2 text-xs font-semibold text-white shadow-lg">
      <WifiOff className="w-4 h-4" />
      <span>অফলাইন মোড — সংরক্ষিত তথ্য দেখানো হচ্ছে</span>
    </div>
  );
};
