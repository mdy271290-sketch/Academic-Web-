import React, { useState, useEffect } from 'react';
import {
  Film, Plus, Upload, Wand2, Trash2, Edit3, Check, X,
  Layers, Eye, Sparkles, ArrowUp, ArrowDown, Star, TrendingUp, ListVideo, PlayCircle
} from 'lucide-react';
import {
  AcademySettings,
  EntertainmentCategory,
  EntertainmentVideo,
  EntertainmentSeries,
  EntertainmentEpisode,
  EntertainmentFeaturedContent,
  YoutubePlaylistRecord,
} from '../types';
import { DEFAULT_ENTERTAINMENT_CATEGORIES, DEFAULT_ENTERTAINMENT_FEATURED } from '../data/entertainmentCategories';
import { isSafeUrl, readFileAsDataUrl } from '../utils/coverGenerator';
import { isFirebaseBootstrappedAdmin, uploadFileToCloudStorage } from '../firebase';
import {
  deleteCloudItem,
  syncEntertainmentVideoToCloud,
  syncEntertainmentSeriesToCloud,
  syncEntertainmentEpisodeToCloud,
  syncAcademySettingsToCloud,
} from '../utils/cloudSync';
import { purgeDeletedItemFromVaults } from '../utils/localVault';
import { ConfirmDeleteModal } from './ConfirmDeleteModal';
import { PlaylistUploadPanel } from './PlaylistUploadPanel';
import { YouTubeInternalPlayer } from './YouTubeInternalPlayer';

interface AdminEntertainmentManagerProps {
  authToken: string;
  categories: EntertainmentCategory[];
  videos: EntertainmentVideo[];
  seriesList: EntertainmentSeries[];
  episodes: EntertainmentEpisode[];
  featuredContent: EntertainmentFeaturedContent;
  savedPlaylists?: YoutubePlaylistRecord[];
  academySettings?: AcademySettings;
  onRefresh: () => void | Promise<void>;
  onNotify: (msg: string) => void;
}

