import React, { useState, useEffect } from 'react';
import {
  BookOpen, GraduationCap, Users, Video, FileText, Award, ShieldCheck,
  Search, Sun, Moon, Menu, X, ChevronRight, Download, User as UserIcon,
  LogOut, Home, Phone, Mail, MapPin, Clock, BookOpenCheck, Building,
  ArrowRight, CheckCircle2, Layers, Sparkles, HelpCircle, Hash, Newspaper,
  Eye, Trash2, Plus, ShoppingBag, PlayCircle, Smartphone, ExternalLink, ListVideo
} from 'lucide-react';
import {
  User, PublicState, Course, AcademicBook, PublicTeacher, PublicStudent, Exam, Post, VideoClass, SkillSubmission, Resource
} from './types';
import { DEFAULT_SKILL_CATEGORIES } from './data/skillCategories';
import { onAuthStateChanged } from 'firebase/auth';
import { isSafeUrl, generateArticleThumbnailDataUrl } from './utils/coverGenerator';
import {
  fetchPublicCatalogFromCloud,
  fetchMyUserProfileFromCloud,
  pullFullAdminSnapshotFromCloud,
  syncAdminOverviewToCloud,
  syncInquiryDirectToCloud,
  syncOrderDirectToCloud,
  subscribeToPublicCloudUpdates,
} from './utils/cloudSync';
import {
  getPendingCloudDeletes,
  loadAdminVault,
  loadPublicVault,
  saveAdminVault,
  savePublicVault,
} from './utils/localVault';
import { auth, isFirebaseBootstrappedAdmin, signOutFirebaseGoogle, AUTHORIZED_ADMIN_EMAILS } from './firebase';
import { AuthModal } from './components/AuthModal';
import { ReaderAppView } from './components/ReaderAppView';
import { ClothStoreView } from './components/ClothStoreView';
import { StudentDashboard } from './components/StudentDashboard';
import { AdminDashboard } from './components/AdminDashboard';
import { ArticleEditorModal } from './components/ArticleEditorModal';
import { PWAInstallButton, OfflineIndicator } from './components/PWAInstallButton';
import { ShahieAIWidget } from './components/ShahieAIWidget';
import { StudentSkillsHub, SkillsHubIcon } from './components/StudentSkillsHub';
import { SkillSubmissionModal } from './components/SkillSubmissionModal';
import { SkillDetailModal } from './components/SkillDetailModal';
import { StudentPortfolioView } from './components/StudentPortfolioView';
import { KnowledgeEntertainmentView, KnowledgeHubIcon } from './components/KnowledgeEntertainmentView';
import { YouTubeInternalPlayer } from './components/YouTubeInternalPlayer';
import { DEFAULT_ENTERTAINMENT_CATEGORIES, DEFAULT_ENTERTAINMENT_FEATURED } from './data/entertainmentCategories';

type MainView =
  | 'home'
  | 'courses'
  | 'video-classes'
  | 'books'
  | 'reader-app'
  | 'cloth-store'
  | 'skills-hub'
  | 'entertainment'
  | 'student-portfolio'
  | 'articles'
  | 'teachers'
  | 'students'
  | 'resources'
  | 'offline'
  | 'exams'
  | 'dashboard'
  | 'admin';

