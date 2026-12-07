import React, { useState, useEffect, useRef } from 'react';
import {
  ShieldCheck, Users, BookOpen, Building, CreditCard, Settings,
  FileText, Bell, Activity, Plus, Trash2, Check, X, Upload, BookOpenCheck,
  GraduationCap, Wand2, Newspaper, Eye, Sparkles, PlayCircle, ShoppingBag, Smartphone,
  Briefcase, Star, Flag, Edit3, Archive, Search, Cloud, CloudOff, RefreshCw, Download,
  MessageSquare, Phone, Mail, AlertTriangle, CheckCircle2, ListVideo
} from 'lucide-react';
import { onAuthStateChanged } from 'firebase/auth';
import { auth, isFirebaseBootstrappedAdmin, signInWithFirebaseGoogle, AUTHORIZED_ADMIN_EMAILS, uploadFileToCloudStorage } from '../firebase';
import {
  syncAdminOverviewToCloud,
  pullFullAdminSnapshotFromCloud,
  deleteCloudItem,
  syncCourseToCloud,
  syncAcademicBookToCloud,
  syncVideoClassToCloud,
  syncClothProductToCloud,
  syncResourceToCloud,
  syncOfflineBranchToCloud,
  syncOfflineBatchToCloud,
  syncExamToCloud,
  syncNotificationToCloud,
  syncAcademySettingsToCloud,
  syncSkillCategoryToCloud,
  syncSkillSubmissionDirectToCloud,
  syncUserProfileDirectToCloud,
  syncOrderDirectToCloud,
} from '../utils/cloudSync';
import { loadAdminVault, loadPublicVault, saveAdminVault, purgeDeletedItemFromVaults, getPendingCloudDeletes } from '../utils/localVault';
import {
  User, Course, AcademicBook, ReaderBook, OfflineBranch, OfflineBatch, Payment, AcademySettings, VideoClass, ClothProduct,
  SkillSubmission, SkillCategoryGroup, CustomSkillRequest, SkillReport,
  CustomerInquiry, Exam, ExamQuestion, Resource, NotificationItem, YoutubePlaylistRecord
} from '../types';
import {
  generateBookCoverDataUrl,
  readFileAsDataUrl,
  compressImageFileToDataUrl,
  validatePdfFileSize,
  isSafeUrl,
} from '../utils/coverGenerator';
import { ArticleEditorModal } from './ArticleEditorModal';
import { AdminEntertainmentManager } from './AdminEntertainmentManager';
import { ConfirmDeleteModal } from './ConfirmDeleteModal';
import { PlaylistUploadPanel } from './PlaylistUploadPanel';
import { YouTubeInternalPlayer } from './YouTubeInternalPlayer';
import { DEFAULT_ENTERTAINMENT_CATEGORIES, DEFAULT_ENTERTAINMENT_FEATURED } from '../data/entertainmentCategories';

