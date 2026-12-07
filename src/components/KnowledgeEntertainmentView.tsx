import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  ArrowLeft, Search, Play, Bookmark, Clock, CheckCircle2, Eye,
  ChevronRight, ChevronLeft, Layers, Film, Sparkles, Compass, X,
  ListVideo, ShieldCheck, RefreshCw
} from 'lucide-react';
import {
  EntertainmentCategory,
  EntertainmentVideo,
  EntertainmentSeries,
  EntertainmentEpisode,
  EntertainmentFeaturedContent,
  EntertainmentWatchHistory,
  EntertainmentBookmark,
  YoutubePlaylistRecord,
  User,
} from '../types';
import {
  DEFAULT_ENTERTAINMENT_CATEGORIES,
  DEFAULT_ENTERTAINMENT_FEATURED,
  ENTERTAINMENT_FILTER_TABS,
} from '../data/entertainmentCategories';
import { isSafeUrl } from '../utils/coverGenerator';
import { YouTubeInternalPlayer } from './YouTubeInternalPlayer';

// Unique minimal icon for Knowledge & Entertainment (Book pages + Play triangle)
export const KnowledgeHubIcon: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.9"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H11v16H6.5A2.5 2.5 0 0 0 4 21V5.5z" />
    <path d="M20 5.5A2.5 2.5 0 0 0 17.5 3H13v16h4.5a2.5 2.5 0 0 1 2.5 2V5.5z" />
    <polygon points="10.2,8.2 15.2,11 10.2,13.8" fill="currentColor" stroke="none" />
  </svg>
);

const ARTWORK = {
  heroFantasy: '/src/assets/images/knowledge_hero_fantasy_1796371334053.jpg',
  spaceCosmos: '/src/assets/images/edu_space_cosmos_1796371334588.jpg',
  scienceLab: '/src/assets/images/edu_science_lab_1796371334549.jpg',
  historyWorld: '/src/assets/images/edu_history_world_1796371337605.jpg',
  skillsCreator: '/src/assets/images/edu_skills_creator_1796371335877.jpg',
};

const getCategoryArtwork = (slugOrId: string): string => {
  const k = slugOrId.toLowerCase();
  if (k.includes('series') || k.includes('space')) return ARTWORK.spaceCosmos;
  if (k.includes('animation') || k.includes('science') || k.includes('tech')) return ARTWORK.scienceLab;
  if (k.includes('documentary') || k.includes('history')) return ARTWORK.historyWorld;
  if (k.includes('skill') || k.includes('business') || k.includes('career')) return ARTWORK.skillsCreator;
  return ARTWORK.heroFantasy;
};

interface KnowledgeEntertainmentViewProps {
  categories: EntertainmentCategory[];
  initialVideos: EntertainmentVideo[];
  initialSeries: EntertainmentSeries[];
  initialEpisodes: EntertainmentEpisode[];
  initialFeatured: EntertainmentFeaturedContent;
  savedPlaylists?: YoutubePlaylistRecord[];
  currentUser: User | null;
  authToken: string;
  isAdmin: boolean;
  initialTarget?: {
    itemType: 'video' | 'series' | 'episode';
    itemId: string;
    seriesId?: string;
  } | null;
  onClearInitialTarget?: () => void;
  onBackHome: () => void;
  onOpenAdminEntertainment: () => void;
  onRequireLogin: () => void;
  onNotify: (msg: string) => void;
}

const SafeMediaThumb: React.FC<{
  src?: string;
  alt: string;
  fallbackImg?: string;
  className?: string;
}> = ({ src, alt, fallbackImg = ARTWORK.scienceLab, className = 'w-full h-full object-cover' }) => {
  const [errored, setErrored] = useState(false);
  const resolved = !errored && src && isSafeUrl(src) ? src : fallbackImg;

  if (!resolved || errored) {
    return (
      <div className="w-full h-full bg-gradient-to-br from-slate-800 via-indigo-950 to-slate-900 flex items-center justify-center">
        <KnowledgeHubIcon className="w-10 h-10 text-indigo-400/70" />
      </div>
    );
  }

  return (
    <img
      src={resolved}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setErrored(true)}
      className={className}
    />
  );
};