export default function App() {
  const [darkMode, setDarkMode] = useState(true);
  const [appShellMode, setAppShellMode] = useState<'app' | 'web'>('app');
  const [activeView, setActiveView] = useState<MainView>('home');
  const [publicData, setPublicData] = useState<PublicState | null>(null);
  const [loading, setLoading] = useState(true);

  // Persistent session auth in localStorage
  const [authToken, setAuthToken] = useState(() => localStorage.getItem('et_auth_token') || '');
  const [currentUser, setCurrentUser] = useState<User | null>(() => {
    try {
      const cached = localStorage.getItem('et_current_user');
      return cached ? JSON.parse(cached) : null;
    } catch {
      return null;
    }
  });
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<'login' | 'register'>('login');

  // Navigation & Search
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [selectedBookSector, setSelectedBookSector] = useState<'সবগুলো' | 'একাডেমিক বই' | 'একাডেমিক ই-বুক' | 'পিডিএফ' | 'হার্ডকভার'>('সবগুলো');
  const [adminInitialSection, setAdminInitialSection] = useState<string>('overview');
  const [activeVideoClass, setActiveVideoClass] = useState<VideoClass | null>(null);
  const [videoClassPlaylistFilter, setVideoClassPlaylistFilter] = useState<string>('all');

  // Detail Modals
  const [detailCourse, setDetailCourse] = useState<Course | null>(null);
  const [detailTeacher, setDetailTeacher] = useState<PublicTeacher | null>(null);
  const [detailStudent, setDetailStudent] = useState<PublicStudent | null>(null);
  const [detailResource, setDetailResource] = useState<Resource | null>(null);

  // Checkout Modal
  const [checkoutItem, setCheckoutItem] = useState<{
    id: string;
    title: string;
    price: number;
    type: 'course' | 'book' | 'batch';
  } | null>(null);
  const [payMethod, setPayMethod] = useState<'bKash' | 'Nagad' | 'Rocket' | 'Bank'>('bKash');
  const [trxId, setTrxId] = useState('');
  const [checkoutPhone, setCheckoutPhone] = useState('');

  // Customer Inquiry Form State
  const [inqName, setInqName] = useState('');
  const [inqPhone, setInqPhone] = useState('');
  const [inqEmail, setInqEmail] = useState('');
  const [inqType, setInqType] = useState('ভর্তি তথ্য');
  const [inqSubject, setInqSubject] = useState('');
  const [inqMessage, setInqMessage] = useState('');
  const [inqSubmitting, setInqSubmitting] = useState(false);
  const [inqSuccessMsg, setInqSuccessMsg] = useState('');

  // Exam Runner Modal
  const [activeExam, setActiveExam] = useState<Exam | null>(null);
  const [examAnswers, setExamAnswers] = useState<Record<string, number>>({});
  const [examResult, setExamResult] = useState<any>(null);

  // Articles & Blogs state
  const [activeArticle, setActiveArticle] = useState<Post | null>(null);
  const [articleEditorOpen, setArticleEditorOpen] = useState(false);
  const [articleEditorType, setArticleEditorType] = useState<'Article' | 'Blog'>('Article');
  const [articleTypeFilter, setArticleTypeFilter] = useState<'All' | 'Article' | 'Blog'>('All');
  const [selectedTag, setSelectedTag] = useState<string>('All');

  // Student Skills & Entrepreneurship Hub + Portfolio
  const [portfolioUserId, setPortfolioUserId] = useState('');
  const [skillModalOpen, setSkillModalOpen] = useState(false);
  const [editingSkillWork, setEditingSkillWork] = useState<SkillSubmission | null>(null);
  const [detailSkillWork, setDetailSkillWork] = useState<SkillSubmission | null>(null);
  const [entertainmentTarget, setEntertainmentTarget] = useState<{
    itemType: 'video' | 'series' | 'episode';
    itemId: string;
    seriesId?: string;
  } | null>(null);

  // Toast Notification
  const [toast, setToast] = useState('');
  const autoCloudHydratedRef = React.useRef(false);
  const lastPublicFetchRef = React.useRef(0);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
  }, [darkMode]);

  useEffect(() => {
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      Boolean((window.navigator as { standalone?: boolean }).standalone);
    if (isStandalone) {
      setAppShellMode('app');
    }
  }, []);

  useEffect(() => {
    if (currentUser) {
      setInqName((prev) => prev || currentUser.name || '');
      setInqPhone((prev) => prev || currentUser.mobile || '');
      setInqEmail((prev) => prev || currentUser.email || '');
    }
  }, [currentUser]);

  const recoverSessionFromFirebase = async (fbUser: import('firebase/auth').User | null): Promise<string> => {
    if (!fbUser || !fbUser.emailVerified) return '';
    try {
      const idToken = await fbUser.getIdToken();
      const isAdminEmail = AUTHORIZED_ADMIN_EMAILS.includes((fbUser.email || '').trim().toLowerCase());
      const cloudProfile = isAdminEmail ? null : await fetchMyUserProfileFromCloud(fbUser.uid);
      const res = await fetch('/api/auth/firebase-session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken, cloudProfile }),
      });
      const data = await res.json();
      if (res.ok && data.success && data.token && data.user) {
        setAuthToken(data.token);
        setCurrentUser(data.user);
        localStorage.setItem('et_auth_token', data.token);
        localStorage.setItem('et_current_user', JSON.stringify(data.user));
        return data.token;
      }
    } catch {
      // ignore transient recovery failure
    }
    return '';
  };

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const portfolioParam = params.get('portfolio');
    if (portfolioParam && portfolioParam.trim()) {
      setPortfolioUserId(portfolioParam.trim());
      setActiveView('student-portfolio');
    }
    fetchPublicState(true, true);
    if (authToken) {
      verifyStoredSession(authToken);
    }

    let publicStream: EventSource | null = null;
    let streamReconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let unmounted = false;

    const connectPublicStream = () => {
      if (unmounted || typeof EventSource === 'undefined') return;
      try {
        publicStream = new EventSource('/api/public/stream');
        publicStream.addEventListener('content_updated', () => {
          fetchPublicState(false, true);
        });
        publicStream.onerror = () => {
          if (publicStream) {
            publicStream.close();
            publicStream = null;
          }
          if (!unmounted && !streamReconnectTimer) {
            streamReconnectTimer = setTimeout(() => {
              streamReconnectTimer = null;
              connectPublicStream();
            }, 4000);
          }
        };
      } catch {
        // ignore if EventSource fails to initialize
      }
    };
    connectPublicStream();

    const unsubCloudRealtime = subscribeToPublicCloudUpdates(() => {
      fetchPublicState(true, true);
    });

    const unsubAuth = onAuthStateChanged(auth, async (fbUser) => {
      if (!fbUser || !fbUser.emailVerified) return;

      let activeToken = localStorage.getItem('et_auth_token') || '';
      let sessionValid = false;
      if (activeToken) {
        try {
          const check = await fetch('/api/me', {
            headers: { Authorization: `Bearer ${activeToken}` },
          });
          if (check.ok) {
            const checkJson = await check.json();
            if (checkJson.success && checkJson.user) {
              sessionValid = true;
              setCurrentUser(checkJson.user);
              localStorage.setItem('et_current_user', JSON.stringify(checkJson.user));
            }
          }
        } catch {
          // ignore
        }
      }

      if (!sessionValid) {
        activeToken = await recoverSessionFromFirebase(fbUser);
      }

      // If bootstrapped Admin is signed in, automatically restore Cloud Firestore + local vault snapshot into Express & sync back
      if (activeToken && isFirebaseBootstrappedAdmin() && !autoCloudHydratedRef.current) {
        autoCloudHydratedRef.current = true;
        try {
          const [cloudSnap, localVault] = await Promise.all([
            pullFullAdminSnapshotFromCloud().catch(() => null),
            loadAdminVault().catch(() => null),
          ]);
          if (localVault) {
            await fetch('/api/admin/restore-from-cloud', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${activeToken}` },
              body: JSON.stringify({ ...localVault, replace: false }),
            });
          }
          if (cloudSnap) {
            await fetch('/api/admin/restore-from-cloud', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${activeToken}` },
              body: JSON.stringify({ ...cloudSnap, replace: false }),
            });
          }
          const ovRes = await fetch('/api/admin/overview', {
            headers: { Authorization: `Bearer ${activeToken}` },
          });
          const ovJson = await ovRes.json();
          if (ovRes.ok && ovJson.success) {
            saveAdminVault(ovJson).catch(() => undefined);
            await syncAdminOverviewToCloud(ovJson);
          }
          fetchPublicState(true, true);
        } catch {
          // non-fatal background sync
        }
      }
    });

    const onPwaInstalled = () => {
      setAppShellMode('app');
      setToast('অভিনন্দন! অ্যাপটি সফলভাবে ডাউনলোড ও ইনস্টল হয়েছে।');
      setTimeout(() => setToast(''), 5000);
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible' && Date.now() - lastPublicFetchRef.current >= 15000) {
        fetchPublicState(false);
      }
    };
    window.addEventListener('pwa-installed-success', onPwaInstalled);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      unmounted = true;
      if (streamReconnectTimer) clearTimeout(streamReconnectTimer);
      if (publicStream) publicStream.close();
      unsubCloudRealtime();
      unsubAuth();
      window.removeEventListener('pwa-installed-success', onPwaInstalled);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, []);

  useEffect(() => {
    if (Date.now() - lastPublicFetchRef.current >= 15000) {
      fetchPublicState(false);
    }
  }, [activeView]);

  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 4000);
  };

  const verifyStoredSession = async (token: string) => {
    try {
      await auth.authStateReady().catch(() => undefined);
      const res = await fetch('/api/me', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.status === 401) {
        if (auth.currentUser?.emailVerified) {
          const recovered = await recoverSessionFromFirebase(auth.currentUser);
          if (recovered) return;
        }
        setAuthToken('');
        setCurrentUser(null);
        localStorage.removeItem('et_auth_token');
        localStorage.removeItem('et_current_user');
        setActiveView((prev) => (prev === 'admin' || prev === 'dashboard' ? 'home' : prev));
        return;
      }
      const data = await res.json();
      if (res.ok && data.success && data.user) {
        setCurrentUser(data.user);
        localStorage.setItem('et_current_user', JSON.stringify(data.user));
      }
    } catch {
      // ignore transient network check error
    }
  };

  const mergeById = <T extends { id?: string; updatedAt?: string; lastUpdatedAt?: string; createdAt?: string }>(
    primary: T[] = [],
    fallback: T[] = []
  ): T[] => {
    const map = new Map<string, T>();
    for (const item of fallback) {
      if (item?.id) map.set(item.id, item);
    }
    for (const item of primary) {
      if (item?.id) {
        const existing = map.get(item.id);
        if (existing) {
          const existingTs = Date.parse(existing.updatedAt || existing.lastUpdatedAt || existing.createdAt || '');
          const incomingTs = Date.parse(item.updatedAt || item.lastUpdatedAt || item.createdAt || '');
          if (!Number.isNaN(existingTs) && !Number.isNaN(incomingTs) && existingTs > incomingTs) {
            map.set(item.id, { ...item, ...existing });
            continue;
          }
        }
        map.set(item.id, { ...(existing || {}), ...item });
      }
    }
    return Array.from(map.values());
  };

  const fetchPublicState = async (includeCloud: boolean | unknown = true, force = false) => {
    const shouldFetchCloud = typeof includeCloud === 'boolean' ? includeCloud : true;
    if (!force && Date.now() - lastPublicFetchRef.current < 1500) return;
    lastPublicFetchRef.current = Date.now();
    try {
      const [serverRes, cloudData, cachedVault, pendingDeletes] = await Promise.all([
        fetch('/api/public/state').then((r) => r.json()).catch(() => null),
        shouldFetchCloud ? fetchPublicCatalogFromCloud().catch(() => null) : Promise.resolve(null),
        loadPublicVault().catch(() => null),
        getPendingCloudDeletes().catch(() => []),
      ]);

      if (!serverRes && !cloudData && !cachedVault) return;

      const deletedSetByCol = new Map<string, Set<string>>();
      for (const del of pendingDeletes || []) {
        if (!deletedSetByCol.has(del.collection)) deletedSetByCol.set(del.collection, new Set());
        deletedSetByCol.get(del.collection)!.add(del.id);
      }
      const filterNotDeleted = <T extends { id?: string }>(arr: T[] | undefined, col: string): T[] => {
        const list = Array.isArray(arr) ? arr : [];
        const delSet = deletedSetByCol.get(col);
        if (!delSet || delSet.size === 0) return list;
        return list.filter((item) => !item?.id || !delSet.has(item.id));
      };

      const base: PublicState = serverRes || cachedVault || {
        academySettings: cloudData?.academySettings || {
          name: 'Excellence Teaching Home',
          tagline: 'অনলাইন ও অফলাইন শিক্ষা প্ল্যাটফর্ম',
          logo: '',
          heroCover: '/assets/aistudio/________________e6daf52f.png',
          hotline: '',
          supportEmail: '',
          mainAddress: '',
          aboutText: '',
        },
        courses: [],
        academicBooks: [],
        readerBooks: [],
        videoClasses: [],
        youtubePlaylists: [],
        clothProducts: [],
        resources: [],
        offlineBranches: [],
        offlineBatches: [],
        exams: [],
        posts: [],
        notifications: [],
        teachers: [],
        students: [],
        skillCategories: [],
        skillSubmissions: [],
        entertainmentCategories: [],
        entertainmentVideos: [],
        entertainmentSeries: [],
        entertainmentEpisodes: [],
        entertainmentFeaturedContent: DEFAULT_ENTERTAINMENT_FEATURED,
        stats: { totalStudents: 0, totalTeachers: 0, totalCourses: 0, totalBooks: 0 },
      };

      // Use cached offline vault only when backend server snapshot is unavailable (offline PWA fallback)
      if (cachedVault && !serverRes) {
        base.courses = mergeById(base.courses, filterNotDeleted(cachedVault.courses, 'courses'));
        base.academicBooks = mergeById(base.academicBooks, filterNotDeleted(cachedVault.academicBooks, 'academic_books'));
        base.readerBooks = mergeById(base.readerBooks, filterNotDeleted(cachedVault.readerBooks, 'reader_books'));
        base.videoClasses = mergeById(base.videoClasses || [], filterNotDeleted(cachedVault.videoClasses, 'video_classes'));
        base.youtubePlaylists = mergeById(base.youtubePlaylists || [], filterNotDeleted(cachedVault.youtubePlaylists, 'youtube_playlists'));
        base.clothProducts = mergeById(base.clothProducts || [], filterNotDeleted(cachedVault.clothProducts, 'cloth_products'));
        base.resources = mergeById(base.resources, filterNotDeleted(cachedVault.resources, 'resources'));
        base.offlineBranches = mergeById(base.offlineBranches, filterNotDeleted(cachedVault.offlineBranches, 'offline_branches'));
        base.offlineBatches = mergeById(base.offlineBatches, filterNotDeleted(cachedVault.offlineBatches, 'offline_batches'));
        base.exams = mergeById(base.exams, filterNotDeleted(cachedVault.exams, 'exams'));
        base.posts = mergeById(base.posts, filterNotDeleted(cachedVault.posts, 'posts'));
        base.notifications = mergeById(base.notifications, filterNotDeleted(cachedVault.notifications, 'notifications'));
        base.entertainmentVideos = mergeById(base.entertainmentVideos || [], filterNotDeleted(cachedVault.entertainmentVideos, 'entertainment_videos'));
        base.entertainmentSeries = mergeById(base.entertainmentSeries || [], filterNotDeleted(cachedVault.entertainmentSeries, 'entertainment_series'));
        base.entertainmentEpisodes = mergeById(base.entertainmentEpisodes || [], filterNotDeleted(cachedVault.entertainmentEpisodes, 'entertainment_episodes'));
        base.skillSubmissions = mergeById(base.skillSubmissions || [], filterNotDeleted(cachedVault.skillSubmissions, 'skill_submissions'));
        base.teachers = mergeById(base.teachers || [], cachedVault.teachers || []);
        base.students = mergeById(base.students || [], cachedVault.students || []);
      }

      if (cloudData) {
        base.courses = mergeById(filterNotDeleted(cloudData.courses, 'courses'), base.courses);
        base.academicBooks = mergeById(filterNotDeleted(cloudData.academicBooks, 'academic_books'), base.academicBooks);
        base.readerBooks = mergeById(filterNotDeleted(cloudData.readerBooks, 'reader_books'), base.readerBooks);
        base.videoClasses = mergeById(filterNotDeleted(cloudData.videoClasses, 'video_classes'), base.videoClasses || []);
        base.youtubePlaylists = mergeById(filterNotDeleted(cloudData.youtubePlaylists, 'youtube_playlists'), base.youtubePlaylists || []);
        base.clothProducts = mergeById(filterNotDeleted(cloudData.clothProducts, 'cloth_products'), base.clothProducts || []);
        base.resources = mergeById(filterNotDeleted(cloudData.resources, 'resources'), base.resources);
        base.offlineBranches = mergeById(filterNotDeleted(cloudData.offlineBranches, 'offline_branches'), base.offlineBranches);
        base.offlineBatches = mergeById(filterNotDeleted(cloudData.offlineBatches, 'offline_batches'), base.offlineBatches);
        base.exams = mergeById(filterNotDeleted(cloudData.exams, 'exams'), base.exams);
        base.posts = mergeById(filterNotDeleted(cloudData.posts, 'posts'), base.posts);
        base.notifications = mergeById(filterNotDeleted(cloudData.notifications, 'notifications'), base.notifications);
        base.entertainmentVideos = mergeById(filterNotDeleted(cloudData.entertainmentVideos, 'entertainment_videos'), base.entertainmentVideos || []);
        base.entertainmentSeries = mergeById(filterNotDeleted(cloudData.entertainmentSeries, 'entertainment_series'), base.entertainmentSeries || []);
        base.entertainmentEpisodes = mergeById(filterNotDeleted(cloudData.entertainmentEpisodes, 'entertainment_episodes'), base.entertainmentEpisodes || []);
        if (Array.isArray(cloudData.skillCategories) && cloudData.skillCategories.length > 0) {
          base.skillCategories = mergeById(cloudData.skillCategories, base.skillCategories || []);
        }
        base.skillSubmissions = mergeById(filterNotDeleted(cloudData.skillSubmissions, 'skill_submissions'), base.skillSubmissions || []);
        base.teachers = mergeById(cloudData.teachers || [], base.teachers || []);
        base.students = mergeById(cloudData.students || [], base.students || []);

        if (cloudData.academySettings) {
          const cs = cloudData.academySettings;
          const s = base.academySettings;
          const normalizedCloudHero =
            cs.heroCover && cs.heroCover !== '/assets/aistudio/file_00000000e1fc8211bd15289d39549a91_e70c6c8b.png'
              ? cs.heroCover
              : s.heroCover;
          base.academySettings = {
            ...s,
            name: cs.name || s.name,
            tagline: cs.tagline || s.tagline,
            logo: cs.logo || s.logo,
            heroCover: normalizedCloudHero,
            hotline: cs.hotline || s.hotline || '',
            supportEmail: cs.supportEmail || s.supportEmail || '',
            mainAddress: cs.mainAddress || s.mainAddress || '',
            aboutText: cs.aboutText || s.aboutText || '',
            paymentBkash: cs.paymentBkash || s.paymentBkash || '',
            paymentNagad: cs.paymentNagad || s.paymentNagad || '',
            paymentRocket: cs.paymentRocket || s.paymentRocket || '',
            paymentBank: cs.paymentBank || s.paymentBank || '',
            bookAppUrl: cs.bookAppUrl || s.bookAppUrl || '',
            maleTeacherAvatar: cs.maleTeacherAvatar || s.maleTeacherAvatar || '',
            femaleTeacherAvatar: cs.femaleTeacherAvatar || s.femaleTeacherAvatar || '',
          };
          if (cs.featuredHeroMode) {
            base.entertainmentFeaturedContent = {
              heroMode: cs.featuredHeroMode,
              heroVideoId: cs.featuredHeroVideoId || '',
              heroSeriesId: cs.featuredHeroSeriesId || '',
              customHeadline: cs.featuredHeadline || '',
              customSubtitle: cs.featuredSubtitle || '',
              customBackdropUrl: cs.featuredBackdropUrl || '',
            };
          }
        }
      }

      if (
        !base.academySettings.heroCover ||
        base.academySettings.heroCover === '/assets/aistudio/file_00000000e1fc8211bd15289d39549a91_e70c6c8b.png'
      ) {
        base.academySettings.heroCover = '/assets/aistudio/________________e6daf52f.png';
      }

      base.stats = {
        ...base.stats,
        totalTeachers: base.teachers.length,
        totalStudents: Math.max(base.stats?.totalStudents || 0, base.students.length),
        totalCourses: base.courses.length,
        totalBooks: base.academicBooks.length + base.readerBooks.length,
        totalSkillWorks: (base.skillSubmissions || []).length,
        totalEntertainmentVideos:
          (base.entertainmentVideos || []).length + (base.entertainmentEpisodes || []).length,
      };

      setPublicData(base);
      savePublicVault(base).catch(() => undefined);
    } catch {
      // handled cleanly
    } finally {
      setLoading(false);
    }
  };

  const handleCustomerInquirySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setInqSuccessMsg('');
    if (!inqName.trim() || inqName.trim().length < 2) {
      notify('অনুগ্রহ করে আপনার পূর্ণ নাম লিখুন।');
      return;
    }
    if (!inqPhone.trim() || inqPhone.trim().length < 6) {
      notify('অনুগ্রহ করে সচল মোবাইল নম্বর লিখুন।');
      return;
    }
    if (!inqMessage.trim() || inqMessage.trim().length < 4) {
      notify('অনুগ্রহ করে আপনার বার্তা বা প্রশ্ন বিস্তারিত লিখুন।');
      return;
    }
    setInqSubmitting(true);
    try {
      const res = await fetch('/api/inquiries', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: inqName.trim(),
          phone: inqPhone.trim(),
          email: inqEmail.trim(),
          inquiryType: inqType,
          subject: inqSubject.trim(),
          message: inqMessage.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        notify(data.message || 'তথ্য জমা দেওয়া যায়নি।');
        return;
      }
      if (data.inquiry) {
        await syncInquiryDirectToCloud(data.inquiry);
      }
      setInqSubject('');
      setInqMessage('');
      setInqSuccessMsg(data.message || 'আপনার তথ্য স্থায়ীভাবে সংরক্ষিত হয়েছে!');
      notify('আপনার তথ্য সফলভাবে সংরক্ষিত হয়েছে!');
    } catch {
      notify('সার্ভারের সাথে সংযোগ বিচ্ছিন্ন হয়েছে।');
    } finally {
      setInqSubmitting(false);
    }
  };

  const handleAuthSuccess = (token: string, user: User, message: string) => {
    setAuthToken(token);
    setCurrentUser(user);
    localStorage.setItem('et_auth_token', token);
    localStorage.setItem('et_current_user', JSON.stringify(user));
    setAuthModalOpen(false);
    notify(message);
    fetchPublicState();
  };

  const handleLogout = () => {
    setAuthToken('');
    setCurrentUser(null);
    localStorage.removeItem('et_auth_token');
    localStorage.removeItem('et_current_user');
    signOutFirebaseGoogle();
    if (activeView === 'admin' || activeView === 'dashboard') {
      setActiveView('home');
    }
    notify('সফলভাবে লগআউট হয়েছে।');
    fetchPublicState(true);
  };

  const startCheckout = (item: { id: string; title: string; price: number; type: 'course' | 'book' | 'batch' }) => {
    if (!currentUser || !authToken) {
      setAuthModalMode('login');
      setAuthModalOpen(true);
      notify('এনরোল বা অর্ডার করতে প্রথমে লগইন করুন।');
      return;
    }
    setCheckoutItem(item);
    setCheckoutPhone(currentUser.mobile || '');
    setTrxId('');
  };

  const submitCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!checkoutItem || !authToken) return;
    try {
      const res = await fetch('/api/payments', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          itemId: checkoutItem.id,
          itemType: checkoutItem.type,
          itemTitle: checkoutItem.title,
          amount: checkoutItem.price,
          method: payMethod,
          trxId,
          userPhone: checkoutPhone.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        notify(data.message || 'পেমেন্ট জমা দেওয়া যায়নি।');
        return;
      }
      if (data.payment) {
        await syncOrderDirectToCloud(data.payment);
      }
      if (data.user) {
        setCurrentUser(data.user);
        localStorage.setItem('et_current_user', JSON.stringify(data.user));
      }
      setCheckoutItem(null);
      notify(data.message || 'সফলভাবে জমা হয়েছে!');
      fetchPublicState();
    } catch {
      notify('সার্ভারের সাথে সংযোগ বিচ্ছিন্ন হয়েছে।');
    }
  };

  const submitExam = async () => {
    if (!activeExam || !authToken) return;
    const res = await fetch(`/api/exams/${activeExam.id}/submit`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({ answers: examAnswers }),
    });
    const data = await res.json();
    if (data.success) {
      setExamResult(data.result);
    }
  };

  const filteredVideoClasses = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = (publicData?.videoClasses || []).filter((vc) => {
      const matchesPlaylist =
        videoClassPlaylistFilter === 'all' ||
        (videoClassPlaylistFilter === 'single'
          ? !vc.playlistId
          : vc.playlistId === videoClassPlaylistFilter);
      if (!matchesPlaylist) return false;
      return (
        !q ||
        vc.title.toLowerCase().includes(q) ||
        vc.subject.toLowerCase().includes(q) ||
        (vc.instructor && vc.instructor.toLowerCase().includes(q)) ||
        (vc.playlistTitle && vc.playlistTitle.toLowerCase().includes(q))
      );
    });
    const playlistFirstIdx = new Map<string, number>();
    filtered.forEach((item, idx) => {
      if (item.playlistId && !playlistFirstIdx.has(item.playlistId)) {
        playlistFirstIdx.set(item.playlistId, idx);
      }
    });
    return filtered
      .map((item, idx) => ({
        item,
        groupIdx: item.playlistId ? (playlistFirstIdx.get(item.playlistId) ?? idx) : idx,
        orderVal: item.playlistId ? (Number(item.playlistOrder) || 99999) : idx,
      }))
      .sort((a, b) => (a.groupIdx !== b.groupIdx ? a.groupIdx - b.groupIdx : a.orderVal - b.orderVal))
      .map((entry) => entry.item);
  }, [publicData?.videoClasses, searchQuery, videoClassPlaylistFilter]);

  if (loading || !publicData) {
    return (
      <div className="min-h-screen bg-slate-950 text-white flex flex-col items-center justify-center p-6">
        <div className="w-12 h-12 border-4 border-sky-500 border-t-transparent rounded-full animate-spin mb-4" />
        <p className="text-sm font-semibold text-slate-300">Excellence Teaching Home লোড হচ্ছে...</p>
      </div>
    );
  }

  const settings = publicData.academySettings;
  const isAdmin = currentUser?.role === 'Admin';

  const filteredCourses = publicData.courses.filter((c) => {
    const matchCat = selectedCategory === 'All' || c.category.toLowerCase().includes(selectedCategory.toLowerCase());
    const q = searchQuery.trim().toLowerCase();
    const matchQ = !q || c.title.toLowerCase().includes(q) || c.instructor.toLowerCase().includes(q);
    return matchCat && matchQ;
  });

  const filteredAcademicBooks = publicData.academicBooks.filter((b) => {
    const matchSector = selectedBookSector === 'সবগুলো' || (b.sector || 'একাডেমিক বই') === selectedBookSector;
    const q = searchQuery.trim().toLowerCase();
    const matchQ = !q || b.title.toLowerCase().includes(q) || b.author.toLowerCase().includes(q) || b.subject.toLowerCase().includes(q);
    return matchSector && matchQ;
  });

  const allTags = Array.from(
    new Set(
      (publicData.posts || []).flatMap((p) => (Array.isArray(p.tags) ? p.tags : []))
    )
  );

  const filteredPosts = (publicData.posts || []).filter((p) => {
    const matchType = articleTypeFilter === 'All' || (p.type || 'Article') === articleTypeFilter;
    const matchTag = selectedTag === 'All' || (Array.isArray(p.tags) && p.tags.includes(selectedTag));
    const q = searchQuery.trim().toLowerCase();
    const matchQ =
      !q ||
      p.title.toLowerCase().includes(q) ||
      (p.content && p.content.toLowerCase().includes(q)) ||
      (p.author && p.author.toLowerCase().includes(q)) ||
      (p.category && p.category.toLowerCase().includes(q)) ||
      (Array.isArray(p.tags) && p.tags.some((t) => t.toLowerCase().includes(q)));
    return matchType && matchTag && matchQ;
  });

  const openArticleReader = async (post: Post) => {
    setActiveArticle(post);
    try {
      const res = await fetch(`/api/posts/${post.id}/read`, { method: 'POST' });
      const data = await res.json();
      if (data.success && typeof data.reads === 'number') {
        setActiveArticle((prev) => (prev && prev.id === post.id ? { ...prev, reads: data.reads } : prev));
        setPublicData((prev) => {
          if (!prev) return prev;
          return {
            ...prev,
            posts: prev.posts.map((p) => (p.id === post.id ? { ...p, reads: data.reads } : p)),
          };
        });
      }
    } catch {
      // ignore
    }
  };

  const handleDeletePost = async (postId: string) => {
    try {
      const res = await fetch(`/api/posts/${postId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${authToken}` },
      });
      const data = await res.json();
      if (data.success) {
        notify('পোস্টটি মুছে ফেলা হয়েছে।');
        setActiveArticle(null);
        fetchPublicState();
      } else {
        notify(data.message || 'পোস্ট মোছা সম্ভব হয়নি।');
      }
    } catch {
      notify('সার্ভার ত্রুটি হয়েছে।');
    }
  };

  const openArticleWriter = (type: 'Article' | 'Blog' = 'Article') => {
    if (!currentUser) {
      notify('আর্টিকেল বা ব্লগ লিখতে অনুগ্রহ করে প্রথমে লগইন করুন।');
      setAuthModalMode('login');
      setAuthModalOpen(true);
      return;
    }
    setArticleEditorType(type);
    setArticleEditorOpen(true);
  };

  const openPortfolio = (userId: string) => {
    if (!userId) return;
    setPortfolioUserId(userId);
    setActiveView('student-portfolio');
    try {
      const url = new URL(window.location.href);
      url.searchParams.set('portfolio', userId);
      window.history.replaceState({}, '', url.toString());
    } catch {
      // ignore
    }
  };

  const exitPortfolioToHub = () => {
    setActiveView('skills-hub');
    try {
      const url = new URL(window.location.href);
      url.searchParams.delete('portfolio');
      window.history.replaceState({}, '', url.toString());
    } catch {
      // ignore
    }
  };

  const openSkillSubmit = (workToEdit?: SkillSubmission | null) => {
    if (!currentUser || !authToken) {
      notify('কাজ বা দক্ষতা প্রকাশ করতে অনুগ্রহ করে প্রথমে লগইন করুন।');
      setAuthModalMode('login');
      setAuthModalOpen(true);
      return;
    }
    setEditingSkillWork(workToEdit || null);
    setSkillModalOpen(true);
  };

  const openSkillDetail = async (work: SkillSubmission) => {
    setDetailSkillWork(work);
    try {
      const res = await fetch(`/api/skills/${work.id}/view`, { method: 'POST' });
      const data = await res.json();
      if (data.success && typeof data.views === 'number') {
        setDetailSkillWork((prev) => (prev && prev.id === work.id ? { ...prev, views: data.views } : prev));
      }
    } catch {
      // ignore
    }
  };

  const navigateProtected = (view: MainView) => {
    if (view === 'admin' && !isAdmin) {
      setActiveView('home');
      return;
    }
    if (view === 'dashboard' && !currentUser) {
      setAuthModalMode('login');
      setAuthModalOpen(true);
      return;
    }
    setActiveView(view);
    setMobileMenuOpen(false);
  };

  const isFullBleedView = activeView === 'reader-app' || activeView === 'cloth-store' || activeView === 'entertainment';

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 pb-20 lg:pb-0 transition-colors overflow-x-clip">
      {/* Native Mobile App Status Bar */}
      <div className="bg-slate-900 text-slate-300 text-[11px] px-3 sm:px-6 py-1.5 flex items-center justify-between gap-2 font-mono tracking-wide border-b border-slate-800">
        <span className="font-bold text-sky-400 flex items-center gap-1.5 min-w-0 truncate">
          <Smartphone className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">{settings.name}</span>
          <span className="hidden sm:inline shrink-0">(Mobile App Edition)</span>
        </span>
        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          <span className="hidden sm:inline">5G · 100%</span>
          <button
            onClick={() => setAppShellMode(appShellMode === 'app' ? 'web' : 'app')}
            className="text-[10px] bg-sky-600 text-white px-2.5 py-0.5 rounded-full font-sans font-bold hover:bg-sky-500 transition shadow-sm whitespace-nowrap"
          >
            {appShellMode === 'app' ? '💻 ওয়েব মোড' : '📱 অ্যাপ মোড'}
          </button>
        </div>
      </div>

      {/* Clean 3-Zone Top Header */}
      <header className="sticky top-0 z-40 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-2 sm:gap-4">
          {/* Zone 1: Brand Logo & Title */}
          <button
            onClick={() => setActiveView('home')}
            className="flex items-center gap-2 text-left min-w-0 flex-1 lg:flex-initial shrink"
          >
            <img
              src={isSafeUrl(settings.logo) ? settings.logo : '/assets/aistudio/file_000000008f1c8211bb552cf4723f1ea2_c9979488.png'}
              alt={settings.name}
              className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg object-contain bg-white p-0.5 border border-slate-200 dark:border-slate-700 shrink-0"
            />
            <span className="font-extrabold text-sm sm:text-base lg:text-lg tracking-tight text-slate-900 dark:text-white truncate">
              {settings.name}
            </span>
          </button>

          {/* Zone 2: Clean Single-Line Nav Links */}
          <nav className="hidden lg:flex items-center gap-4 xl:gap-5 text-xs xl:text-sm font-semibold text-slate-600 dark:text-slate-300">
            <button onClick={() => setActiveView('home')} className={`hover:text-sky-600 dark:hover:text-sky-400 transition whitespace-nowrap shrink-0 ${activeView === 'home' ? 'text-sky-600 dark:text-sky-400 underline underline-offset-8' : ''}`}>
              হোম
            </button>
            <button onClick={() => setActiveView('courses')} className={`hover:text-sky-600 dark:hover:text-sky-400 transition whitespace-nowrap shrink-0 ${activeView === 'courses' ? 'text-sky-600 dark:text-sky-400 underline underline-offset-8' : ''}`}>
              কোর্সসমূহ
            </button>
            <button onClick={() => setActiveView('books')} className={`hover:text-sky-600 dark:hover:text-sky-400 transition whitespace-nowrap shrink-0 ${activeView === 'books' ? 'text-sky-600 dark:text-sky-400 underline underline-offset-8' : ''}`}>
              বই ও লাইব্রেরি
            </button>
            <button
              onClick={() => setActiveView('reader-app')}
              className="inline-flex items-center gap-1.5 text-amber-600 dark:text-amber-400 hover:underline underline-offset-8 transition whitespace-nowrap shrink-0 font-bold"
            >
              <BookOpenCheck className="w-4 h-4" /> একাডেমিক পড়ার বাহিরে
            </button>
            <button
              onClick={() => setActiveView('skills-hub')}
              className={`inline-flex items-center gap-1.5 text-indigo-600 dark:text-indigo-400 hover:underline underline-offset-8 transition whitespace-nowrap shrink-0 font-bold ${activeView === 'skills-hub' || activeView === 'student-portfolio' ? 'underline' : ''}`}
            >
              <SkillsHubIcon className="w-4 h-4" /> আমাদের শিক্ষার্থীদের দক্ষতা ও উদ্যোগ
            </button>
            <button
              onClick={() => setActiveView('entertainment')}
              className="inline-flex items-center gap-1.5 text-sky-600 dark:text-sky-400 hover:underline underline-offset-8 transition whitespace-nowrap shrink-0 font-bold"
            >
              <KnowledgeHubIcon className="w-4 h-4" /> জ্ঞান ও বিনোদন
            </button>
            <button onClick={() => setActiveView('articles')} className={`hover:text-sky-600 dark:hover:text-sky-400 transition whitespace-nowrap shrink-0 ${activeView === 'articles' ? 'text-sky-600 dark:text-sky-400 underline underline-offset-8' : ''}`}>
              আর্টিকেল ও ব্লগ
            </button>
            <button onClick={() => setActiveView('offline')} className={`hover:text-sky-600 dark:hover:text-sky-400 transition whitespace-nowrap shrink-0 ${activeView === 'offline' ? 'text-sky-600 dark:text-sky-400 underline underline-offset-8' : ''}`}>
              অফলাইন ব্রাঞ্চ
            </button>
            {isAdmin && (
              <button onClick={() => navigateProtected('admin')} className={`text-rose-600 dark:text-rose-400 hover:underline underline-offset-8 transition whitespace-nowrap shrink-0 font-bold ${activeView === 'admin' ? 'underline' : ''}`}>
                অ্যাডমিন প্যানেল
              </button>
            )}
          </nav>

          {/* Zone 3: Primary Action & Utility */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <PWAInstallButton variant="header" />
            <button
              onClick={() => setDarkMode(!darkMode)}
              aria-label="থিম পরিবর্তন করুন"
              className="min-h-[38px] min-w-[38px] sm:min-h-[40px] sm:min-w-[40px] rounded-xl border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-600 dark:text-amber-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
            >
              {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            {currentUser ? (
              <div className="flex items-center gap-1.5 sm:gap-2">
                <button
                  onClick={() => navigateProtected(isAdmin ? 'admin' : 'dashboard')}
                  className="px-2.5 sm:px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold flex items-center gap-1.5 whitespace-nowrap min-h-[38px] sm:min-h-[40px]"
                >
                  <UserIcon className="w-3.5 h-3.5 shrink-0" />
                  <span className="max-w-[72px] sm:max-w-[120px] truncate">{currentUser.name.split(' ')[0]}</span>
                </button>
                <button
                  onClick={handleLogout}
                  aria-label="লগআউট"
                  className="min-h-[38px] min-w-[38px] sm:min-h-[40px] sm:min-w-[40px] rounded-xl border border-slate-200 dark:border-slate-700 text-rose-500 flex items-center justify-center hover:bg-rose-500/10 transition"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <button
                onClick={() => { setAuthModalMode('login'); setAuthModalOpen(true); }}
                className="px-3 sm:px-4 py-2 rounded-xl bg-slate-900 dark:bg-sky-600 hover:opacity-90 text-white text-xs font-bold whitespace-nowrap min-h-[38px] sm:min-h-[40px]"
              >
                <span className="sm:hidden">লগইন</span>
                <span className="hidden sm:inline">লগইন / সাইন আপ</span>
              </button>
            )}

            <button
              onClick={() => setMobileMenuOpen(true)}
              aria-label="মেনু খুলুন"
              className="lg:hidden min-h-[38px] min-w-[38px] rounded-xl border border-slate-200 dark:border-slate-700 flex items-center justify-center"
            >
              <Menu className="w-5 h-5" />
            </button>
          </div>
        </div>
      </header>

      {/* Toast Message */}
      {toast && (
        <div className="fixed top-20 left-3 right-3 sm:left-auto sm:right-4 z-50 max-w-md bg-slate-900 dark:bg-sky-600 text-white px-4 py-3 rounded-xl shadow-2xl flex items-center gap-2 text-xs font-bold">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span className="min-w-0 break-words">{toast}</span>
        </div>
      )}

      {/* Main Content */}
      <main
        className={isFullBleedView ? 'w-full' : 'max-w-7xl mx-auto px-3 sm:px-6 py-5 sm:py-8 space-y-10 sm:space-y-12'}
        role="main"
      >
        {activeView === 'reader-app' && (
          <ReaderAppView
            books={publicData.readerBooks}
            currentUser={currentUser}
            authToken={authToken}
            bookAppUrl={settings.bookAppUrl}
            onExitReaderApp={() => setActiveView('home')}
            onRefresh={fetchPublicState}
            onNotify={notify}
          />
        )}

        {activeView === 'cloth-store' && (
          <ClothStoreView
            products={publicData.clothProducts || []}
            currentUser={currentUser}
            authToken={authToken}
            academyName={settings.name}
            paymentBkash={settings.paymentBkash}
            paymentNagad={settings.paymentNagad}
            paymentRocket={settings.paymentRocket}
            onExitStore={() => setActiveView('home')}
            onOpenAdminCloth={() => {
              setAdminInitialSection('cloth-store');
              setActiveView('admin');
            }}
            onRequireLogin={() => {
              setAuthModalMode('login');
              setAuthModalOpen(true);
            }}
            onNotify={notify}
          />
        )}

        {activeView === 'entertainment' && (
          <KnowledgeEntertainmentView
            categories={publicData.entertainmentCategories || DEFAULT_ENTERTAINMENT_CATEGORIES}
            initialVideos={publicData.entertainmentVideos || []}
            initialSeries={publicData.entertainmentSeries || []}
            initialEpisodes={publicData.entertainmentEpisodes || []}
            initialFeatured={publicData.entertainmentFeaturedContent || DEFAULT_ENTERTAINMENT_FEATURED}
            savedPlaylists={(publicData.youtubePlaylists || []).filter((p) => p.targetSection === 'entertainment')}
            currentUser={currentUser}
            authToken={authToken}
            isAdmin={isAdmin}
            initialTarget={entertainmentTarget}
            onClearInitialTarget={() => setEntertainmentTarget(null)}
            onBackHome={() => setActiveView('home')}
            onOpenAdminEntertainment={() => {
              setAdminInitialSection('entertainment');
              setActiveView('admin');
            }}
            onRequireLogin={() => {
              setAuthModalMode('login');
              setAuthModalOpen(true);
            }}
            onNotify={notify}
          />
        )}

        {/* ================= HOME VIEW ================= */}
        {activeView === 'home' && (
          <div className="space-y-14">
            {/* Hero Banner featuring Uploaded Cover */}
            <section className="rounded-3xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 grid grid-cols-1 lg:grid-cols-12 items-stretch">
              <div className="lg:col-span-6 p-5 sm:p-10 lg:p-12 flex flex-col justify-center space-y-5 sm:space-y-6">
                <p className="text-xs font-semibold text-sky-600 dark:text-sky-400">
                  অনলাইন ও অফলাইন কোচিং প্ল্যাটফর্ম · {settings.tagline}
                </p>
                <h1 className="text-2xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-slate-900 dark:text-white leading-[1.18] break-words">
                  {settings.name}
                </h1>
                <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed max-w-xl">
                  এসএসসি, এইচএসসি, দাখিল, আলিম, একাডেমিক বই, মডেল টেস্ট এবং একাডেমিক পড়ার বাইরের ডিজিটাল ই-বুক লাইব্রেরি — সবকিছু এক প্ল্যাটফর্মে।
                </p>
                <div className="flex flex-wrap gap-3 pt-1">
                  <button
                    onClick={() => setActiveView('courses')}
                    className="px-6 py-3 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-sm font-bold inline-flex items-center gap-2 transition"
                  >
                    <span>কোর্সসমূহ দেখুন</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => setActiveView('reader-app')}
                    className="px-6 py-3 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 text-sm font-extrabold inline-flex items-center gap-2 transition"
                  >
                    <BookOpenCheck className="w-4 h-4" />
                    <span>একাডেমিক পড়ার বাহিরে</span>
                  </button>
                  <PWAInstallButton compact />
                </div>
              </div>
              <div className="lg:col-span-6 min-h-[260px] lg:min-h-[420px] relative bg-slate-100 dark:bg-slate-950">
                <img
                  src={isSafeUrl(settings.heroCover) ? settings.heroCover : '/assets/aistudio/________________e6daf52f.png'}
                  alt={settings.name}
                  className="w-full h-full object-cover"
                />
              </div>
            </section>

            {/* Real Database Stats Strip */}
            <section className="grid grid-cols-2 md:grid-cols-4 gap-4">
              {[
                { label: 'নিবন্ধিত শিক্ষার্থী', value: publicData.stats.totalStudents, icon: Users },
                { label: 'দক্ষ শিক্ষকমণ্ডলী', value: publicData.stats.totalTeachers, icon: GraduationCap },
                { label: 'প্রকাশিত কোর্স', value: publicData.stats.totalCourses, icon: Video },
                { label: 'মোট বই ও ই-বুক', value: publicData.stats.totalBooks, icon: BookOpen },
              ].map((stat, i) => (
                <div key={i} className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center gap-4">
                  <div className="w-11 h-11 rounded-xl bg-sky-500/10 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
                    <stat.icon className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="text-2xl font-extrabold tabular-nums">{stat.value}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">{stat.label}</p>
                  </div>
                </div>
              ))}
            </section>

            {/* Search & Quick Section Directory */}
            <section className="space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <h2 className="text-2xl font-extrabold">কোর্স, বই ও বিষয় খুঁজুন</h2>
                <div className="relative w-full sm:w-80">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="কোর্স, বই বা বিষয়..."
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm outline-none focus:border-sky-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                {[
                  { label: 'জ্ঞান ও বিনোদন (Knowledge & Entertainment)', view: 'entertainment', icon: KnowledgeHubIcon },
                  { label: 'আমাদের শিক্ষার্থীদের দক্ষতা ও উদ্যোগ', view: 'skills-hub', icon: SkillsHubIcon },
                  { label: 'কোর্স মার্কেটপ্লেস', view: 'courses', icon: Video },
                  { label: 'গুরুত্বপূর্ণ ভিডিও ক্লাস', view: 'video-classes', icon: PlayCircle },
                  { label: 'একাডেমিক বই', view: 'books', icon: BookOpen },
                  { label: 'একাডেমিক পড়ার বাহিরে', view: 'reader-app', icon: BookOpenCheck },
                  { label: 'ক্লোথ স্টোর', view: 'cloth-store', icon: ShoppingBag },
                  { label: 'আর্টিকেল ও ব্লগ', view: 'articles', icon: Newspaper },
                  { label: 'ফ্রি রিসোর্স', view: 'resources', icon: Download },
                  { label: 'আমাদের শিক্ষকবৃন্দ', view: 'teachers', icon: GraduationCap },
                  { label: 'আমাদের শিক্ষার্থীরা', view: 'students', icon: Users },
                ].map((item) => (
                  <button
                    key={item.view}
                    onClick={() => setActiveView(item.view as MainView)}
                    className={`p-4 rounded-2xl border text-left space-y-2 transition ${
                      item.view === 'entertainment'
                        ? 'border-purple-500/40 bg-gradient-to-br from-indigo-500/10 to-purple-500/10 hover:border-purple-400'
                        : item.view === 'skills-hub'
                        ? 'border-indigo-500/40 bg-indigo-500/5 hover:border-indigo-500'
                        : item.view === 'cloth-store'
                        ? 'border-emerald-500/30 bg-emerald-500/5 hover:border-emerald-500'
                        : item.view === 'video-classes'
                        ? 'border-rose-500/30 bg-rose-500/5 hover:border-rose-500'
                        : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-sky-500'
                    }`}
                  >
                    <item.icon className={`w-5 h-5 ${
                      item.view === 'entertainment'
                        ? 'text-purple-600 dark:text-purple-400'
                        : item.view === 'skills-hub'
                        ? 'text-indigo-600 dark:text-indigo-400'
                        : item.view === 'cloth-store'
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : item.view === 'video-classes'
                        ? 'text-rose-600 dark:text-rose-400'
                        : 'text-sky-600 dark:text-sky-400'
                    }`} />
                    <p className="font-bold text-xs sm:text-sm">{item.label}</p>
                  </button>
                ))}
              </div>
            </section>

            {/* Latest Saved Video Classes & Educational Videos Showcase on Home */}
            {((publicData.videoClasses?.length || 0) > 0 || (publicData.entertainmentVideos?.length || 0) > 0) && (
              <section className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-2xl font-extrabold flex items-center gap-2">
                      <PlayCircle className="w-6 h-6 text-rose-500" /> সাম্প্রতিক ভিডিও ক্লাস ও শিক্ষামূলক ভিডিও
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      সরাসরি ওয়েবসাইটের নিজস্ব প্লেয়ারে প্লেলিস্ট ও ক্লাস দেখুন
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {(publicData.videoClasses?.length || 0) > 0 && (
                      <button
                        type="button"
                        onClick={() => setActiveView('video-classes')}
                        className="px-4 py-2 rounded-xl border border-rose-500/30 bg-rose-500/5 text-rose-600 dark:text-rose-400 text-xs font-bold hover:border-rose-500"
                      >
                        সব ভিডিও ক্লাস ({publicData.videoClasses?.length || 0}) →
                      </button>
                    )}
                    {(publicData.entertainmentVideos?.length || 0) > 0 && (
                      <button
                        type="button"
                        onClick={() => setActiveView('entertainment')}
                        className="px-4 py-2 rounded-xl border border-indigo-500/30 bg-indigo-500/5 text-indigo-600 dark:text-indigo-400 text-xs font-bold hover:border-indigo-500"
                      >
                        জ্ঞান ও বিনোদন ({publicData.entertainmentVideos?.length || 0}) →
                      </button>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                  {(publicData.videoClasses || []).slice(0, 6).map((vc) => (
                    <button
                      key={`home-vc-${vc.id}`}
                      type="button"
                      onClick={() => setActiveVideoClass(vc)}
                      className="text-left rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden hover:border-rose-500 transition group"
                    >
                      <div className="aspect-video bg-slate-950 relative overflow-hidden">
                        <img
                          src={vc.thumbnail || `https://img.youtube.com/vi/${vc.videoId}/hqdefault.jpg`}
                          alt={vc.title}
                          className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                        />
                        <div className="absolute inset-0 bg-slate-950/35 flex items-center justify-center">
                          <div className="w-12 h-12 rounded-full bg-rose-600 text-white flex items-center justify-center shadow-lg">
                            <PlayCircle className="w-6 h-6" />
                          </div>
                        </div>
                        <span className="absolute top-2.5 left-2.5 px-2.5 py-1 rounded-lg bg-slate-950/80 text-white text-[10px] font-bold">
                          {vc.playlistTitle ? `${vc.playlistTitle}${vc.playlistOrder ? ` #${vc.playlistOrder}` : ''}` : vc.subject || 'ভিডিও ক্লাস'}
                        </span>
                      </div>
                      <div className="p-4 space-y-1">
                        <h3 className="font-bold text-sm line-clamp-2">{vc.title}</h3>
                        <p className="text-xs text-slate-500 line-clamp-1">{vc.instructor || vc.subject}</p>
                      </div>
                    </button>
                  ))}

                  {(publicData.videoClasses?.length || 0) < 6 &&
                    (publicData.entertainmentVideos || [])
                      .slice(0, 6 - (publicData.videoClasses?.length || 0))
                      .map((ev) => (
                        <button
                          key={`home-ev-${ev.id}`}
                          type="button"
                          onClick={() => {
                            setEntertainmentTarget({ itemType: 'video', itemId: ev.id });
                            setActiveView('entertainment');
                          }}
                          className="text-left rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden hover:border-indigo-500 transition group"
                        >
                          <div className="aspect-video bg-slate-950 relative overflow-hidden">
                            <img
                              src={ev.thumbnailUrl || (ev.youtubeVideoId ? `https://img.youtube.com/vi/${ev.youtubeVideoId}/hqdefault.jpg` : '/assets/aistudio/________________e6daf52f.png')}
                              alt={ev.title}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                            />
                            <div className="absolute inset-0 bg-slate-950/35 flex items-center justify-center">
                              <div className="w-12 h-12 rounded-full bg-indigo-600 text-white flex items-center justify-center shadow-lg">
                                <PlayCircle className="w-6 h-6" />
                              </div>
                            </div>
                            <span className="absolute top-2.5 left-2.5 px-2.5 py-1 rounded-lg bg-slate-950/80 text-white text-[10px] font-bold">
                              {ev.categoryName || 'জ্ঞান ও বিনোদন'}
                            </span>
                          </div>
                          <div className="p-4 space-y-1">
                            <h3 className="font-bold text-sm line-clamp-2">{ev.title}</h3>
                            <p className="text-xs text-slate-500 line-clamp-1">{ev.playlistTitle || ev.subTopic || 'শিক্ষামূলক ভিডিও'}</p>
                          </div>
                        </button>
                      ))}
                </div>
              </section>
            )}

            {/* Dedicated 'একাডেমিক পড়ার বাহিরে' Spotlight Banner */}
            <section className="rounded-3xl border border-amber-500/30 bg-gradient-to-r from-slate-900 via-slate-900 to-amber-950/50 text-white p-6 sm:p-10 flex flex-col md:flex-row items-center justify-between gap-6">
              <div className="space-y-2 max-w-2xl">
                <p className="text-xs font-bold text-amber-400">স্বতন্ত্র ডিজিটাল রিডার ও বইয়ের অ্যাপ</p>
                <h2 className="text-2xl sm:text-3xl font-extrabold">একাডেমিক পড়ার বাহিরে</h2>
                <p className="text-sm text-slate-300">
                  হার্ডকভার বই, ই-বুক বই, পিডিএফ বই এবং মোবাইলে পড়ার মতো নন-ফিকশন, ফিকশন, ইসলামিক ও আত্মউন্নয়নমূলক সাহিত্য।
                </p>
              </div>
              <div className="w-full md:w-auto flex flex-wrap items-center gap-2.5 sm:gap-3">
                <button
                  onClick={() => setActiveView('reader-app')}
                  className="px-4 sm:px-5 py-3 sm:py-3.5 rounded-2xl border border-amber-400/40 bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 font-bold text-xs sm:text-sm whitespace-nowrap transition flex items-center gap-2"
                >
                  <BookOpenCheck className="w-4 h-4 sm:w-5 sm:h-5" />
                  <span>বইসমূহ দেখুন</span>
                </button>
                {settings.bookAppUrl && isSafeUrl(settings.bookAppUrl) ? (
                  <a
                    href={settings.bookAppUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-4 sm:px-6 py-3 sm:py-3.5 rounded-2xl bg-gradient-to-r from-amber-400 via-yellow-500 to-amber-600 text-slate-950 font-extrabold text-xs sm:text-sm whitespace-nowrap hover:scale-[1.02] transition flex items-center gap-2 shadow-lg"
                  >
                    <Smartphone className="w-4 h-4 sm:w-5 sm:h-5" />
                    <span>বইয়ের অ্যাপে প্রবেশ করুন</span>
                    <ExternalLink className="w-4 h-4" />
                  </a>
                ) : (
                  <button
                    onClick={() => setActiveView('reader-app')}
                    className="px-4 sm:px-6 py-3 sm:py-3.5 rounded-2xl bg-gradient-to-r from-amber-400 via-yellow-500 to-amber-600 text-slate-950 font-extrabold text-xs sm:text-sm whitespace-nowrap hover:scale-[1.02] transition flex items-center gap-2 shadow-lg"
                  >
                    <Smartphone className="w-4 h-4 sm:w-5 sm:h-5" />
                    <span>বইয়ের অ্যাপে প্রবেশ করুন</span>
                  </button>
                )}
              </div>
            </section>

            {/* Offline Branches & Contact Info Section */}
            <section className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8 space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="text-2xl font-extrabold">অফলাইন কোচিং ও যোগাযোগ</h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">অনলাইনের পাশাপাশি সরাসরি ক্লাসরুমের মাধ্যমে পাঠদান</p>
                </div>
                <button onClick={() => setActiveView('offline')} className="text-xs font-bold text-sky-600 dark:text-sky-400 hover:underline">
                  সকল ব্রাঞ্চ ও ব্যাচ দেখুন →
                </button>
              </div>

              {publicData.offlineBranches.length === 0 && !settings.mainAddress && !settings.hotline ? (
                <div className="p-6 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 text-center space-y-2">
                  <Building className="w-8 h-8 text-slate-400 mx-auto" />
                  <p className="text-sm font-semibold">অফলাইন ব্রাঞ্চ ও যোগাযোগের তথ্য এখনো যুক্ত করা হয়নি</p>
                  <p className="text-xs text-slate-500">
                    {isAdmin
                      ? 'অ্যাডমিন প্যানেলের "অফলাইন ব্রাঞ্চ" বা "অ্যাকাডেমি সেটিংস" থেকে আপনার আসল ঠিকানা ও মোবাইল নম্বর যুক্ত করুন।'
                      : 'অ্যাডমিন শীঘ্রই অফলাইন শাখার ঠিকানা ও যোগাযোগের নম্বর প্রকাশ করবেন।'}
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {publicData.offlineBranches.map((branch) => (
                    <div key={branch.id} className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-2">
                      <h3 className="font-bold text-base">{branch.name}</h3>
                      <p className="text-xs text-slate-500 flex items-start gap-1.5"><MapPin className="w-4 h-4 shrink-0 text-sky-500" /> {branch.address}</p>
                      <p className="text-xs text-slate-500 flex items-center gap-1.5"><Phone className="w-4 h-4 shrink-0 text-sky-500" /> {branch.phone}</p>
                      {branch.rooms && <p className="text-xs text-slate-500 flex items-center gap-1.5"><Layers className="w-4 h-4 shrink-0 text-sky-500" /> {branch.rooms}</p>}
                    </div>
                  ))}
                  {(settings.mainAddress || settings.hotline || settings.supportEmail) && publicData.offlineBranches.length === 0 && (
                    <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-2 md:col-span-3">
                      {settings.mainAddress && <p className="text-sm flex items-center gap-2"><MapPin className="w-4 h-4 text-sky-500" /> {settings.mainAddress}</p>}
                      {settings.hotline && <p className="text-sm flex items-center gap-2"><Phone className="w-4 h-4 text-sky-500" /> {settings.hotline}</p>}
                      {settings.supportEmail && <p className="text-sm flex items-center gap-2"><Mail className="w-4 h-4 text-sky-500" /> {settings.supportEmail}</p>}
                    </div>
                  )}
                </div>
              )}
            </section>

            {/* Latest Articles & Blogs Section */}
            <section className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-2xl font-extrabold">সাম্প্রতিক আর্টিকেল ও ব্লগ</h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    শিক্ষক ও শিক্ষার্থীদের লেখা শিক্ষামূলক আর্টিকেল, টিপস এবং ব্লগ
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => openArticleWriter('Article')}
                    className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold inline-flex items-center gap-1.5"
                  >
                    <Plus className="w-3.5 h-3.5" /> লেখা প্রকাশ করুন
                  </button>
                  <button
                    onClick={() => setActiveView('articles')}
                    className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-800 text-xs font-bold hover:border-sky-500"
                  >
                    সব দেখুন →
                  </button>
                </div>
              </div>

              {publicData.posts.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-8 text-center space-y-2">
                  <Newspaper className="w-8 h-8 text-slate-400 mx-auto" />
                  <p className="text-sm font-semibold">এখনো কোনো আর্টিকেল বা ব্লগ প্রকাশিত হয়নি</p>
                  <p className="text-xs text-slate-500">শিক্ষার্থী বা অ্যাডমিন হিসেবে প্রথম আর্টিকেল বা ব্লগ লিখুন!</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                  {publicData.posts.slice(0, 6).map((post) => (
                    <article
                      key={post.id}
                      onClick={() => openArticleReader(post)}
                      className="cursor-pointer rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden hover:border-sky-500 transition flex flex-col justify-between"
                    >
                      <div>
                        <div className="aspect-video bg-slate-100 dark:bg-slate-950 overflow-hidden">
                          {post.thumbnail && isSafeUrl(post.thumbnail) ? (
                            <img src={post.thumbnail} alt={post.title} className="w-full h-full object-cover" />
                          ) : (
                            <img
                              src={generateArticleThumbnailDataUrl({
                                title: post.title,
                                author: post.author,
                                category: post.category,
                                type: post.type || 'Article',
                                tags: post.tags || [],
                              })}
                              alt={post.title}
                              className="w-full h-full object-cover"
                            />
                          )}
                        </div>
                        <div className="p-5 space-y-2">
                          <div className="flex items-center justify-between text-[11px] text-slate-500">
                            <span className="font-bold text-sky-600 dark:text-sky-400">
                              {post.type === 'Blog' ? 'ব্লগ' : 'আর্টিকেল'} · {post.category}
                            </span>
                            <span className="flex items-center gap-1"><Eye className="w-3.5 h-3.5" /> {post.reads || 0}</span>
                          </div>
                          <h3 className="font-bold text-base line-clamp-2">{post.title}</h3>
                          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed line-clamp-2">
                            {post.summary || post.content}
                          </p>
                          {Array.isArray(post.tags) && post.tags.length > 0 && (
                            <div className="flex flex-wrap gap-1 pt-1">
                              {post.tags.slice(0, 3).map((tag, i) => (
                                <span key={i} className="px-2 py-0.5 rounded-md bg-amber-500/10 text-amber-600 dark:text-amber-400 text-[10px] font-bold">
                                  {tag}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                      <div className="px-5 py-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-[11px] text-slate-500">
                        <span className="font-semibold">{post.author}</span>
                        <span>{post.date}</span>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </section>

            {/* Permanent Customer Inquiry & Admission Contact Form */}
            <section className="rounded-3xl border border-sky-500/25 bg-white dark:bg-slate-900 p-6 sm:p-8 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-2xl font-extrabold flex items-center gap-2">
                    <Mail className="w-6 h-6 text-sky-500" /> ভর্তি, কোর্স ও গ্রাহক যোগাযোগ ফর্ম
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    আপনার প্রশ্ন, ভর্তির আগ্রহ বা অর্ডার তথ্য পাঠান — আপনার সকল তথ্য নিরাপদ ও স্থায়ীভাবে আমাদের ডেটাবেজে সংরক্ষিত থাকবে।
                  </p>
                </div>
              </div>

              {inqSuccessMsg && (
                <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-xs font-bold flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{inqSuccessMsg}</span>
                </div>
              )}

              <form onSubmit={handleCustomerInquirySubmit} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">আপনার নাম *</label>
                  <input
                    type="text"
                    required
                    value={inqName}
                    onChange={(e) => setInqName(e.target.value)}
                    placeholder="পূর্ণ নাম লিখুন"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm outline-none focus:border-sky-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">মোবাইল নম্বর *</label>
                  <input
                    type="tel"
                    required
                    value={inqPhone}
                    onChange={(e) => setInqPhone(e.target.value)}
                    placeholder="01XXXXXXXXX"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm outline-none focus:border-sky-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">ইমেইল (ঐচ্ছিক)</label>
                  <input
                    type="email"
                    value={inqEmail}
                    onChange={(e) => setInqEmail(e.target.value)}
                    placeholder="example@gmail.com"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm outline-none focus:border-sky-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">বিষয়ের ধরন</label>
                  <select
                    value={inqType}
                    onChange={(e) => setInqType(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm font-semibold outline-none focus:border-sky-500"
                  >
                    <option value="ভর্তি তথ্য">ভর্তি তথ্য</option>
                    <option value="কোর্স জিজ্ঞাসা">কোর্স জিজ্ঞাসা</option>
                    <option value="বই বা ক্লোথ অর্ডার">বই বা ক্লোথ অর্ডার</option>
                    <option value="অভিযোগ বা পরামর্শ">অভিযোগ বা পরামর্শ</option>
                    <option value="সাধারণ যোগাযোগ">সাধারণ যোগাযোগ</option>
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">শিরোনাম (ঐচ্ছিক)</label>
                  <input
                    type="text"
                    value={inqSubject}
                    onChange={(e) => setInqSubject(e.target.value)}
                    placeholder="যেমন: HSC ২০২৬ ব্যাচ বা বই ডেলিভারি সংক্রান্ত"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm outline-none focus:border-sky-500"
                  />
                </div>
                <div className="sm:col-span-2 lg:col-span-3">
                  <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">আপনার বার্তা বা বিস্তারিত তথ্য *</label>
                  <textarea
                    required
                    rows={3}
                    value={inqMessage}
                    onChange={(e) => setInqMessage(e.target.value)}
                    placeholder="আপনার ঠিকানা, ক্লাস বা যেকোনো জিজ্ঞাসা বিস্তারিত লিখুন..."
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm outline-none focus:border-sky-500"
                  />
                </div>
                <div className="sm:col-span-2 lg:col-span-3 flex justify-end">
                  <button
                    type="submit"
                    disabled={inqSubmitting}
                    className="px-6 py-3 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-sm font-bold inline-flex items-center gap-2 shadow-sm transition disabled:opacity-60"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>{inqSubmitting ? 'সংরক্ষণ হচ্ছে...' : 'তথ্য জমা দিন'}</span>
                  </button>
                </div>
              </form>
            </section>

            <section className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8 space-y-4">
              <h2 className="text-xl font-extrabold flex items-center gap-2">
                <HelpCircle className="w-5 h-5 text-sky-500" /> সাধারণ জিজ্ঞাসা (FAQ)
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-100 dark:border-slate-800 space-y-1">
                  <h4 className="font-bold text-sm">কিভাবে নতুন শিক্ষার্থী অ্যাকাউন্ট খুলব?</h4>
                  <p className="text-slate-600 dark:text-slate-400">উপরের "লগইন / সাইন আপ" বাটনে ক্লিক করে Google, মোবাইল OTP অথবা পূর্ণ তথ্য দিয়ে রেজিস্ট্রেশন করতে পারবেন।</p>
                </div>
                <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-100 dark:border-slate-800 space-y-1">
                  <h4 className="font-bold text-sm">'একাডেমিক পড়ার বাহিরে' সেকশনে কী কী পাওয়া যাবে?</h4>
                  <p className="text-slate-600 dark:text-slate-400">একাডেমিক বইয়ের পাশাপাশি নন-ফিকশন, ফিকশন, ইসলামিক ও আত্মউন্নয়নমূলক ই-বুক ও পিডিএফ সরাসরি পড়া ও ডাউনলোড করা যাবে।</p>
                </div>
              </div>
            </section>
          </div>
        )}

        {/* ================= COURSES VIEW ================= */}
        {activeView === 'courses' && (
          <div className="space-y-6">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <h2 className="text-2xl sm:text-3xl font-extrabold">অনলাইন ও একাডেমিক কোর্সসমূহ</h2>
                <p className="text-xs text-slate-500 mt-1">SSC, HSC, Dakhil, Alim ও স্কিল ডেভেলপমেন্ট প্রোগ্রাম</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  onClick={() => setActiveView('video-classes')}
                  className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold inline-flex items-center gap-1.5 shadow-sm"
                >
                  <PlayCircle className="w-4 h-4" />
                  <span>গুরুত্বপূর্ণ ভিডিও ক্লাস ({(publicData.videoClasses || []).length})</span>
                </button>
                {['All', 'SSC', 'HSC', 'Dakhil', 'Alim', 'Skill'].map((cat) => (
                  <button
                    key={cat}
                    onClick={() => setSelectedCategory(cat)}
                    className={`px-3.5 py-2 rounded-xl text-xs font-bold ${selectedCategory === cat ? 'bg-sky-600 text-white' : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800'}`}
                  >
                    {cat === 'All' ? 'সবগুলো' : cat}
                  </button>
                ))}
              </div>
            </div>

            {filteredCourses.length === 0 ? (
              <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-12 text-center space-y-2">
                <Video className="w-10 h-10 text-slate-400 mx-auto" />
                <p className="font-bold">এখনো কোনো কোর্স প্রকাশিত হয়নি</p>
                <p className="text-xs text-slate-500">অ্যাডমিন নতুন কোর্স প্রকাশ করলে এখানে দেখা যাবে।</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {filteredCourses.map((course) => (
                  <div key={course.id} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden flex flex-col justify-between">
                    <div>
                      <div className="aspect-video bg-slate-100 dark:bg-slate-950 overflow-hidden">
                        {course.thumbnail && isSafeUrl(course.thumbnail) ? (
                          <img src={course.thumbnail} alt={course.title} className="w-full h-full object-cover" />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-slate-400">
                            <Video className="w-10 h-10" />
                          </div>
                        )}
                      </div>
                      <div className="p-5 space-y-2">
                        <p className="text-xs text-slate-500">{course.category} · {course.lessonsCount} লেসন · {course.duration}</p>
                        <h3 className="font-bold text-base">{course.title}</h3>
                        <p className="text-xs text-sky-600 dark:text-sky-400 font-semibold">শিক্ষক: {course.instructor}</p>
                        <p className="text-xs text-slate-500 line-clamp-2">{course.description}</p>
                      </div>
                    </div>
                    <div className="p-5 pt-0 flex items-center justify-between gap-2">
                      <span className="font-extrabold text-lg tabular-nums">{course.price === 0 ? 'ফ্রি' : `৳${course.price}`}</span>
                      <div className="flex gap-2">
                        <button onClick={() => setDetailCourse(course)} className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold">বিস্তারিত</button>
                        <button onClick={() => startCheckout({ id: course.id, title: course.title, price: course.price, type: 'course' })} className="px-4 py-2 rounded-xl bg-sky-600 text-white text-xs font-bold">এনরোল করুন</button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ================= IMPORTANT VIDEO CLASSES VIEW ================= */}
        {activeView === 'video-classes' && (() => {
          const allVideoClasses = publicData.videoClasses || [];
          const playlistMetaMap = new Map<
            string,
            { id: string; title: string; videos: VideoClass[]; thumbnail: string }
          >();
          allVideoClasses.forEach((vc) => {
            if (!vc.playlistId) return;
            const existing = playlistMetaMap.get(vc.playlistId);
            if (existing) {
              existing.videos.push(vc);
            } else {
              playlistMetaMap.set(vc.playlistId, {
                id: vc.playlistId,
                title: vc.playlistTitle || 'YouTube প্লেলিস্ট',
                videos: [vc],
                thumbnail: vc.thumbnail || `https://img.youtube.com/vi/${vc.videoId}/hqdefault.jpg`,
              });
            }
          });
          (publicData.youtubePlaylists || [])
            .filter((p) => p.targetSection === 'video-classes')
            .forEach((p) => {
              const existing = playlistMetaMap.get(p.playlistId);
              if (existing) {
                if (p.title) existing.title = p.title;
                if (p.thumbnail) existing.thumbnail = p.thumbnail;
              }
            });
          const savedPlaylists = Array.from(playlistMetaMap.values()).map((pl) => ({
            ...pl,
            videos: [...pl.videos].sort((a, b) => (Number(a.playlistOrder) || 9999) - (Number(b.playlistOrder) || 9999)),
          }));
          const singleVideosCount = allVideoClasses.filter((vc) => !vc.playlistId).length;

          return (
            <div className="space-y-6">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                  <h2 className="text-2xl sm:text-3xl font-extrabold flex items-center gap-2.5">
                    <PlayCircle className="w-8 h-8 text-rose-500" /> গুরুত্বপূর্ণ ভিডিও ক্লাস ({allVideoClasses.length})
                  </h2>
                  <p className="text-xs text-slate-500 mt-1">
                    অ্যাডমিন কর্তৃক বাছাইকৃত গুরুত্বপূর্ণ বিষয়ের ফ্রি ইউটিউব ক্লাস, লেকচার ও প্লেলিস্ট
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative w-full sm:w-64">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="ভিডিও ক্লাস খুঁজুন..."
                      className="w-full pl-9 pr-4 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs outline-none focus:border-rose-500"
                    />
                  </div>
                  {isAdmin && (
                    <button
                      onClick={() => {
                        setAdminInitialSection('video-classes');
                        setActiveView('admin');
                      }}
                      className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold inline-flex items-center gap-1.5"
                    >
                      <Plus className="w-4 h-4" /> ভিডিও লিংক যুক্ত করুন
                    </button>
                  )}
                </div>
              </div>

              {/* Saved Playlists Strip & Filter Chips */}
              {savedPlaylists.length > 0 && (
                <div className="space-y-4">
                  <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-sm font-extrabold flex items-center gap-2">
                        <ListVideo className="w-4 h-4 text-rose-500" /> সংরক্ষিত প্লেলিস্টসমূহ ({savedPlaylists.length})
                      </h3>
                      <div className="flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          onClick={() => setVideoClassPlaylistFilter('all')}
                          className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                            videoClassPlaylistFilter === 'all'
                              ? 'bg-rose-600 text-white'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                          }`}
                        >
                          সবগুলো ({allVideoClasses.length})
                        </button>
                        {singleVideosCount > 0 && (
                          <button
                            type="button"
                            onClick={() => setVideoClassPlaylistFilter('single')}
                            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                              videoClassPlaylistFilter === 'single'
                                ? 'bg-rose-600 text-white'
                                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                            }`}
                          >
                            একক ভিডিও ({singleVideosCount})
                          </button>
                        )}
                        {savedPlaylists.map((pl) => (
                          <button
                            key={pl.id}
                            type="button"
                            onClick={() => setVideoClassPlaylistFilter(pl.id)}
                            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition max-w-[220px] truncate ${
                              videoClassPlaylistFilter === pl.id
                                ? 'bg-rose-600 text-white'
                                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                            }`}
                          >
                            {pl.title} ({pl.videos.length})
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                      {savedPlaylists.map((pl) => (
                        <div
                          key={`pl-card-${pl.id}`}
                          className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 flex items-center gap-3"
                        >
                          <div className="w-20 aspect-video rounded-lg overflow-hidden bg-slate-900 shrink-0">
                            <img src={pl.thumbnail} alt={pl.title} className="w-full h-full object-cover" />
                          </div>
                          <div className="min-w-0 flex-1 space-y-1">
                            <p className="text-xs font-extrabold line-clamp-1">{pl.title}</p>
                            <p className="text-[11px] text-slate-500">{pl.videos.length} টি ভিডিও</p>
                            <div className="flex items-center gap-1.5">
                              {pl.videos[0] && (
                                <button
                                  type="button"
                                  onClick={() => setActiveVideoClass(pl.videos[0])}
                                  className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[10px] font-bold inline-flex items-center gap-1"
                                >
                                  <PlayCircle className="w-3 h-3" /> প্লেলিস্ট দেখুন
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => setVideoClassPlaylistFilter(pl.id)}
                                className="px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 text-[10px] font-bold"
                              >
                                ফিল্টার
                              </button>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {filteredVideoClasses.length === 0 ? (
                <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-12 text-center space-y-2">
                  <PlayCircle className="w-10 h-10 text-rose-500/60 mx-auto" />
                  <p className="font-bold">এখনো কোনো গুরুত্বপূর্ণ ভিডিও ক্লাস যুক্ত করা হয়নি</p>
                  <p className="text-xs text-slate-500">
                    {isAdmin
                      ? 'অ্যাডমিন প্যানেলের "গুরুত্বপূর্ণ ভিডিও ক্লাস" সেকশনে শুধু YouTube লিংক পেস্ট করলেই টাইটেল ও থাম্বনেইল সহ এখানে চলে আসবে।'
                      : 'অ্যাডমিন শীঘ্রই গুরুত্বপূর্ণ ভিডিও ক্লাস প্রকাশ করবেন।'}
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {filteredVideoClasses.map((vc) => (
                    <div key={vc.id} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden flex flex-col justify-between group hover:border-rose-500/60 transition shadow-sm">
                      <div>
                        <div
                          onClick={() => setActiveVideoClass(vc)}
                          className="aspect-video bg-slate-950 relative overflow-hidden cursor-pointer"
                        >
                          <img
                            src={vc.thumbnail || `https://img.youtube.com/vi/${vc.videoId}/hqdefault.jpg`}
                            alt={vc.title}
                            className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                          />
                          <div className="absolute inset-0 bg-slate-950/35 flex items-center justify-center group-hover:bg-slate-950/20 transition">
                            <div className="w-14 h-14 rounded-full bg-rose-600/95 text-white flex items-center justify-center shadow-xl group-hover:scale-110 transition">
                              <PlayCircle className="w-8 h-8" />
                            </div>
                          </div>
                          <span className="absolute top-3 left-3 px-2.5 py-1 rounded-lg bg-slate-950/80 text-white text-[10px] font-bold">
                            {vc.playlistOrder ? `#${vc.playlistOrder} · ` : ''}{vc.subject || 'ভিডিও ক্লাস'}
                          </span>
                          {vc.duration && (
                            <span className="absolute bottom-2.5 right-2.5 px-2 py-0.5 rounded bg-slate-950/85 text-white text-[10px] font-bold tabular-nums">
                              {vc.duration}
                            </span>
                          )}
                        </div>
                        <div className="p-5 space-y-1.5">
                          <h3 className="font-bold text-base leading-snug line-clamp-2">{vc.title}</h3>
                          {vc.playlistTitle && (
                            <p className="text-[11px] text-rose-500 font-bold truncate">{vc.playlistTitle}</p>
                          )}
                          {vc.instructor && (
                            <p className="text-xs text-sky-600 dark:text-sky-400 font-semibold">শিক্ষক: {vc.instructor}</p>
                          )}
                          {vc.description && (
                            <p className="text-xs text-slate-500 line-clamp-2">{vc.description}</p>
                          )}
                        </div>
                      </div>
                      <div className="p-5 pt-0 flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setActiveVideoClass(vc)}
                          className="flex-1 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5"
                        >
                          <PlayCircle className="w-4 h-4" /> ভিডিও দেখুন
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })()}

        {/* ================= BOOKS & LIBRARY VIEW ================= */}
        {activeView === 'books' && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-2xl sm:text-3xl font-extrabold">বই ও পিডিএফ লাইব্রেরি</h2>
                <p className="text-xs text-slate-500 mt-1">একাডেমিক বই, ই-বুক, পিডিএফ ও হার্ডকভার সংগ্রহ</p>
              </div>
              <button
                onClick={() => setActiveView('reader-app')}
                className="px-5 py-3 rounded-2xl bg-gradient-to-r from-amber-400 via-yellow-500 to-amber-600 text-slate-950 font-extrabold text-xs sm:text-sm inline-flex items-center gap-2 shadow-md self-start"
              >
                <BookOpenCheck className="w-4 h-4" />
                <span>একাডেমিক পড়ার বাহিরে (বই অ্যাপ)</span>
              </button>
            </div>

            {/* Distinct Academic Book Sector Tabs */}
            <div className="flex flex-wrap gap-2">
              {(['সবগুলো', 'একাডেমিক বই', 'একাডেমিক ই-বুক', 'পিডিএফ', 'হার্ডকভার'] as const).map((sec) => (
                <button
                  key={sec}
                  onClick={() => setSelectedBookSector(sec)}
                  className={`px-4 py-2 rounded-xl text-xs font-bold transition ${
                    selectedBookSector === sec
                      ? 'bg-sky-600 text-white shadow-sm'
                      : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-sky-500'
                  }`}
                >
                  {sec}
                </button>
              ))}
            </div>

            {filteredAcademicBooks.length === 0 ? (
              <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-12 text-center space-y-2">
                <BookOpen className="w-10 h-10 text-slate-400 mx-auto" />
                <p className="font-bold">এই সেক্টরে এখনো কোনো বই প্রকাশিত হয়নি</p>
                <p className="text-xs text-slate-500">গল্প, ইসলামিক ও আত্মউন্নয়নমূলক বই দেখতে উপরের 'একাডেমিক পড়ার বাহিরে' বাটনে ক্লিক করুন।</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                {filteredAcademicBooks.map((book) => {
                  const hasPdfAccess = (book.isFree || currentUser?.purchasedBooks?.includes(book.id)) && book.pdfData && isSafeUrl(book.pdfData);
                  return (
                    <div key={book.id} className="p-4 sm:p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex gap-3 sm:gap-4">
                      <div className="w-20 h-28 sm:w-24 sm:h-32 rounded-xl overflow-hidden bg-slate-100 dark:bg-slate-950 shrink-0">
                        {book.cover && isSafeUrl(book.cover) ? (
                          <img src={book.cover} alt={book.title} className="w-full h-full object-cover" />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center"><BookOpen className="w-6 h-6 text-slate-400" /></div>
                        )}
                      </div>
                      <div className="flex flex-col justify-between flex-1 min-w-0">
                        <div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="px-2 py-0.5 rounded-md bg-sky-500/10 text-sky-600 dark:text-sky-400 text-[10px] font-bold">
                              {book.sector || 'একাডেমিক বই'}
                            </span>
                            <span className="text-[11px] text-slate-500">{book.class} · {book.subject}</span>
                          </div>
                          <h3 className="font-bold text-sm mt-1">{book.title}</h3>
                          <p className="text-xs text-sky-600 dark:text-sky-400 mt-0.5">{book.author}</p>
                        </div>
                        <div className="flex items-center justify-between pt-3 gap-2">
                          <span className="font-extrabold text-sm tabular-nums">{book.isFree ? 'ফ্রি' : `৳${book.price}`}</span>
                          {hasPdfAccess ? (
                            <a
                              href={book.pdfData}
                              download={`${book.title}.pdf`}
                              className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1"
                            >
                              <Download className="w-3.5 h-3.5" /> ডাউনলোড / PDF পড়ুন
                            </a>
                          ) : (
                            <button
                              onClick={() => startCheckout({ id: book.id, title: book.title, price: book.price, type: 'book' })}
                              className="px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold"
                            >
                              {book.isFree ? 'সংগ্রহ করুন' : book.sector === 'হার্ডকভার' ? 'অর্ডার করুন' : 'কিনুন'}
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* ================= OUR TEACHERS ================= */}
        {activeView === 'teachers' && (
          <div className="space-y-6">
            <div>
              <h2 className="text-2xl sm:text-3xl font-extrabold">আমাদের শিক্ষকমণ্ডলী</h2>
              <p className="text-xs text-slate-500 mt-1">অ্যাডমিন কর্তৃক অনুমোদিত অভিজ্ঞ শিক্ষকবৃন্দ</p>
            </div>
            {publicData.teachers.length === 0 ? (
              <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-12 text-center space-y-2">
                <GraduationCap className="w-10 h-10 text-slate-400 mx-auto" />
                <p className="font-bold">কোনো অনুমোদিত শিক্ষক এখনো যুক্ত হননি</p>
                <p className="text-xs text-slate-500">অ্যাডমিন যেকোনো অ্যাকাউন্টকে Teacher রোল দিলে তা স্বয়ংক্রিয়ভাবে এখানে প্রদর্শিত হবে।</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {publicData.teachers.map((t) => (
                  <div key={t.id} onClick={() => setDetailTeacher(t)} className="cursor-pointer p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-sky-500 transition space-y-4">
                    <div className="flex items-center gap-4">
                      <div className="w-16 h-16 rounded-2xl overflow-hidden bg-slate-100 dark:bg-slate-800 shrink-0 flex items-center justify-center">
                        {t.avatar && isSafeUrl(t.avatar) ? <img src={t.avatar} alt={t.name} className="w-full h-full object-cover" /> : <GraduationCap className="w-7 h-7 text-slate-400" />}
                      </div>
                      <div>
                        <h3 className="font-bold text-base">{t.name}</h3>
                        <p className="text-xs text-sky-600 dark:text-sky-400 font-semibold">{t.designation}</p>
                        {t.institution && <p className="text-xs text-slate-500">{t.institution}</p>}
                        {t.subjects && t.subjects.length > 0 && (
                          <p className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 mt-1">
                            বিষয়সমূহ: {t.subjects.join(' · ')}
                          </p>
                        )}
                      </div>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2">{t.bio || 'অভিজ্ঞ শিক্ষক, Excellence Teaching Home'}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ================= OUR STUDENTS COMMUNITY ================= */}
        {activeView === 'students' && (
          <div className="space-y-6">
            <div>
              <h2 className="text-2xl sm:text-3xl font-extrabold">আমাদের শিক্ষার্থীরা</h2>
              <p className="text-xs text-slate-500 mt-1">শিক্ষার্থীদের পরিচিতি, প্রিয় দক্ষতা, অর্জন ও ভবিষ্যৎ স্বপ্ন</p>
            </div>
            {publicData.students.length === 0 ? (
              <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-12 text-center space-y-2">
                <Users className="w-10 h-10 text-slate-400 mx-auto" />
                <p className="font-bold">কোনো শিক্ষার্থী প্রোফাইল এখনো পাবলিক করা হয়নি</p>
                <p className="text-xs text-slate-500">শিক্ষার্থীরা রেজিস্ট্রেশন করে প্রোফাইল আপডেট করলে এখানে তাদের অর্জন ও স্বপ্ন দেখা যাবে।</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                {publicData.students.map((s) => (
                  <div key={s.id} onClick={() => setDetailStudent(s)} className="cursor-pointer rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-sky-500 transition overflow-hidden">
                    {s.coverPhoto && isSafeUrl(s.coverPhoto) && (
                      <div className="h-24 w-full bg-slate-900 overflow-hidden">
                        <img src={s.coverPhoto} alt={s.name} className="w-full h-full object-cover" />
                      </div>
                    )}
                    <div className="p-6 space-y-3">
                      <div className="flex items-center gap-3">
                        <div className="w-14 h-14 rounded-2xl overflow-hidden bg-slate-100 dark:bg-slate-800 shrink-0 flex items-center justify-center">
                          {s.avatar && isSafeUrl(s.avatar) ? <img src={s.avatar} alt={s.name} className="w-full h-full object-cover" /> : <UserIcon className="w-6 h-6 text-slate-400" />}
                        </div>
                        <div>
                          <h3 className="font-bold text-base">{s.name}</h3>
                          <p className="text-xs text-slate-500">{s.classLevel} · {s.department}</p>
                          {s.institution && <p className="text-xs text-sky-600 dark:text-sky-400">{s.institution}</p>}
                        </div>
                      </div>
                      {s.dreams && <p className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">স্বপ্ন: {s.dreams}</p>}
                      {s.bestSubjects.length > 0 && (
                        <p className="text-xs text-slate-500">পারদর্শী বিষয়: {s.bestSubjects.join(', ')}</p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ================= FREE EDUCATIONAL RESOURCES ================= */}
        {activeView === 'resources' && (
          <div className="space-y-6">
            <div>
              <h2 className="text-2xl sm:text-3xl font-extrabold">ফ্রি শিক্ষামূলক রিসোর্স</h2>
              <p className="text-xs text-slate-500 mt-1">ক্লাস নোট, সাজেশন শিট ও মডেল প্রশ্ন</p>
            </div>
            {publicData.resources.length === 0 ? (
              <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-12 text-center space-y-2">
                <FileText className="w-10 h-10 text-slate-400 mx-auto" />
                <p className="font-bold">কোনো ফ্রি রিসোর্স এখনো যুক্ত হয়নি</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {publicData.resources.map((r) => (
                  <div key={r.id} className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col justify-between gap-4">
                    <div>
                      <p className="text-xs text-slate-500">{r.category} · {r.class} · {r.date}</p>
                      <h3 className="font-bold text-base mt-1">{r.title}</h3>
                      {r.content && <p className="text-xs text-slate-500 mt-2 line-clamp-3">{r.content}</p>}
                    </div>
                    {r.fileData && isSafeUrl(r.fileData) ? (
                      <a href={r.fileData} download={`${r.title}.pdf`} className="w-full py-2.5 rounded-xl bg-sky-600 text-white text-xs font-bold flex items-center justify-center gap-2">
                        <Download className="w-4 h-4" /> ডাউনলোড করুন
                      </a>
                    ) : (
                      <button onClick={() => setDetailResource(r)} className="w-full py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold">
                        বিস্তারিত দেখুন
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ================= ARTICLES & BLOGS VIEW ================= */}
        {activeView === 'articles' && (
          <div className="space-y-6">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <h2 className="text-2xl sm:text-3xl font-extrabold flex items-center gap-2.5">
                  <Newspaper className="w-7 h-7 text-sky-500" /> শিক্ষামূলক আর্টিকেল ও ব্লগ
                </h2>
                <p className="text-xs text-slate-500 mt-1">
                  অ্যাডমিন ও শিক্ষার্থীদের লেখা প্রবন্ধ, পড়াশোনার কৌশল এবং অনুপ্রেরণামূলক ব্লগ
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  onClick={() => openArticleWriter('Article')}
                  className="px-4 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-sm"
                >
                  <Plus className="w-4 h-4" /> আর্টিকেল লিখুন
                </button>
                <button
                  onClick={() => openArticleWriter('Blog')}
                  className="px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-extrabold inline-flex items-center gap-1.5 shadow-sm"
                >
                  <Sparkles className="w-4 h-4" /> ব্লগ লিখুন
                </button>
              </div>
            </div>

            {/* Filters & Hashtag Bar */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex flex-wrap gap-2">
                {[
                  { id: 'All', label: 'সব লেখা' },
                  { id: 'Article', label: 'শিক্ষামূলক আর্টিকেল' },
                  { id: 'Blog', label: 'ব্লগ পোস্ট' },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    onClick={() => setArticleTypeFilter(tab.id as any)}
                    className={`px-3.5 py-2 rounded-xl text-xs font-bold transition ${
                      articleTypeFilter === tab.id
                        ? 'bg-sky-600 text-white'
                        : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
              <div className="relative w-full sm:w-64">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="টপিক বা #হ্যাশট্যাগ খুঁজুন..."
                  className="w-full pl-9 pr-4 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs outline-none focus:border-sky-500"
                />
              </div>
            </div>

            {allTags.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-xs font-bold text-slate-500 flex items-center gap-1 mr-1">
                  <Hash className="w-3.5 h-3.5 text-amber-500" /> জনপ্রিয় হ্যাশট্যাগ:
                </span>
                <button
                  onClick={() => setSelectedTag('All')}
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold ${
                    selectedTag === 'All'
                      ? 'bg-amber-500 text-slate-950'
                      : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800'
                  }`}
                >
                  সব ট্যাগ
                </button>
                {allTags.map((tag) => (
                  <button
                    key={tag}
                    onClick={() => setSelectedTag(tag)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-bold ${
                      selectedTag === tag
                        ? 'bg-amber-500 text-slate-950'
                        : 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20'
                    }`}
                  >
                    {tag}
                  </button>
                ))}
              </div>
            )}

            {filteredPosts.length === 0 ? (
              <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-12 text-center space-y-3">
                <Newspaper className="w-10 h-10 text-slate-400 mx-auto" />
                <p className="font-bold">কোনো আর্টিকেল বা ব্লগ পাওয়া যায়নি</p>
                <p className="text-xs text-slate-500">আপনি চাইলে উপরের বাটনে ক্লিক করে নতুন আর্টিকেল বা ব্লগ লিখতে পারেন।</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {filteredPosts.map((post) => (
                  <article
                    key={post.id}
                    onClick={() => openArticleReader(post)}
                    className="cursor-pointer rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden hover:border-sky-500 transition flex flex-col justify-between shadow-sm"
                  >
                    <div>
                      <div className="aspect-video bg-slate-100 dark:bg-slate-950 overflow-hidden relative">
                        {post.thumbnail && isSafeUrl(post.thumbnail) ? (
                          <img src={post.thumbnail} alt={post.title} className="w-full h-full object-cover" />
                        ) : (
                          <img
                            src={generateArticleThumbnailDataUrl({
                              title: post.title,
                              author: post.author,
                              category: post.category,
                              type: post.type || 'Article',
                              tags: post.tags || [],
                            })}
                            alt={post.title}
                            className="w-full h-full object-cover"
                          />
                        )}
                        <span className={`absolute top-3 left-3 px-2.5 py-1 rounded-lg text-[10px] font-extrabold ${
                          post.type === 'Blog' ? 'bg-amber-500 text-slate-950' : 'bg-sky-600 text-white'
                        }`}>
                          {post.type === 'Blog' ? 'ব্লগ' : 'আর্টিকেল'}
                        </span>
                      </div>
                      <div className="p-5 space-y-2.5">
                        <div className="flex items-center justify-between text-[11px] text-slate-500">
                          <span className="font-semibold text-sky-600 dark:text-sky-400">{post.category}</span>
                          <span className="flex items-center gap-1"><Eye className="w-3.5 h-3.5" /> {post.reads || 0} পড়া হয়েছে</span>
                        </div>
                        <h3 className="font-bold text-base leading-snug">{post.title}</h3>
                        <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed line-clamp-3">
                          {post.summary || post.content}
                        </p>
                        {Array.isArray(post.tags) && post.tags.length > 0 && (
                          <div className="flex flex-wrap gap-1 pt-1">
                            {post.tags.map((tag, idx) => (
                              <span key={idx} className="px-2 py-0.5 rounded-md bg-amber-500/10 text-amber-600 dark:text-amber-400 text-[10px] font-bold">
                                {tag}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                    <div className="px-5 py-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
                      <div className="flex items-center gap-2">
                        <div className="w-6 h-6 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden flex items-center justify-center shrink-0">
                          {post.authorAvatar && isSafeUrl(post.authorAvatar) ? (
                            <img src={post.authorAvatar} alt={post.author} className="w-full h-full object-cover" />
                          ) : (
                            <UserIcon className="w-3.5 h-3.5 text-slate-400" />
                          )}
                        </div>
                        <span className="font-semibold truncate max-w-[130px]">{post.author}</span>
                        {post.authorRole && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-500">
                            {post.authorRole === 'Admin' ? 'অ্যাডমিন' : post.authorRole === 'Teacher' ? 'শিক্ষক' : 'শিক্ষার্থী'}
                          </span>
                        )}
                      </div>
                      <span className="text-[11px] text-slate-400">{post.date}</span>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ================= OFFLINE BRANCHES & BATCHES ================= */}
        {activeView === 'offline' && (
          <div className="space-y-8">
            <div>
              <h2 className="text-2xl sm:text-3xl font-extrabold">অফলাইন ব্রাঞ্চ ও ক্লাস ব্যাচ</h2>
              <p className="text-xs text-slate-500 mt-1">আমাদের ফিজিক্যাল কোচিং শাখা, ক্লাসরুম ও ব্যাচ রুটিন</p>
            </div>
            {publicData.offlineBranches.length === 0 ? (
              <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-12 text-center space-y-2">
                <Building className="w-10 h-10 text-slate-400 mx-auto" />
                <p className="font-bold">অফলাইন ব্রাঞ্চের ঠিকানা এখনো যুক্ত করা হয়নি</p>
                <p className="text-xs text-slate-500">অ্যাডমিন প্যানেল থেকে অফলাইন শাখার ঠিকানা ও যোগাযোগের নম্বর যোগ করলে এখানে দেখা যাবে।</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                {publicData.offlineBranches.map((b) => (
                  <div key={b.id} className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2">
                    <Building className="w-6 h-6 text-sky-500" />
                    <h3 className="font-bold text-lg">{b.name}</h3>
                    <p className="text-xs text-slate-500 flex items-start gap-1.5"><MapPin className="w-4 h-4 shrink-0" /> {b.address}</p>
                    <p className="text-xs text-slate-500 flex items-center gap-1.5"><Phone className="w-4 h-4 shrink-0" /> {b.phone}</p>
                    {b.rooms && <p className="text-xs text-slate-500">{b.rooms}</p>}
                  </div>
                ))}
              </div>
            )}

            {publicData.offlineBatches.length > 0 && (
              <div className="space-y-4">
                <h3 className="text-xl font-bold">ভর্তি চলমান অফলাইন ব্যাচসমূহ</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {publicData.offlineBatches.map((batch) => (
                    <div key={batch.id} className="p-4 sm:p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
                      <div className="min-w-0">
                        <h4 className="font-bold break-words">{batch.name}</h4>
                        <p className="text-xs text-slate-500">{batch.branch} · {batch.schedule}</p>
                      </div>
                      <button onClick={() => startCheckout({ id: batch.id, title: batch.name, price: batch.monthlyFee, type: 'batch' })} className="px-4 py-2 rounded-xl bg-sky-600 text-white text-xs font-bold whitespace-nowrap self-start sm:self-auto">
                        সিট বুক করুন (৳{batch.monthlyFee})
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* ================= EXAMS VIEW ================= */}
        {activeView === 'exams' && (
          <div className="space-y-6">
            <div>
              <h2 className="text-2xl sm:text-3xl font-extrabold">অনলাইন পরীক্ষা ও মডেল টেস্ট</h2>
              <p className="text-xs text-slate-500 mt-1">তাৎক্ষণিক মূল্যায়নসহ MCQ মডেল টেস্ট</p>
            </div>
            {publicData.exams.length === 0 ? (
              <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-12 text-center space-y-2">
                <Award className="w-10 h-10 text-slate-400 mx-auto" />
                <p className="font-bold">কোনো চলমান পরীক্ষা নেই</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {publicData.exams.map((ex) => (
                  <div key={ex.id} className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
                    <p className="text-xs text-sky-600 dark:text-sky-400 font-semibold">{ex.subject} · {ex.durationMinutes} মিনিট</p>
                    <h3 className="font-bold text-lg">{ex.title}</h3>
                    <button
                      onClick={() => {
                        if (!currentUser) {
                          setAuthModalMode('login');
                          setAuthModalOpen(true);
                          return;
                        }
                        setActiveExam(ex);
                        setExamAnswers({});
                        setExamResult(null);
                      }}
                      className="px-5 py-2.5 rounded-xl bg-sky-600 text-white text-xs font-bold"
                    >
                      পরীক্ষা শুরু করুন
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ================= STUDENT SKILLS & ENTREPRENEURSHIP HUB ================= */}
        {activeView === 'skills-hub' && (
          <StudentSkillsHub
            categories={publicData.skillCategories || DEFAULT_SKILL_CATEGORIES}
            initialSubmissions={publicData.skillSubmissions || []}
            currentUser={currentUser}
            onOpenSubmitModal={() => openSkillSubmit(null)}
            onSelectWork={openSkillDetail}
            onOpenPortfolio={openPortfolio}
          />
        )}

        {/* ================= STUDENT DIGITAL PORTFOLIO PAGE ================= */}
        {activeView === 'student-portfolio' && portfolioUserId && (
          <StudentPortfolioView
            userId={portfolioUserId}
            currentUser={currentUser}
            authToken={authToken}
            onBack={exitPortfolioToHub}
            onSelectWork={openSkillDetail}
            onPublishNew={() => openSkillSubmit(null)}
            onNotify={notify}
          />
        )}

        {/* ================= STUDENT / TEACHER DASHBOARD ================= */}
        {activeView === 'dashboard' && currentUser && (
          <StudentDashboard
            user={currentUser}
            authToken={authToken}
            courses={publicData.courses}
            academicBooks={publicData.academicBooks}
            offlineBatches={publicData.offlineBatches}
            posts={publicData.posts}
            videoClasses={publicData.videoClasses || []}
            youtubePlaylists={publicData.youtubePlaylists || []}
            skillCategories={publicData.skillCategories || DEFAULT_SKILL_CATEGORIES}
            entertainmentVideos={publicData.entertainmentVideos || []}
            entertainmentSeries={publicData.entertainmentSeries || []}
            entertainmentEpisodes={publicData.entertainmentEpisodes || []}
            academySettings={settings}
            onUserUpdated={setCurrentUser}
            onRefreshPublic={fetchPublicState}
            onOpenPortfolio={openPortfolio}
            onSelectSkillWork={openSkillDetail}
            onOpenVideoClass={(vc) => setActiveVideoClass(vc)}
            onOpenVideoClassesView={() => setActiveView('video-classes')}
            onOpenEntertainmentView={() => setActiveView('entertainment')}
            onOpenEntertainmentItem={(itemType, itemId, seriesId) => {
              setEntertainmentTarget({ itemType, itemId, seriesId });
              setActiveView('entertainment');
            }}
            onNotify={notify}
          />
        )}

        {/* ================= STRICT ADMIN DASHBOARD ================= */}
        {activeView === 'admin' && isAdmin && (
          <AdminDashboard
            currentUser={currentUser}
            authToken={authToken}
            initialSection={adminInitialSection}
            onRefreshPublic={fetchPublicState}
            onOpenReaderApp={() => setActiveView('reader-app')}
            onNotify={notify}
          />
        )}
      </main>

      {/* Footer */}
      <footer className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 mt-16 py-10 px-4 sm:px-6">
        <div className="max-w-7xl mx-auto grid grid-cols-1 md:grid-cols-4 gap-8 text-xs text-slate-600 dark:text-slate-400">
          <div className="space-y-3">
            <div className="flex items-center gap-2.5">
              <img
                src={isSafeUrl(settings.logo) ? settings.logo : '/assets/aistudio/file_000000008f1c8211bb552cf4723f1ea2_c9979488.png'}
                alt={settings.name}
                className="w-8 h-8 rounded-lg object-contain bg-white p-0.5 border border-slate-200"
              />
              <span className="font-bold text-sm text-slate-900 dark:text-white">{settings.name}</span>
            </div>
            <p className="leading-relaxed">{settings.aboutText}</p>
          </div>
          <div className="space-y-2">
            <h4 className="font-bold text-slate-900 dark:text-white text-sm">বিভাগসমূহ</h4>
            <ul className="space-y-1.5">
              <li><button onClick={() => setActiveView('entertainment')} className="hover:text-purple-400 font-bold">জ্ঞান ও বিনোদন (Knowledge & Entertainment)</button></li>
              <li><button onClick={() => setActiveView('skills-hub')} className="hover:text-indigo-500 font-bold">আমাদের শিক্ষার্থীদের দক্ষতা ও উদ্যোগ</button></li>
              <li><button onClick={() => setActiveView('courses')} className="hover:text-sky-500">কোর্সসমূহ</button></li>
              <li><button onClick={() => setActiveView('video-classes')} className="hover:text-rose-500">গুরুত্বপূর্ণ ভিডিও ক্লাস</button></li>
              <li><button onClick={() => setActiveView('books')} className="hover:text-sky-500">একাডেমিক বই</button></li>
              <li><button onClick={() => setActiveView('reader-app')} className="hover:text-amber-500 font-bold">একাডেমিক পড়ার বাহিরে</button></li>
              <li><button onClick={() => setActiveView('cloth-store')} className="hover:text-emerald-500 font-bold">ক্লোথ স্টোর</button></li>
              <li><button onClick={() => setActiveView('articles')} className="hover:text-sky-500">আর্টিকেল ও ব্লগ</button></li>
              <li><button onClick={() => setActiveView('resources')} className="hover:text-sky-500">ফ্রি রিসোর্স</button></li>
            </ul>
          </div>
          <div className="space-y-2">
            <h4 className="font-bold text-slate-900 dark:text-white text-sm">যোগাযোগ ও শাখা</h4>
            <ul className="space-y-1.5">
              <li>{settings.mainAddress || 'অফলাইন ঠিকানা অ্যাডমিন প্যানেল থেকে যুক্ত করুন'}</li>
              {settings.hotline && <li>হটলাইন: {settings.hotline}</li>}
              {settings.supportEmail && <li>ইমেইল: {settings.supportEmail}</li>}
            </ul>
          </div>
          <div className="space-y-3">
            <h4 className="font-bold text-slate-900 dark:text-white text-sm">মোবাইল অ্যাপ (PWA)</h4>
            <PWAInstallButton />
          </div>
        </div>
        <div className="max-w-7xl mx-auto border-t border-slate-100 dark:border-slate-800 mt-8 pt-6 flex flex-col sm:flex-row items-center justify-between text-xs text-slate-500 gap-4">
          <p>© 2026 {settings.name}. All rights reserved.</p>
          <div className="text-center sm:text-right space-y-0.5">
            <p className="font-extrabold text-sky-600 dark:text-sky-400">ওয়েবসাইট তৈরিতে শাহ সাব্বির</p>
            <p className="font-bold text-slate-700 dark:text-slate-300">ওয়েবসাইট ডিজাইন শাহ সাব্বির</p>
            <p className="text-slate-600 dark:text-slate-400">লেখক, কবি, উদ্যোক্তা</p>
            <p>
              <a
                href="https://www.google.com/search?q=%E0%A6%B6%E0%A6%BE%E0%A6%B9+%E0%A6%B8%E0%A6%BE%E0%A6%AC%E0%A7%8D%E0%A6%AC%E0%A6%BF%E0%A6%B0"
                target="_blank"
                rel="noopener noreferrer"
                className="text-sky-600 dark:text-sky-400 hover:underline font-semibold"
              >
                বিস্তারিত জানতে গুগল সার্চ
              </a>
            </p>
          </div>
        </div>
      </footer>

      {/* Mobile Drawer Menu */}
      {mobileMenuOpen && (
        <div
          onClick={() => setMobileMenuOpen(false)}
          className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex justify-end lg:hidden"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-[85vw] max-w-xs bg-white dark:bg-slate-900 h-full p-5 sm:p-6 flex flex-col justify-between gap-6 overflow-y-auto pb-24 shadow-2xl"
          >
            <div className="space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
                <span className="font-extrabold text-sm">মেনু ও বিভাগসমূহ</span>
                <button onClick={() => setMobileMenuOpen(false)} aria-label="মেনু বন্ধ করুন" className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"><X className="w-5 h-5" /></button>
              </div>
              <div className="flex flex-col gap-1.5 text-sm font-semibold">
                <button onClick={() => navigateProtected('reader-app')} className="text-left py-2.5 px-3 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-amber-600 dark:text-amber-400 font-bold flex items-center gap-2">
                  <BookOpenCheck className="w-4 h-4 shrink-0" /> একাডেমিক পড়ার বাহিরে (বই অ্যাপ)
                </button>
                <button onClick={() => navigateProtected('entertainment')} className="text-left py-2.5 px-3 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-purple-600 dark:text-purple-400 font-bold flex items-center gap-2">
                  <KnowledgeHubIcon className="w-4 h-4 shrink-0" /> জ্ঞান ও বিনোদন
                </button>
                <button onClick={() => navigateProtected('skills-hub')} className="text-left py-2.5 px-3 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-indigo-600 dark:text-indigo-400 font-bold flex items-center gap-2">
                  <SkillsHubIcon className="w-4 h-4 shrink-0" /> আমাদের শিক্ষার্থীদের দক্ষতা ও উদ্যোগ
                </button>
                <button onClick={() => navigateProtected('video-classes')} className="text-left py-2.5 px-3 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-rose-500 font-bold">গুরুত্বপূর্ণ ভিডিও ক্লাস</button>
                <button onClick={() => navigateProtected('cloth-store')} className="text-left py-2.5 px-3 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-emerald-500 font-bold">ক্লোথ স্টোর</button>
                <button onClick={() => navigateProtected('articles')} className="text-left py-2.5 px-3 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800">আর্টিকেল ও ব্লগ</button>
                <button onClick={() => navigateProtected('teachers')} className="text-left py-2.5 px-3 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800">আমাদের শিক্ষকবৃন্দ</button>
                <button onClick={() => navigateProtected('students')} className="text-left py-2.5 px-3 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800">আমাদের শিক্ষার্থীরা</button>
                <button onClick={() => navigateProtected('resources')} className="text-left py-2.5 px-3 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800">ফ্রি রিসোর্স</button>
                <button onClick={() => navigateProtected('exams')} className="text-left py-2.5 px-3 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800">পরীক্ষা ও মডেল টেস্ট</button>
                <button onClick={() => navigateProtected('offline')} className="text-left py-2.5 px-3 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800">অফলাইন কোচিং</button>
                {isAdmin && (
                  <button onClick={() => { setAdminInitialSection('overview'); navigateProtected('admin'); }} className="text-left py-2.5 px-3 rounded-xl bg-rose-500/10 text-rose-500 font-bold">অ্যাডমিন প্যানেল</button>
                )}
              </div>
            </div>
            <PWAInstallButton />
          </div>
        </div>
      )}

      {/* Auth Modal */}
      <AuthModal
        open={authModalOpen}
        initialMode={authModalMode}
        logoUrl={settings.logo}
        academyName={settings.name}
        onClose={() => setAuthModalOpen(false)}
        onSuccess={handleAuthSuccess}
      />

      {/* Checkout Modal */}
      {checkoutItem && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <form onSubmit={submitCheckout} className="w-full max-w-md rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-4 max-h-[90vh] overflow-y-auto my-auto">
            <div className="flex justify-between items-center">
              <h3 className="font-bold text-lg">নিরাপদ পেমেন্ট ও এনরোলমেন্ট</h3>
              <button type="button" onClick={() => setCheckoutItem(null)}><X className="w-5 h-5" /></button>
            </div>
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-100 dark:border-slate-800 flex justify-between items-center text-sm">
              <span className="font-semibold truncate pr-2">{checkoutItem.title}</span>
              <span className="font-extrabold text-sky-600 dark:text-sky-400 tabular-nums">{checkoutItem.price === 0 ? 'ফ্রি' : `৳${checkoutItem.price}`}</span>
            </div>
            {checkoutItem.price > 0 && (
              <>
                <div className="grid grid-cols-4 gap-2">
                  {(['bKash', 'Nagad', 'Rocket', 'Bank'] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setPayMethod(m)}
                      className={`py-2 rounded-xl text-xs font-bold border ${payMethod === m ? 'border-sky-500 bg-sky-500/10 text-sky-600 dark:text-sky-400' : 'border-slate-200 dark:border-slate-800'}`}
                    >
                      {m}
                    </button>
                  ))}
                </div>
                <p className="text-xs text-slate-500">
                  {payMethod === 'bKash' && settings.paymentBkash ? `bKash নম্বর: ${settings.paymentBkash}` : ''}
                  {payMethod === 'Nagad' && settings.paymentNagad ? `Nagad নম্বর: ${settings.paymentNagad}` : ''}
                  {payMethod === 'Rocket' && settings.paymentRocket ? `Rocket নম্বর: ${settings.paymentRocket}` : ''}
                  {payMethod === 'Bank' && settings.paymentBank ? `ব্যাংক তথ্য: ${settings.paymentBank}` : ''}
                  {(!settings.paymentBkash && !settings.paymentNagad && !settings.paymentRocket && !settings.paymentBank) && 'পেমেন্ট করে নিচে Transaction ID (TrxID) লিখুন।'}
                </p>
                <input
                  type="text"
                  required
                  value={trxId}
                  onChange={(e) => setTrxId(e.target.value)}
                  placeholder="Transaction ID (TrxID)"
                  className="w-full px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm font-mono uppercase"
                />
              </>
            )}
            <div>
              <label className="block text-xs font-bold text-slate-500 mb-1">যোগাযোগের মোবাইল নম্বর</label>
              <input
                type="tel"
                value={checkoutPhone}
                onChange={(e) => setCheckoutPhone(e.target.value)}
                placeholder="01XXXXXXXXX"
                className="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
              />
            </div>
            <button type="submit" className="w-full py-3 rounded-xl bg-sky-600 text-white font-bold text-sm">
              {checkoutItem.price === 0 ? 'ফ্রি এনরোল নিশ্চিত করুন' : 'পেমেন্ট তথ্য জমা দিন'}
            </button>
          </form>
        </div>
      )}

      {/* Course Details Modal */}
      {detailCourse && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="w-full max-w-2xl rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-4 max-h-[90vh] overflow-y-auto my-auto">
            <div className="flex justify-between items-start gap-3">
              <div className="min-w-0">
                <p className="text-xs text-sky-500 font-semibold">{detailCourse.category} · {detailCourse.duration}</p>
                <h3 className="text-xl font-extrabold mt-1 break-words">{detailCourse.title}</h3>
                <p className="text-xs text-slate-500">শিক্ষক: {detailCourse.instructor}</p>
              </div>
              <button onClick={() => setDetailCourse(null)} className="shrink-0"><X className="w-5 h-5" /></button>
            </div>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">{detailCourse.description}</p>
            <button
              onClick={() => { const c = detailCourse; setDetailCourse(null); startCheckout({ id: c.id, title: c.title, price: c.price, type: 'course' }); }}
              className="w-full py-3 rounded-xl bg-sky-600 text-white font-bold text-sm"
            >
              এনরোল করুন ({detailCourse.price === 0 ? 'ফ্রি' : `৳${detailCourse.price}`})
            </button>
          </div>
        </div>
      )}

      {/* Teacher Bio Modal */}
      {detailTeacher && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="w-full max-w-lg rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-4 max-h-[90vh] overflow-y-auto my-auto">
            <div className="flex justify-between items-start gap-3">
              <h3 className="text-xl font-extrabold break-words">{detailTeacher.name}</h3>
              <button onClick={() => setDetailTeacher(null)} className="shrink-0"><X className="w-5 h-5" /></button>
            </div>
            <p className="text-xs text-sky-500 font-semibold">{detailTeacher.designation} · {detailTeacher.institution}</p>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">{detailTeacher.bio}</p>
            {detailTeacher.subjects.length > 0 && <p className="text-xs text-slate-500">বিষয়সমূহ: {detailTeacher.subjects.join(', ')}</p>}
          </div>
        </div>
      )}

      {/* Student Public Portfolio Modal */}
      {detailStudent && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="w-full max-w-lg rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden max-h-[90vh] overflow-y-auto my-auto">
            {detailStudent.coverPhoto && isSafeUrl(detailStudent.coverPhoto) && (
              <div className="h-32 w-full bg-slate-900">
                <img src={detailStudent.coverPhoto} alt={detailStudent.name} className="w-full h-full object-cover" />
              </div>
            )}
            <div className="p-6 space-y-4">
              <div className="flex justify-between items-start gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-14 h-14 rounded-2xl overflow-hidden bg-slate-100 dark:bg-slate-800 shrink-0 flex items-center justify-center">
                    {detailStudent.avatar && isSafeUrl(detailStudent.avatar) ? (
                      <img src={detailStudent.avatar} alt={detailStudent.name} className="w-full h-full object-cover" />
                    ) : (
                      <UserIcon className="w-6 h-6 text-slate-400" />
                    )}
                  </div>
                  <div>
                    <h3 className="text-xl font-extrabold">{detailStudent.name}</h3>
                    <p className="text-xs text-slate-500">{detailStudent.classLevel} · {detailStudent.department} {detailStudent.institution ? `· ${detailStudent.institution}` : ''}</p>
                  </div>
                </div>
                <button onClick={() => setDetailStudent(null)}><X className="w-5 h-5" /></button>
              </div>
              {detailStudent.dreams && <p className="text-xs font-bold text-emerald-600 dark:text-emerald-400">স্বপ্ন ও লক্ষ্য: {detailStudent.dreams}</p>}
              {detailStudent.bio && <p className="text-sm text-slate-600 dark:text-slate-300">{detailStudent.bio}</p>}
              {detailStudent.bestSubjects.length > 0 && <p className="text-xs text-slate-500">পারদর্শী বিষয়: {detailStudent.bestSubjects.join(', ')}</p>}
              {detailStudent.skills.length > 0 && <p className="text-xs text-slate-500">দক্ষতা: {detailStudent.skills.join(', ')}</p>}
              {detailStudent.achievements.length > 0 && <p className="text-xs text-slate-500">অর্জন: {detailStudent.achievements.join(', ')}</p>}
              <button
                type="button"
                onClick={() => {
                  const sid = detailStudent.id;
                  setDetailStudent(null);
                  openPortfolio(sid);
                }}
                className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold inline-flex items-center justify-center gap-2"
              >
                <SkillsHubIcon className="w-4 h-4" /> পূর্ণ ডিজিটাল পোর্টফোলিও দেখুন
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Resource Detail Modal */}
      {detailResource && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-2xl rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4 max-h-[85vh] overflow-y-auto">
            <div className="flex justify-between items-start gap-4">
              <div>
                <p className="text-xs text-sky-500 font-semibold">{detailResource.category} · {detailResource.class} · {detailResource.date}</p>
                <h3 className="text-xl font-extrabold mt-1">{detailResource.title}</h3>
              </div>
              <button onClick={() => setDetailResource(null)} className="p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-100 dark:border-slate-800 text-sm text-slate-700 dark:text-slate-200 leading-relaxed whitespace-pre-line">
              {detailResource.content || 'এই রিসোর্স সম্পর্কে বিস্তারিত নোট এখনো যুক্ত হয়নি।'}
            </div>
            {detailResource.fileData && isSafeUrl(detailResource.fileData) && (
              <a
                href={detailResource.fileData}
                download={`${detailResource.title}.pdf`}
                className="w-full py-3 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold flex items-center justify-center gap-2"
              >
                <Download className="w-4 h-4" /> PDF ডাউনলোড করুন
              </a>
            )}
          </div>
        </div>
      )}

      {/* Exam Runner Modal */}
      {activeExam && (
        <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-2xl rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-5 max-h-[85vh] overflow-y-auto">
            <div className="flex justify-between items-center">
              <h3 className="font-bold text-lg">{activeExam.title}</h3>
              <button onClick={() => setActiveExam(null)}><X className="w-5 h-5" /></button>
            </div>
            {examResult ? (
              <div className="p-6 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-center space-y-2">
                <Award className="w-10 h-10 text-emerald-500 mx-auto" />
                <p className="text-lg font-extrabold">আপনার ফলাফল: {examResult.score} / {examResult.totalMarks}</p>
                <p className="text-xs text-slate-500">সঠিক উত্তর: {examResult.correct} / {examResult.totalQuestions}</p>
              </div>
            ) : activeExam.questions.length === 0 ? (
              <p className="text-sm text-slate-500">এই পরীক্ষায় এখনো প্রশ্ন যুক্ত করা হয়নি।</p>
            ) : (
              <div className="space-y-4">
                {activeExam.questions.map((q, idx) => (
                  <div key={q.id} className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-2">
                    <p className="font-bold text-sm">{idx + 1}. {q.question}</p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {q.options.map((opt, oIdx) => (
                        <button
                          key={oIdx}
                          onClick={() => setExamAnswers({ ...examAnswers, [q.id]: oIdx })}
                          className={`p-2.5 rounded-xl border text-left text-xs font-semibold ${
                            examAnswers[q.id] === oIdx ? 'border-sky-500 bg-sky-500/10 text-sky-600 dark:text-sky-400' : 'border-slate-200 dark:border-slate-800'
                          }`}
                        >
                          {opt}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
                <button onClick={submitExam} className="w-full py-3 rounded-xl bg-sky-600 text-white font-bold text-sm">
                  উত্তর জমা দিন
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Article / Blog Full Reader Modal */}
      {activeArticle && (
        <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="w-full max-w-3xl rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden my-8 max-h-[90vh] flex flex-col">
            <div className="aspect-video w-full bg-slate-900 relative shrink-0 max-h-72 overflow-hidden">
              {activeArticle.thumbnail && isSafeUrl(activeArticle.thumbnail) ? (
                <img src={activeArticle.thumbnail} alt={activeArticle.title} className="w-full h-full object-cover" />
              ) : (
                <img
                  src={generateArticleThumbnailDataUrl({
                    title: activeArticle.title,
                    author: activeArticle.author,
                    category: activeArticle.category,
                    type: activeArticle.type || 'Article',
                    tags: activeArticle.tags || [],
                  })}
                  alt={activeArticle.title}
                  className="w-full h-full object-cover"
                />
              )}
              <button
                onClick={() => setActiveArticle(null)}
                className="absolute top-4 right-4 p-2 rounded-xl bg-slate-950/70 text-white hover:bg-slate-900"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 sm:p-8 space-y-5 overflow-y-auto">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                <span className="px-2.5 py-1 rounded-lg bg-sky-500/10 text-sky-600 dark:text-sky-400 font-bold">
                  {activeArticle.type === 'Blog' ? 'ব্লগ' : 'আর্টিকেল'} · {activeArticle.category}
                </span>
                <span className="flex items-center gap-1"><Eye className="w-4 h-4" /> {activeArticle.reads || 0} বার পড়া হয়েছে</span>
              </div>
              <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white leading-snug">
                {activeArticle.title}
              </h2>
              <div className="flex items-center justify-between border-y border-slate-100 dark:border-slate-800 py-3 text-xs">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden flex items-center justify-center">
                    {activeArticle.authorAvatar && isSafeUrl(activeArticle.authorAvatar) ? (
                      <img src={activeArticle.authorAvatar} alt={activeArticle.author} className="w-full h-full object-cover" />
                    ) : (
                      <UserIcon className="w-4 h-4 text-slate-400" />
                    )}
                  </div>
                  <div>
                    <p className="font-bold text-slate-900 dark:text-white">{activeArticle.author}</p>
                    <p className="text-[11px] text-slate-500">{activeArticle.authorRole || 'লেখক'} · {activeArticle.date}</p>
                  </div>
                </div>
                {currentUser && (isAdmin || activeArticle.authorId === currentUser.id) && (
                  <button
                    onClick={() => handleDeletePost(activeArticle.id)}
                    className="px-3 py-1.5 rounded-xl border border-rose-500/30 text-rose-500 font-bold inline-flex items-center gap-1 hover:bg-rose-500/10"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> মুছুন
                  </button>
                )}
              </div>
              {Array.isArray(activeArticle.tags) && activeArticle.tags.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {activeArticle.tags.map((t, i) => (
                    <span key={i} className="px-2.5 py-1 rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400 text-xs font-bold">
                      {t}
                    </span>
                  ))}
                </div>
              )}
              {activeArticle.summary && (
                <p className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-100 dark:border-slate-800 text-sm font-semibold text-slate-700 dark:text-slate-300">
                  {activeArticle.summary}
                </p>
              )}
              <div className="space-y-4 text-sm sm:text-base text-slate-700 dark:text-slate-200 leading-relaxed whitespace-pre-line">
                {activeArticle.content}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Article & Blog Editor Modal */}
      {currentUser && (
        <ArticleEditorModal
          open={articleEditorOpen}
          authorName={currentUser.name}
          authToken={authToken}
          initialType={articleEditorType}
          onClose={() => setArticleEditorOpen(false)}
          onSuccess={fetchPublicState}
          onNotify={notify}
        />
      )}

      {/* Internal Video Class Player Modal with Playlist Sidebar (YouTube IFrame Player API) */}
      {activeVideoClass && (() => {
        const queueList = activeVideoClass.playlistId
          ? (publicData.videoClasses || [])
              .filter((v) => v.playlistId === activeVideoClass.playlistId)
              .sort((a, b) => (Number(a.playlistOrder) || 9999) - (Number(b.playlistOrder) || 9999))
          : filteredVideoClasses;
        const curIdx = queueList.findIndex((v) => v.id === activeVideoClass.id);
        const prevVc = curIdx > 0 ? queueList[curIdx - 1] : null;
        const nextVc = curIdx >= 0 && curIdx < queueList.length - 1 ? queueList[curIdx + 1] : null;
        const showSidebar = queueList.length > 1;

        return (
          <div className="fixed inset-0 z-50 bg-slate-950/90 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
            <div
              className={`w-full ${
                showSidebar ? 'max-w-6xl' : 'max-w-4xl'
              } rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden shadow-2xl my-auto`}
            >
              <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[11px] font-bold text-rose-500 truncate">
                    {activeVideoClass.playlistTitle ? `${activeVideoClass.playlistTitle} · ` : ''}
                    {activeVideoClass.playlistOrder ? `#${activeVideoClass.playlistOrder} · ` : ''}
                    {activeVideoClass.subject}
                  </p>
                  <h3 className="text-sm sm:text-base font-extrabold truncate text-slate-900 dark:text-white">
                    {activeVideoClass.title}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveVideoClass(null)}
                  aria-label="প্লেয়ার বন্ধ করুন"
                  className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className={`grid grid-cols-1 ${showSidebar ? 'lg:grid-cols-12' : ''}`}>
                <div className={showSidebar ? 'lg:col-span-8 flex flex-col' : 'flex flex-col'}>
                  <YouTubeInternalPlayer
                    key={activeVideoClass.videoId}
                    videoId={activeVideoClass.videoId}
                    title={activeVideoClass.title}
                    autoplay
                    hasPrev={Boolean(prevVc)}
                    hasNext={Boolean(nextVc)}
                    onPrev={() => prevVc && setActiveVideoClass(prevVc)}
                    onNext={() => nextVc && setActiveVideoClass(nextVc)}
                    onEnded={() => {
                      if (nextVc) setActiveVideoClass(nextVc);
                    }}
                  />
                  <div className="p-4 sm:p-5 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h4 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white">
                          {activeVideoClass.title}
                        </h4>
                        <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 mt-1">
                          {activeVideoClass.instructor && <span>শিক্ষক: {activeVideoClass.instructor}</span>}
                          {activeVideoClass.duration && (
                            <span className="inline-flex items-center gap-1 tabular-nums">
                              <Clock className="w-3.5 h-3.5" /> {activeVideoClass.duration}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                    {activeVideoClass.description && (
                      <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed pt-1">
                        {activeVideoClass.description}
                      </p>
                    )}
                  </div>
                </div>

                {showSidebar && (
                  <div className="lg:col-span-4 border-t lg:border-t-0 lg:border-l border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/70 flex flex-col">
                    <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <ListVideo className="w-4 h-4 text-rose-500 shrink-0" />
                        <span className="font-extrabold text-xs sm:text-sm truncate text-slate-900 dark:text-white">
                          {activeVideoClass.playlistTitle || 'প্লেলিস্ট ও ক্লাস তালিকা'}
                        </span>
                      </div>
                      <span className="text-[11px] font-bold text-slate-500 tabular-nums shrink-0">
                        {curIdx + 1}/{queueList.length}
                      </span>
                    </div>
                    <div className="p-2.5 space-y-2 max-h-[300px] lg:max-h-[480px] overflow-y-auto">
                      {queueList.map((item, idx) => {
                        const isCur = item.id === activeVideoClass.id;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => setActiveVideoClass(item)}
                            className={`w-full p-2 rounded-xl border text-left flex items-center gap-2.5 transition ${
                              isCur
                                ? 'border-rose-500 bg-rose-500/10'
                                : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-rose-500/50'
                            }`}
                          >
                            <span className={`w-6 text-center text-[11px] font-extrabold tabular-nums shrink-0 ${isCur ? 'text-rose-500' : 'text-slate-400'}`}>
                              {item.playlistOrder || idx + 1}
                            </span>
                            <div className="relative w-20 aspect-video rounded-lg overflow-hidden bg-slate-900 shrink-0">
                              <img
                                src={item.thumbnail || `https://img.youtube.com/vi/${item.videoId}/hqdefault.jpg`}
                                alt={item.title}
                                className="w-full h-full object-cover"
                              />
                              {item.duration && (
                                <span className="absolute bottom-0.5 right-0.5 px-1 py-0.2 rounded bg-black/80 text-white text-[9px] font-bold tabular-nums">
                                  {item.duration}
                                </span>
                              )}
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className={`text-xs font-bold line-clamp-2 leading-snug ${isCur ? 'text-rose-600 dark:text-rose-400' : 'text-slate-900 dark:text-white'}`}>
                                {item.title}
                              </p>
                              <p className="text-[10px] text-slate-500 truncate mt-0.5">
                                {isCur ? 'এখন চলছে' : item.instructor || item.subject}
                              </p>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {/* Shahie Questions AI Assistant Widget */}
      <ShahieAIWidget
        academyName={settings.name}
        maleTeacherAvatar={settings.maleTeacherAvatar}
        femaleTeacherAvatar={settings.femaleTeacherAvatar}
        academicBooks={publicData.academicBooks}
        readerBooks={publicData.readerBooks}
        videoClasses={publicData.videoClasses || []}
        onOpenBook={(_bookId, kind) => {
          setActiveView(kind === 'reader' ? 'reader-app' : 'books');
        }}
        onOpenVideoClass={(vcId) => {
          const found = (publicData.videoClasses || []).find((v) => v.id === vcId);
          setActiveView('video-classes');
          if (found) setActiveVideoClass(found);
        }}
      />

      {/* Skill Submission Modal (from Hub / Portfolio) */}
      {currentUser && (
        <SkillSubmissionModal
          open={skillModalOpen}
          authToken={authToken}
          currentUser={currentUser}
          categories={publicData.skillCategories || DEFAULT_SKILL_CATEGORIES}
          initialSubmission={editingSkillWork}
          onClose={() => {
            setSkillModalOpen(false);
            setEditingSkillWork(null);
          }}
          onSuccess={fetchPublicState}
          onNotify={notify}
        />
      )}

      {/* Skill Work Detail Modal */}
      <SkillDetailModal
        submission={detailSkillWork}
        currentUser={currentUser}
        authToken={authToken}
        onClose={() => setDetailSkillWork(null)}
        onOpenPortfolio={(uid) => {
          setDetailSkillWork(null);
          openPortfolio(uid);
        }}
        onRequireLogin={() => {
          setDetailSkillWork(null);
          setAuthModalMode('login');
          setAuthModalOpen(true);
        }}
        onNotify={notify}
      />

      {/* Unified Native Mobile App Bottom Navigation Bar */}
      <nav
        aria-label="নিচকার অ্যাপ নেভিগেশন"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 grid grid-cols-5 items-center px-1 pt-1.5 pb-safe-app shadow-2xl"
      >
        <button
          onClick={() => navigateProtected('home')}
          className={`flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-xl transition ${
            activeView === 'home'
              ? 'text-sky-600 dark:text-sky-400 font-extrabold bg-sky-500/10'
              : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white font-semibold'
          }`}
        >
          <Home className="w-5 h-5" />
          <span className="text-[10px]">হোম</span>
        </button>
        <button
          onClick={() => navigateProtected('courses')}
          className={`flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-xl transition ${
            activeView === 'courses'
              ? 'text-sky-600 dark:text-sky-400 font-extrabold bg-sky-500/10'
              : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white font-semibold'
          }`}
        >
          <Video className="w-5 h-5" />
          <span className="text-[10px]">কোর্স</span>
        </button>
        <button
          onClick={() => navigateProtected('books')}
          className={`flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-xl transition ${
            activeView === 'books' || activeView === 'reader-app'
              ? 'text-sky-600 dark:text-sky-400 font-extrabold bg-sky-500/10'
              : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white font-semibold'
          }`}
        >
          <BookOpen className="w-5 h-5" />
          <span className="text-[10px]">বই</span>
        </button>
        <button
          onClick={() => navigateProtected('entertainment')}
          className={`flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-xl transition ${
            activeView === 'entertainment'
              ? 'text-sky-600 dark:text-sky-400 font-extrabold bg-sky-500/10'
              : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white font-semibold'
          }`}
        >
          <PlayCircle className="w-5 h-5" />
          <span className="text-[10px]">বিনোদন</span>
        </button>
        <button
          onClick={() => {
            if (!currentUser) {
              setAuthModalMode('login');
              setAuthModalOpen(true);
            } else {
              navigateProtected(isAdmin ? 'admin' : 'dashboard');
            }
          }}
          className={`flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-xl transition ${
            activeView === 'admin' || activeView === 'dashboard'
              ? 'text-sky-600 dark:text-sky-400 font-extrabold bg-sky-500/10'
              : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white font-semibold'
          }`}
        >
          <UserIcon className="w-5 h-5" />
          <span className="text-[10px] truncate max-w-[60px]">{currentUser ? (isAdmin ? 'অ্যাডমিন' : 'প্রোফাইল') : 'লগইন'}</span>
        </button>
      </nav>

      <OfflineIndicator />
    </div>
  );
}