export const AdminEntertainmentManager: React.FC<AdminEntertainmentManagerProps> = ({
  authToken,
  categories: propCategories,
  videos,
  seriesList,
  episodes,
  featuredContent: propFeatured,
  savedPlaylists = [],
  academySettings,
  onRefresh,
  onNotify,
}) => {
  const categories = propCategories.length > 0 ? propCategories : DEFAULT_ENTERTAINMENT_CATEGORIES;
  const [subTab, setSubTab] = useState<'videos' | 'series' | 'config'>('videos');

  // Video creation / editing form
  const [editingVideoId, setEditingVideoId] = useState<string | null>(null);
  const [videoForm, setVideoForm] = useState<{
    videoSource: 'youtube' | 'upload';
    youtubeUrl: string;
    storageUrl: string;
    title: string;
    description: string;
    thumbnailUrl: string;
    categoryId: string;
    subTopic: string;
    duration: string;
    language: string;
    releaseDate: string;
    publishStatus: 'Published' | 'Draft';
    featuredStatus: boolean;
    trendingStatus: boolean;
    recommendedStatus: boolean;
  }>({
    videoSource: 'youtube',
    youtubeUrl: '',
    storageUrl: '',
    title: '',
    description: '',
    thumbnailUrl: '',
    categoryId: categories[0]?.id || 'ent-animation',
    subTopic: '',
    duration: '10:00',
    language: 'বাংলা',
    releaseDate: new Date().toISOString().split('T')[0],
    publishStatus: 'Published',
    featuredStatus: false,
    trendingStatus: false,
    recommendedStatus: true,
  });
  const [parsingYoutube, setParsingYoutube] = useState(false);
  const [uploadingVideo, setUploadingVideo] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number>(0);
  const [savingVideo, setSavingVideo] = useState(false);
  const [savingSeries, setSavingSeries] = useState(false);
  const [savingEpisode, setSavingEpisode] = useState(false);
  const [savingHero, setSavingHero] = useState(false);
  const [videoUploadMethod, setVideoUploadMethod] = useState<'single' | 'playlist'>('single');
  const [playlistFilter, setPlaylistFilter] = useState<string>('all');
  const [previewVideo, setPreviewVideo] = useState<EntertainmentVideo | null>(null);
  const [pendingDelete, setPendingDelete] = useState<{
    kind: 'video' | 'series' | 'episode';
    id: string;
    title: string;
    itemTypeLabel: string;
    extraWarning?: string;
  } | null>(null);
  const [deletingTarget, setDeletingTarget] = useState(false);

  // Series & Episodes
  const [seriesForm, setSeriesForm] = useState({
    title: '',
    description: '',
    coverImage: '',
    categoryId: 'ent-series',
    subTopic: '',
    language: 'বাংলা',
    publishStatus: 'Published' as 'Published' | 'Draft',
    featuredStatus: false,
    trendingStatus: false,
  });
  const [editingSeriesId, setEditingSeriesId] = useState<string | null>(null);
  const [selectedSeriesId, setSelectedSeriesId] = useState<string>(seriesList[0]?.id || '');
  const [episodeForm, setEpisodeForm] = useState({
    videoSource: 'youtube' as 'youtube' | 'upload',
    youtubeUrl: '',
    storageUrl: '',
    title: '',
    description: '',
    thumbnailUrl: '',
    duration: '12:00',
    episodeNumber: 1,
    publishStatus: 'Published' as 'Published' | 'Draft',
  });
  const [uploadingEpVideo, setUploadingEpVideo] = useState(false);

  // Category & Featured Hero Config
  const [catForm, setCatForm] = useState({
    nameBn: '',
    nameEn: '',
    sectionKey: 'general' as EntertainmentCategory['sectionKey'],
    description: '',
    subTopics: '',
  });
  const [heroForm, setHeroForm] = useState<EntertainmentFeaturedContent>(
    propFeatured || DEFAULT_ENTERTAINMENT_FEATURED
  );

  useEffect(() => {
    if (propFeatured) {
      setHeroForm(propFeatured);
    }
  }, [propFeatured]);

  // Statistics
  const totalViews =
    videos.reduce((s, v) => s + (v.views || 0), 0) +
    episodes.reduce((s, e) => s + (e.views || 0), 0);
  const publishedCount = videos.filter((v) => v.publishStatus === 'Published').length;
  const draftCount = videos.filter((v) => v.publishStatus === 'Draft').length;

  const parseYoutubeIntoForm = async (mode: 'video' | 'episode') => {
    const url = mode === 'video' ? videoForm.youtubeUrl.trim() : episodeForm.youtubeUrl.trim();
    if (!url) {
      onNotify('অনুগ্রহ করে YouTube লিংক দিন।');
      return;
    }
    setParsingYoutube(true);
    try {
      const res = await fetch('/api/admin/entertainment/parse-youtube', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
        body: JSON.stringify({ youtubeUrl: url }),
      });
      const json = await res.json();
      if (json.success) {
        if (mode === 'video') {
          setVideoForm((prev) => ({
            ...prev,
            title: json.title || prev.title,
            description: json.description || prev.description,
            duration: json.duration || prev.duration,
            thumbnailUrl: json.thumbnailUrl || prev.thumbnailUrl,
          }));
        } else {
          setEpisodeForm((prev) => ({
            ...prev,
            title: json.title || prev.title,
            description: json.description || prev.description,
            duration: json.duration || prev.duration,
            thumbnailUrl: json.thumbnailUrl || prev.thumbnailUrl,
          }));
        }
        onNotify('YouTube ভিডিওর তথ্য স্বয়ংক্রিয়ভাবে যুক্ত হয়েছে!');
      } else {
        onNotify(json.message || 'YouTube লিংক যাচাই করা যায়নি।');
      }
    } catch {
      onNotify('নেটওয়ার্ক ত্রুটি হয়েছে।');
    } finally {
      setParsingYoutube(false);
    }
  };

  const handleVideoBinaryUpload = async (file: File, target: 'video' | 'episode') => {
    if (file.size > 100 * 1024 * 1024) {
      onNotify('ভিডিও ফাইল সর্বোচ্চ ১০০ মেগাবাইটের মধ্যে হতে হবে।');
      return;
    }
    if (target === 'video') setUploadingVideo(true);
    else setUploadingEpVideo(true);
    setUploadProgress(0);

    try {
      let uploadedUrl = '';
      if (isFirebaseBootstrappedAdmin()) {
        try {
          const folder = target === 'video' ? 'entertainment-videos' : 'entertainment-episodes';
          uploadedUrl = await uploadFileToCloudStorage(file, folder, (pct) => setUploadProgress(pct));
        } catch (cloudErr) {
          console.warn('Cloud Storage upload fallback to server storage:', cloudErr);
        }
      }

      if (!uploadedUrl) {
        const res = await fetch('/api/admin/entertainment/upload-video', {
          method: 'POST',
          headers: {
            'Content-Type': file.type || 'application/octet-stream',
            'x-file-name': encodeURIComponent(file.name),
            Authorization: `Bearer ${authToken}`,
          },
          body: file,
        });
        const json = await res.json();
        if (res.ok && json.success && json.storageUrl) {
          uploadedUrl = json.storageUrl;
        } else {
          onNotify(json.message || 'ভিডিও আপলোড ব্যর্থ হয়েছে।');
          return;
        }
      }

      if (target === 'video') {
        setVideoForm((prev) => ({
          ...prev,
          storageUrl: uploadedUrl,
          title: prev.title || file.name.replace(/\.[^.]+$/, ''),
        }));
      } else {
        setEpisodeForm((prev) => ({
          ...prev,
          storageUrl: uploadedUrl,
          title: prev.title || file.name.replace(/\.[^.]+$/, ''),
        }));
      }
      onNotify(
        uploadedUrl.startsWith('https://')
          ? 'ভিডিও ফাইল সফলভাবে Cloud Storage-এ আপলোড হয়েছে!'
          : 'ভিডিও ফাইল সফলভাবে আপলোড হয়েছে!'
      );
    } catch {
      onNotify('ভিডিও আপলোডে নেটওয়ার্ক ত্রুটি হয়েছে।');
    } finally {
      setUploadingVideo(false);
      setUploadingEpVideo(false);
      setUploadProgress(0);
    }
  };

  const handleSaveVideo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingVideo || uploadingVideo) return;
    if (videoForm.videoSource === 'upload' && !videoForm.storageUrl.trim()) {
      onNotify('অনুগ্রহ করে প্রথমে ভিডিও ফাইল আপলোড করুন।');
      return;
    }
    setSavingVideo(true);
    try {
      const endpoint = editingVideoId
        ? `/api/admin/entertainment/videos/${editingVideoId}`
        : '/api/admin/entertainment/videos';
      const method = editingVideoId ? 'PUT' : 'POST';
      const res = await fetch(endpoint, {
        method,
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
        body: JSON.stringify(videoForm),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        onNotify(json.message || 'ভিডিও সংরক্ষণ করা যায়নি।');
        return;
      }

      const savedItem = json.video;
      if (savedItem) {
        const cloudRes = await syncEntertainmentVideoToCloud(savedItem);
        if (!cloudRes.ok) {
          onNotify('ভিডিও সার্ভারে সংরক্ষিত হয়েছে, তবে ক্লাউড সিঙ্কে সতর্কতা ছিল।');
        }
      }

      onNotify(editingVideoId ? 'ভিডিও স্থায়ীভাবে আপডেট হয়েছে!' : 'নতুন ভিডিও স্থায়ীভাবে যুক্ত হয়েছে!');
      setEditingVideoId(null);
      setVideoForm({
        videoSource: 'youtube',
        youtubeUrl: '',
        storageUrl: '',
        title: '',
        description: '',
        thumbnailUrl: '',
        categoryId: categories[0]?.id || 'ent-animation',
        subTopic: '',
        duration: '10:00',
        language: 'বাংলা',
        releaseDate: new Date().toISOString().split('T')[0],
        publishStatus: 'Published',
        featuredStatus: false,
        trendingStatus: false,
        recommendedStatus: true,
      });
      await onRefresh();
    } catch {
      onNotify('ভিডিও সংরক্ষণে সার্ভার ত্রুটি হয়েছে।');
    } finally {
      setSavingVideo(false);
    }
  };

  const quickToggleVideo = async (vid: EntertainmentVideo, patch: Partial<EntertainmentVideo>, msg: string) => {
    try {
      const res = await fetch(`/api/admin/entertainment/videos/${vid.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
        body: JSON.stringify(patch),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        onNotify(json.message || 'ভিডিও আপডেট করা যায়নি।');
        return;
      }
      if (json.video) {
        await syncEntertainmentVideoToCloud(json.video);
      }
      onNotify(msg);
      await onRefresh();
    } catch {
      onNotify('সার্ভার ত্রুটির কারণে আপডেট করা যায়নি।');
    }
  };

  const deleteVideo = async (id: string) => {
    try {
      const res = await fetch(`/api/admin/entertainment/videos/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${authToken}` },
      });
      const json = await res.json();
      if (res.ok && json.success) {
        await purgeDeletedItemFromVaults('entertainmentVideos', id);
        await deleteCloudItem('entertainment_videos', id);
        onNotify(json.message || 'ভিডিও স্থায়ীভাবে মুছে ফেলা হয়েছে।');
        await onRefresh();
      } else {
        onNotify(json.message || 'ভিডিও মুছা যায়নি।');
      }
    } catch {
      onNotify('সার্ভার ত্রুটি হয়েছে।');
    }
  };

  const handleSaveSeries = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingSeries) return;
    setSavingSeries(true);
    try {
      const endpoint = editingSeriesId
        ? `/api/admin/entertainment/series/${editingSeriesId}`
        : '/api/admin/entertainment/series';
      const method = editingSeriesId ? 'PUT' : 'POST';
      const res = await fetch(endpoint, {
        method,
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
        body: JSON.stringify(seriesForm),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        onNotify(json.message || 'সিরিজ সংরক্ষণ ব্যর্থ হয়েছে।');
        return;
      }
      if (json.series) {
        await syncEntertainmentSeriesToCloud(json.series);
        if (json.series.id) setSelectedSeriesId(json.series.id);
      }
      onNotify(editingSeriesId ? 'ওয়েব সিরিজ স্থায়ীভাবে আপডেট হয়েছে!' : 'নতুন ওয়েব সিরিজ স্থায়ীভাবে তৈরি হয়েছে!');
      setEditingSeriesId(null);
      setSeriesForm({
        title: '',
        description: '',
        coverImage: '',
        categoryId: 'ent-series',
        subTopic: '',
        language: 'বাংলা',
        publishStatus: 'Published',
        featuredStatus: false,
        trendingStatus: false,
      });
      await onRefresh();
    } catch {
      onNotify('সিরিজ সংরক্ষণে সার্ভার ত্রুটি হয়েছে।');
    } finally {
      setSavingSeries(false);
    }
  };

  const deleteSeries = async (id: string) => {
    try {
      const res = await fetch(`/api/admin/entertainment/series/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${authToken}` },
      });
      const json = await res.json();
      if (res.ok && json.success) {
        await purgeDeletedItemFromVaults('entertainmentSeries', id);
        await deleteCloudItem('entertainment_series', id);
        const childEps = episodes.filter((ep) => ep.seriesId === id);
        await Promise.all(childEps.map((ep) => deleteCloudItem('entertainment_episodes', ep.id)));
        if (selectedSeriesId === id) setSelectedSeriesId('');
        onNotify(json.message || 'সিরিজ ও এর পর্বসমূহ স্থায়ীভাবে মুছে ফেলা হয়েছে।');
        await onRefresh();
      } else {
        onNotify(json.message || 'সিরিজ মুছা যায়নি।');
      }
    } catch {
      onNotify('সার্ভার ত্রুটি হয়েছে।');
    }
  };

  const handleAddEpisode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingEpisode || uploadingEpVideo) return;
    if (!selectedSeriesId) {
      onNotify('প্রথমে একটি ওয়েব সিরিজ নির্বাচন করুন।');
      return;
    }
    if (episodeForm.videoSource === 'upload' && !episodeForm.storageUrl.trim()) {
      onNotify('অনুগ্রহ করে প্রথমে পর্বের ভিডিও আপলোড করুন।');
      return;
    }
    setSavingEpisode(true);
    try {
      const res = await fetch('/api/admin/entertainment/episodes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
        body: JSON.stringify({ ...episodeForm, seriesId: selectedSeriesId }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        onNotify(json.message || 'পর্ব যুক্ত করা যায়নি।');
        return;
      }
      if (json.episode) {
        const parentSeries = seriesList.find((s) => s.id === selectedSeriesId);
        await syncEntertainmentEpisodeToCloud(json.episode, parentSeries);
      }
      onNotify(`পর্ব ${json.episode.episodeNumber} স্থায়ীভাবে যুক্ত হয়েছে!`);
      setEpisodeForm((prev) => ({
        ...prev,
        youtubeUrl: '',
        storageUrl: '',
        title: '',
        description: '',
        thumbnailUrl: '',
        episodeNumber: (prev.episodeNumber || 1) + 1,
      }));
      await onRefresh();
    } catch {
      onNotify('পর্ব সংরক্ষণে সার্ভার ত্রুটি হয়েছে।');
    } finally {
      setSavingEpisode(false);
    }
  };

  const updateEpisodeOrderOrStatus = async (ep: EntertainmentEpisode, patch: Partial<EntertainmentEpisode>) => {
    try {
      const res = await fetch(`/api/admin/entertainment/episodes/${ep.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
        body: JSON.stringify(patch),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        onNotify(json.message || 'পর্বের তথ্য আপডেট করা যায়নি।');
        return;
      }
      if (json.episode) {
        const parentSeries = seriesList.find((s) => s.id === ep.seriesId);
        await syncEntertainmentEpisodeToCloud(json.episode, parentSeries);
      }
      onNotify('পর্বের তথ্য স্থায়ীভাবে আপডেট হয়েছে।');
      await onRefresh();
    } catch {
      onNotify('পর্ব আপডেটে সার্ভার ত্রুটি হয়েছে।');
    }
  };

  const deleteEpisode = async (id: string) => {
    try {
      const res = await fetch(`/api/admin/entertainment/episodes/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${authToken}` },
      });
      const json = await res.json();
      if (res.ok && json.success) {
        await purgeDeletedItemFromVaults('entertainmentEpisodes', id);
        await deleteCloudItem('entertainment_episodes', id);
        onNotify(json.message || 'পর্ব স্থায়ীভাবে মুছে ফেলা হয়েছে।');
        await onRefresh();
      } else {
        onNotify(json.message || 'পর্ব মুছা যায়নি।');
      }
    } catch {
      onNotify('সার্ভার ত্রুটি হয়েছে।');
    }
  };

  const handleConfirmDelete = async () => {
    if (!pendingDelete) return;
    setDeletingTarget(true);
    try {
      if (pendingDelete.kind === 'video') {
        await deleteVideo(pendingDelete.id);
      } else if (pendingDelete.kind === 'series') {
        await deleteSeries(pendingDelete.id);
      } else if (pendingDelete.kind === 'episode') {
        await deleteEpisode(pendingDelete.id);
      }
      setPendingDelete(null);
    } finally {
      setDeletingTarget(false);
    }
  };

  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch('/api/admin/entertainment/categories', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
        body: JSON.stringify(catForm),
      });
      const json = await res.json();
      if (res.ok && json.success) {
        onNotify('নতুন ক্যাটাগরি যুক্ত হয়েছে!');
        setCatForm({ nameBn: '', nameEn: '', sectionKey: 'general', description: '', subTopics: '' });
        await onRefresh();
      } else {
        onNotify(json.message || 'ক্যাটাগরি যোগ করা যায়নি।');
      }
    } catch {
      onNotify('সার্ভার ত্রুটি হয়েছে।');
    }
  };

  const deleteCategory = async (id: string) => {
    try {
      const res = await fetch(`/api/admin/entertainment/categories/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${authToken}` },
      });
      const json = await res.json();
      if (res.ok && json.success) {
        onNotify('ক্যাটাগরি মুছে ফেলা হয়েছে।');
        await onRefresh();
      } else {
        onNotify(json.message || 'ক্যাটাগরি মুছা যায়নি।');
      }
    } catch {
      onNotify('সার্ভার ত্রুটি হয়েছে।');
    }
  };

  const handleSaveHeroConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingHero) return;
    setSavingHero(true);
    try {
      const res = await fetch('/api/admin/entertainment/featured', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
        body: JSON.stringify(heroForm),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        onNotify(json.message || 'হিরো সেটিংস সংরক্ষণ ব্যর্থ হয়েছে।');
        return;
      }
      if (academySettings) {
        await syncAcademySettingsToCloud(academySettings, json.featuredContent || heroForm);
      }
      onNotify('হোমপেজ ফিচার্ড হিরো সেটিংস স্থায়ীভাবে সংরক্ষিত হয়েছে!');
      await onRefresh();
    } catch {
      onNotify('হিরো সেটিংস সংরক্ষণে সার্ভার ত্রুটি হয়েছে।');
    } finally {
      setSavingHero(false);
    }
  };

  const activeCategoryObj = categories.find((c) => c.id === videoForm.categoryId);
  const selectedSeriesEpisodes = episodes
    .filter((e) => e.seriesId === selectedSeriesId)
    .sort((a, b) => a.episodeNumber - b.episodeNumber);

  return (
    <div className="space-y-6">
      {/* Stats Strip */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        {[
          { label: 'মোট ভিডিও', value: videos.length, color: 'text-indigo-500' },
          { label: 'প্রকাশিত (Published)', value: publishedCount, color: 'text-emerald-500' },
          { label: 'খসড়া (Draft)', value: draftCount, color: 'text-amber-500' },
          { label: 'ওয়েব সিরিজ ও পর্ব', value: `${seriesList.length} / ${episodes.length}`, color: 'text-sky-500' },
          { label: 'মোট ভিউ', value: totalViews, color: 'text-rose-500' },
        ].map((st, idx) => (
          <div key={idx} className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
            <p className={`text-xl sm:text-2xl font-extrabold tabular-nums ${st.color}`}>{st.value}</p>
            <p className="text-xs text-slate-500 mt-0.5">{st.label}</p>
          </div>
        ))}
      </div>

      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap gap-2">
        {[
          { id: 'videos', label: `ভিডিও ব্যবস্থাপনা (${videos.length})` },
          { id: 'series', label: `ওয়েব সিরিজ ও পর্ব (${seriesList.length})` },
          { id: 'config', label: `ক্যাটাগরি ও হিরো ফিচার্ড (${categories.length})` },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setSubTab(t.id as any)}
            className={`px-4 py-2.5 rounded-xl text-xs font-bold transition min-h-[40px] ${
              subTab === t.id
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* SUBTAB 1: VIDEOS MANAGEMENT */}
      {subTab === 'videos' && (
        <div className="space-y-6">
          <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-extrabold text-lg flex items-center gap-2">
                  <Film className="w-5 h-5 text-indigo-500" />
                  <span>{editingVideoId ? 'ভিডিও তথ্য সম্পাদনা করুন' : 'নতুন শিক্ষামূলক ভিডিও যুক্ত করুন'}</span>
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Method 1 (YouTube লিংক), Method 2 (সরাসরি ভিডিও ফাইল আপলোড) অথবা Method 3 (Playlist Upload) ব্যবহার করুন
                </p>
              </div>
              {editingVideoId && (
                <button
                  type="button"
                  onClick={() => setEditingVideoId(null)}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-bold"
                >
                  সম্পাদনা বাতিল
                </button>
              )}
            </div>

            {!editingVideoId && (
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setVideoUploadMethod('single');
                    setVideoForm((prev) => ({ ...prev, videoSource: 'youtube' }));
                  }}
                  className={`px-4 py-2.5 rounded-xl text-xs font-bold min-h-[40px] border ${
                    videoUploadMethod === 'single' && videoForm.videoSource === 'youtube'
                      ? 'border-indigo-500 bg-indigo-500/10 text-indigo-600 dark:text-indigo-400'
                      : 'border-slate-200 dark:border-slate-800 text-slate-500'
                  }`}
                >
                  Method 1: YouTube লিংক (স্বয়ংক্রিয় তথ্য)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setVideoUploadMethod('single');
                    setVideoForm((prev) => ({ ...prev, videoSource: 'upload' }));
                  }}
                  className={`px-4 py-2.5 rounded-xl text-xs font-bold min-h-[40px] border ${
                    videoUploadMethod === 'single' && videoForm.videoSource === 'upload'
                      ? 'border-indigo-500 bg-indigo-500/10 text-indigo-600 dark:text-indigo-400'
                      : 'border-slate-200 dark:border-slate-800 text-slate-500'
                  }`}
                >
                  Method 2: সরাসরি ভিডিও ফাইল আপলোড (MP4 / WebM)
                </button>
                <button
                  type="button"
                  onClick={() => setVideoUploadMethod('playlist')}
                  className={`px-4 py-2.5 rounded-xl text-xs font-bold min-h-[40px] border inline-flex items-center gap-1.5 ${
                    videoUploadMethod === 'playlist'
                      ? 'border-emerald-500 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                      : 'border-slate-200 dark:border-slate-800 text-slate-500'
                  }`}
                >
                  <ListVideo className="w-4 h-4" />
                  <span>Playlist Upload</span>
                </button>
              </div>
            )}

            {!editingVideoId && videoUploadMethod === 'playlist' ? (
              <PlaylistUploadPanel
                authToken={authToken}
                targetSection="entertainment"
                savedPlaylists={savedPlaylists}
                categories={categories}
                onPublished={onRefresh}
                onNotify={onNotify}
              />
            ) : (
              <form onSubmit={handleSaveVideo} className="space-y-5">

            {!editingVideoId && videoForm.videoSource === 'youtube' && (
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="url"
                  required
                  placeholder="https://www.youtube.com/watch?v=... বা https://youtu.be/..."
                  value={videoForm.youtubeUrl}
                  onChange={(e) => setVideoForm({ ...videoForm, youtubeUrl: e.target.value })}
                  className="flex-1 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
                />
                <button
                  type="button"
                  onClick={() => parseYoutubeIntoForm('video')}
                  disabled={parsingYoutube}
                  className="px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-extrabold inline-flex items-center gap-1.5 whitespace-nowrap min-h-[40px]"
                >
                  <Wand2 className="w-4 h-4" />
                  <span>{parsingYoutube ? 'তথ্য আনা হচ্ছে...' : 'অটো তথ্য ও থাম্বনেল আনুন'}</span>
                </button>
              </div>
            )}

            {!editingVideoId && videoForm.videoSource === 'upload' && (
              <div className="p-4 rounded-2xl border border-dashed border-indigo-400/50 bg-indigo-500/5 space-y-2">
                <label className="cursor-pointer inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold">
                  <Upload className="w-4 h-4" />
                  <span>
                    {uploadingVideo
                      ? `ভিডিও আপলোড হচ্ছে...${uploadProgress > 0 ? ` (${uploadProgress}%)` : ''}`
                      : 'ভিডিও ফাইল সিলেক্ট করুন (MP4 / WebM / MOV, সর্বোচ্চ ১০০ MB)'}
                  </span>
                  <input
                    type="file"
                    accept="video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov"
                    disabled={uploadingVideo}
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleVideoBinaryUpload(f, 'video');
                    }}
                    className="hidden"
                  />
                </label>
                {videoForm.storageUrl && (
                  <p className="text-xs font-bold text-emerald-500 break-all">আপলোড সম্পন্ন: {videoForm.storageUrl}</p>
                )}
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="md:col-span-2">
                <label className="block text-xs font-semibold text-slate-500 mb-1">ভিডিও শিরোনাম *</label>
                <input
                  type="text"
                  required
                  value={videoForm.title}
                  onChange={(e) => setVideoForm({ ...videoForm, title: e.target.value })}
                  placeholder="ভিডিওর আকর্ষণীয় শিরোনাম"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1">ক্যাটাগরি</label>
                <select
                  value={videoForm.categoryId}
                  onChange={(e) => setVideoForm({ ...videoForm, categoryId: e.target.value, subTopic: '' })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm font-semibold"
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>{c.nameBn} ({c.nameEn})</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1">উপ-বিষয় (Sub-topic)</label>
                <select
                  value={videoForm.subTopic}
                  onChange={(e) => setVideoForm({ ...videoForm, subTopic: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
                >
                  <option value="">সাধারণ / ঐচ্ছিক</option>
                  {(activeCategoryObj?.subTopics || []).map((st) => (
                    <option key={st} value={st}>{st}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1">দৈর্ঘ্য (Duration)</label>
                <input
                  type="text"
                  value={videoForm.duration}
                  onChange={(e) => setVideoForm({ ...videoForm, duration: e.target.value })}
                  placeholder="যেমন: 14:30"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1">ভাষা ও প্রকাশের তারিখ</label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={videoForm.language}
                    onChange={(e) => setVideoForm({ ...videoForm, language: e.target.value })}
                    placeholder="বাংলা"
                    className="w-1/2 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
                  />
                  <input
                    type="date"
                    value={videoForm.releaseDate}
                    onChange={(e) => setVideoForm({ ...videoForm, releaseDate: e.target.value })}
                    className="w-1/2 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
                  />
                </div>
              </div>
              <div className="md:col-span-2">
                <label className="block text-xs font-semibold text-slate-500 mb-1">থাম্বনেল লিংক অথবা কভার ছবি আপলোড</label>
                <div className="flex flex-wrap gap-2">
                  <input
                    type="text"
                    value={videoForm.thumbnailUrl}
                    onChange={(e) => setVideoForm({ ...videoForm, thumbnailUrl: e.target.value })}
                    placeholder="থাম্বনেল URL (খালি রাখলে অটো সেট হবে)"
                    className="flex-1 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
                  />
                  <label className="cursor-pointer px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold inline-flex items-center gap-1.5">
                    <Upload className="w-4 h-4 text-indigo-500" /> ছবি আপলোড
                    <input
                      type="file"
                      accept="image/*"
                      onChange={async (e) => {
                        const f = e.target.files?.[0];
                        if (f) setVideoForm({ ...videoForm, thumbnailUrl: await readFileAsDataUrl(f) });
                      }}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>
              <div className="md:col-span-2">
                <label className="block text-xs font-semibold text-slate-500 mb-1">ভিডিও বিবরণ (Description)</label>
                <textarea
                  rows={3}
                  value={videoForm.description}
                  onChange={(e) => setVideoForm({ ...videoForm, description: e.target.value })}
                  placeholder="শিক্ষার্থীরা এই ভিডিও থেকে কী শিখবে..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-4 text-xs font-semibold">
              <label className="flex items-center gap-2 cursor-pointer">
                <select
                  value={videoForm.publishStatus}
                  onChange={(e) => setVideoForm({ ...videoForm, publishStatus: e.target.value as 'Published' | 'Draft' })}
                  className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-bold"
                >
                  <option value="Published">Published (সরাসরি প্রকাশ)</option>
                  <option value="Draft">Draft (খসড়া হিসেবে রাখুন)</option>
                </select>
              </label>
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={videoForm.featuredStatus}
                  onChange={(e) => setVideoForm({ ...videoForm, featuredStatus: e.target.checked })}
                />
                <span>Featured</span>
              </label>
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={videoForm.trendingStatus}
                  onChange={(e) => setVideoForm({ ...videoForm, trendingStatus: e.target.checked })}
                />
                <span>Trending</span>
              </label>
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={videoForm.recommendedStatus}
                  onChange={(e) => setVideoForm({ ...videoForm, recommendedStatus: e.target.checked })}
                />
                <span>Recommended For Students</span>
              </label>
            </div>

            <button
              type="submit"
              disabled={savingVideo || uploadingVideo}
              className="px-6 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-bold inline-flex items-center gap-2"
            >
              <Check className="w-4 h-4" />
              <span>
                {savingVideo
                  ? 'সংরক্ষণ হচ্ছে...'
                  : editingVideoId
                  ? 'পরিবর্তন সংরক্ষণ করুন'
                  : 'ভিডিও প্রকাশ / সংরক্ষণ করুন'}
              </span>
            </button>
              </form>
            )}
          </div>

          {/* Saved Playlists & Videos List (Always Visible in Admin Panel) */}
          {(() => {
            const playlistMap = new Map<string, { playlistId: string; title: string; thumbnail: string; videos: EntertainmentVideo[] }>();
            for (const v of videos) {
              if (v.playlistId) {
                const ex = playlistMap.get(v.playlistId);
                if (ex) {
                  ex.videos.push(v);
                } else {
                  const meta = savedPlaylists.find(
                    (p) => p.playlistId === v.playlistId && p.targetSection === 'entertainment'
                  );
                  playlistMap.set(v.playlistId, {
                    playlistId: v.playlistId,
                    title: v.playlistTitle || meta?.title || 'YouTube Playlist',
                    thumbnail: meta?.thumbnail || v.thumbnailUrl || '',
                    videos: [v],
                  });
                }
              }
            }
            const derivedPlaylists = Array.from(playlistMap.values()).map((pl) => ({
              ...pl,
              videos: pl.videos.sort((a, b) => (Number(a.playlistOrder) || 9999) - (Number(b.playlistOrder) || 9999)),
            }));
            const displayedVideos =
              playlistFilter === 'all'
                ? videos
                : playlistFilter === 'single'
                ? videos.filter((v) => !v.playlistId)
                : videos
                    .filter((v) => v.playlistId === playlistFilter)
                    .sort((a, b) => (Number(a.playlistOrder) || 9999) - (Number(b.playlistOrder) || 9999));

            return (
              <div className="space-y-5">
                {derivedPlaylists.length > 0 && (
                  <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h4 className="font-bold text-sm flex items-center gap-2">
                        <ListVideo className="w-4 h-4 text-emerald-500" />
                        <span>সংরক্ষিত প্লেলিস্টসমূহ ({derivedPlaylists.length})</span>
                      </h4>
                      <div className="flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          onClick={() => setPlaylistFilter('all')}
                          className={`px-3 py-1.5 rounded-xl text-[11px] font-bold transition ${
                            playlistFilter === 'all'
                              ? 'bg-indigo-600 text-white'
                              : 'border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          সবগুলো ({videos.length})
                        </button>
                        <button
                          type="button"
                          onClick={() => setPlaylistFilter('single')}
                          className={`px-3 py-1.5 rounded-xl text-[11px] font-bold transition ${
                            playlistFilter === 'single'
                              ? 'bg-indigo-600 text-white'
                              : 'border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          একক ভিডিও ({videos.filter((v) => !v.playlistId).length})
                        </button>
                      </div>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {derivedPlaylists.map((pl) => (
                        <div
                          key={pl.playlistId}
                          className={`p-3 rounded-2xl border flex items-center justify-between gap-3 transition ${
                            playlistFilter === pl.playlistId
                              ? 'border-emerald-500 bg-emerald-500/5'
                              : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => setPlaylistFilter(playlistFilter === pl.playlistId ? 'all' : pl.playlistId)}
                            className="flex items-center gap-3 min-w-0 flex-1 text-left"
                          >
                            {pl.thumbnail && isSafeUrl(pl.thumbnail) && (
                              <img src={pl.thumbnail} alt={pl.title} referrerPolicy="no-referrer" className="w-20 aspect-video rounded-xl object-cover shrink-0 bg-slate-900" />
                            )}
                            <div className="min-w-0">
                              <p className="font-bold text-xs line-clamp-2">{pl.title}</p>
                              <p className="text-[11px] text-emerald-600 dark:text-emerald-400 font-bold mt-0.5">
                                {pl.videos.length}টি ভিডিও
                              </p>
                            </div>
                          </button>
                          {pl.videos[0] && (
                            <button
                              type="button"
                              onClick={() => setPreviewVideo(pl.videos[0])}
                              className="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold inline-flex items-center gap-1 shrink-0"
                            >
                              <PlayCircle className="w-3.5 h-3.5" /> দেখুন
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
                  <h4 className="font-bold text-base">সকল যুক্ত ভিডিও ({displayedVideos.length})</h4>
                  {displayedVideos.length === 0 ? (
                    <p className="text-sm text-slate-500">এখনো কোনো ভিডিও যুক্ত করা হয়নি।</p>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {displayedVideos.map((v) => (
                        <div key={v.id} className="rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden flex flex-col justify-between">
                          <div className="flex gap-3 p-4">
                            <button
                              type="button"
                              onClick={() => setPreviewVideo(v)}
                              className="relative w-28 aspect-video rounded-xl overflow-hidden bg-slate-900 shrink-0 group text-left"
                            >
                              {v.thumbnailUrl && isSafeUrl(v.thumbnailUrl) && (
                                <img src={v.thumbnailUrl} alt={v.title} referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                              )}
                              <div className="absolute inset-0 bg-slate-950/35 opacity-0 group-hover:opacity-100 transition flex items-center justify-center">
                                <PlayCircle className="w-6 h-6 text-white" />
                              </div>
                              {v.playlistOrder && (
                                <span className="absolute top-1 left-1 px-1.5 py-0.5 rounded bg-emerald-600/90 text-white text-[10px] font-bold">
                                  #{v.playlistOrder}
                                </span>
                              )}
                            </button>
                            <div className="min-w-0 flex-1 space-y-1">
                              <div className="flex items-center justify-between text-[11px] font-bold">
                                <span className="text-indigo-500 truncate">
                                  {v.playlistTitle ? `${v.playlistTitle} · ` : ''}{v.categoryName}
                                </span>
                                <span className={v.publishStatus === 'Published' ? 'text-emerald-500' : 'text-amber-500'}>
                                  {v.publishStatus}
                                </span>
                              </div>
                              <h5 className="font-bold text-sm line-clamp-1">{v.title}</h5>
                              <p className="text-[11px] text-slate-500">
                                {v.videoSource === 'youtube' ? 'YouTube' : 'Uploaded MP4'} · {v.duration} · <Eye className="w-3 h-3 inline" /> {v.views || 0}
                              </p>
                            </div>
                          </div>
                          <div className="px-4 py-2.5 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
                            <div className="flex flex-wrap gap-1.5">
                              <button
                                type="button"
                                onClick={() => setPreviewVideo(v)}
                                className="px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-bold inline-flex items-center gap-1"
                              >
                                <PlayCircle className="w-3 h-3" /> দেখুন
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  quickToggleVideo(
                                    v,
                                    { publishStatus: v.publishStatus === 'Published' ? 'Draft' : 'Published' },
                                    v.publishStatus === 'Published' ? 'Draft করা হয়েছে।' : 'প্রকাশিত করা হয়েছে!'
                                  )
                                }
                                className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 font-bold"
                              >
                                {v.publishStatus === 'Published' ? 'Unpublish' : 'Publish'}
                              </button>
                              <button
                                type="button"
                                onClick={() => quickToggleVideo(v, { featuredStatus: !v.featuredStatus }, 'Featured আপডেট হয়েছে।')}
                                className={`px-2.5 py-1 rounded-lg border font-bold inline-flex items-center gap-1 ${
                                  v.featuredStatus ? 'border-amber-500 text-amber-500 bg-amber-500/10' : 'border-slate-200 dark:border-slate-700'
                                }`}
                              >
                                <Star className="w-3 h-3" /> Featured
                              </button>
                              <button
                                type="button"
                                onClick={() => quickToggleVideo(v, { trendingStatus: !v.trendingStatus }, 'Trending আপডেট হয়েছে।')}
                                className={`px-2.5 py-1 rounded-lg border font-bold inline-flex items-center gap-1 ${
                                  v.trendingStatus ? 'border-rose-500 text-rose-500 bg-rose-500/10' : 'border-slate-200 dark:border-slate-700'
                                }`}
                              >
                                <TrendingUp className="w-3 h-3" /> Trending
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingVideoId(v.id);
                                  setVideoForm({
                                    videoSource: v.videoSource,
                                    youtubeUrl: v.youtubeUrl || '',
                                    storageUrl: v.storageUrl || '',
                                    title: v.title,
                                    description: v.description,
                                    thumbnailUrl: v.thumbnailUrl,
                                    categoryId: v.categoryId,
                                    subTopic: v.subTopic || '',
                                    duration: v.duration,
                                    language: v.language,
                                    releaseDate: v.releaseDate,
                                    publishStatus: v.publishStatus,
                                    featuredStatus: v.featuredStatus,
                                    trendingStatus: v.trendingStatus,
                                    recommendedStatus: v.recommendedStatus,
                                  });
                                  window.scrollTo({ top: 0, behavior: 'smooth' });
                                }}
                                className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 font-bold inline-flex items-center gap-1"
                              >
                                <Edit3 className="w-3 h-3" /> Edit
                              </button>
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                setPendingDelete({
                                  kind: 'video',
                                  id: v.id,
                                  title: v.title,
                                  itemTypeLabel: 'ভিডিও',
                                  extraWarning: v.storageUrl?.startsWith('/api/entertainment/media/')
                                    ? 'সার্ভার স্টোরেজে থাকা এই ভিডিও ফাইলটিও স্থায়ীভাবে মুছে ফেলা হবে।'
                                    : undefined,
                                })
                              }
                              className="text-rose-500 hover:bg-rose-500/10 px-2.5 py-1 rounded-lg font-bold inline-flex items-center gap-1"
                            >
                              <Trash2 className="w-3.5 h-3.5" /> মুছুন
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            );
          })()}
        </div>
      )}

      {/* SUBTAB 2: WEB SERIES & EPISODES */}
      {subTab === 'series' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Series Creation / Edit Form */}
            <form onSubmit={handleSaveSeries} className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="font-extrabold text-base flex items-center gap-2">
                  <Layers className="w-4 h-4 text-amber-500" />
                  <span>{editingSeriesId ? 'ওয়েব সিরিজ সম্পাদনা' : 'নতুন নলেজ ওয়েব সিরিজ তৈরি'}</span>
                </h3>
                {editingSeriesId && (
                  <button type="button" onClick={() => setEditingSeriesId(null)} className="text-xs font-bold text-slate-500">
                    বাতিল
                  </button>
                )}
              </div>
              <input
                type="text"
                required
                placeholder="সিরিজের নাম"
                value={seriesForm.title}
                onChange={(e) => setSeriesForm({ ...seriesForm, title: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
              />
              <div className="grid grid-cols-2 gap-3">
                <select
                  value={seriesForm.categoryId}
                  onChange={(e) => setSeriesForm({ ...seriesForm, categoryId: e.target.value })}
                  className="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>{c.nameBn}</option>
                  ))}
                </select>
                <input
                  type="text"
                  placeholder="ভাষা (যেমন: বাংলা)"
                  value={seriesForm.language}
                  onChange={(e) => setSeriesForm({ ...seriesForm, language: e.target.value })}
                  className="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
                />
              </div>
              <textarea
                rows={3}
                placeholder="সিরিজ সম্পর্কে বিবরণ..."
                value={seriesForm.description}
                onChange={(e) => setSeriesForm({ ...seriesForm, description: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
              />
              <label className="cursor-pointer px-3.5 py-2.5 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 text-xs font-bold flex items-center gap-2">
                <Upload className="w-4 h-4 text-amber-500" />
                <span>{seriesForm.coverImage ? 'কাভার ছবি লোড হয়েছে' : 'সিরিজের কাভার ছবি আপলোড'}</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    if (f) setSeriesForm({ ...seriesForm, coverImage: await readFileAsDataUrl(f) });
                  }}
                  className="hidden"
                />
              </label>
              <button
                type="submit"
                disabled={savingSeries}
                className="px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 disabled:opacity-50 text-slate-950 text-xs font-extrabold"
              >
                {savingSeries ? 'সংরক্ষণ হচ্ছে...' : editingSeriesId ? 'সিরিজ আপডেট করুন' : 'ওয়েব সিরিজ তৈরি করুন'}
              </button>
            </form>

            {/* Add Episode to Selected Series */}
            <form onSubmit={handleAddEpisode} className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
              <h3 className="font-extrabold text-base flex items-center gap-2">
                <Plus className="w-4 h-4 text-indigo-500" /> সিরিজে নতুন পর্ব (Episode) যোগ করুন
              </h3>
              <select
                value={selectedSeriesId}
                onChange={(e) => setSelectedSeriesId(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm font-bold"
              >
                <option value="">-- ওয়েব সিরিজ নির্বাচন করুন --</option>
                {seriesList.map((s) => (
                  <option key={s.id} value={s.id}>{s.title}</option>
                ))}
              </select>

              <div className="flex gap-2 text-xs font-bold">
                <button
                  type="button"
                  onClick={() => setEpisodeForm({ ...episodeForm, videoSource: 'youtube' })}
                  className={`px-3 py-2 rounded-xl border ${episodeForm.videoSource === 'youtube' ? 'border-indigo-500 bg-indigo-500/10 text-indigo-500' : 'border-slate-200 dark:border-slate-800'}`}
                >
                  YouTube লিংক
                </button>
                <button
                  type="button"
                  onClick={() => setEpisodeForm({ ...episodeForm, videoSource: 'upload' })}
                  className={`px-3 py-2 rounded-xl border ${episodeForm.videoSource === 'upload' ? 'border-indigo-500 bg-indigo-500/10 text-indigo-500' : 'border-slate-200 dark:border-slate-800'}`}
                >
                  ভিডিও আপলোড
                </button>
              </div>

              {episodeForm.videoSource === 'youtube' ? (
                <div className="flex gap-2">
                  <input
                    type="url"
                    required
                    placeholder="YouTube পর্ব লিংক"
                    value={episodeForm.youtubeUrl}
                    onChange={(e) => setEpisodeForm({ ...episodeForm, youtubeUrl: e.target.value })}
                    className="flex-1 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
                  />
                  <button
                    type="button"
                    onClick={() => parseYoutubeIntoForm('episode')}
                    className="px-3 py-2 rounded-xl bg-amber-500 text-slate-950 text-xs font-extrabold whitespace-nowrap"
                  >
                    অটো তথ্য
                  </button>
                </div>
              ) : (
                <label className="cursor-pointer px-3.5 py-2.5 rounded-xl border border-dashed border-indigo-400/50 text-xs font-bold flex items-center gap-2">
                  <Upload className="w-4 h-4 text-indigo-500" />
                  <span>
                    {uploadingEpVideo
                      ? `আপলোড হচ্ছে...${uploadProgress > 0 ? ` (${uploadProgress}%)` : ''}`
                      : episodeForm.storageUrl
                      ? 'পর্ব আপলোড সম্পন্ন'
                      : 'পর্বের ভিডিও আপলোড করুন'}
                  </span>
                  <input
                    type="file"
                    accept="video/mp4,video/webm,video/quicktime"
                    disabled={uploadingEpVideo}
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleVideoBinaryUpload(f, 'episode');
                    }}
                    className="hidden"
                  />
                </label>
              )}

              <div className="grid grid-cols-3 gap-2">
                <input
                  type="text"
                  required
                  placeholder="পর্বের শিরোনাম"
                  value={episodeForm.title}
                  onChange={(e) => setEpisodeForm({ ...episodeForm, title: e.target.value })}
                  className="col-span-2 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
                />
                <input
                  type="number"
                  min={1}
                  placeholder="পর্ব #"
                  value={episodeForm.episodeNumber}
                  onChange={(e) => setEpisodeForm({ ...episodeForm, episodeNumber: Number(e.target.value) })}
                  className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
                />
              </div>
              <input
                type="text"
                placeholder="দৈর্ঘ্য (যেমন: 15:20)"
                value={episodeForm.duration}
                onChange={(e) => setEpisodeForm({ ...episodeForm, duration: e.target.value })}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
              />
              <button
                type="submit"
                disabled={savingEpisode || uploadingEpVideo}
                className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-bold"
              >
                {savingEpisode ? 'যুক্ত হচ্ছে...' : 'পর্ব যুক্ত করুন'}
              </button>
            </form>
          </div>

          {/* Series Directory & Episodes List */}
          <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
            <h4 className="font-bold text-base">সংযুক্ত ওয়েব সিরিজ ও পর্বসমূহ</h4>
            {seriesList.length === 0 ? (
              <p className="text-sm text-slate-500">এখনো কোনো ওয়েব সিরিজ তৈরি হয়নি।</p>
            ) : (
              <div className="space-y-4">
                <div className="flex flex-wrap gap-2">
                  {seriesList.map((s) => (
                    <div
                      key={s.id}
                      className={`px-3.5 py-2 rounded-xl border text-xs font-bold flex items-center gap-2 ${
                        selectedSeriesId === s.id
                          ? 'border-amber-500 bg-amber-500/10 text-amber-500'
                          : 'border-slate-200 dark:border-slate-800'
                      }`}
                    >
                      <button type="button" onClick={() => setSelectedSeriesId(s.id)}>{s.title}</button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingSeriesId(s.id);
                          setSeriesForm({
                            title: s.title,
                            description: s.description,
                            coverImage: s.coverImage,
                            categoryId: s.categoryId,
                            subTopic: s.subTopic || '',
                            language: s.language,
                            publishStatus: s.publishStatus,
                            featuredStatus: s.featuredStatus,
                            trendingStatus: s.trendingStatus,
                          });
                        }}
                        title="Edit Series"
                      >
                        <Edit3 className="w-3.5 h-3.5 text-sky-500" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setPendingDelete({
                            kind: 'series',
                            id: s.id,
                            title: s.title,
                            itemTypeLabel: 'ওয়েব সিরিজ',
                            extraWarning: 'এই সিরিজের অধীনস্থ সকল পর্ব ও আপলোড করা ভিডিও ফাইল স্থায়ীভাবে মুছে যাবে।',
                          })
                        }
                        title="Delete Series"
                      >
                        <Trash2 className="w-3.5 h-3.5 text-rose-500" />
                      </button>
                    </div>
                  ))}
                </div>

                {selectedSeriesId && (
                  <div className="space-y-2">
                    <p className="text-xs font-bold text-slate-500">নির্বাচিত সিরিজের পর্বসমূহ ({selectedSeriesEpisodes.length})</p>
                    {selectedSeriesEpisodes.map((ep) => (
                      <div key={ep.id} className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs">
                        <div>
                          <p className="font-bold">পর্ব {ep.episodeNumber}: {ep.title}</p>
                          <p className="text-slate-500">{ep.duration} · {ep.publishStatus} · {ep.views || 0} ভিউ</p>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => updateEpisodeOrderOrStatus(ep, { episodeNumber: Math.max(1, ep.episodeNumber - 1) })}
                            className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700"
                            title="উপরে নিন"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => updateEpisodeOrderOrStatus(ep, { episodeNumber: ep.episodeNumber + 1 })}
                            className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700"
                            title="নিচে নিন"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              updateEpisodeOrderOrStatus(ep, {
                                publishStatus: ep.publishStatus === 'Published' ? 'Draft' : 'Published',
                              })
                            }
                            className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 font-bold"
                          >
                            {ep.publishStatus === 'Published' ? 'Unpublish' : 'Publish'}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setPendingDelete({
                                kind: 'episode',
                                id: ep.id,
                                title: `পর্ব ${ep.episodeNumber}: ${ep.title}`,
                                itemTypeLabel: 'সিরিজ পর্ব',
                              })
                            }
                            className="p-1.5 text-rose-500 hover:bg-rose-500/10 rounded-lg"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* SUBTAB 3: CATEGORIES & HERO FEATURED CONFIG */}
      {subTab === 'config' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Homepage Hero Featured Config */}
          <form onSubmit={handleSaveHeroConfig} className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
            <h3 className="font-extrabold text-base flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-indigo-500" /> হোমপেজ Hero Featured কনফিগারেশন
            </h3>
            <div>
              <label className="block text-xs font-semibold text-slate-500 mb-1">Hero প্রদর্শনের ধরন</label>
              <select
                value={heroForm.heroMode}
                onChange={(e) => setHeroForm({ ...heroForm, heroMode: e.target.value as any })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm font-bold"
              >
                <option value="default">ডিফল্ট থিম হিরো ("জ্ঞান অর্জনের নতুন এক জগতে স্বাগতম")</option>
                <option value="video">নির্দিষ্ট একটি ভিডিও স্পটলাইট করুন</option>
                <option value="series">নির্দিষ্ট একটি ওয়েব সিরিজ স্পটলাইট করুন</option>
              </select>
            </div>
            {heroForm.heroMode === 'video' && (
              <select
                value={heroForm.heroVideoId || ''}
                onChange={(e) => setHeroForm({ ...heroForm, heroVideoId: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
              >
                <option value="">-- ভিডিও নির্বাচন করুন --</option>
                {videos.map((v) => (
                  <option key={v.id} value={v.id}>{v.title}</option>
                ))}
              </select>
            )}
            {heroForm.heroMode === 'series' && (
              <select
                value={heroForm.heroSeriesId || ''}
                onChange={(e) => setHeroForm({ ...heroForm, heroSeriesId: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
              >
                <option value="">-- ওয়েব সিরিজ নির্বাচন করুন --</option>
                {seriesList.map((s) => (
                  <option key={s.id} value={s.id}>{s.title}</option>
                ))}
              </select>
            )}
            <input
              type="text"
              placeholder="কাস্টম হেডলাইন"
              value={heroForm.customHeadline || ''}
              onChange={(e) => setHeroForm({ ...heroForm, customHeadline: e.target.value })}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
            />
            <textarea
              rows={2}
              placeholder="কাস্টম সাবটাইটেল"
              value={heroForm.customSubtitle || ''}
              onChange={(e) => setHeroForm({ ...heroForm, customSubtitle: e.target.value })}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
            />
            <button
              type="submit"
              disabled={savingHero}
              className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-bold"
            >
              {savingHero ? 'সংরক্ষণ হচ্ছে...' : 'হিরো সেটিংস সংরক্ষণ করুন'}
            </button>
          </form>

          {/* Categories Management */}
          <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
            <form onSubmit={handleCreateCategory} className="space-y-3">
              <h3 className="font-extrabold text-base">নতুন ক্যাটাগরি তৈরি করুন</h3>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  required
                  placeholder="বাংলা নাম (যেমন: প্রোগ্রামিং)"
                  value={catForm.nameBn}
                  onChange={(e) => setCatForm({ ...catForm, nameBn: e.target.value })}
                  className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
                />
                <input
                  type="text"
                  placeholder="English Name"
                  value={catForm.nameEn}
                  onChange={(e) => setCatForm({ ...catForm, nameEn: e.target.value })}
                  className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
                />
              </div>
              <input
                type="text"
                placeholder="উপ-বিষয় (কমা দিয়ে লিখুন)"
                value={catForm.subTopics}
                onChange={(e) => setCatForm({ ...catForm, subTopics: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
              />
              <button type="submit" className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-bold">
                ক্যাটাগরি যোগ করুন
              </button>
            </form>

            <div className="space-y-2 max-h-72 overflow-y-auto pt-2 border-t border-slate-100 dark:border-slate-800">
              {categories.map((c) => (
                <div key={c.id} className="p-2.5 rounded-xl border border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
                  <div>
                    <p className="font-bold">{c.nameBn} · {c.nameEn}</p>
                    <p className="text-[11px] text-slate-500">{c.subTopics.length} টি উপ-বিষয়</p>
                  </div>
                  {c.id.startsWith('ent-custom-') && (
                    <button type="button" onClick={() => deleteCategory(c.id)} className="text-rose-500 p-1">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      <ConfirmDeleteModal
        open={Boolean(pendingDelete)}
        title={pendingDelete?.title || ''}
        itemTypeLabel={pendingDelete?.itemTypeLabel || ''}
        extraWarning={pendingDelete?.extraWarning}
        deleting={deletingTarget}
        onCancel={() => !deletingTarget && setPendingDelete(null)}
        onConfirm={handleConfirmDelete}
      />

      {/* Admin Internal Entertainment Video Preview Modal */}
      {previewVideo && (() => {
        const queue = previewVideo.playlistId
          ? videos
              .filter((v) => v.playlistId === previewVideo.playlistId)
              .sort((a, b) => (Number(a.playlistOrder) || 9999) - (Number(b.playlistOrder) || 9999))
          : videos;
        const curIdx = queue.findIndex((v) => v.id === previewVideo.id);
        const prevVid = curIdx > 0 ? queue[curIdx - 1] : null;
        const nextVid = curIdx >= 0 && curIdx < queue.length - 1 ? queue[curIdx + 1] : null;
        const showSidebar = queue.length > 1;

        return (
          <div className="fixed inset-0 z-50 bg-slate-950/90 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
            <div className={`w-full ${showSidebar ? 'max-w-6xl' : 'max-w-4xl'} rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden shadow-2xl my-auto`}>
              <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[11px] font-bold text-indigo-500 truncate">
                    {previewVideo.playlistTitle ? `${previewVideo.playlistTitle} · ` : ''}
                    {previewVideo.playlistOrder ? `#${previewVideo.playlistOrder} · ` : ''}
                    {previewVideo.categoryName || 'ভিডিও'}
                  </p>
                  <h3 className="text-sm sm:text-base font-extrabold truncate">{previewVideo.title}</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setPreviewVideo(null)}
                  className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
                  aria-label="বন্ধ করুন"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className={`grid grid-cols-1 ${showSidebar ? 'lg:grid-cols-12' : ''}`}>
                <div className={showSidebar ? 'lg:col-span-8 flex flex-col bg-black' : 'flex flex-col bg-black'}>
                  {previewVideo.videoSource === 'youtube' && previewVideo.youtubeVideoId ? (
                    <YouTubeInternalPlayer
                      key={previewVideo.youtubeVideoId}
                      videoId={previewVideo.youtubeVideoId}
                      title={previewVideo.title}
                      autoplay
                      hasPrev={Boolean(prevVid)}
                      hasNext={Boolean(nextVid)}
                      onPrev={() => prevVid && setPreviewVideo(prevVid)}
                      onNext={() => nextVid && setPreviewVideo(nextVid)}
                      onEnded={() => { if (nextVid) setPreviewVideo(nextVid); }}
                    />
                  ) : (
                    <video
                      key={previewVideo.storageUrl}
                      src={previewVideo.storageUrl}
                      controls
                      autoPlay
                      className="w-full aspect-video bg-black"
                      onEnded={() => { if (nextVid) setPreviewVideo(nextVid); }}
                    />
                  )}
                </div>
                {showSidebar && (
                  <div className="lg:col-span-4 border-t lg:border-t-0 lg:border-l border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/70 flex flex-col">
                    <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs font-extrabold">
                      <span className="truncate">{previewVideo.playlistTitle || 'ভিডিও তালিকা'}</span>
                      <span className="tabular-nums text-slate-500">{curIdx + 1}/{queue.length}</span>
                    </div>
                    <div className="p-2.5 space-y-2 max-h-[300px] lg:max-h-[460px] overflow-y-auto">
                      {queue.map((item, idx) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => setPreviewVideo(item)}
                          className={`w-full p-2 rounded-xl border text-left flex items-center gap-2.5 transition ${
                            item.id === previewVideo.id
                              ? 'border-indigo-500 bg-indigo-500/10'
                              : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-indigo-500/50'
                          }`}
                        >
                          <span className="w-6 text-center text-[11px] font-extrabold tabular-nums text-slate-400">
                            {item.playlistOrder || idx + 1}
                          </span>
                          {item.thumbnailUrl && isSafeUrl(item.thumbnailUrl) && (
                            <img
                              src={item.thumbnailUrl}
                              alt={item.title}
                              referrerPolicy="no-referrer"
                              className="w-20 aspect-video rounded-lg object-cover shrink-0 bg-slate-900"
                            />
                          )}
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-bold line-clamp-2">{item.title}</p>
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};
