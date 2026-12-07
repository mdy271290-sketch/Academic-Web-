import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Maximize,
  Minimize,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
} from 'lucide-react';

interface YTPlayerInstance {
  playVideo: () => void;
  pauseVideo: () => void;
  mute: () => void;
  unMute: () => void;
  isMuted: () => boolean;
  setVolume: (vol: number) => void;
  getVolume: () => number;
  getCurrentTime: () => number;
  getDuration: () => number;
  seekTo: (seconds: number, allowSeekAhead?: boolean) => void;
  getPlayerState: () => number;
  destroy: () => void;
}

interface YTGlobal {
  Player: new (
    el: HTMLElement,
    options: {
      videoId: string;
      width?: string | number;
      height?: string | number;
      playerVars?: Record<string, string | number>;
      events?: {
        onReady?: (event: { target: YTPlayerInstance }) => void;
        onStateChange?: (event: { data: number; target: YTPlayerInstance }) => void;
        onError?: (event: { data: number }) => void;
      };
    }
  ) => YTPlayerInstance;
  PlayerState?: {
    UNSTARTED: number;
    ENDED: number;
    PLAYING: number;
    PAUSED: number;
    BUFFERING: number;
    CUED: number;
  };
}

declare global {
  interface Window {
    YT?: YTGlobal;
    onYouTubeIframeAPIReady?: () => void;
  }
}

let ytApiLoadPromise: Promise<YTGlobal> | null = null;

function loadYouTubeIframeApi(): Promise<YTGlobal> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Browser environment required'));
  }
  if (window.YT && typeof window.YT.Player === 'function') {
    return Promise.resolve(window.YT);
  }
  if (ytApiLoadPromise) {
    return ytApiLoadPromise;
  }

  ytApiLoadPromise = new Promise<YTGlobal>((resolve, reject) => {
    const prevReady = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      if (typeof prevReady === 'function') {
        try {
          prevReady();
        } catch {
          // ignore
        }
      }
      if (window.YT && typeof window.YT.Player === 'function') {
        resolve(window.YT);
      } else {
        reject(new Error('YouTube Player API failed to initialize'));
      }
    };

    const existingScript = document.querySelector<HTMLScriptElement>(
      'script[src="https://www.youtube.com/iframe_api"]'
    );
    if (!existingScript) {
      const script = document.createElement('script');
      script.src = 'https://www.youtube.com/iframe_api';
      script.async = true;
      script.onerror = () => {
        ytApiLoadPromise = null;
        reject(new Error('Failed to load YouTube IFrame Player API'));
      };
      document.head.appendChild(script);
    }

    // Safety polling fallback in case onYouTubeIframeAPIReady already fired
    let attempts = 0;
    const poll = window.setInterval(() => {
      attempts += 1;
      if (window.YT && typeof window.YT.Player === 'function') {
        window.clearInterval(poll);
        resolve(window.YT);
      } else if (attempts > 80) {
        window.clearInterval(poll);
        ytApiLoadPromise = null;
        reject(new Error('YouTube IFrame API load timeout'));
      }
    }, 150);
  });

  return ytApiLoadPromise;
}

function formatSeconds(sec: number): string {
  if (!Number.isFinite(sec) || sec <= 0) return '0:00';
  const total = Math.floor(sec);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  return `${m}:${String(s).padStart(2, '0')}`;
}

interface YouTubeInternalPlayerProps {
  videoId: string;
  title?: string;
  autoplay?: boolean;
  startSeconds?: number;
  hasPrev?: boolean;
  hasNext?: boolean;
  onPrev?: () => void;
  onNext?: () => void;
  onProgressTick?: (currentSeconds: number, durationSeconds: number) => void;
  onEnded?: (durationSeconds: number) => void;
  className?: string;
}

