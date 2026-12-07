import React, { useState, useEffect } from 'react';
import {
  User as UserIcon, BookOpen, Video, Award, CreditCard, Bell, Upload,
  Building, CheckCircle2, Plus, FileText, Sparkles, Shield, Newspaper, Trash2, Eye,
  Briefcase, Edit3, Archive, RotateCcw, ExternalLink
} from 'lucide-react';
import {
  User, Course, AcademicBook, OfflineBatch, Payment, AcademySettings, Post, VideoClass, YoutubePlaylistRecord,
  SkillCategoryGroup, SkillSubmission, CustomSkillRequest,
  EntertainmentVideo, EntertainmentSeries, EntertainmentEpisode,
  EntertainmentWatchHistory, EntertainmentBookmark
} from '../types';
import { Film, Play, Bookmark, Clock, PlayCircle, ListVideo, Search } from 'lucide-react';
import { DEFAULT_SKILL_CATEGORIES } from '../data/skillCategories';
import { isSafeUrl, readFileAsDataUrl } from '../utils/coverGenerator';
import { CharacterAvatarModal } from './CharacterAvatarModal';
import { ArticleEditorModal } from './ArticleEditorModal';
import { SkillSubmissionModal } from './SkillSubmissionModal';
import { syncUserProfileDirectToCloud } from '../utils/cloudSync';

interface StudentDashboardProps {
  user: User;
  authToken: string;
  courses: Course[];
  academicBooks: AcademicBook[];
  offlineBatches: OfflineBatch[];
  posts?: Post[];
  videoClasses?: VideoClass[];
  youtubePlaylists?: YoutubePlaylistRecord[];
  skillCategories?: SkillCategoryGroup[];
  entertainmentVideos?: EntertainmentVideo[];
  entertainmentSeries?: EntertainmentSeries[];
  entertainmentEpisodes?: EntertainmentEpisode[];
  academySettings: AcademySettings;
  onUserUpdated: (user: User) => void;
  onRefreshPublic: () => void;
  onOpenPortfolio?: (userId: string) => void;
  onSelectSkillWork?: (work: SkillSubmission) => void;
  onOpenVideoClass?: (vc: VideoClass) => void;
  onOpenVideoClassesView?: () => void;
  onOpenEntertainmentView?: () => void;
  onOpenEntertainmentItem?: (itemType: 'video' | 'series' | 'episode', itemId: string, seriesId?: string) => void;
  onNotify: (msg: string) => void;
}

