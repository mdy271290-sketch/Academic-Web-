import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Clock,
  ExternalLink,
  ListVideo,
  Loader2,
  PlayCircle,
  RefreshCw,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import { EntertainmentCategory, YoutubePlaylistRecord } from '../types';
import { isSafeUrl } from '../utils/coverGenerator';
import { syncYoutubePlaylistBatchToCloud } from '../utils/cloudSync';
import { YouTubeInternalPlayer } from './YouTubeInternalPlayer';

interface FetchedPlaylistVideoItem {
  videoId: string;
  youtubeUrl: string;
  title: string;
  description: string;
  thumbnail: string;
  duration: string;
  channelTitle: string;
  originalOrder: number;
  availability: 'available' | 'private' | 'deleted' | 'unavailable';
  alreadyImported: boolean;
  // Client review fields
  selected: boolean;
  playlistOrder: number;
}

interface FetchedPlaylistResponse {
  playlistId: string;
  playlistTitle: string;
  channelTitle: string;
  thumbnail: string;
  youtubeUrl: string;
  totalCount: number;
  apiMode?: 'youtube_data_api' | 'public_web_fallback';
  videos: FetchedPlaylistVideoItem[];
}

interface PlaylistUploadPanelProps {
  authToken: string;
  targetSection: 'video-classes' | 'entertainment';
  savedPlaylists: YoutubePlaylistRecord[];
  categories?: EntertainmentCategory[];
  defaultInstructor?: string;
  onPublished: () => Promise<void> | void;
  onNotify: (msg: string) => void;
}

function looksLikePlaylistInput(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return false;
  if (/^(PL|UU|FL|LL|OLAK|RDCLAK)[a-zA-Z0-9_-]{10,}$/.test(trimmed)) return true;
  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.replace(/^www\./, '').toLowerCase();
    return (
      ['youtube.com', 'm.youtube.com', 'youtu.be', 'music.youtube.com'].includes(host) &&
      Boolean(parsed.searchParams.get('list'))
    );
  } catch {
    return false;
  }
}