export const YouTubeInternalPlayer: React.FC<YouTubeInternalPlayerProps> = ({
  videoId,
  title = 'Video Player',
  autoplay = true,
  startSeconds = 0,
  hasPrev = false,
  hasNext = false,
  onPrev,
  onNext,
  onProgressTick,
  onEnded,
  className = '',
}) => {
  const safeVideoId = /^[a-zA-Z0-9_-]{6,20}$/.test(String(videoId || '').trim())
    ? String(videoId).trim()
    : '';

  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const hostRef = useRef<HTMLDivElement | null>(null);
  const playerRef = useRef<YTPlayerInstance | null>(null);
  const onProgressTickRef = useRef(onProgressTick);
  const onEndedRef = useRef(onEnded);
  const lastReportedSecRef = useRef(0);

  onProgressTickRef.current = onProgressTick;
  onEndedRef.current = onEnded;

  const [isReady, setIsReady] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [volume, setVolume] = useState(100);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [embedError, setEmbedError] = useState('');

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  useEffect(() => {
    const hostEl = hostRef.current;
    if (!hostEl) return;

    if (!safeVideoId) {
      setEmbedError('সঠিক ভিডিও আইডি পাওয়া যায়নি।');
      return;
    }

    let cancelled = false;
    setIsReady(false);
    setIsPlaying(false);
    setCurrentTime(0);
    setDuration(0);
    setEmbedError('');
    lastReportedSecRef.current = 0;

    // Fresh child node for YT.Player so React never conflicts with replaced iframe DOM
    hostEl.innerHTML = '';
    const mountNode = document.createElement('div');
    mountNode.className = 'w-full h-full';
    hostEl.appendChild(mountNode);

    loadYouTubeIframeApi()
      .then((YT) => {
        if (cancelled || !hostRef.current) return;

        const player = new YT.Player(mountNode, {
          videoId: safeVideoId,
          width: '100%',
          height: '100%',
          playerVars: {
            autoplay: autoplay ? 1 : 0,
            controls: 1,
            rel: 0,
            fs: 1,
            modestbranding: 1,
            playsinline: 1,
            enablejsapi: 1,
            origin: window.location.origin,
            ...(startSeconds > 5 ? { start: Math.floor(startSeconds) } : {}),
          },
          events: {
            onReady: (ev) => {
              if (cancelled) return;
              playerRef.current = ev.target;
              setIsReady(true);
              try {
                const vol = ev.target.getVolume();
                if (typeof vol === 'number' && Number.isFinite(vol)) {
                  setVolume(vol);
                }
                setIsMuted(ev.target.isMuted());
                const dur = ev.target.getDuration();
                if (typeof dur === 'number' && Number.isFinite(dur) && dur > 0) {
                  setDuration(dur);
                }
              } catch {
                // ignore
              }
            },
            onStateChange: (ev) => {
              if (cancelled) return;
              const PLAYING = YT.PlayerState?.PLAYING ?? 1;
              const PAUSED = YT.PlayerState?.PAUSED ?? 2;
              const ENDED = YT.PlayerState?.ENDED ?? 0;

              if (ev.data === PLAYING) {
                setIsPlaying(true);
                try {
                  const dur = ev.target.getDuration();
                  if (dur > 0) setDuration(dur);
                } catch {
                  // ignore
                }
              } else if (ev.data === PAUSED) {
                setIsPlaying(false);
              } else if (ev.data === ENDED) {
                setIsPlaying(false);
                try {
                  const dur = ev.target.getDuration() || duration;
                  setCurrentTime(dur);
                  onEndedRef.current?.(Math.floor(dur));
                } catch {
                  onEndedRef.current?.(Math.floor(duration));
                }
              }
            },
            onError: (ev) => {
              if (cancelled) return;
              const code = Number(ev?.data || 0);
              if (code === 101 || code === 150) {
                setEmbedError(
                  'এই ভিডিওটির নির্মাতা ওয়েবসাইটে এম্বেড প্লেব্যাক সীমাবদ্ধ করেছেন। অনুগ্রহ করে প্লেলিস্টের পরবর্তী ভিডিও দেখুন।'
                );
              } else if (code === 100) {
                setEmbedError('ভিডিওটি ইউটিউবে প্রাইভেট বা মুছে ফেলা হয়েছে।');
              } else {
                setEmbedError('ভিডিও প্লেয়ার লোড করতে সমস্যা হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন বা অন্য ভিডিও নির্বাচন করুন।');
              }
            },
          },
        });

        playerRef.current = player;
      })
      .catch(() => {
        if (!cancelled) {
          setEmbedError('YouTube প্লেয়ার লোড করা যায়নি। ইন্টারনেট সংযোগ পরীক্ষা করে আবার চেষ্টা করুন।');
        }
      });

    return () => {
      cancelled = true;
      if (playerRef.current) {
        try {
          playerRef.current.destroy();
        } catch {
          // ignore
        }
        playerRef.current = null;
      }
      if (hostRef.current) {
        hostRef.current.innerHTML = '';
      }
    };
  }, [safeVideoId]);

  // Sync live time & periodic progress callback while playing
  useEffect(() => {
    if (!isReady) return;
    const timer = window.setInterval(() => {
      const player = playerRef.current;
      if (!player) return;
      try {
        const cur = player.getCurrentTime() || 0;
        const dur = player.getDuration() || 0;
        setCurrentTime(cur);
        if (dur > 0) setDuration(dur);
        setIsMuted(player.isMuted());

        const floored = Math.floor(cur);
        if (floored > 0 && floored - lastReportedSecRef.current >= 15) {
          lastReportedSecRef.current = floored;
          onProgressTickRef.current?.(floored, Math.floor(dur));
        }
      } catch {
        // ignore transient player read errors
      }
    }, 500);

    return () => window.clearInterval(timer);
  }, [isReady]);

  const togglePlayPause = () => {
    const player = playerRef.current;
    if (!player || !isReady) return;
    try {
      if (isPlaying) {
        player.pauseVideo();
      } else {
        player.playVideo();
      }
    } catch {
      // ignore
    }
  };

  const toggleMute = () => {
    const player = playerRef.current;
    if (!player || !isReady) return;
    try {
      if (isMuted) {
        player.unMute();
        setIsMuted(false);
        if (volume === 0) {
          player.setVolume(70);
          setVolume(70);
        }
      } else {
        player.mute();
        setIsMuted(true);
      }
    } catch {
      // ignore
    }
  };

  const handleVolumeChange = (nextVol: number) => {
    const clamped = Math.max(0, Math.min(100, nextVol));
    setVolume(clamped);
    const player = playerRef.current;
    if (!player || !isReady) return;
    try {
      player.setVolume(clamped);
      if (clamped === 0) {
        player.mute();
        setIsMuted(true);
      } else if (isMuted) {
        player.unMute();
        setIsMuted(false);
      }
    } catch {
      // ignore
    }
  };

  const handleSeek = (nextSec: number) => {
    setCurrentTime(nextSec);
    const player = playerRef.current;
    if (!player || !isReady) return;
    try {
      player.seekTo(nextSec, true);
    } catch {
      // ignore
    }
  };

  const toggleFullscreen = async () => {
    const el = wrapperRef.current;
    if (!el) return;
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else if (el.requestFullscreen) {
        await el.requestFullscreen();
      }
    } catch {
      // fallback silently if iframe browser policy blocks wrapper fullscreen
    }
  };

  return (
    <div ref={wrapperRef} className={`flex flex-col bg-slate-950 ${className}`}>
      <div className="aspect-video w-full bg-black relative overflow-hidden">
        {embedError ? (
          <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center space-y-3 bg-slate-950 text-slate-200">
            <AlertCircle className="w-10 h-10 text-amber-400" />
            <p className="text-sm font-bold max-w-md leading-relaxed">{embedError}</p>
            {hasNext && onNext && (
              <button
                type="button"
                onClick={onNext}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold inline-flex items-center gap-1.5"
              >
                <span>পরবর্তী ভিডিও দেখুন</span>
                <SkipForward className="w-4 h-4" />
              </button>
            )}
          </div>
        ) : (
          <div ref={hostRef} className="w-full h-full" aria-label={title} />
        )}
      </div>

      {/* Synchronized Internal Video Control Bar */}
      <div className="px-3 sm:px-4 py-2.5 bg-slate-900 border-t border-slate-800 text-slate-200 flex flex-col gap-2">
        {duration > 0 && (
          <div className="flex items-center gap-2.5">
            <span className="text-[11px] font-mono tabular-nums text-slate-400 w-10 text-right shrink-0">
              {formatSeconds(currentTime)}
            </span>
            <input
              type="range"
              min={0}
              max={Math.floor(duration)}
              value={Math.min(Math.floor(currentTime), Math.floor(duration))}
              onChange={(e) => handleSeek(Number(e.target.value))}
              aria-label="ভিডিও টাইমলাইন"
              className="flex-1 h-1.5 accent-rose-500 cursor-pointer"
            />
            <span className="text-[11px] font-mono tabular-nums text-slate-400 w-10 shrink-0">
              {formatSeconds(duration)}
            </span>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 sm:gap-2">
            {onPrev && (
              <button
                type="button"
                disabled={!hasPrev}
                onClick={onPrev}
                className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-white disabled:opacity-35 transition"
                title="আগের ভিডিও"
                aria-label="আগের ভিডিও"
              >
                <SkipBack className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              disabled={!isReady || Boolean(embedError)}
              onClick={togglePlayPause}
              className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-40 transition"
              aria-label={isPlaying ? 'Pause' : 'Play'}
            >
              {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 fill-current" />}
              <span>{isPlaying ? 'Pause' : 'Play'}</span>
            </button>
            {onNext && (
              <button
                type="button"
                disabled={!hasNext}
                onClick={onNext}
                className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-white disabled:opacity-35 transition"
                title="পরবর্তী ভিডিও"
                aria-label="পরবর্তী ভিডিও"
              >
                <SkipForward className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={!isReady || Boolean(embedError)}
                onClick={toggleMute}
                className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-300 disabled:opacity-40"
                title={isMuted ? 'Unmute' : 'Mute'}
                aria-label={isMuted ? 'Unmute' : 'Mute'}
              >
                {isMuted || volume === 0 ? <VolumeX className="w-4 h-4 text-rose-400" /> : <Volume2 className="w-4 h-4" />}
              </button>
              <input
                type="range"
                min={0}
                max={100}
                value={isMuted ? 0 : volume}
                disabled={!isReady || Boolean(embedError)}
                onChange={(e) => handleVolumeChange(Number(e.target.value))}
                aria-label="Volume"
                className="w-16 sm:w-20 h-1.5 accent-sky-500 cursor-pointer disabled:opacity-40"
              />
            </div>

            <button
              type="button"
              onClick={toggleFullscreen}
              className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-300 transition"
              title={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
              aria-label={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
            >
              {isFullscreen ? <Minimize className="w-4 h-4" /> : <Maximize className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