export const StudentDashboard: React.FC<StudentDashboardProps> = ({
  user,
  authToken,
  courses,
  academicBooks,
  offlineBatches,
  posts = [],
  videoClasses = [],
  youtubePlaylists = [],
  skillCategories = [],
  entertainmentVideos = [],
  entertainmentSeries = [],
  entertainmentEpisodes = [],
  onUserUpdated,
  onRefreshPublic,
  onOpenPortfolio,
  onSelectSkillWork,
  onOpenVideoClass,
  onOpenVideoClassesView,
  onOpenEntertainmentView,
  onOpenEntertainmentItem,
  onNotify,
}) => {
  const [subTab, setSubTab] = useState<'profile' | 'skills' | 'video-classes' | 'entertainment' | 'courses' | 'books' | 'offline' | 'results' | 'articles' | 'payments' | 'teacher'>('profile');
  const [form, setForm] = useState<User>(user);
  const [bestSubjectsText, setBestSubjectsText] = useState((user.bestSubjects || []).join(', '));
  const [skillsText, setSkillsText] = useState((user.skills || []).join(', '));
  const [achievementsText, setAchievementsText] = useState((user.achievements || []).join(', '));
  const [teacherSubjects, setTeacherSubjects] = useState<string[]>(user.subjects || []);
  const [teacherSubjectDraft, setTeacherSubjectDraft] = useState('');
  const [myPayments, setMyPayments] = useState<Payment[]>([]);
  const [myResults, setMyResults] = useState<any[]>([]);
  const [myNotifications, setMyNotifications] = useState<any[]>([]);
  const [mySkillWorks, setMySkillWorks] = useState<SkillSubmission[]>([]);
  const [mySkillRequests, setMySkillRequests] = useState<CustomSkillRequest[]>([]);
  const [myWatchHistory, setMyWatchHistory] = useState<EntertainmentWatchHistory[]>([]);
  const [myBookmarks, setMyBookmarks] = useState<EntertainmentBookmark[]>([]);
  const [skillFilter, setSkillFilter] = useState<string>('all');
  const [studentVideoSearch, setStudentVideoSearch] = useState('');
  const [studentVideoPlaylistFilter, setStudentVideoPlaylistFilter] = useState<string>('all');
  const [skillModalOpen, setSkillModalOpen] = useState(false);
  const [editingSkillWork, setEditingSkillWork] = useState<SkillSubmission | null>(null);
  const [confirmDeleteWorkId, setConfirmDeleteWorkId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [showAvatarBuilder, setShowAvatarBuilder] = useState(false);
  const [articleModalOpen, setArticleModalOpen] = useState(false);
  const [articleInitialType, setArticleInitialType] = useState<'Article' | 'Blog'>('Article');

  // Teacher forms (only when user.role === 'Teacher')
  const [tCourse, setTCourse] = useState({ title: '', category: 'HSC', price: 0, duration: '', lessonsCount: 10, description: '' });
  const [tBook, setTBook] = useState({ title: '', subject: '', class: 'HSC', price: 0, description: '', cover: '', pdfData: '' });
  const [tPost, setTPost] = useState({ title: '', category: 'Study Guide', content: '' });

  useEffect(() => {
    setForm(user);
    setBestSubjectsText((user.bestSubjects || []).join(', '));
    setSkillsText((user.skills || []).join(', '));
    setAchievementsText((user.achievements || []).join(', '));
    setTeacherSubjects(user.subjects || []);
  }, [user]);

  useEffect(() => {
    fetchMyData();
  }, [authToken]);

  const fetchMyData = async () => {
    try {
      const [meRes, skillsRes, entRes] = await Promise.all([
        fetch('/api/me', { headers: { Authorization: `Bearer ${authToken}` } }),
        fetch('/api/skills/my', { headers: { Authorization: `Bearer ${authToken}` } }),
        fetch('/api/entertainment/my', { headers: { Authorization: `Bearer ${authToken}` } }),
      ]);
      const data = await meRes.json();
      if (data.success) {
        setMyPayments(data.payments || []);
        setMyResults(data.examResults || []);
        setMyNotifications(data.notifications || []);
      }
      const skillsJson = await skillsRes.json();
      if (skillsJson.success) {
        setMySkillWorks(skillsJson.submissions || []);
        setMySkillRequests(skillsJson.customRequests || []);
      }
      const entJson = await entRes.json();
      if (entJson.success) {
        setMyWatchHistory(entJson.watchHistory || []);
        setMyBookmarks(entJson.bookmarks || []);
      }
    } catch {
      // ignore
    }
  };

  const handleToggleArchiveSkillWork = async (work: SkillSubmission) => {
    const action = work.moderationStatus === 'Archived' ? 'restore' : 'archive';
    try {
      const res = await fetch(`/api/skills/${work.id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ action }),
      });
      const json = await res.json();
      if (json.success) {
        onNotify(action === 'archive' ? 'কাজটি আর্কাইভ করা হয়েছে।' : 'কাজটি পুনরায় সক্রিয় করা হয়েছে।');
        fetchMyData();
        onRefreshPublic();
      } else {
        onNotify(json.message || 'আপডেট করা যায়নি।');
      }
    } catch {
      onNotify('নেটওয়ার্ক ত্রুটি হয়েছে।');
    }
  };

  const handleDeleteSkillWork = async (workId: string) => {
    try {
      const res = await fetch(`/api/skills/${workId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${authToken}` },
      });
      const json = await res.json();
      if (json.success) {
        setConfirmDeleteWorkId(null);
        onNotify('কাজটি স্থায়ীভাবে মুছে ফেলা হয়েছে।');
        fetchMyData();
        onRefreshPublic();
      } else {
        onNotify(json.message || 'মোছা সম্ভব হয়নি।');
      }
    } catch {
      onNotify('নেটওয়ার্ক ত্রুটি হয়েছে।');
    }
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 3 * 1024 * 1024) {
      onNotify('ছবির সাইজ ৩ মেগাবাইটের কম হতে হবে।');
      return;
    }
    const dataUrl = await readFileAsDataUrl(file);
    setForm((prev) => ({ ...prev, avatar: dataUrl }));
    onNotify('নতুন প্রোফাইল ছবি লোড হয়েছে! সংরক্ষণ করতে নিচের বাটনে ক্লিক করুন।');
  };

  const handleCoverUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 4 * 1024 * 1024) {
      onNotify('কাভার ছবির সাইজ ৪ মেগাবাইটের কম হতে হবে।');
      return;
    }
    const dataUrl = await readFileAsDataUrl(file);
    setForm((prev) => ({ ...prev, coverPhoto: dataUrl }));
    onNotify('নতুন কাভার ফটো লোড হয়েছে! সংরক্ষণ করতে নিচের বাটনে ক্লিক করুন।');
  };

  const handleApplyCharacter = async (result: { avatar?: string; coverPhoto?: string }) => {
    const nextForm = {
      ...form,
      ...(result.avatar ? { avatar: result.avatar } : {}),
      ...(result.coverPhoto ? { coverPhoto: result.coverPhoto } : {}),
    };
    setForm(nextForm);
    setShowAvatarBuilder(false);
    // Persist directly so students see it saved immediately without extra clicks!
    try {
      const res = await fetch('/api/me', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          ...(result.avatar ? { avatar: result.avatar } : {}),
          ...(result.coverPhoto ? { coverPhoto: result.coverPhoto } : {}),
        }),
      });
      const data = await res.json();
      if (data.success) {
        if (data.user) {
          localStorage.setItem('et_current_user', JSON.stringify(data.user));
          await syncUserProfileDirectToCloud(data.user);
        }
        onUserUpdated(data.user);
        onRefreshPublic();
        onNotify('আপনার ক্যারেক্টার প্রোফাইল ও কাভার সংরক্ষণ করা হয়েছে!');
      } else {
        onNotify('ক্যারেক্টার প্রিভিউ হয়েছে! সংরক্ষণ করতে নিচের "প্রোফাইল সংরক্ষণ করুন" বাটনে ক্লিক করুন।');
      }
    } catch {
      onNotify('ক্যারেক্টার প্রিভিউ হয়েছে! সংরক্ষণ করতে নিচের "প্রোফাইল সংরক্ষণ করুন" বাটনে ক্লিক করুন।');
    }
  };

  const handleDeleteMyPost = async (postId: string) => {
    try {
      const res = await fetch(`/api/posts/${postId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${authToken}` },
      });
      const data = await res.json();
      if (data.success) {
        onNotify('আপনার লেখাটি মুছে ফেলা হয়েছে।');
        onRefreshPublic();
      } else {
        onNotify(data.message || 'মোছা সম্ভব হয়নি।');
      }
    } catch {
      onNotify('নেটওয়ার্ক ত্রুটি হয়েছে।');
    }
  };

  const addDashboardTeacherSubject = (raw?: string) => {
    const source = raw !== undefined ? raw : teacherSubjectDraft;
    const parts = source
      .split(/[,।\n]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (parts.length === 0) return;
    setTeacherSubjects((prev) => Array.from(new Set([...prev, ...parts])));
    if (raw === undefined) setTeacherSubjectDraft('');
  };

  const removeDashboardTeacherSubject = (subj: string) => {
    setTeacherSubjects((prev) => prev.filter((s) => s !== subj));
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const draftTeacherExtras = teacherSubjectDraft
        .split(/[,।\n]+/)
        .map((s) => s.trim())
        .filter(Boolean);
      const finalTeacherSubjects = Array.from(new Set([...teacherSubjects, ...draftTeacherExtras]));
      const payload = {
        ...form,
        bestSubjects: bestSubjectsText.split(',').map((s) => s.trim()).filter(Boolean),
        skills: skillsText.split(',').map((s) => s.trim()).filter(Boolean),
        achievements: achievementsText.split(',').map((s) => s.trim()).filter(Boolean),
        ...(user.role === 'Teacher' ? { subjects: finalTeacherSubjects } : {}),
      };
      const res = await fetch('/api/me', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (data.success) {
        setTeacherSubjectDraft('');
        if (Array.isArray(data.user?.subjects)) {
          setTeacherSubjects(data.user.subjects);
        }
        if (data.user) {
          localStorage.setItem('et_current_user', JSON.stringify(data.user));
          await syncUserProfileDirectToCloud(data.user);
        }
        onUserUpdated(data.user);
        onRefreshPublic();
        onNotify('প্রোফাইল তথ্য সফলভাবে সংরক্ষণ করা হয়েছে!');
      } else {
        onNotify(data.message || 'প্রোফাইল আপডেট ব্যর্থ হয়েছে।');
      }
    } catch {
      onNotify('নেটওয়ার্ক ত্রুটি হয়েছে।');
    } finally {
      setSaving(false);
    }
  };

  const createTeacherCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/teacher/courses', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
      body: JSON.stringify(tCourse),
    });
    const data = await res.json();
    if (data.success) {
      onNotify('কোর্সটি অ্যাডমিন অনুমোদনের জন্য পাঠানো হয়েছে!');
      setTCourse({ title: '', category: 'HSC', price: 0, duration: '', lessonsCount: 10, description: '' });
      onRefreshPublic();
    }
  };

  const createTeacherBook = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/teacher/books', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
      body: JSON.stringify(tBook),
    });
    const data = await res.json();
    if (data.success) {
      onNotify('বই/PDF অ্যাডমিন অনুমোদনের জন্য জমা হয়েছে!');
      setTBook({ title: '', subject: '', class: 'HSC', price: 0, description: '', cover: '', pdfData: '' });
      onRefreshPublic();
    }
  };

  const createTeacherPost = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/teacher/posts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
      body: JSON.stringify(tPost),
    });
    const data = await res.json();
    if (data.success) {
      onNotify('প্রবন্ধ প্রকাশিত হয়েছে!');
      setTPost({ title: '', category: 'Study Guide', content: '' });
      onRefreshPublic();
    }
  };

  const myEnrolledCourses = courses.filter((c) => user.enrolledCourses?.includes(c.id));
  const myPurchasedBooks = academicBooks.filter((b) => user.purchasedBooks?.includes(b.id) || b.isFree);
  const myBatches = offlineBatches.filter((b) => user.enrolledBatches?.includes(b.id));
  const myPosts = posts.filter((p) => p.authorId === user.id);

  return (
    <div className="space-y-8">
      {/* Header Card with Reference-style Cover Photo */}
      <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        {form.coverPhoto && isSafeUrl(form.coverPhoto) ? (
          <div className="h-36 sm:h-48 w-full bg-slate-900 relative overflow-hidden">
            <img src={form.coverPhoto} alt="Profile Cover" className="w-full h-full object-cover" />
            <button
              type="button"
              onClick={() => setShowAvatarBuilder(true)}
              className="absolute bottom-3 right-3 px-3 py-1.5 rounded-xl bg-slate-950/75 text-white text-[11px] font-bold backdrop-blur-sm hover:bg-slate-900 inline-flex items-center gap-1.5"
            >
              <Sparkles className="w-3.5 h-3.5 text-amber-400" />
              <span>ক্যারেক্টার কাভার বদলান</span>
            </button>
          </div>
        ) : (
          <div className="h-24 sm:h-32 w-full bg-gradient-to-r from-sky-600 via-indigo-600 to-slate-900 relative flex items-end justify-end p-3">
            <button
              type="button"
              onClick={() => setShowAvatarBuilder(true)}
              className="px-3 py-1.5 rounded-xl bg-white/15 text-white text-[11px] font-bold backdrop-blur-sm hover:bg-white/25 inline-flex items-center gap-1.5"
            >
              <Sparkles className="w-3.5 h-3.5 text-amber-300" />
              <span>ক্যারেক্টার কাভার যোগ করুন</span>
            </button>
          </div>
        )}
        <div className="p-6 sm:p-8 flex flex-col sm:flex-row items-center gap-6 -mt-12 sm:-mt-14 relative">
          <div className="w-24 h-24 rounded-3xl overflow-hidden bg-slate-100 dark:bg-slate-800 border-4 border-white dark:border-slate-900 shadow-lg shrink-0 flex items-center justify-center">
            {form.avatar && isSafeUrl(form.avatar) ? (
              <img src={form.avatar} alt={form.name} className="w-full h-full object-cover" />
            ) : (
              <UserIcon className="w-10 h-10 text-slate-400" />
            )}
          </div>
          <div className="space-y-1.5 text-center sm:text-left flex-1 min-w-0 w-full sm:pt-8">
            <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white break-words">{user.name}</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {user.role === 'Teacher' ? 'অনুমোদিত শিক্ষক' : 'শিক্ষার্থী'} · {user.classLevel} · {user.department}
            </p>
            <p className="text-xs text-sky-600 dark:text-sky-400 font-semibold break-all">
              {user.institution || 'শিক্ষাপ্রতিষ্ঠান যুক্ত করুন'} {user.email ? `· ${user.email}` : ''}
            </p>
          </div>
          <div className="sm:pt-8 shrink-0">
            <button
              type="button"
              onClick={() => {
                setArticleInitialType('Article');
                setArticleModalOpen(true);
              }}
              className="px-4 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold inline-flex items-center gap-2 shadow-sm"
            >
              <Newspaper className="w-4 h-4" />
              <span>আর্টিকেল / ব্লগ লিখুন</span>
            </button>
          </div>
        </div>
      </div>

      {/* Sub Navigation Tabs */}
      <div className="flex overflow-x-auto sm:flex-wrap gap-2 pb-1 no-scrollbar -mx-1 px-1">
        {[
          { id: 'profile', label: 'আমার প্রোফাইল ও তথ্য', icon: UserIcon },
          { id: 'skills', label: `আমার দক্ষতা ও কাজ (${mySkillWorks.length})`, icon: Briefcase },
          { id: 'video-classes', label: `ভিডিও ক্লাস (${videoClasses.length})`, icon: PlayCircle },
          { id: 'entertainment', label: `জ্ঞান ও বিনোদন (${entertainmentVideos.length + entertainmentSeries.length})`, icon: Film },
          { id: 'courses', label: `আমার কোর্স (${myEnrolledCourses.length})`, icon: Video },
          { id: 'books', label: `আমার বই (${myPurchasedBooks.length})`, icon: BookOpen },
          { id: 'offline', label: `অফলাইন ব্যাচ (${myBatches.length})`, icon: Building },
          { id: 'results', label: `পরীক্ষার ফলাফল (${myResults.length})`, icon: Award },
          { id: 'articles', label: `আমার আর্টিকেল ও ব্লগ (${myPosts.length})`, icon: Newspaper },
          { id: 'payments', label: `পেমেন্ট ও নোটিশ`, icon: CreditCard },
          ...(user.role === 'Teacher' ? [{ id: 'teacher', label: 'শিক্ষক ওয়ার্কস্পেস', icon: Sparkles }] : []),
        ].map((item) => (
          <button
            key={item.id}
            onClick={() => setSubTab(item.id as any)}
            className={`px-3.5 sm:px-4 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2 transition whitespace-nowrap shrink-0 ${
              subTab === item.id
                ? 'bg-sky-600 text-white shadow-sm'
                : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
            }`}
          >
            <item.icon className="w-4 h-4 shrink-0" />
            <span>{item.label}</span>
          </button>
        ))}
      </div>

      {/* PROFILE & BIOGRAPHY EDITOR */}
      {subTab === 'profile' && (
        <form onSubmit={handleSaveProfile} className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-4">
            <div>
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">ব্যক্তিগত প্রোফাইল সংশোধন</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">নিজের ছবি আপলোড না করতে চাইলে চমৎকার অ্যানিমেশন ক্যারেক্টার তৈরি করুন</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setShowAvatarBuilder(true)}
                className="px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-extrabold inline-flex items-center gap-2 transition"
              >
                <Sparkles className="w-4 h-4" />
                <span>নিজের ক্যারেক্টার তৈরি করুন (কার্টুন অবতার)</span>
              </button>
              <label className="cursor-pointer px-4 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold inline-flex items-center gap-2 transition">
                <Upload className="w-4 h-4" />
                <span>নতুন ছবি আপলোড</span>
                <input type="file" accept="image/*" onChange={handlePhotoUpload} className="hidden" />
              </label>
              <label className="cursor-pointer px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 hover:border-sky-500 text-xs font-bold inline-flex items-center gap-2 transition">
                <Upload className="w-4 h-4 text-sky-500" />
                <span>কাভার ফটো আপলোড</span>
                <input type="file" accept="image/*" onChange={handleCoverUpload} className="hidden" />
              </label>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">পূর্ণ নাম</label>
              <input
                type="text"
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">পিতার নাম</label>
              <input
                type="text"
                value={form.fatherName || ''}
                onChange={(e) => setForm({ ...form, fatherName: e.target.value })}
                placeholder="পিতার পূর্ণ নাম"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">মাতার নাম</label>
              <input
                type="text"
                value={form.motherName || ''}
                onChange={(e) => setForm({ ...form, motherName: e.target.value })}
                placeholder="মাতার পূর্ণ নাম"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">মোবাইল নম্বর</label>
              <input
                type="tel"
                value={form.mobile || ''}
                onChange={(e) => setForm({ ...form, mobile: e.target.value })}
                placeholder="01XXXXXXXXX"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">জিমেইল / ইমেইল</label>
              <input
                type="email"
                value={form.email || ''}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">শিক্ষাপ্রতিষ্ঠান</label>
              <input
                type="text"
                value={form.institution || ''}
                onChange={(e) => setForm({ ...form, institution: e.target.value })}
                placeholder="স্কুল / কলেজ / মাদ্রাসা"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">বিভাগ (Department)</label>
              <select
                value={form.department || 'Science'}
                onChange={(e) => setForm({ ...form, department: e.target.value as any })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm font-semibold"
              >
                <option value="Science">বিজ্ঞান (Science)</option>
                <option value="Arts">মানবিক (Arts)</option>
                <option value="Commerce">ব্যবসায় শিক্ষা (Business Studies)</option>
                <option value="Humanities">হিউম্যানিটিজ / মাদ্রাসা</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">কোন ক্লাসে পড়াশোনা করছেন</label>
              <input
                type="text"
                value={form.classLevel || ''}
                onChange={(e) => setForm({ ...form, classLevel: e.target.value })}
                placeholder="যেমন: SSC 2026 / HSC 2026 / Alim"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">শিক্ষা বোর্ড ও সেশন</label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={form.board || ''}
                  onChange={(e) => setForm({ ...form, board: e.target.value })}
                  placeholder="Dhaka"
                  className="w-1/2 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
                />
                <input
                  type="text"
                  value={form.session || ''}
                  onChange={(e) => setForm({ ...form, session: e.target.value })}
                  placeholder="2026"
                  className="w-1/2 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">ভবিষ্যৎ স্বপ্ন ও লক্ষ্য</label>
              <input
                type="text"
                value={form.dreams || ''}
                onChange={(e) => setForm({ ...form, dreams: e.target.value })}
                placeholder="যেমন: ডাক্তার / ইঞ্জিনিয়ার / শিক্ষক / প্রোগ্রামার"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
              />
            </div>
            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">ঠিকানা (ঐচ্ছিক)</label>
              <input
                type="text"
                value={form.address || ''}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
                placeholder="আপনার বর্তমান ঠিকানা"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
              />
            </div>
            {user.role === 'Teacher' && (
              <>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">শিক্ষক পদবি (Designation)</label>
                  <input
                    type="text"
                    value={form.designation || ''}
                    onChange={(e) => setForm({ ...form, designation: e.target.value })}
                    placeholder="যেমন: সিনিয়র লেকচারার / শিক্ষক"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
                  />
                </div>
                <div className="md:col-span-2 p-4 rounded-2xl border border-indigo-500/30 bg-indigo-500/5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-xs font-extrabold text-indigo-700 dark:text-indigo-300">
                      টিচার কী পড়ান (একের অধিক সাবজেক্ট যোগ করতে পারবেন)
                    </label>
                    <span className="text-[11px] font-bold text-slate-500 tabular-nums">
                      {teacherSubjects.length} টি সংরক্ষিত
                    </span>
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={teacherSubjectDraft}
                      onChange={(e) => setTeacherSubjectDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          addDashboardTeacherSubject();
                        }
                      }}
                      placeholder="নতুন বিষয়ের নাম লিখুন (কমা দিয়ে একাধিক লেখা যাবে)..."
                      className="flex-1 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-sm"
                    />
                    <button
                      type="button"
                      onClick={() => addDashboardTeacherSubject()}
                      className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold inline-flex items-center gap-1 shrink-0"
                    >
                      <Plus className="w-4 h-4" /> যোগ করুন
                    </button>
                  </div>
                  {teacherSubjects.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {teacherSubjects.map((subj) => (
                        <span
                          key={subj}
                          className="px-2.5 py-1 rounded-lg bg-indigo-600/15 border border-indigo-500/30 text-indigo-700 dark:text-indigo-300 text-xs font-bold inline-flex items-center gap-1.5"
                        >
                          <span>{subj}</span>
                          <button
                            type="button"
                            onClick={() => removeDashboardTeacherSubject(subj)}
                            className="hover:text-rose-500"
                            aria-label={`${subj} সরান`}
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}
            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">যেসব বিষয়ে ভালো পারেন (কমা দিয়ে লিখুন)</label>
              <input
                type="text"
                value={bestSubjectsText}
                onChange={(e) => setBestSubjectsText(e.target.value)}
                placeholder="যেমন: গণিত, পদার্থবিজ্ঞান, ইংরেজি, বাংলা"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
              />
            </div>
            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">প্রিয় দক্ষতা ও প্রতিভা (কমা দিয়ে লিখুন)</label>
              <input
                type="text"
                value={skillsText}
                onChange={(e) => setSkillsText(e.target.value)}
                placeholder="যেমন: প্রোগ্রামিং, বিতর্ক, কবিতা লেখা, আবৃত্তি"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
              />
            </div>
            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">অ্যাকাডেমিক অর্জন ও পুরস্কার (কমা দিয়ে লিখুন)</label>
              <input
                type="text"
                value={achievementsText}
                onChange={(e) => setAchievementsText(e.target.value)}
                placeholder="যেমন: SSC GPA 5.00, গণিত অলিম্পিয়াড"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
              />
            </div>
            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">নিজের সম্পর্কে সংক্ষিপ্ত পরিচিতি (Bio)</label>
              <textarea
                rows={3}
                value={form.bio || ''}
                onChange={(e) => setForm({ ...form, bio: e.target.value })}
                placeholder="আপনার শিক্ষাজীবন, শখ ও আগ্রহ সম্পর্কে লিখুন..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
              />
            </div>
          </div>

          {/* Privacy Settings */}
          <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3">
            <h4 className="text-sm font-bold flex items-center gap-2 text-slate-900 dark:text-white">
              <Shield className="w-4 h-4 text-sky-500" /> প্রাইভেসি সেটিংস (কোন তথ্য পাবলিক থাকবে তা বেছে নিন)
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs text-slate-600 dark:text-slate-300">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.privacy?.showProfilePublicly ?? true}
                  onChange={(e) => setForm({ ...form, privacy: { ...form.privacy, showProfilePublicly: e.target.checked } })}
                />
                <span>'আমাদের শিক্ষার্থীরা' পাতায় প্রোফাইল দেখান</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.privacy?.showAvatarPublicly ?? true}
                  onChange={(e) => setForm({ ...form, privacy: { ...form.privacy, showAvatarPublicly: e.target.checked } })}
                />
                <span>পাবলিক প্রোফাইলে ছবি দেখান (অভিভাবকের সম্মতিসহ)</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.privacy?.showInstitution ?? true}
                  onChange={(e) => setForm({ ...form, privacy: { ...form.privacy, showInstitution: e.target.checked } })}
                />
                <span>শিক্ষাপ্রতিষ্ঠানের নাম প্রদর্শন করুন</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.privacy?.showAchievements ?? true}
                  onChange={(e) => setForm({ ...form, privacy: { ...form.privacy, showAchievements: e.target.checked } })}
                />
                <span>অর্জন ও স্বপ্ন প্রদর্শন করুন</span>
              </label>
            </div>
            <p className="text-[11px] text-slate-500">আপনার মোবাইল নম্বর, ইমেইল এবং বাসার ঠিকানা কখনোই পাবলিকলি প্রকাশ করা হয় না।</p>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="px-6 py-3 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-bold text-sm transition inline-flex items-center gap-2"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>{saving ? 'সংরক্ষণ হচ্ছে...' : 'প্রোফাইল সংরক্ষণ করুন'}</span>
          </button>
        </form>
      )}

      {/* MY SKILLS & PORTFOLIO TAB */}
      {subTab === 'skills' && (() => {
        const filteredWorks = mySkillWorks.filter((w) => {
          if (skillFilter === 'all') return true;
          if (skillFilter === 'skills') return w.workType === 'ফ্রিল্যান্সিং' || w.workType === 'পেশাগত কাজ' || w.moderationStatus === 'Draft';
          if (skillFilter === 'services') return w.workType === 'সার্ভিস প্রদান' || Boolean(w.serviceDetails);
          if (skillFilter === 'products') return w.workType === 'পণ্য বিক্রি' || w.workType === 'ডিজিটাল পণ্য';
          if (skillFilter === 'business') return w.categoryGroupId === 'cat-O' || w.workType === 'ব্যবসায়িক উদ্যোগ';
          if (skillFilter === 'books') return w.workType === 'বই প্রকাশ' || Boolean(w.bookDetails);
          if (skillFilter === 'blogs') return w.workType === 'লেখালেখি' || Boolean(w.writingDetails);
          if (skillFilter === 'projects') return w.workType === 'প্রজেক্ট' || Boolean(w.projectDetails);
          if (skillFilter === 'creative') return Boolean(w.designMediaDetails) || ['cat-A', 'cat-B', 'cat-C', 'cat-E'].includes(w.categoryGroupId);
          if (skillFilter === 'other') return w.workType === 'অন্যান্য';
          return true;
        });

        const serviceProductBusinessCount = mySkillWorks.filter(
          (w) =>
            w.workType === 'সার্ভিস প্রদান' ||
            w.workType === 'পণ্য বিক্রি' ||
            w.workType === 'ডিজিটাল পণ্য' ||
            w.workType === 'ব্যবসায়িক উদ্যোগ'
        ).length;
        const creativeTechBooksCount = mySkillWorks.filter(
          (w) =>
            w.workType === 'বই প্রকাশ' ||
            w.workType === 'লেখালেখি' ||
            w.workType === 'প্রজেক্ট' ||
            Boolean(w.designMediaDetails)
        ).length;

        const statusLabelMap: Record<string, { text: string; cls: string }> = {
          Approved: { text: 'অনুমোদিত', cls: 'text-emerald-600 dark:text-emerald-400' },
          Pending: { text: 'অ্যাডমিন অনুমোদনের অপেক্ষায়', cls: 'text-amber-600 dark:text-amber-400' },
          Rejected: { text: 'সংশোধন প্রয়োজন / প্রত্যাখ্যাত', cls: 'text-rose-600 dark:text-rose-400' },
          Draft: { text: 'খসড়া (Draft)', cls: 'text-slate-500 dark:text-slate-400' },
          Archived: { text: 'আর্কাইভ করা', cls: 'text-slate-500 dark:text-slate-400' },
        };

        return (
          <div className="space-y-6">
            <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">আমার দক্ষতা, উদ্যোগ ও ডিজিটাল পোর্টফোলিও</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  তোমার সার্ভিস, পণ্য, ব্যবসা, বই, প্রজেক্ট ও সৃজনশীল কাজ এক জায়গায় সাজিয়ে রাখো
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setEditingSkillWork(null);
                    setSkillModalOpen(true);
                  }}
                  className="px-4 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold inline-flex items-center gap-1.5 min-h-[40px]"
                >
                  <Plus className="w-4 h-4" /> নতুন কাজ প্রকাশ করুন
                </button>
                {onOpenPortfolio && (
                  <button
                    type="button"
                    onClick={() => onOpenPortfolio(user.id)}
                    className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-sky-500 text-xs font-bold inline-flex items-center gap-1.5 min-h-[40px]"
                  >
                    <ExternalLink className="w-4 h-4 text-sky-500" /> আমার পোর্টফোলিও দেখুন
                  </button>
                )}
              </div>
            </div>

            {/* Summary Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
                <p className="text-2xl font-extrabold tabular-nums text-sky-600 dark:text-sky-400">{mySkillWorks.length}</p>
                <p className="text-xs text-slate-500 mt-1">মোট প্রকাশিত ও খসড়া কাজ</p>
              </div>
              <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
                <p className="text-2xl font-extrabold tabular-nums text-emerald-600 dark:text-emerald-400">{serviceProductBusinessCount}</p>
                <p className="text-xs text-slate-500 mt-1">সার্ভিস / পণ্য / ব্যবসা</p>
              </div>
              <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
                <p className="text-2xl font-extrabold tabular-nums text-amber-600 dark:text-amber-400">{creativeTechBooksCount}</p>
                <p className="text-xs text-slate-500 mt-1">বই / লেখা / প্রজেক্ট</p>
              </div>
              <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
                <p className="text-2xl font-extrabold tabular-nums text-slate-900 dark:text-white">
                  {(user.skills?.length || 0) + (user.achievements?.length || 0)}
                </p>
                <p className="text-xs text-slate-500 mt-1">দক্ষতা ও অর্জন</p>
              </div>
            </div>

            {/* Filter Tabs */}
            <div className="flex flex-wrap gap-2">
              {[
                { id: 'all', label: 'All Works' },
                { id: 'skills', label: 'My Skills' },
                { id: 'services', label: 'Services' },
                { id: 'products', label: 'Products' },
                { id: 'business', label: 'Business' },
                { id: 'books', label: 'Books' },
                { id: 'blogs', label: 'Blogs & Articles' },
                { id: 'projects', label: 'Programming Projects' },
                { id: 'creative', label: 'Creative Works' },
                { id: 'other', label: 'Other Works' },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setSkillFilter(tab.id)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold transition min-h-[40px] ${
                    skillFilter === tab.id
                      ? 'bg-slate-900 dark:bg-sky-600 text-white'
                      : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:border-sky-500'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* Works List */}
            {filteredWorks.length === 0 ? (
              <div className="rounded-3xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-10 text-center space-y-3">
                <Briefcase className="w-9 h-9 text-slate-400 mx-auto" />
                <p className="text-sm font-bold text-slate-800 dark:text-slate-200">এই ক্যাটাগরিতে এখনো কোনো কাজ যুক্ত করা হয়নি</p>
                <p className="text-xs text-slate-500 max-w-md mx-auto">
                  "নতুন কাজ প্রকাশ করুন" বাটনে ক্লিক করে আপনার সার্ভিস, ব্যবসা, বই, প্রজেক্ট বা সৃজনশীল কাজ যুক্ত করুন।
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {filteredWorks.map((w) => {
                  const st = statusLabelMap[w.moderationStatus] || { text: w.moderationStatus, cls: 'text-slate-500' };
                  return (
                    <div key={w.id} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden flex flex-col justify-between">
                      <div>
                        {w.coverImage && isSafeUrl(w.coverImage) && (
                          <div className="aspect-video bg-slate-100 dark:bg-slate-950 overflow-hidden">
                            <img src={w.coverImage} alt={w.title} className="w-full h-full object-cover" />
                          </div>
                        )}
                        <div className="p-5 space-y-2">
                          <div className="flex items-center justify-between gap-2 text-[11px]">
                            <span className="font-bold text-sky-600 dark:text-sky-400">
                              {w.workType} · {w.specificSkill}
                            </span>
                            <span className={`font-bold ${st.cls}`}>{st.text}</span>
                          </div>
                          <h4 className="font-extrabold text-base text-slate-900 dark:text-white">{w.title}</h4>
                          <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2 leading-relaxed">{w.description}</p>
                          <div className="text-[11px] text-slate-500 flex items-center gap-3 pt-1">
                            <span>অবস্থা: {w.workStatus}</span>
                            <span>·</span>
                            <span className="inline-flex items-center gap-1"><Eye className="w-3.5 h-3.5" /> {w.views || 0} ভিউ</span>
                          </div>
                          {w.moderationNote && (
                            <p className="text-[11px] text-rose-600 dark:text-rose-400 bg-rose-500/10 rounded-xl p-2.5">
                              মডারেশন নোট: {w.moderationNote}
                            </p>
                          )}
                        </div>
                      </div>
                      <div className="px-5 py-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingSkillWork(w);
                              setSkillModalOpen(true);
                            }}
                            className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-sky-500 font-bold inline-flex items-center gap-1 min-h-[36px]"
                          >
                            <Edit3 className="w-3.5 h-3.5 text-sky-500" /> সম্পাদনা
                          </button>
                          <button
                            type="button"
                            onClick={() => handleToggleArchiveSkillWork(w)}
                            className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-amber-500 font-bold inline-flex items-center gap-1 min-h-[36px]"
                          >
                            {w.moderationStatus === 'Archived' ? (
                              <><RotateCcw className="w-3.5 h-3.5 text-emerald-500" /> সক্রিয় করুন</>
                            ) : (
                              <><Archive className="w-3.5 h-3.5 text-amber-500" /> আর্কাইভ</>
                            )}
                          </button>
                          {onSelectSkillWork && (
                            <button
                              type="button"
                              onClick={() => onSelectSkillWork(w)}
                              className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-sky-500 font-bold inline-flex items-center gap-1 min-h-[36px]"
                            >
                              <Eye className="w-3.5 h-3.5" /> দেখুন
                            </button>
                          )}
                        </div>
                        {confirmDeleteWorkId === w.id ? (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleDeleteSkillWork(w.id)}
                              className="px-2.5 py-1.5 rounded-lg bg-rose-600 text-white font-bold"
                            >
                              নিশ্চিত মুছুন
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteWorkId(null)}
                              className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 font-semibold"
                            >
                              বাতিল
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteWorkId(w.id)}
                            className="text-rose-500 hover:underline font-bold inline-flex items-center gap-1"
                          >
                            <Trash2 className="w-3.5 h-3.5" /> মুছুন
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Custom Skill Requests Status */}
            {mySkillRequests.length > 0 && (
              <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-3">
                <h4 className="font-bold text-sm">নতুন দক্ষতা বা ক্যাটাগরির আবেদনসমূহ</h4>
                <div className="space-y-2">
                  {mySkillRequests.map((req) => (
                    <div key={req.id} className="p-3 rounded-xl border border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
                      <div>
                        <p className="font-bold">{req.skillName}</p>
                        {req.reason && <p className="text-slate-500">{req.reason}</p>}
                      </div>
                      <span className={`font-bold ${
                        req.status === 'Approved' ? 'text-emerald-600' : req.status === 'Rejected' ? 'text-rose-600' : 'text-amber-600'
                      }`}>
                        {req.status === 'Approved' ? 'অনুমোদিত' : req.status === 'Rejected' ? 'বাতিল' : 'অপেক্ষমাণ'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        );
      })()}

      {/* IMPORTANT VIDEO CLASSES & PLAYLISTS FOR STUDENT */}
      {subTab === 'video-classes' && (() => {
        const plMap = new Map<string, { id: string; title: string; thumbnail: string; videos: VideoClass[] }>();
        videoClasses.forEach((vc) => {
          if (!vc.playlistId) return;
          const existing = plMap.get(vc.playlistId);
          if (existing) {
            existing.videos.push(vc);
          } else {
            plMap.set(vc.playlistId, {
              id: vc.playlistId,
              title: vc.playlistTitle || 'YouTube প্লেলিস্ট',
              thumbnail: vc.thumbnail || `https://img.youtube.com/vi/${vc.videoId}/hqdefault.jpg`,
              videos: [vc],
            });
          }
        });
        youtubePlaylists
          .filter((p) => p.targetSection === 'video-classes')
          .forEach((p) => {
            const existing = plMap.get(p.playlistId);
            if (existing) {
              if (p.title) existing.title = p.title;
              if (p.thumbnail) existing.thumbnail = p.thumbnail;
            }
          });
        const playlists = Array.from(plMap.values()).map((pl) => ({
          ...pl,
          videos: [...pl.videos].sort((a, b) => (Number(a.playlistOrder) || 9999) - (Number(b.playlistOrder) || 9999)),
        }));
        const singleCount = videoClasses.filter((v) => !v.playlistId).length;
        const q = studentVideoSearch.trim().toLowerCase();
        const filteredList = videoClasses
          .filter((vc) => {
            const matchPl =
              studentVideoPlaylistFilter === 'all' ||
              (studentVideoPlaylistFilter === 'single' ? !vc.playlistId : vc.playlistId === studentVideoPlaylistFilter);
            if (!matchPl) return false;
            if (!q) return true;
            return (
              vc.title.toLowerCase().includes(q) ||
              (vc.subject && vc.subject.toLowerCase().includes(q)) ||
              (vc.instructor && vc.instructor.toLowerCase().includes(q)) ||
              (vc.playlistTitle && vc.playlistTitle.toLowerCase().includes(q))
            );
          })
          .sort((a, b) => {
            if (a.playlistId && a.playlistId === b.playlistId) {
              return (Number(a.playlistOrder) || 9999) - (Number(b.playlistOrder) || 9999);
            }
            return 0;
          });

        return (
          <div className="space-y-6">
            <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h3 className="text-lg font-extrabold flex items-center gap-2">
                    <PlayCircle className="w-5 h-5 text-rose-500" /> গুরুত্বপূর্ণ ভিডিও ক্লাস ও প্লেলিস্ট ({videoClasses.length})
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    সরাসরি ওয়েবসাইটের নিজস্ব প্লেয়ার থেকেই সকল ভিডিও ক্লাস ও প্লেলিস্ট দেখুন
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative w-full sm:w-56">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                    <input
                      type="text"
                      value={studentVideoSearch}
                      onChange={(e) => setStudentVideoSearch(e.target.value)}
                      placeholder="ভিডিও খুঁজুন..."
                      className="w-full pl-8 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs outline-none focus:border-rose-500"
                    />
                  </div>
                  {onOpenVideoClassesView && (
                    <button
                      type="button"
                      onClick={onOpenVideoClassesView}
                      className="px-3.5 py-2 rounded-xl border border-rose-500/30 text-rose-600 dark:text-rose-400 text-xs font-bold hover:border-rose-500"
                    >
                      পূর্ণ পেজে দেখুন →
                    </button>
                  )}
                </div>
              </div>

              {playlists.length > 0 && (
                <div className="space-y-3 pt-1">
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => setStudentVideoPlaylistFilter('all')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold ${
                        studentVideoPlaylistFilter === 'all'
                          ? 'bg-rose-600 text-white'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      সবগুলো ({videoClasses.length})
                    </button>
                    {singleCount > 0 && (
                      <button
                        type="button"
                        onClick={() => setStudentVideoPlaylistFilter('single')}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold ${
                          studentVideoPlaylistFilter === 'single'
                            ? 'bg-rose-600 text-white'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        একক ভিডিও ({singleCount})
                      </button>
                    )}
                    {playlists.map((pl) => (
                      <button
                        key={pl.id}
                        type="button"
                        onClick={() => setStudentVideoPlaylistFilter(pl.id)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold max-w-[220px] truncate ${
                          studentVideoPlaylistFilter === pl.id
                            ? 'bg-rose-600 text-white'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {pl.title} ({pl.videos.length})
                      </button>
                    ))}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {playlists.map((pl) => (
                      <div key={`st-pl-${pl.id}`} className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 flex items-center gap-3">
                        <div className="w-20 aspect-video rounded-lg overflow-hidden bg-slate-900 shrink-0">
                          <img src={pl.thumbnail} alt={pl.title} className="w-full h-full object-cover" />
                        </div>
                        <div className="min-w-0 flex-1 space-y-1">
                          <p className="text-xs font-extrabold line-clamp-1">{pl.title}</p>
                          <p className="text-[11px] text-slate-500 flex items-center gap-1">
                            <ListVideo className="w-3 h-3 text-rose-500" /> {pl.videos.length} টি ভিডিও
                          </p>
                          {pl.videos[0] && (
                            <button
                              type="button"
                              onClick={() => (onOpenVideoClass ? onOpenVideoClass(pl.videos[0]) : onOpenVideoClassesView?.())}
                              className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[10px] font-bold inline-flex items-center gap-1"
                            >
                              <PlayCircle className="w-3 h-3" /> প্লেলিস্ট দেখুন
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {filteredList.length === 0 ? (
                <div className="p-10 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 text-center space-y-2">
                  <PlayCircle className="w-8 h-8 text-rose-500/60 mx-auto" />
                  <p className="text-sm font-bold">এখনো কোনো ভিডিও ক্লাস যুক্ত করা হয়নি</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {filteredList.map((vc) => (
                    <div key={vc.id} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/50 overflow-hidden flex flex-col justify-between">
                      <div>
                        <button
                          type="button"
                          onClick={() => (onOpenVideoClass ? onOpenVideoClass(vc) : onOpenVideoClassesView?.())}
                          className="w-full text-left block"
                        >
                          <div className="aspect-video bg-slate-950 relative overflow-hidden">
                            <img
                              src={vc.thumbnail || `https://img.youtube.com/vi/${vc.videoId}/hqdefault.jpg`}
                              alt={vc.title}
                              className="w-full h-full object-cover"
                            />
                            <div className="absolute inset-0 bg-slate-950/35 flex items-center justify-center">
                              <div className="w-11 h-11 rounded-full bg-rose-600 text-white flex items-center justify-center shadow-lg">
                                <PlayCircle className="w-6 h-6" />
                              </div>
                            </div>
                            <span className="absolute top-2 left-2 px-2 py-0.5 rounded bg-slate-950/80 text-white text-[10px] font-bold">
                              {vc.playlistOrder ? `#${vc.playlistOrder} · ` : ''}{vc.subject || 'ভিডিও ক্লাস'}
                            </span>
                          </div>
                          <div className="p-4 space-y-1">
                            <h4 className="font-bold text-sm line-clamp-2">{vc.title}</h4>
                            {vc.playlistTitle && <p className="text-[11px] text-rose-500 font-bold truncate">{vc.playlistTitle}</p>}
                            {vc.instructor && <p className="text-xs text-slate-500">শিক্ষক: {vc.instructor}</p>}
                          </div>
                        </button>
                      </div>
                      <div className="px-4 pb-4">
                        <button
                          type="button"
                          onClick={() => (onOpenVideoClass ? onOpenVideoClass(vc) : onOpenVideoClassesView?.())}
                          className="w-full py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5"
                        >
                          <PlayCircle className="w-4 h-4" /> ভিডিও দেখুন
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

      {/* KNOWLEDGE & ENTERTAINMENT HISTORY, SAVED & PUBLISHED VIDEOS */}
      {subTab === 'entertainment' && (() => {
        const savedList = myBookmarks.filter((b) => b.listType === 'saved');
        const watchLaterList = myBookmarks.filter((b) => b.listType === 'watch_later');
        const entPlMap = new Map<string, { id: string; title: string; thumbnail: string; videos: EntertainmentVideo[] }>();
        entertainmentVideos.forEach((v) => {
          if (!v.playlistId) return;
          const existing = entPlMap.get(v.playlistId);
          if (existing) {
            existing.videos.push(v);
          } else {
            entPlMap.set(v.playlistId, {
              id: v.playlistId,
              title: v.playlistTitle || 'YouTube প্লেলিস্ট',
              thumbnail: v.thumbnailUrl || (v.youtubeVideoId ? `https://img.youtube.com/vi/${v.youtubeVideoId}/hqdefault.jpg` : ''),
              videos: [v],
            });
          }
        });
        youtubePlaylists
          .filter((p) => p.targetSection === 'entertainment')
          .forEach((p) => {
            const existing = entPlMap.get(p.playlistId);
            if (existing) {
              if (p.title) existing.title = p.title;
              if (p.thumbnail) existing.thumbnail = p.thumbnail;
            }
          });
        const entPlaylists = Array.from(entPlMap.values()).map((pl) => ({
          ...pl,
          videos: [...pl.videos].sort((a, b) => (Number(a.playlistOrder) || 9999) - (Number(b.playlistOrder) || 9999)),
        }));

        const resolveItem = (bm: EntertainmentBookmark) => {
          if (bm.itemType === 'video') {
            const v = entertainmentVideos.find((x) => x.id === bm.itemId);
            return v ? { title: v.title, subtitle: v.categoryName || 'ভিডিও', thumb: v.thumbnailUrl, seriesId: undefined } : null;
          }
          if (bm.itemType === 'series') {
            const s = entertainmentSeries.find((x) => x.id === bm.itemId);
            return s ? { title: s.title, subtitle: s.categoryName || 'ওয়েব সিরিজ', thumb: s.coverImage, seriesId: s.id } : null;
          }
          const ep = entertainmentEpisodes.find((x) => x.id === bm.itemId);
          return ep ? { title: `পর্ব ${ep.episodeNumber}: ${ep.title}`, subtitle: ep.duration, thumb: ep.thumbnailUrl, seriesId: ep.seriesId } : null;
        };

        return (
          <div className="space-y-6">
            {/* All Published Knowledge & Entertainment Videos and Playlists */}
            <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-lg font-extrabold flex items-center gap-2">
                    <Film className="w-5 h-5 text-indigo-500" /> প্রকাশিত শিক্ষামূলক ভিডিও ও প্লেলিস্ট ({entertainmentVideos.length})
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    ওয়েবসাইটের নিজস্ব ভিডিও প্লেয়ারে সরাসরি শিক্ষামূলক ভিডিও ও প্লেলিস্ট দেখুন
                  </p>
                </div>
                {onOpenEntertainmentView && (
                  <button
                    type="button"
                    onClick={onOpenEntertainmentView}
                    className="px-3.5 py-2 rounded-xl border border-indigo-500/30 text-indigo-500 text-xs font-bold hover:border-indigo-500"
                  >
                    জ্ঞান ও বিনোদন স্টুডিওতে যান →
                  </button>
                )}
              </div>

              {entPlaylists.length > 0 && (
                <div className="space-y-2.5">
                  <h4 className="text-xs font-extrabold text-indigo-500 flex items-center gap-1.5">
                    <ListVideo className="w-4 h-4" /> সংরক্ষিত প্লেলিস্ট ({entPlaylists.length})
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {entPlaylists.map((pl) => (
                      <div key={`ent-pl-${pl.id}`} className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 flex items-center gap-3">
                        <div className="w-20 aspect-video rounded-lg overflow-hidden bg-slate-900 shrink-0">
                          {pl.thumbnail && isSafeUrl(pl.thumbnail) && (
                            <img src={pl.thumbnail} alt={pl.title} referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                          )}
                        </div>
                        <div className="min-w-0 flex-1 space-y-1">
                          <p className="text-xs font-extrabold line-clamp-1">{pl.title}</p>
                          <p className="text-[11px] text-slate-500">{pl.videos.length} টি ভিডিও</p>
                          {pl.videos[0] && onOpenEntertainmentItem && (
                            <button
                              type="button"
                              onClick={() => onOpenEntertainmentItem('video', pl.videos[0].id)}
                              className="px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[10px] font-bold inline-flex items-center gap-1"
                            >
                              <Play className="w-3 h-3" /> প্লেলিস্ট দেখুন
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {entertainmentVideos.length === 0 && entertainmentSeries.length === 0 ? (
                <p className="text-sm text-slate-500">এখনো কোনো শিক্ষামূলক ভিডিও বা ওয়েব সিরিজ প্রকাশিত হয়নি।</p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {entertainmentVideos.map((vid) => (
                    <div key={`st-ev-${vid.id}`} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/50 overflow-hidden flex flex-col justify-between">
                      <div>
                        <div className="aspect-video bg-slate-900 relative overflow-hidden">
                          {(vid.thumbnailUrl || vid.youtubeVideoId) && (
                            <img
                              src={vid.thumbnailUrl || `https://img.youtube.com/vi/${vid.youtubeVideoId}/hqdefault.jpg`}
                              alt={vid.title}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover"
                            />
                          )}
                          <span className="absolute top-2 left-2 px-2 py-0.5 rounded bg-slate-950/80 text-white text-[10px] font-bold">
                            {vid.playlistOrder ? `#${vid.playlistOrder} · ` : ''}{vid.categoryName || 'ভিডিও'}
                          </span>
                          {vid.duration && (
                            <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded bg-slate-950/85 text-white text-[10px] font-bold tabular-nums">
                              {vid.duration}
                            </span>
                          )}
                        </div>
                        <div className="p-4 space-y-1">
                          <h4 className="font-bold text-sm line-clamp-2">{vid.title}</h4>
                          {vid.playlistTitle && <p className="text-[11px] text-indigo-500 font-bold truncate">{vid.playlistTitle}</p>}
                          {vid.description && <p className="text-xs text-slate-500 line-clamp-2">{vid.description}</p>}
                        </div>
                      </div>
                      {onOpenEntertainmentItem && (
                        <div className="px-4 pb-4">
                          <button
                            type="button"
                            onClick={() => onOpenEntertainmentItem('video', vid.id)}
                            className="w-full py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5"
                          >
                            <Play className="w-3.5 h-3.5" /> ভিডিও দেখুন
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                  {entertainmentSeries.map((ser) => (
                    <div key={`st-es-${ser.id}`} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/50 overflow-hidden flex flex-col justify-between">
                      <div>
                        <div className="aspect-video bg-slate-900 relative overflow-hidden">
                          {ser.coverImage && isSafeUrl(ser.coverImage) && (
                            <img src={ser.coverImage} alt={ser.title} referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                          )}
                          <span className="absolute top-2 left-2 px-2 py-0.5 rounded bg-amber-500 text-slate-950 text-[10px] font-extrabold">
                            ওয়েব সিরিজ
                          </span>
                        </div>
                        <div className="p-4 space-y-1">
                          <h4 className="font-bold text-sm line-clamp-2">{ser.title}</h4>
                          <p className="text-xs text-slate-500 line-clamp-2">{ser.description}</p>
                        </div>
                      </div>
                      {onOpenEntertainmentItem && (
                        <div className="px-4 pb-4">
                          <button
                            type="button"
                            onClick={() => onOpenEntertainmentItem('series', ser.id, ser.id)}
                            className="w-full py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-extrabold inline-flex items-center justify-center gap-1.5"
                          >
                            <Play className="w-3.5 h-3.5" /> পর্ব দেখুন
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
              <h3 className="text-lg font-extrabold flex items-center gap-2">
                <Film className="w-5 h-5 text-indigo-500" /> দেখা ভিডিও ও সিরিজের ইতিহাস ({myWatchHistory.length})
              </h3>
              {myWatchHistory.length === 0 ? (
                <p className="text-sm text-slate-500">আপনি এখনো জ্ঞান ও বিনোদন বিভাগের কোনো ভিডিও দেখেননি।</p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {myWatchHistory.map((h) => {
                    const pct = h.durationSeconds > 0 ? Math.min(100, Math.round((h.progressSeconds / h.durationSeconds) * 100)) : 0;
                    return (
                      <div key={h.id} className="rounded-2xl border border-slate-200 dark:border-slate-800 p-3.5 flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-24 aspect-video rounded-xl bg-slate-900 overflow-hidden shrink-0">
                            {h.thumbnailUrl && isSafeUrl(h.thumbnailUrl) && (
                              <img src={h.thumbnailUrl} alt={h.title} referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className="font-bold text-sm truncate">{h.title}</p>
                            <p className="text-[11px] text-slate-500">
                              {h.completed ? 'দেখা সম্পন্ন হয়েছে' : `${pct}% দেখা হয়েছে`} · {h.categoryName || 'ভিডিও'}
                            </p>
                          </div>
                        </div>
                        {onOpenEntertainmentItem && (
                          <button
                            type="button"
                            onClick={() => onOpenEntertainmentItem(h.itemType, h.itemId, h.seriesId)}
                            className="px-3 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold inline-flex items-center gap-1 shrink-0"
                          >
                            <Play className="w-3.5 h-3.5" /> দেখুন
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-3">
                <h4 className="font-bold text-base flex items-center gap-2">
                  <Bookmark className="w-4 h-4 text-indigo-500" /> সংরক্ষিত ভিডিও ও সিরিজ ({savedList.length})
                </h4>
                {savedList.length === 0 ? (
                  <p className="text-xs text-slate-500">কোনো সংরক্ষিত কনটেন্ট নেই।</p>
                ) : (
                  <div className="space-y-2.5">
                    {savedList.map((bm) => {
                      const resolved = resolveItem(bm);
                      if (!resolved) return null;
                      return (
                        <div key={bm.id} className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <p className="font-bold text-xs truncate">{resolved.title}</p>
                            <p className="text-[11px] text-slate-500">{resolved.subtitle}</p>
                          </div>
                          {onOpenEntertainmentItem && (
                            <button
                              type="button"
                              onClick={() => onOpenEntertainmentItem(bm.itemType, bm.itemId, resolved.seriesId)}
                              className="px-3 py-1.5 rounded-lg border border-indigo-500/40 text-indigo-500 font-bold text-xs shrink-0"
                            >
                              খুলুন
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-3">
                <h4 className="font-bold text-base flex items-center gap-2">
                  <Clock className="w-4 h-4 text-amber-500" /> Watch Later ({watchLaterList.length})
                </h4>
                {watchLaterList.length === 0 ? (
                  <p className="text-xs text-slate-500">Watch Later তালিকায় এখনো কিছু নেই।</p>
                ) : (
                  <div className="space-y-2.5">
                    {watchLaterList.map((bm) => {
                      const resolved = resolveItem(bm);
                      if (!resolved) return null;
                      return (
                        <div key={bm.id} className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <p className="font-bold text-xs truncate">{resolved.title}</p>
                            <p className="text-[11px] text-slate-500">{resolved.subtitle}</p>
                          </div>
                          {onOpenEntertainmentItem && (
                            <button
                              type="button"
                              onClick={() => onOpenEntertainmentItem(bm.itemType, bm.itemId, resolved.seriesId)}
                              className="px-3 py-1.5 rounded-lg border border-amber-500/40 text-amber-500 font-bold text-xs shrink-0"
                            >
                              দেখুন
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {/* MY COURSES */}
      {subTab === 'courses' && (
        <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
          <h3 className="text-lg font-bold mb-4">আমার এনরোল করা কোর্সসমূহ</h3>
          {myEnrolledCourses.length === 0 ? (
            <p className="text-sm text-slate-500">আপনি এখনো কোনো কোর্সে এনরোল করেননি।</p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {myEnrolledCourses.map((c) => (
                <div key={c.id} className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-2">
                  <p className="text-xs text-sky-500 font-semibold">{c.category} · {c.duration}</p>
                  <h4 className="font-bold text-base">{c.title}</h4>
                  <p className="text-xs text-slate-500">শিক্ষক: {c.instructor}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* MY BOOKS */}
      {subTab === 'books' && (
        <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
          <h3 className="text-lg font-bold mb-4">আমার সংগৃহীত একাডেমিক বই</h3>
          {myPurchasedBooks.length === 0 ? (
            <p className="text-sm text-slate-500">কোনো বই সংগৃহীত নেই।</p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {myPurchasedBooks.map((b) => (
                <div key={b.id} className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 flex justify-between items-center gap-4">
                  <div>
                    <h4 className="font-bold text-sm">{b.title}</h4>
                    <p className="text-xs text-slate-500">{b.author} · {b.class}</p>
                  </div>
                  {b.pdfData && isSafeUrl(b.pdfData) && (
                    <a href={b.pdfData} download={`${b.title}.pdf`} className="px-3 py-1.5 rounded-lg bg-sky-600 text-white text-xs font-bold">
                      PDF
                    </a>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* MY OFFLINE BATCHES */}
      {subTab === 'offline' && (
        <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
          <h3 className="text-lg font-bold mb-4">আমার অফলাইন ব্যাচ ও ক্লাস রুটিন</h3>
          {myBatches.length === 0 ? (
            <p className="text-sm text-slate-500">আপনি এখনো কোনো অফলাইন ব্যাচে যুক্ত হননি।</p>
          ) : (
            <div className="space-y-3">
              {myBatches.map((b) => (
                <div key={b.id} className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800">
                  <h4 className="font-bold">{b.name}</h4>
                  <p className="text-xs text-slate-500">{b.branch} · {b.room} · {b.schedule}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* MY EXAM RESULTS */}
      {subTab === 'results' && (
        <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
          <h3 className="text-lg font-bold mb-4">আমার পরীক্ষার ফলাফল</h3>
          {myResults.length === 0 ? (
            <p className="text-sm text-slate-500">এখনো কোনো পরীক্ষায় অংশগ্রহণ করা হয়নি।</p>
          ) : (
            <div className="space-y-3">
              {myResults.map((r) => (
                <div key={r.id} className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 flex justify-between items-center">
                  <div>
                    <h4 className="font-bold text-sm">{r.examTitle}</h4>
                    <p className="text-xs text-slate-500">{r.subject} · সঠিক উত্তর: {r.correct}/{r.totalQuestions}</p>
                  </div>
                  <span className="font-extrabold text-sky-600 dark:text-sky-400 tabular-nums">
                    {r.score} / {r.totalMarks}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* PAYMENTS & NOTIFICATIONS */}
      {subTab === 'payments' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-3">
            <h3 className="text-lg font-bold">পেমেন্ট ও ইনভয়েস ইতিহাস</h3>
            {myPayments.length === 0 ? (
              <p className="text-sm text-slate-500">কোনো লেনদেন নেই।</p>
            ) : (
              myPayments.map((p) => (
                <div key={p.id} className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 flex justify-between items-center text-xs">
                  <div>
                    <p className="font-bold text-sm">{p.itemTitle}</p>
                    <p className="text-slate-500">{p.method} · TrxID: {p.trxId} · {p.date}</p>
                  </div>
                  <div className="text-right">
                    <p className="font-bold text-sm tabular-nums">৳{p.amount}</p>
                    <p className={p.status === 'Verified' ? 'text-emerald-500 font-bold' : 'text-amber-500 font-bold'}>{p.status}</p>
                  </div>
                </div>
              ))
            )}
          </div>
          <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-3">
            <h3 className="text-lg font-bold flex items-center gap-2">
              <Bell className="w-4 h-4 text-sky-500" /> বিজ্ঞপ্তিসমূহ
            </h3>
            {myNotifications.length === 0 ? (
              <p className="text-sm text-slate-500">কোনো নতুন নোটিশ নেই।</p>
            ) : (
              myNotifications.map((n) => (
                <div key={n.id} className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800">
                  <p className="font-bold text-sm">{n.title}</p>
                  <p className="text-xs text-slate-500 mt-1">{n.message}</p>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* MY ARTICLES & BLOGS */}
      {subTab === 'articles' && (
        <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-lg font-bold">আমার প্রকাশিত আর্টিকেল ও ব্লগ</h3>
              <p className="text-xs text-slate-500">শিক্ষামূলক প্রবন্ধ, পরীক্ষার টিপস বা নিজের অভিজ্ঞতা শেয়ার করুন</p>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => { setArticleInitialType('Article'); setArticleModalOpen(true); }}
                className="px-4 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold inline-flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4" /> নতুন আর্টিকেল লিখুন
              </button>
              <button
                type="button"
                onClick={() => { setArticleInitialType('Blog'); setArticleModalOpen(true); }}
                className="px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-extrabold inline-flex items-center gap-1.5"
              >
                <Sparkles className="w-4 h-4" /> নতুন ব্লগ লিখুন
              </button>
            </div>
          </div>

          {myPosts.length === 0 ? (
            <div className="p-8 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 text-center space-y-2">
              <Newspaper className="w-8 h-8 text-slate-400 mx-auto" />
              <p className="text-sm font-semibold">আপনি এখনো কোনো আর্টিকেল বা ব্লগ লেখেননি</p>
              <p className="text-xs text-slate-500">উপরের বাটনে ক্লিক করে গ্যালারি থেকে থাম্বনেল দিয়ে বা ওয়েবসাইট থেকেই থাম্বনেল বানিয়ে লেখা প্রকাশ করুন।</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {myPosts.map((p) => (
                <div key={p.id} className="rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden flex flex-col">
                  {p.thumbnail && isSafeUrl(p.thumbnail) && (
                    <div className="aspect-video bg-slate-100 dark:bg-slate-950 overflow-hidden">
                      <img src={p.thumbnail} alt={p.title} className="w-full h-full object-cover" />
                    </div>
                  )}
                  <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-[11px] text-slate-500">
                        <span className="font-bold text-sky-600 dark:text-sky-400">{p.type === 'Blog' ? 'ব্লগ' : 'আর্টিকেল'} · {p.category}</span>
                        <span className="flex items-center gap-1"><Eye className="w-3.5 h-3.5" /> {p.reads || 0}</span>
                      </div>
                      <h4 className="font-bold text-sm">{p.title}</h4>
                      {Array.isArray(p.tags) && p.tags.length > 0 && (
                        <div className="flex flex-wrap gap-1">
                          {p.tags.slice(0, 4).map((t, i) => (
                            <span key={i} className="px-2 py-0.5 rounded-md bg-amber-500/10 text-amber-600 dark:text-amber-400 text-[10px] font-bold">
                              {t}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                    <div className="flex justify-between items-center pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
                      <span className="text-slate-400">{p.date}</span>
                      <button
                        type="button"
                        onClick={() => handleDeleteMyPost(p.id)}
                        className="text-rose-500 hover:underline font-bold inline-flex items-center gap-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" /> মুছুন
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TEACHER WORKSPACE */}
      {subTab === 'teacher' && user.role === 'Teacher' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form onSubmit={createTeacherCourse} className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-3">
            <h3 className="font-bold text-base flex items-center gap-2"><Plus className="w-4 h-4 text-sky-500" /> নতুন কোর্স তৈরি</h3>
            <input type="text" required placeholder="কোর্সের শিরোনাম" value={tCourse.title} onChange={(e) => setTCourse({ ...tCourse, title: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm" />
            <input type="text" placeholder="ক্যাটাগরি (SSC/HSC)" value={tCourse.category} onChange={(e) => setTCourse({ ...tCourse, category: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm" />
            <input type="number" placeholder="মূল্য (৳)" value={tCourse.price} onChange={(e) => setTCourse({ ...tCourse, price: Number(e.target.value) })} className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm" />
            <textarea rows={2} placeholder="কোর্সের বিবরণ" value={tCourse.description} onChange={(e) => setTCourse({ ...tCourse, description: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm" />
            <button type="submit" className="w-full py-2.5 rounded-xl bg-sky-600 text-white text-xs font-bold">জমা দিন</button>
          </form>

          <form onSubmit={createTeacherBook} className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-3">
            <h3 className="font-bold text-base flex items-center gap-2"><BookOpen className="w-4 h-4 text-sky-500" /> একাডেমিক PDF / নোট আপলোড</h3>
            <input type="text" required placeholder="বই বা নোটের নাম" value={tBook.title} onChange={(e) => setTBook({ ...tBook, title: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm" />
            <input type="text" placeholder="বিষয় ও ক্লাস" value={tBook.subject} onChange={(e) => setTBook({ ...tBook, subject: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm" />
            <input type="number" placeholder="মূল্য (ফ্রি হলে ০)" value={tBook.price} onChange={(e) => setTBook({ ...tBook, price: Number(e.target.value) })} className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm" />
            <label className="cursor-pointer px-3 py-2 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 text-xs font-semibold flex items-center gap-2">
              <Upload className="w-4 h-4 text-sky-500" />
              <span>{tBook.pdfData ? 'PDF সংযুক্ত হয়েছে' : 'PDF ফাইল আপলোড'}</span>
              <input type="file" accept=".pdf" onChange={async (e) => { const f = e.target.files?.[0]; if (f) setTBook({ ...tBook, pdfData: await readFileAsDataUrl(f) }); }} className="hidden" />
            </label>
            <textarea rows={2} placeholder="বিবরণ" value={tBook.description} onChange={(e) => setTBook({ ...tBook, description: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm" />
            <button type="submit" className="w-full py-2.5 rounded-xl bg-sky-600 text-white text-xs font-bold">অ্যাডমিন অনুমোদনের জন্য পাঠান</button>
          </form>

          <form onSubmit={createTeacherPost} className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-3">
            <h3 className="font-bold text-base flex items-center gap-2"><FileText className="w-4 h-4 text-sky-500" /> শিক্ষামূলক প্রবন্ধ লিখুন</h3>
            <input type="text" required placeholder="শিরোনাম" value={tPost.title} onChange={(e) => setTPost({ ...tPost, title: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm" />
            <textarea rows={4} required placeholder="প্রবন্ধের বিষয়বস্তু..." value={tPost.content} onChange={(e) => setTPost({ ...tPost, content: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm" />
            <button type="submit" className="w-full py-2.5 rounded-xl bg-sky-600 text-white text-xs font-bold">প্রকাশ করুন</button>
          </form>
        </div>
      )}

      {/* Character Avatar & Cover Builder Modal */}
      <CharacterAvatarModal
        open={showAvatarBuilder}
        studentName={form.name || user.name}
        classLevel={form.classLevel || user.classLevel}
        institution={form.institution || user.institution}
        dream={form.dreams || user.dreams}
        onClose={() => setShowAvatarBuilder(false)}
        onApply={handleApplyCharacter}
      />

      {/* Article & Blog Editor Modal */}
      <ArticleEditorModal
        open={articleModalOpen}
        authorName={user.name}
        authToken={authToken}
        initialType={articleInitialType}
        onClose={() => setArticleModalOpen(false)}
        onSuccess={onRefreshPublic}
        onNotify={onNotify}
      />

      {/* Student Skill / Portfolio Submission Modal */}
      <SkillSubmissionModal
        open={skillModalOpen}
        authToken={authToken}
        currentUser={user}
        categories={skillCategories.length > 0 ? skillCategories : DEFAULT_SKILL_CATEGORIES}
        initialSubmission={editingSkillWork}
        onClose={() => {
          setSkillModalOpen(false);
          setEditingSkillWork(null);
        }}
        onSuccess={() => {
          fetchMyData();
          onRefreshPublic();
        }}
        onNotify={onNotify}
      />
    </div>
  );
};