export const PlaylistUploadPanel: React.FC<PlaylistUploadPanelProps> = ({
  authToken,
  targetSection,
  savedPlaylists,
  categories = [],
  defaultInstructor = '',
  onPublished,
  onNotify,
}) => {
  const [playlistUrl, setPlaylistUrl] = useState('');
  const [fetching, setFetching] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [playlistData, setPlaylistData] = useState<FetchedPlaylistResponse | null>(null);
  const [previewVideo, setPreviewVideo] = useState<FetchedPlaylistVideoItem | null>(null);

  // Batch metadata fields
  const [subject, setSubject] = useState('');
  const [instructor, setInstructor] = useState(defaultInstructor);
  const [categoryId, setCategoryId] = useState(categories[0]?.id || 'ent-skills');
  const [subTopic, setSubTopic] = useState('');
  const [language, setLanguage] = useState('বাংলা');
  const [publishStatus, setPublishStatus] = useState<'Published' | 'Draft'>('Published');

  const lastAutoFetchedRef = useRef<string>('');

  const sectionSavedPlaylists = useMemo(
    () => (savedPlaylists || []).filter((p) => p.targetSection === targetSection),
    [savedPlaylists, targetSection]
  );

  const fetchPlaylist = async (overrideUrl?: string, metaOverrides?: { subject?: string; instructor?: string; categoryId?: string }) => {
    const targetUrl = (overrideUrl !== undefined ? overrideUrl : playlistUrl).trim();
    if (!targetUrl) {
      setErrorMsg('অনুগ্রহ করে একটি YouTube Playlist লিংক পেস্ট করুন।');
      return;
    }

    setFetching(true);
    setErrorMsg('');
    setPlaylistData(null);
    lastAutoFetchedRef.current = targetUrl;

    try {
      const res = await fetch('/api/admin/youtube/fetch-playlist', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          playlistUrl: targetUrl,
          targetSection,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setErrorMsg(json.message || 'প্লেলিস্ট শনাক্ত করা যায়নি।');
        return;
      }

      const hydratedVideos: FetchedPlaylistVideoItem[] = (json.videos || []).map(
        (v: any, idx: number) => ({
          ...v,
          playlistOrder: Number(v.originalOrder) || idx + 1,
          selected: v.availability === 'available' && !v.alreadyImported,
        })
      );

      setPlaylistData({
        playlistId: json.playlistId,
        playlistTitle: json.playlistTitle,
        channelTitle: json.channelTitle,
        thumbnail: json.thumbnail,
        youtubeUrl: json.youtubeUrl,
        totalCount: hydratedVideos.length,
        apiMode: json.apiMode,
        videos: hydratedVideos,
      });

      if (metaOverrides?.subject) {
        setSubject(metaOverrides.subject);
      } else if (!subject.trim()) {
        setSubject(json.playlistTitle || 'সাধারণ');
      }

      if (metaOverrides?.instructor) {
        setInstructor(metaOverrides.instructor);
      } else if (!instructor.trim() && json.channelTitle) {
        setInstructor(json.channelTitle);
      }

      if (metaOverrides?.categoryId) {
        setCategoryId(metaOverrides.categoryId);
      }

      const newReadyCount = hydratedVideos.filter(
        (v) => v.availability === 'available' && !v.alreadyImported
      ).length;
      if (newReadyCount === 0 && hydratedVideos.some((v) => v.alreadyImported)) {
        onNotify('প্লেলিস্ট লোড হয়েছে — এই প্লেলিস্টের সকল উপলব্ধ ভিডিও আগে থেকেই যুক্ত আছে।');
      } else {
        onNotify(`প্লেলিস্ট শনাক্ত হয়েছে! মোট ${hydratedVideos.length}টি ভিডিও পাওয়া গেছে (${newReadyCount}টি নতুন)।`);
      }
    } catch {
      setErrorMsg('সার্ভারের সাথে সংযোগ ব্যর্থ হয়েছে। আবার চেষ্টা করুন।');
    } finally {
      setFetching(false);
    }
  };

  // Auto-detect playlist URL when pasted or typed completely
  useEffect(() => {
    const trimmed = playlistUrl.trim();
    if (!looksLikePlaylistInput(trimmed)) return;
    if (trimmed === lastAutoFetchedRef.current || fetching) return;

    const timer = setTimeout(() => {
      fetchPlaylist(trimmed);
    }, 450);
    return () => clearTimeout(timer);
  }, [playlistUrl]);

  const toggleSelectVideo = (videoId: string) => {
    if (!playlistData) return;
    setPlaylistData({
      ...playlistData,
      videos: playlistData.videos.map((v) =>
        v.videoId === videoId && v.availability === 'available' && !v.alreadyImported
          ? { ...v, selected: !v.selected }
          : v
      ),
    });
  };

  const removeVideoFromQueue = (videoId: string) => {
    if (!playlistData) return;
    const filtered = playlistData.videos
      .filter((v) => v.videoId !== videoId)
      .map((v, idx) => ({ ...v, playlistOrder: idx + 1 }));
    setPlaylistData({
      ...playlistData,
      videos: filtered,
    });
  };

  const updateVideoTitle = (videoId: string, nextTitle: string) => {
    if (!playlistData) return;
    setPlaylistData({
      ...playlistData,
      videos: playlistData.videos.map((v) =>
        v.videoId === videoId ? { ...v, title: nextTitle } : v
      ),
    });
  };

  const moveVideo = (index: number, direction: -1 | 1) => {
    if (!playlistData) return;
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= playlistData.videos.length) return;
    const copy = [...playlistData.videos];
    const [item] = copy.splice(index, 1);
    copy.splice(targetIdx, 0, item);
    const reindexed = copy.map((v, idx) => ({ ...v, playlistOrder: idx + 1 }));
    setPlaylistData({ ...playlistData, videos: reindexed });
  };

  const resetOriginalOrder = () => {
    if (!playlistData) return;
    const sorted = [...playlistData.videos]
      .sort((a, b) => a.originalOrder - b.originalOrder)
      .map((v, idx) => ({ ...v, playlistOrder: idx + 1 }));
    setPlaylistData({ ...playlistData, videos: sorted });
    onNotify('প্লেলিস্টের মূল সিরিয়াল ক্রম ফিরিয়ে আনা হয়েছে।');
  };

  const selectedReadyVideos = useMemo(
    () =>
      (playlistData?.videos || []).filter(
        (v) => v.selected && v.availability === 'available' && !v.alreadyImported
      ),
    [playlistData]
  );

  const unavailableCount = useMemo(
    () => (playlistData?.videos || []).filter((v) => v.availability !== 'available').length,
    [playlistData]
  );

  const alreadyImportedCount = useMemo(
    () => (playlistData?.videos || []).filter((v) => v.alreadyImported).length,
    [playlistData]
  );

  const handlePublishPlaylist = async () => {
    if (!playlistData || fetching || selectedReadyVideos.length === 0) return;
    setPublishing(true);
    setErrorMsg('');

    try {
      const res = await fetch('/api/admin/youtube/publish-playlist', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          playlistId: playlistData.playlistId,
          playlistTitle: playlistData.playlistTitle,
          channelTitle: playlistData.channelTitle,
          thumbnail: playlistData.thumbnail,
          youtubeUrl: playlistData.youtubeUrl,
          targetSection,
          subject: subject.trim() || playlistData.playlistTitle,
          instructor: instructor.trim() || playlistData.channelTitle,
          categoryId,
          subTopic,
          language,
          publishStatus,
          totalCount: playlistData.totalCount,
          videos: selectedReadyVideos.map((v) => ({
            videoId: v.videoId,
            title: v.title,
            description: v.description,
            thumbnail: v.thumbnail,
            duration: v.duration,
            availability: v.availability,
            originalOrder: v.originalOrder,
            playlistOrder: v.playlistOrder,
          })),
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setErrorMsg(json.message || 'প্লেলিস্ট পাবলিশ করা যায়নি।');
        return;
      }

      const cloudRes = await syncYoutubePlaylistBatchToCloud(
        targetSection,
        json.addedVideos || [],
        json.playlistRecord
      );
      if (cloudRes.failedCount > 0) {
        onNotify(
          `${json.message || `প্লেলিস্ট থেকে ${json.addedCount}টি ভিডিও যুক্ত হয়েছে!`} (${cloudRes.failedCount}টি আইটেম ক্লাউডে সিঙ্ক হয়নি)`
        );
      } else {
        onNotify(json.message || `প্লেলিস্ট থেকে ${json.addedCount}টি ভিডিও স্থায়ীভাবে প্রকাশিত হয়েছে!`);
      }

      // Mark published videos as alreadyImported inside preview so duplicates cannot happen twice
      const publishedVidSet = new Set(
        selectedReadyVideos.map((v) => v.videoId)
      );
      setPlaylistData((prev) =>
        prev
          ? {
              ...prev,
              videos: prev.videos.map((v) =>
                publishedVidSet.has(v.videoId)
                  ? { ...v, alreadyImported: true, selected: false }
                  : v
              ),
            }
          : null
      );

      await onPublished();
    } catch {
      setErrorMsg('পাবলিশ করার সময় সার্ভার ত্রুটি হয়েছে।');
    } finally {
      setPublishing(false);
    }
  };

  const activeCategoryObj = categories.find((c) => c.id === categoryId);

  return (
    <div className="space-y-6">
      {/* Step 1: Playlist Link Input Card */}
      <div className="rounded-3xl border border-emerald-500/30 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-extrabold text-base sm:text-lg flex items-center gap-2 text-slate-900 dark:text-white">
              <ListVideo className="w-5 h-5 text-emerald-500" />
              <span>Playlist Upload — ইউটিউব প্লেলিস্ট ইমপোর্ট</span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              YouTube Playlist লিংক পেস্ট করলে স্বয়ংক্রিয়ভাবে সব ভিডিও শনাক্ত হবে। যাচাই ও ক্রম সাজিয়ে এক ক্লিকে সবগুলো পাবলিশ করুন।
            </p>
          </div>
          {playlistData?.apiMode && (
            <span className="px-3 py-1 rounded-lg text-[11px] font-bold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
              {playlistData.apiMode === 'youtube_data_api' ? 'YouTube Data API v3' : 'YouTube Playlist Sync'}
            </span>
          )}
        </div>

        <div className="flex flex-col sm:flex-row gap-2.5">
          <input
            type="url"
            value={playlistUrl}
            onChange={(e) => setPlaylistUrl(e.target.value)}
            onPaste={(e) => {
              const pasted = e.clipboardData.getData('text');
              if (looksLikePlaylistInput(pasted)) {
                setPlaylistUrl(pasted);
                setTimeout(() => fetchPlaylist(pasted), 50);
              }
            }}
            placeholder="https://www.youtube.com/playlist?list=PL... বা প্লেলিস্ট সহ ভিডিও লিংক পেস্ট করুন"
            className="flex-1 px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm outline-none focus:border-emerald-500"
          />
          <button
            type="button"
            disabled={fetching || !playlistUrl.trim()}
            onClick={() => fetchPlaylist()}
            className="px-5 py-3 rounded-xl bg-slate-900 dark:bg-slate-800 hover:bg-slate-800 dark:hover:bg-slate-700 text-white text-xs font-extrabold inline-flex items-center justify-center gap-2 whitespace-nowrap disabled:opacity-50"
          >
            {fetching ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>প্লেলিস্ট লোড হচ্ছে...</span>
              </>
            ) : (
              <>
                <ListVideo className="w-4 h-4 text-emerald-400" />
                <span>Import Playlist</span>
              </>
            )}
          </button>
        </div>

        {fetching && (
          <div className="p-4 rounded-2xl bg-emerald-500/5 border border-emerald-500/20 flex items-center gap-3 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
            <Loader2 className="w-4 h-4 animate-spin shrink-0" />
            <span>প্লেলিস্টের সকল পেজ ও ভিডিওর সময়কাল (Duration) যাচাই করা হচ্ছে। সম্পূর্ণ শনাক্ত না হওয়া পর্যন্ত অপেক্ষা করুন...</span>
          </div>
        )}

        {errorMsg && (
          <div className="p-4 rounded-2xl bg-rose-500/10 border border-rose-500/30 flex items-start gap-2.5 text-xs font-bold text-rose-600 dark:text-rose-400">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}
      </div>

      {/* Step 2, 3, 4: Live Preview, Review & Publish Playlist */}
      {playlistData && (
        <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-5">
          {/* Playlist Header & Stats */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
            <div className="flex items-center gap-4">
              {playlistData.thumbnail && isSafeUrl(playlistData.thumbnail) && (
                <img
                  src={playlistData.thumbnail}
                  alt={playlistData.playlistTitle}
                  className="w-24 aspect-video rounded-xl object-cover shrink-0 border border-slate-200 dark:border-slate-800"
                />
              )}
              <div className="space-y-1 min-w-0">
                <h4 className="font-extrabold text-base sm:text-lg text-slate-900 dark:text-white truncate">
                  {playlistData.playlistTitle}
                </h4>
                <p className="text-xs text-slate-500">
                  {playlistData.channelTitle ? `চ্যানেল: ${playlistData.channelTitle} · ` : ''}
                  মোট শনাক্ত: <strong className="text-slate-900 dark:text-white">{playlistData.videos.length}টি</strong>
                  {alreadyImportedCount > 0 && ` · আগে থেকেই যুক্ত: ${alreadyImportedCount}টি`}
                  {unavailableCount > 0 && ` · অনুপলব্ধ/প্রাইভেট: ${unavailableCount}টি`}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={resetOriginalOrder}
                className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold inline-flex items-center gap-1.5 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <RotateCcw className="w-3.5 h-3.5" /> মূল ক্রমে ফেরান
              </button>
              <button
                type="button"
                disabled={fetching || publishing || selectedReadyVideos.length === 0}
                onClick={handlePublishPlaylist}
                className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-extrabold inline-flex items-center gap-2 shadow-lg shadow-emerald-600/20 disabled:opacity-50"
              >
                {publishing ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Publish হচ্ছে...</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Publish Playlist ({selectedReadyVideos.length})</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Target Metadata Configuration */}
          {targetSection === 'video-classes' ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-4 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
              <div>
                <label className="block text-[11px] font-bold text-slate-500 mb-1">বিষয় / কোর্স ক্যাটাগরি</label>
                <input
                  type="text"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="যেমন: Physics HSC / English Grammar"
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs font-semibold"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-500 mb-1">শিক্ষক / চ্যানেল</label>
                <input
                  type="text"
                  value={instructor}
                  onChange={(e) => setInstructor(e.target.value)}
                  placeholder="শিক্ষকের নাম"
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs font-semibold"
                />
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 p-4 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
              <div>
                <label className="block text-[11px] font-bold text-slate-500 mb-1">ক্যাটাগরি</label>
                <select
                  value={categoryId}
                  onChange={(e) => {
                    setCategoryId(e.target.value);
                    setSubTopic('');
                  }}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs font-semibold"
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>{c.nameBn}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-500 mb-1">উপ-বিষয়</label>
                <select
                  value={subTopic}
                  onChange={(e) => setSubTopic(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs"
                >
                  <option value="">সাধারণ / ঐচ্ছিক</option>
                  {(activeCategoryObj?.subTopics || []).map((st) => (
                    <option key={st} value={st}>{st}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-500 mb-1">ভাষা</label>
                <input
                  type="text"
                  value={language}
                  onChange={(e) => setLanguage(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-500 mb-1">প্রকাশের ধরন</label>
                <select
                  value={publishStatus}
                  onChange={(e) => setPublishStatus(e.target.value as 'Published' | 'Draft')}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs font-bold"
                >
                  <option value="Published">Published (সরাসরি প্রকাশ)</option>
                  <option value="Draft">Draft (খসড়া)</option>
                </select>
              </div>
            </div>
          )}

          {/* Review Summary Strip */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold bg-emerald-500/5 border border-emerald-500/20 rounded-2xl px-4 py-2.5">
            <span className="text-emerald-700 dark:text-emerald-300">
              পাবলিশের জন্য প্রস্তুত: <strong>{selectedReadyVideos.length}টি ভিডিও</strong> (প্রতিটি ভিডিও আলাদাভাবে সিরিয়াল ক্রম অনুযায়ী যুক্ত হবে)
            </span>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() =>
                  setPlaylistData((prev) =>
                    prev
                      ? {
                          ...prev,
                          videos: prev.videos.map((v) =>
                            v.availability === 'available' && !v.alreadyImported
                              ? { ...v, selected: true }
                              : v
                          ),
                        }
                      : null
                  )
                }
                className="text-sky-600 dark:text-sky-400 hover:underline"
              >
                সব নতুন নির্বাচন করুন
              </button>
              <button
                type="button"
                onClick={() =>
                  setPlaylistData((prev) =>
                    prev
                      ? { ...prev, videos: prev.videos.map((v) => ({ ...v, selected: false })) }
                      : null
                  )
                }
                className="text-slate-500 hover:underline"
              >
                সব আনচেক করুন
              </button>
            </div>
          </div>

          {/* Videos List Layout */}
          <div className="space-y-2.5 max-h-[520px] overflow-y-auto pr-1">
            {playlistData.videos.map((v, idx) => {
              const isUnavailable = v.availability !== 'available';
              const isDisabled = isUnavailable || v.alreadyImported;

              return (
                <div
                  key={`${v.videoId}-${idx}`}
                  className={`p-3 sm:p-3.5 rounded-2xl border transition flex flex-col md:flex-row md:items-center gap-3 ${
                    isUnavailable
                      ? 'border-rose-500/25 bg-rose-500/5 opacity-75'
                      : v.alreadyImported
                      ? 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 opacity-80'
                      : v.selected
                      ? 'border-emerald-500/40 bg-emerald-500/[0.03]'
                      : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 opacity-75'
                  }`}
                >
                  {/* Serial & Checkbox */}
                  <div className="flex items-center gap-2.5 shrink-0">
                    <input
                      type="checkbox"
                      checked={v.selected}
                      disabled={isDisabled}
                      onChange={() => toggleSelectVideo(v.videoId)}
                      aria-label={`Select ${v.title}`}
                      className="w-4 h-4 accent-emerald-600 rounded cursor-pointer disabled:cursor-not-allowed"
                    />
                    <span className="w-8 h-8 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-extrabold flex items-center justify-center tabular-nums">
                      #{v.playlistOrder}
                    </span>
                    <div className="relative w-28 aspect-video rounded-xl overflow-hidden bg-slate-900 shrink-0">
                      {v.thumbnail && isSafeUrl(v.thumbnail) ? (
                        <img src={v.thumbnail} alt={v.title} className="w-full h-full object-cover" />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-slate-500">
                          <PlayCircle className="w-5 h-5" />
                        </div>
                      )}
                      {v.duration && (
                        <span className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded bg-slate-950/85 text-white text-[10px] font-bold tabular-nums">
                          {v.duration}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Video Details */}
                  <div className="flex-1 min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      {v.availability === 'private' && (
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-500/15 text-amber-600 dark:text-amber-400">
                          Private Video
                        </span>
                      )}
                      {v.availability === 'deleted' && (
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-rose-500/15 text-rose-600 dark:text-rose-400">
                          Deleted Video
                        </span>
                      )}
                      {v.availability === 'unavailable' && (
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-rose-500/15 text-rose-600 dark:text-rose-400">
                          Unavailable
                        </span>
                      )}
                      {v.alreadyImported && (
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-sky-500/15 text-sky-600 dark:text-sky-400">
                          আগে থেকেই যুক্ত (Duplicate প্রতিরোধ)
                        </span>
                      )}
                      {v.availability === 'available' && !v.alreadyImported && (
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                          নতুন ভিডিও · সিরিয়াল #{v.playlistOrder}
                        </span>
                      )}
                      {v.duration && (
                        <span className="text-[11px] text-slate-500 inline-flex items-center gap-1 tabular-nums">
                          <Clock className="w-3 h-3" /> {v.duration}
                        </span>
                      )}
                    </div>

                    {isUnavailable ? (
                      <p className="text-xs font-bold text-slate-500">{v.title}</p>
                    ) : (
                      <input
                        type="text"
                        value={v.title}
                        onChange={(e) => updateVideoTitle(v.videoId, e.target.value)}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs sm:text-sm font-bold text-slate-900 dark:text-white"
                      />
                    )}

                    <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500">
                      {v.channelTitle && <span>চ্যানেল: {v.channelTitle}</span>}
                      {v.youtubeUrl && isSafeUrl(v.youtubeUrl) && (
                        <a
                          href={v.youtubeUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-sky-600 dark:text-sky-400 hover:underline inline-flex items-center gap-1 truncate max-w-[260px]"
                        >
                          <span>{v.youtubeUrl}</span>
                          <ExternalLink className="w-3 h-3 shrink-0" />
                        </a>
                      )}
                    </div>
                  </div>

                  {/* Actions: Preview, Reorder, Exclude */}
                  <div className="flex items-center gap-1.5 shrink-0 justify-end">
                    {!isUnavailable && (
                      <button
                        type="button"
                        onClick={() => setPreviewVideo(v)}
                        className="px-2.5 py-1.5 rounded-lg bg-sky-600/10 text-sky-600 dark:text-sky-400 hover:bg-sky-600/20 text-[11px] font-bold inline-flex items-center gap-1"
                        title="ভিডিও প্রিভিউ দেখুন"
                      >
                        <PlayCircle className="w-3.5 h-3.5" /> Preview
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => moveVideo(idx, -1)}
                      className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-35"
                      title="উপরে নিন"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === playlistData.videos.length - 1}
                      onClick={() => moveVideo(idx, 1)}
                      className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-35"
                      title="নিচে নিন"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => removeVideoFromQueue(v.videoId)}
                      className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-500/10"
                      title="তালিকা থেকে বাদ দিন"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Bottom Publish Bar */}
          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-slate-500">
              সর্বমোট {selectedReadyVideos.length}টি ভিডিও পাবলিশ করা হবে (মূল ক্রম ও ডুপ্লিকেট ফিল্টারসহ)
            </p>
            <button
              type="button"
              disabled={fetching || publishing || selectedReadyVideos.length === 0}
              onClick={handlePublishPlaylist}
              className="px-6 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-extrabold inline-flex items-center gap-2 shadow-lg shadow-emerald-600/20 disabled:opacity-50"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{publishing ? 'Publish হচ্ছে...' : `Publish Playlist (${selectedReadyVideos.length}টি ভিডিও)`}</span>
            </button>
          </div>
        </div>
      )}

      {/* Step 5: Saved Playlists & One-Click Playlist Update System */}
      {sectionSavedPlaylists.length > 0 && (
        <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="font-extrabold text-sm sm:text-base flex items-center gap-2">
                <RefreshCw className="w-4 h-4 text-emerald-500" />
                <span>সংরক্ষিত প্লেলিস্ট ও Update Playlist ({sectionSavedPlaylists.length})</span>
              </h4>
              <p className="text-xs text-slate-500 mt-0.5">
                ভবিষ্যতে YouTube প্লেলিস্টে নতুন ভিডিও যুক্ত হলে Update Playlist-এ ক্লিক করে ডুপ্লিকেট ছাড়াই নতুন ভিডিও আনুন।
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {sectionSavedPlaylists.map((pl) => (
              <div
                key={pl.id}
                className="p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  {pl.thumbnail && isSafeUrl(pl.thumbnail) ? (
                    <img src={pl.thumbnail} alt={pl.title} className="w-16 aspect-video rounded-lg object-cover shrink-0" />
                  ) : (
                    <div className="w-16 aspect-video rounded-lg bg-slate-200 dark:bg-slate-800 flex items-center justify-center shrink-0">
                      <ListVideo className="w-4 h-4 text-slate-500" />
                    </div>
                  )}
                  <div className="min-w-0">
                    <p className="font-bold text-xs sm:text-sm truncate text-slate-900 dark:text-white">{pl.title}</p>
                    <p className="text-[11px] text-slate-500 truncate">
                      যুক্ত ভিডিও: {pl.importedCount} / {pl.totalCount} · আপডেট: {pl.lastUpdatedAt?.split('T')[0] || 'সম্প্রতি'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={fetching}
                  onClick={() => {
                    setPlaylistUrl(pl.youtubeUrl);
                    fetchPlaylist(pl.youtubeUrl, {
                      subject: pl.subject,
                      instructor: pl.instructor,
                      categoryId: pl.categoryId,
                    });
                  }}
                  className="px-3.5 py-2 rounded-xl bg-emerald-600/15 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-600/25 text-xs font-extrabold inline-flex items-center gap-1.5 shrink-0 disabled:opacity-50"
                >
                  <RefreshCw className="w-3.5 h-3.5" /> Update Playlist
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Individual Video Preview Modal */}
      {previewVideo && (
        <div
          className="fixed inset-0 z-[105] bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-3xl rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden shadow-2xl">
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[11px] font-bold text-emerald-500">সিরিয়াল #{previewVideo.playlistOrder} প্রিভিউ</p>
                <h4 className="font-extrabold text-sm sm:text-base truncate">{previewVideo.title}</h4>
              </div>
              <button
                type="button"
                onClick={() => setPreviewVideo(null)}
                className="p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <YouTubeInternalPlayer
              key={previewVideo.videoId}
              videoId={previewVideo.videoId}
              title={previewVideo.title}
              autoplay
            />
          </div>
        </div>
      )}
    </div>
  );
};