interface AdminDashboardProps {
  currentUser: User;
  authToken: string;
  initialSection?: string;
  onRefreshPublic: () => void;
  onOpenReaderApp: () => void;
  onNotify: (msg: string) => void;
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  currentUser,
  authToken,
  initialSection,
  onRefreshPublic,
  onOpenReaderApp,
  onNotify,
}) => {
  const [section, setSection] = useState<
    'overview' | 'users' | 'inquiries' | 'student-skills' | 'entertainment' | 'courses' | 'video-classes' | 'books' | 'cloth-store' | 'resources' | 'articles' | 'offline' | 'exams' | 'payments' | 'settings' | 'logs'
  >((initialSection as any) || 'overview');
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [articleModalOpen, setArticleModalOpen] = useState(false);
  const [articleInitialType, setArticleInitialType] = useState<'Article' | 'Blog'>('Article');

  // Firebase Cloud Sync states
  const [cloudUserEmail, setCloudUserEmail] = useState<string | null>(auth.currentUser?.email || null);
  const [cloudSyncing, setCloudSyncing] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<string>('');
  const hasAutoHydratedRef = useRef(false);
  const hasVaultHydratedRef = useRef(false);

  // Student Skills Management states
  const [skillSubTab, setSkillSubTab] = useState<'works' | 'categories' | 'reports' | 'stats'>('works');
  const [skillStatusFilter, setSkillStatusFilter] = useState<string>('All');
  const [skillSearch, setSkillSearch] = useState('');
  const [rejectNoteId, setRejectNoteId] = useState<string | null>(null);
  const [rejectNoteText, setRejectNoteText] = useState('');
  const [editingSkill, setEditingSkill] = useState<{
    id: string;
    title: string;
    categoryGroupId: string;
    specificSkill: string;
    description: string;
  } | null>(null);
  const [confirmDeleteSkillId, setConfirmDeleteSkillId] = useState<string | null>(null);
  const [newCategoryForm, setNewCategoryForm] = useState({ nameBn: '', nameEn: '', skills: '' });
  const [addSkillDrafts, setAddSkillDrafts] = useState<Record<string, string>>({});

  // Customer Inquiry Admin Note drafts
  const [inquiryNotes, setInquiryNotes] = useState<Record<string, string>>({});

  // Forms
  const [newCourse, setNewCourse] = useState({ title: '', category: 'HSC', price: 0, originalPrice: 0, lessonsCount: 20, duration: '3 Months', description: '', thumbnail: '' });
  const [newBook, setNewBook] = useState<{
    title: string; author: string; publisher: string; subject: string; class: string;
    sector: 'একাডেমিক বই' | 'একাডেমিক ই-বুক' | 'পিডিএফ' | 'হার্ডকভার';
    price: number; description: string; cover: string; pdfData: string;
  }>({ title: '', author: '', publisher: '', subject: '', class: 'HSC', sector: 'একাডেমিক বই', price: 0, description: '', cover: '', pdfData: '' });
  const [newVideoClass, setNewVideoClass] = useState({ youtubeUrl: '', title: '', thumbnail: '', subject: 'HSC / SSC', instructor: '', description: '' });
  const [parsingYoutube, setParsingYoutube] = useState(false);
  const [videoUploadMode, setVideoUploadMode] = useState<'single' | 'playlist'>('single');
  const [adminVideoPlaylistFilter, setAdminVideoPlaylistFilter] = useState<string>('all');
  const [previewAdminVideoClass, setPreviewAdminVideoClass] = useState<VideoClass | null>(null);
  const [pendingDeleteTarget, setPendingDeleteTarget] = useState<{
    type: 'academicBook' | 'readerBook' | 'videoClass';
    id: string;
    title: string;
    itemTypeLabel: string;
    extraWarning?: string;
  } | null>(null);
  const [isDeletingTarget, setIsDeletingTarget] = useState(false);
  const [newCloth, setNewCloth] = useState({ name: '', category: 'T-Shirt', price: 450, originalPrice: 550, sizes: 'M, L, XL, XXL', color: 'Black', image: '', description: '' });
  const [newResource, setNewResource] = useState({ title: '', category: 'Class Notes', class: 'HSC', size: 'PDF', content: '', fileData: '' });
  const [newBranch, setNewBranch] = useState({ name: '', address: '', phone: '', rooms: '', notice: '' });
  const [newBatch, setNewBatch] = useState({ name: '', branch: '', room: '', instructor: '', schedule: '', capacity: 40, monthlyFee: 0 });
  const [newExam, setNewExam] = useState({ title: '', subject: '', totalMarks: 10, durationMinutes: 20, qText: '', opt0: '', opt1: '', opt2: '', opt3: '', correctIndex: 0 });
  const [draftExamQuestions, setDraftExamQuestions] = useState<ExamQuestion[]>([]);
  const [newNotif, setNewNotif] = useState({ title: '', message: '', audience: 'All' });
  const [settingsForm, setSettingsForm] = useState<AcademySettings | null>(null);

  useEffect(() => {
    if (initialSection) {
      setSection(initialSection as any);
    }
  }, [initialSection]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setCloudUserEmail(u?.emailVerified ? u.email || null : null);
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    loadOverview();
  }, [authToken]);

  const cloudReady = Boolean(
    cloudUserEmail && AUTHORIZED_ADMIN_EMAILS.includes(cloudUserEmail.trim().toLowerCase())
  );

  const loadOverview = async (syncAfterLoad = false, overrideToken?: string) => {
    setLoadError('');
    const activeToken = overrideToken || authToken;
    try {
      let res = await fetch('/api/admin/overview', {
        headers: { Authorization: `Bearer ${activeToken}` },
      });
      if (res.status === 401 && auth.currentUser?.emailVerified) {
        try {
          const idToken = await auth.currentUser.getIdToken();
          const recRes = await fetch('/api/auth/firebase-session', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ idToken }),
          });
          const recJson = await recRes.json();
          if (recRes.ok && recJson.success && recJson.token) {
            localStorage.setItem('et_auth_token', recJson.token);
            localStorage.setItem('et_current_user', JSON.stringify(recJson.user));
            res = await fetch('/api/admin/overview', {
              headers: { Authorization: `Bearer ${recJson.token}` },
            });
          }
        } catch {
          // fall through to standard error
        }
      }
      const json = await res.json();
      if (!res.ok || !json.success) {
        setLoadError(json.message || 'অ্যাডমিন প্যানেলের তথ্য লোড করা যায়নি। পুনরায় লগইন করুন।');
        return null;
      }
      setData(json);
      setSettingsForm(json.academySettings);
      saveAdminVault(json).catch(() => undefined);
      if (syncAfterLoad && isFirebaseBootstrappedAdmin()) {
        setCloudSyncing(true);
        try {
          const syncRes = await syncAdminOverviewToCloud(json);
          setLastSyncedAt(new Date().toLocaleTimeString());
          if (syncRes.failedCount > 0) {
            onNotify(`${syncRes.syncedCount}টি তথ্য ক্লাউডে সেভ হয়েছে (${syncRes.failedCount}টি আইটেমে সীমাবদ্ধতা ছিল)।`);
          }
        } catch (err) {
          console.error('Cloud sync warning:', err);
          onNotify('ডাটা লোকাল সার্ভারে সেভ হয়েছে, তবে Google ক্লাউড সিঙ্কে সমস্যা হয়েছে।');
        } finally {
          setCloudSyncing(false);
        }
      }
      return json;
    } catch {
      setLoadError('সার্ভারের সাথে সংযোগ বিচ্ছিন্ন হয়েছে।');
      return null;
    } finally {
      setLoading(false);
    }
  };

  // Auto-restore from browser IndexedDB vaults if server restarted after ephemeral container reset
  useEffect(() => {
    if (!data || hasVaultHydratedRef.current) return;
    hasVaultHydratedRef.current = true;
    (async () => {
      try {
        const [localVault, publicVault, pendingDeletes] = await Promise.all([
          loadAdminVault(),
          loadPublicVault(),
          getPendingCloudDeletes().catch(() => []),
        ]);
        if (!localVault && !publicVault) return;

        const deletedByCol = new Map<string, Set<string>>();
        for (const d of pendingDeletes || []) {
          if (!deletedByCol.has(d.collection)) deletedByCol.set(d.collection, new Set());
          deletedByCol.get(d.collection)!.add(d.id);
        }

        const collectMissing = (key: string, cloudCol?: string) => {
          const serverItems = Array.isArray(data[key]) ? data[key] : [];
          const serverIds = new Set(serverItems.map((x: any) => x?.id).filter(Boolean));
          const delSet = cloudCol ? deletedByCol.get(cloudCol) : undefined;
          const map = new Map<string, any>();
          for (const source of [publicVault?.[key], localVault?.[key]]) {
            if (!Array.isArray(source)) continue;
            for (const item of source) {
              if (!item || typeof item.id !== 'string') continue;
              if (serverIds.has(item.id)) continue;
              if (delSet && delSet.has(item.id)) continue;
              map.set(item.id, item);
            }
          }
          return Array.from(map.values());
        };

        const restorePayload: Record<string, any> = { replace: false };
        const collectionMappings: Array<[string, string | undefined]> = [
          ['courses', 'courses'],
          ['academicBooks', 'academic_books'],
          ['readerBooks', 'reader_books'],
          ['posts', 'posts'],
          ['videoClasses', 'video_classes'],
          ['youtubePlaylists', 'youtube_playlists'],
          ['clothProducts', 'cloth_products'],
          ['resources', 'resources'],
          ['offlineBranches', 'offline_branches'],
          ['offlineBatches', 'offline_batches'],
          ['exams', 'exams'],
          ['notifications', 'notifications'],
          ['skillSubmissions', 'skill_submissions'],
          ['entertainmentVideos', 'entertainment_videos'],
          ['entertainmentSeries', 'entertainment_series'],
          ['entertainmentEpisodes', 'entertainment_episodes'],
          ['customerInquiries', 'customer_inquiries'],
          ['payments', 'customer_orders'],
          ['users', 'users'],
        ];

        let hasAnyMissing = false;
        for (const [key, cloudCol] of collectionMappings) {
          const missing = collectMissing(key, cloudCol);
          if (missing.length > 0) {
            restorePayload[key] = missing;
            hasAnyMissing = true;
          }
        }

        if (!hasAnyMissing) return;
        const restoreRes = await fetch('/api/admin/restore-from-cloud', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
          body: JSON.stringify(restorePayload),
        });
        if (restoreRes.ok) {
          await loadOverview(isFirebaseBootstrappedAdmin());
          onRefreshPublic();
        }
      } catch {
        // non-fatal vault restore
      }
    })();
  }, [Boolean(data)]);

  // Auto-merge cloud data on first connect so data added before container restarts is never lost
  useEffect(() => {
    if (!cloudReady || !data || hasAutoHydratedRef.current) return;
    hasAutoHydratedRef.current = true;
    (async () => {
      try {
        setCloudSyncing(true);
        const cloudSnap = await pullFullAdminSnapshotFromCloud();
        if (cloudSnap) {
          const restoreRes = await fetch('/api/admin/restore-from-cloud', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
            body: JSON.stringify({ ...cloudSnap, replace: false }),
          });
          if (restoreRes.ok) {
            const refreshed = await loadOverview(false);
            if (refreshed) {
              await syncAdminOverviewToCloud(refreshed);
              setLastSyncedAt(new Date().toLocaleTimeString());
            }
            onRefreshPublic();
          }
        }
      } catch (err) {
        console.error('Auto-hydrate failed:', err);
      } finally {
        setCloudSyncing(false);
      }
    })();
  }, [cloudReady, Boolean(data)]);

  const connectGoogleCloudSync = async () => {
    setCloudSyncing(true);
    try {
      const fbUser = await signInWithFirebaseGoogle();
      const email = (fbUser.email || '').trim().toLowerCase();
      if (!AUTHORIZED_ADMIN_EMAILS.includes(email)) {
        onNotify(`অনুগ্রহ করে অনুমোদিত অ্যাডমিন Google অ্যাকাউন্ট দিয়ে কানেক্ট করুন। আপনি ${fbUser.email} দিয়ে প্রবেশ করেছেন।`);
        return;
      }
      setCloudUserEmail(fbUser.email || null);
      const cloudSnap = await pullFullAdminSnapshotFromCloud();
      if (cloudSnap) {
        const res = await fetch('/api/admin/restore-from-cloud', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
          body: JSON.stringify({ ...cloudSnap, replace: false }),
        });
        const rJson = await res.json();
        if (res.ok && rJson.success) {
          const fresh = await loadOverview(false);
          if (fresh) {
            await syncAdminOverviewToCloud(fresh);
            setLastSyncedAt(new Date().toLocaleTimeString());
          }
          onRefreshPublic();
        }
      } else if (data) {
        await syncAdminOverviewToCloud(data);
        setLastSyncedAt(new Date().toLocaleTimeString());
      }
      onNotify('Google ক্লাউড স্থায়ী ডেটাবেজ সংযুক্ত হয়েছে!');
    } catch (err: any) {
      onNotify(err?.message || 'Google ক্লাউড সংযোগ বাতিল বা ব্যর্থ হয়েছে।');
    } finally {
      setCloudSyncing(false);
    }
  };

  const manualCloudBackup = async () => {
    if (!isFirebaseBootstrappedAdmin()) {
      await connectGoogleCloudSync();
      return;
    }
    setCloudSyncing(true);
    try {
      const fresh = (await loadOverview(false)) || data;
      if (fresh) {
        const res = await syncAdminOverviewToCloud(fresh);
        setLastSyncedAt(new Date().toLocaleTimeString());
        onNotify(`সফলভাবে ${res.syncedCount}টি তথ্য স্থায়ী Google ক্লাউডে সংরক্ষণ করা হয়েছে!`);
      }
    } catch (err: any) {
      onNotify(err?.message || 'ক্লাউড সিঙ্ক ব্যর্থ হয়েছে।');
    } finally {
      setCloudSyncing(false);
    }
  };

  if (loading) {
    return (
      <div className="py-16 text-center text-sm text-slate-500">অ্যাডমিন কন্ট্রোল প্যানেল লোড হচ্ছে...</div>
    );
  }

  if (loadError || !data || !settingsForm) {
    return (
      <div className="max-w-lg mx-auto my-12 p-8 rounded-3xl border border-rose-500/30 bg-rose-500/5 text-center space-y-4">
        <AlertTriangle className="w-10 h-10 text-rose-500 mx-auto" />
        <h3 className="font-extrabold text-lg text-slate-900 dark:text-white">অ্যাডমিন প্যানেল লোড করা যায়নি</h3>
        <p className="text-xs text-slate-600 dark:text-slate-300">
          {loadError || 'আপনার লগইন সেশনের মেয়াদ শেষ হয়ে থাকতে পারে। অনুগ্রহ করে পুনরায় লগইন করুন।'}
        </p>
        <div className="flex justify-center gap-3">
          <button
            type="button"
            onClick={() => { setLoading(true); loadOverview(); }}
            className="px-4 py-2.5 rounded-xl bg-sky-600 text-white text-xs font-bold inline-flex items-center gap-1.5"
          >
            <RefreshCw className="w-4 h-4" /> আবার চেষ্টা করুন
          </button>
        </div>
      </div>
    );
  }

  const changeUserRole = async (userId: string, role: 'Student' | 'Teacher' | 'Admin') => {
    try {
      const res = await fetch(`/api/admin/users/${userId}/role`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
        body: JSON.stringify({ role }),
      });
      const json = await res.json();
      if (res.ok && json.success) {
        if (json.user) await syncUserProfileDirectToCloud(json.user);
        onNotify(`রোল পরিবর্তন করে ${role} করা হয়েছে।`);
        await loadOverview(false);
        onRefreshPublic();
      } else {
        onNotify(json.message || 'রোল পরিবর্তন ব্যর্থ হয়েছে।');
      }
    } catch {
      onNotify('সার্ভারের সাথে সংযোগ করা যায়নি।');
    }
  };

  const addCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch('/api/teacher/courses', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
        body: JSON.stringify(newCourse),
      });
      const json = await res.json();
      if (res.ok && json.success) {
        if (json.course) {
          const cloudRes = await syncCourseToCloud(json.course);
          if (!cloudRes.ok) onNotify('কোর্স সার্ভারে সেভ হয়েছে, তবে ক্লাউড সিঙ্কে সতর্কতা ছিল।');
        }
        onNotify('কোর্স স্থায়ীভাবে প্রকাশিত হয়েছে!');
        setNewCourse({ title: '', category: 'HSC', price: 0, originalPrice: 0, lessonsCount: 20, duration: '3 Months', description: '', thumbnail: '' });
        await loadOverview(false);
        onRefreshPublic();
      } else {
        onNotify(json.message || 'কোর্স যোগ করা যায়নি।');
      }
    } catch {
      onNotify('সার্ভার ত্রুটি হয়েছে। আবার চেষ্টা করুন।');
    }
  };

  const deleteCourse = async (courseId: string) => {
    try {
      const res = await fetch(`/api/admin/courses/${courseId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${authToken}` },
      });
      const json = await res.json();
      if (res.ok && json.success) {
        await purgeDeletedItemFromVaults('courses', courseId);
        await deleteCloudItem('courses', courseId);
        onNotify('কোর্স স্থায়ীভাবে মুছে ফেলা হয়েছে।');
        await loadOverview(true);
        onRefreshPublic();
      } else {
        onNotify(json.message || 'কোর্স মুছা যায়নি।');
      }
    } catch {
      onNotify('সার্ভার ত্রুটি হয়েছে।');
    }
  };

  const addAcademicBook = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const cover = newBook.cover || generateBookCoverDataUrl({
        title: newBook.title,
        author: newBook.author || currentUser.name,
        publisher: newBook.publisher || settingsForm.name,
        category: 'Academic',
      });
      const res = await fetch('/api/teacher/books', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
        body: JSON.stringify({ ...newBook, cover }),
      });
      const json = await res.json();
      if (res.ok && json.success) {
        if (json.book) {
          await syncAcademicBookToCloud(json.book);
        }
        onNotify('একাডেমিক বই স্থায়ীভাবে প্রকাশিত হয়েছে!');
        setNewBook({ title: '', author: '', publisher: '', subject: '', class: 'HSC', sector: 'একাডেমিক বই', price: 0, description: '', cover: '', pdfData: '' });
        await loadOverview(false);
        onRefreshPublic();
      } else {
        onNotify(json.message || 'বই যোগ করা যায়নি।');
      }
    } catch {
      onNotify('সার্ভার ত্রুটি হয়েছে।');
    }
  };

  const deleteAcademicBook = async (bookId: string) => {
    try {
      const res = await fetch(`/api/admin/books/${bookId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${authToken}` },
      });
      const json = await res.json();
      if (res.ok && json.success) {
        await purgeDeletedItemFromVaults('academicBooks', bookId);
        await deleteCloudItem('academic_books', bookId);
        onNotify(json.message || 'একাডেমিক বই স্থায়ীভাবে মুছে ফেলা হয়েছে।');
        await loadOverview(true);
        onRefreshPublic();
      } else {
        onNotify(json.message || 'বই মুছা যায়নি।');
      }
    } catch {
      onNotify('সার্ভার ত্রুটি হয়েছে।');
    }
  };

  const deleteReaderBook = async (bookId: string) => {
    try {
      const res = await fetch(`/api/admin/reader-books/${bookId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${authToken}` },
      });
      const json = await res.json();
      if (res.ok && json.success) {
        await purgeDeletedItemFromVaults('readerBooks', bookId);
        await deleteCloudItem('reader_books', bookId);
        onNotify(json.message || 'বইটি স্থায়ীভাবে মুছে ফেলা হয়েছে।');
        await loadOverview(true);
        onRefreshPublic();
      } else {
        onNotify(json.message || 'বই মুছা যায়নি।');
      }
    } catch {
      onNotify('সার্ভার ত্রুটি হয়েছে।');
    }
  };

  const deleteVideoClassConfirmed = async (vcId: string) => {
    try {
      const res = await fetch(`/api/admin/video-classes/${vcId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${authToken}` },
      });
      const json = await res.json();
      if (res.ok && json.success) {
        await purgeDeletedItemFromVaults('videoClasses', vcId);
        await deleteCloudItem('video_classes', vcId);
        onNotify(json.message || 'ভিডিও ক্লাস স্থায়ীভাবে মুছে ফেলা হয়েছে।');
        await loadOverview(true);
        onRefreshPublic();
      } else {
        onNotify(json.message || 'ভিডিও ক্লাস মুছা যায়নি।');
      }
    } catch {
      onNotify('সার্ভার ত্রুটি হয়েছে।');
    }
  };

  const executeConfirmedDelete = async () => {
    if (!pendingDeleteTarget) return;
    setIsDeletingTarget(true);
    try {
      if (pendingDeleteTarget.type === 'academicBook') {
        await deleteAcademicBook(pendingDeleteTarget.id);
      } else if (pendingDeleteTarget.type === 'readerBook') {
        await deleteReaderBook(pendingDeleteTarget.id);
      } else if (pendingDeleteTarget.type === 'videoClass') {
        await deleteVideoClassConfirmed(pendingDeleteTarget.id);
      }
      setPendingDeleteTarget(null);
    } finally {
      setIsDeletingTarget(false);
    }
  };

  const handleParseYoutube = async (urlVal?: string) => {
    const targetUrl = (urlVal !== undefined ? urlVal : newVideoClass.youtubeUrl).trim();
    if (!targetUrl) return;
    setParsingYoutube(true);
    try {
      const res = await fetch('/api/utils/parse-youtube', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
        body: JSON.stringify({ youtubeUrl: targetUrl }),
      });
      const json = await res.json();
      if (res.ok && json.success) {
        setNewVideoClass((prev) => ({
          ...prev,
          youtubeUrl: targetUrl,
          title: json.title || prev.title,
          thumbnail: json.thumbnail || prev.thumbnail,
        }));
        onNotify('ইউটিউব ভিডিওর শিরোনাম ও থাম্বনেল স্বয়ংক্রিয়ভাবে যুক্ত হয়েছে!');
      } else {
        onNotify(json.message || 'সঠিক ইউটিউব লিংক দিন।');
      }
    } catch {
      onNotify('ইউটিউব তথ্য আনা যায়নি।');
    } finally {
      setParsingYoutube(false);
    }
  };

  const addVideoClass = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch('/api/admin/video-classes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
        body: JSON.stringify(newVideoClass),
      });
      const json = await res.json();
      if (res.ok && json.success) {
        if (json.videoClass) {
          await syncVideoClassToCloud(json.videoClass);
        }
        onNotify('গুরুত্বপূর্ণ ভিডিও ক্লাস স্থায়ীভাবে প্রকাশিত হয়েছে!');
        setNewVideoClass({ youtubeUrl: '', title: '', thumbnail: '', subject: 'HSC / SSC', instructor: '', description: '' });
        await loadOverview(false);
        onRefreshPublic();
      } else {
        onNotify(json.message || 'ভিডিও ক্লাস যোগ করা যায়নি।');
      }
    } catch {
      onNotify('সার্ভার ত্রুটি হয়েছে।');
    }
  };

  const addClothProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch('/api/admin/cloth-products', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
        body: JSON.stringify(newCloth),
      });
      const json = await res.json();
      if (res.ok && json.success) {
        if (json.product) {
          await syncClothProductToCloud(json.product);
        }
        onNotify('ক্লোথ স্টোরে নতুন পোশাক স্থায়ীভাবে যুক্ত হয়েছে!');
        setNewCloth({ name: '', category: 'T-Shirt', price: 450, originalPrice: 550, sizes: 'M, L, XL, XXL', color: 'Black', image: '', description: '' });
        await loadOverview(false);
        onRefreshPublic();
      } else {
        onNotify(json.message || 'প্রোডাক্ট যোগ করা যায়নি।');
      }
    } catch {
      onNotify('সার্ভার ত্রুটি হয়েছে।');
    }
  };

  const addResource = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch('/api/admin/resources', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
        body: JSON.stringify(newResource),
      });
      const json = await res.json();
      if (res.ok && json.success) {
        if (json.resource) {
          await syncResourceToCloud(json.resource);
        }
        onNotify('ফ্রি রিসোর্স স্থায়ীভাবে যুক্ত হয়েছে!');
        setNewResource({ title: '', category: 'Class Notes', class: 'HSC', size: 'PDF', content: '', fileData: '' });
        await loadOverview(false);
        onRefreshPublic();
      } else {
        onNotify(json.message || 'রিসোর্স যোগ করা যায়নি।');
      }
    } catch {
      onNotify('সার্ভার ত্রুটি হয়েছে।');
    }
  };

  const deleteResource = async (resId: string) => {
    try {
      const res = await fetch(`/api/admin/resources/${resId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${authToken}` },
      });
      const json = await res.json();
      if (res.ok && json.success) {
        await purgeDeletedItemFromVaults('resources', resId);
        await deleteCloudItem('resources', resId);
        onNotify('রিসোর্স মুছে ফেলা হয়েছে।');
        await loadOverview(false);
        onRefreshPublic();
      } else {
        onNotify(json.message || 'রিসোর্স মুছা যায়নি।');
      }
    } catch {
      onNotify('সার্ভার ত্রুটি হয়েছে।');
    }
  };

  const addBranch = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch('/api/admin/offline-branches', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
        body: JSON.stringify(newBranch),
      });
      const json = await res.json();
      if (res.ok && json.success) {
        if (json.branch) {
          await syncOfflineBranchToCloud(json.branch);
        }
        onNotify('নতুন অফলাইন ব্রাঞ্চ স্থায়ীভাবে যুক্ত হয়েছে!');
        setNewBranch({ name: '', address: '', phone: '', rooms: '', notice: '' });
        await loadOverview(false);
        onRefreshPublic();
      } else {
        onNotify(json.message || 'ব্রাঞ্চ যোগ করা যায়নি।');
      }
    } catch {
      onNotify('সার্ভার ত্রুটি হয়েছে।');
    }
  };

  const addBatch = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch('/api/admin/offline-batches', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
        body: JSON.stringify(newBatch),
      });
      const json = await res.json();
      if (res.ok && json.success) {
        if (json.batch) {
          await syncOfflineBatchToCloud(json.batch);
        }
        onNotify('নতুন অফলাইন ব্যাচ স্থায়ীভাবে যুক্ত হয়েছে!');
        setNewBatch({ name: '', branch: '', room: '', instructor: '', schedule: '', capacity: 40, monthlyFee: 0 });
        await loadOverview(false);
        onRefreshPublic();
      } else {
        onNotify(json.message || 'ব্যাচ যোগ করা যায়নি।');
      }
    } catch {
      onNotify('সার্ভার ত্রুটি হয়েছে।');
    }
  };

  const addDraftQuestion = () => {
    if (!newExam.qText.trim() || !newExam.opt0.trim() || !newExam.opt1.trim()) {
      onNotify('প্রশ্ন ও কমপক্ষে ২টি অপশন লিখুন।');
      return;
    }
    const qItem: ExamQuestion = {
      id: `q-${Date.now()}-${draftExamQuestions.length + 1}`,
      question: newExam.qText.trim(),
      options: [newExam.opt0.trim(), newExam.opt1.trim(), newExam.opt2.trim() || '—', newExam.opt3.trim() || '—'],
      correctIndex: Number(newExam.correctIndex),
    };
    setDraftExamQuestions((prev) => [...prev, qItem]);
    setNewExam((prev) => ({ ...prev, qText: '', opt0: '', opt1: '', opt2: '', opt3: '', correctIndex: 0 }));
    onNotify(`প্রশ্ন #${draftExamQuestions.length + 1} তালিকায় যুক্ত হয়েছে!`);
  };

  const addExam = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const combinedQuestions: ExamQuestion[] = [...draftExamQuestions];
      if (newExam.qText.trim() && newExam.opt0.trim() && newExam.opt1.trim()) {
        combinedQuestions.push({
          id: `q-${Date.now()}-${combinedQuestions.length + 1}`,
          question: newExam.qText.trim(),
          options: [newExam.opt0.trim(), newExam.opt1.trim(), newExam.opt2.trim() || '—', newExam.opt3.trim() || '—'],
          correctIndex: Number(newExam.correctIndex),
        });
      }
      if (combinedQuestions.length === 0) {
        onNotify('কমপক্ষে একটি MCQ প্রশ্ন যুক্ত করুন।');
        return;
      }
      const res = await fetch('/api/teacher/exams', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
        body: JSON.stringify({
          title: newExam.title,
          subject: newExam.subject,
          totalMarks: newExam.totalMarks || combinedQuestions.length,
          durationMinutes: newExam.durationMinutes,
          questions: combinedQuestions,
        }),
      });
      const json = await res.json();
      if (res.ok && json.success) {
        if (json.exam) {
          await syncExamToCloud(json.exam);
        }
        onNotify('নতুন পরীক্ষা স্থায়ীভাবে প্রকাশিত হয়েছে!');
        setNewExam({ title: '', subject: '', totalMarks: 10, durationMinutes: 20, qText: '', opt0: '', opt1: '', opt2: '', opt3: '', correctIndex: 0 });
        setDraftExamQuestions([]);
        await loadOverview(false);
        onRefreshPublic();
      } else {
        onNotify(json.message || 'পরীক্ষা তৈরি করা যায়নি।');
      }
    } catch {
      onNotify('সার্ভার ত্রুটি হয়েছে।');
    }
  };

  const deleteExam = async (examId: string) => {
    try {
      const res = await fetch(`/api/admin/exams/${examId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${authToken}` },
      });
      const json = await res.json();
      if (res.ok && json.success) {
        await purgeDeletedItemFromVaults('exams', examId);
        await deleteCloudItem('exams', examId);
        await deleteCloudItem('exam_answer_keys', examId);
        onNotify('পরীক্ষাটি মুছে ফেলা হয়েছে।');
        await loadOverview(true);
        onRefreshPublic();
      } else {
        onNotify(json.message || 'পরীক্ষা মুছা যায়নি।');
      }
    } catch {
      onNotify('সার্ভার ত্রুটি হয়েছে।');
    }
  };

  const verifyPayment = async (id: string, status: 'Verified' | 'Rejected') => {
    try {
      const res = await fetch(`/api/admin/payments/${id}/verify`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
        body: JSON.stringify({ status }),
      });
      const json = await res.json();
      if (res.ok && json.success) {
        if (json.payment) await syncOrderDirectToCloud(json.payment);
        onNotify(`পেমেন্ট ${status === 'Verified' ? 'অনুমোদিত' : 'বাতিল'} হয়েছে।`);
        await loadOverview(false);
        onRefreshPublic();
      } else {
        onNotify(json.message || 'পেমেন্ট আপডেট করা যায়নি।');
      }
    } catch {
      onNotify('সার্ভার ত্রুটি হয়েছে।');
    }
  };

  const approveCourse = async (id: string, status: 'Published' | 'Rejected') => {
    try {
      const res = await fetch(`/api/admin/courses/${id}/status`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
        body: JSON.stringify({ status }),
      });
      const json = await res.json();
      if (res.ok && json.success) {
        if (json.course) await syncCourseToCloud(json.course);
        onNotify(`কোর্স ${status === 'Published' ? 'অনুমোদিত' : 'বাতিল'} হয়েছে।`);
        await loadOverview(false);
        onRefreshPublic();
      } else {
        onNotify(json.message || 'কোর্স আপডেট করা যায়নি।');
      }
    } catch {
      onNotify('সার্ভার ত্রুটি হয়েছে।');
    }
  };

  const approveBook = async (id: string, status: 'Published' | 'Rejected') => {
    try {
      const res = await fetch(`/api/admin/books/${id}/status`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
        body: JSON.stringify({ status }),
      });
      const json = await res.json();
      if (res.ok && json.success) {
        if (json.book) await syncAcademicBookToCloud(json.book);
        onNotify(`বই ${status === 'Published' ? 'অনুমোদিত' : 'বাতিল'} হয়েছে।`);
        await loadOverview(false);
        onRefreshPublic();
      } else {
        onNotify(json.message || 'বই আপডেট করা যায়নি।');
      }
    } catch {
      onNotify('সার্ভার ত্রুটি হয়েছে।');
    }
  };

  const sendNotification = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch('/api/admin/notifications', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
        body: JSON.stringify(newNotif),
      });
      const json = await res.json();
      if (res.ok && json.success) {
        if (json.notification) await syncNotificationToCloud(json.notification);
        onNotify('নোটিশ স্থায়ীভাবে পাঠানো হয়েছে!');
        setNewNotif({ title: '', message: '', audience: 'All' });
        await loadOverview(false);
        onRefreshPublic();
      } else {
        onNotify(json.message || 'নোটিশ পাঠানো যায়নি।');
      }
    } catch {
      onNotify('সার্ভার ত্রুটি হয়েছে।');
    }
  };

  const deleteNotification = async (notifId: string) => {
    try {
      const res = await fetch(`/api/admin/notifications/${notifId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${authToken}` },
      });
      const json = await res.json();
      if (res.ok && json.success) {
        await purgeDeletedItemFromVaults('notifications', notifId);
        await deleteCloudItem('notifications', notifId);
        onNotify('নোটিশ মুছে ফেলা হয়েছে।');
        await loadOverview(true);
        onRefreshPublic();
      } else {
        onNotify(json.message || 'নোটিশ মুছা যায়নি।');
      }
    } catch {
      onNotify('সার্ভার ত্রুটি হয়েছে।');
    }
  };

  const updateInquiryStatus = async (inqId: string, status: 'New' | 'Contacted' | 'Resolved') => {
    try {
      const adminNote = inquiryNotes[inqId] !== undefined ? inquiryNotes[inqId] : undefined;
      const res = await fetch(`/api/admin/inquiries/${inqId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
        body: JSON.stringify({ status, ...(adminNote !== undefined ? { adminNote } : {}) }),
      });
      const json = await res.json();
      if (res.ok && json.success) {
        onNotify('গ্রাহকের তথ্যের স্ট্যাটাস আপডেট হয়েছে!');
        await loadOverview(true);
      } else {
        onNotify(json.message || 'আপডেট করা যায়নি।');
      }
    } catch {
      onNotify('সার্ভার ত্রুটি হয়েছে।');
    }
  };

  const deleteInquiry = async (inqId: string) => {
    try {
      const res = await fetch(`/api/admin/inquiries/${inqId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${authToken}` },
      });
      const json = await res.json();
      if (res.ok && json.success) {
        await purgeDeletedItemFromVaults('customerInquiries', inqId);
        await deleteCloudItem('customer_inquiries', inqId);
        onNotify('গ্রাহকের তথ্য মুছে ফেলা হয়েছে।');
        await loadOverview(true);
      } else {
        onNotify(json.message || 'তথ্য মুছা যায়নি।');
      }
    } catch {
      onNotify('সার্ভার ত্রুটি হয়েছে।');
    }
  };

  const saveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch('/api/admin/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
        body: JSON.stringify(settingsForm),
      });
      const json = await res.json();
      if (res.ok && json.success) {
        if (json.academySettings) {
          await syncAcademySettingsToCloud(json.academySettings, data?.entertainmentFeaturedContent);
        }
        onNotify('অ্যাকাডেমি সেটিংস ও যোগাযোগের তথ্য স্থায়ীভাবে সংরক্ষিত হয়েছে!');
        await loadOverview(false);
        onRefreshPublic();
      } else {
        onNotify(json.message || 'সেটিংস সংরক্ষণ ব্যর্থ হয়েছে।');
      }
    } catch {
      onNotify('সার্ভার ত্রুটি হয়েছে।');
    }
  };

  const handleFileUpdate = async (e: React.ChangeEvent<HTMLInputElement>, field: 'logo' | 'heroCover' | 'maleTeacherAvatar' | 'femaleTeacherAvatar') => {
    const file = e.target.files?.[0];
    if (!file || !settingsForm) return;
    const dataUrl = await compressImageFileToDataUrl(file);
    setSettingsForm({ ...settingsForm, [field]: dataUrl });
  };

  const deletePost = async (postId: string) => {
    try {
      const res = await fetch(`/api/posts/${postId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${authToken}` },
      });
      const json = await res.json();
      if (res.ok && json.success) {
        await purgeDeletedItemFromVaults('posts', postId);
        await deleteCloudItem('posts', postId);
        onNotify('আর্টিকেল/ব্লগ মুছে ফেলা হয়েছে।');
        await loadOverview(true);
        onRefreshPublic();
      } else {
        onNotify(json.message || 'পোস্ট মুছা যায়নি।');
      }
    } catch {
      onNotify('সার্ভার ত্রুটি হয়েছে।');
    }
  };

  // Student Skills Admin actions
  const updateAdminSkill = async (
    id: string,
    payload: {
      moderationStatus?: string;
      moderationNote?: string;
      featured?: boolean;
      title?: string;
      categoryGroupId?: string;
      specificSkill?: string;
      description?: string;
    },
    successMsg: string
  ) => {
    try {
      const res = await fetch(`/api/admin/skills/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (res.ok && json.success) {
        if (json.submission) await syncSkillSubmissionDirectToCloud(json.submission);
        onNotify(successMsg);
        await loadOverview(false);
        onRefreshPublic();
      } else {
        onNotify(json.message || 'আপডেট করা যায়নি।');
      }
    } catch {
      onNotify('সার্ভার ত্রুটি হয়েছে।');
    }
  };

  const deleteAdminSkill = async (id: string) => {
    try {
      const res = await fetch(`/api/admin/skills/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${authToken}` },
      });
      const json = await res.json();
      if (res.ok && json.success) {
        await purgeDeletedItemFromVaults('skillSubmissions', id);
        await deleteCloudItem('skill_submissions', id);
        setConfirmDeleteSkillId(null);
        onNotify('শিক্ষার্থীর কাজটি স্থায়ীভাবে মুছে ফেলা হয়েছে।');
        await loadOverview(false);
        onRefreshPublic();
      } else {
        onNotify(json.message || 'কাজটি মুছা যায়নি।');
      }
    } catch {
      onNotify('সার্ভার ত্রুটি হয়েছে।');
    }
  };

  const createSkillCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch('/api/admin/skill-categories', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
        body: JSON.stringify(newCategoryForm),
      });
      const json = await res.json();
      if (res.ok && json.success) {
        if (json.category) await syncSkillCategoryToCloud(json.category);
        onNotify('নতুন দক্ষতা ক্যাটাগরি যোগ করা হয়েছে!');
        setNewCategoryForm({ nameBn: '', nameEn: '', skills: '' });
        await loadOverview(false);
        onRefreshPublic();
      } else {
        onNotify(json.message || 'ক্যাটাগরি যোগ করা যায়নি।');
      }
    } catch {
      onNotify('সার্ভার ত্রুটি হয়েছে।');
    }
  };

  const addSkillToGroup = async (groupId: string) => {
    const skillName = (addSkillDrafts[groupId] || '').trim();
    if (!skillName) return;
    try {
      const res = await fetch(`/api/admin/skill-categories/${groupId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
        body: JSON.stringify({ addSkill: skillName }),
      });
      const json = await res.json();
      if (res.ok && json.success) {
        if (json.category) await syncSkillCategoryToCloud(json.category);
        setAddSkillDrafts((prev) => ({ ...prev, [groupId]: '' }));
        onNotify(`"${skillName}" দক্ষতা ক্যাটাগরিতে যুক্ত হয়েছে।`);
        await loadOverview(false);
        onRefreshPublic();
      } else {
        onNotify(json.message || 'দক্ষতা যুক্ত করা যায়নি।');
      }
    } catch {
      onNotify('সার্ভার ত্রুটি হয়েছে।');
    }
  };

  const reviewCustomSkillRequest = async (id: string, status: 'Approved' | 'Rejected') => {
    try {
      const res = await fetch(`/api/admin/custom-skill-requests/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
        body: JSON.stringify({ status }),
      });
      const json = await res.json();
      if (res.ok && json.success) {
        onNotify(status === 'Approved' ? 'কাস্টম দক্ষতার আবেদন অনুমোদিত ও ক্যাটাগরিতে যুক্ত হয়েছে!' : 'আবেদন বাতিল করা হয়েছে।');
        await loadOverview(true);
        onRefreshPublic();
      } else {
        onNotify(json.message || 'আবেদন আপডেট করা যায়নি।');
      }
    } catch {
      onNotify('সার্ভার ত্রুটি হয়েছে।');
    }
  };

  const reviewSkillReport = async (id: string, status: 'Reviewed' | 'Dismissed', removeSubmission = false) => {
    try {
      const res = await fetch(`/api/admin/skill-reports/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
        body: JSON.stringify({ status, removeSubmission }),
      });
      const json = await res.json();
      if (res.ok && json.success) {
        onNotify(removeSubmission ? 'রিপোর্ট যাচাই করে পোস্টটি স্থগিত করা হয়েছে।' : 'রিপোর্ট আপডেট করা হয়েছে।');
        await loadOverview(true);
        onRefreshPublic();
      } else {
        onNotify(json.message || 'রিপোর্ট আপডেট করা যায়নি।');
      }
    } catch {
      onNotify('সার্ভার ত্রুটি হয়েছে।');
    }
  };

  const totalRevenue = (data.payments as Payment[])
    .filter((p) => p.status === 'Verified')
    .reduce((acc, p) => acc + (p.amount || 0), 0);

  const inquiriesList = (data.customerInquiries || []) as CustomerInquiry[];
  const newInquiriesCount = inquiriesList.filter((i) => i.status === 'New').length;

  const downloadJsonBackup = () => {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `excellence-backup-${new Date().toISOString().split('T')[0]}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    onNotify('সম্পূর্ণ ওয়েবসাইটের ব্যাকআপ ফাইল ডাউনলোড হয়েছে!');
  };

  const restoreJsonBackup = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const res = await fetch('/api/admin/restore-from-cloud', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
        body: JSON.stringify({ ...parsed, replace: true }),
      });
      const json = await res.json();
      if (res.ok && json.success) {
        onNotify('ব্যাকআপ ফাইল থেকে সকল তথ্য সফলভাবে পুনরুদ্ধার করা হয়েছে!');
        await loadOverview(true);
        onRefreshPublic();
      } else {
        onNotify(json.message || 'ব্যাকআপ রিস্টোর করা যায়নি।');
      }
    } catch {
      onNotify('সঠিক JSON ব্যাকআপ ফাইল নির্বাচন করুন।');
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-6">
        <div>
          <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
            <ShieldCheck className="w-7 h-7 text-sky-500" /> সুপার অ্যাডমিন কন্ট্রোল সেন্টার
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            অনুমোদিত অ্যাডমিন: {currentUser.email} · সকল শিক্ষার্থী, শিক্ষক, বই, ব্রাঞ্চ, গ্রাহক তথ্য ও পেমেন্ট নিয়ন্ত্রণ
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => setSection('settings')}
            className="px-3.5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs inline-flex items-center gap-2 text-left"
          >
            <Smartphone className="w-4 h-4 shrink-0" /> <span>বইয়ের অ্যাপে প্রবেশ করুন (লিংক সেট করুন)</span>
          </button>
          <button
            onClick={onOpenReaderApp}
            className="px-3.5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-xs inline-flex items-center gap-2 text-left"
          >
            <BookOpenCheck className="w-4 h-4 shrink-0" /> <span>'একাডেমিক পড়ার বাহিরে' বই যোগ করুন</span>
          </button>
        </div>
      </div>

      {/* Permanent Cloud Storage Status & Backup Bar */}
      <div
        className={`rounded-2xl border p-4 flex flex-col md:flex-row md:items-center justify-between gap-4 ${
          cloudReady
            ? 'border-emerald-500/30 bg-emerald-500/10'
            : 'border-amber-500/30 bg-amber-500/10'
        }`}
      >
        <div className="flex items-start gap-3">
          {cloudReady ? (
            <Cloud className="w-6 h-6 text-emerald-500 shrink-0 mt-0.5" />
          ) : (
            <CloudOff className="w-6 h-6 text-amber-500 shrink-0 mt-0.5" />
          )}
          <div>
            <h4 className="font-extrabold text-sm text-slate-900 dark:text-white">
              {cloudReady
                ? 'স্থায়ী Google ক্লাউড ডেটাবেজ সক্রিয় রয়েছে'
                : 'স্থায়ী Google ক্লাউড সিঙ্ক সংযুক্ত করুন (অবশ্য করণীয়)'}
            </h4>
            <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
              {cloudReady
                ? `আপনি যেকোনো কোর্স, বই, পোশাক বা সেটিংস যোগ করলে এবং গ্রাহকের সব তথ্য স্থায়ীভাবে Firestore ক্লাউডে সংরক্ষিত থাকবে${lastSyncedAt ? ` (সর্বশেষ সিঙ্ক: ${lastSyncedAt})` : ''}।`
                : 'সার্ভার রিস্টার্ট হলেও যেন অ্যাডমিনের কোনো তথ্য বা গ্রাহকের তথ্য কখনোই মুছে না যায়, তার জন্য একবার আপনার অনুমোদিত অ্যাডমিন Google অ্যাকাউন্ট কানেক্ট করুন।'}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {!cloudReady ? (
            <button
              type="button"
              disabled={cloudSyncing}
              onClick={connectGoogleCloudSync}
              className="px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-extrabold text-xs inline-flex items-center gap-2"
            >
              <Cloud className="w-4 h-4" />
              <span>{cloudSyncing ? 'সংযোগ হচ্ছে...' : 'Google ক্লাউড সিঙ্ক চালু করুন'}</span>
            </button>
          ) : (
            <button
              type="button"
              disabled={cloudSyncing}
              onClick={manualCloudBackup}
              className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs inline-flex items-center gap-2"
            >
              <RefreshCw className={`w-4 h-4 ${cloudSyncing ? 'animate-spin' : ''}`} />
              <span>{cloudSyncing ? 'সিঙ্ক হচ্ছে...' : 'ক্লাউডে ব্যাকআপ সিঙ্ক করুন'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={downloadJsonBackup}
            className="px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold inline-flex items-center gap-1.5"
          >
            <Download className="w-4 h-4 text-sky-500" /> JSON ব্যাকআপ
          </button>
        </div>
      </div>

      {/* Section Nav */}
      <div className="flex overflow-x-auto sm:flex-wrap gap-2 pb-1 -mx-1 px-1">
        {[
          { id: 'overview', label: 'ওভারভিউ' },
          { id: 'inquiries', label: `গ্রাহক তথ্য ও যোগাযোগ (${inquiriesList.length}${newInquiriesCount > 0 ? ` · ${newInquiriesCount} নতুন` : ''})` },
          { id: 'users', label: `শিক্ষার্থী ও রোল (${data.users.length})` },
          { id: 'student-skills', label: `Student Skills Management (${(data.skillSubmissions || []).length})` },
          { id: 'entertainment', label: `Knowledge & Entertainment Management (${(data.entertainmentVideos || []).length})` },
          { id: 'courses', label: `কোর্স (${data.courses.length})` },
          { id: 'video-classes', label: `গুরুত্বপূর্ণ ভিডিও ক্লাস (${(data.videoClasses || []).length})` },
          { id: 'books', label: `একাডেমিক বই (${data.academicBooks.length})` },
          { id: 'cloth-store', label: `ক্লোথ স্টোর (${(data.clothProducts || []).length})` },
          { id: 'resources', label: `ফ্রি রিসোর্স (${data.resources.length})` },
          { id: 'articles', label: `আর্টিকেল ও ব্লগ (${(data.posts || []).length})` },
          { id: 'offline', label: `অফলাইন ব্রাঞ্চ (${data.offlineBranches.length})` },
          { id: 'exams', label: `পরীক্ষা (${data.exams.length})` },
          { id: 'payments', label: `পেমেন্ট ও অর্ডার (${data.payments.length})` },
          { id: 'settings', label: 'অ্যাকাডেমি সেটিংস ও বইয়ের অ্যাপ লিংক' },
          { id: 'logs', label: 'অ্যাক্টিভিটি লগ' },
        ].map((tab) => (
          <button
            key={tab.id}
            onClick={() => setSection(tab.id as any)}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition whitespace-nowrap shrink-0 ${
              section === tab.id
                ? 'bg-sky-600 text-white'
                : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* OVERVIEW */}
      {section === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              { label: 'মোট নিবন্ধিত ব্যবহারকারী', value: data.users.length, icon: Users },
              { label: 'প্রকাশিত কোর্স', value: data.courses.length, icon: GraduationCap },
              { label: 'সর্বমোট বই (একাডেমিক + রিডার)', value: data.academicBooks.length + data.readerBooks.length, icon: BookOpen },
              { label: 'যাচাইকৃত আয়', value: `৳${totalRevenue.toLocaleString()}`, icon: CreditCard },
            ].map((card, idx) => (
              <div key={idx} className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
                <card.icon className="w-5 h-5 text-sky-500 mb-3" />
                <p className="text-2xl font-extrabold tabular-nums">{card.value}</p>
                <p className="text-xs text-slate-500 mt-1">{card.label}</p>
              </div>
            ))}
          </div>

          <form onSubmit={sendNotification} className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
            <h3 className="font-bold text-base flex items-center gap-2"><Bell className="w-4 h-4 text-sky-500" /> সকল শিক্ষার্থীকে নোটিশ পাঠান</h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input type="text" required placeholder="নোটিশের শিরোনাম" value={newNotif.title} onChange={(e) => setNewNotif({ ...newNotif, title: e.target.value })} className="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm" />
              <input type="text" required placeholder="বিস্তারিত বার্তা..." value={newNotif.message} onChange={(e) => setNewNotif({ ...newNotif, message: e.target.value })} className="sm:col-span-2 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm" />
            </div>
            <button type="submit" className="px-5 py-2.5 rounded-xl bg-sky-600 text-white text-xs font-bold">নোটিশ প্রকাশ করুন</button>
          </form>

          {(data.notifications || []).length > 0 && (
            <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-3">
              <h3 className="font-bold text-base">প্রকাশিত নোটিশসমূহ</h3>
              {(data.notifications as NotificationItem[]).map((n) => (
                <div key={n.id} className="p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4 text-xs">
                  <div>
                    <p className="font-bold text-sm">{n.title}</p>
                    <p className="text-slate-500 mt-0.5">{n.message} · {n.date}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => deleteNotification(n.id)}
                    className="p-2 text-rose-500 hover:bg-rose-500/10 rounded-lg shrink-0"
                    aria-label="নোটিশ মুছুন"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* CUSTOMER INQUIRIES */}
      {section === 'inquiries' && (
        <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-bold text-lg flex items-center gap-2">
                <MessageSquare className="w-5 h-5 text-sky-500" /> গ্রাহকদের প্রেরিত সকল তথ্য ও যোগাযোগ ({inquiriesList.length})
              </h3>
              <p className="text-xs text-slate-500 mt-1">
                গ্রাহক, অভিভাবক বা শিক্ষার্থীরা ওয়েবসাইটের ফর্ম বা ক্লোথ অর্ডার থেকে যে তথ্য দেন তা এখানে স্থায়ীভাবে সংরক্ষিত থাকে।
              </p>
            </div>
          </div>

          {inquiriesList.length === 0 ? (
            <div className="p-10 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 text-center text-sm text-slate-500">
              এখনো কোনো গ্রাহকের তথ্য বা বার্তা জমা পড়েনি।
            </div>
          ) : (
            <div className="space-y-4">
              {inquiriesList.map((inq) => (
                <div key={inq.id} className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/60 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-extrabold text-base text-slate-900 dark:text-white">{inq.name}</span>
                        <span className="px-2.5 py-0.5 rounded-lg bg-sky-500/15 text-sky-600 dark:text-sky-400 text-[11px] font-bold">
                          {inq.inquiryType}
                        </span>
                        <span
                          className={`px-2.5 py-0.5 rounded-lg text-[11px] font-extrabold ${
                            inq.status === 'Resolved'
                              ? 'bg-emerald-500/15 text-emerald-600'
                              : inq.status === 'Contacted'
                              ? 'bg-amber-500/15 text-amber-600'
                              : 'bg-rose-500/15 text-rose-600'
                          }`}
                        >
                          {inq.status === 'New' ? 'নতুন' : inq.status === 'Contacted' ? 'যোগাযোগকৃত' : 'সমাধান হয়েছে'}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600 dark:text-slate-300">
                        <span className="inline-flex items-center gap-1 font-bold">
                          <Phone className="w-3.5 h-3.5 text-emerald-500" /> {inq.phone}
                        </span>
                        {inq.email && (
                          <span className="inline-flex items-center gap-1">
                            <Mail className="w-3.5 h-3.5 text-sky-500" /> {inq.email}
                          </span>
                        )}
                        <span className="text-slate-400">{inq.date}</span>
                      </div>
                      {inq.subject && <p className="text-xs font-bold text-slate-700 dark:text-slate-200 pt-1">বিষয়: {inq.subject}</p>}
                      <p className="text-sm text-slate-700 dark:text-slate-200 whitespace-pre-line pt-1">{inq.message}</p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => updateInquiryStatus(inq.id, 'Contacted')}
                        className="px-3 py-1.5 rounded-xl bg-amber-500 text-slate-950 text-xs font-bold"
                      >
                        যোগাযোগ করা হয়েছে
                      </button>
                      <button
                        type="button"
                        onClick={() => updateInquiryStatus(inq.id, 'Resolved')}
                        className="px-3 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-bold inline-flex items-center gap-1"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" /> সম্পন্ন
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteInquiry(inq.id)}
                        className="p-2 text-rose-500 hover:bg-rose-500/10 rounded-lg"
                        aria-label="তথ্য মুছুন"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-col sm:flex-row gap-2 pt-2 border-t border-slate-200/70 dark:border-slate-800">
                    <input
                      type="text"
                      value={inquiryNotes[inq.id] !== undefined ? inquiryNotes[inq.id] : inq.adminNote || ''}
                      onChange={(e) => setInquiryNotes((prev) => ({ ...prev, [inq.id]: e.target.value }))}
                      placeholder="অ্যাডমিন নোট লিখুন (যেমন: কল করে বিস্তারিত জানানো হয়েছে)..."
                      className="flex-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => updateInquiryStatus(inq.id, inq.status)}
                      className="px-4 py-2 rounded-xl bg-slate-800 dark:bg-sky-600 text-white text-xs font-bold"
                    >
                      নোট সংরক্ষণ করুন
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* USERS & ROLE MANAGEMENT */}
      {section === 'users' && (
        <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="p-6 border-b border-slate-100 dark:border-slate-800">
            <h3 className="font-bold text-lg">সকল শিক্ষার্থী, শিক্ষক ও রোল নিয়ন্ত্রণ</h3>
            <p className="text-xs text-slate-500">যে কোনো অ্যাকাউন্টকে Teacher করলে তা স্বয়ংক্রিয়ভাবে 'আমাদের শিক্ষকবৃন্দ' বিভাগে প্রদর্শিত হবে।</p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-950 text-slate-500">
                <tr>
                  <th className="p-4">নাম ও প্রতিষ্ঠান</th>
                  <th className="p-4">ইমেইল ও মোবাইল</th>
                  <th className="p-4">পিতা-মাতা ও বিভাগ</th>
                  <th className="p-4">বর্তমান রোল</th>
                  <th className="p-4">রোল পরিবর্তন</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {(data.users as User[]).map((u) => (
                  <tr key={u.id}>
                    <td className="p-4">
                      <p className="font-bold text-sm">{u.name}</p>
                      <p className="text-slate-500">{u.institution || '—'} · {u.classLevel}</p>
                    </td>
                    <td className="p-4">
                      <p>{u.email || '—'}</p>
                      <p className="text-slate-500">{u.mobile || '—'}</p>
                    </td>
                    <td className="p-4">
                      <p>{u.fatherName ? `পিতা: ${u.fatherName}` : '—'}</p>
                      <p className="text-slate-500">{u.department}</p>
                    </td>
                    <td className="p-4 font-bold">{u.role}</td>
                    <td className="p-4">
                      <select
                        value={u.role}
                        onChange={(e) => changeUserRole(u.id, e.target.value as any)}
                        className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-bold"
                      >
                        <option value="Student">Student</option>
                        <option value="Teacher">Teacher</option>
                        <option value="Admin">Admin</option>
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* STUDENT SKILLS MANAGEMENT */}
      {section === 'student-skills' && (() => {
        const allWorks = (data.skillSubmissions || []) as SkillSubmission[];
        const skillCats = (data.skillCategories || []) as SkillCategoryGroup[];
        const customRequests = (data.customSkillRequests || []) as CustomSkillRequest[];
        const reports = (data.skillReports || []) as SkillReport[];

        const pendingCount = allWorks.filter((w) => w.moderationStatus === 'Pending').length;
        const approvedCount = allWorks.filter((w) => w.moderationStatus === 'Approved').length;
        const featuredCount = allWorks.filter((w) => w.featured).length;
        const pendingRequestsCount = customRequests.filter((r) => r.status === 'Pending').length;
        const openReportsCount = reports.filter((r) => r.status === 'Open').length;

        const filteredWorks = allWorks.filter((w) => {
          const matchStatus = skillStatusFilter === 'All' || w.moderationStatus === skillStatusFilter;
          const q = skillSearch.trim().toLowerCase();
          const matchQ =
            !q ||
            w.title.toLowerCase().includes(q) ||
            w.ownerName.toLowerCase().includes(q) ||
            w.specificSkill.toLowerCase().includes(q) ||
            w.categoryName.toLowerCase().includes(q);
          return matchStatus && matchQ;
        });

        // Per-student stats
        const studentStatsMap = new Map<string, { name: string; total: number; approved: number; pending: number; views: number }>();
        allWorks.forEach((w) => {
          const prev = studentStatsMap.get(w.ownerId) || {
            name: w.ownerName,
            total: 0,
            approved: 0,
            pending: 0,
            views: 0,
          };
          prev.total += 1;
          if (w.moderationStatus === 'Approved') prev.approved += 1;
          if (w.moderationStatus === 'Pending') prev.pending += 1;
          prev.views += w.views || 0;
          studentStatsMap.set(w.ownerId, prev);
        });
        const studentStatsList = Array.from(studentStatsMap.entries());

        return (
          <div className="space-y-6">
            {/* Summary Metrics */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
              {[
                { label: 'মোট কাজ', value: allWorks.length, cls: 'text-slate-900 dark:text-white' },
                { label: 'অপেক্ষমাণ (Pending)', value: pendingCount, cls: 'text-amber-600 dark:text-amber-400' },
                { label: 'অনুমোদিত', value: approvedCount, cls: 'text-emerald-600 dark:text-emerald-400' },
                { label: 'নির্বাচিত (Featured)', value: featuredCount, cls: 'text-sky-600 dark:text-sky-400' },
                { label: 'নতুন দক্ষতা আবেদন', value: pendingRequestsCount, cls: 'text-indigo-600 dark:text-indigo-400' },
                { label: 'খোলা রিপোর্ট', value: openReportsCount, cls: 'text-rose-600 dark:text-rose-400' },
              ].map((stat, idx) => (
                <div key={idx} className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
                  <p className={`text-2xl font-extrabold tabular-nums ${stat.cls}`}>{stat.value}</p>
                  <p className="text-[11px] text-slate-500 mt-1">{stat.label}</p>
                </div>
              ))}
            </div>

            {/* Sub-section navigation */}
            <div className="flex flex-wrap gap-2">
              {[
                { id: 'works', label: `কাজ অনুমোদন ও মডারেশন (${allWorks.length})` },
                { id: 'categories', label: `ক্যাটাগরি ও দক্ষতা আবেদন (${pendingRequestsCount})` },
                { id: 'reports', label: `রিপোর্ট পর্যালোচনা (${openReportsCount})` },
                { id: 'stats', label: `শিক্ষার্থীভিত্তিক পরিসংখ্যান (${studentStatsList.length})` },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setSkillSubTab(t.id as any)}
                  className={`px-4 py-2 rounded-xl text-xs font-bold transition min-h-[40px] ${
                    skillSubTab === t.id
                      ? 'bg-slate-900 dark:bg-sky-600 text-white'
                      : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {/* SUB-TAB 1: WORKS MODERATION */}
            {skillSubTab === 'works' && (
              <div className="space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex flex-wrap gap-1.5">
                    {['All', 'Pending', 'Approved', 'Rejected', 'Draft', 'Archived'].map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setSkillStatusFilter(st)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold min-h-[36px] ${
                          skillStatusFilter === st
                            ? 'bg-sky-600 text-white'
                            : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {st === 'All' ? 'সব' : st}
                      </button>
                    ))}
                  </div>
                  <div className="relative w-full sm:w-72">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                    <input
                      type="text"
                      value={skillSearch}
                      onChange={(e) => setSkillSearch(e.target.value)}
                      placeholder="শিক্ষার্থী, শিরোনাম বা দক্ষতা খুঁজুন..."
                      className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs"
                    />
                  </div>
                </div>

                {filteredWorks.length === 0 ? (
                  <div className="rounded-3xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-10 text-center text-sm text-slate-500">
                    এই ফিল্টারে কোনো শিক্ষার্থীর কাজ পাওয়া যায়নি।
                  </div>
                ) : (
                  <div className="space-y-4">
                    {filteredWorks.map((sub) => (
                      <div key={sub.id} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
                        <div className="flex flex-col md:flex-row gap-4 justify-between">
                          <div className="flex gap-4 min-w-0">
                            {sub.coverImage && isSafeUrl(sub.coverImage) && (
                              <img src={sub.coverImage} alt={sub.title} className="w-24 h-20 rounded-xl object-cover shrink-0 border border-slate-200 dark:border-slate-800" />
                            )}
                            <div className="space-y-1 min-w-0">
                              <div className="flex flex-wrap items-center gap-2 text-[11px]">
                                <span className="font-bold text-sky-600 dark:text-sky-400">{sub.workType}</span>
                                <span className="text-slate-400">·</span>
                                <span className="text-slate-600 dark:text-slate-300">{sub.categoryName}</span>
                                <span className="text-slate-400">·</span>
                                <span className="font-semibold">{sub.specificSkill}</span>
                                <span className="text-slate-400">·</span>
                                <span className={`font-extrabold ${
                                  sub.moderationStatus === 'Approved'
                                    ? 'text-emerald-600'
                                    : sub.moderationStatus === 'Pending'
                                    ? 'text-amber-600'
                                    : sub.moderationStatus === 'Rejected'
                                    ? 'text-rose-600'
                                    : 'text-slate-500'
                                }`}>
                                  {sub.moderationStatus}
                                </span>
                                {sub.featured && (
                                  <span className="text-amber-500 font-extrabold inline-flex items-center gap-1">
                                    · <Star className="w-3 h-3 fill-amber-500" /> Featured
                                  </span>
                                )}
                              </div>
                              <h4 className="font-extrabold text-base text-slate-900 dark:text-white">{sub.title}</h4>
                              <p className="text-xs text-slate-500">
                                শিক্ষার্থী: <span className="font-bold text-slate-700 dark:text-slate-300">{sub.ownerName}</span> · {sub.workStatus} · ভিউ: {sub.views || 0}
                              </p>
                              <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2">{sub.description}</p>
                              {sub.moderationNote && (
                                <p className="text-[11px] text-rose-500 font-semibold">নোট: {sub.moderationNote}</p>
                              )}
                            </div>
                          </div>

                          <div className="flex flex-wrap items-start gap-2 shrink-0">
                            {sub.moderationStatus !== 'Approved' && (
                              <button
                                type="button"
                                onClick={() => updateAdminSkill(sub.id, { moderationStatus: 'Approved', moderationNote: '' }, 'কাজটি অনুমোদিত ও প্রকাশিত হয়েছে!')}
                                className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1 min-h-[36px]"
                              >
                                <Check className="w-3.5 h-3.5" /> অনুমোদন
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                setRejectNoteId(rejectNoteId === sub.id ? null : sub.id);
                                setRejectNoteText(sub.moderationNote || '');
                              }}
                              className="px-3 py-1.5 rounded-xl border border-rose-500/40 text-rose-500 text-xs font-bold inline-flex items-center gap-1 min-h-[36px]"
                            >
                              <X className="w-3.5 h-3.5" /> বাতিল / নোট
                            </button>
                            <button
                              type="button"
                              onClick={() => updateAdminSkill(sub.id, { featured: !sub.featured }, sub.featured ? 'Featured তালিকা থেকে সরানো হয়েছে।' : 'Featured কাজ হিসেবে নির্বাচিত হয়েছে!')}
                              className={`px-3 py-1.5 rounded-xl border text-xs font-bold inline-flex items-center gap-1 min-h-[36px] ${
                                sub.featured
                                  ? 'bg-amber-500 text-slate-950 border-amber-500'
                                  : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                              }`}
                            >
                              <Star className="w-3.5 h-3.5" /> {sub.featured ? 'Featured' : 'Feature'}
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setEditingSkill({
                                  id: sub.id,
                                  title: sub.title,
                                  categoryGroupId: sub.categoryGroupId,
                                  specificSkill: sub.specificSkill,
                                  description: sub.description,
                                })
                              }
                              className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold inline-flex items-center gap-1 min-h-[36px]"
                            >
                              <Edit3 className="w-3.5 h-3.5 text-sky-500" /> সম্পাদনা
                            </button>
                            <button
                              type="button"
                              onClick={() => updateAdminSkill(sub.id, { moderationStatus: 'Archived' }, 'কাজটি আর্কাইভ করা হয়েছে।')}
                              className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold inline-flex items-center gap-1 min-h-[36px]"
                            >
                              <Archive className="w-3.5 h-3.5 text-amber-500" /> আর্কাইভ
                            </button>
                            {confirmDeleteSkillId === sub.id ? (
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => deleteAdminSkill(sub.id)}
                                  className="px-2.5 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-bold"
                                >
                                  নিশ্চিত মুছুন
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteSkillId(null)}
                                  className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs"
                                >
                                  না
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteSkillId(sub.id)}
                                className="p-2 text-rose-500 hover:bg-rose-500/10 rounded-lg"
                                aria-label="মুছুন"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Inline Rejection Note Form */}
                        {rejectNoteId === sub.id && (
                          <div className="p-3 rounded-xl bg-rose-500/5 border border-rose-500/30 flex flex-col sm:flex-row gap-2">
                            <input
                              type="text"
                              value={rejectNoteText}
                              onChange={(e) => setRejectNoteText(e.target.value)}
                              placeholder="বাতিল বা সংশোধনের কারণ লিখুন (শিক্ষার্থী দেখতে পাবে)..."
                              className="flex-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-xs"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                updateAdminSkill(
                                  sub.id,
                                  { moderationStatus: 'Rejected', moderationNote: rejectNoteText || 'অ্যাডমিন কর্তৃক স্থগিত/সংশোধনের নির্দেশ' },
                                  'কাজটি বাতিল/সংশোধন অবস্থায় পাঠানো হয়েছে।'
                                );
                                setRejectNoteId(null);
                              }}
                              className="px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-bold"
                            >
                              নিশ্চিত করুন
                            </button>
                          </div>
                        )}

                        {/* Inline Admin Edit Form */}
                        {editingSkill && editingSkill.id === sub.id && (
                          <form
                            onSubmit={(e) => {
                              e.preventDefault();
                              updateAdminSkill(
                                editingSkill.id,
                                {
                                  title: editingSkill.title,
                                  categoryGroupId: editingSkill.categoryGroupId,
                                  specificSkill: editingSkill.specificSkill,
                                  description: editingSkill.description,
                                },
                                'কাজের তথ্য আপডেট করা হয়েছে!'
                              );
                              setEditingSkill(null);
                            }}
                            className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-3"
                          >
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                              <input
                                type="text"
                                required
                                value={editingSkill.title}
                                onChange={(e) => setEditingSkill({ ...editingSkill, title: e.target.value })}
                                placeholder="শিরোনাম"
                                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs"
                              />
                              <select
                                value={editingSkill.categoryGroupId}
                                onChange={(e) => setEditingSkill({ ...editingSkill, categoryGroupId: e.target.value })}
                                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs"
                              >
                                {skillCats.map((g) => (
                                  <option key={g.id} value={g.id}>{g.code}. {g.nameBn}</option>
                                ))}
                              </select>
                              <input
                                type="text"
                                required
                                value={editingSkill.specificSkill}
                                onChange={(e) => setEditingSkill({ ...editingSkill, specificSkill: e.target.value })}
                                placeholder="নির্দিষ্ট দক্ষতা"
                                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs"
                              />
                            </div>
                            <textarea
                              rows={2}
                              value={editingSkill.description}
                              onChange={(e) => setEditingSkill({ ...editingSkill, description: e.target.value })}
                              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs"
                            />
                            <div className="flex gap-2">
                              <button type="submit" className="px-4 py-2 rounded-xl bg-sky-600 text-white text-xs font-bold">সংরক্ষণ করুন</button>
                              <button type="button" onClick={() => setEditingSkill(null)} className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold">বাতিল</button>
                            </div>
                          </form>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* SUB-TAB 2: CATEGORIES & CUSTOM SKILL REQUESTS */}
            {skillSubTab === 'categories' && (
              <div className="space-y-6">
                {/* Custom Skill Requests */}
                <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
                  <h3 className="font-bold text-base">শিক্ষার্থীদের নতুন দক্ষতা/ক্যাটাগরি আবেদনসমূহ</h3>
                  {customRequests.length === 0 ? (
                    <p className="text-xs text-slate-500">কোনো নতুন দক্ষতার আবেদন নেই।</p>
                  ) : (
                    <div className="space-y-3">
                      {customRequests.map((req) => (
                        <div key={req.id} className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 flex flex-wrap justify-between items-center gap-3 text-xs">
                          <div>
                            <p className="font-bold text-sm">{req.skillName}</p>
                            <p className="text-slate-500">আবেদনকারী: {req.userName} · স্ট্যাটাস: {req.status}</p>
                            {req.reason && <p className="text-slate-600 dark:text-slate-400 mt-1">{req.reason}</p>}
                          </div>
                          {req.status === 'Pending' && (
                            <div className="flex gap-2">
                              <button
                                type="button"
                                onClick={() => reviewCustomSkillRequest(req.id, 'Approved')}
                                className="px-3 py-1.5 rounded-xl bg-emerald-600 text-white font-bold"
                              >
                                অনুমোদন ও ক্যাটাগরিতে যুক্ত
                              </button>
                              <button
                                type="button"
                                onClick={() => reviewCustomSkillRequest(req.id, 'Rejected')}
                                className="px-3 py-1.5 rounded-xl border border-rose-500/40 text-rose-500 font-bold"
                              >
                                বাতিল
                              </button>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Add New Category Group */}
                <form onSubmit={createSkillCategory} className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <h3 className="sm:col-span-3 font-bold text-base">নতুন দক্ষতা ক্যাটাগরি গ্রুপ যুক্ত করুন</h3>
                  <input
                    type="text"
                    required
                    value={newCategoryForm.nameBn}
                    onChange={(e) => setNewCategoryForm({ ...newCategoryForm, nameBn: e.target.value })}
                    placeholder="বাংলা নাম (যেমন: হস্তশিল্প ও বুটিক)"
                    className="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
                  />
                  <input
                    type="text"
                    value={newCategoryForm.nameEn}
                    onChange={(e) => setNewCategoryForm({ ...newCategoryForm, nameEn: e.target.value })}
                    placeholder="English Name (optional)"
                    className="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
                  />
                  <input
                    type="text"
                    value={newCategoryForm.skills}
                    onChange={(e) => setNewCategoryForm({ ...newCategoryForm, skills: e.target.value })}
                    placeholder="দক্ষতাসমূহ (কমা দিয়ে লিখুন)"
                    className="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
                  />
                  <button type="submit" className="px-5 py-2.5 rounded-xl bg-sky-600 text-white text-xs font-bold justify-self-start">
                    ক্যাটাগরি যোগ করুন
                  </button>
                </form>

                {/* Manage Existing Categories A-P */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {skillCats.map((group) => (
                    <div key={group.id} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
                      <div>
                        <h4 className="font-extrabold text-sm">{group.code}. {group.nameBn}</h4>
                        <p className="text-[11px] text-slate-500">{group.nameEn} · {group.skills.length}টি দক্ষতা</p>
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                        {group.skills.join(' · ')}
                      </p>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={addSkillDrafts[group.id] || ''}
                          onChange={(e) => setAddSkillDrafts((prev) => ({ ...prev, [group.id]: e.target.value }))}
                          placeholder="নতুন দক্ষতা যোগ করুন..."
                          className="flex-1 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs"
                        />
                        <button
                          type="button"
                          onClick={() => addSkillToGroup(group.id)}
                          className="px-3 py-1.5 rounded-xl bg-sky-600 text-white text-xs font-bold"
                        >
                          যোগ
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* SUB-TAB 3: REPORTS */}
            {skillSubTab === 'reports' && (
              <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
                <h3 className="font-bold text-base flex items-center gap-2">
                  <Flag className="w-4 h-4 text-rose-500" /> কপিরাইট ও নিরাপত্তা রিপোর্ট পর্যালোচনা
                </h3>
                {reports.length === 0 ? (
                  <p className="text-xs text-slate-500">এখনো কোনো রিপোর্ট জমা পড়েনি।</p>
                ) : (
                  <div className="space-y-3">
                    {reports.map((rep) => (
                      <div key={rep.id} className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row justify-between gap-4 text-xs">
                        <div className="space-y-1">
                          <p className="font-extrabold text-sm">{rep.submissionTitle}</p>
                          <p className="text-rose-500 font-bold">কারণ: {rep.reason} · স্ট্যাটাস: {rep.status}</p>
                          <p className="text-slate-500">রিপোর্টকারী: {rep.reporterName} · {new Date(rep.createdAt).toLocaleDateString()}</p>
                          {rep.details && <p className="text-slate-600 dark:text-slate-300">{rep.details}</p>}
                        </div>
                        {rep.status === 'Open' && (
                          <div className="flex flex-wrap items-start gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => reviewSkillReport(rep.id, 'Reviewed', true)}
                              className="px-3 py-1.5 rounded-xl bg-rose-600 text-white font-bold"
                            >
                              পোস্ট স্থগিত করুন
                            </button>
                            <button
                              type="button"
                              onClick={() => reviewSkillReport(rep.id, 'Dismissed', false)}
                              className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 font-bold"
                            >
                              বাতিল (Dismiss)
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* SUB-TAB 4: STUDENT STATS */}
            {skillSubTab === 'stats' && (
              <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
                <div className="p-6 border-b border-slate-100 dark:border-slate-800">
                  <h3 className="font-bold text-base">শিক্ষার্থীভিত্তিক দক্ষতা ও কাজের পরিসংখ্যান</h3>
                </div>
                {studentStatsList.length === 0 ? (
                  <div className="p-8 text-center text-xs text-slate-500">এখনো কোনো শিক্ষার্থী কাজ জমা দেননি।</div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 dark:bg-slate-950 text-slate-500">
                        <tr>
                          <th className="p-4">শিক্ষার্থীর নাম</th>
                          <th className="p-4">মোট কাজ</th>
                          <th className="p-4">অনুমোদিত</th>
                          <th className="p-4">অপেক্ষমাণ</th>
                          <th className="p-4">মোট ভিউ</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {studentStatsList.map(([uid, st]) => (
                          <tr key={uid}>
                            <td className="p-4 font-bold">{st.name}</td>
                            <td className="p-4 tabular-nums">{st.total}</td>
                            <td className="p-4 tabular-nums text-emerald-600 font-bold">{st.approved}</td>
                            <td className="p-4 tabular-nums text-amber-600 font-bold">{st.pending}</td>
                            <td className="p-4 tabular-nums">{st.views}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}
          </div>
        );
      })()}

      {/* COURSES */}
      {section === 'courses' && (
        <div className="space-y-6">
          <form onSubmit={addCourse} className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <h3 className="sm:col-span-2 lg:col-span-3 font-bold text-base">নতুন কোর্স যুক্ত করুন</h3>
            <input type="text" required placeholder="কোর্সের নাম" value={newCourse.title} onChange={(e) => setNewCourse({ ...newCourse, title: e.target.value })} className="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm" />
            <input type="text" placeholder="ক্যাটাগরি (SSC, HSC, Dakhil, Skill)" value={newCourse.category} onChange={(e) => setNewCourse({ ...newCourse, category: e.target.value })} className="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm" />
            <input type="number" placeholder="মূল্য (৳)" value={newCourse.price} onChange={(e) => setNewCourse({ ...newCourse, price: Number(e.target.value) })} className="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm" />
            <input type="text" placeholder="মেয়াদ (যেমন: 6 Months)" value={newCourse.duration} onChange={(e) => setNewCourse({ ...newCourse, duration: e.target.value })} className="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm" />
            <input type="number" placeholder="মোট ক্লাস সংখ্যা" value={newCourse.lessonsCount} onChange={(e) => setNewCourse({ ...newCourse, lessonsCount: Number(e.target.value) })} className="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm" />
            <label className="cursor-pointer px-3.5 py-2.5 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 text-xs font-semibold flex items-center gap-2">
              <Upload className="w-4 h-4 text-sky-500" />
              <span>{newCourse.thumbnail ? 'থাম্বনেইল যুক্ত হয়েছে' : 'কোর্স ছবি আপলোড'}</span>
              <input type="file" accept="image/*" onChange={async (e) => { const f = e.target.files?.[0]; if (f) setNewCourse({ ...newCourse, thumbnail: await compressImageFileToDataUrl(f) }); }} className="hidden" />
            </label>
            <textarea rows={2} placeholder="কোর্সের বিবরণ" value={newCourse.description} onChange={(e) => setNewCourse({ ...newCourse, description: e.target.value })} className="sm:col-span-2 lg:col-span-3 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm" />
            <button type="submit" className="px-5 py-2.5 rounded-xl bg-sky-600 text-white text-xs font-bold justify-self-start">কোর্স প্রকাশ করুন</button>
          </form>

          <div className="space-y-3">
            {(data.courses as Course[]).map((c) => (
              <div key={c.id} className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h4 className="font-bold text-sm">{c.title}</h4>
                  <p className="text-xs text-slate-500">{c.category} · ৳{c.price} · {c.status}</p>
                </div>
                <div className="flex items-center gap-2">
                  {c.status !== 'Published' && (
                    <button onClick={() => approveCourse(c.id, 'Published')} className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-bold">অনুমোদন</button>
                  )}
                  <button onClick={() => approveCourse(c.id, 'Rejected')} className="px-3 py-1.5 rounded-lg border border-amber-500/40 text-amber-600 text-xs font-bold">স্থগিত</button>
                  <button onClick={() => deleteCourse(c.id)} className="p-2 text-rose-500 hover:bg-rose-500/10 rounded-lg" aria-label="কোর্স মুছুন">
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* IMPORTANT VIDEO CLASSES (YOUTUBE AUTO-EMBED & PLAYLIST UPLOAD) */}
      {section === 'video-classes' && (
        <div className="space-y-6">
          {/* Upload Mode Switcher */}
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setVideoUploadMode('single')}
              className={`px-4 py-2.5 rounded-xl text-xs font-bold inline-flex items-center gap-2 transition ${
                videoUploadMode === 'single'
                  ? 'bg-rose-600 text-white shadow-sm'
                  : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
              }`}
            >
              <PlayCircle className="w-4 h-4" />
              <span>একক ভিডিও আপলোড</span>
            </button>
            <button
              type="button"
              onClick={() => setVideoUploadMode('playlist')}
              className={`px-4 py-2.5 rounded-xl text-xs font-bold inline-flex items-center gap-2 transition ${
                videoUploadMode === 'playlist'
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
              }`}
            >
              <ListVideo className="w-4 h-4" />
              <span>Playlist Upload</span>
            </button>
          </div>

          {videoUploadMode === 'single' ? (
            <form onSubmit={addVideoClass} className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
              <h3 className="font-bold text-base flex items-center gap-2">
                <PlayCircle className="w-5 h-5 text-rose-500" /> গুরুত্বপূর্ণ ভিডিও ক্লাস লাইভ করুন
              </h3>
              <p className="text-xs text-slate-500 leading-relaxed">
                ইউটিউব ভিডিওর শেয়ার লিংক পেস্ট করলেই টাইটেল ও থাম্বনেল স্বয়ংক্রিয়ভাবে চলে আসবে এবং এটি ক্লাউডে স্থায়ীভাবে সংরক্ষিত থাকবে (পেজ রিফ্রেশ বা রিসেট করলেও হারাবে না)। সম্পূর্ণ প্লেলিস্ট একসাথে যুক্ত করতে উপরের &quot;Playlist Upload&quot; ট্যাব ব্যবহার করুন।
              </p>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="url"
                  required
                  value={newVideoClass.youtubeUrl}
                  onChange={(e) => setNewVideoClass({ ...newVideoClass, youtubeUrl: e.target.value })}
                  onBlur={() => { if (newVideoClass.youtubeUrl) handleParseYoutube(newVideoClass.youtubeUrl); }}
                  placeholder="https://www.youtube.com/watch?v=... বা https://youtu.be/..."
                  className="flex-1 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
                />
                <button
                  type="button"
                  onClick={() => handleParseYoutube()}
                  disabled={parsingYoutube}
                  className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold whitespace-nowrap"
                >
                  {parsingYoutube ? 'তথ্য আনা হচ্ছে...' : 'টাইটেল ও থাম্বনেল দেখুন'}
                </button>
              </div>

              {newVideoClass.thumbnail && (
                <div className="flex flex-col sm:flex-row gap-4 p-4 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 items-center">
                  <img src={newVideoClass.thumbnail} alt="YouTube preview" className="w-44 aspect-video rounded-xl object-cover shrink-0" />
                  <div className="flex-1 space-y-2 w-full">
                    <input
                      type="text"
                      value={newVideoClass.title}
                      onChange={(e) => setNewVideoClass({ ...newVideoClass, title: e.target.value })}
                      placeholder="ভিডিওর শিরোনাম"
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm font-bold"
                    />
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={newVideoClass.subject}
                        onChange={(e) => setNewVideoClass({ ...newVideoClass, subject: e.target.value })}
                        placeholder="বিষয় (যেমন: English Grammar)"
                        className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs"
                      />
                      <input
                        type="text"
                        value={newVideoClass.instructor}
                        onChange={(e) => setNewVideoClass({ ...newVideoClass, instructor: e.target.value })}
                        placeholder="শিক্ষকের নাম"
                        className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs"
                      />
                    </div>
                  </div>
                </div>
              )}

              <button type="submit" className="px-6 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold">
                ভিডিও ক্লাস লাইভ প্রকাশ করুন
              </button>
            </form>
          ) : (
            <PlaylistUploadPanel
              authToken={authToken}
              targetSection="video-classes"
              savedPlaylists={data.youtubePlaylists || []}
              defaultInstructor={currentUser.name}
              onPublished={async () => {
                await loadOverview(false);
                onRefreshPublic();
              }}
              onNotify={onNotify}
            />
          )}

          {/* Saved Playlists & All Videos Always Visible in Admin Panel */}
          {(() => {
            const allVc = ((data.videoClasses || []) as VideoClass[]).slice();
            const playlistMap = new Map<string, { playlistId: string; title: string; thumbnail: string; videos: VideoClass[] }>();
            for (const vc of allVc) {
              if (vc.playlistId) {
                const existing = playlistMap.get(vc.playlistId);
                if (existing) {
                  existing.videos.push(vc);
                } else {
                  const savedMeta = ((data.youtubePlaylists || []) as YoutubePlaylistRecord[]).find(
                    (p) => p.playlistId === vc.playlistId && p.targetSection === 'video-classes'
                  );
                  playlistMap.set(vc.playlistId, {
                    playlistId: vc.playlistId,
                    title: vc.playlistTitle || savedMeta?.title || 'YouTube Playlist',
                    thumbnail: savedMeta?.thumbnail || vc.thumbnail || `https://img.youtube.com/vi/${vc.videoId}/hqdefault.jpg`,
                    videos: [vc],
                  });
                }
              }
            }
            const derivedPlaylists = Array.from(playlistMap.values()).map((pl) => ({
              ...pl,
              videos: pl.videos.sort((a, b) => (Number(a.playlistOrder) || 9999) - (Number(b.playlistOrder) || 9999)),
            }));
            const filteredList =
              adminVideoPlaylistFilter === 'all'
                ? allVc
                : adminVideoPlaylistFilter === 'single'
                ? allVc.filter((v) => !v.playlistId)
                : allVc
                    .filter((v) => v.playlistId === adminVideoPlaylistFilter)
                    .sort((a, b) => (Number(a.playlistOrder) || 9999) - (Number(b.playlistOrder) || 9999));

            return (
              <div className="space-y-5">
                {derivedPlaylists.length > 0 && (
                  <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h4 className="font-extrabold text-sm flex items-center gap-2">
                        <ListVideo className="w-4 h-4 text-emerald-500" />
                        <span>সংরক্ষিত প্লেলিস্টসমূহ ({derivedPlaylists.length})</span>
                      </h4>
                      <div className="flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          onClick={() => setAdminVideoPlaylistFilter('all')}
                          className={`px-3 py-1.5 rounded-xl text-[11px] font-bold transition ${
                            adminVideoPlaylistFilter === 'all'
                              ? 'bg-rose-600 text-white'
                              : 'border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          সবগুলো ({allVc.length})
                        </button>
                        <button
                          type="button"
                          onClick={() => setAdminVideoPlaylistFilter('single')}
                          className={`px-3 py-1.5 rounded-xl text-[11px] font-bold transition ${
                            adminVideoPlaylistFilter === 'single'
                              ? 'bg-rose-600 text-white'
                              : 'border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          একক ভিডিও ({allVc.filter((v) => !v.playlistId).length})
                        </button>
                      </div>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                      {derivedPlaylists.map((pl) => (
                        <div
                          key={pl.playlistId}
                          className={`p-3 rounded-2xl border flex items-center justify-between gap-3 transition ${
                            adminVideoPlaylistFilter === pl.playlistId
                              ? 'border-emerald-500 bg-emerald-500/5'
                              : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() =>
                              setAdminVideoPlaylistFilter(
                                adminVideoPlaylistFilter === pl.playlistId ? 'all' : pl.playlistId
                              )
                            }
                            className="flex items-center gap-3 min-w-0 flex-1 text-left"
                          >
                            <img
                              src={pl.thumbnail}
                              alt={pl.title}
                              className="w-20 aspect-video rounded-xl object-cover shrink-0 bg-slate-900"
                            />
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
                              onClick={() => setPreviewAdminVideoClass(pl.videos[0])}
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

                <div className="space-y-3">
                  <h4 className="font-extrabold text-sm flex items-center gap-2">
                    <PlayCircle className="w-4 h-4 text-rose-500" />
                    <span>সংরক্ষিত ভিডিও ক্লাসসমূহ ({filteredList.length})</span>
                  </h4>
                  {filteredList.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center text-xs text-slate-500">
                      এই তালিকায় এখনো কোনো ভিডিও ক্লাস সংরক্ষিত নেই।
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                      {filteredList.map((vc) => (
                        <div key={vc.id} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden flex flex-col justify-between">
                          <div>
                            <div
                              onClick={() => setPreviewAdminVideoClass(vc)}
                              className="relative cursor-pointer group"
                            >
                              <img src={vc.thumbnail || `https://img.youtube.com/vi/${vc.videoId}/hqdefault.jpg`} alt={vc.title} className="w-full aspect-video object-cover" />
                              <div className="absolute inset-0 bg-slate-950/30 opacity-0 group-hover:opacity-100 transition flex items-center justify-center">
                                <div className="w-11 h-11 rounded-full bg-rose-600 text-white flex items-center justify-center shadow-lg">
                                  <PlayCircle className="w-6 h-6" />
                                </div>
                              </div>
                              {vc.duration && (
                                <span className="absolute bottom-2 right-2 px-1.5 py-0.5 rounded bg-slate-950/85 text-white text-[10px] font-bold">
                                  {vc.duration}
                                </span>
                              )}
                              {vc.playlistOrder && (
                                <span className="absolute top-2 left-2 px-2 py-0.5 rounded bg-emerald-600/90 text-white text-[10px] font-bold">
                                  #{vc.playlistOrder}
                                </span>
                              )}
                            </div>
                            <div className="p-4 space-y-1">
                              <p className="text-[11px] text-rose-500 font-bold">
                                {vc.playlistTitle ? `${vc.playlistTitle} · ` : ''}{vc.subject}
                              </p>
                              <h4 className="font-bold text-sm line-clamp-2">{vc.title}</h4>
                            </div>
                          </div>
                          <div className="px-4 pb-3 flex items-center justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => setPreviewAdminVideoClass(vc)}
                              className="text-xs bg-rose-600 hover:bg-rose-700 text-white px-3 py-1.5 rounded-lg font-bold inline-flex items-center gap-1"
                            >
                              <PlayCircle className="w-3.5 h-3.5" /> ভিডিও দেখুন
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setPendingDeleteTarget({
                                  type: 'videoClass',
                                  id: vc.id,
                                  title: vc.title,
                                  itemTypeLabel: 'ভিডিও ক্লাস',
                                })
                              }
                              className="text-xs text-rose-500 hover:bg-rose-500/10 px-2.5 py-1.5 rounded-lg font-bold inline-flex items-center gap-1"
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

      {/* CLOTH STORE MANAGEMENT */}
      {section === 'cloth-store' && (
        <div className="space-y-6">
          <form onSubmit={addClothProduct} className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <h3 className="sm:col-span-2 lg:col-span-3 font-bold text-base flex items-center gap-2">
              <ShoppingBag className="w-5 h-5 text-amber-500" /> ক্লোথ স্টোরে নতুন পোশাক / প্রোডাক্ট যুক্ত করুন
            </h3>
            <input type="text" required placeholder="পোশাকের নাম (যেমন: প্রিমিয়াম কটন টি-শার্ট)" value={newCloth.name} onChange={(e) => setNewCloth({ ...newCloth, name: e.target.value })} className="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm" />
            <select value={newCloth.category} onChange={(e) => setNewCloth({ ...newCloth, category: e.target.value })} className="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm font-semibold">
              <option value="T-Shirt">T-Shirt</option>
              <option value="Polo">Polo Shirt</option>
              <option value="Hoodie">Hoodie</option>
              <option value="Panjabi">Panjabi</option>
              <option value="Jacket">Jacket</option>
              <option value="Cap">Cap</option>
              <option value="Accessories">Accessories</option>
            </select>
            <input type="text" placeholder="কালার (যেমন: Black, Navy)" value={newCloth.color} onChange={(e) => setNewCloth({ ...newCloth, color: e.target.value })} className="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm" />
            <input type="number" required placeholder="মূল্য (৳)" value={newCloth.price} onChange={(e) => setNewCloth({ ...newCloth, price: Number(e.target.value) })} className="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm" />
            <input type="text" placeholder="সাইজসমূহ (কমা দিয়ে: M, L, XL)" value={newCloth.sizes} onChange={(e) => setNewCloth({ ...newCloth, sizes: e.target.value })} className="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm" />
            <label className="cursor-pointer px-3.5 py-2.5 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 text-xs font-semibold flex items-center gap-2">
              <Upload className="w-4 h-4 text-amber-500" />
              <span>{newCloth.image ? 'ছবি যুক্ত হয়েছে' : 'পোশাকের ছবি আপলোড করুন'}</span>
              <input type="file" accept="image/*" onChange={async (e) => { const f = e.target.files?.[0]; if (f) setNewCloth({ ...newCloth, image: await compressImageFileToDataUrl(f) }); }} className="hidden" />
            </label>
            <textarea rows={2} placeholder="পোশাকের কাপড় ও বিস্তারিত বিবরণ" value={newCloth.description} onChange={(e) => setNewCloth({ ...newCloth, description: e.target.value })} className="sm:col-span-2 lg:col-span-3 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm" />
            <button type="submit" className="px-5 py-2.5 rounded-xl bg-amber-500 text-slate-950 text-xs font-extrabold justify-self-start">স্টোরে প্রকাশ করুন</button>
          </form>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {((data.clothProducts || []) as ClothProduct[]).map((prod) => (
              <div key={prod.id} className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  {prod.image && isSafeUrl(prod.image) && (
                    <img src={prod.image} alt={prod.name} className="w-14 h-14 rounded-xl object-cover shrink-0" />
                  )}
                  <div className="min-w-0">
                    <h4 className="font-bold text-sm truncate">{prod.name}</h4>
                    <p className="text-xs text-slate-500">{prod.category} · ৳{prod.price}</p>
                  </div>
                </div>
                <button
                  onClick={async () => {
                    const res = await fetch(`/api/admin/cloth-products/${prod.id}`, { method: 'DELETE', headers: { Authorization: `Bearer ${authToken}` } });
                    if (res.ok) {
                      await purgeDeletedItemFromVaults('clothProducts', prod.id);
                      await deleteCloudItem('cloth_products', prod.id);
                      onNotify('পোশাকটি স্টোর থেকে মুছে ফেলা হয়েছে।');
                      await loadOverview(true);
                      onRefreshPublic();
                    }
                  }}
                  className="p-2 text-rose-500 hover:bg-rose-500/10 rounded-lg shrink-0"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ACADEMIC BOOKS */}
      {section === 'books' && (
        <div className="space-y-6">
          <form onSubmit={addAcademicBook} className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <h3 className="sm:col-span-2 lg:col-span-3 font-bold text-base">নতুন একাডেমিক বই / ই-বুক / পিডিএফ / হার্ডকভার প্রকাশ করুন</h3>
            <input type="text" required placeholder="বইয়ের নাম" value={newBook.title} onChange={(e) => setNewBook({ ...newBook, title: e.target.value })} className="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm" />
            <input type="text" required placeholder="লেখক" value={newBook.author} onChange={(e) => setNewBook({ ...newBook, author: e.target.value })} className="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm" />
            <input type="text" placeholder="প্রকাশনী" value={newBook.publisher} onChange={(e) => setNewBook({ ...newBook, publisher: e.target.value })} className="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm" />
            <select value={newBook.sector} onChange={(e) => setNewBook({ ...newBook, sector: e.target.value as any })} className="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm font-semibold">
              <option value="একাডেমিক বই">একাডেমিক বই</option>
              <option value="একাডেমিক ই-বুক">একাডেমিক ই-বুক</option>
              <option value="পিডিএফ">পিডিএফ</option>
              <option value="হার্ডকভার">হার্ডকভার</option>
            </select>
            <input type="text" placeholder="বিষয় ও ক্লাস (যেমন: Physics HSC)" value={newBook.subject} onChange={(e) => setNewBook({ ...newBook, subject: e.target.value })} className="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm" />
            <input type="number" placeholder="মূল্য (ফ্রি হলে ০)" value={newBook.price} onChange={(e) => setNewBook({ ...newBook, price: Number(e.target.value) })} className="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm" />
            <label className="cursor-pointer px-3.5 py-2.5 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 text-xs font-semibold flex items-center gap-2">
              <Upload className="w-4 h-4 text-sky-500" />
              <span>{newBook.pdfData ? 'PDF সংযুক্ত হয়েছে' : 'PDF আপলোড করুন'}</span>
              <input
                type="file"
                accept=".pdf"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (!f) return;
                  if (isFirebaseBootstrappedAdmin() && f.size <= 50 * 1024 * 1024) {
                    try {
                      onNotify('PDF Cloud Storage-এ আপলোড হচ্ছে...');
                      const url = await uploadFileToCloudStorage(f, 'academic-books');
                      setNewBook((prev) => ({ ...prev, pdfData: url }));
                      onNotify('PDF সফলভাবে Cloud Storage-এ সংযুক্ত হয়েছে!');
                      return;
                    } catch (err) {
                      console.warn('Cloud Storage PDF upload fallback:', err);
                    }
                  }
                  const v = validatePdfFileSize(f);
                  if (!v.ok) {
                    onNotify(v.error || 'PDF সাইজ অনেক বড়।');
                    return;
                  }
                  setNewBook({ ...newBook, pdfData: await readFileAsDataUrl(f) });
                }}
                className="hidden"
              />
            </label>
            <div className="sm:col-span-2 lg:col-span-2 flex flex-wrap gap-2 items-center">
              <label className="cursor-pointer px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold inline-flex items-center gap-2">
                <Upload className="w-4 h-4 text-sky-500" />
                <span>{newBook.cover ? 'কভার ছবি যুক্ত হয়েছে' : 'মোবাইল থেকে কভার আপলোড'}</span>
                <input type="file" accept="image/*" onChange={async (e) => { const f = e.target.files?.[0]; if (f) setNewBook({ ...newBook, cover: await compressImageFileToDataUrl(f) }); }} className="hidden" />
              </label>
              <button
                type="button"
                onClick={() => {
                  if (!newBook.title.trim()) {
                    onNotify('কভার তৈরি করতে বইয়ের নাম লিখুন।');
                    return;
                  }
                  setNewBook({
                    ...newBook,
                    cover: generateBookCoverDataUrl({
                      title: newBook.title,
                      author: newBook.author || currentUser.name,
                      publisher: newBook.publisher || settingsForm.name,
                      category: 'Academic',
                    }),
                  });
                }}
                className="px-4 py-2 rounded-xl bg-slate-800 text-white text-xs font-bold inline-flex items-center gap-2"
              >
                <Wand2 className="w-4 h-4 text-sky-400" />
                <span>ওয়েবসাইট থেকেই কভার তৈরি করুন</span>
              </button>
            </div>
            <textarea rows={2} placeholder="বইয়ের বিবরণ" value={newBook.description} onChange={(e) => setNewBook({ ...newBook, description: e.target.value })} className="sm:col-span-2 lg:col-span-3 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm" />
            <button type="submit" className="px-5 py-2.5 rounded-xl bg-sky-600 text-white text-xs font-bold justify-self-start">বই প্রকাশ করুন</button>
          </form>

          <div className="space-y-3">
            {(data.academicBooks as AcademicBook[]).map((b) => (
              <div key={b.id} className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-wrap justify-between items-center gap-3">
                <div>
                  <h4 className="font-bold text-sm">{b.title}</h4>
                  <p className="text-xs text-slate-500">{b.sector || 'একাডেমিক বই'} · {b.author} · {b.isFree ? 'ফ্রি' : `৳${b.price}`} · {b.status}</p>
                </div>
                <div className="flex items-center gap-2">
                  {b.status !== 'Published' && (
                    <button onClick={() => approveBook(b.id, 'Published')} className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-bold">অনুমোদন</button>
                  )}
                  <button onClick={() => approveBook(b.id, 'Rejected')} className="px-3 py-1.5 rounded-lg border border-amber-500/40 text-amber-600 text-xs font-bold">স্থগিত</button>
                  <button
                    type="button"
                    onClick={() =>
                      setPendingDeleteTarget({
                        type: 'academicBook',
                        id: b.id,
                        title: b.title,
                        itemTypeLabel: 'একাডেমিক বই',
                      })
                    }
                    className="p-2 text-rose-500 hover:bg-rose-500/10 rounded-lg"
                    aria-label="বই মুছুন"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          {/* Reader App Books (একাডেমিক পড়ার বাহিরে) List for Direct Admin Management */}
          <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-bold text-base">একাডেমিক পড়ার বাহিরে — বইয়ের অ্যাপের তালিকা ({(data.readerBooks || []).length})</h3>
                <p className="text-xs text-slate-500">এখান থেকে অথবা বইয়ের অ্যাপ থেকে যেকোনো বই স্থায়ীভাবে ডিলিট করতে পারবেন।</p>
              </div>
              <button
                type="button"
                onClick={onOpenReaderApp}
                className="px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-xs inline-flex items-center gap-1.5"
              >
                <BookOpenCheck className="w-4 h-4" /> বইয়ের অ্যাপে যোগ করুন
              </button>
            </div>
            {(data.readerBooks || []).length === 0 ? (
              <p className="text-xs text-slate-500">কোনো বই পাওয়া যায়নি।</p>
            ) : (
              <div className="space-y-2.5">
                {((data.readerBooks || []) as ReaderBook[]).map((rb) => (
                  <div key={rb.id} className="p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 flex flex-wrap justify-between items-center gap-3">
                    <div>
                      <h4 className="font-bold text-sm">{rb.title}</h4>
                      <p className="text-xs text-slate-500">{rb.type} · {rb.category} · {rb.author}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setPendingDeleteTarget({
                          type: 'readerBook',
                          id: rb.id,
                          title: rb.title,
                          itemTypeLabel: 'বই (একাডেমিক পড়ার বাহিরে)',
                        })
                      }
                      className="px-3 py-1.5 rounded-xl text-rose-500 hover:bg-rose-500/10 text-xs font-bold inline-flex items-center gap-1"
                    >
                      <Trash2 className="w-4 h-4" /> স্থায়ীভাবে মুছুন
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* FREE RESOURCES */}
      {section === 'resources' && (
        <div className="space-y-6">
          <form onSubmit={addResource} className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
            <h3 className="sm:col-span-2 font-bold text-base">ফ্রি শিক্ষামূলক রিসোর্স / নোট / সাজেশন যুক্ত করুন</h3>
            <input type="text" required placeholder="রিসোর্সের নাম" value={newResource.title} onChange={(e) => setNewResource({ ...newResource, title: e.target.value })} className="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm" />
            <input type="text" placeholder="ক্যাটাগরি (নোট, সাজেশন, মডেল প্রশ্ন)" value={newResource.category} onChange={(e) => setNewResource({ ...newResource, category: e.target.value })} className="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm" />
            <input type="text" placeholder="ক্লাস (SSC/HSC)" value={newResource.class} onChange={(e) => setNewResource({ ...newResource, class: e.target.value })} className="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm" />
            <label className="cursor-pointer px-3.5 py-2.5 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 text-xs font-semibold flex items-center gap-2">
              <Upload className="w-4 h-4 text-sky-500" />
              <span>{newResource.fileData ? 'ফাইল সংযুক্ত' : 'PDF ফাইল আপলোড'}</span>
              <input
                type="file"
                accept=".pdf,.txt"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (!f) return;
                  if (isFirebaseBootstrappedAdmin() && f.size <= 50 * 1024 * 1024) {
                    try {
                      onNotify('ফাইল Cloud Storage-এ আপলোড হচ্ছে...');
                      const url = await uploadFileToCloudStorage(f, 'resources');
                      setNewResource((prev) => ({ ...prev, fileData: url }));
                      onNotify('ফাইল সফলভাবে Cloud Storage-এ সংযুক্ত হয়েছে!');
                      return;
                    } catch (err) {
                      console.warn('Cloud Storage resource upload fallback:', err);
                    }
                  }
                  const v = validatePdfFileSize(f);
                  if (!v.ok) {
                    onNotify(v.error || 'ফাইলের সাইজ অনেক বড়।');
                    return;
                  }
                  setNewResource({ ...newResource, fileData: await readFileAsDataUrl(f) });
                }}
                className="hidden"
              />
            </label>
            <textarea rows={2} placeholder="বিবরণ বা নোট টেক্সট" value={newResource.content} onChange={(e) => setNewResource({ ...newResource, content: e.target.value })} className="sm:col-span-2 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm" />
            <button type="submit" className="px-5 py-2.5 rounded-xl bg-sky-600 text-white text-xs font-bold justify-self-start">প্রকাশ করুন</button>
          </form>

          <div className="space-y-3">
            {(data.resources as Resource[]).map((r) => (
              <div key={r.id} className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex justify-between items-center gap-4">
                <div>
                  <h4 className="font-bold text-sm">{r.title}</h4>
                  <p className="text-xs text-slate-500">{r.category} · {r.class} · {r.date}</p>
                </div>
                <button onClick={() => deleteResource(r.id)} className="p-2 text-rose-500 hover:bg-rose-500/10 rounded-lg" aria-label="রিসোর্স মুছুন">
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* OFFLINE BRANCHES & BATCHES */}
      {section === 'offline' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <form onSubmit={addBranch} className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-3">
              <h3 className="font-bold text-base flex items-center gap-2"><Building className="w-4 h-4 text-sky-500" /> অফলাইন ব্রাঞ্চের ঠিকানা ও তথ্য যুক্ত করুন</h3>
              <input type="text" required placeholder="ব্রাঞ্চের নাম (যেমন: মূল ক্যাম্পাস)" value={newBranch.name} onChange={(e) => setNewBranch({ ...newBranch, name: e.target.value })} className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm" />
              <input type="text" required placeholder="সম্পূর্ণ ঠিকানা" value={newBranch.address} onChange={(e) => setNewBranch({ ...newBranch, address: e.target.value })} className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm" />
              <input type="text" required placeholder="অফিস মোবাইল নম্বর" value={newBranch.phone} onChange={(e) => setNewBranch({ ...newBranch, phone: e.target.value })} className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm" />
              <input type="text" placeholder="ক্লাসরুম তথ্য" value={newBranch.rooms} onChange={(e) => setNewBranch({ ...newBranch, rooms: e.target.value })} className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm" />
              <button type="submit" className="px-5 py-2.5 rounded-xl bg-sky-600 text-white text-xs font-bold">ব্রাঞ্চ যুক্ত করুন</button>
            </form>

            <form onSubmit={addBatch} className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-3">
              <h3 className="font-bold text-base">নতুন অফলাইন ব্যাচ তৈরি করুন</h3>
              <input type="text" required placeholder="ব্যাচের নাম" value={newBatch.name} onChange={(e) => setNewBatch({ ...newBatch, name: e.target.value })} className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm" />
              <input type="text" placeholder="ব্রাঞ্চ ও রুম নং" value={newBatch.branch} onChange={(e) => setNewBatch({ ...newBatch, branch: e.target.value })} className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm" />
              <input type="text" placeholder="সময়সূচি (যেমন: শনি-সোম-বুধ বিকাল ৪টা)" value={newBatch.schedule} onChange={(e) => setNewBatch({ ...newBatch, schedule: e.target.value })} className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm" />
              <input type="number" placeholder="মাসিক ফি (৳)" value={newBatch.monthlyFee} onChange={(e) => setNewBatch({ ...newBatch, monthlyFee: Number(e.target.value) })} className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm" />
              <button type="submit" className="px-5 py-2.5 rounded-xl bg-sky-600 text-white text-xs font-bold">ব্যাচ যুক্ত করুন</button>
            </form>
          </div>

          {(data.offlineBranches.length > 0 || data.offlineBatches.length > 0) && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="space-y-2">
                <h4 className="font-bold text-sm">সংযুক্ত ব্রাঞ্চসমূহ</h4>
                {(data.offlineBranches as OfflineBranch[]).map((b) => (
                  <div key={b.id} className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex justify-between items-center text-xs">
                    <div>
                      <p className="font-bold text-sm">{b.name}</p>
                      <p className="text-slate-500">{b.address} · {b.phone}</p>
                    </div>
                    <button
                      onClick={async () => {
                        try {
                          const res = await fetch(`/api/admin/offline-branches/${b.id}`, {
                            method: 'DELETE',
                            headers: { Authorization: `Bearer ${authToken}` },
                          });
                          if (res.ok) {
                            await purgeDeletedItemFromVaults('offlineBranches', b.id);
                            await deleteCloudItem('offline_branches', b.id);
                            onNotify('অফলাইন ব্রাঞ্চ মুছে ফেলা হয়েছে।');
                            await loadOverview(true);
                            onRefreshPublic();
                          } else {
                            onNotify('ব্রাঞ্চ মুছা যায়নি।');
                          }
                        } catch {
                          onNotify('সার্ভার ত্রুটি হয়েছে।');
                        }
                      }}
                      className="p-2 text-rose-500 hover:bg-rose-500/10 rounded-lg"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
              <div className="space-y-2">
                <h4 className="font-bold text-sm">সক্রিয় ব্যাচসমূহ</h4>
                {(data.offlineBatches as OfflineBatch[]).map((batch) => (
                  <div key={batch.id} className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex justify-between items-center text-xs">
                    <div>
                      <p className="font-bold text-sm">{batch.name}</p>
                      <p className="text-slate-500">{batch.branch} · {batch.schedule} · ৳{batch.monthlyFee}</p>
                    </div>
                    <button
                      onClick={async () => {
                        try {
                          const res = await fetch(`/api/admin/offline-batches/${batch.id}`, {
                            method: 'DELETE',
                            headers: { Authorization: `Bearer ${authToken}` },
                          });
                          if (res.ok) {
                            await purgeDeletedItemFromVaults('offlineBatches', batch.id);
                            await deleteCloudItem('offline_batches', batch.id);
                            onNotify('অফলাইন ব্যাচ মুছে ফেলা হয়েছে।');
                            await loadOverview(true);
                            onRefreshPublic();
                          } else {
                            onNotify('ব্যাচ মুছা যায়নি।');
                          }
                        } catch {
                          onNotify('সার্ভার ত্রুটি হয়েছে।');
                        }
                      }}
                      className="p-2 text-rose-500 hover:bg-rose-500/10 rounded-lg"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* EXAMS */}
      {section === 'exams' && (
        <div className="space-y-6">
          <form onSubmit={addExam} className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
            <h3 className="sm:col-span-2 font-bold text-base">নতুন MCQ পরীক্ষা তৈরি করুন (একের অধিক প্রশ্ন যুক্ত করা যাবে)</h3>
            <input type="text" required placeholder="পরীক্ষার শিরোনাম" value={newExam.title} onChange={(e) => setNewExam({ ...newExam, title: e.target.value })} className="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm" />
            <input type="text" required placeholder="বিষয়" value={newExam.subject} onChange={(e) => setNewExam({ ...newExam, subject: e.target.value })} className="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm" />
            <input type="number" placeholder="মোট নম্বর" value={newExam.totalMarks} onChange={(e) => setNewExam({ ...newExam, totalMarks: Number(e.target.value) })} className="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm" />
            <input type="number" placeholder="সময় (মিনিট)" value={newExam.durationMinutes} onChange={(e) => setNewExam({ ...newExam, durationMinutes: Number(e.target.value) })} className="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm" />
            <input type="text" placeholder={`প্রশ্ন #${draftExamQuestions.length + 1}`} value={newExam.qText} onChange={(e) => setNewExam({ ...newExam, qText: e.target.value })} className="sm:col-span-2 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm" />
            <input type="text" placeholder="অপশন ১" value={newExam.opt0} onChange={(e) => setNewExam({ ...newExam, opt0: e.target.value })} className="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm" />
            <input type="text" placeholder="অপশন ২" value={newExam.opt1} onChange={(e) => setNewExam({ ...newExam, opt1: e.target.value })} className="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm" />
            <input type="text" placeholder="অপশন ৩" value={newExam.opt2} onChange={(e) => setNewExam({ ...newExam, opt2: e.target.value })} className="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm" />
            <input type="text" placeholder="অপশন ৪" value={newExam.opt3} onChange={(e) => setNewExam({ ...newExam, opt3: e.target.value })} className="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm" />
            <select value={newExam.correctIndex} onChange={(e) => setNewExam({ ...newExam, correctIndex: Number(e.target.value) })} className="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm">
              <option value={0}>সঠিক উত্তর: অপশন ১</option>
              <option value={1}>সঠিক উত্তর: অপশন ২</option>
              <option value={2}>সঠিক উত্তর: অপশন ৩</option>
              <option value={3}>সঠিক উত্তর: অপশন ৪</option>
            </select>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={addDraftQuestion} className="px-4 py-2.5 rounded-xl border border-sky-500/40 text-sky-600 dark:text-sky-400 text-xs font-bold inline-flex items-center gap-1">
                <Plus className="w-4 h-4" /> প্রশ্ন তালিকায় যোগ করুন ({draftExamQuestions.length})
              </button>
              <button type="submit" className="px-5 py-2.5 rounded-xl bg-sky-600 text-white text-xs font-bold">
                পরীক্ষা প্রকাশ করুন
              </button>
            </div>
            {draftExamQuestions.length > 0 && (
              <div className="sm:col-span-2 p-3 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2 text-xs">
                <p className="font-bold">যুক্ত করা প্রশ্নসমূহ ({draftExamQuestions.length}টি):</p>
                {draftExamQuestions.map((dq, idx) => (
                  <div key={dq.id} className="flex justify-between items-center gap-2">
                    <span className="truncate">{idx + 1}. {dq.question}</span>
                    <button
                      type="button"
                      onClick={() => setDraftExamQuestions((prev) => prev.filter((x) => x.id !== dq.id))}
                      className="text-rose-500 font-bold shrink-0"
                    >
                      সরান
                    </button>
                  </div>
                ))}
              </div>
            )}
          </form>

          <div className="space-y-3">
            {(data.exams as Exam[]).map((ex) => (
              <div key={ex.id} className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex justify-between items-center gap-4">
                <div>
                  <h4 className="font-bold text-sm">{ex.title}</h4>
                  <p className="text-xs text-slate-500">{ex.subject} · {ex.questions?.length || 0} টি প্রশ্ন · {ex.durationMinutes} মিনিট · {ex.totalMarks} নম্বর</p>
                </div>
                <button onClick={() => deleteExam(ex.id)} className="p-2 text-rose-500 hover:bg-rose-500/10 rounded-lg" aria-label="পরীক্ষা মুছুন">
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* PAYMENTS VERIFICATION */}
      {section === 'payments' && (
        <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
          <h3 className="font-bold text-lg">পেমেন্ট, কোর্স/বই ও ক্লোথ স্টোর অর্ডার যাচাই</h3>
          {data.payments.length === 0 ? (
            <p className="text-sm text-slate-500">এখনো কোনো পেমেন্ট বা অর্ডার জমা পড়েনি।</p>
          ) : (
            <div className="space-y-3">
              {(data.payments as Payment[]).map((p) => (
                <div key={p.id} className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 flex flex-wrap justify-between items-center gap-4 text-xs">
                  <div className="space-y-1">
                    <p className="font-bold text-sm">
                      {p.userName} — {p.itemTitle}{' '}
                      <span className="text-[11px] font-semibold text-sky-600">({p.itemType})</span>
                    </p>
                    <p className="text-slate-500">{p.method} · TrxID: {p.trxId} · ৳{p.amount} · {p.date}</p>
                    {(p.userPhone || p.size || p.deliveryAddress) && (
                      <p className="text-slate-600 dark:text-slate-300">
                        {p.userPhone ? `মোবাইল: ${p.userPhone}` : ''}
                        {p.size ? ` · সাইজ: ${p.size}` : ''}
                        {p.deliveryAddress ? ` · ডেলিভারি ঠিকানা: ${p.deliveryAddress}` : ''}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-bold">{p.status}</span>
                    {p.status !== 'Verified' && (
                      <button onClick={() => verifyPayment(p.id, 'Verified')} className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-bold flex items-center gap-1">
                        <Check className="w-3.5 h-3.5" /> যাচাই ও আনলক
                      </button>
                    )}
                    {p.status !== 'Rejected' && (
                      <button onClick={() => verifyPayment(p.id, 'Rejected')} className="px-3 py-1.5 rounded-lg border border-rose-500/40 text-rose-500 font-bold flex items-center gap-1">
                        <X className="w-3.5 h-3.5" /> বাতিল
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ACADEMY SETTINGS */}
      {section === 'settings' && (
        <div className="space-y-6">
          <form onSubmit={saveSettings} className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8 space-y-5">
            <h3 className="font-bold text-lg flex items-center gap-2"><Settings className="w-5 h-5 text-sky-500" /> ওয়েবসাইট লোগো, কভার, যোগাযোগ ও পেমেন্ট নম্বর</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1">প্রতিষ্ঠানের নাম</label>
                <input type="text" value={settingsForm.name} onChange={(e) => setSettingsForm({ ...settingsForm, name: e.target.value })} className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1">ট্যাগলাইন / স্লোগান</label>
                <input type="text" value={settingsForm.tagline} onChange={(e) => setSettingsForm({ ...settingsForm, tagline: e.target.value })} className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1">অফিসিয়াল হটলাইন নম্বর</label>
                <input type="text" value={settingsForm.hotline} onChange={(e) => setSettingsForm({ ...settingsForm, hotline: e.target.value })} placeholder="আপনার আসল মোবাইল নম্বর লিখুন" className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1">যোগাযোগের ইমেইল</label>
                <input type="email" value={settingsForm.supportEmail} onChange={(e) => setSettingsForm({ ...settingsForm, supportEmail: e.target.value })} placeholder="support@..." className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm" />
              </div>
              <div className="md:col-span-2">
                <label className="block text-xs font-semibold text-slate-500 mb-1">মূল অফলাইন শাখার ঠিকানা</label>
                <input type="text" value={settingsForm.mainAddress} onChange={(e) => setSettingsForm({ ...settingsForm, mainAddress: e.target.value })} placeholder="অফলাইন ব্রাঞ্চের সম্পূর্ণ ঠিকানা" className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1">bKash নম্বর</label>
                <input type="text" value={settingsForm.paymentBkash} onChange={(e) => setSettingsForm({ ...settingsForm, paymentBkash: e.target.value })} placeholder="bKash Personal / Merchant" className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1">Nagad নম্বর</label>
                <input type="text" value={settingsForm.paymentNagad} onChange={(e) => setSettingsForm({ ...settingsForm, paymentNagad: e.target.value })} placeholder="Nagad Number" className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1">Rocket নম্বর</label>
                <input type="text" value={settingsForm.paymentRocket} onChange={(e) => setSettingsForm({ ...settingsForm, paymentRocket: e.target.value })} placeholder="Rocket Number" className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1">ব্যাংক অ্যাকাউন্ট তথ্য</label>
                <input type="text" value={settingsForm.paymentBank} onChange={(e) => setSettingsForm({ ...settingsForm, paymentBank: e.target.value })} placeholder="Bank Name & Account No." className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm" />
              </div>
              <div className="md:col-span-2">
                <label className="block text-xs font-semibold text-slate-500 mb-1">প্রতিষ্ঠান সম্পর্কে সংক্ষিপ্ত বিবরণ (About Us)</label>
                <textarea rows={2} value={settingsForm.aboutText} onChange={(e) => setSettingsForm({ ...settingsForm, aboutText: e.target.value })} className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm" />
              </div>
              <div className="md:col-span-2 p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 space-y-2">
                <label className="block text-xs font-extrabold text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
                  <Smartphone className="w-4 h-4" /> বইয়ের অ্যাপে প্রবেশ করুন (বইয়ের অ্যাপের এক্সটার্নাল লিংক)
                </label>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  এখানে লিংক দিলে ওয়েবসাইটের "বইয়ের অ্যাপে প্রবেশ করুন" বাটনে ক্লিক করলে সরাসরি ওই অ্যাপ বা লিংকে নিয়ে যাবে।
                </p>
                <input
                  type="url"
                  value={settingsForm.bookAppUrl || ''}
                  onChange={(e) => setSettingsForm({ ...settingsForm, bookAppUrl: e.target.value })}
                  placeholder="https://your-book-app-link.com"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-emerald-500/40 bg-white dark:bg-slate-950 text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1">ওয়েবসাইটের লোগো পরিবর্তন</label>
                <label className="cursor-pointer px-4 py-2.5 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 text-xs font-semibold flex items-center gap-2">
                  <Upload className="w-4 h-4 text-sky-500" />
                  <span>নতুন লোগো আপলোড করুন</span>
                  <input type="file" accept="image/*" onChange={(e) => handleFileUpdate(e, 'logo')} className="hidden" />
                </label>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1">হোমপেজ কভার ছবি পরিবর্তন</label>
                <label className="cursor-pointer px-4 py-2.5 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 text-xs font-semibold flex items-center gap-2">
                  <Upload className="w-4 h-4 text-sky-500" />
                  <span>নতুন কভার আপলোড করুন</span>
                  <input type="file" accept="image/*" onChange={(e) => handleFileUpdate(e, 'heroCover')} className="hidden" />
                </label>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1">শাহী AI হ্যান্ডসাম স্যার প্রোফাইল ছবি</label>
                <label className="cursor-pointer px-4 py-2.5 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 text-xs font-semibold flex items-center gap-2">
                  <Upload className="w-4 h-4 text-sky-500" />
                  <span>{settingsForm.maleTeacherAvatar ? 'স্যারের ছবি যুক্ত হয়েছে' : 'স্যারের ছবি আপলোড করুন'}</span>
                  <input type="file" accept="image/*" onChange={(e) => handleFileUpdate(e, 'maleTeacherAvatar')} className="hidden" />
                </label>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1">শাহী AI সম্মানিত ম্যাডাম প্রোফাইল ছবি</label>
                <label className="cursor-pointer px-4 py-2.5 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 text-xs font-semibold flex items-center gap-2">
                  <Upload className="w-4 h-4 text-sky-500" />
                  <span>{settingsForm.femaleTeacherAvatar ? 'ম্যাডামের ছবি যুক্ত হয়েছে' : 'ম্যাডামের ছবি আপলোড করুন'}</span>
                  <input type="file" accept="image/*" onChange={(e) => handleFileUpdate(e, 'femaleTeacherAvatar')} className="hidden" />
                </label>
              </div>
            </div>
            <button type="submit" className="px-6 py-3 rounded-xl bg-sky-600 text-white text-sm font-bold">সেটিংস সংরক্ষণ করুন</button>
          </form>

          <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-3">
            <h4 className="font-bold text-base">স্থায়ী ডেটা ব্যাকআপ ও পুনরুদ্ধার (Cloud / JSON File)</h4>
            <p className="text-xs text-slate-500">
              যেকোনো সময় সম্পূর্ণ ওয়েবসাইটের ব্যাকআপ ডাউনলোড করে রাখতে পারেন অথবা পূর্বের ব্যাকআপ ফাইল আপলোড করে ফিরিয়ে আনতে পারেন।
            </p>
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={downloadJsonBackup}
                className="px-4 py-2.5 rounded-xl bg-sky-600 text-white text-xs font-bold inline-flex items-center gap-2"
              >
                <Download className="w-4 h-4" /> সম্পূর্ণ ব্যাকআপ ডাউনলোড করুন (.json)
              </button>
              <label className="cursor-pointer px-4 py-2.5 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 text-xs font-bold inline-flex items-center gap-2">
                <Upload className="w-4 h-4 text-emerald-500" />
                <span>ব্যাকআপ ফাইল থেকে পুনরুদ্ধার করুন (.json)</span>
                <input type="file" accept=".json,application/json" onChange={restoreJsonBackup} className="hidden" />
              </label>
            </div>
          </div>
        </div>
      )}

      {/* AUDIT LOGS */}
      {section === 'logs' && (
        <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-3">
          <h3 className="font-bold text-lg flex items-center gap-2"><Activity className="w-5 h-5 text-sky-500" /> অ্যাডমিন অ্যাক্টিভিটি লগ</h3>
          {data.auditLogs.map((log: any) => (
            <div key={log.id} className="p-3 rounded-xl border border-slate-100 dark:border-slate-800 text-xs flex justify-between items-center gap-3">
              <div>
                <span className="font-bold text-sky-600 dark:text-sky-400">{log.actor}</span>: {log.action}
              </div>
              <span className="text-slate-400 tabular-nums shrink-0">{new Date(log.timestamp).toLocaleString()}</span>
            </div>
          ))}
        </div>
      )}

      {/* ARTICLES & BLOGS MANAGEMENT */}
      {section === 'articles' && (
        <div className="space-y-6">
          <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h3 className="font-bold text-lg flex items-center gap-2">
                <Newspaper className="w-5 h-5 text-sky-500" /> আর্টিকেল ও ব্লগ প্রকাশনা
              </h3>
              <p className="text-xs text-slate-500 mt-1">
                হ্যাশট্যাগসহ আর্টিকেল বা ব্লগ লিখুন, গ্যালারি থেকে থাম্বনেল দিন অথবা ওয়েবসাইট থেকেই স্বয়ংক্রিয় ব্যানার তৈরি করুন
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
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

          {(data.posts || []).length === 0 ? (
            <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-12 text-center space-y-2">
              <Newspaper className="w-10 h-10 text-slate-400 mx-auto" />
              <p className="font-bold">এখনো কোনো আর্টিকেল বা ব্লগ প্রকাশিত হয়নি</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {(data.posts || []).map((p: any) => (
                <div key={p.id} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden flex flex-col justify-between">
                  <div>
                    {p.thumbnail && isSafeUrl(p.thumbnail) && (
                      <div className="aspect-video bg-slate-100 dark:bg-slate-950 overflow-hidden">
                        <img src={p.thumbnail} alt={p.title} className="w-full h-full object-cover" />
                      </div>
                    )}
                    <div className="p-4 space-y-2">
                      <div className="flex items-center justify-between text-[11px] text-slate-500">
                        <span className="font-bold text-sky-600 dark:text-sky-400">{p.type === 'Blog' ? 'ব্লগ' : 'আর্টিকেল'} · {p.category}</span>
                        <span className="flex items-center gap-1"><Eye className="w-3.5 h-3.5" /> {p.reads || 0}</span>
                      </div>
                      <h4 className="font-bold text-sm">{p.title}</h4>
                      <p className="text-xs text-slate-500">লেখক: {p.author} ({p.authorRole || 'Admin'}) · {p.date}</p>
                      {Array.isArray(p.tags) && p.tags.length > 0 && (
                        <div className="flex flex-wrap gap-1 pt-1">
                          {p.tags.map((t: string, i: number) => (
                            <span key={i} className="px-2 py-0.5 rounded-md bg-amber-500/10 text-amber-600 dark:text-amber-400 text-[10px] font-bold">
                              {t}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="px-4 py-3 border-t border-slate-100 dark:border-slate-800 flex justify-end">
                    <button
                      type="button"
                      onClick={() => deletePost(p.id)}
                      className="text-xs text-rose-500 hover:underline font-bold inline-flex items-center gap-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> মুছে ফেলুন
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* KNOWLEDGE & ENTERTAINMENT MANAGEMENT */}
      {section === 'entertainment' && (
        <AdminEntertainmentManager
          authToken={authToken}
          categories={data.entertainmentCategories || DEFAULT_ENTERTAINMENT_CATEGORIES}
          videos={data.entertainmentVideos || []}
          seriesList={data.entertainmentSeries || []}
          episodes={data.entertainmentEpisodes || []}
          featuredContent={data.entertainmentFeaturedContent || DEFAULT_ENTERTAINMENT_FEATURED}
          savedPlaylists={data.youtubePlaylists || []}
          academySettings={settingsForm}
          onRefresh={async () => {
            await loadOverview(false);
            await onRefreshPublic();
          }}
          onNotify={onNotify}
        />
      )}

      <ArticleEditorModal
        open={articleModalOpen}
        authorName={currentUser.name}
        authToken={authToken}
        initialType={articleInitialType}
        onClose={() => setArticleModalOpen(false)}
        onSuccess={() => { loadOverview(false); onRefreshPublic(); }}
        onNotify={onNotify}
      />

      <ConfirmDeleteModal
        open={Boolean(pendingDeleteTarget)}
        title={pendingDeleteTarget?.title || ''}
        itemTypeLabel={pendingDeleteTarget?.itemTypeLabel || ''}
        extraWarning={pendingDeleteTarget?.extraWarning}
        deleting={isDeletingTarget}
        onCancel={() => !isDeletingTarget && setPendingDeleteTarget(null)}
        onConfirm={executeConfirmedDelete}
      />

      {/* Admin Internal Video Class Player Modal */}
      {previewAdminVideoClass && (() => {
        const allVc = (data.videoClasses || []) as VideoClass[];
        const queue = previewAdminVideoClass.playlistId
          ? allVc
              .filter((v) => v.playlistId === previewAdminVideoClass.playlistId)
              .sort((a, b) => (Number(a.playlistOrder) || 9999) - (Number(b.playlistOrder) || 9999))
          : allVc;
        const curIdx = queue.findIndex((v) => v.id === previewAdminVideoClass.id);
        const prevVc = curIdx > 0 ? queue[curIdx - 1] : null;
        const nextVc = curIdx >= 0 && curIdx < queue.length - 1 ? queue[curIdx + 1] : null;
        const showSidebar = queue.length > 1;

        return (
          <div className="fixed inset-0 z-50 bg-slate-950/90 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
            <div className={`w-full ${showSidebar ? 'max-w-6xl' : 'max-w-4xl'} rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden shadow-2xl my-auto`}>
              <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[11px] font-bold text-rose-500 truncate">
                    {previewAdminVideoClass.playlistTitle ? `${previewAdminVideoClass.playlistTitle} · ` : ''}
                    {previewAdminVideoClass.playlistOrder ? `#${previewAdminVideoClass.playlistOrder} · ` : ''}
                    {previewAdminVideoClass.subject}
                  </p>
                  <h3 className="text-sm sm:text-base font-extrabold truncate">{previewAdminVideoClass.title}</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setPreviewAdminVideoClass(null)}
                  className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
                  aria-label="বন্ধ করুন"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className={`grid grid-cols-1 ${showSidebar ? 'lg:grid-cols-12' : ''}`}>
                <div className={showSidebar ? 'lg:col-span-8 flex flex-col' : 'flex flex-col'}>
                  <YouTubeInternalPlayer
                    key={previewAdminVideoClass.videoId}
                    videoId={previewAdminVideoClass.videoId}
                    title={previewAdminVideoClass.title}
                    autoplay
                    hasPrev={Boolean(prevVc)}
                    hasNext={Boolean(nextVc)}
                    onPrev={() => prevVc && setPreviewAdminVideoClass(prevVc)}
                    onNext={() => nextVc && setPreviewAdminVideoClass(nextVc)}
                    onEnded={() => { if (nextVc) setPreviewAdminVideoClass(nextVc); }}
                  />
                </div>
                {showSidebar && (
                  <div className="lg:col-span-4 border-t lg:border-t-0 lg:border-l border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/70 flex flex-col">
                    <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs font-extrabold">
                      <span className="truncate">{previewAdminVideoClass.playlistTitle || 'ক্লাস তালিকা'}</span>
                      <span className="tabular-nums text-slate-500">{curIdx + 1}/{queue.length}</span>
                    </div>
                    <div className="p-2.5 space-y-2 max-h-[300px] lg:max-h-[460px] overflow-y-auto">
                      {queue.map((item, idx) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => setPreviewAdminVideoClass(item)}
                          className={`w-full p-2 rounded-xl border text-left flex items-center gap-2.5 transition ${
                            item.id === previewAdminVideoClass.id
                              ? 'border-rose-500 bg-rose-500/10'
                              : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-rose-500/50'
                          }`}
                        >
                          <span className="w-6 text-center text-[11px] font-extrabold tabular-nums text-slate-400">
                            {item.playlistOrder || idx + 1}
                          </span>
                          <img
                            src={item.thumbnail || `https://img.youtube.com/vi/${item.videoId}/hqdefault.jpg`}
                            alt={item.title}
                            className="w-20 aspect-video rounded-lg object-cover shrink-0 bg-slate-900"
                          />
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