export const KnowledgeEntertainmentView: React.FC<KnowledgeEntertainmentViewProps> = ({
  categories: propCategories,
  initialVideos,
  initialSeries,
  initialEpisodes,
  initialFeatured,
  savedPlaylists = [],
  currentUser,
  authToken,
  isAdmin,
  initialTarget,
  onClearInitialTarget,
  onBackHome,
  onOpenAdminEntertainment,
  onRequireLogin,
  onNotify,
}) => {
  const categories = propCategories.length > 0 ? propCategories : DEFAULT_ENTERTAINMENT_CATEGORIES;
  const [videos, setVideos] = useState<EntertainmentVideo[]>(initialVideos);
  const [seriesList, setSeriesList] = useState<EntertainmentSeries[]>(initialSeries);
  const [episodes, setEpisodes] = useState<EntertainmentEpisode[]>(initialEpisodes);
  const [featuredContent, setFeaturedContent] = useState<EntertainmentFeaturedContent>(
    initialFeatured || DEFAULT_ENTERTAINMENT_FEATURED
  );

  // User history & bookmarks
  const [watchHistory, setWatchHistory] = useState<EntertainmentWatchHistory[]>([]);
  const [bookmarks, setBookmarks] = useState<EntertainmentBookmark[]>([]);
  const [showLibraryDrawer, setShowLibraryDrawer] = useState(false);

  // Sub-view Navigation
  const [subView, setSubView] = useState<'browse' | 'series' | 'watch'>('browse');
  const [activeVideo, setActiveVideo] = useState<EntertainmentVideo | null>(null);
  const [activeEpisode, setActiveEpisode] = useState<EntertainmentEpisode | null>(null);
  const [activeSeries, setActiveSeries] = useState<EntertainmentSeries | null>(null);

  // Filtering & Search
  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState<string>('all');
  const [selectedSubTopic, setSelectedSubTopic] = useState<string>('');
  const [refreshing, setRefreshing] = useState(false);

  const catalogRef = useRef<HTMLDivElement | null>(null);
  const lastSavedSecRef = useRef<number>(0);

  // Sync props updates
  useEffect(() => {
    setVideos(initialVideos);
    setSeriesList(initialSeries);
    setEpisodes(initialEpisodes);
    setFeaturedContent(initialFeatured || DEFAULT_ENTERTAINMENT_FEATURED);
  }, [initialVideos, initialSeries, initialEpisodes, initialFeatured]);

  // Fetch user personal history & bookmarks if authenticated
  const fetchMyEntertainment = async () => {
    if (!authToken) {
      setWatchHistory([]);
      setBookmarks([]);
      return;
    }
    try {
      const res = await fetch('/api/entertainment/my', {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      const json = await res.json();
      if (json.success) {
        setWatchHistory(json.watchHistory || []);
        setBookmarks(json.bookmarks || []);
      }
    } catch {
      // ignore cleanly
    }
  };

  const refreshOverview = async () => {
    setRefreshing(true);
    try {
      const res = await fetch('/api/entertainment/overview');
      const json = await res.json();
      if (json.success) {
        setVideos(json.videos || []);
        setSeriesList(json.series || []);
        setEpisodes(json.episodes || []);
        if (json.featuredContent) setFeaturedContent(json.featuredContent);
      }
      await fetchMyEntertainment();
    } finally {
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchMyEntertainment();
  }, [authToken]);

  // Handle deep-link target from Student Dashboard or external navigation
  useEffect(() => {
    if (!initialTarget) return;
    if (initialTarget.itemType === 'video') {
      const vid = videos.find((v) => v.id === initialTarget.itemId);
      if (vid) {
        openWatchVideo(vid);
      }
    } else if (initialTarget.itemType === 'series') {
      const ser = seriesList.find((s) => s.id === initialTarget.itemId);
      if (ser) {
        openSeriesDetail(ser);
      }
    } else if (initialTarget.itemType === 'episode') {
      const ep = episodes.find((e) => e.id === initialTarget.itemId);
      if (ep) {
        const ser = seriesList.find((s) => s.id === (initialTarget.seriesId || ep.seriesId)) || null;
        openWatchEpisode(ep, ser);
      }
    }
    onClearInitialTarget?.();
  }, [initialTarget, videos, seriesList, episodes]);

  // Helper: Increment view & record watch history
  const recordWatchProgress = async (
    itemType: 'video' | 'episode',
    itemId: string,
    progressSeconds: number,
    durationSeconds: number,
    completed = false
  ) => {
    if (!authToken) return;
    try {
      const res = await fetch('/api/entertainment/watch-history', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          itemType,
          itemId,
          progressSeconds,
          durationSeconds,
          completed,
        }),
      });
      const json = await res.json();
      if (json.success && Array.isArray(json.watchHistory)) {
        setWatchHistory(json.watchHistory);
      }
    } catch {
      // ignore
    }
  };

  const incrementItemView = async (itemType: 'video' | 'episode', itemId: string) => {
    try {
      const res = await fetch('/api/entertainment/view', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ itemType, itemId }),
      });
      const json = await res.json();
      if (json.success && typeof json.views === 'number') {
        if (itemType === 'video') {
          setVideos((prev) => prev.map((v) => (v.id === itemId ? { ...v, views: json.views } : v)));
          setActiveVideo((prev) => (prev && prev.id === itemId ? { ...prev, views: json.views } : prev));
        } else {
          setEpisodes((prev) => prev.map((e) => (e.id === itemId ? { ...e, views: json.views } : e)));
          setActiveEpisode((prev) => (prev && prev.id === itemId ? { ...prev, views: json.views } : prev));
        }
      }
    } catch {
      // ignore
    }
  };

  const openWatchVideo = (vid: EntertainmentVideo) => {
    setActiveVideo(vid);
    setActiveEpisode(null);
    setActiveSeries(null);
    setSubView('watch');
    lastSavedSecRef.current = 0;
    incrementItemView('video', vid.id);
    if (authToken) {
      recordWatchProgress('video', vid.id, 1, 0, false);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openSeriesDetail = (ser: EntertainmentSeries) => {
    setActiveSeries(ser);
    setActiveVideo(null);
    setActiveEpisode(null);
    setSubView('series');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openWatchEpisode = (ep: EntertainmentEpisode, ser: EntertainmentSeries | null) => {
    setActiveEpisode(ep);
    setActiveSeries(ser || seriesList.find((s) => s.id === ep.seriesId) || null);
    setActiveVideo(null);
    setSubView('watch');
    lastSavedSecRef.current = 0;
    incrementItemView('episode', ep.id);
    if (authToken) {
      recordWatchProgress('episode', ep.id, 1, 0, false);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const isBookmarked = (itemType: 'video' | 'series' | 'episode', itemId: string, listType: 'saved' | 'watch_later') =>
    bookmarks.some((b) => b.itemType === itemType && b.itemId === itemId && b.listType === listType);

  const toggleBookmark = async (
    itemType: 'video' | 'series' | 'episode',
    itemId: string,
    listType: 'saved' | 'watch_later'
  ) => {
    if (!currentUser || !authToken) {
      onNotify('সংরক্ষণ বা Watch Later তালিকায় রাখতে অনুগ্রহ করে লগইন করুন।');
      onRequireLogin();
      return;
    }
    try {
      const res = await fetch('/api/entertainment/bookmarks', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ itemType, itemId, listType }),
      });
      const json = await res.json();
      if (json.success) {
        setBookmarks(json.bookmarks || []);
        onNotify(
          json.active
            ? listType === 'watch_later'
              ? 'Watch Later তালিকায় যুক্ত হয়েছে।'
              : 'সংরক্ষিত তালিকায় যুক্ত হয়েছে।'
            : 'তালিকা থেকে সরানো হয়েছে।'
        );
      }
    } catch {
      onNotify('নেটওয়ার্ক ত্রুটি হয়েছে।');
    }
  };

  // Hero resolved content
  const heroVideo = featuredContent.heroMode === 'video'
    ? videos.find((v) => v.id === featuredContent.heroVideoId) || null
    : null;
  const heroSeries = featuredContent.heroMode === 'series'
    ? seriesList.find((s) => s.id === featuredContent.heroSeriesId) || null
    : null;

  const heroTitle =
    heroVideo?.title ||
    heroSeries?.title ||
    featuredContent.customHeadline ||
    'জ্ঞান অর্জনের নতুন এক জগতে স্বাগতম';
  const heroSubtitle =
    heroVideo?.description ||
    heroSeries?.description ||
    featuredContent.customSubtitle ||
    'বিনোদনের সঙ্গে শেখো নতুন কিছু, আবিষ্কার করো অজানা জগৎ।';
  const heroBackdrop =
    (heroVideo?.thumbnailUrl && isSafeUrl(heroVideo.thumbnailUrl) ? heroVideo.thumbnailUrl : '') ||
    (heroSeries?.coverImage && isSafeUrl(heroSeries.coverImage) ? heroSeries.coverImage : '') ||
    (featuredContent.customBackdropUrl && isSafeUrl(featuredContent.customBackdropUrl)
      ? featuredContent.customBackdropUrl
      : ARTWORK.heroFantasy);

  const handleHeroPrimaryAction = () => {
    if (heroVideo) {
      openWatchVideo(heroVideo);
      return;
    }
    if (heroSeries) {
      const firstEp = episodes
        .filter((e) => e.seriesId === heroSeries.id)
        .sort((a, b) => a.episodeNumber - b.episodeNumber)[0];
      if (firstEp) {
        openWatchEpisode(firstEp, heroSeries);
      } else {
        openSeriesDetail(heroSeries);
      }
      return;
    }
    const spotlight = videos.find((v) => v.featuredStatus) || videos[0];
    if (spotlight) {
      openWatchVideo(spotlight);
    } else {
      catalogRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  };

  // Filtering Helpers
  const matchesFilterTab = (catId: string, catName?: string, subTopic?: string, filterKey = activeFilter) => {
    if (filterKey === 'all') return true;
    const f = filterKey.toLowerCase();
    const cat = categories.find((c) => c.id === catId);
    if (cat) {
      if (cat.sectionKey === f || cat.slug.toLowerCase() === f || cat.id === `ent-${f}`) return true;
      if (cat.nameEn.toLowerCase().includes(f) || cat.nameBn.toLowerCase().includes(f)) return true;
    }
    if (catName && catName.toLowerCase().includes(f)) return true;
    if (subTopic && subTopic.toLowerCase().includes(f)) return true;
    return false;
  };

  const filteredVideos = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = videos.filter((v) => {
      if (!matchesFilterTab(v.categoryId, v.categoryName, v.subTopic)) return false;
      if (selectedSubTopic && (v.subTopic || '').toLowerCase() !== selectedSubTopic.toLowerCase()) return false;
      if (!q) return true;
      return (
        v.title.toLowerCase().includes(q) ||
        (v.description && v.description.toLowerCase().includes(q)) ||
        (v.categoryName && v.categoryName.toLowerCase().includes(q)) ||
        (v.subTopic && v.subTopic.toLowerCase().includes(q)) ||
        (v.playlistTitle && v.playlistTitle.toLowerCase().includes(q))
      );
    });
    const plFirstIdx = new Map<string, number>();
    list.forEach((item, idx) => {
      if (item.playlistId && !plFirstIdx.has(item.playlistId)) {
        plFirstIdx.set(item.playlistId, idx);
      }
    });
    return list
      .map((item, idx) => ({
        item,
        groupIdx: item.playlistId ? (plFirstIdx.get(item.playlistId) ?? idx) : idx,
        orderVal: item.playlistId ? (Number(item.playlistOrder) || 99999) : idx,
      }))
      .sort((a, b) => (a.groupIdx !== b.groupIdx ? a.groupIdx - b.groupIdx : a.orderVal - b.orderVal))
      .map((entry) => entry.item);
  }, [videos, searchQuery, activeFilter, selectedSubTopic, categories]);

  const filteredSeries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return seriesList.filter((s) => {
      if (activeFilter !== 'all' && activeFilter !== 'series') {
        if (!matchesFilterTab(s.categoryId, s.categoryName, s.subTopic)) return false;
      }
      if (!q) return true;
      return (
        s.title.toLowerCase().includes(q) ||
        (s.description && s.description.toLowerCase().includes(q)) ||
        (s.categoryName && s.categoryName.toLowerCase().includes(q)) ||
        (s.subTopic && s.subTopic.toLowerCase().includes(q))
      );
    });
  }, [seriesList, searchQuery, activeFilter, categories]);

  // Categorized rails
  const trendingVideos = useMemo(() => videos.filter((v) => v.trendingStatus), [videos]);
  const recommendedVideos = useMemo(() => videos.filter((v) => v.recommendedStatus), [videos]);
  const animationVideos = useMemo(
    () => videos.filter((v) => matchesFilterTab(v.categoryId, v.categoryName, v.subTopic, 'animation')),
    [videos, categories]
  );
  const skillsVideos = useMemo(
    () => videos.filter((v) => matchesFilterTab(v.categoryId, v.categoryName, v.subTopic, 'skills')),
    [videos, categories]
  );
  const documentaryVideos = useMemo(
    () => videos.filter((v) => matchesFilterTab(v.categoryId, v.categoryName, v.subTopic, 'documentary')),
    [videos, categories]
  );
  const inspirationVideos = useMemo(
    () => videos.filter((v) => matchesFilterTab(v.categoryId, v.categoryName, v.subTopic, 'inspiration')),
    [videos, categories]
  );
  const recentlyAddedVideos = useMemo(
    () => [...videos].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()).slice(0, 12),
    [videos]
  );

  const playlistCollections = useMemo(() => {
    const map = new Map<string, { id: string; title: string; thumbnail: string; videos: EntertainmentVideo[] }>();
    videos.forEach((v) => {
      if (!v.playlistId) return;
      const existing = map.get(v.playlistId);
      if (existing) {
        existing.videos.push(v);
      } else {
        map.set(v.playlistId, {
          id: v.playlistId,
          title: v.playlistTitle || 'YouTube প্লেলিস্ট',
          thumbnail: v.thumbnailUrl || (v.youtubeVideoId ? `https://img.youtube.com/vi/${v.youtubeVideoId}/hqdefault.jpg` : ARTWORK.scienceLab),
          videos: [v],
        });
      }
    });
    savedPlaylists.forEach((pl) => {
      const existing = map.get(pl.playlistId);
      if (existing) {
        if (pl.title) existing.title = pl.title;
        if (pl.thumbnail) existing.thumbnail = pl.thumbnail;
      }
    });
    return Array.from(map.values()).map((pl) => ({
      ...pl,
      videos: [...pl.videos].sort((a, b) => (Number(a.playlistOrder) || 9999) - (Number(b.playlistOrder) || 9999)),
    }));
  }, [videos, savedPlaylists]);

  const orderedAllVideos = useMemo(() => {
    const plFirstIdx = new Map<string, number>();
    videos.forEach((item, idx) => {
      if (item.playlistId && !plFirstIdx.has(item.playlistId)) {
        plFirstIdx.set(item.playlistId, idx);
      }
    });
    return videos
      .map((item, idx) => ({
        item,
        groupIdx: item.playlistId ? (plFirstIdx.get(item.playlistId) ?? idx) : idx,
        orderVal: item.playlistId ? (Number(item.playlistOrder) || 99999) : idx,
      }))
      .sort((a, b) => (a.groupIdx !== b.groupIdx ? a.groupIdx - b.groupIdx : a.orderVal - b.orderVal))
      .map((entry) => entry.item);
  }, [videos]);

  const animationCategory = categories.find((c) => c.sectionKey === 'animation' || c.id === 'ent-animation');
  const skillsCategory = categories.find((c) => c.sectionKey === 'skills' || c.id === 'ent-skills');
  const documentaryCategory = categories.find((c) => c.sectionKey === 'documentary' || c.id === 'ent-documentary');
  const inspirationCategory = categories.find((c) => c.sectionKey === 'inspiration' || c.id === 'ent-inspiration');

  const isFilteredMode = Boolean(searchQuery.trim() || activeFilter !== 'all' || selectedSubTopic);

  // Video card renderer (zero pills, sharp hierarchy, hover zoom)
  const renderVideoCard = (v: EntertainmentVideo) => {
    const progressItem = watchHistory.find((h) => h.itemType === 'video' && h.itemId === v.id);
    const pct =
      progressItem && progressItem.durationSeconds > 0
        ? Math.min(100, Math.round((progressItem.progressSeconds / progressItem.durationSeconds) * 100))
        : 0;
    const saved = isBookmarked('video', v.id, 'saved');

    return (
      <div
        key={v.id}
        className="group w-[260px] sm:w-[290px] shrink-0 rounded-2xl bg-slate-900/90 border border-slate-800/90 hover:border-indigo-500/60 overflow-hidden transition flex flex-col justify-between"
      >
        <button
          type="button"
          onClick={() => openWatchVideo(v)}
          className="text-left block w-full focus:outline-none"
        >
          <div className="aspect-video w-full bg-slate-950 relative overflow-hidden">
            <SafeMediaThumb
              src={v.thumbnailUrl}
              alt={v.title}
              fallbackImg={getCategoryArtwork(v.categoryId)}
              className="w-full h-full object-cover group-hover:scale-105 transition duration-300 motion-reduce:transition-none"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/20 to-transparent" />
            <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition duration-200">
              <div className="w-12 h-12 rounded-full bg-indigo-600/95 text-white flex items-center justify-center shadow-xl">
                <Play className="w-5 h-5 fill-current ml-0.5" />
              </div>
            </div>
            <div className="absolute bottom-2.5 left-3 right-3 flex items-center justify-between text-[11px] font-bold text-slate-200">
              <span className="truncate">{v.categoryName || 'শিক্ষামূলক ভিডিও'}</span>
              <span className="tabular-nums bg-slate-950/80 px-2 py-0.5 rounded-md">{v.duration || '10:00'}</span>
            </div>
            {pct > 0 && (
              <div className="absolute bottom-0 left-0 right-0 h-1 bg-slate-800">
                <div className="h-full bg-indigo-500" style={{ width: `${pct}%` }} />
              </div>
            )}
          </div>
          <div className="p-4 space-y-1.5">
            <h4 className="font-extrabold text-sm sm:text-base text-white line-clamp-2 group-hover:text-indigo-300 transition">
              {v.title}
            </h4>
            <p className="text-[11px] text-slate-400 line-clamp-2 leading-relaxed">
              {v.description || v.subTopic || 'শিক্ষামূলক ও জ্ঞানবর্ধক ভিডিও'}
            </p>
          </div>
        </button>

        <div className="px-4 py-2.5 border-t border-slate-800/80 flex items-center justify-between text-[11px] text-slate-400">
          <span className="inline-flex items-center gap-1 tabular-nums">
            <Eye className="w-3.5 h-3.5 text-indigo-400" /> {v.views || 0} বার দেখা হয়েছে
          </span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => toggleBookmark('video', v.id, 'watch_later')}
              title="Watch Later"
              className={`p-1.5 rounded-lg hover:bg-slate-800 transition ${
                isBookmarked('video', v.id, 'watch_later') ? 'text-amber-400' : 'text-slate-400'
              }`}
            >
              <Clock className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => toggleBookmark('video', v.id, 'saved')}
              title="সংরক্ষণ করুন"
              className={`p-1.5 rounded-lg hover:bg-slate-800 transition ${
                saved ? 'text-indigo-400' : 'text-slate-400'
              }`}
            >
              <Bookmark className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    );
  };

  // Series card renderer
  const renderSeriesCard = (s: EntertainmentSeries) => {
    const epCount = episodes.filter((e) => e.seriesId === s.id).length;
    return (
      <div
        key={s.id}
        className="group w-[260px] sm:w-[300px] shrink-0 rounded-2xl bg-slate-900/90 border border-slate-800 hover:border-amber-400/60 overflow-hidden transition flex flex-col justify-between"
      >
        <button
          type="button"
          onClick={() => openSeriesDetail(s)}
          className="text-left block w-full focus:outline-none"
        >
          <div className="aspect-video w-full bg-slate-950 relative overflow-hidden">
            <SafeMediaThumb
              src={s.coverImage}
              alt={s.title}
              fallbackImg={ARTWORK.spaceCosmos}
              className="w-full h-full object-cover group-hover:scale-105 transition duration-300 motion-reduce:transition-none"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/25 to-transparent" />
            <div className="absolute bottom-2.5 left-3 right-3 flex items-center justify-between text-[11px] font-bold">
              <span className="text-amber-300 flex items-center gap-1">
                <Layers className="w-3.5 h-3.5" /> ওয়েব সিরিজ
              </span>
              <span className="text-slate-200 tabular-nums">{epCount} টি পর্ব</span>
            </div>
          </div>
          <div className="p-4 space-y-1.5">
            <h4 className="font-extrabold text-base text-white line-clamp-1 group-hover:text-amber-300 transition">
              {s.title}
            </h4>
            <p className="text-xs text-slate-400 line-clamp-2 leading-relaxed">
              {s.description || `${s.categoryName || 'নলেজ ওয়েব সিরিজ'} · ${s.language}`}
            </p>
          </div>
        </button>
        <div className="px-4 py-2.5 border-t border-slate-800/80 flex items-center justify-between text-xs">
          <button
            type="button"
            onClick={() => openSeriesDetail(s)}
            className="text-amber-300 font-bold inline-flex items-center gap-1 hover:underline"
          >
            <span>পর্বসমূহ দেখুন</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => toggleBookmark('series', s.id, 'saved')}
            className={`p-1.5 rounded-lg hover:bg-slate-800 ${
              isBookmarked('series', s.id, 'saved') ? 'text-indigo-400' : 'text-slate-400'
            }`}
            title="সিরিজ সংরক্ষণ করুন"
          >
            <Bookmark className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    );
  };

  // Horizontal rail wrapper
  const renderHorizontalRail = (
    title: string,
    subtitle: string,
    items: React.ReactNode[],
    subTopicChips?: string[],
    filterKey?: string
  ) => {
    if (items.length === 0 && (!subTopicChips || subTopicChips.length === 0)) return null;
    return (
      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h3 className="text-xl sm:text-2xl font-extrabold text-white tracking-tight">{title}</h3>
            {subtitle && <p className="text-xs text-slate-400 mt-0.5">{subtitle}</p>}
          </div>
          {filterKey && items.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setActiveFilter(filterKey);
                setSelectedSubTopic('');
                catalogRef.current?.scrollIntoView({ behavior: 'smooth' });
              }}
              className="text-xs font-bold text-indigo-400 hover:text-indigo-300 inline-flex items-center gap-1 min-h-[36px]"
            >
              <span>সব দেখুন</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          )}
        </div>

        {subTopicChips && subTopicChips.length > 0 && (
          <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-thin">
            {subTopicChips.map((topic) => (
              <button
                key={topic}
                type="button"
                onClick={() => {
                  setActiveFilter(filterKey || 'all');
                  setSelectedSubTopic(topic);
                  catalogRef.current?.scrollIntoView({ behavior: 'smooth' });
                }}
                className="px-3 py-1.5 rounded-lg border border-slate-800 bg-slate-900/80 hover:border-indigo-500 text-xs font-semibold text-slate-300 hover:text-white whitespace-nowrap shrink-0 transition"
              >
                {topic}
              </button>
            ))}
          </div>
        )}

        {items.length > 0 && (
          <div className="flex gap-4 overflow-x-auto pb-3 snap-x">{items}</div>
        )}
      </section>
    );
  };

  // ==================== WATCH SUB-VIEW ====================
  const renderWatchView = () => {
    const item = activeEpisode || activeVideo;
    if (!item) return null;

    const isEp = Boolean(activeEpisode);
    const itemType = isEp ? 'episode' : 'video';
    const seriesEpisodes = isEp && activeEpisode
      ? episodes.filter((e) => e.seriesId === activeEpisode.seriesId).sort((a, b) => a.episodeNumber - b.episodeNumber)
      : [];
    const currentEpIdx = isEp && activeEpisode ? seriesEpisodes.findIndex((e) => e.id === activeEpisode.id) : -1;
    const prevEpisode = currentEpIdx > 0 ? seriesEpisodes[currentEpIdx - 1] : null;
    const nextEpisode = currentEpIdx >= 0 && currentEpIdx < seriesEpisodes.length - 1 ? seriesEpisodes[currentEpIdx + 1] : null;

    const playlistVideos = !isEp && activeVideo?.playlistId
      ? videos
          .filter((v) => v.playlistId === activeVideo.playlistId)
          .sort((a, b) => (Number(a.playlistOrder) || 9999) - (Number(b.playlistOrder) || 9999))
      : [];
    const currentPlIdx = !isEp && activeVideo && playlistVideos.length > 0
      ? playlistVideos.findIndex((v) => v.id === activeVideo.id)
      : -1;
    const prevPlaylistVideo = currentPlIdx > 0 ? playlistVideos[currentPlIdx - 1] : null;
    const nextPlaylistVideo = currentPlIdx >= 0 && currentPlIdx < playlistVideos.length - 1
      ? playlistVideos[currentPlIdx + 1]
      : null;

    const relatedVideos = videos
      .filter((v) => v.id !== item.id && (!activeVideo || v.categoryId === activeVideo.categoryId))
      .slice(0, 8);
    const fallbackRelated = relatedVideos.length > 0 ? relatedVideos : videos.filter((v) => v.id !== item.id).slice(0, 8);

    const saved = isBookmarked(itemType, item.id, 'saved');
    const watchLater = isBookmarked(itemType, item.id, 'watch_later');
    const histRecord = watchHistory.find((h) => h.itemType === itemType && h.itemId === item.id);

    const safeThumb = item.thumbnailUrl && isSafeUrl(item.thumbnailUrl) ? item.thumbnailUrl : ARTWORK.scienceLab;
    const safeStorageUrl = item.storageUrl && isSafeUrl(item.storageUrl) ? item.storageUrl : '';

    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                if (isEp && activeSeries) {
                  setSubView('series');
                } else {
                  setSubView('browse');
                }
              }}
              className="px-4 py-2.5 rounded-xl border border-slate-800 bg-slate-900 hover:border-indigo-500 text-xs font-bold text-slate-200 inline-flex items-center gap-2 min-h-[40px]"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>{isEp && activeSeries ? activeSeries.title : 'জ্ঞান ও বিনোদন হোমে ফিরুন'}</span>
            </button>
          </div>
          {isEp && activeSeries && (
            <p className="text-xs font-bold text-amber-300">
              পর্ব {activeEpisode?.episodeNumber} · {activeSeries.title}
            </p>
          )}
        </div>

        {/* Theater Player */}
        <div className="rounded-3xl overflow-hidden border border-slate-800 bg-black shadow-2xl">
          {item.videoSource === 'youtube' && item.youtubeVideoId ? (
            <YouTubeInternalPlayer
              key={item.youtubeVideoId}
              videoId={item.youtubeVideoId}
              title={item.title}
              autoplay
              startSeconds={histRecord && !histRecord.completed ? histRecord.progressSeconds : 0}
              hasPrev={Boolean(isEp ? prevEpisode : prevPlaylistVideo)}
              hasNext={Boolean(isEp ? nextEpisode : nextPlaylistVideo)}
              onPrev={() => {
                if (isEp && prevEpisode) openWatchEpisode(prevEpisode, activeSeries);
                else if (!isEp && prevPlaylistVideo) openWatchVideo(prevPlaylistVideo);
              }}
              onNext={() => {
                if (isEp && nextEpisode) openWatchEpisode(nextEpisode, activeSeries);
                else if (!isEp && nextPlaylistVideo) openWatchVideo(nextPlaylistVideo);
              }}
              onProgressTick={(curSec, durSec) => {
                if (authToken) recordWatchProgress(itemType, item.id, curSec, durSec, false);
              }}
              onEnded={(durSec) => {
                if (authToken) {
                  recordWatchProgress(itemType, item.id, durSec, durSec, true);
                  onNotify('ভিডিওটি সম্পূর্ণ দেখা হয়েছে!');
                }
                if (isEp && nextEpisode) {
                  openWatchEpisode(nextEpisode, activeSeries);
                } else if (!isEp && nextPlaylistVideo) {
                  openWatchVideo(nextPlaylistVideo);
                }
              }}
            />
          ) : safeStorageUrl ? (
            <div className="aspect-video w-full bg-black relative">
              <video
                key={safeStorageUrl}
                controls
                playsInline
                preload="metadata"
                poster={safeThumb}
                src={safeStorageUrl}
                className="w-full h-full bg-black"
                onTimeUpdate={(e) => {
                  if (!authToken) return;
                  const vidEl = e.currentTarget;
                  const sec = Math.floor(vidEl.currentTime);
                  const dur = Math.floor(vidEl.duration || 0);
                  if (sec - lastSavedSecRef.current >= 15) {
                    lastSavedSecRef.current = sec;
                    recordWatchProgress(itemType, item.id, sec, dur, false);
                  }
                }}
                onEnded={(e) => {
                  if (!authToken) return;
                  const dur = Math.floor(e.currentTarget.duration || 0);
                  recordWatchProgress(itemType, item.id, dur, dur, true);
                  onNotify('ভিডিওটি সম্পূর্ণ দেখা হয়েছে!');
                }}
              />
            </div>
          ) : (
            <div className="aspect-video w-full bg-black relative flex flex-col items-center justify-center p-6 text-center space-y-2">
              <Film className="w-10 h-10 text-slate-500" />
              <p className="text-sm text-slate-400">ভিডিও সোর্স লোড করা যায়নি</p>
            </div>
          )}
        </div>

        {/* Video Info & Controls */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-8 space-y-5">
            <div className="space-y-2">
              <p className="text-xs font-bold text-indigo-400">
                {activeVideo?.categoryName || activeSeries?.categoryName || 'জ্ঞান ও বিনোদন'}
                {activeVideo?.subTopic ? ` · ${activeVideo.subTopic}` : ''}
                {' · '}
                {item.duration || '10:00'}
                {' · '}
                {activeVideo?.language || activeSeries?.language || 'বাংলা'}
                {' · '}
                {activeVideo?.releaseDate || item.createdAt.split('T')[0]}
                {' · '}
                {item.views || 0} বার দেখা হয়েছে
              </p>
              <h1 className="text-2xl sm:text-3xl font-extrabold text-white leading-snug">{item.title}</h1>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => toggleBookmark(itemType, item.id, 'saved')}
                className={`px-4 py-2.5 rounded-xl border text-xs font-bold inline-flex items-center gap-2 min-h-[40px] transition ${
                  saved
                    ? 'border-indigo-500 bg-indigo-500/20 text-indigo-300'
                    : 'border-slate-800 bg-slate-900 text-slate-200 hover:border-indigo-500'
                }`}
              >
                <Bookmark className="w-4 h-4" />
                <span>{saved ? 'সংরক্ষিত আছে' : 'Save Video'}</span>
              </button>

              <button
                type="button"
                onClick={() => toggleBookmark(itemType, item.id, 'watch_later')}
                className={`px-4 py-2.5 rounded-xl border text-xs font-bold inline-flex items-center gap-2 min-h-[40px] transition ${
                  watchLater
                    ? 'border-amber-400 bg-amber-500/20 text-amber-300'
                    : 'border-slate-800 bg-slate-900 text-slate-200 hover:border-amber-400'
                }`}
              >
                <Clock className="w-4 h-4" />
                <span>{watchLater ? 'Watch Later-এ আছে' : 'Watch Later'}</span>
              </button>

              {authToken && (
                <button
                  type="button"
                  onClick={() => {
                    recordWatchProgress(itemType, item.id, 100, 100, true);
                    onNotify('দেখা সম্পন্ন হিসেবে চিহ্নিত হয়েছে!');
                  }}
                  className={`px-4 py-2.5 rounded-xl border text-xs font-bold inline-flex items-center gap-2 min-h-[40px] transition ${
                    histRecord?.completed
                      ? 'border-emerald-500 bg-emerald-500/20 text-emerald-300'
                      : 'border-slate-800 bg-slate-900 text-slate-200 hover:border-emerald-500'
                  }`}
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>{histRecord?.completed ? 'দেখা সম্পন্ন হয়েছে' : 'সম্পন্ন চিহ্নিত করুন'}</span>
                </button>
              )}

              {prevEpisode && (
                <button
                  type="button"
                  onClick={() => openWatchEpisode(prevEpisode, activeSeries)}
                  className="px-4 py-2.5 rounded-xl border border-slate-800 bg-slate-900 hover:border-slate-600 text-xs font-bold text-slate-200 inline-flex items-center gap-1.5 min-h-[40px]"
                >
                  <ChevronLeft className="w-4 h-4" />
                  <span>আগের পর্ব</span>
                </button>
              )}

              {nextEpisode && (
                <button
                  type="button"
                  onClick={() => openWatchEpisode(nextEpisode, activeSeries)}
                  className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold inline-flex items-center gap-1.5 min-h-[40px]"
                >
                  <span>পরবর্তী পর্ব</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              )}

              {prevPlaylistVideo && (
                <button
                  type="button"
                  onClick={() => openWatchVideo(prevPlaylistVideo)}
                  className="px-4 py-2.5 rounded-xl border border-slate-800 bg-slate-900 hover:border-slate-600 text-xs font-bold text-slate-200 inline-flex items-center gap-1.5 min-h-[40px]"
                >
                  <ChevronLeft className="w-4 h-4" />
                  <span>আগের ভিডিও</span>
                </button>
              )}

              {nextPlaylistVideo && (
                <button
                  type="button"
                  onClick={() => openWatchVideo(nextPlaylistVideo)}
                  className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold inline-flex items-center gap-1.5 min-h-[40px]"
                >
                  <span>পরবর্তী ভিডিও</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              )}
            </div>

            <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 space-y-2">
              <h3 className="text-sm font-bold text-slate-300">বিস্তারিত বিবরণ</h3>
              <p className="text-sm text-slate-300 leading-relaxed whitespace-pre-line">
                {item.description || 'এই শিক্ষামূলক কনটেন্টটির কোনো অতিরিক্ত বিবরণ এখনো যুক্ত করা হয়নি।'}
              </p>
            </div>
          </div>

          {/* Series Episodes Playlist OR Uploaded Playlist Videos OR Quick Sidebar */}
          <div className="lg:col-span-4 space-y-4">
            {isEp && seriesEpisodes.length > 0 ? (
              <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-4 space-y-3">
                <h3 className="font-bold text-sm text-white flex items-center gap-2">
                  <ListVideo className="w-4 h-4 text-amber-400" />
                  <span>সিরিজের সকল পর্ব ({seriesEpisodes.length})</span>
                </h3>
                <div className="space-y-2 max-h-[420px] overflow-y-auto pr-1">
                  {seriesEpisodes.map((ep) => {
                    const isCur = ep.id === activeEpisode?.id;
                    const watched = watchHistory.some((h) => h.itemType === 'episode' && h.itemId === ep.id && h.completed);
                    return (
                      <button
                        key={ep.id}
                        type="button"
                        onClick={() => openWatchEpisode(ep, activeSeries)}
                        className={`w-full p-2.5 rounded-xl border text-left flex items-center gap-3 transition ${
                          isCur
                            ? 'border-indigo-500 bg-indigo-500/15'
                            : 'border-slate-800 bg-slate-950/60 hover:border-slate-700'
                        }`}
                      >
                        <div className="w-20 aspect-video rounded-lg overflow-hidden bg-slate-900 shrink-0">
                          <SafeMediaThumb src={ep.thumbnailUrl} alt={ep.title} fallbackImg={ARTWORK.spaceCosmos} />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-[11px] font-bold text-amber-300 flex items-center justify-between">
                            <span>পর্ব {ep.episodeNumber}</span>
                            {watched && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />}
                          </p>
                          <p className="text-xs font-bold text-white truncate">{ep.title}</p>
                          <p className="text-[11px] text-slate-400">{ep.duration}</p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : !isEp && playlistVideos.length > 0 ? (
              <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-bold text-sm text-white flex items-center gap-2 min-w-0">
                    <ListVideo className="w-4 h-4 text-indigo-400 shrink-0" />
                    <span className="truncate">{activeVideo?.playlistTitle || 'প্লেলিস্টের ভিডিওসমূহ'}</span>
                  </h3>
                  <span className="text-[11px] font-bold text-slate-400 tabular-nums shrink-0">
                    {currentPlIdx + 1}/{playlistVideos.length}
                  </span>
                </div>
                <div className="space-y-2 max-h-[420px] overflow-y-auto pr-1">
                  {playlistVideos.map((pv, idx) => {
                    const isCur = pv.id === activeVideo?.id;
                    const watched = watchHistory.some((h) => h.itemType === 'video' && h.itemId === pv.id && h.completed);
                    return (
                      <button
                        key={pv.id}
                        type="button"
                        onClick={() => openWatchVideo(pv)}
                        className={`w-full p-2.5 rounded-xl border text-left flex items-center gap-3 transition ${
                          isCur
                            ? 'border-indigo-500 bg-indigo-500/15'
                            : 'border-slate-800 bg-slate-950/60 hover:border-slate-700'
                        }`}
                      >
                        <div className="relative w-20 aspect-video rounded-lg overflow-hidden bg-slate-900 shrink-0">
                          <SafeMediaThumb src={pv.thumbnailUrl} alt={pv.title} fallbackImg={getCategoryArtwork(pv.categoryId)} />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-[11px] font-bold text-indigo-300 flex items-center justify-between">
                            <span>#{pv.playlistOrder || idx + 1} {isCur ? '· এখন চলছে' : ''}</span>
                            {watched && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />}
                          </p>
                          <p className="text-xs font-bold text-white line-clamp-2 leading-snug">{pv.title}</p>
                          <p className="text-[11px] text-slate-400">{pv.duration || '10:00'}</p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-5 space-y-3">
                <h3 className="font-bold text-sm text-white flex items-center gap-2">
                  <Compass className="w-4 h-4 text-indigo-400" />
                  <span>অন্যান্য ক্যাটাগরি দেখুন</span>
                </h3>
                <div className="flex flex-wrap gap-2">
                  {categories.slice(0, 8).map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => {
                        setActiveFilter(c.sectionKey === 'general' ? c.slug : c.sectionKey);
                        setSubView('browse');
                      }}
                      className="px-3 py-1.5 rounded-lg border border-slate-800 bg-slate-950 hover:border-indigo-500 text-xs text-slate-300 font-semibold"
                    >
                      {c.nameBn}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Related Videos / More Like This */}
        {fallbackRelated.length > 0 && (
          <section className="space-y-4 pt-4 border-t border-slate-800/80">
            <h3 className="text-xl font-extrabold text-white">আরও দেখুন (More Like This)</h3>
            <div className="flex gap-4 overflow-x-auto pb-3">{fallbackRelated.map(renderVideoCard)}</div>
          </section>
        )}
      </div>
    );
  };

  // ==================== SERIES DETAIL SUB-VIEW ====================
  const renderSeriesView = () => {
    if (!activeSeries) return null;
    const seriesEps = episodes
      .filter((e) => e.seriesId === activeSeries.id)
      .sort((a, b) => a.episodeNumber - b.episodeNumber);
    const saved = isBookmarked('series', activeSeries.id, 'saved');

    return (
      <div className="space-y-10 pb-12">
        <div className="relative min-h-[380px] sm:min-h-[440px] flex items-end overflow-hidden border-b border-slate-800">
          <SafeMediaThumb
            src={activeSeries.coverImage}
            alt={activeSeries.title}
            fallbackImg={ARTWORK.spaceCosmos}
            className="absolute inset-0 w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#060913] via-[#060913]/70 to-transparent" />
          <div className="relative z-10 max-w-7xl mx-auto w-full px-4 sm:px-6 py-8 sm:py-12 space-y-4">
            <button
              type="button"
              onClick={() => setSubView('browse')}
              className="px-4 py-2 rounded-xl bg-slate-950/80 border border-slate-700 text-xs font-bold text-slate-200 inline-flex items-center gap-2 min-h-[40px]"
            >
              <ArrowLeft className="w-4 h-4" /> জ্ঞান ও বিনোদন হোমে ফিরুন
            </button>
            <p className="text-xs font-bold text-amber-300">
              ওয়েব সিরিজ · {activeSeries.categoryName || 'নলেজ ওয়েব সিরিজ'} · {seriesEps.length} টি পর্ব · {activeSeries.language}
            </p>
            <h1 className="text-3xl sm:text-5xl font-extrabold text-white tracking-tight max-w-3xl">
              {activeSeries.title}
            </h1>
            <p className="text-sm sm:text-base text-slate-300 max-w-2xl leading-relaxed">
              {activeSeries.description}
            </p>
            <div className="flex flex-wrap gap-3 pt-2">
              {seriesEps.length > 0 && (
                <button
                  type="button"
                  onClick={() => openWatchEpisode(seriesEps[0], activeSeries)}
                  className="px-6 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold inline-flex items-center gap-2 min-h-[44px]"
                >
                  <Play className="w-4 h-4 fill-current" />
                  <span>প্রথম পর্ব দেখুন</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => toggleBookmark('series', activeSeries.id, 'saved')}
                className={`px-5 py-3 rounded-xl border text-sm font-bold inline-flex items-center gap-2 min-h-[44px] ${
                  saved
                    ? 'border-indigo-400 bg-indigo-500/20 text-indigo-200'
                    : 'border-slate-700 bg-slate-900/80 text-white hover:border-indigo-400'
                }`}
              >
                <Bookmark className="w-4 h-4" />
                <span>{saved ? 'সংরক্ষিত সিরিজ' : 'সিরিজ সংরক্ষণ করুন'}</span>
              </button>
            </div>
          </div>
        </div>

        <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-5">
          <h2 className="text-2xl font-extrabold text-white">পর্বসমূহ (Episodes)</h2>
          {seriesEps.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-800 bg-slate-900/50 p-10 text-center space-y-2">
              <Layers className="w-9 h-9 text-slate-500 mx-auto" />
              <p className="font-bold text-slate-200">এই সিরিজে এখনো কোনো পর্ব যুক্ত করা হয়নি</p>
              {isAdmin && (
                <button
                  type="button"
                  onClick={onOpenAdminEntertainment}
                  className="mt-2 px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-bold"
                >
                  অ্যাডমিন প্যানেল থেকে পর্ব যুক্ত করুন
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {seriesEps.map((ep) => {
                const watched = watchHistory.some((h) => h.itemType === 'episode' && h.itemId === ep.id && h.completed);
                return (
                  <div
                    key={ep.id}
                    className="rounded-2xl border border-slate-800 bg-slate-900/80 hover:border-indigo-500/60 overflow-hidden flex flex-col sm:flex-row transition"
                  >
                    <div className="sm:w-48 aspect-video sm:aspect-auto bg-slate-950 relative shrink-0 overflow-hidden">
                      <SafeMediaThumb src={ep.thumbnailUrl} alt={ep.title} fallbackImg={activeSeries.coverImage} />
                    </div>
                    <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-[11px] font-bold">
                          <span className="text-amber-300">পর্ব {ep.episodeNumber} · {ep.duration}</span>
                          {watched && (
                            <span className="text-emerald-400 inline-flex items-center gap-1">
                              <CheckCircle2 className="w-3.5 h-3.5" /> দেখা হয়েছে
                            </span>
                          )}
                        </div>
                        <h4 className="font-extrabold text-base text-white">{ep.title}</h4>
                        <p className="text-xs text-slate-400 line-clamp-2">{ep.description}</p>
                      </div>
                      <div className="flex items-center justify-between pt-1">
                        <button
                          type="button"
                          onClick={() => openWatchEpisode(ep, activeSeries)}
                          className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold inline-flex items-center gap-1.5 min-h-[38px]"
                        >
                          <Play className="w-3.5 h-3.5 fill-current" /> Watch Episode
                        </button>
                        <span className="text-[11px] text-slate-400 tabular-nums">{ep.views || 0} ভিউ</span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    );
  };

  // ==================== MY LIBRARY DRAWER (SAVED & WATCH LATER & HISTORY) ====================
  const savedBookmarks = bookmarks.filter((b) => b.listType === 'saved');
  const watchLaterBookmarks = bookmarks.filter((b) => b.listType === 'watch_later');

  const resolveBookmarkItem = (bm: EntertainmentBookmark) => {
    if (bm.itemType === 'video') {
      const v = videos.find((x) => x.id === bm.itemId);
      return v ? { title: v.title, thumb: v.thumbnailUrl, onOpen: () => { setShowLibraryDrawer(false); openWatchVideo(v); } } : null;
    }
    if (bm.itemType === 'series') {
      const s = seriesList.find((x) => x.id === bm.itemId);
      return s ? { title: s.title, thumb: s.coverImage, onOpen: () => { setShowLibraryDrawer(false); openSeriesDetail(s); } } : null;
    }
    const ep = episodes.find((x) => x.id === bm.itemId);
    return ep
      ? {
          title: `পর্ব ${ep.episodeNumber}: ${ep.title}`,
          thumb: ep.thumbnailUrl,
          onOpen: () => {
            setShowLibraryDrawer(false);
            openWatchEpisode(ep, seriesList.find((s) => s.id === ep.seriesId) || null);
          },
        }
      : null;
  };

  return (
    <div className="min-h-screen bg-[#060913] text-slate-100">
      {/* Top Streaming Navigation Header */}
      <header className="sticky top-0 z-40 bg-[#060913]/90 backdrop-blur-md border-b border-slate-800/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={onBackHome}
              className="px-3 py-2 rounded-xl border border-slate-800 hover:border-indigo-500 text-xs font-bold text-slate-200 inline-flex items-center gap-1.5 min-h-[40px]"
            >
              <ArrowLeft className="w-4 h-4" />
              <span className="hidden sm:inline">মূল ওয়েবসাইট</span>
            </button>
            <button
              type="button"
              onClick={() => setSubView('browse')}
              className="flex items-center gap-2 text-left"
            >
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-600 to-sky-500 flex items-center justify-center text-white shrink-0">
                <KnowledgeHubIcon className="w-5 h-5" />
              </div>
              <div>
                <p className="font-extrabold text-sm sm:text-base text-white leading-tight">জ্ঞান ও বিনোদন</p>
                <p className="text-[10px] text-indigo-300 hidden sm:block">Knowledge & Entertainment</p>
              </div>
            </button>
          </div>

          {/* Search Input */}
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                if (subView !== 'browse') setSubView('browse');
              }}
              placeholder="ভিডিও, ওয়েব সিরিজ, ক্যাটাগরি বা স্কিল খুঁজুন..."
              className="w-full pl-10 pr-8 py-2 rounded-xl border border-slate-800 bg-slate-900/90 text-xs sm:text-sm text-white placeholder:text-slate-500 outline-none focus:border-indigo-500"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-2.5 text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={refreshOverview}
              title="রিফ্রেশ করুন"
              className="min-h-[40px] min-w-[40px] rounded-xl border border-slate-800 bg-slate-900 flex items-center justify-center text-slate-300 hover:border-indigo-500"
            >
              <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={() => {
                if (!currentUser) {
                  onNotify('সংরক্ষিত তালিকা দেখতে অনুগ্রহ করে লগইন করুন।');
                  onRequireLogin();
                  return;
                }
                setShowLibraryDrawer(true);
              }}
              className="px-3.5 py-2 rounded-xl border border-slate-800 bg-slate-900 hover:border-indigo-500 text-xs font-bold text-slate-200 inline-flex items-center gap-1.5 min-h-[40px] whitespace-nowrap"
            >
              <Bookmark className="w-4 h-4 text-indigo-400" />
              <span className="hidden sm:inline">আমার তালিকা ({bookmarks.length})</span>
            </button>
            {isAdmin && (
              <button
                type="button"
                onClick={onOpenAdminEntertainment}
                className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold inline-flex items-center gap-1.5 min-h-[40px] whitespace-nowrap"
              >
                <ShieldCheck className="w-4 h-4" />
                <span className="hidden md:inline">ভিডিও যুক্ত করুন</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      {subView === 'watch' && renderWatchView()}
      {subView === 'series' && renderSeriesView()}

      {subView === 'browse' && (
        <div className="space-y-12 pb-20">
          {/* FULL-WIDTH ATMOSPHERIC HERO SECTION */}
          <section className="relative min-h-[520px] sm:min-h-[580px] flex items-end overflow-hidden border-b border-slate-800/80">
            <SafeMediaThumb
              src={heroBackdrop}
              alt={heroTitle}
              fallbackImg={ARTWORK.heroFantasy}
              className="absolute inset-0 w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#060913] via-[#060913]/55 to-transparent" />
            <div className="absolute inset-0 bg-gradient-to-r from-[#060913]/95 via-[#060913]/60 to-transparent" />

            <div className="relative z-10 max-w-7xl mx-auto w-full px-4 sm:px-6 py-12 sm:py-16 space-y-6">
              <div className="space-y-3 max-w-2xl">
                <p className="text-xs sm:text-sm font-bold text-indigo-300 tracking-wide">
                  {heroVideo
                    ? `বিশেষ ফিচার্ড · ${heroVideo.categoryName || 'শিক্ষামূলক ভিডিও'} · ${heroVideo.duration}`
                    : heroSeries
                    ? `বিশেষ ওয়েব সিরিজ · ${heroSeries.categoryName || 'নলেজ ওয়েব সিরিজ'}`
                    : 'Excellence Teaching Home · জ্ঞান, বিজ্ঞান, স্কিল ও অ্যানিমেশন প্ল্যাটফর্ম'}
                </p>
                <h1 className="text-3xl sm:text-5xl lg:text-6xl font-extrabold text-white tracking-tight leading-[1.12]">
                  {heroTitle}
                </h1>
                <p className="text-sm sm:text-lg text-slate-200 leading-relaxed max-w-xl">
                  {heroSubtitle}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={handleHeroPrimaryAction}
                  className="px-7 py-3.5 rounded-xl bg-gradient-to-r from-indigo-600 to-sky-600 hover:from-indigo-500 hover:to-sky-500 text-white text-sm font-extrabold inline-flex items-center gap-2.5 shadow-xl min-h-[46px] whitespace-nowrap transition"
                >
                  <Play className="w-4 h-4 fill-current" />
                  <span>এখনই দেখুন</span>
                </button>
                <button
                  type="button"
                  onClick={() => catalogRef.current?.scrollIntoView({ behavior: 'smooth' })}
                  className="px-6 py-3.5 rounded-xl border border-slate-600/80 bg-slate-900/75 hover:border-indigo-400 text-white text-sm font-bold inline-flex items-center gap-2 min-h-[46px] whitespace-nowrap backdrop-blur-sm transition"
                >
                  <Compass className="w-4 h-4 text-indigo-300" />
                  <span>এক্সপ্লোর করুন</span>
                </button>
              </div>
            </div>
          </section>

          {/* STICKY FILTER BAR & CATALOG ANCHOR */}
          <div ref={catalogRef} className="max-w-7xl mx-auto px-4 sm:px-6 space-y-10">
            <div className="flex items-center gap-2 overflow-x-auto pb-2">
              {ENTERTAINMENT_FILTER_TABS.map((tab) => {
                const active = activeFilter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setActiveFilter(tab.id);
                      setSelectedSubTopic('');
                    }}
                    className={`px-4 py-2 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 min-h-[40px] transition ${
                      active
                        ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-600/20'
                        : 'border border-slate-800 bg-slate-900/80 text-slate-300 hover:border-indigo-500'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            {selectedSubTopic && (
              <div className="flex items-center justify-between p-3.5 rounded-2xl border border-indigo-500/40 bg-indigo-500/10 text-xs">
                <span className="font-bold text-indigo-200">ফিল্টার করা বিষয়: {selectedSubTopic}</span>
                <button
                  type="button"
                  onClick={() => setSelectedSubTopic('')}
                  className="text-indigo-300 hover:underline font-bold"
                >
                  ফিল্টার মুছুন
                </button>
              </div>
            )}

            {/* Search or Filtered Catalog Grid */}
            {isFilteredMode ? (
              <section className="space-y-6">
                <div className="flex items-center justify-between">
                  <h2 className="text-2xl font-extrabold text-white">
                    ফিল্টার করা ফলাফল ({filteredVideos.length + filteredSeries.length})
                  </h2>
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setActiveFilter('all');
                      setSelectedSubTopic('');
                    }}
                    className="text-xs font-bold text-indigo-400 hover:underline"
                  >
                    সব রিসেট করুন
                  </button>
                </div>

                {filteredSeries.length > 0 && (
                  <div className="space-y-3">
                    <h3 className="text-base font-bold text-amber-300">ওয়েব সিরিজ</h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                      {filteredSeries.map(renderSeriesCard)}
                    </div>
                  </div>
                )}

                {filteredVideos.length > 0 ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    {filteredVideos.map((v) => (
                      <div key={v.id} className="w-full [&>div]:w-full">
                        {renderVideoCard(v)}
                      </div>
                    ))}
                  </div>
                ) : filteredSeries.length === 0 ? (
                  <div className="rounded-3xl border border-dashed border-slate-800 bg-slate-900/40 p-12 text-center space-y-3">
                    <Film className="w-10 h-10 text-slate-500 mx-auto" />
                    <p className="font-bold text-white">এই ক্যাটাগরিতে এখনো কোনো প্রকাশিত ভিডিও পাওয়া যায়নি</p>
                    <p className="text-xs text-slate-400 max-w-md mx-auto">
                      অন্য ক্যাটাগরি নির্বাচন করুন অথবা অ্যাডমিন প্যানেল থেকে নতুন শিক্ষামূলক ভিডিও যুক্ত করুন।
                    </p>
                  </div>
                ) : null}
              </section>
            ) : (
              <>
                {/* Continue Watching (logged-in users with history) */}
                {watchHistory.length > 0 && (
                  <section className="space-y-4">
                    <h3 className="text-xl sm:text-2xl font-extrabold text-white">চালিয়ে যান (Continue Watching)</h3>
                    <div className="flex gap-4 overflow-x-auto pb-3">
                      {watchHistory.slice(0, 10).map((h) => {
                        const pct = h.durationSeconds > 0 ? Math.min(100, Math.round((h.progressSeconds / h.durationSeconds) * 100)) : 0;
                        return (
                          <button
                            key={h.id}
                            type="button"
                            onClick={() => {
                              if (h.itemType === 'episode') {
                                const ep = episodes.find((e) => e.id === h.itemId);
                                if (ep) openWatchEpisode(ep, seriesList.find((s) => s.id === ep.seriesId) || null);
                              } else {
                                const vid = videos.find((v) => v.id === h.itemId);
                                if (vid) openWatchVideo(vid);
                              }
                            }}
                            className="w-[240px] shrink-0 rounded-2xl border border-slate-800 bg-slate-900/80 hover:border-indigo-500 overflow-hidden text-left transition"
                          >
                            <div className="aspect-video w-full bg-slate-950 relative">
                              <SafeMediaThumb src={h.thumbnailUrl} alt={h.title} fallbackImg={ARTWORK.scienceLab} />
                              <div className="absolute bottom-0 left-0 right-0 h-1 bg-slate-800">
                                <div className="h-full bg-indigo-500" style={{ width: `${h.completed ? 100 : pct}%` }} />
                              </div>
                            </div>
                            <div className="p-3 space-y-1">
                              <p className="text-[11px] font-bold text-indigo-300">
                                {h.completed ? 'দেখা সম্পন্ন' : h.categoryName || 'দেখা হচ্ছে'}
                              </p>
                              <p className="text-xs font-extrabold text-white line-clamp-1">{h.title}</p>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </section>
                )}

                {/* Empty Library Callout if zero videos & zero series published */}
                {videos.length === 0 && seriesList.length === 0 && (
                  <div className="rounded-3xl border border-indigo-500/30 bg-gradient-to-br from-slate-900 via-indigo-950/30 to-slate-900 p-8 sm:p-10 flex flex-col md:flex-row items-center justify-between gap-6">
                    <div className="space-y-2 max-w-2xl">
                      <p className="text-xs font-bold text-indigo-300">অ্যাডমিন কন্টেন্ট স্টুডিও প্রস্তুত</p>
                      <h2 className="text-2xl font-extrabold text-white">শিক্ষামূলক ভিডিও ও ওয়েব সিরিজ যুক্ত করা হচ্ছে</h2>
                      <p className="text-sm text-slate-300">
                        খুব শীঘ্রই এখানে শিক্ষামূলক অ্যানিমেশন, স্কিলস লার্নিং, নলেজ ওয়েব সিরিজ এবং ডকুমেন্টারি প্রকাশিত হবে। অ্যাডমিন সরাসরি YouTube লিংক বা ভিডিও ফাইল আপলোড করে কনটেন্ট যুক্ত করতে পারবেন।
                      </p>
                    </div>
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={onOpenAdminEntertainment}
                        className="px-6 py-3.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold whitespace-nowrap shrink-0 min-h-[44px]"
                      >
                        অ্যাডমিন প্যানেল থেকে ভিডিও যোগ করুন
                      </button>
                    )}
                  </div>
                )}

                {/* Playlist Collections Showcase */}
                {playlistCollections.length > 0 && (
                  <section className="space-y-4">
                    <div>
                      <h3 className="text-xl sm:text-2xl font-extrabold text-white flex items-center gap-2">
                        <ListVideo className="w-6 h-6 text-indigo-400" /> প্লেলিস্ট কালেকশন ({playlistCollections.length})
                      </h3>
                      <p className="text-xs text-slate-400 mt-0.5">
                        এক ক্লিকে সম্পূর্ণ প্লেলিস্ট ওয়েবসাইটের নিজস্ব প্লেয়ারে দেখুন
                      </p>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                      {playlistCollections.map((pl) => (
                        <div
                          key={pl.id}
                          className="rounded-2xl border border-slate-800 bg-slate-900/90 hover:border-indigo-500/60 overflow-hidden flex items-center gap-3.5 p-3.5 transition"
                        >
                          <div className="w-28 aspect-video rounded-xl bg-slate-950 overflow-hidden shrink-0">
                            <SafeMediaThumb src={pl.thumbnail} alt={pl.title} fallbackImg={ARTWORK.scienceLab} />
                          </div>
                          <div className="min-w-0 flex-1 space-y-1.5">
                            <p className="text-sm font-extrabold text-white line-clamp-2">{pl.title}</p>
                            <p className="text-[11px] text-indigo-300 font-bold">{pl.videos.length} টি ভিডিও</p>
                            {pl.videos[0] && (
                              <button
                                type="button"
                                onClick={() => openWatchVideo(pl.videos[0])}
                                className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold inline-flex items-center gap-1"
                              >
                                <Play className="w-3 h-3 fill-current" /> প্লেলিস্ট দেখুন
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </section>
                )}

                {/* Trending Now */}
                {renderHorizontalRail(
                  'Trending Now',
                  'শিক্ষার্থীদের মাঝে সবচেয়ে জনপ্রিয় ভিডিও ও কনটেন্ট',
                  trendingVideos.map(renderVideoCard)
                )}

                {/* Educational Animation */}
                {renderHorizontalRail(
                  'শিক্ষামূলক অ্যানিমেশন',
                  animationCategory?.description || 'ভিজ্যুয়াল অ্যানিমেশনের মাধ্যমে বিজ্ঞান, গণিত, মহাকাশ ও ইতিহাস শিক্ষা',
                  animationVideos.map(renderVideoCard),
                  animationCategory?.subTopics || [],
                  'animation'
                )}

                {/* Knowledge Web Series */}
                {renderHorizontalRail(
                  'Knowledge Web Series',
                  'পর্বভিত্তিক অনুসন্ধান, বিজ্ঞান, মহাকাশ ও দক্ষতা অর্জনের ওয়েব সিরিজ',
                  seriesList.map(renderSeriesCard),
                  categories.find((c) => c.sectionKey === 'series')?.subTopics || [],
                  'series'
                )}

                {/* Skills Learning */}
                {renderHorizontalRail(
                  'Skills Learning',
                  skillsCategory?.description || 'ভবিষ্যৎ ক্যারিয়ার ও বাস্তব জীবনের প্রয়োজনীয় দক্ষতা অর্জনের ভিডিও',
                  skillsVideos.map(renderVideoCard),
                  skillsCategory?.subTopics || [],
                  'skills'
                )}

                {/* Documentary & Discovery */}
                {renderHorizontalRail(
                  'Documentary & Discovery',
                  documentaryCategory?.description || 'বিজ্ঞান, প্রকৃতি, ইতিহাস ও উদ্ভাবনের প্রামাণ্যচিত্র',
                  documentaryVideos.map(renderVideoCard),
                  documentaryCategory?.subTopics || [],
                  'documentary'
                )}

                {/* Recommended For Students */}
                {renderHorizontalRail(
                  'Recommended For Students',
                  'শিক্ষার্থীদের শেখার জন্য বিশেষভাবে বাছাইকৃত ভিডিও',
                  recommendedVideos.map(renderVideoCard)
                )}

                {/* Recently Added */}
                {renderHorizontalRail(
                  'Recently Added',
                  'সর্বশেষ যুক্ত হওয়া শিক্ষামূলক ও জ্ঞানবর্ধক কনটেন্ট',
                  recentlyAddedVideos.map(renderVideoCard)
                )}

                {/* Inspirational Stories */}
                {renderHorizontalRail(
                  'Inspirational Stories',
                  inspirationCategory?.description || 'সফল মানুষ, উদ্যোক্তা ও বিজ্ঞানীদের অনুপ্রেরণামূলক গল্প',
                  inspirationVideos.map(renderVideoCard),
                  inspirationCategory?.subTopics || [],
                  'inspiration'
                )}

                {/* Complete Unclipped Library of All Published Videos */}
                {orderedAllVideos.length > 0 && (
                  <section className="space-y-4 pt-2">
                    <div>
                      <h3 className="text-xl sm:text-2xl font-extrabold text-white">
                        সকল প্রকাশিত ভিডিও ({orderedAllVideos.length})
                      </h3>
                      <p className="text-xs text-slate-400 mt-0.5">
                        সংরক্ষিত ও প্রকাশিত সকল ভিডিও এখানে একসাথে দেখুন
                      </p>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                      {orderedAllVideos.map((v) => (
                        <div key={`all-vid-${v.id}`} className="w-full [&>div]:w-full">
                          {renderVideoCard(v)}
                        </div>
                      ))}
                    </div>
                  </section>
                )}

                {/* Popular Categories Visual Showcase */}
                <section className="space-y-5 pt-4">
                  <div>
                    <h3 className="text-2xl font-extrabold text-white">Popular Categories</h3>
                    <p className="text-xs text-slate-400 mt-0.5">আপনার পছন্দের বিষয় নির্বাচন করে এক্সপ্লোর করুন</p>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
                    {categories.slice(0, 10).map((cat) => (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => {
                          setActiveFilter(cat.sectionKey === 'general' ? cat.slug : cat.sectionKey);
                          setSelectedSubTopic('');
                          catalogRef.current?.scrollIntoView({ behavior: 'smooth' });
                        }}
                        className="group relative h-44 rounded-2xl overflow-hidden border border-slate-800 hover:border-indigo-400 text-left transition"
                      >
                        <SafeMediaThumb
                          src={getCategoryArtwork(cat.id)}
                          alt={cat.nameBn}
                          className="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition duration-300 motion-reduce:transition-none"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-[#060913] via-[#060913]/65 to-transparent" />
                        <div className="relative z-10 h-full p-4 flex flex-col justify-end space-y-1">
                          <p className="text-[11px] font-bold text-indigo-300">{cat.nameEn}</p>
                          <h4 className="font-extrabold text-base text-white">{cat.nameBn}</h4>
                          <p className="text-[11px] text-slate-300 line-clamp-1">
                            {cat.subTopics.length} টি উপ-বিষয়
                          </p>
                        </div>
                      </button>
                    ))}
                  </div>
                </section>
              </>
            )}
          </div>
        </div>
      )}

      {/* My Saved & Watch Later Drawer */}
      {showLibraryDrawer && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex justify-end">
          <div className="w-full max-w-md bg-[#0b1120] border-l border-slate-800 h-full p-6 overflow-y-auto space-y-6">
            <div className="flex items-center justify-between border-b border-slate-800 pb-4">
              <h3 className="font-extrabold text-lg text-white flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-indigo-400" /> আমার সংরক্ষিত ও Watch Later
              </h3>
              <button type="button" onClick={() => setShowLibraryDrawer(false)} className="p-2 rounded-lg text-slate-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3">
              <h4 className="text-xs font-bold text-amber-300">Watch Later ({watchLaterBookmarks.length})</h4>
              {watchLaterBookmarks.length === 0 ? (
                <p className="text-xs text-slate-400">Watch Later তালিকায় এখনো কিছু যুক্ত করা হয়নি।</p>
              ) : (
                watchLaterBookmarks.map((bm) => {
                  const resolved = resolveBookmarkItem(bm);
                  if (!resolved) return null;
                  return (
                    <button
                      key={bm.id}
                      type="button"
                      onClick={resolved.onOpen}
                      className="w-full p-2.5 rounded-xl border border-slate-800 bg-slate-900/70 hover:border-amber-400 flex items-center gap-3 text-left"
                    >
                      <div className="w-20 aspect-video rounded-lg overflow-hidden shrink-0">
                        <SafeMediaThumb src={resolved.thumb} alt={resolved.title} />
                      </div>
                      <p className="text-xs font-bold text-white line-clamp-2">{resolved.title}</p>
                    </button>
                  );
                })
              )}
            </div>

            <div className="space-y-3 pt-2 border-t border-slate-800">
              <h4 className="text-xs font-bold text-indigo-300">Saved Videos & Series ({savedBookmarks.length})</h4>
              {savedBookmarks.length === 0 ? (
                <p className="text-xs text-slate-400">কোনো সংরক্ষিত ভিডিও বা সিরিজ নেই।</p>
              ) : (
                savedBookmarks.map((bm) => {
                  const resolved = resolveBookmarkItem(bm);
                  if (!resolved) return null;
                  return (
                    <button
                      key={bm.id}
                      type="button"
                      onClick={resolved.onOpen}
                      className="w-full p-2.5 rounded-xl border border-slate-800 bg-slate-900/70 hover:border-indigo-400 flex items-center gap-3 text-left"
                    >
                      <div className="w-20 aspect-video rounded-lg overflow-hidden shrink-0">
                        <SafeMediaThumb src={resolved.thumb} alt={resolved.title} />
                      </div>
                      <p className="text-xs font-bold text-white line-clamp-2">{resolved.title}</p>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
